import { BY_ID } from "./philosophers";

export type GenerateOptions = {
  authorId: string;
  prompt: string;
  temperature: number;
  maxTokens: number;
  signal: AbortSignal;
  onText: (chunk: string) => void; // called with each new piece of text as it arrives
};

export type EngineStatus =
  | { state: "checking" } // looking for model/manifest.json
  | { state: "mock" }
  | { state: "loading"; stage: "runtime" | "model"; loaded: number; total: number }
  | { state: "ready"; backend: string }
  | { state: "unsupported"; message: string };

export interface Engine {
  /** True while the real model isn't connected: every passage is labelled "Mock-up". */
  readonly isMock: boolean;
  generate(options: GenerateOptions): Promise<void>;
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      resolve();
    });
  });

/**
 * Stand-in used until the trained model is exported. It streams a fixed,
 * clearly labelled placeholder so the interface can be built and tested.
 * It never imitates a philosopher.
 */
export class MockEngine implements Engine {
  readonly isMock = true;

  async generate({ authorId, signal, onText }: GenerateOptions) {
    const name = BY_ID[authorId]?.name ?? "The philosopher";
    const text =
      ` [Mock-up: the trained model isn't connected yet. When it is, ${name} ` +
      `will carry your thought on here, a few words at a time.]`;
    for (const word of text.match(/\s*\S+/g) ?? []) {
      if (signal.aborted) return;
      await sleep(45, signal);
      if (signal.aborted) return;
      onText(word);
    }
  }
}
