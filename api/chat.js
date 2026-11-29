import supabase from './db-client.js';
import { PLAN_LIMITS, ensureProfile, preflight, requireUser, startOfUtcDay } from './auth-util.js';
import { composeReply, estimateTokens } from './engine.js';
import { GEMINI_MODEL, geminiKey, publicGeminiError, streamGemini } from './gemini.js';
import { detectLanguage, languageInstruction } from './language.js';
import { acquireSlot, loadAiSettings, releaseSlot } from './ai-config.js';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  if (req.method === 'GET') {
    return res.status(200).json({
      provider: 'gemini',
      model: GEMINI_MODEL,
      configured: Boolean(geminiKey()),
      openaiConfigured: Boolean(process.env.OPENAI_API_KEY),
      anthropicConfigured: false,
      mode: geminiKey() ? 'gemini' : process.env.OPENAI_API_KEY ? 'openai' : 'free',
      status: geminiKey() ? 'untested' : 'missing',
      streaming: true,
      customKeys: false,
    });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const user = await requireUser(req, res);
  if (!user) return;

  if (req.body && ['apiKey', 'api_key', 'openaiKey', 'geminiKey', 'anthropicKey', 'groqKey'].some((name) => name in req.body)) {
    return res.status(400).json({ error: 'Custom API keys are not accepted. Free mode answers without a key.' });
  }
  const { conversationId, content, attachments, model, speed, tool, regenerate } = req.body || {};
  if (!conversationId) return res.status(400).json({ error: 'Missing conversation.' });
  const text = String(content || '').trim();
  if (!regenerate && !text && !(attachments && attachments.length)) {
    return res.status(400).json({ error: 'Write a message first.' });
  }

  try {
    const profile = await ensureProfile(user);
    const { data: flags } = await supabase.from('account_flags').select('*').eq('user_id', user.id).maybeSingle();
    if (flags?.suspended) return res.status(403).json({ error: 'This account is suspended.' });
    let activePlan = profile.plan || 'free';
    if (flags?.plan_expires_at && new Date(flags.plan_expires_at).getTime() < Date.now() && activePlan !== 'free') {
      activePlan = 'free';
      await supabase.from('profiles').update({ plan: 'free' }).eq('user_id', user.id);
      await supabase.from('account_flags').update({ plan_expires_at: null, updated_at: new Date().toISOString() }).eq('user_id', user.id);
    }
    const { data: control } = await supabase.from('plan_controls').select('daily_limit, enabled').eq('slug', activePlan).maybeSingle();
    if (control?.enabled === false) return res.status(403).json({ error: 'This plan is disabled. Ask the owner to restore it.' });
    const planLimit = flags?.custom_daily_limit || control?.daily_limit || PLAN_LIMITS[activePlan] || PLAN_LIMITS.free;
    const limit = planLimit;
    const { count, error: countErr } = await supabase
      .from('usage_events')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .in('event_type', ['chat', 'gemini_chat'])
      .gte('created_at', startOfUtcDay());
    if (countErr) throw countErr;
    const ai = await loadAiSettings();
    if (geminiKey() && !ai.enabled) return res.status(503).json({ error: 'The shared Gemini service stays off until the owner connection test succeeds.' });
    const userCap = Math.min(limit, ai.per_user_daily_limit);
    if ((count || 0) >= userCap) {
      return res.status(429).json({ error: `Daily limit reached (${userCap} messages). This shared connection is not unlimited.` });
    }
    const { count: globalCount, error: globalErr } = await supabase
      .from('usage_events')
      .select('id', { count: 'exact', head: true })
      .eq('event_type', 'gemini_chat')
      .gte('created_at', startOfUtcDay());
    if (globalErr) throw globalErr;
    if ((globalCount || 0) >= ai.daily_global_limit) {
      return res.status(429).json({ error: 'The shared daily AI limit is reached. Try again tomorrow so one account cannot use the whole quota.' });
    }

    const { data: convo, error: cErr } = await supabase.from('conversations').select('*').eq('id', conversationId).eq('user_id', user.id).maybeSingle();
    if (cErr) throw cErr;
    if (!convo) return res.status(404).json({ error: 'Conversation not found.' });

    const { data: history, error: hErr } = await supabase.from('messages').select('*').eq('conversation_id', conversationId).order('id', { ascending: true });
    if (hErr) throw hErr;
    let thread = history || [];

    if (regenerate) {
      const lastAssistant = [...thread].reverse().find((m) => m.role === 'assistant');
      if (lastAssistant) {
        await supabase.from('messages').delete().eq('id', lastAssistant.id).eq('user_id', user.id);
        thread = thread.filter((m) => m.id !== lastAssistant.id);
      }
      const lastUser = [...thread].reverse().find((m) => m.role === 'user');
      if (!lastUser) return res.status(400).json({ error: 'Nothing to regenerate.' });
    } else {
      const userMsg = {
        conversation_id: Number(conversationId),
        user_id: user.id,
        role: 'user',
        content: text || (attachments?.length ? `Attached ${attachments.length} file${attachments.length > 1 ? 's' : ''}.` : ''),
        attachments: attachments || null,
        model: model || convo.model || 'pro',
        provider: 'user',
        created_at: new Date().toISOString(),
      };
      const { data: savedUser, error: uErr } = await supabase.from('messages').insert(userMsg).select().single();
      if (uErr) throw uErr;
      thread = [...thread, savedUser];
      const titleSeed = (text || attachments?.[0]?.name || 'New chat').replace(/\s+/g, ' ').trim();
      const patch = {
        updated_at: new Date().toISOString(),
        model: model || convo.model,
        speed: speed !== false,
      };
      if (!convo.title || convo.title === 'New chat') patch.title = titleSeed.slice(0, 52);
      await supabase.from('conversations').update(patch).eq('id', conversationId).eq('user_id', user.id);
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': '*',
    });

    let aborted = false;
    res.on('close', () => {
      if (!res.writableEnded) aborted = true;
    });

    const chosenModel = model || convo.model || 'pro';
    const fast = speed !== false && chosenModel !== 'core';
    const lastUserMsg = [...thread].reverse().find((m) => m.role === 'user');
    const atts = attachments?.length ? attachments : lastUserMsg?.attachments || [];
    let full = '';
    let provider = 'nexora-core';

    const writeToken = (token) => {
      if (aborted) return;
      full += token;
      res.write(`data: ${JSON.stringify({ token })}\n\n`);
    };

    let geminiError = '';
    let slotId = null;
    if (geminiKey()) {
      slotId = await acquireSlot(user.id, ai.max_concurrent);
      if (!slotId) {
        if (!aborted) {
          res.write(`data: ${JSON.stringify({ error: 'Too many people are chatting at once. Wait a moment and try again.' })}\n\n`);
          res.end();
        }
        return;
      }
      try {
        const language = detectLanguage(thread);
        const gemini = await streamGemini({
          messages: thread.filter((m) => m.role === 'user' || m.role === 'assistant').map((m) => ({ role: m.role, content: m.content })),
          attachments: atts,
          instruction: languageInstruction(language),
          model: ai.model,
        });
        if (gemini.stream) {
          provider = 'gemini';
          const started = Date.now();
          for await (const chunk of gemini.stream) {
            if (aborted) break;
            if (Date.now() - started > 30000) {
              geminiError = 'Gemini did not finish within 30 seconds.';
              break;
            }
            const token = chunk.text || '';
            if (token) writeToken(token);
          }
        }
      } catch (err) {
        console.error('Gemini request failed');
        geminiError = publicGeminiError(err);
        if (ai.quota_warnings && /quota/i.test(geminiError)) {
          geminiError = `${geminiError} The shared quota is protected so one account cannot use it all.`;
        }
        provider = 'gemini';
        await supabase.from('usage_events').insert({
          user_id: user.id,
          event_type: 'gemini_error',
          tokens: 0,
          model: ai.model,
          provider: 'gemini',
          created_at: new Date().toISOString(),
        });
      } finally {
        await releaseSlot(slotId);
      }
    }

    if (geminiKey() && !full && !geminiError) geminiError = 'Gemini returned an empty response.';
    if (geminiKey() && geminiError && !full) {
      if (!aborted) {
        res.write(`data: ${JSON.stringify({ error: geminiError })}\n\n`);
        res.end();
      }
      return;
    }

    if (!full && process.env.OPENAI_API_KEY) {
      try {
        provider = 'openai';
        const response = await fetch('https://api.openai.com/v1/responses', {
          method: 'POST',
          headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'gpt-4.1-mini',
            stream: true,
            input: thread.filter((m) => m.role === 'user' || m.role === 'assistant').map((m) => ({ role: m.role, content: m.content })),
          }),
        });
        if (!response.ok) throw new Error('OpenAI request failed');
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        const started = Date.now();
        while (Date.now() - started < 30000) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split('\n');
          buf = lines.pop() || '';
          for (const line of lines) {
            if (!line.trim().startsWith('data:')) continue;
            const raw = line.trim().slice(5).trim();
            if (!raw || raw === '[DONE]') continue;
            try {
              const evt = JSON.parse(raw);
              if (typeof evt.delta === 'string') writeToken(evt.delta);
            } catch { /* ignore */ }
          }
        }
      } catch (err) {
        console.error('OpenAI request failed');
        provider = 'nexora-core';
      }
    }

    if (!full && !geminiKey()) {
      provider = 'nexora-core';
      const reply = composeReply({
        messages: thread.map((m) => ({ role: m.role, content: m.content, attachments: m.attachments })),
        speed: !!fast,
        tool: tool || 'auto',
        attachments: atts,
        model: chosenModel,
        language: detectLanguage(thread),
      });
      const parts = reply.split(/(\s+)/);
      for (const part of parts) {
        if (aborted) break;
        writeToken(part);
        if (part.trim()) await sleep(fast ? 12 : 22);
      }
    }

    if (!full) {
      if (!aborted) {
        res.write(`data: ${JSON.stringify({ error: geminiError || 'Gemini returned no text. No reply was invented.' })}\n\n`);
        res.end();
      }
      return;
    }

    let messageId = null;
    if (full.trim()) {
      const { data: saved, error: sErr } = await supabase.from('messages').insert({
        conversation_id: Number(conversationId),
        user_id: user.id,
        role: 'assistant',
        content: full,
        attachments: null,
        model: chosenModel,
        provider,
        created_at: new Date().toISOString(),
      }).select().single();
      if (sErr) console.error(sErr);
      messageId = saved?.id || null;
      await supabase.from('usage_events').insert({
        user_id: user.id,
        event_type: provider === 'gemini' ? 'gemini_chat' : 'chat',
        tokens: estimateTokens(text) + estimateTokens(full),
        model: provider === 'gemini' ? ai.model : chosenModel,
        provider,
        created_at: new Date().toISOString(),
      });
      await supabase.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', conversationId);
    }

    if (!aborted) {
      res.write(`data: ${JSON.stringify({ done: true, messageId, provider, model: chosenModel, conversationId: Number(conversationId) })}\n\n`);
      res.end();
    }
  } catch (err) {
    console.error(err);
    if (!res.headersSent) return res.status(500).json({ error: err.message || 'Chat failed' });
    try {
      res.write(`data: ${JSON.stringify({ error: err.message || 'Chat failed' })}\n\n`);
      res.end();
    } catch { /* already closed */ }
  }
}
