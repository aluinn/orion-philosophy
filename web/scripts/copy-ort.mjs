// Copies ONNX Runtime Web's loader scripts and WebAssembly files into public/ort, so the site
// serves them itself under the /orion-philosophy base path. Runs before `dev` and `build`.
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const from = join(import.meta.dirname, "..", "node_modules", "onnxruntime-web", "dist");
const to = join(import.meta.dirname, "..", "public", "ort");
const files = [
  // WebGPU build (also has a WebAssembly fallback inside)
  "ort.webgpu.min.mjs", "ort-wasm-simd-threaded.asyncify.mjs", "ort-wasm-simd-threaded.asyncify.wasm",
  // WebAssembly-only build, smaller, for browsers without WebGPU
  "ort.wasm.min.mjs", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm",
];
mkdirSync(to, { recursive: true });
for (const f of files) copyFileSync(join(from, f), join(to, f));
console.log(`Copied ${files.length} ONNX Runtime Web files to public/ort`);
