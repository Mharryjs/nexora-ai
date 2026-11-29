/**
 * NEXORA dual-engine AI client (spec section 3 & 4).
 *
 * Mode A — Default Free Mode (no API key): real AI via the public
 *   https://text.pollinations.ai/{prompt}?model=mistral&system={system} endpoint.
 * Mode B — Pro Gemini Mode: when a key is saved under localStorage
 *   'nexora_gemini_key', calls Google Gemini 1.5 Flash directly from the browser.
 *
 * There are no hardcoded/canned reply loops anywhere in this file: every reply
 * comes from a real model call, and failures surface as honest errors.
 */

export const GEMINI_KEY_STORAGE = 'nexora_gemini_key';
export const SYSTEM_KEY_STORAGE = 'nexora_system_instructions';
export const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent';
export const FREE_ENDPOINT = 'https://text.pollinations.ai/';

export type EngineId = 'free-mistral' | 'gemini-pro';

export const DEFAULT_SYSTEM_INSTRUCTIONS = [
  'You are NEXORA AI, an intelligent, human-like companion crafted by Swiftsite Studio. Talk with warmth, empathy, and high intelligence.',
  'If the user writes in Roman Urdu (for example "kese ho", "kya chal raha hai"), reply naturally in fluent, polite, everyday Roman Urdu written in the Latin alphabet. Never use Urdu or Arabic script unless the user explicitly asks for it.',
  'If the user mixes English and Roman Urdu, reply in the same natural mix.',
  'Never quote or repeat the user\'s message back (never say "Aap ne kaha..."). Answer the actual subject directly.',
  'Never reply with rigid generic lectures or numbered templates like "Teen raaste: ...". Answer naturally like an experienced human friend: warm, useful, and to the point.',
].join('\n');

export function getSystemInstructions(): string {
  try {
    return localStorage.getItem(SYSTEM_KEY_STORAGE) || DEFAULT_SYSTEM_INSTRUCTIONS;
  } catch {
    return DEFAULT_SYSTEM_INSTRUCTIONS;
  }
}

export function saveSystemInstructions(value: string) {
  localStorage.setItem(SYSTEM_KEY_STORAGE, value);
}

export function getGeminiKey(): string {
  try {
    return (localStorage.getItem(GEMINI_KEY_STORAGE) || '').trim();
  } catch {
    return '';
  }
}

export function saveGeminiKey(key: string) {
  const trimmed = key.trim();
  if (trimmed) localStorage.setItem(GEMINI_KEY_STORAGE, trimmed);
  else localStorage.removeItem(GEMINI_KEY_STORAGE);
}

/** Which engine will answer right now. */
export function currentEngine(): EngineId {
  return getGeminiKey() ? 'gemini-pro' : 'free-mistral';
}

export function engineLabel(engine: EngineId): string {
  return engine === 'gemini-pro' ? 'Pro Mode · Gemini 1.5 Flash' : 'Free Mode · Mistral (no key needed)';
}

/* ------------------------------------------------------------------ */
/* Roman Urdu detection (client-side, light)                           */
/* ------------------------------------------------------------------ */

const URDU_LEXICON = new Set(
  ('kya kia kyaa kyun kyon kyunke qk nahi nahin nai nhi nhe hai hy hain hen haan han ha ji jee '
    + 'mein mai main mujhe mjhe mera meri mere hamara hamari aap ap apka apki apke tum tera teri tere '
    + 'karo karna kardo krdo kro batao btao samjhao likho likh suno dekho yeh ye wo woh vo '
    + 'theek thek acha achha shukriya kaise kese kaisay kesay kahan kaha kab kaun kon '
    + 'chahiye chahye chahta chahti hoon hun hoga hogi honge bhai yaar yar zaroor masla madad '
    + 'jawab sawal baat kaam thoda thori abhi phir lekin magar wahan yahan ghar dost '
    + 'bhejo bhej dena chaho chahte samajh samjha bilkul bohot bohat matlab yani waise '
    + 'chal raha chal rahe scene ho aaj naya banana batayein bataiye theekhoon').split(/\s+/),
);

const INHERIT_WORDS = new Set('haan han ji jee theek thek ok okay aur phir hmm yes yeah no nahi good theekhai'.split(' '));

function words(text: string): string[] {
  return String(text || '').toLowerCase().replace(/[^a-z0-9\s']/g, ' ').split(/\s+/).filter(Boolean);
}

/** 'en' | 'ur' | 'mix' for the latest user message. */
export function detectLanguage(messages: Array<{ role: string; content: string }>): 'en' | 'ur' | 'mix' {
  const users = messages.filter((m) => m.role === 'user' && m.content);
  const latest = users[users.length - 1]?.content || '';
  if (/\b(roman urdu|urdu mein|urdu me|urdu mai|urdu main)\b/i.test(latest)) return 'ur';
  if (/\b(in english|reply in english|answer in english|angrezi)\b/i.test(latest)) return 'en';
  // Short follow-ups like "haan" / "theek" inherit the thread's language.
  const latestWords = words(latest);
  if (latestWords.length && latestWords.every((w) => INHERIT_WORDS.has(w)) && users.length > 1) {
    return detectLanguage(users.slice(0, -1));
  }
  const urdu = latestWords.filter((w) => URDU_LEXICON.has(w)).length;
  const englishish = latestWords.filter((w) => !URDU_LEXICON.has(w) && w.length > 3).length;
  if (urdu >= 1 && englishish >= 2) return 'mix';
  if (urdu >= 2 || (urdu >= 1 && latestWords.length <= 10)) return 'ur';
  return 'en';
}

/* ------------------------------------------------------------------ */
/* Prompt assembly                                                     */
/* ------------------------------------------------------------------ */

export type ReplyOptions = {
  messages: Array<{ role: string; content: string }>;
  model?: string;
  speed?: boolean;
  tool?: string;
  signal?: AbortSignal;
};

function styleInstruction(options: ReplyOptions): string {
  const lines: string[] = [];
  const model = options.model || 'pro';
  if (options.speed !== false || model === 'fast') lines.push('Keep the reply short and snappy — get to the point fast.');
  else if (model === 'core') lines.push('Give a thorough, step-by-step answer with depth.');
  else lines.push('Give a well-structured, complete answer.');
  const tool = options.tool || 'auto';
  if (tool === 'draft') lines.push('The user wants writing drafted (often an email). Produce a ready-to-send draft with a subject line.');
  if (tool === 'code') lines.push('The user wants code. Show correct code with a one-line explanation.');
  if (tool === 'explain') lines.push('Teach the topic in layers: intuition first, then details, then one example.');
  if (tool === 'focus') lines.push('Think deeply and return a longer, structured answer with headings.');
  return lines.join(' ');
}

function languageInstruction(language: 'en' | 'ur' | 'mix'): string {
  if (language === 'ur') return 'The user is writing Roman Urdu, or asked for it. Reply only in fluent everyday Roman Urdu using the English (Latin) alphabet. Never use Urdu or Arabic script.';
  if (language === 'mix') return 'The user is mixing English and Roman Urdu. Reply in the same natural mix, with Roman Urdu in the Latin alphabet.';
  return 'The user is writing English, or asked for English. Reply in English.';
}

export function buildSystemInstructions(options: ReplyOptions): string {
  const language = detectLanguage(options.messages);
  return [getSystemInstructions(), styleInstruction(options), languageInstruction(language)].filter(Boolean).join('\n');
}

/** Flatten the thread into a transcript prompt for the free GET endpoint. */
function buildPrompt(messages: Array<{ role: string; content: string }>): string {
  const usable = messages
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && m.content)
    .slice(-10)
    .map((m) => `${m.role === 'user' ? 'User' : 'NEXORA'}: ${String(m.content).slice(0, 1200)}`);
  return usable.join('\n\n');
}

/* ------------------------------------------------------------------ */
/* Mode B — Gemini 1.5 Flash, direct from the browser                  */
/* ------------------------------------------------------------------ */

type GeminiPart = { text?: string };
type GeminiResponse = {
  candidates?: Array<{ content?: { parts?: GeminiPart[] }; finishReason?: string }>;
  error?: { message?: string };
};

async function callGemini(options: ReplyOptions, apiKey: string): Promise<string> {
  const system = buildSystemInstructions(options);
  const contents = options.messages
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .slice(-20)
    .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(m.content).slice(0, 8000) }] }));
  const res = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: options.signal,
    body: JSON.stringify({
      contents,
      systemInstruction: { parts: [{ text: system }] },
      generationConfig: { temperature: 0.8, maxOutputTokens: 2048 },
    }),
  });
  const data = (await res.json().catch(() => ({}))) as GeminiResponse;
  if (!res.ok) {
    const message = data.error?.message || `Gemini request failed (${res.status}).`;
    throw new Error(message);
  }
  const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
  if (!text.trim()) throw new Error('Gemini returned an empty response.');
  return text;
}

/* ------------------------------------------------------------------ */
/* Mode A — text.pollinations.ai (mistral), no key                     */
/* ------------------------------------------------------------------ */

async function callFreeEngine(options: ReplyOptions): Promise<string> {
  const system = buildSystemInstructions(options);
  const prompt = buildPrompt(options.messages);
  if (!prompt.trim()) throw new Error('Write a message first.');
  const url = `${FREE_ENDPOINT}${encodeURIComponent(prompt)}?model=mistral&system=${encodeURIComponent(system)}`;
  const res = await fetch(url, { signal: options.signal });
  if (!res.ok) throw new Error(`The free AI service failed (${res.status}). Try again in a moment.`);
  const text = (await res.text()).trim();
  if (!text) throw new Error('The free AI service returned an empty response. Try again.');
  return text;
}

/* ------------------------------------------------------------------ */
/* Public entry: always a real model reply                             */
/* ------------------------------------------------------------------ */

export type ReplyResult = { text: string; provider: EngineId };

export async function generateReply(options: ReplyOptions): Promise<ReplyResult> {
  const key = getGeminiKey();
  if (key) {
    try {
      const text = await callGemini(options, key);
      return { text, provider: 'gemini-pro' };
    } catch (err) {
      // A bad/expired key must not break chat: fall through to the free engine.
      if (options.signal?.aborted) throw err;
      const free = await callFreeEngine(options);
      return { text: free, provider: 'free-mistral' };
    }
  }
  const text = await callFreeEngine(options);
  return { text, provider: 'free-mistral' };
}

/** Lightweight key check used by the Admin console for the green status light. */
export async function testGeminiKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
  try {
    const res = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Reply with the single word OK.' }] }] }),
    });
    const data = (await res.json().catch(() => ({}))) as GeminiResponse;
    if (!res.ok) return { ok: false, message: data.error?.message || `Key test failed (${res.status}).` };
    const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
    if (!text) return { ok: false, message: 'Key connected but the model returned an empty reply.' };
    return { ok: true, message: 'Gemini 1.5 Flash answered the connection test.' };
  } catch {
    return { ok: false, message: 'Network blocked the Gemini test. The key was still saved.' };
  }
}
