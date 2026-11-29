import { CreateMLCEngine, type MLCEngine } from '@mlc-ai/web-llm';

export const LOCAL_MODELS = [
  'Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
  'SmolLM2-360M-Instruct-q4f16_1-MLC',
  'Llama-3.2-1B-Instruct-q4f16_1-MLC',
];

type GpuNavigator = Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } };

export async function checkWebGPU(): Promise<{ ok: boolean; message: string }> {
  const nav = navigator as GpuNavigator;
  if (!nav.gpu) {
    return {
      ok: false,
      message: 'This browser has no WebGPU. The local model cannot run here. Desktop Chrome or Edge on Windows or macOS usually works. iPhone Safari and most in-app webviews do not. Android Chrome works only when WebGPU is switched on.',
    };
  }
  try {
    const adapter = await nav.gpu.requestAdapter();
    if (!adapter) {
      return { ok: false, message: 'WebGPU is present, but this device did not provide a GPU adapter. The model will not start.' };
    }
  } catch {
    return { ok: false, message: 'WebGPU failed to start on this device. Try a desktop Chrome or Edge window, not a mobile webview.' };
  }
  return { ok: true, message: 'WebGPU adapter found on this device.' };
}

let engine: MLCEngine | null = null;
let loadedModel = '';

export async function loadLocalModel(modelId: string, onProgress?: (progress: number, text: string) => void) {
  const support = await checkWebGPU();
  if (!support.ok) throw new Error(support.message);
  if (engine && loadedModel === modelId) return engine;
  if (engine) {
    await engine.unload();
    engine = null;
  }
  engine = await CreateMLCEngine(modelId, {
    initProgressCallback: (report) => onProgress?.(report.progress, report.text),
  });
  loadedModel = modelId;
  return engine;
}

export async function stopLocal() {
  try { await engine?.interruptGenerate(); } catch { /* already idle */ }
}

export async function streamLocal({
  modelId,
  instructions,
  history,
  onToken,
  onProgress,
}: {
  modelId: string;
  instructions: string;
  history: { role: 'user' | 'assistant'; content: string }[];
  onToken: (text: string) => void;
  onProgress?: (progress: number, text: string) => void;
}) {
  const ready = await loadLocalModel(modelId, onProgress);
  const stream = await ready.chat.completions.create({
    stream: true,
    messages: [
      { role: 'system', content: instructions },
      ...history.map((item) => ({ role: item.role, content: item.content })),
    ],
  });
  let acc = '';
  for await (const chunk of stream) {
    const token = chunk.choices[0]?.delta?.content || '';
    if (!token) continue;
    acc += token;
    onToken(acc);
  }
  return acc;
}
