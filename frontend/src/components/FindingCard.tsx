"use client";

import React, { useState } from "react";
import type { Evidence, LocalFinding } from "@/lib/types";
import type { ActiveEvidenceSelection } from "./OriginalRequestPane";

interface FindingCardProps {
  finding: LocalFinding;
  activeEvidence: ActiveEvidenceSelection | null;
  onSelectEvidence: (selection: ActiveEvidenceSelection) => void;
  onEditFinding: (findingId: string, title: string, description: string) => void;
}

export function FindingCard({
  finding,
  activeEvidence,
  onSelectEvidence,
  onEditFinding,
}: FindingCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(finding.title);
  const [draftDescription, setDraftDescription] = useState(finding.description);

  const borderStyle =
    finding.category === "confirmed"
      ? "border border-l-4 border-slate-200 border-l-emerald-500 bg-white"
      : finding.category === "unclear"
      ? "border border-l-4 border-slate-200 border-l-amber-500 bg-white"
      : "border border-l-4 border-slate-200 border-l-slate-400 bg-slate-50/70";

  const categoryLabel =
    finding.category === "confirmed"
      ? "Confirmed"
      : finding.category === "unclear"
      ? "Unclear"
      : "Missing";

  const stateBadge =
    finding.state === "verified"
      ? { text: "Verified quote", cls: "bg-emerald-100 text-emerald-800" }
      : finding.state === "user_edited"
      ? { text: "User edited (unverified)", cls: "bg-indigo-100 text-indigo-800" }
      : { text: "Needs review", cls: "bg-amber-100 text-amber-800" };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = draftTitle.trim();
    const trimmedDesc = draftDescription.trim();
    if (!trimmedTitle || !trimmedDesc) return;
    onEditFinding(finding.id, trimmedTitle, trimmedDesc);
    setIsEditing(false);
  };

  const handleCancel = () => {
    setDraftTitle(finding.title);
    setDraftDescription(finding.description);
    setIsEditing(false);
  };

  const renderQuoteButton = (ev: Evidence, idx: number) => {
    if (ev.kind !== "source_quote" || !ev.quote) return null;
    const isActive =
      activeEvidence?.findingId === finding.id &&
      activeEvidence?.start === ev.start &&
      activeEvidence?.end === ev.end;

    return (
      <button
        key={`${finding.id}-ev-${idx}`}
        type="button"
        onClick={() =>
          onSelectEvidence({
            findingId: finding.id,
            quote: ev.quote!,
            start: ev.start,
            end: ev.end,
          })
        }
        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-left text-xs transition focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
          isActive
            ? "border-amber-600 bg-amber-100 font-semibold text-slate-950"
            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
        }`}
      >
        <span>Quote: &ldquo;{ev.quote}&rdquo;</span>
      </button>
    );
  };

  return (
    <article
      data-testid={`finding-card-${finding.id}`}
      className={`rounded-lg p-4 ${borderStyle}`}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-slate-800">
            <span aria-hidden="true">
              {finding.category === "confirmed"
                ? "✓"
                : finding.category === "unclear"
                ? "!"
                : "?"}
            </span>
            {categoryLabel}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-medium ${stateBadge.cls}`}
          >
            {stateBadge.text}
          </span>
          {finding.conflict_group_id && (
            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-800">
              Conflict flagged
            </span>
          )}
        </div>

        {!isEditing && (
          <button
            type="button"
            onClick={() => {
              setDraftTitle(finding.title);
              setDraftDescription(finding.description);
              setIsEditing(true);
            }}
            className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            Edit
          </button>
        )}
      </div>

      {isEditing ? (
        <form onSubmit={handleSave} className="space-y-2">
          <div>
            <label
              htmlFor={`edit-title-${finding.id}`}
              className="block text-xs font-medium text-slate-700"
            >
              Title
            </label>
            <input
              id={`edit-title-${finding.id}`}
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              maxLength={500}
              required
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label
              htmlFor={`edit-desc-${finding.id}`}
              className="block text-xs font-medium text-slate-700"
            >
              Description
            </label>
            <textarea
              id={`edit-desc-${finding.id}`}
              value={draftDescription}
              onChange={(e) => setDraftDescription(e.target.value)}
              maxLength={500}
              rows={2}
              required
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <p className="text-xs text-slate-600">
            Saving edits marks this finding as user-edited (not AI-verified) and does not alter the original request.
          </p>
          <div className="flex gap-2">
            <button
              type="submit"
              className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              Save edit
            </button>
            <button
              type="button"
              onClick={handleCancel}
              className="rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <h3 className="text-sm font-semibold text-slate-900">{finding.title}</h3>
          <p className="mt-1 text-sm text-slate-700">{finding.description}</p>
          {finding.rationale && (
            <p className="mt-1 text-xs text-slate-500">{finding.rationale}</p>
          )}
        </>
      )}

      <div className="mt-3">
        {finding.category === "missing" ? (
          <p className="text-xs italic text-slate-500">
            This decision is missing from the request.
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {finding.evidence.map((ev, idx) => renderQuoteButton(ev, idx))}
            {finding.state === "user_edited" && (
              <span className="text-[11px] text-slate-500">
                Original source evidence; interpretation edited
              </span>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
