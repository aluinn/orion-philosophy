"use client";

import { useEffect, useId, useRef, useState } from "react";
import { GROUPS, PHILOSOPHERS } from "@/lib/philosophers";

type Props = {
  label: string; // read out by screen readers, e.g. "Choose a philosopher"
  selectedId?: string;
  excludeId?: string; // hide one philosopher (e.g. when passing a passage on)
  onSelect: (id: string) => void;
  onCompare?: () => void; // shows "Compare all eight" at the bottom when given
  onClose: () => void;
  placement?: "up" | "down"; // where the popover opens on wider screens
  getTrigger: () => HTMLElement | null; // the button that opened the menu
};

/**
 * The list of philosophers in two groups. A popover on wider screens and a
 * bottom sheet on phones. Keyboard: arrow keys move, Enter or Space picks,
 * Home/End jump, Escape or Tab closes.
 */
export function PhilosopherMenu({
  label,
  selectedId,
  excludeId,
  onSelect,
  onCompare,
  onClose,
  placement = "up",
  getTrigger,
}: Props) {
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const baseId = useId();

  // Philosophers in the order they appear on screen (group by group)
  const visible = GROUPS.flatMap((g) => PHILOSOPHERS.filter((p) => p.group === g.id && p.id !== excludeId));
  const count = visible.length + (onCompare ? 1 : 0);
  const startIndex = Math.max(0, visible.findIndex((p) => p.id === selectedId));
  const [focus, setFocus] = useState(startIndex);

  useEffect(() => {
    itemRefs.current[focus]?.focus();
  }, [focus]);

  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!menuRef.current?.contains(target) && !getTrigger()?.contains(target)) onClose();
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [onClose, getTrigger]);

  const close = () => {
    onClose();
    getTrigger()?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const moves: Record<string, number> = {
      ArrowDown: (focus + 1) % count,
      ArrowUp: (focus - 1 + count) % count,
      Home: 0,
      End: count - 1,
    };
    if (e.key in moves) {
      e.preventDefault();
      setFocus(moves[e.key]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") {
      onClose();
    }
  };

  const position =
    placement === "up" ? "sm:bottom-full sm:mb-2" : "sm:top-full sm:mt-2";

  return (
    <>
      {/* Dimmed backdrop behind the bottom sheet on phones */}
      <div className="fixed inset-0 z-40 bg-ink/60 sm:hidden" aria-hidden="true" onClick={close} />
      <div
        ref={menuRef}
        role="menu"
        aria-label={label}
        onKeyDown={onKeyDown}
        className={`sheet fixed inset-x-0 bottom-0 z-50 max-h-[85svh] overflow-y-auto border-t border-line bg-ink-raised pb-[env(safe-area-inset-bottom)] sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:max-h-[min(36rem,70svh)] sm:w-[26rem] sm:border ${position}`}
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-2.5 font-mono text-[11px] tracking-[0.2em] text-muted uppercase">
          <span>{label}</span>
          <button type="button" tabIndex={-1} onClick={close} className="text-muted hover:text-paper sm:hidden">
            Close
          </button>
        </div>
        {GROUPS.map((group) => {
          const members = visible.filter((p) => p.group === group.id);
          if (!members.length) return null;
          const headingId = `${baseId}-${group.id}`;
          return (
            <div key={group.id} role="group" aria-labelledby={headingId} className="border-b border-line py-1.5">
              <p id={headingId} className="px-4 pt-2 pb-1 font-mono text-[11px] tracking-[0.2em] text-muted uppercase">
                {group.label}
              </p>
              {members.map((p) => {
                const i = visible.indexOf(p);
                const selected = p.id === selectedId;
                return (
                  <button
                    key={p.id}
                    ref={(el) => {
                      itemRefs.current[i] = el;
                    }}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    tabIndex={i === focus ? 0 : -1}
                    onClick={() => {
                      onSelect(p.id);
                      close();
                    }}
                    onMouseMove={() => focus !== i && setFocus(i)}
                    className="flex w-full items-start gap-3 px-4 py-2.5 text-left outline-none hover:bg-white/[0.04] focus-visible:bg-white/[0.06]"
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-[0.45rem] h-1.5 w-1.5 shrink-0 ${selected ? "bg-accent" : "bg-transparent"}`}
                    />
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-baseline gap-x-3">
                        <span className="text-[15px] text-paper">{p.name}</span>
                        <span className="font-mono text-[11px] tracking-wider text-muted">{p.dates}</span>
                      </span>
                      <span className="mt-0.5 block text-sm text-muted">{p.description}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
        {onCompare && (
          <button
            ref={(el) => {
              itemRefs.current[count - 1] = el;
            }}
            type="button"
            role="menuitem"
            tabIndex={focus === count - 1 ? 0 : -1}
            onClick={() => {
              onCompare();
              close();
            }}
            onMouseMove={() => focus !== count - 1 && setFocus(count - 1)}
            className="group flex w-full items-center justify-between px-4 py-3.5 text-left text-sm text-paper outline-none hover:bg-white/[0.04] focus-visible:bg-white/[0.06]"
          >
            <span>
              Compare all eight
              <span className="ml-2 text-muted">same opening, one after another</span>
            </span>
            <span aria-hidden="true" className="text-accent transition-transform group-hover:translate-x-1">
              →
            </span>
          </button>
        )}
      </div>
    </>
  );
}
