// Runs the exported model in the visitor's browser with ONNX Runtime Web.
// WebGPU when the browser has it, otherwise single-threaded WebAssembly (GitHub Pages can't
// send the headers that multi-threaded WebAssembly needs).
import type * as Ort from "onnxruntime-web";
import type { Engine, GenerateOptions } from "./engine";
import { BASE_PATH } from "./philosophers";
import { BPETokenizer, type TokenizerFile } from "./tokenizer";

/** model/manifest.json, written by the notebook's export section. */
export type ModelManifest = {
  model_name: string;
  file: string; // e.g. orion-philosophy-v1.onnx
  bytes: number;
  block_size: number;
  n_layer: number;
  n_head: number;
  head_dim: number;
  author_token_ids: Record<string, number>;
  quantization: string;
};

export type LoadProgress = { stage: "runtime" | "model"; loaded: number; total: number };

const MODEL_DIR = `${BASE_PATH}/model`;
const ORT_DIR = `${BASE_PATH}/ort`;
// When the cache fills the context window, start again from the most recent tokens,
// keeping this many free so the restart doesn't happen on every token.
const REFILL_ROOM = 64;

export async function fetchManifest(): Promise<ModelManifest | null> {
  try {
    const res = await fetch(`${MODEL_DIR}/manifest.json`, { cache: "no-cache" });
    return res.ok ? ((await res.json()) as ModelManifest) : null;
  } catch {
    return null;
  }
}

/** Download a file, reporting progress as it arrives. */
async function download(url: string, expected: number, onProgress: (loaded: number, total: number) => void) {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Couldn't download ${url} (${res.status})`);
  const total = Number(res.headers.get("content-length")) || expected;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    onProgress(loaded, Math.max(total, loaded));
  }
  const out = new Uint8Array(loaded);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

async function hasWebGpu(): Promise<boolean> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
  if (!gpu) return false;
  try {
    return (await gpu.requestAdapter()) != null;
  } catch {
    return false;
  }
}

/** Why this browser can't run the model, or null if it should be able to. */
export function unsupportedReason(): string | null {
  if (typeof WebAssembly !== "object") return "This browser doesn't support WebAssembly, which the model needs to run.";
  return null;
}

function sample(logits: Float32Array, temperature: number): number {
  if (temperature <= 0) {
    let best = 0;
    for (let i = 1; i < logits.length; i++) if (logits[i] > logits[best]) best = i;
    return best;
  }
  // softmax(logits / temperature), then pick one token at random in proportion
  let max = -Infinity;
  for (const l of logits) max = Math.max(max, l / temperature);
  const p = new Float64Array(logits.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i++) sum += p[i] = Math.exp(logits[i] / temperature - max);
  let r = Math.random() * sum;
  for (let i = 0; i < p.length; i++) if ((r -= p[i]) <= 0) return i;
  return p.length - 1;
}

export class OnnxEngine implements Engine {
  readonly isMock = false;
  private queue: Promise<unknown> = Promise.resolve();

  private constructor(
    private readonly ort: typeof Ort,
    private readonly session: Ort.InferenceSession,
    private readonly tokenizer: BPETokenizer,
    private readonly manifest: ModelManifest,
    readonly backend: "WebGPU" | "WebAssembly",
  ) {}

  private static loading: Promise<OnnxEngine> | null = null;
  private static listeners = new Set<(p: LoadProgress) => void>();

  /**
   * Download and start the model. Every caller shares one load: WebGPU can't create two
   * sessions at once (React runs start-up effects twice in development, for example).
   */
  static load(manifest: ModelManifest, onProgress: (p: LoadProgress) => void): Promise<OnnxEngine> {
    OnnxEngine.listeners.add(onProgress);
    OnnxEngine.loading ??= OnnxEngine.loadNow(manifest, (p) => OnnxEngine.listeners.forEach((l) => l(p))).catch((e) => {
      OnnxEngine.loading = null; // allow a retry
      throw e;
    });
    return OnnxEngine.loading;
  }

  private static async loadNow(manifest: ModelManifest, onProgress: (p: LoadProgress) => void): Promise<OnnxEngine> {
    const reason = unsupportedReason();
    if (reason) throw new Error(reason);
    const webgpu = await hasWebGpu();
    onProgress({ stage: "runtime", loaded: 0, total: 1 });
    const file = webgpu ? "ort.webgpu.min.mjs" : "ort.wasm.min.mjs";
    const ort: typeof Ort = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `${ORT_DIR}/${file}`);
    ort.env.wasm.wasmPaths = `${location.origin}${ORT_DIR}/`;
    ort.env.wasm.numThreads = 1;
    ort.env.logLevel = "error"; // skip routine notices, such as shape maths being placed on the CPU

    const [tokenizerFile, modelBytes] = await Promise.all([
      fetch(`${MODEL_DIR}/tokenizer.json`).then((r) => {
        if (!r.ok) throw new Error(`Couldn't download the tokenizer (${r.status})`);
        return r.json() as Promise<TokenizerFile>;
      }),
      download(`${MODEL_DIR}/${manifest.file}`, manifest.bytes, (loaded, total) =>
        onProgress({ stage: "model", loaded, total }),
      ),
    ]);

    let session: Ort.InferenceSession | null = null;
    let backend: "WebGPU" | "WebAssembly" = "WebAssembly";
    if (webgpu) {
      try {
        session = await ort.InferenceSession.create(modelBytes, { executionProviders: ["webgpu"], logSeverityLevel: 3 });
        backend = "WebGPU";
      } catch (e) {
        console.warn("WebGPU couldn't run the model, using WebAssembly instead.", e);
      }
    }
    session ??= await ort.InferenceSession.create(modelBytes, { executionProviders: ["wasm"], logSeverityLevel: 3 });
    return new OnnxEngine(ort, session, new BPETokenizer(tokenizerFile), manifest, backend);
  }

  /** One forward pass: new tokens plus the cache of earlier ones -> next-token logits and the new cache. */
  private async step(ids: number[], past: Ort.Tensor) {
    const input = new this.ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]);
    const out = await this.session.run({ input_ids: input, past });
    input.dispose();
    return { logits: out.logits.data as Float32Array, present: out.present as Ort.Tensor };
  }

  private emptyCache() {
    const { n_layer, n_head, head_dim } = this.manifest;
    return new this.ort.Tensor("float32", new Float32Array(0), [n_layer, 2, 1, n_head, 0, head_dim]);
  }

  /** Run one job on the model at a time: a session can't safely run two at once. */
  private exclusive<T>(job: () => Promise<T>): Promise<T> {
    const run = this.queue.then(job);
    this.queue = run.catch(() => {});
    return run;
  }

  /** Next-token logits for a context, as the notebook computes them (used by the checks). */
  logitsFor(ids: number[]): Promise<Float32Array> {
    return this.exclusive(async () => {
      const { logits, present } = await this.step(ids, this.emptyCache());
      present.dispose();
      return logits.slice();
    });
  }

  encode(text: string) {
    return this.tokenizer.encode(text);
  }

  generate(options: GenerateOptions): Promise<void> {
    return this.exclusive(() => this.generateNow(options));
  }

  private async generateNow({ authorId, prompt, temperature, maxTokens, signal, onText }: GenerateOptions) {
    const authorToken = this.manifest.author_token_ids[authorId];
    if (authorToken === undefined) throw new Error(`Unknown philosopher ${authorId}`);
    const limit = this.manifest.block_size;
    const all = this.tokenizer.encode(prompt); // prompt + generated so far, without the author token
    const decoder = new TextDecoder("utf-8");

    // Like the notebook: the author token, then as much recent text as fits
    let context = [authorToken, ...all.slice(-(limit - 1))];
    let { logits, present } = await this.step(context, this.emptyCache());
    let cached = context.length;

    try {
      for (let n = 0; n < maxTokens && !signal.aborted; n++) {
        const next = sample(logits, temperature);
        all.push(next);
        const text = decoder.decode(this.tokenizer.bytes([next]), { stream: true });
        if (text) onText(text);
        if (signal.aborted || n === maxTokens - 1) break;

        if (cached >= limit) {
          // Window full: restart from the author token and the most recent text
          present.dispose();
          context = [authorToken, ...all.slice(-(limit - 1 - REFILL_ROOM))];
          ({ logits, present } = await this.step(context, this.emptyCache()));
          cached = context.length;
        } else {
          const result = await this.step([next], present);
          present.dispose();
          ({ logits, present } = result);
          cached += 1;
        }
        // Let the page repaint between tokens
        await new Promise((r) => setTimeout(r, 0));
      }
      const rest = decoder.decode();
      if (rest && !signal.aborted) onText(rest);
    } finally {
      present.dispose();
    }
  }
}
