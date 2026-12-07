import type { Answers } from "@/lib/discovery";

export function JourneyPreview({ answers }: { answers: Answers }) {
  const features = answers.features ?? [];
  const retail = features.some(f => ["Product details", "Shopping cart", "Search and filters", "Delivery or pickup"].includes(f));
  const steps = retail
    ? [features.includes("Browse catalogue") && "Browse", features.includes("Search and filters") && "Filter", features.includes("Product details") && "View item", features.includes("Shopping cart") && "Order", features.includes("Payments") && "Pay", features.includes("Delivery or pickup") && "Receive"]
    : [features.includes("Showcase") && "Discover", features.includes("Browse catalogue") && "Browse", features.includes("Seat management") && "Choose seat", features.includes("Memberships") && "Choose plan", features.includes("Bookings") && "Book", features.includes("Payments") && "Pay", features.includes("Attendance") && "Check in", features.includes("Contact enquiries") && "Enquire"];
  return <section className="journey-preview" aria-label="Project journey preview">
    <div className="flex items-center justify-between"><h3 className="text-xs font-semibold uppercase tracking-widest">Your experience, taking shape</h3><span className="text-[10px] text-slate-500">Concept</span></div>
    {retail ? <div className="store-preview mt-4">
      <div className="flex items-center justify-between border-b border-stone-200 pb-2"><span className="font-serif text-lg">The collection</span><span aria-hidden="true">○ &nbsp; ▢</span></div>
      {features.includes("Search and filters") && <div className="my-3 flex flex-wrap gap-1">{(answers.filters?.join(", ") || "Filters to decide").split(/,|\n/).slice(0, 5).map((f, i) => <span key={i} className="rounded-full border border-stone-300 px-2 py-1 text-[10px]">{f.trim()}</span>)}</div>}
      <div className="grid grid-cols-3 gap-2" aria-label="Illustrative product cards">{["#697569", "#bc9579", "#5a6572"].map((color, i) => <div key={color}><div className="product-swatch"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="m35 17 15 9 15-9 17 12 12 37-17 7-9-24v36H32V49l-9 24-17-7 12-37Z" fill={color}/><path d="M50 26v59M35 17l5 19 10-10 10 10 5-19M35 59h9m12 0h9" stroke="#ffffff88" fill="none" strokeWidth="2"/></svg></div><p className="mt-1 text-[10px]">Item {i + 1}</p><p className="text-[9px] text-slate-500">Details to supply</p></div>)}</div>
      {features.includes("Payments") && <p className="mt-3 border-t border-stone-200 pt-2 text-xs">Payment · {answers.payment?.join(", ") || "To be decided"}</p>}
      {answers.fulfilment && <p className="mt-1 text-xs">Receive by · {answers.fulfilment.join(", ")}</p>}
    </div> : <div className="concept-orbit" aria-hidden="true"><span>Idea</span><span>People</span><span>Experience</span></div>}
    <ol className="mt-4 flex flex-wrap gap-2">{steps.filter(Boolean).map((step, i) => <li key={String(step)} className="journey-step"><span>{i + 1}</span>{step}</li>)}</ol>
    <p className="mt-3 text-[11px] leading-relaxed text-slate-500">{steps.some(Boolean) ? "Based on your selected features. This is a journey sketch; example products are placeholders." : "Choose features to map what your visitors will do."}</p>
  </section>;
}
