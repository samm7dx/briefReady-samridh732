import { expect, it } from "vitest";
import { compareEvidence, keepUnchangedChecks, keepUnchangedEdits, rebaseWorkflowRule } from "@/lib/revisions";
import type { GuidedAnswers, LocalWorkspaceState } from "@/lib/types";

function snapshot(guided: GuidedAnswers, idPrefix: string, checked = false): LocalWorkspaceState {
  const originalRequest = ["Client discovery answers", ...guided.answers.map(item => `${item.question}\n${item.answer}`)].join("\n\n");
  const findings: LocalWorkspaceState["findings"] = guided.answers.map(({ question_id, question, answer }) => {
    const start = Array.from(originalRequest.slice(0, originalRequest.indexOf(`${question}\n${answer}`) + question.length + 1)).length;
    return {
      id: idPrefix + question_id, title: question, description: answer, rationale: "",
      category: "confirmed", state: "verified", field_id: question_id, conflict_group_id: null,
      evidence: [{ kind: "source_quote", source: "original_request", quote: answer, start, end: start + Array.from(answer).length }],
    };
  });
  return {
    originalRequest, clientLanguage: "en", outputLanguage: "en", questionLanguage: "en",
    briefTitle: "Brief", draftLabel: "Draft — review before sharing", findings, fields: [], questions: [], reviewItems: [],
    deliverables: findings.map(finding => ({
      id: `d-${finding.id}`, title: finding.title, description: finding.description,
      source_finding_ids: [finding.id], kind: "confirmed_scope", initial_checked: false, checked,
    })),
  };
}

it("reviews a 30-to-15-minute change and keeps unrelated checks despite new finding IDs", () => {
  const previous: GuidedAnswers = { version: 1, answers: [
    { question_id: "content", question: "Content owner", answer: "🧥 I supply the photos" },
    { question_id: "holdDuration", question: "Reservation expiry", answer: "30 minutes" },
    { question_id: "reservationTest", question: "Reservation acceptance check", answer: "Release the jacket after 30 minutes." },
  ] };
  const current: GuidedAnswers = { version: 1, answers: [
    previous.answers[0],
    { ...previous.answers[1], answer: "15 minutes" },
  ] };
  const first = snapshot(previous, "old-", true);
  const second = snapshot(current, "new-");
  expect(compareEvidence(first, second, previous, current)).toEqual([
    { title: "Reservation expiry", before: "30 minutes", after: "15 minutes" },
    { title: "Reservation acceptance check", before: "30 minutes", after: "15 minutes" },
  ]);
  expect(keepUnchangedChecks(first, second).map(item => [item.title, item.checked])).toEqual([
    ["Content owner", true], ["Reservation expiry", false],
  ]);

  const draftFields = (workspace: LocalWorkspaceState): LocalWorkspaceState["fields"] =>
    workspace.findings.map(finding => ({
      id: finding.field_id, label: finding.title, value: finding.description, status: "confirmed",
      source_finding_ids: [finding.id],
    }));
  const baseline = { ...first, fields: draftFields(first) };
  const edited = { ...baseline, fields: baseline.fields.map(field => ({
    ...field, value: "Manual note", status: "user_edited" as const, source_finding_ids: [],
  })) };
  const regenerated = { ...second, fields: draftFields(second) };
  expect(keepUnchangedEdits(baseline, edited, regenerated).fields.map(field => [field.value, field.status])).toEqual([
    ["Manual note", "user_edited"], ["15 minutes", "confirmed"],
  ]);
});

it("rebases a confirmed rule only while both quotes are unique in the new source", () => {
  const rule = {
    selection: { conflict_id: "cg-workflow-hold", quote: "only reserve after payment", start: 0, end: 26 },
    alternative: "Hold before payment",
  };
  const prefix = "🧵 New detail. ";
  const prior = "Hold before payment; ";
  const revised = prefix + prior + rule.selection.quote;
  const [rebased] = rebaseWorkflowRule(rule, revised);
  expect(rebased.selection.start).toBe(Array.from(prefix + prior).length);
  expect(rebased.selection.previous_alternative).toBe(rule.alternative);
  expect(rebaseWorkflowRule(rule, revised + "; " + rule.alternative)).toEqual([]);
  expect(rebaseWorkflowRule(rule, prefix + rule.selection.quote)).toEqual([]);
});
