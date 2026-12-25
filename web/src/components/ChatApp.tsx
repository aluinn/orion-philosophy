"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AboutPanel, type ModelResults } from "./AboutPanel";
import { OrionMark } from "./OrionMark";
import { PhilosopherMenu } from "./PhilosopherMenu";
import { MockEngine, type Engine, type EngineStatus } from "@/lib/engine";
import { OnnxEngine, fetchManifest } from "@/lib/onnxEngine";
import { BASE_PATH, BY_ID, DEFAULT_ID, PHILOSOPHERS } from "@/lib/philosophers";

const STORAGE_KEY = "orion-philosophy:philosopher";
const MAX_TOKENS = 120;
const mockEngine: Engine = new MockEngine();

type Status = "waiting" | "generating" | "done" | "stopped" | "failed";
type Passage = { authorId: string; text: string; status: Status; mock?: boolean };
type Entry = {
  id: number;
  kind: "single" | "compare";
  prompt: string;
  from?: string; // author id the prompt was passed on from ("Continue as…")
  passages: Passage[];
};

// ---------------------------------------------------------------- remembered choice
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
};
const readStored = () => {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
};

let nextId = 1;

export function ChatApp() {
  const stored = useSyncExternalStore(subscribe, readStored, () => null);
  const [chosen, setChosen] = useState<string | null>(null);
  const authorId = [chosen, stored].find((id) => id && BY_ID[id]) ?? DEFAULT_ID;
  const author = BY_ID[authorId];

  const [entries, setEntries] = useState<Entry[]>([]);
  const [input, setInput] = useState("");
  const [temperature, setTemperature] = useState(0.8);
  const [running, setRunning] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [continueMenu, setContinueMenu] = useState<string | null>(null); // "entryId:index"
  const [aboutOpen, setAboutOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [results, setResults] = useState<ModelResults | null>(null);
  const [engine, setEngine] = useState<Engine>(mockEngine);
  const [engineStatus, setEngineStatus] = useState<EngineStatus>({ state: "checking" });
  const canGenerate = engineStatus.state === "mock" || engineStatus.state === "ready";

  const abortRef = useRef<AbortController | null>(null);
  const pickerButton = useRef<HTMLButtonElement>(null);
  const continueButtons = useRef<Record<string, HTMLButtonElement | null>>({});
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const logEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch(`${BASE_PATH}/model/results.json`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then(setResults);
  }, []);

  // Load the real model if the site has one; until then the labelled mock-up stays in place
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const manifest = await fetchManifest();
      if (cancelled) return;
      if (!manifest) {
        setEngineStatus({ state: "mock" });
        return;
      }
      setEngineStatus({ state: "loading", stage: "runtime", loaded: 0, total: manifest.bytes });
      try {
        const real = await OnnxEngine.load(manifest, (p) => {
          if (!cancelled) setEngineStatus({ state: "loading", ...p });
        });
        if (cancelled) return;
        // For the browser checks in scripts/: lets them compare predictions with the notebook
        (window as unknown as { orionEngine?: OnnxEngine }).orionEngine = real;
        setEngine(real);
        setEngineStatus({ state: "ready", backend: real.backend });
      } catch (e) {
        console.error(e);
        if (!cancelled)
          setEngineStatus({
            state: "unsupported",
            message: e instanceof Error ? e.message : String(e),
          });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const choose = (id: string) => {
    setChosen(id);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      /* private browsing: just don't remember */
    }
  };

  const updatePassage = (entryId: number, index: number, change: (p: Passage) => Passage) =>
    setEntries((all) =>
      all.map((e) =>
        e.id === entryId ? { ...e, passages: e.passages.map((p, i) => (i === index ? change(p) : p)) } : e,
      ),
    );

  /** Generate passages one after another, streaming text into each. */
  const run = useCallback(async (entry: Entry, indexes: number[]) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    for (const i of indexes) {
      if (controller.signal.aborted) {
        updatePassage(entry.id, i, (p) => ({ ...p, status: p.status === "waiting" ? "stopped" : p.status }));
        continue;
      }
      updatePassage(entry.id, i, (p) => ({ ...p, text: "", status: "generating", mock: engine.isMock }));
      try {
        await engine.generate({
          authorId: entry.passages[i].authorId,
          prompt: entry.prompt,
          temperature,
          maxTokens: MAX_TOKENS,
          signal: controller.signal,
          onText: (chunk) => updatePassage(entry.id, i, (p) => ({ ...p, text: p.text + chunk })),
        });
        updatePassage(entry.id, i, (p) => ({ ...p, status: controller.signal.aborted ? "stopped" : "done" }));
      } catch (e) {
        console.error(e);
        updatePassage(entry.id, i, (p) => ({ ...p, status: "failed" }));
      }
    }
    setRunning(false);
    abortRef.current = null;
  }, [temperature, engine]);

  const start = (entry: Entry) => {
    setEntries((all) => [...all, entry]);
    requestAnimationFrame(() => logEnd.current?.scrollIntoView({ block: "end" }));
    run(entry, entry.passages.map((_, i) => i));
  };

  const submit = () => {
    const prompt = input.trim();
    if (!prompt || running || !canGenerate) return;
    setInput("");
    start({ id: nextId++, kind: "single", prompt, passages: [{ authorId, text: "", status: "waiting" }] });
  };

  const compareAll = () => {
    if (running || !canGenerate) return;
    const last = entries.at(-1);
    const prompt = input.trim() || last?.prompt || author.examples[0];
    setInput("");
    start({
      id: nextId++,
      kind: "compare",
      prompt,
      passages: PHILOSOPHERS.map((p) => ({ authorId: p.id, text: "", status: "waiting" })),
    });
  };

  const continueAs = (entry: Entry, index: number, newAuthorId: string) => {
    const source = entry.passages[index];
    start({
      id: nextId++,
      kind: "single",
      prompt: entry.prompt + source.text,
      from: source.authorId,
      passages: [{ authorId: newAuthorId, text: "", status: "waiting" }],
    });
  };

  const regenerate = (entry: Entry, index: number) => {
    if (!running && canGenerate) run(entry, [index]);
  };

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1500);
    } catch {
      /* clipboard blocked: nothing to do */
    }
  };

  const useExample = (text: string) => {
    setInput(text);
    inputRef.current?.focus();
  };

  return (
    <main id="top" className="mx-auto w-full max-w-6xl px-5 pt-28 sm:px-8 sm:pt-32">
      {entries.length === 0 && <Hero />}

      <section aria-label="Passages" className="border border-line bg-ink-raised">
        {/* Label bar, like the "Rover camera · command log" panel */}
        <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-2.5 font-mono text-[11px] tracking-[0.2em] uppercase">
          <span className="truncate text-muted">Orion Philosophy · passage log</span>
          <EngineLabel status={engineStatus} />
        </div>
        <EngineNotice status={engineStatus} />

        <div className="space-y-8 px-4 py-6 sm:px-6" aria-live="polite">
          {entries.length === 0 ? (
            <Examples author={author} onPick={useExample} />
          ) : (
            entries.map((entry) => (
              <article key={entry.id} className="fade-in space-y-4">
                <div className="border-l border-line pl-3">
                  <p className="font-mono text-[11px] tracking-[0.2em] text-muted uppercase">
                    {entry.from ? `Passed on from ${BY_ID[entry.from].name}` : "You"}
                  </p>
                  <p
                    className={`mt-1 whitespace-pre-wrap ${
                      entry.from ? "line-clamp-3 font-display text-lg text-muted" : "text-[15px] text-paper"
                    }`}
                  >
                    {entry.prompt}
                  </p>
                </div>

                <div className={entry.kind === "compare" ? "grid gap-6 sm:grid-cols-2 xl:grid-cols-4" : ""}>
                  {entry.passages.map((p, i) => {
                    const key = `${entry.id}:${i}`;
                    return (
                      <div key={key} className="border-l border-accent/60 pl-3">
                        <p className="font-mono text-[11px] tracking-[0.2em] text-accent uppercase">
                          {BY_ID[p.authorId].name}
                          {p.mock && <span className="text-muted"> · Mock-up</span>}
                        </p>
                        <p className="mt-1 font-display text-lg leading-relaxed whitespace-pre-wrap text-paper">
                          {entry.kind === "single" && <span className="text-muted">…</span>}
                          {p.text}
                          {p.status === "generating" && <span className="cursor-block" aria-hidden="true" />}
                          {p.status === "waiting" && <span className="font-sans text-sm text-muted">Waiting…</span>}
                        </p>
                        {p.status === "stopped" && (
                          <p className="mt-1 font-mono text-[11px] tracking-wider text-muted">Stopped</p>
                        )}
                        {p.status === "failed" && (
                          <p className="mt-1 font-mono text-[11px] tracking-wider text-muted">
                            Something went wrong while generating. Try again.
                          </p>
                        )}
                        {(p.status === "done" || p.status === "stopped" || p.status === "failed") && (
                          <div className="relative mt-3 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[11px] tracking-[0.15em] uppercase">
                            <ActionButton onClick={() => copy(key, entry.prompt + p.text)}>
                              {copied === key ? "Copied" : "Copy"}
                            </ActionButton>
                            <ActionButton onClick={() => regenerate(entry, i)} disabled={running}>
                              Regenerate
                            </ActionButton>
                            <ActionButton
                              ref={(el) => {
                                continueButtons.current[key] = el;
                              }}
                              onClick={() => setContinueMenu(continueMenu === key ? null : key)}
                              disabled={running}
                              aria-haspopup="menu"
                              aria-expanded={continueMenu === key}
                              arrow
                            >
                              Continue as…
                            </ActionButton>
                            {continueMenu === key && (
                              <PhilosopherMenu
                                label="Pass this passage to"
                                excludeId={p.authorId}
                                placement="down"
                                onSelect={(id) => continueAs(entry, i, id)}
                                onClose={() => setContinueMenu(null)}
                                getTrigger={() => continueButtons.current[key]}
                              />
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </article>
            ))
          )}
          <div ref={logEnd} />
        </div>

        {/* Composer */}
        <form
          className="border-t border-line p-3 sm:p-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="flex items-end gap-2">
            <div className="relative shrink-0">
              <button
                ref={pickerButton}
                id="philosopher-picker"
                type="button"
                aria-haspopup="menu"
                aria-expanded={pickerOpen}
                aria-label={`Philosopher: ${author.name}. Change philosopher`}
                onClick={() => setPickerOpen((o) => !o)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                    e.preventDefault();
                    setPickerOpen(true);
                  }
                }}
                className="flex h-11 items-center gap-2 border border-line px-3 text-sm whitespace-nowrap text-paper transition-colors hover:border-white/25"
              >
                <span aria-hidden="true" className="h-1.5 w-1.5 bg-accent" />
                {author.name}
                <span aria-hidden="true" className="text-muted">
                  ▾
                </span>
              </button>
              {pickerOpen && (
                <PhilosopherMenu
                  label="Choose a philosopher"
                  selectedId={authorId}
                  onSelect={choose}
                  onCompare={compareAll}
                  onClose={() => setPickerOpen(false)}
                  getTrigger={() => pickerButton.current}
                />
              )}
            </div>

            <label htmlFor="thought" className="sr-only">
              Your opening words
            </label>
            <textarea
              id="thought"
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = `${Math.min(e.target.scrollHeight, 200)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder={`Start a thought for ${author.short_name}…`}
              className="min-h-11 min-w-0 flex-1 resize-none border border-line bg-transparent px-3 py-2.5 text-[15px] leading-6 text-paper placeholder:text-muted focus:border-accent/60 focus:outline-none"
            />

            {running ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="flex h-11 shrink-0 items-center gap-2 border border-line px-3 text-sm text-paper transition-colors hover:border-white/25 sm:px-4"
              >
                <span aria-hidden="true" className="h-2.5 w-2.5 bg-paper" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim() || !canGenerate}
                aria-label="Continue"
                className="group flex h-11 shrink-0 items-center gap-2 border border-accent/60 px-3 text-sm text-accent transition-colors hover:border-accent disabled:border-line disabled:text-muted sm:px-4"
              >
                <span className="hidden sm:inline">Continue</span>
                <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">
                  →
                </span>
              </button>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <label className="flex items-center gap-3 font-mono text-[11px] tracking-[0.2em] text-muted uppercase">
              Temperature
              <input
                type="range"
                min={0.2}
                max={1.5}
                step={0.1}
                value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))}
                className="w-28 accent-[#8fb8ff]"
                aria-describedby="temperature-hint"
              />
              <span className="w-6 text-paper tabular-nums">{temperature.toFixed(1)}</span>
            </label>
            <span id="temperature-hint" className="sr-only">
              Lower is safer and more repetitive, higher is more adventurous.
            </span>
            <button
              type="button"
              onClick={() => setAboutOpen(true)}
              className="group text-sm text-muted transition-colors hover:text-paper"
            >
              About {author.name}{" "}
              <span aria-hidden="true" className="inline-block text-accent transition-transform group-hover:translate-x-1">
                →
              </span>
            </button>
          </div>
          <p className="mt-3 text-xs text-muted">Generated by a small experimental model. Not real quotations.</p>
        </form>
      </section>

      {aboutOpen && <AboutPanel authorId={authorId} results={results} onClose={() => setAboutOpen(false)} />}
    </main>
  );
}

function ActionButton({
  children,
  arrow,
  ref,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { arrow?: boolean; ref?: React.Ref<HTMLButtonElement> }) {
  return (
    <button
      ref={ref}
      type="button"
      className="group text-muted transition-colors hover:text-paper disabled:opacity-40 disabled:hover:text-muted"
      {...rest}
    >
      {children}
      {arrow && (
        <span aria-hidden="true" className="ml-1.5 inline-block text-accent transition-transform group-hover:translate-x-0.5">
          →
        </span>
      )}
    </button>
  );
}

function Hero() {
  return (
    <div className="relative mb-12 sm:mb-16">
      <OrionMark
        animate
        className="pointer-events-none absolute -top-10 right-0 h-[min(46svh,26rem)] text-paper opacity-25 sm:right-10"
      />
      <p className="font-mono text-[11px] tracking-[0.2em] text-muted uppercase">
        A small language model · trained from scratch
      </p>
      <h1 className="mt-5 max-w-3xl font-display text-[clamp(2.4rem,6vw,4.5rem)] leading-[1.02] font-normal tracking-[-0.025em] text-balance">
        Start a thought. A philosopher carries it on.
      </h1>
      <p className="mt-6 max-w-xl text-lg text-pretty text-muted">
        Eight philosophers, one small model trained on their books. It doesn&apos;t answer questions: you begin a
        sentence, and the philosopher you pick continues it.
      </p>
    </div>
  );
}

function Examples({ author, onPick }: { author: (typeof PHILOSOPHERS)[number]; onPick: (text: string) => void }) {
  return (
    <div>
      <p className="font-mono text-[11px] tracking-[0.2em] text-muted uppercase">
        Example openings for {author.name}
      </p>
      <ul className="mt-4 space-y-2">
        {author.examples.map((text) => (
          <li key={text}>
            <button
              type="button"
              onClick={() => onPick(text)}
              className="group flex w-full items-baseline justify-between gap-4 border-l border-line py-1 pl-3 text-left text-[15px] text-paper transition-colors hover:border-accent/60"
            >
              <span>{text}…</span>
              <span aria-hidden="true" className="text-accent transition-transform group-hover:translate-x-1">
                →
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-muted">Written for this site as starting points. They are not quotations.</p>
    </div>
  );
}

const mb = (bytes: number) => (bytes / 1e6).toFixed(1);

/** Right-hand side of the label bar: what's generating the text. */
function EngineLabel({ status }: { status: EngineStatus }) {
  const text = {
    checking: "",
    mock: "Mock-up",
    loading: status.state === "loading" && status.stage === "model" ? `Loading ${Math.floor((100 * status.loaded) / status.total)}%` : "Loading",
    ready: status.state === "ready" ? status.backend : "",
    unsupported: "Not available",
  }[status.state];
  return <span className={`shrink-0 ${status.state === "ready" ? "text-muted" : "text-accent"}`}>{text}</span>;
}

/** Download progress, or a clear message when this browser can't run the model. */
function EngineNotice({ status }: { status: EngineStatus }) {
  if (status.state === "loading") {
    const fraction = status.stage === "model" ? status.loaded / status.total : 0;
    return (
      <div className="border-b border-line px-4 py-3 sm:px-6" role="status">
        <p className="text-sm text-muted">
          {status.stage === "model"
            ? `Downloading the model to your browser: ${mb(status.loaded)} of ${mb(status.total)} MB. It runs on your device, so this happens once.`
            : "Starting the model runtime…"}
        </p>
        <div
          className="mt-2 h-px w-full bg-line"
          role="progressbar"
          aria-label="Model download"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(fraction * 100)}
        >
          <div className="h-px bg-accent" style={{ width: `${fraction * 100}%` }} />
        </div>
      </div>
    );
  }
  if (status.state === "unsupported") {
    return (
      <div className="border-b border-line px-4 py-3 sm:px-6" role="alert">
        <p className="text-sm text-paper">This browser can&apos;t run the model.</p>
        <p className="mt-1 text-sm text-muted">
          The philosophers run inside your browser, which needs WebAssembly and about 50 MB of memory. Try a
          recent version of Chrome, Edge, Firefox or Safari on a computer.
        </p>
        <p className="mt-1 font-mono text-[11px] text-muted">Details: {status.message}</p>
      </div>
    );
  }
  return null;
}
