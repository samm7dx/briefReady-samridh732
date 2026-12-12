import type { LocalWorkspaceState } from "@/lib/types";
import type { ActiveEvidenceSelection } from "./OriginalRequestPane";

export function BeforeYouQuote({
  workspace,
  onSelectEvidence,
  onCopyQuestion,
}: {
  workspace: LocalWorkspaceState;
  onSelectEvidence: (selection: ActiveEvidenceSelection) => void;
  onCopyQuestion: (text: string) => void;
}) {
  const blockers = workspace.questions.filter((question) => question.priority === "P1");

  return (
    <section aria-labelledby="before-you-quote" className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="before-you-quote" className="text-lg font-semibold tracking-tight text-slate-950">Before you quote</h2>
        {workspace.questions.length > 0 && (
          <a
            href="#questions-heading"
            onClick={() => {
              const panel = document.getElementById("questions-heading")?.closest("details");
              if (panel) panel.open = true;
            }}
            className="text-sm font-medium text-indigo-800 underline underline-offset-4"
          >
            Review all questions ({workspace.questions.length})
          </a>
        )}
      </div>
      {blockers.length === 0 ? (
        <p className="mt-2 text-sm text-slate-700">No estimate or kickoff blockers were flagged. Review the brief and any remaining questions before sharing.</p>
      ) : (
        <ol className="mt-3 space-y-3">
          {blockers.slice(0, 1).map((question) => {
            const linked = workspace.findings.filter((finding) => question.linked_finding_ids.includes(finding.id));
            const conflictGroups = new Set(linked.flatMap((finding) => finding.conflict_group_id ? [finding.conflict_group_id] : []));
            const related = workspace.findings.filter((finding) =>
              linked.includes(finding) || (finding.conflict_group_id && conflictGroups.has(finding.conflict_group_id))
            );
            const evidenceBySpan = new Map<string, ActiveEvidenceSelection>();
            for (const finding of related) {
              for (const evidence of finding.evidence) {
                if (evidence.kind === "source_quote" && evidence.quote && evidence.start !== null && evidence.end !== null) {
                  evidenceBySpan.set(`${evidence.start}-${evidence.end}`, {
                    findingId: finding.id,
                    quote: evidence.quote,
                    start: evidence.start,
                    end: evidence.end,
                  });
                }
              }
            }
            return (
              <li key={question.id} className="min-w-0 rounded-xl border border-indigo-100 bg-white p-3.5">
                <p className="text-xs font-semibold text-indigo-800">{question.priority_reason ?? "Priority clarification"}</p>
                <p className="mt-1 break-words text-sm font-semibold text-slate-950">{question.text}</p>
                {linked.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs text-slate-600">
                    {linked.map((finding) => (
                      <li key={finding.id}>
                        <span className="font-medium">{finding.category === "missing" ? "Missing decision" : "Needs clarification"}</span>
                        {" · "}{finding.title}
                      </li>
                    ))}
                  </ul>
                )}
                {evidenceBySpan.size > 0 && (
                  <div className="mt-3">
                    <p className="mb-1.5 text-xs font-medium text-slate-600">
                      {conflictGroups.size ? "Conflicting wording" : "Source wording"}
                    </p>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {[...evidenceBySpan].map(([span, evidence]) => (
                        <button
                          key={span}
                          type="button"
                          onClick={() => onSelectEvidence(evidence)}
                          aria-label={`View source for “${evidence.quote}”`}
                          className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-left text-xs leading-relaxed text-slate-800 break-words hover:border-indigo-400 focus-visible:outline-2 focus-visible:outline-indigo-500"
                        >
                          &ldquo;{evidence.quote}&rdquo;
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => onCopyQuestion(question.text)}
                  className="mt-2.5 min-h-9 rounded-lg px-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-500"
                >
                  Copy question
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
