"use client";
import { useEffect, useRef, useState } from "react";
import { generateBrief, inspectTechnicalRequirements } from "@/lib/api";
import { answerStatus, discoverySubmission, questionsFor, reservationInputs, reservationTest, workflowShortlist, type Answers, type Question } from "@/lib/discovery";
import type { GenerateBriefResponse, GuidedAnswers } from "@/lib/types";
import { VoiceInput } from "./VoiceInput";
import { JourneyPreview } from "./JourneyPreview";
import { requirementStatuses, StatusTile, type RequirementStatus } from "./RequirementStatus";

const discoveryQuestionIds: Record<string, string> = {
  "q-detail-catalogue-filters": "filters",
  "q-detail-checkout": "cart",
  "q-detail-fulfilment": "fulfilment",
  "q-detail-attendance": "attendance",
  "q-detail-access-roles": "roleRules",
  "q-detail-booking-confirmation": "serviceConfirmation",
  "q-detail-booking-approver": "serviceApprover",
  "q-detail-booking-decline": "serviceDecline",
  "q-detail-booking-availability": "serviceAvailability",
  "q-detail-approval-mode": "approval",
  "q-detail-approval-owner": "approvalOwner",
  "q-detail-approval-second": "approvalSecond",
  "q-detail-approval-condition": "approvalCondition",
};

export function WebsiteIntake({ disabled, onAdd, onGenerate }: { disabled: boolean; onAdd: (text: string) => void; onGenerate?: (text: string, guided: GuidedAnswers) => void }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [questionId, setQuestionId] = useState("role");
  const [review, setReview] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [analysis, setAnalysis] = useState<GenerateBriefResponse | null>(null);
  const [followups, setFollowups] = useState<Question[]>([]);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [notesTab, setNotesTab] = useState<Exclude<RequirementStatus, "confirmed">>("recorded");
  const [canReadAloud, setCanReadAloud] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => { setCanReadAloud("speechSynthesis" in window && "SpeechSynthesisUtterance" in window); }, []);
  useEffect(() => () => window.speechSynthesis?.cancel(), [questionId, review]);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [questionId, review]);
  const interview = questionsFor(answers);
  const technicalQuestions = followups.filter(item => item.id.startsWith("followup-technical-"));
  const questions = interview.flatMap(item => item.id === "features" ? [item, ...technicalQuestions] : [item]);
  questions.push(...followups.filter(item => !item.id.startsWith("followup-technical-")));
  const index = Math.max(0, questions.findIndex(item => item.id === questionId));
  const question = questions[index];
  const valuesFor = (id: string) => [...(answers[id] ?? []), ...(answers[`${id}:notes`] ?? [])];
  const entries = questions.filter(q => valuesFor(q.id).some(v => v.trim()));
  const busy = disabled || checking;
  const submission = discoverySubmission(answers, questions);
  const source = submission.request_text;
  const proposedTest = reservationTest(answers);
  const statuses = ["recorded", "unclear", "unconfirmed", "missing"] as const;
  const labels = { recorded: "Recorded", missing: "Missing", unclear: "Unclear", unconfirmed: "Unconfirmed" };
  const notebookGroups = { recorded: [] as Question[], unclear: [] as Question[], unconfirmed: [] as Question[], missing: [] as Question[] };
  for (const item of questions) notebookGroups[answerStatus(valuesFor(item.id))].push(item);
  const openQuestions = questions.filter(q => answerStatus(valuesFor(q.id)) !== "recorded");
  const nextDecisions = workflowShortlist(questions, answers);
  const update = (value: string[]) => {
    const contextChanged = ["project", "idea", "offer"].includes(question.id) && answers[question.id]?.join() !== value.join();
    const branchChanged = (question.workflow || ["features", "payment", "fulfilment", ...reservationInputs, "permissions", "integrations", "eventCapacity", "weatherLocation"].includes(question.id)) && answers[question.id]?.join() !== value.join();
    if (contextChanged || branchChanged) { setFollowups([]); setAnalysis(null); }
    setAnswers(previous => {
      if (contextChanged) {
        const keep = ["role", "role:notes", "project"];
        if (question.id !== "project") keep.push("project:notes", "idea");
        if (question.id === "offer") keep.push("offer");
        return Object.fromEntries(Object.entries({ ...previous, [question.id]: value }).filter(([id]) => keep.includes(id)));
      }
      const next = { ...previous, [question.id]: value };
      if (branchChanged && reservationInputs.includes(question.id)) {
        delete next.reservationTest;
        delete next["reservationTest:notes"];
      }
      if (branchChanged && question.id === "bookings") {
        for (const id of ["holdDuration", "holdVisibility", "depositRule"]) {
          delete next[id];
          delete next[`${id}:notes`];
        }
      }
      const active = new Set([...questionsFor(next), ...(branchChanged ? [] : followups)].map(q => q.id));
      return Object.fromEntries(Object.entries(next).filter(([id]) => active.has(id) || active.has(id.replace(/:notes$/, ""))));
    });
    setConfirmed(false); setError("");
  };
  const choose = (value: string) => {
    const current = answers[question.id] ?? [];
    update(question.multiple ? current.includes(value) ? current.filter(v => v !== value) : [...current.filter(v => v !== "To be confirmed"), value] : [value]);
  };
  const updateAnswerText = (text: string) => {
    if (!question.options) { update([text]); return; }
    const notesId = `${question.id}:notes`;
    if ((answers[notesId]?.[0] ?? "") === text) return;
    const affectsReservation = reservationInputs.includes(question.id);
    if (affectsReservation) { setFollowups([]); setAnalysis(null); }
    setAnswers(previous => {
      const next = { ...previous, [notesId]: [text] };
      if (affectsReservation) {
        delete next.reservationTest;
        delete next["reservationTest:notes"];
      }
      return next;
    });
    setConfirmed(false);
    setError("");
  };
  const goTo = (id: string) => { setQuestionId(id); setReview(false); setConfirmed(false); };
  const next = () => index === questions.length - 1 ? setReview(true) : setQuestionId(questions[index + 1].id);
  const continueInterview = () => {
    const requestMentionsTechnicalWork = /\b(?:uploads?|exports?|log[ -]?in|sign[ -]?in|notifications?|migrat\w*|import existing|searchable|search (?:the )?(?:records|articles|documents|directory|archive)|integrat\w*|sync with|WCAG|accessibility|concurrent users)\b/i.test(source);
    if (question.id === "features" && !technicalQuestions.length && (requestMentionsTechnicalWork || !question.options)) {
      void checkGaps(true, next);
    } else {
      next();
    }
  };
  const readQuestion = () => {
    window.speechSynthesis.cancel();
    const speech = new SpeechSynthesisUtterance(question.title);
    speech.lang = "en-IN";
    speech.rate = 0.9;
    const voice = window.speechSynthesis.getVoices().find(candidate => candidate.lang === speech.lang);
    if (voice) speech.voice = voice;
    window.speechSynthesis.speak(speech);
  };
  const checkGaps = async (technicalOnly = false, continueWithoutQuestions?: () => void) => {
    if (!technicalOnly && analysis?.original_request === source) return;
    controller.current?.abort();
    const abort = new AbortController(); controller.current = abort;
    setChecking(true); setError("");
    try {
      const inspect = technicalOnly ? inspectTechnicalRequirements : generateBrief;
      const result = await inspect({ ...submission, client_language: "und", output_language: "en", question_language: "en" }, abort.signal);
      if (abort.signal.aborted) return;
      if (!technicalOnly) setAnalysis(result);
      const next: Question[] = [];
      const additional: Question[] = [];
      for (const candidate of result.client_questions) {
        const title = candidate.text.trim().toLowerCase();
        if (next.some(item => item.title.trim().toLowerCase() === title)) continue;
        const prior = questions.find(item => item.id === discoveryQuestionIds[candidate.id] ||
          item.title.trim().toLowerCase() === title);
        if (prior) {
          const unresolved = candidate.id.startsWith("q-detail-weather-") || candidate.id.startsWith("q-technical-") || answerStatus(valuesFor(prior.id)) !== "recorded";
          if (unresolved && !next.some(item => item.id === prior.id)) next.push(prior);
        } else {
          const currency = candidate.text === "What currency is that budget in?";
          const item: Question = {
            id: currency ? "followup-budget-currency" : candidate.id.replace(/^q-/, "followup-").slice(0, 64),
            title: candidate.text,
            hint: candidate.priority_reason || "Clarify this decision before estimating the work.",
            sourceQuote: result.findings.find(finding => candidate.linked_finding_ids.includes(finding.id))
              ?.evidence.find(item => item.kind === "source_quote")?.quote ?? undefined,
            options: currency ? ["INR", "USD", "EUR", "GBP"] : undefined,
          };
          if (questions.some(question => question.id === item.id) || additional.some(question => question.id === item.id)) continue;
          additional.push(item);
          next.push(item);
        }
        if (next.length === 3) break;
      }
      setFollowups(previous => [...previous, ...additional]);
      setConfirmed(false);
      if (next.length) goTo(next[0].id);
      else if (continueWithoutQuestions) continueWithoutQuestions();
      else if (technicalOnly) setError("No additional technical decisions were identified from the details shared so far.");
    } catch (err) {
      if (!abort.signal.aborted) {
        setError(err instanceof Error ? err.message : "Could not review the answers. Please retry.");
        continueWithoutQuestions?.();
      }
    }
    finally { if (!abort.signal.aborted) setChecking(false); }
  };
  const latestReview = analysis?.original_request === source;
  const suggestedFilters = question.id === "filters" ? ["Size", "Price", "Brand", "Colour", "Condition"] : [];
  return <section className="discovery-shell" aria-label="Guided project discovery">
    <div className="discovery-toolbar"><span className="eyebrow">{review ? "Review intake" : `Question ${index + 1} of ${questions.length}`}</span><button type="button" disabled={busy} onClick={() => setReview(!review)} className="quiet-button">{review ? "Continue questions" : `Review answers (${entries.length})`}</button></div>
    <div className="discovery-layout">
      <div className="conversation-column">
        <div className="conversation-card">
          {review ? <div>
            <h2 ref={heading} tabIndex={-1} className="question-title">Review your project plan</h2>
            <p className="question-hint">Review your decisions, revisit open questions, then create both briefs. Undecided details stay marked for clarification.</p>
            {nextDecisions.length > 0 && <section className="mt-4 rounded-xl border border-teal-100 bg-teal-50/60 p-3" aria-label="Next workflow decisions">
              <h3 className="text-sm font-semibold">Next workflow decisions</h3>
              <ol className="mt-2 grid gap-2">
                {nextDecisions.map(item => <li key={item.id}><button type="button" disabled={busy} className="text-left text-sm text-teal-800 underline" onClick={() => goTo(item.id)}>{item.title}</button></li>)}
              </ol>
            </section>}
            {openQuestions.length > 0 && <details className="mt-4 rounded-xl border border-teal-100 bg-teal-50/40 p-3">
              <summary className="text-sm font-semibold">{openQuestions.length} details still open</summary>
              <ul className="mt-3 max-h-52 space-y-2 overflow-auto">{openQuestions.map(item => {
                const status = answerStatus(valuesFor(item.id));
                return <li key={item.id}><button type="button" disabled={busy} className="text-left text-sm" onClick={() => goTo(item.id)}><span className="mr-2 text-xs font-semibold text-teal-800">{labels[status]}</span>{item.title}</button></li>;
              })}</ul>
            </details>}
            {proposedTest && <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm"><p className="font-semibold">{answers.reservationTest?.[0] === "Approve this test" ? "Approved reservation test" : "Proposed reservation test"}</p><p className="mt-1">{proposedTest}</p><button type="button" disabled={busy} className="mt-2 text-xs font-semibold text-teal-800" onClick={() => goTo("reservationTest")}>Review this test</button></div>}
            <dl className="answer-review">{entries.map(q => <div key={q.id}><dt>{q.title}</dt><dd>{valuesFor(q.id).filter(v => v.trim()).join(" · ")}</dd><button type="button" disabled={busy} onClick={() => goTo(q.id)}>Change answer</button></div>)}</dl>
            <div className="review-actions"><button type="button" disabled={busy || !answers.idea?.[0] || latestReview} onClick={() => void checkGaps()} className="secondary-button">{checking ? "Reviewing your decisions…" : latestReview ? "Gaps checked" : "Check for gaps"}</button><p className="text-xs leading-relaxed text-slate-500">Get up to three follow-up questions about open decisions.</p></div>
            {analysis && <p className="mt-3 text-xs text-teal-800">{latestReview ? "Review is up to date. Any remaining gaps stay visible in the brief." : "Answers have changed since the last review. Check again or include them in the final analysis."}</p>}
            <label className="confirmation"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} />These answers reflect what I have decided. Uncertain answers still need clarification.</label>
            <button type="button" disabled={busy || !confirmed || !answers.idea?.[0]?.trim() && !answers.project?.length} className="primary-button" onClick={() => { if (onGenerate) onGenerate(source, submission.guided_answers); else onAdd(source); setConfirmed(false); }}>{onGenerate ? "Generate briefs" : "Add confirmed answers to request"}<span aria-hidden="true"> ↗</span></button>
          </div> : <fieldset disabled={busy} className="min-w-0" key={question.id}>
            <legend className="sr-only">{question.title}</legend>
            <h2 ref={heading} tabIndex={-1} className="question-title">{question.title}</h2>
            <p className="question-hint">{question.hint}</p>
            {question.sourceQuote && <p className="mt-2 text-sm text-slate-700">From your request: <q>{question.sourceQuote}</q></p>}
            {question.id === "reservationTest" && proposedTest && <p className="mt-4 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm">{proposedTest}</p>}
            {canReadAloud && <button type="button" onClick={readQuestion} className="mt-2 text-xs font-semibold text-teal-800">Listen to question</button>}
            {question.suggestions && <div className="mt-5 flex flex-wrap gap-2" aria-label="Suggested goals">{question.suggestions.map(suggestion => <button key={suggestion} type="button" className="filter-chip" onClick={() => {
              const current = answers[question.id]?.[0]?.trim() ?? "";
              if (current.includes(suggestion)) return;
              const nextIdea = current && current !== "To be confirmed" ? `${current}\n${suggestion}` : suggestion;
              if (nextIdea.length <= 700) update([nextIdea]);
            }}>{suggestion}</button>)}</div>}
            {question.multiple && <p className="mt-3 text-xs font-medium text-teal-800">Choose as many as you need.</p>}
            {question.options && <div className="choice-grid">{question.options.map(option => <button key={option} type="button" aria-pressed={answers[question.id]?.includes(option) ?? false} onClick={() => choose(option)} className="choice-card"><span>{option}{question.recommended?.includes(option) && <span aria-hidden="true" className="block text-xs text-teal-800">From your description</span>}</span><span className="choice-check" aria-hidden="true">{answers[question.id]?.includes(option) ? "✓" : "+"}</span></button>)}</div>}
            {suggestedFilters.length > 0 && <div className="mt-5 flex flex-wrap gap-2">{suggestedFilters.map(filter => <button type="button" key={filter} className="filter-chip" onClick={() => { const values = (answers[question.id]?.[0] || "").split(", ").filter(Boolean); update([[...new Set([...values, filter])].join(", ")]); }}>{filter} +</button>)}</div>}
            <label className={question.options ? "mt-5 block text-xs text-slate-500" : "sr-only"} htmlFor="discovery-answer">{question.options ? "Add a detail or describe another answer (optional)" : question.title}</label>
            <textarea id="discovery-answer" aria-label={question.options ? "Additional details" : question.title} value={answers[question.options ? `${question.id}:notes` : question.id]?.[0] ?? ""} onChange={e => updateAnswerText(e.target.value)} maxLength={700} rows={question.options ? 2 : 4} placeholder={question.options ? "Anything else we should know?" : "Tell us in your own words…"} className="discovery-answer" />
            <VoiceInput key={question.id} answerId="discovery-answer" disabled={busy} onTranscript={updateAnswerText} />
            {question.id === "features" && answers.idea?.[0]?.trim() && (
              <button type="button" className="secondary-button mt-3" onClick={() => void checkGaps(true)}>
                {checking ? "Checking technical details…" : "Check technical details"}
              </button>
            )}
            <div className="conversation-navigation"><button type="button" disabled={index === 0} onClick={() => setQuestionId(questions[index - 1].id)} className="quiet-button">Back</button><div className="flex gap-2"><button type="button" onClick={() => { update(["To be confirmed"]); next(); }} className="quiet-button">Decide later</button><button type="button" disabled={!valuesFor(question.id).some(v => v.trim()) || (question.id === "reservationTest" && answers.reservationTest?.[0] === "Use my own test" && !answers["reservationTest:notes"]?.[0]?.trim())} onClick={continueInterview} className="primary-button">{index === questions.length - 1 ? "Check answers" : "Continue"}<span aria-hidden="true"> →</span></button></div></div>
          </fieldset>}
          {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
        </div>
      </div>
      <details className="fax-notebook">
        <summary>
          <strong>Project notebook</strong>
          <span>{entries.length} recorded</span>
          <span className="fax-notebook-action" aria-hidden="true">
            <span className="fax-notebook-open">Open</span>
            <span className="fax-notebook-close">Close</span>
          </span>
        </summary>
        <div className="notebook-workspace">
          <section className="project-notebook" aria-labelledby="project-notebook-heading">
            <h3 id="project-notebook-heading" className="sr-only">Answer status</h3>
            <div className="requirement-status-grid notebook-tabs" role="group" aria-label="Note categories">
              {statuses.map(status => <button key={status} type="button" className="requirement-status-tile" data-status={status} aria-label={`${requirementStatuses[status].label} (${notebookGroups[status].length})`} aria-controls="notebook-question-panel" aria-pressed={notesTab === status} onClick={() => setNotesTab(status)}><StatusTile status={status} count={notebookGroups[status].length} /></button>)}
            </div>
            {analysis && <details className="mt-4 border-t border-stone-200 pt-3"><summary className="text-xs font-semibold">Last analysis · {latestReview ? "current" : "earlier answers"}</summary>{["confirmed", "unclear", "missing"].map(category => <div key={category} className="mt-3"><h4 className="text-xs font-semibold capitalize">{category}</h4><ul className="mt-1 space-y-2">{analysis.findings.filter(f => f.category === category).map(f => <li key={f.id} className="text-xs text-slate-600">{f.description}</li>)}</ul></div>)}</details>}
          </section>
          <section id="notebook-question-panel" className="notebook-question-panel" aria-labelledby="notebook-question-heading" data-status={notesTab}>
            <h3 id="notebook-question-heading" className="notebook-question-heading">{requirementStatuses[notesTab].label}<span>{notebookGroups[notesTab].length}</span></h3>
            {notebookGroups[notesTab].length ? <ul className="notebook-lines" key={notesTab}>
              {notebookGroups[notesTab].map(item => <li key={item.id}>
                <button type="button" disabled={busy} aria-current={!review && item.id === question.id ? "step" : undefined} onClick={() => { heading.current?.scrollIntoView?.({ block: "nearest" }); goTo(item.id); }}>
                  <span className="min-w-0"><span className="block text-sm font-semibold">{item.title}</span>
                  <span className="mt-1 block text-xs text-slate-600">{notesTab === "missing" ? "Answer this question" : valuesFor(item.id).filter(v => v.trim()).join(" · ")}</span></span>
                  <span aria-hidden="true">→</span>
                </button>
              </li>)}
            </ul> : <p className="requirement-empty">{notesTab === "recorded" ? "Your answers will appear here as you go." : `No ${labels[notesTab].toLowerCase()} details right now.`}</p>}
          </section>
        </div>
        <JourneyPreview answers={answers} />
      </details>
    </div>
  </section>;
}
