"use client";
import { useEffect, useRef, useState } from "react";
import { generateBrief } from "@/lib/api";
import { answerStatus, discoverySource, questionsFor, type Answers, type Question } from "@/lib/discovery";
import type { GenerateBriefResponse } from "@/lib/types";
import { VoiceInput } from "./VoiceInput";
import { JourneyPreview } from "./JourneyPreview";

export function WebsiteIntake({ disabled, onAdd, onGenerate }: { disabled: boolean; onAdd: (text: string) => void; onGenerate?: (text: string) => void }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [index, setIndex] = useState(0);
  const [review, setReview] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [analysis, setAnalysis] = useState<GenerateBriefResponse | null>(null);
  const [followups, setFollowups] = useState<Question[]>([]);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [notesTab, setNotesTab] = useState("recorded");
  const controller = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => { heading.current?.focus(); }, [index, review]);
  const questions = [...questionsFor(answers), ...followups];
  const question = questions[Math.min(index, questions.length - 1)];
  const entries = questions.filter(q => answers[q.id]?.some(v => v.trim()));
  const busy = disabled || checking;
  const source = discoverySource(answers, questions);
  const statuses = ["recorded", "missing", "unclear", "unconfirmed"] as const;
  const labels = { recorded: "Recorded", missing: "Missing", unclear: "Unclear", unconfirmed: "Unconfirmed" };
  const update = (value: string[]) => {
    setAnswers(previous => {
      if (["project", "idea"].includes(question.id) && previous[question.id]?.join() !== value.join()) {
        setFollowups([]); setAnalysis(null);
        return { role: previous.role ?? [], project: previous.project ?? [], idea: previous.idea ?? [], [question.id]: value };
      }
      const next = { ...previous, [question.id]: value };
      const active = new Set([...questionsFor(next), ...followups].map(q => q.id));
      return Object.fromEntries(Object.entries(next).filter(([id]) => active.has(id) || active.has(id.replace(/:notes$/, ""))));
    });
    setConfirmed(false); setError("");
  };
  const choose = (value: string) => {
    const current = answers[question.id] ?? [];
    update(question.multiple ? current.includes(value) ? current.filter(v => v !== value) : [...current.filter(v => v !== "To be confirmed"), value] : [value]);
  };
  const goTo = (id: string) => { setIndex(questions.findIndex(q => q.id === id)); setReview(false); setConfirmed(false); };
  const next = () => index === questions.length - 1 ? setReview(true) : setIndex(index + 1);
  const checkGaps = async () => {
    controller.current?.abort();
    const abort = new AbortController(); controller.current = abort;
    setChecking(true); setError("");
    try {
      const result = await generateBrief({ request_text: source, client_language: "und", output_language: "en", question_language: "en" }, abort.signal);
      if (abort.signal.aborted) return;
      setAnalysis(result);
      // Retain answered follow-ups and add only new questions from the latest verified review.
      const existing = new Set(questions.map(q => q.title.toLowerCase().trim()));
      const additional = result.client_questions.filter(q => !existing.has(q.text.toLowerCase().trim())).map((q, i) => ({ id: `followup-${followups.length + i}`, title: q.text, hint: q.priority_reason || "This detail needs clarification before the developer can estimate the work." }));
      setFollowups(previous => [...previous, ...additional]);
      setConfirmed(false);
      if (additional.length) { setIndex(questions.length); setReview(false); }
    } catch (err) { if (!abort.signal.aborted) setError(err instanceof Error ? err.message : "Could not review the answers. Please retry."); }
    finally { if (!abort.signal.aborted) setChecking(false); }
  };
  const latestReview = analysis?.original_request === source;
  const suggestedFilters = question.id === "filters" ? ["Size", "Price", "Brand", "Colour", "Condition"] : [];
  return <section className="discovery-shell" aria-label="Guided project discovery">
    <div className="discovery-toolbar"><span className="eyebrow">THE DISCOVERY ROOM</span><button type="button" disabled={busy} onClick={() => setReview(!review)} className="quiet-button">{review ? "Continue questions" : `Review answers (${entries.length})`}</button></div>
    <div className="discovery-layout">
      <div className="conversation-column">
        <div className="conversation-card">
          <div className="flex items-center gap-3"><div className={`guide-orb ${checking ? "thinking" : ""}`} aria-hidden="true"/><div><p className="text-xs font-semibold tracking-wide text-teal-900">BriefReady guide</p><p className="mt-1 text-xs text-slate-500">{review ? "Let’s make sure we understood you." : "One decision at a time. In your own words."}</p></div></div>
          {review ? <div className="mt-8">
            <h2 ref={heading} tabIndex={-1} className="question-title">Does this reflect your project?</h2>
            <p className="question-hint">Review your decisions, revisit open questions, then create the developer brief. Undecided details stay marked for clarification.</p>
            <dl className="answer-review">{entries.map(q => <div key={q.id}><dt>{q.title}</dt><dd>{answers[q.id].join(", ")}{answers[`${q.id}:notes`]?.length ? ` · ${answers[`${q.id}:notes`].join(" ")}` : ""}</dd><button type="button" disabled={busy} onClick={() => goTo(q.id)}>Change answer</button></div>)}</dl>
            <div className="review-actions"><button type="button" disabled={busy || !answers.idea?.[0]} onClick={() => void checkGaps()} className="secondary-button">{checking ? "Reviewing your decisions…" : analysis ? "Check for remaining gaps" : "Check for gaps"}</button><p className="text-xs leading-relaxed text-slate-500">Reviews your answers with the analysis service and brings back focused clarification questions.</p></div>
            {analysis && <p className="mt-3 text-xs text-teal-800">{latestReview ? "Review is up to date. Any remaining gaps stay visible in the brief." : "Answers have changed since the last review. Check again or include them in the final analysis."}</p>}
            <label className="confirmation"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} />These answers reflect what I have decided. Uncertain answers still need clarification.</label>
            <button type="button" disabled={busy || !confirmed || !answers.project?.length} className="primary-button" onClick={() => { if (onGenerate) onGenerate(source); else onAdd(source); setConfirmed(false); }}>{onGenerate ? "Create my developer brief" : "Add confirmed answers to request"}<span aria-hidden="true"> ↗</span></button>
          </div> : <fieldset disabled={busy} className="mt-8 min-w-0" key={question.id}>
            <legend className="sr-only">{question.title}</legend>
            <h2 ref={heading} tabIndex={-1} className="question-title">{question.title}</h2>
            <p className="question-hint">{question.hint}</p>
            {question.multiple && <p className="mt-3 text-xs font-medium text-teal-800">Choose as many as you need.</p>}
            {question.options && <div className="choice-grid">{question.options.map((option, i) => <button key={option} type="button" aria-pressed={answers[question.id]?.includes(option) ?? false} onClick={() => choose(option)} className="choice-card"><span className="choice-number" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span><span>{option}</span><span className="choice-check" aria-hidden="true">{answers[question.id]?.includes(option) ? "✓" : "+"}</span></button>)}</div>}
            {suggestedFilters.length > 0 && <div className="mt-5 flex flex-wrap gap-2">{suggestedFilters.map(filter => <button type="button" key={filter} className="filter-chip" onClick={() => { const values = (answers[question.id]?.[0] || "").split(", ").filter(Boolean); update([[...new Set([...values, filter])].join(", ")]); }}>{filter} +</button>)}</div>}
            <label className={question.options ? "mt-5 block text-xs text-slate-500" : "sr-only"} htmlFor="discovery-answer">{question.options ? "Add a detail or describe another answer (optional)" : question.title}</label>
            <textarea id="discovery-answer" aria-label={question.options ? "Additional details" : question.title} value={answers[question.options ? `${question.id}:notes` : question.id]?.[0] ?? ""} onChange={e => { if (question.options) { setAnswers(previous => ({ ...previous, [`${question.id}:notes`]: [e.target.value] })); setConfirmed(false); } else update([e.target.value]); }} maxLength={700} rows={question.options ? 2 : 4} placeholder={question.options ? "Anything else we should know?" : "Tell us in your own words…"} className="discovery-answer" />
            <VoiceInput key={question.id} disabled={busy} onTranscript={text => { if (question.options) { setAnswers(previous => ({ ...previous, [`${question.id}:notes`]: [text] })); setConfirmed(false); } else update([text]); }} />
            <div className="conversation-navigation"><button type="button" disabled={index === 0} onClick={() => setIndex(Math.max(0, index - 1))} className="quiet-button">Back</button><div className="flex gap-2"><button type="button" onClick={() => { update(["To be confirmed"]); next(); }} className="quiet-button">Decide later</button><button type="button" disabled={!answers[question.id]?.some(v => v.trim()) && !answers[`${question.id}:notes`]?.some(v => v.trim())} onClick={next} className="primary-button">{index === questions.length - 1 ? "Check answers" : "Continue"}<span aria-hidden="true"> →</span></button></div></div>
          </fieldset>}
          {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
        </div>
        <div className="journey-progress"><span>{review ? "YOUR DECISIONS" : `QUESTION ${index + 1} / ${questions.length}`}</span><div><span style={{ width: `${Math.min(100, ((index + 1) / questions.length) * 100)}%` }}/></div><span>{review ? "Ready for review" : "Your path adapts as you answer"}</span></div>
      </div>
      <aside className="discovery-sidebar" aria-label="Project notebook and visual preview">
        <JourneyPreview answers={answers} />
        <section className="project-notebook" aria-label="Project notebook"><div className="flex items-center justify-between"><h3 className="font-serif text-xl">Project notebook</h3><span className="notebook-dot" aria-hidden="true"/></div><p className="mt-1 text-xs text-slate-500">Your thoughts, kept in order.</p>
          <div className="notebook-tabs" role="group" aria-label="Note categories">{statuses.map(status => <button key={status} type="button" aria-pressed={notesTab === status} onClick={() => setNotesTab(status)}>{labels[status]} <span>{questions.filter(q => answerStatus(answers[q.id]) === status).length}</span></button>)}</div>
          <ul className="notebook-lines">{questions.filter(q => answerStatus(answers[q.id]) === notesTab).map(q => <li key={q.id}><button type="button" disabled={busy} onClick={() => goTo(q.id)}><span className="block text-xs text-slate-500">{q.title}</span><span className="mt-1 block text-sm">{notesTab === "missing" ? "Still to discuss." : answers[q.id]?.join(", ")}</span></button></li>)}</ul>
          {!questions.some(q => answerStatus(answers[q.id]) === notesTab) && <p className="py-5 text-sm text-slate-500">{notesTab === "recorded" ? "Your answers will appear here." : "Nothing here right now."}</p>}
          <p className="mt-3 text-[11px] leading-relaxed text-slate-500">Recorded answers await your review. Unclear wording and undecided answers need a closer look.</p>
          {analysis && <details className="mt-4 border-t border-stone-200 pt-3"><summary className="text-xs font-semibold">Last analysis · {latestReview ? "current" : "earlier answers"}</summary>{["confirmed", "unclear", "missing"].map(category => <div key={category} className="mt-3"><h4 className="text-xs font-semibold capitalize">{category}</h4><ul className="mt-1 space-y-2">{analysis.findings.filter(f => f.category === category).map(f => <li key={f.id} className="text-xs text-slate-600">{f.description}</li>)}</ul></div>)}</details>}
        </section>
      </aside>
    </div>
  </section>;
}
