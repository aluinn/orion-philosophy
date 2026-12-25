"use client";

import { useEffect, useState } from "react";
import { fetchManifest, OnnxEngine } from "@/lib/onnxEngine";
import { BASE_PATH, BY_ID } from "@/lib/philosophers";
import { BPETokenizer, type TokenizerFile } from "@/lib/tokenizer";

type Result = { name: string; passed: boolean; details: string };
type TokenizerCase = { name: string; text: string; ids: number[]; decoded: string; pieces?: string[] };
type ModelCase = { author: string; context: number[]; logits: number[] };

// How close "closely matching" has to be. The website's model is compressed to 8-bit weights,
// so its predictions differ slightly from the notebook's full-precision model.
const MAX_LOGIT_DIFF = 0.1;
const MAX_PROBABILITY_DIFF = 0.02; // total variation distance between the two next-token distributions

const same = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((x, i) => x === b[i]);

function softmax(logits: ArrayLike<number>) {
  const arr = Array.from(logits);
  const max = Math.max(...arr);
  const e = arr.map((x) => Math.exp(x - max));
  const sum = e.reduce((s, x) => s + x, 0);
  return e.map((x) => x / sum);
}

const argmax = (a: ArrayLike<number>) => {
  let best = 0;
  for (let i = 1; i < a.length; i++) if (a[i] > a[best]) best = i;
  return best;
};

async function getJson<T>(file: string): Promise<T> {
  const res = await fetch(`${BASE_PATH}/model/${file}`);
  if (!res.ok) throw new Error(`Couldn't download ${file} (${res.status})`);
  return res.json() as Promise<T>;
}

/** Runs in the visitor's browser: does the website's model match the training notebook? */
export function ModelCheck() {
  const [results, setResults] = useState<Result[]>([]);
  const [status, setStatus] = useState("Starting…");
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const add = (r: Result) => !cancelled && setResults((all) => [...all, r]);
    (async () => {
      try {
        const manifest = await fetchManifest();
        if (!manifest) throw new Error("The site has no model yet (model/manifest.json is missing).");

        setStatus("Checking the tokenizer…");
        const tokenizer = new BPETokenizer(await getJson<TokenizerFile>("tokenizer.json"));
        const { cases } = await getJson<{ cases: TokenizerCase[] }>("tokenizer-check.json");
        for (const c of cases) {
          const ids = tokenizer.encode(c.text);
          const piecesOk = !c.pieces || same(tokenizer.split(c.text), c.pieces);
          const ok = piecesOk && same(ids, c.ids) && tokenizer.decode(c.ids) === c.decoded;
          add({
            name: `Tokenizer: ${c.name}`,
            passed: ok,
            details: ok ? `${ids.length.toLocaleString()} tokens, identical to the notebook` : "differs from the notebook",
          });
        }

        if (cancelled) return;
        setStatus("Downloading the model…");
        const engine = await OnnxEngine.load(manifest, (p) =>
          setStatus(p.stage === "model" ? `Downloading the model: ${Math.round((100 * p.loaded) / p.total)}%` : "Starting the runtime…"),
        );
        add({ name: "Model loads", passed: true, details: `running on ${engine.backend}` });

        setStatus("Comparing predictions…");
        const { cases: modelCases } = await getJson<{ cases: ModelCase[] }>("model-check.json");
        for (const c of modelCases) {
          if (cancelled) return;
          const got = await engine.logitsFor(c.context);
          let maxDiff = 0;
          for (let i = 0; i < got.length; i++) maxDiff = Math.max(maxDiff, Math.abs(got[i] - c.logits[i]));
          const p = softmax(got);
          const q = softmax(c.logits);
          const tv = p.reduce((s, x, i) => s + Math.abs(x - q[i]), 0) / 2;
          const sameTop = argmax(got) === argmax(c.logits);
          add({
            name: `Predictions: ${BY_ID[c.author]?.name ?? c.author}`,
            passed: maxDiff < MAX_LOGIT_DIFF && tv < MAX_PROBABILITY_DIFF && sameTop,
            details: `largest score difference ${maxDiff.toFixed(3)}, probabilities differ by ${(tv * 100).toFixed(2)}%, ${
              sameTop ? "same" : "different"
            } top choice`,
          });
        }
        if (!cancelled) setStatus("Finished.");
      } catch (e) {
        add({ name: "Check could not finish", passed: false, details: e instanceof Error ? e.message : String(e) });
        if (!cancelled) setStatus("Stopped.");
      }
      if (!cancelled) setDone(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const failed = results.filter((r) => !r.passed).length;
  return (
    <main className="mx-auto w-full max-w-4xl px-5 pt-28 sm:px-8 sm:pt-32">
      <p className="font-mono text-[11px] tracking-[0.2em] text-muted uppercase">Model check</p>
      <h1 className="mt-3 font-display text-4xl leading-tight tracking-[-0.02em] sm:text-5xl">
        Does this browser match the notebook?
      </h1>
      <p className="mt-4 max-w-2xl text-muted">
        This page runs in your browser. It checks that the website splits text into exactly the same tokens as the
        training notebook, and that the compressed model here gives closely matching predictions to the full model.
      </p>
      <section className="mt-10 border border-line bg-ink-raised" aria-live="polite">
        <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-2.5 font-mono text-[11px] tracking-[0.2em] uppercase">
          <span className="text-muted">Results</span>
          <span id="check-summary" className={done ? (failed ? "text-paper" : "text-accent") : "text-muted"}>
            {done ? `${results.length - failed} of ${results.length} passed` : status}
          </span>
        </div>
        <ul className="divide-y divide-line">
          {results.map((r) => (
            <li key={r.name} className="flex gap-4 px-4 py-2.5 text-sm">
              <span className={`w-10 shrink-0 font-mono text-xs ${r.passed ? "text-accent" : "text-paper"}`}>
                {r.passed ? "PASS" : "FAIL"}
              </span>
              <span className="min-w-0">
                <span className="text-paper">{r.name}</span>
                <span className="block text-muted">{r.details}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
      <p className="mt-6">
        <a href={`${BASE_PATH}/`} className="group text-sm text-muted transition-colors hover:text-paper">
          Back to the philosophers{" "}
          <span aria-hidden="true" className="inline-block text-accent transition-transform group-hover:translate-x-1">
            →
          </span>
        </a>
      </p>
    </main>
  );
}
