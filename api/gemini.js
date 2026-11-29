import { GoogleGenAI } from '@google/genai';
import supabase from './db-client.js';
import { ensureProfile, isOwnerAccount, preflight, requireUser } from './auth-util.js';

export const GEMINI_MODEL = 'gemini-3.8-flash';

export function geminiKey() {
  const key = process.env.GEMINI_API_KEY;
  return key && String(key).trim() ? String(key).trim() : '';
}

export function geminiStatus() {
  return {
    provider: 'gemini',
    model: GEMINI_MODEL,
    configured: Boolean(geminiKey()),
    status: geminiKey() ? 'untested' : 'missing',
  };
}

export function publicGeminiError(err) {
  const raw = String(err?.message || err || '');
  const lower = raw.toLowerCase();
  if (!geminiKey()) return 'Gemini key is missing.';
  if (lower.includes('quota') || lower.includes('resource_exhausted') || raw.includes('429')) {
    return 'Gemini quota limit reached. Try again later.';
  }
  if (lower.includes('api key') || lower.includes('api_key_invalid') || lower.includes('permission_denied') || raw.includes('401') || raw.includes('403')) {
    return 'Gemini rejected the server key.';
  }
  if (lower.includes('not found') || lower.includes('model')) {
    return `Gemini model ${GEMINI_MODEL} is unavailable.`;
  }
  return 'Gemini request failed.';
}

async function imagePart(file) {
  if (!file?.url || file.kind !== 'image') return null;
  const res = await fetch(file.url);
  if (!res.ok) return null;
  const mime = file.mime || res.headers.get('content-type') || 'image/jpeg';
  if (!mime.startsWith('image/')) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length || buf.length > 3.5 * 1024 * 1024) return null;
  return { inlineData: { mimeType: mime.split(';')[0], data: buf.toString('base64') } };
}

export async function toGeminiContents(messages, attachments) {
  const contents = [];
  for (let i = 0; i < messages.length; i++) {
    const message = messages[i];
    if (message.role !== 'user' && message.role !== 'assistant') continue;
    const isLast = i === messages.length - 1;
    const files = isLast ? attachments || [] : [];
    const parts = [];
    const extra = files.filter((file) => file?.excerpt).map((file) => `Attached ${file.name}:\n${String(file.excerpt).slice(0, 6000)}`).join('\n\n');
    const text = [message.content || '', extra].filter(Boolean).join('\n\n');
    if (text) parts.push({ text });
    if (isLast) {
      for (const file of files.filter((item) => item.kind === 'image')) {
        try {
          const part = await imagePart(file);
          if (part) parts.push(part);
        } catch { /* image fetch failed; text still goes through */ }
      }
    }
    if (!parts.length) continue;
    contents.push({ role: message.role === 'assistant' ? 'model' : 'user', parts });
  }
  return contents;
}

export const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'];

export async function streamGemini({ messages, attachments, signal, instruction, model }) {
  const key = geminiKey();
  if (!key) return { missing: true };
  const chosen = GEMINI_MODELS.includes(model) ? model : GEMINI_MODEL;
  const ai = new GoogleGenAI({ apiKey: key });
  const contents = await toGeminiContents(messages, attachments);
  const stream = await ai.models.generateContentStream({
    model: chosen,
    contents,
    config: { abortSignal: signal, systemInstruction: instruction },
  });
  return { stream, model: chosen };
}

export async function testGemini() {
  const key = geminiKey();
  if (!key) return { status: 'missing', model: GEMINI_MODEL, message: 'GEMINI_API_KEY is not set on the server.' };
  try {
    const ai = new GoogleGenAI({ apiKey: key });
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: 'Reply with the single word pong.',
    });
    const text = String(response.text || '').trim();
    if (!text) return { status: 'error', model: GEMINI_MODEL, message: 'Gemini returned an empty response.' };
    return { status: 'connected', model: GEMINI_MODEL, message: 'Gemini answered the connection test.' };
  } catch (err) {
    return { status: 'error', model: GEMINI_MODEL, message: publicGeminiError(err) };
  }
}

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    const user = await requireUser(req, res);
    if (!user) return;
    const profile = await ensureProfile(user);
    if (!isOwnerAccount(user, profile)) return res.status(403).json({ error: 'Owner access only.' });
    if (req.method === 'GET') return res.status(200).json(geminiStatus());
    if (req.method === 'POST') {
      const result = await testGemini();
      if (result.status === 'connected') {
        await supabase.from('ai_settings').update({ enabled: true, updated_at: new Date().toISOString() }).eq('id', 1);
        result.enabled = true;
      }
      return res.status(200).json(result);
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Gemini status failed');
    return res.status(500).json({ status: 'error', message: 'Gemini status check failed.' });
  }
}
