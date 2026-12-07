"use client";

import React, { useEffect, useRef } from "react";
import { splitSourceByCodePointRange } from "@/lib/offsets";

export interface ActiveEvidenceSelection {
  findingId: string;
  quote: string;
  start: number | null;
  end: number | null;
}

interface OriginalRequestPaneProps {
  originalRequest: string;
  activeEvidence: ActiveEvidenceSelection | null;
  onClearHighlight: () => void;
}

export function OriginalRequestPane({
  originalRequest,
  activeEvidence,
  onClearHighlight,
}: OriginalRequestPaneProps) {
  const segments = activeEvidence
    ? splitSourceByCodePointRange(
        originalRequest,
        activeEvidence.start,
        activeEvidence.end,
        activeEvidence.quote
      )
    : [{ text: originalRequest, highlighted: false, key: "all" }];

  const hasHighlight = segments.some((s) => s.highlighted);
  const highlightRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const highlight = highlightRef.current;
    if (!activeEvidence || !highlight) return;
    highlight.focus({ preventScroll: true });
    highlight.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [activeEvidence]);

  return (
    <section
      aria-labelledby="original-request-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h2
            id="original-request-heading"
            className="text-sm font-semibold uppercase tracking-wide text-slate-800"
          >
            Original Request (Read-Only)
          </h2>
          <p className="text-xs text-slate-500">
            Select a quote to see it in the original message.
          </p>
        </div>
        {hasHighlight && (
          <button
            type="button"
            onClick={onClearHighlight}
            className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            Back to finding
          </button>
        )}
      </div>

      <div
        data-testid="original-request-text"
        className="max-h-[420px] overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-4 font-mono text-sm leading-relaxed text-slate-900"
      >
        {segments.map((seg) =>
          seg.highlighted ? (
            <mark
              key={seg.key}
              ref={highlightRef}
              tabIndex={-1}
              data-testid="highlighted-evidence-span"
              className="rounded bg-amber-200 px-0.5 py-0.5 font-semibold text-slate-950 ring-2 ring-amber-500"
            >
              {seg.text}
            </mark>
          ) : (
            <span key={seg.key}>{seg.text}</span>
          )
        )}
      </div>

      {hasHighlight && activeEvidence && (
        <p className="mt-2.5 text-xs text-slate-600" aria-live="polite">
          Highlighted quote{" "}
          <span className="font-medium">&ldquo;{activeEvidence.quote}&rdquo;</span>
        </p>
      )}
    </section>
  );
}
