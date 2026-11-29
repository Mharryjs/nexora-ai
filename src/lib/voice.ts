/**
 * Voice output settings shared by the chat and the Admin console.
 * Stored in localStorage so Admin changes apply to the live chat instantly.
 */

const VOICE_KEY = 'nexora-voice';
const PITCH_KEY = 'nexora-voice-pitch';
const RATE_KEY = 'nexora-voice-rate';

export type VoiceSettings = {
  /** voiceURI of the chosen voice, or '' for automatic female voice. */
  voiceURI: string;
  pitch: number;
  rate: number;
};

export function getVoiceSettings(): VoiceSettings {
  const pitch = Number(localStorage.getItem(PITCH_KEY));
  const rate = Number(localStorage.getItem(RATE_KEY));
  return {
    voiceURI: localStorage.getItem(VOICE_KEY) || '',
    pitch: Number.isFinite(pitch) && pitch > 0 ? Math.min(2, Math.max(0, pitch)) : 1.05,
    rate: Number.isFinite(rate) && rate > 0 ? Math.min(2, Math.max(0.1, rate)) : 0.95,
  };
}

export function saveVoiceSettings(patch: Partial<VoiceSettings>) {
  if (patch.voiceURI !== undefined) localStorage.setItem(VOICE_KEY, patch.voiceURI);
  if (patch.pitch !== undefined) localStorage.setItem(PITCH_KEY, String(patch.pitch));
  if (patch.rate !== undefined) localStorage.setItem(RATE_KEY, String(patch.rate));
}

/** English voices available in this browser, best female neural voices first. */
export function listEnglishVoices(): SpeechSynthesisVoice[] {
  const voices = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
  return voices
    .filter((v) => /^en/i.test(v.lang) || /google|microsoft|natural/i.test(v.name))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Resolve the saved (or best default) voice for the current browser. */
export function resolveVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
  if (!voices.length) return null;
  const { voiceURI } = getVoiceSettings();
  if (voiceURI) {
    const exact = voices.find((v) => v.voiceURI === voiceURI);
    if (exact) return exact;
    // Legacy short names saved by older settings screens.
    const hint = voiceURI === 'google-female' ? /google .*female/i : new RegExp(voiceURI.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const hinted = voices.find((v) => hint.test(v.name) && /^en/i.test(v.lang));
    if (hinted) return hinted;
  }
  const ranked = [/google uk english female/i, /google us english female/i, /microsoft .*natural.*female/i, /microsoft aria/i, /microsoft jenny/i, /microsoft zira/i, /samantha/i, /female/i];
  for (const pattern of ranked) {
    const hit = voices.find((v) => pattern.test(`${v.name} ${v.voiceURI}`) && /^en/i.test(v.lang));
    if (hit) return hit;
  }
  return voices.find((v) => /^en/i.test(v.lang)) || voices[0];
}

function plainForSpeech(text: string) {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[#>*_`~|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Speak text with the configured voice. Returns false when unsupported. */
export function speak(text: string): boolean {
  if (!window.speechSynthesis) return false;
  const start = () => {
    window.speechSynthesis.cancel();
    const settings = getVoiceSettings();
    const utter = new SpeechSynthesisUtterance(plainForSpeech(text).slice(0, 1800));
    const voice = resolveVoice();
    if (voice) utter.voice = voice;
    utter.pitch = settings.pitch;
    utter.rate = settings.rate;
    window.speechSynthesis.speak(utter);
  };
  if (window.speechSynthesis.getVoices().length) start();
  else window.speechSynthesis.addEventListener('voiceschanged', start, { once: true });
  return true;
}
