// On-device models the person can download to this phone. Files are stored in the app's document folder under `models/`.
// `sourceUrl` is the GGUF file on Hugging Face. The 4B model is published by Google as a gated repo (login and terms needed);
// this entry uses the ungated Unsloth GGUF conversion of the same weights, which is under the same Health AI Developer
// Foundations terms. The Q4_K_M quant is the chosen size; the image projector (mmproj) is not downloaded, so the model is text-only.
export type ModelSpec = {
  id: string;
  name: string;
  summary: string;
  sizeLabel: string;
  fileName: string;
  sourceUrl: string | null;
  accessNote: string;
};

export const MODEL_CATALOG: ModelSpec[] = [
  {
    id: 'medgemma-4b',
    name: 'MedGemma 4B',
    summary: 'A medical language model for answering health questions. It provides information only and does not replace a clinician.',
    sizeLabel: 'About 2.4 GB',
    fileName: 'medgemma-4b-it-Q4_K_M.gguf',
    sourceUrl: 'https://huggingface.co/unsloth/medgemma-4b-it-GGUF/resolve/main/medgemma-4b-it-Q4_K_M.gguf',
    accessNote: 'Governed by the Health AI Developer Foundations terms of use.',
  },
];
