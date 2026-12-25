"use client";

import { useEffect, useRef } from "react";
import { BY_ID, PHILOSOPHERS } from "@/lib/philosophers";

/** Test results exported by the notebook (web/public/model/results.json). */
export type ModelResults = {
  model: string;
  per_author: Record<string, { label: string; value: string }[]>;
  shared: { label: string; value: string }[];
};

type Props = {
  authorId: string;
  results: ModelResults | null;
  onClose: () => void;
};

export function AboutPanel({ authorId, results, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const p = BY_ID[authorId];

  // Open as a modal when shown. No close() on cleanup: removing the dialog from the
  // page closes it, and calling close() would fire onClose and hide the panel again.
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);

  const authorResults = results?.per_author[authorId];

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="about-title"
      className="m-0 mt-auto max-h-[90svh] w-full max-w-none border-t border-line bg-ink-raised p-0 text-paper backdrop:bg-ink/70 sm:m-auto sm:max-w-xl sm:border"
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5 font-mono text-[11px] tracking-[0.2em] text-muted uppercase">
        <span>About this model</span>
        <button type="button" onClick={onClose} className="text-muted transition-colors hover:text-paper">
          Close
        </button>
      </div>

      <div className="space-y-8 px-5 py-6 sm:px-6">
        <div>
          <h2 id="about-title" className="font-display text-3xl leading-tight tracking-[-0.02em]">
            {p.name}
          </h2>
          <p className="mt-1 font-mono text-[11px] tracking-wider text-muted">{p.dates}</p>
          <p className="mt-3 text-muted">{p.description}</p>
        </div>

        <section>
          <h3 className="font-mono text-[11px] tracking-[0.2em] text-muted uppercase">Trained on</h3>
          <ul className="mt-3 space-y-2.5">
            {p.sources.map((s) => (
              <li key={s.gutenberg_id} className="border-l border-line pl-3 text-sm">
                <span className="text-paper">{s.title.split(":")[0]}</span>
                <span className="block text-muted">
                  {s.translator ? `Translated by ${s.translator}` : "Written in English"} · Project Gutenberg #
                  {s.gutenberg_id}
                </span>
              </li>
            ))}
          </ul>
          {p.sources.some((s) => s.translator) && (
            <p className="mt-3 text-sm text-muted">
              Because these are translations, the model may be learning the translator&apos;s English as much as{" "}
              {p.short_name}&apos;s own voice.
            </p>
          )}
        </section>

        <section>
          <h3 className="font-mono text-[11px] tracking-[0.2em] text-muted uppercase">One shared model</h3>
          <p className="mt-3 text-sm text-muted">
            All {PHILOSOPHERS.length} philosophers run on one shared model, trained from scratch. Choosing{" "}
            {p.name} puts the special token <code className="font-mono text-paper">{p.token}</code> in front of your
            text, and the model continues in that voice. It continues text; it doesn&apos;t answer questions.
          </p>
        </section>

        <section>
          <h3 className="font-mono text-[11px] tracking-[0.2em] text-muted uppercase">Test results</h3>
          {authorResults && results ? (
            <dl className="mt-3 divide-y divide-line border-y border-line text-sm">
              {[...authorResults, ...results.shared].map((r) => (
                <div key={r.label} className="flex justify-between gap-4 py-2">
                  <dt className="text-muted">{r.label}</dt>
                  <dd className="font-mono text-paper">{r.value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-3 text-sm text-muted">
              No results yet. The model is still being trained, and real test results will appear here once it
              has been. Nothing here is estimated or made up.
            </p>
          )}
        </section>
      </div>
    </dialog>
  );
}
