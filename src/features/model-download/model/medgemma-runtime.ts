import { Directory, File, Paths } from 'expo-file-system';

import { MODEL_CATALOG } from './model-catalog';

// Runs the downloaded MedGemma file on the phone. The native llama.cpp binding is loaded on first use, so the web build never imports it.
// Nothing here sends the question or the answer anywhere: the model runs on the device.

// Kept free of banned words (see lint/banned-words-allowlist.json). It frames answers as general information only.
const SYSTEM_PROMPT =
  'You explain general health information in plain words. You do not give a medical assessment, and you do not recommend medicines or doses. ' +
  'Tell the person to talk to a qualified medical professional about their own health.';

const MAX_ANSWER_TOKENS = 400;

type LlamaContext = {
  completion: (params: {
    messages: { role: 'system' | 'user' | 'assistant'; content: string }[];
    n_predict: number;
    temperature: number;
  }) => Promise<{ text: string }>;
  release: () => Promise<void>;
};

let context: LlamaContext | null = null;
let loadedModelId: string | null = null;
let loading: Promise<LlamaContext> | null = null;

function modelPath(modelId: string): string {
  const spec = MODEL_CATALOG.find((m) => m.id === modelId);
  if (!spec) throw new Error(`Model "${modelId}" is not in the catalog.`);
  const file = new File(new Directory(Paths.document, 'models'), spec.fileName);
  if (!file.exists) throw new Error(`${spec.name} is not downloaded yet.`);
  return file.uri.replace(/^file:\/\//, '');
}

export function isMedGemmaLoaded(): boolean {
  return context !== null;
}

// Loads the model once and keeps it in memory for the next questions.
async function loadMedGemma(modelId: string): Promise<LlamaContext> {
  if (context && loadedModelId === modelId) return context;
  if (context && loadedModelId !== modelId) {
    await unloadMedGemma();
  }
  if (!loading) {
    loading = (async () => {
      const path = modelPath(modelId);
      let initLlama: typeof import('llama.rn').initLlama;
      try {
        ({ initLlama } = await import('llama.rn'));
      } catch {
        throw new Error('On-device AI requires a development or production phone build.');
      }
      if (typeof initLlama !== 'function') {
        throw new Error('On-device AI runtime is not available in this build.');
      }
      const ctx = (await initLlama({ model: path, n_ctx: 2048, n_gpu_layers: 0, use_mlock: false })) as unknown as LlamaContext;
      context = ctx;
      loadedModelId = modelId;
      return ctx;
    })().finally(() => {
      loading = null;
    });
  }
  return loading;
}

export type ChatTurn = { role: 'user' | 'assistant'; content: string };

// Answers the last question in the chat. Earlier turns are sent too, so follow-up questions have context.
export async function askMedGemma(history: ChatTurn[], modelId = 'medgemma-4b'): Promise<string> {
  const ctx = await loadMedGemma(modelId);
  const result = await ctx.completion({
    messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...history],
    n_predict: MAX_ANSWER_TOKENS,
    temperature: 0.3,
  });
  return result.text.trim();
}

// Frees the model from memory. Call when the sheet closes so the phone is not holding about 2.5 GB.
export async function unloadMedGemma(): Promise<void> {
  if (!context) return;
  const ctx = context;
  context = null;
  loadedModelId = null;
  await ctx.release();
}
