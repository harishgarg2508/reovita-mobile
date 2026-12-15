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
let loading: Promise<LlamaContext> | null = null;

function modelPath(): string {
  const spec = MODEL_CATALOG.find((m) => m.id === 'medgemma-4b');
  if (!spec) throw new Error('MedGemma 4B is not in the catalog.');
  const file = new File(new Directory(Paths.document, 'models'), spec.fileName);
  return file.uri.replace(/^file:\/\//, '');
}

export function isMedGemmaLoaded(): boolean {
  return context !== null;
}

// Loads the model once and keeps it in memory for the next questions.
async function loadMedGemma(): Promise<LlamaContext> {
  if (context) return context;
  if (!loading) {
    loading = import('llama.rn')
      .then(({ initLlama }) => initLlama({ model: modelPath(), n_ctx: 2048, n_gpu_layers: 0, use_mlock: false }) as Promise<LlamaContext>)
      .then((ctx) => {
        context = ctx;
        return ctx;
      })
      .finally(() => {
        loading = null;
      });
  }
  return loading;
}

export type ChatTurn = { role: 'user' | 'assistant'; content: string };

// Answers the last question in the chat. Earlier turns are sent too, so follow-up questions have context.
export async function askMedGemma(history: ChatTurn[]): Promise<string> {
  const ctx = await loadMedGemma();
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
  await ctx.release();
}
