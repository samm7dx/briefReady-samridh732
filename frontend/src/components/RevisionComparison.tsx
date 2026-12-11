import type { RevisionReview } from "@/lib/revisions";

export function RevisionComparison({ review }: { review: RevisionReview }) {
  return <section aria-labelledby="revision-comparison" className="rounded-2xl border border-slate-200 bg-white p-5">
    <h2 id="revision-comparison" className="font-serif text-2xl">Compare revisions</h2>
    <p className="mt-1 text-sm text-slate-600">Revision {review.from} → Revision {review.to}. This comparison stays in this tab.</p>
    {review.changes.length ? <ul className="mt-4 grid gap-3">
      {review.changes.map((change, index) => <li key={index} className={`rounded-xl border p-3 text-sm ${change.approvedAgain ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"}`}>
        <p className="font-semibold">{change.title} · {change.approvedAgain ? "Approved for this revision" : "Needs review"}</p>
        <p className="mt-1"><span className="font-semibold">Previous wording</span> <q>{change.before}</q></p>
        <p className="mt-1">{change.after ? <><span className="font-semibold">Current wording</span> <q>{change.after}</q></> : "The earlier wording is no longer supported by this revision."}</p>
      </li>)}
    </ul> : <p className="mt-3 text-sm">No source-backed findings lost their supporting wording.</p>}
    <details className="mt-4 text-sm">
      <summary className="cursor-pointer font-semibold">Read both source versions</summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {[review.previousSource, review.currentSource].map((source, index) => <div key={index} className="min-w-0">
          <h3 className="font-semibold">Revision {index === 0 ? review.from : review.to}</h3>
          <p className="mt-1 max-h-52 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3">{source}</p>
        </div>)}
      </div>
    </details>
  </section>;
}
