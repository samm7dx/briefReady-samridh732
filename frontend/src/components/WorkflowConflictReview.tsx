import { useState } from "react";
import type { Finding } from "@/lib/types";
import type { ConfirmedWorkflowRule } from "@/lib/revisions";

export function WorkflowConflictReview({ findings, busy, onConfirm }: {
  findings: Finding[];
  busy: boolean;
  onConfirm: (rule: ConfirmedWorkflowRule) => void;
}) {
  const [selected, setSelected] = useState<Record<string, number>>({});
  const open = findings.filter(finding => finding.id.startsWith("f-conflict-workflow-"));
  const resolved = findings.filter(finding => finding.id.startsWith("f-resolved-workflow-"));
  if (!open.length && !resolved.length) return null;
  return <section aria-labelledby="workflow-conflict-heading" className="mb-6 space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
    <h2 id="workflow-conflict-heading" className="font-serif text-2xl">Review workflow rules</h2>
    {open.map(finding => {
      const chosen = finding.evidence[selected[finding.id]];
      const alternative = finding.evidence.find(evidence => evidence !== chosen)?.quote;
      const canConfirm = chosen?.quote && chosen.start !== null && chosen.end !== null && finding.conflict_group_id && alternative;
      return <fieldset key={finding.id} disabled={busy} className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
        <legend className="px-1 font-semibold">{finding.title}</legend>
        <p>Choose the source statement that should go into the brief.</p>
        {finding.evidence.map((evidence, index) => <label key={index} className="flex items-start gap-2 rounded-lg bg-white p-2">
          <input type="radio" className="mt-1" name={finding.id} checked={selected[finding.id] === index} onChange={() => setSelected(previous => ({ ...previous, [finding.id]: index }))} />
          <q>{evidence.quote}</q>
        </label>)}
        <button type="button" className="secondary-button" disabled={!canConfirm} onClick={() => {
          if (!finding.conflict_group_id || !chosen?.quote || chosen.start === null || chosen.end === null || !alternative) return;
          onConfirm({ selection: { conflict_id: finding.conflict_group_id, quote: chosen.quote, start: chosen.start, end: chosen.end }, alternative });
        }}>Confirm selected rule</button>
      </fieldset>;
    })}
    {resolved.map(finding => <p key={finding.id} className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm">
      <strong>{finding.title} · Client confirmed</strong> <q>{finding.evidence[0]?.quote}</q>
    </p>)}
  </section>;
}
