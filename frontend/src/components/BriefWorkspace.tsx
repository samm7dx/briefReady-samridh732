"use client";

import React, { useEffect, useRef, useState } from "react";
import { BriefReadyClientError, generateBrief } from "@/lib/api";
import {
  copyTextToClipboard,
  formatBriefSection,
  formatCompleteBrief,
  formatDeliverablesSection,
  formatQuestionsSection,
} from "@/lib/clipboard";
import { countCodePoints, utf8ByteLength } from "@/lib/offsets";
import { compareEvidence, keepUnchangedChecks, keepUnchangedEdits, rebaseWorkflowRule, type ConfirmedWorkflowRule, type RevisionReview } from "@/lib/revisions";
import type { GenerateBriefResponse, GuidedAnswers, LocalWorkspaceState } from "@/lib/types";
import { BeforeYouQuote } from "./BeforeYouQuote";
import { FindingCard } from "./FindingCard";
import { StatusTile } from "./RequirementStatus";
import { WebsiteIntake } from "./WebsiteIntake";
import { RevisionComparison } from "./RevisionComparison";
import { WorkflowConflictReview } from "./WorkflowConflictReview";
import {
  type ActiveEvidenceSelection,
  OriginalRequestPane,
} from "./OriginalRequestPane";

const MAX_CODE_POINTS = 12_000;
const MAX_UTF8_BYTES = 48 * 1024;

const SAMPLE_REQUESTS = [
  {
    label: "Sample: Vague website",
    text: "Build a modern website quickly.",
  },
  {
    label: "Sample: E-commerce brief",
    text: "Build a clothing store. Customers browse products, add to cart and order. Admin should manage everything. Ready quickly.",
  },
  {
    label: "Sample: Conflicting dates",
    text: "Build a website for our team. Launch by 10 Jan, and final delivery must be 25 Feb.",
  },
];

function toWorkspaceState(res: GenerateBriefResponse): LocalWorkspaceState {
  return {
    originalRequest: res.original_request,
    clientLanguage: res.client_language,
    outputLanguage: res.output_language,
    questionLanguage: res.question_language,
    briefTitle: res.editable_brief.title,
    draftLabel: res.editable_brief.draft_label,
    fields: res.editable_brief.fields.map((f) => ({ ...f })),
    findings: res.findings.map((f) => ({ ...f })),
    deliverables: res.deliverables.map((d) => ({
      ...d,
      checked: d.initial_checked,
    })),
    questions: res.client_questions.map((q) => ({ ...q })),
    reviewItems: res.review_items.map((r) => ({ ...r })),
  };
}

export function BriefWorkspace() {
  const [requestText, setRequestText] = useState("");
  const [showDiscovery, setShowDiscovery] = useState(true);
  const [refinement, setRefinement] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorState, setErrorState] = useState<{
    message: string;
    code: string;
    retryable: boolean;
  } | null>(null);
  const [workspace, setWorkspace] = useState<LocalWorkspaceState | null>(null);
  const [revisionReview, setRevisionReview] = useState<RevisionReview | null>(null);
  const [activeEvidence, setActiveEvidence] =
    useState<ActiveEvidenceSelection | null>(null);
  const [copyStatus, setCopyStatus] = useState<{
    target: string;
    ok: boolean;
  } | null>(null);

  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const requestInputRef = useRef<HTMLTextAreaElement>(null);
  const evidenceTriggerRef = useRef<HTMLElement | null>(null);
  const guidedSourceRef = useRef<{ source: string; answers: GuidedAnswers } | null>(null);
  const reviewedSourceRef = useRef<{ number: number; baseline?: LocalWorkspaceState; guided?: GuidedAnswers }>({ number: 1 });
  const workspaceRef = useRef(workspace);
  const confirmedRules = useRef<{ source: string; decisions: ConfirmedWorkflowRule[] } | null>(null);
  useEffect(() => { workspaceRef.current = workspace; }, [workspace]);

  const codePointCount = countCodePoints(requestText);
  const byteCount = utf8ByteLength(requestText);
  const isOverLimit =
    codePointCount > MAX_CODE_POINTS || byteCount > MAX_UTF8_BYTES;

  const submitAnalysis = async (source = requestText, choice?: ConfirmedWorkflowRule) => {
    if (isLoading) return;

    if (!source.trim()) {
      setErrorState({
        message: "Enter a client project request before generating a brief.",
        code: "CLIENT_EMPTY_INPUT",
        retryable: false,
      });
      return;
    }

    if (countCodePoints(source) > MAX_CODE_POINTS || utf8ByteLength(source) > MAX_UTF8_BYTES) {
      setErrorState({
        message: `Request exceeds limit (${MAX_CODE_POINTS.toLocaleString()} characters / 48 KiB UTF-8).`,
        code: "CLIENT_INPUT_TOO_LARGE",
        retryable: false,
      });
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++requestSeqRef.current;

    setIsLoading(true);
    setErrorState(null);
    setCopyStatus(null);

    try {
      const guided = guidedSourceRef.current;
      const guidedAnswers = guided && (source === guided.source || source.startsWith(`${guided.source}\n\nClient clarification:\n`)) ? guided.answers : undefined;
      const previousRules = confirmedRules.current?.source === source ? confirmedRules.current.decisions :
        confirmedRules.current?.decisions.flatMap(rule => rebaseWorkflowRule(rule, source)) ?? [];
      const rules = choice ? [...previousRules.filter(rule => rule.selection.conflict_id !== choice.selection.conflict_id), choice] : previousRules;
      const resolutions = rules.map(rule => rule.selection);
      const result = await generateBrief(
        {
          request_text: source,
          client_language: "und",
          output_language: "en",
          question_language: "und",
          ...(guidedAnswers ? { guided_answers: guidedAnswers } : {}),
          ...(resolutions.length ? { workflow_resolutions: resolutions } : {}),
        },
        controller.signal
      );

      // Ignore stale responses if a newer request was started
      if (seq !== requestSeqRef.current) return;

      const baseline = toWorkspaceState(result);
      const previous = workspaceRef.current;
      const previousBaseline = reviewedSourceRef.current.baseline;
      const next = { ...baseline };
      if (previous && previousBaseline) {
        Object.assign(next, keepUnchangedEdits(previousBaseline, previous, baseline));
        next.deliverables = keepUnchangedChecks(previous, next);
        if (previousBaseline.originalRequest !== baseline.originalRequest) {
          const from = reviewedSourceRef.current.number;
          setRevisionReview({
            from, to: from + 1, previousSource: previousBaseline.originalRequest, currentSource: baseline.originalRequest,
            changes: compareEvidence(previousBaseline, baseline, reviewedSourceRef.current.guided, guidedAnswers),
          });
          reviewedSourceRef.current.number = from + 1;
        }
      }
      reviewedSourceRef.current.guided = guidedAnswers;
      reviewedSourceRef.current.baseline = baseline;
      confirmedRules.current = { source, decisions: rules.filter(({ selection }) => baseline.findings.some(finding =>
        finding.id === `f-resolved-${selection.conflict_id.slice(3)}` && finding.evidence[0]?.start === selection.start,
      )) };
      setWorkspace(next);
      setShowDiscovery(false);
      if (!choice) setRefinement("");
      setActiveEvidence(null);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      if (err instanceof BriefReadyClientError) {
        setErrorState({
          message: err.message,
          code: err.code,
          retryable: err.retryable,
        });
      } else {
        setErrorState({
          message: "An unexpected error occurred while generating the brief.",
          code: "UNKNOWN_ERROR",
          retryable: true,
        });
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setIsLoading(false);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitAnalysis();
  };

  const handleFieldChange = (fieldId: string, newValue: string) => {
    setWorkspace((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        fields: prev.fields.map((f) =>
          f.id === fieldId
            ? {
                ...f,
                value: newValue,
                status: "user_edited",
                source_finding_ids: [],
              }
            : f
        ),
      };
    });
  };

  const handleEditFinding = (
    findingId: string,
    title: string,
    description: string
  ) => {
    setWorkspace((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        findings: prev.findings.map((f) => {
          if (f.id !== findingId) return f;
          // Per API_CONTRACT.md §6: edited claims cannot remain Confirmed
          const nextCategory =
            f.category === "confirmed" ? "unclear" : f.category;
          return {
            ...f,
            category: nextCategory,
            state: "user_edited",
            title,
            description,
            edited: true,
          };
        }),
      };
    });
  };

  const handleToggleDeliverable = (deliverableId: string) => {
    setWorkspace((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        deliverables: prev.deliverables.map((d) =>
          d.id === deliverableId ? { ...d, checked: !d.checked } : d
        ),
      };
    });
  };

  const handleQuestionChange = (questionId: string, text: string) => {
    setWorkspace((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        questions: prev.questions.map((q) =>
          q.id === questionId ? { ...q, text } : q
        ),
      };
    });
  };

  const handleCopy = async (target: string, content: string) => {
    const ok = await copyTextToClipboard(content);
    setCopyStatus({ target, ok });
  };

  const selectEvidence = (selection: ActiveEvidenceSelection) => {
    evidenceTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setActiveEvidence(selection);
  };

  const returnFromEvidence = () => {
    setActiveEvidence(null);
    evidenceTriggerRef.current?.focus();
  };

  const confirmedFindings =
    workspace?.findings.filter((f) => f.category === "confirmed") ?? [];
  const unclearFindings =
    workspace?.findings.filter((f) => f.category === "unclear") ?? [];
  const missingFindings =
    workspace?.findings.filter((f) => f.category === "missing") ?? [];

  return (
    <div className="app-atmosphere mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
      <header className="app-intro">
        <div className="app-intro-top">
          <p className="app-wordmark">BriefReady</p>
          {workspace && <button type="button" onClick={() => setShowDiscovery(!showDiscovery)} className="quiet-button">{showDiscovery ? "View brief" : "Return to discovery"}</button>}
        </div>
        <h1 className="app-title">{showDiscovery ? "Let’s give your idea a shape." : "Review your brief"}</h1>
        <p className="app-intro-description">
          {showDiscovery ? "Speak, choose, or write. We’ll work through the details together and keep track of what still needs a decision." : "Review the evidence, settle open decisions, and refine the brief with your developer."}
        </p>
      </header>

      <div className="mb-8 space-y-4">
      <div hidden={!showDiscovery}><WebsiteIntake
        disabled={isLoading}
        onAdd={(text) => {
          setRequestText((current) => current.trim() ? `${current}\n\n${text}` : text);
          setErrorState(null);
          requestInputRef.current?.focus();
        }}
        onGenerate={(text, answers) => {
          guidedSourceRef.current = { source: text, answers };
          setRequestText(text);
          setErrorState(null);
          void submitAnalysis(text);
        }}
      /></div>
      <details open={!!errorState || (isLoading && !!requestText)}
        aria-label="Project request input"
        className="min-w-0 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
      >
        <summary className="mb-4 cursor-pointer text-sm font-semibold">Paste a message or review your collected answers</summary>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <label
            id="request-input-heading"
            htmlFor="project-request-input"
            className="text-sm font-semibold text-slate-900"
          >
            Client Project Request
          </label>
          {!requestText.trim() && <div className="flex flex-wrap gap-2">
            {SAMPLE_REQUESTS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                disabled={isLoading}
                onClick={() => {
                  setRequestText(sample.text);
                  setErrorState(null);
                  requestInputRef.current?.focus();
                }}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
              >
                {sample.label}
              </button>
            ))}
          </div>}
        </div>

        <form onSubmit={handleSubmit}>
          <textarea
            ref={requestInputRef}
            id="project-request-input"
            name="request_text"
            rows={7}
            value={requestText}
            onChange={(e) => {
              setRequestText(e.target.value);
              if (errorState) setErrorState(null);
            }}
            placeholder='Paste a client message or email here, e.g. "Build a modern website quickly."'
            aria-describedby="request-input-help"
            className="w-full rounded-lg border border-slate-300 bg-white p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />

          <div
            id="request-input-help"
            className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500"
          >
            <span>
              Submitted text is processed by the analysis provider. BriefReady keeps no account history.
            </span>
            <span
              className={`font-mono ${
                isOverLimit ? "font-semibold text-rose-600" : ""
              }`}
            >
              {codePointCount.toLocaleString()} /{" "}
              {MAX_CODE_POINTS.toLocaleString()} chars
            </span>
          </div>

          {errorState && (
            <div
              role="alert"
              className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900"
            >
              <div>
                <span>{errorState.message}</span>
                <span className="ml-2 text-xs">({errorState.code})</span>
              </div>
              {errorState.retryable && (
                <button
                  type="button"
                  onClick={() => void submitAnalysis()}
                  className="rounded-md border border-rose-400 bg-white px-3 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading ? "Analyzing request…" : "Generate Brief"}
            </button>
            {isLoading && (
              <span
                role="status"
                aria-live="polite"
                className="text-xs text-slate-600"
              >
                Preserving original wording and verifying evidence…
              </span>
            )}
          </div>
        </form>
      </details>
      </div>

      {workspace && (
        <div hidden={showDiscovery}>
        {revisionReview && <div className="mb-6"><RevisionComparison review={revisionReview} /></div>}
        <WorkflowConflictReview key={workspace.originalRequest} findings={workspace.findings} busy={isLoading}
          onConfirm={selection => void submitAnalysis(workspace.originalRequest, selection)} />
        <section className="mb-6 rounded-3xl border border-teal-200 bg-white/80 p-6" aria-label="Improve the brief">
          <h2 className="font-serif text-2xl">One more detail can change the whole picture.</h2>
          <label htmlFor="brief-refinement" className="mt-2 block text-sm text-slate-600">Answer an open question or explain a correction. We’ll analyse the updated source again.</label>
          <textarea id="brief-refinement" value={refinement} onChange={e => setRefinement(e.target.value)} maxLength={2000} rows={3} className="discovery-answer" placeholder="For example: delivery is within Delhi only; the client will supply product photos." />
          <button type="button" disabled={isLoading || !refinement.trim()} className="primary-button" onClick={() => { const updated = `${workspace.originalRequest}\n\nClient clarification:\n${refinement.trim()}`; setRequestText(updated); void submitAnalysis(updated); }}>Update my brief</button>
        </section>
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
          <div className="min-w-0 lg:sticky lg:top-6">
            <OriginalRequestPane
              originalRequest={workspace.originalRequest}
              activeEvidence={activeEvidence}
              onClearHighlight={returnFromEvidence}
            />
          </div>

          <div className="min-w-0 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-amber-950">
                  {workspace.draftLabel}
                </p>
                <p className="text-xs text-amber-800">
                  Edits update your local brief and clipboard export without
                  mutating the original request.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {copyStatus && (
                  <span
                    role="status"
                    aria-live="polite"
                    className={`text-xs font-medium ${
                      copyStatus.ok ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {copyStatus.ok
                      ? `Copied ${copyStatus.target}`
                      : "Clipboard unavailable — copy manually"}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      "complete brief",
                      formatCompleteBrief(workspace)
                    )
                  }
                  className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  Copy Complete Brief
                </button>
              </div>
            </div>

            <BeforeYouQuote
              workspace={workspace}
              onSelectEvidence={selectEvidence}
              onCopyQuestion={(text) => void handleCopy("client question", text)}
            />

            <nav aria-label="Brief sections" onClick={(event) => {
              const link = (event.target as HTMLElement).closest("a");
              const target = link?.getAttribute("href");
              if (target) {
                const panel = document.getElementById(target.slice(1))?.closest("details");
                if (panel) panel.open = true;
              }
            }}>
              <div className="requirement-status-grid brief-status-grid">
                <a className="requirement-status-tile" data-status="confirmed" href="#confirmed-heading" aria-label={`Confirmed (${confirmedFindings.length})`}><StatusTile status="confirmed" count={confirmedFindings.length} /></a>
                <a className="requirement-status-tile" data-status="unclear" href="#unclear-heading" aria-label={`Unclear (${unclearFindings.length})`}><StatusTile status="unclear" count={unclearFindings.length} /></a>
                <a className="requirement-status-tile" data-status="missing" href="#missing-heading" aria-label={`Missing (${missingFindings.length})`}><StatusTile status="missing" count={missingFindings.length} /></a>
              </div>
              <a className="mt-3 inline-block text-sm font-semibold text-teal-800 underline underline-offset-4" href="#deliverables-heading">Deliverables</a>
            </nav>

            {/* Editable Draft Brief */}
            <details
              aria-labelledby="editable-brief-heading"
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <summary className="cursor-pointer font-semibold text-slate-900">Edit your brief</summary>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h2
                  id="editable-brief-heading"
                  className="text-base font-semibold text-slate-900"
                >
                  Editable Draft Brief
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy("brief", formatBriefSection(workspace))
                  }
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  Copy Brief
                </button>
              </div>

              <div className="space-y-3">
                {workspace.fields.map((field) => (
                  <div
                    key={field.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/50 p-3"
                  >
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor={`brief-field-${field.id}`}
                        className="text-xs font-semibold uppercase tracking-wide text-slate-700"
                      >
                        {field.label}
                      </label>
                      <span
                        data-testid={`field-status-${field.id}`}
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          field.status === "confirmed"
                            ? "bg-emerald-100 text-emerald-800"
                            : field.status === "user_edited"
                            ? "bg-indigo-100 text-indigo-800"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {field.status === "confirmed"
                          ? "Confirmed"
                          : field.status === "user_edited"
                          ? "User edited"
                          : "To be confirmed"}
                      </span>
                    </div>
                    <input
                      id={`brief-field-${field.id}`}
                      type="text"
                      value={field.value}
                      maxLength={1000}
                      onChange={(e) =>
                        handleFieldChange(field.id, e.target.value)
                      }
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                ))}
              </div>
            </details>

            {/* Confirmed Requirements */}
            <details
              aria-labelledby="confirmed-heading"
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <summary className="cursor-pointer font-semibold text-slate-900">Confirmed requirements</summary>
              <h2
                id="confirmed-heading"
                className="mb-3 text-base font-semibold text-slate-900"
              >
                Confirmed Requirements ({confirmedFindings.length})
              </h2>
              {confirmedFindings.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No requirements could be verified directly from the request.
                </p>
              ) : (
                <div className="space-y-3">
                  {confirmedFindings.map((f) => (
                    <FindingCard
                      key={f.id}
                      finding={f}
                      activeEvidence={activeEvidence}
                      onSelectEvidence={selectEvidence}
                      onEditFinding={handleEditFinding}
                    />
                  ))}
                </div>
              )}
            </details>

            {/* Unclear Details */}
            <details
              aria-labelledby="unclear-heading"
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <summary className="cursor-pointer font-semibold text-slate-900">Unclear details</summary>
              <h2
                id="unclear-heading"
                className="mb-3 text-base font-semibold text-slate-900"
              >
                Unclear Details ({unclearFindings.length})
              </h2>
              {unclearFindings.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No ambiguous or conflicting terms detected.
                </p>
              ) : (
                <div className="space-y-3">
                  {unclearFindings.map((f) => (
                    <FindingCard
                      key={f.id}
                      finding={f}
                      followUp={workspace.questions.find(q => q.linked_finding_ids.includes(f.id))?.text}
                      activeEvidence={activeEvidence}
                      onSelectEvidence={selectEvidence}
                      onEditFinding={handleEditFinding}
                    />
                  ))}
                </div>
              )}
            </details>

            {/* Missing Decisions */}
            <details
              aria-labelledby="missing-heading"
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <summary className="cursor-pointer font-semibold text-slate-900">Missing decisions</summary>
              <h2
                id="missing-heading"
                className="mb-3 text-base font-semibold text-slate-900"
              >
                Missing Decisions ({missingFindings.length})
              </h2>
              {missingFindings.length === 0 ? (
                <p className="text-sm text-slate-500">
                  All applicable catalogue fields were addressed.
                </p>
              ) : (
                <div className="space-y-3">
                  {missingFindings.map((f) => (
                    <FindingCard
                      key={f.id}
                      finding={f}
                      followUp={workspace.questions.find(q => q.linked_finding_ids.includes(f.id))?.text}
                      activeEvidence={activeEvidence}
                      onSelectEvidence={selectEvidence}
                      onEditFinding={handleEditFinding}
                    />
                  ))}
                </div>
              )}
            </details>

            {/* Deliverables Checklist */}
            <details
              aria-labelledby="deliverables-heading"
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <summary className="cursor-pointer font-semibold text-slate-900">Deliverables checklist</summary>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h2
                  id="deliverables-heading"
                  className="text-base font-semibold text-slate-900"
                >
                  Deliverables Checklist ({workspace.deliverables.length})
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      "deliverables",
                      formatDeliverablesSection(workspace)
                    )
                  }
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  Copy Checklist
                </button>
              </div>
              <ul className="space-y-2.5">
                {workspace.deliverables.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start gap-3 rounded-lg border border-slate-200 p-3"
                  >
                    <input
                      id={`deliv-${item.id}`}
                      type="checkbox"
                      checked={item.checked}
                      onChange={() => handleToggleDeliverable(item.id)}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <label
                      htmlFor={`deliv-${item.id}`}
                      className="flex-1 cursor-pointer"
                    >
                      <span
                        className={`block text-sm font-medium ${
                          item.checked
                            ? "text-slate-400 line-through"
                            : "text-slate-900"
                        }`}
                      >
                        {item.title}
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        {item.kind === "confirmed_scope"
                          ? "Confirmed scope"
                          : "Clarification task (TBC)"}{" "}
                        {item.description ? `· ${item.description}` : ""}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </details>

            {/* Prioritised Client Questions */}
            <details
              aria-labelledby="questions-heading"
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <summary className="cursor-pointer font-semibold text-slate-900">Client questions</summary>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h2
                  id="questions-heading"
                  className="text-base font-semibold text-slate-900"
                >
                  Client Questions ({workspace.questions.length})
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      "client questions",
                      formatQuestionsSection(workspace)
                    )
                  }
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  Copy Questions
                </button>
              </div>
              <ol className="space-y-3">
                {workspace.questions.map((q) => (
                  <li
                    key={q.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/50 p-3"
                  >
                    <div className="mb-1.5 flex flex-wrap items-center gap-2">
                      {q.priority && (
                        <span
                          className={`rounded px-2 py-0.5 text-xs font-bold ${
                            q.priority === "P1"
                              ? "bg-rose-100 text-rose-800"
                              : q.priority === "P2"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {q.priority}
                        </span>
                      )}
                      {q.priority_reason && (
                        <span className="text-xs text-slate-600">
                          {q.priority_reason}
                        </span>
                      )}
                    </div>
                    <input
                      aria-label={`Edit question ${q.id}`}
                      type="text"
                      value={q.text}
                      maxLength={500}
                      onChange={(e) =>
                        handleQuestionChange(q.id, e.target.value)
                      }
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </li>
                ))}
              </ol>
            </details>

            {/* Review Log (if present) */}
            {workspace.reviewItems.length > 0 && (
              <section
                aria-labelledby="review-log-heading"
                className="rounded-xl border border-amber-200 bg-amber-50/60 p-5"
              >
                <h2
                  id="review-log-heading"
                  className="mb-2 text-sm font-semibold uppercase tracking-wide text-amber-950"
                >
                  Verification Review Log ({workspace.reviewItems.length})
                </h2>
                <ul className="space-y-1.5 text-xs text-amber-900">
                  {workspace.reviewItems.map((item) => (
                    <li key={item.id}>
                      <span className="font-mono font-semibold">
                        [{item.code}]
                      </span>{" "}
                      {item.message}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
        </div>
      )}
    </div>
  );
}
