import type { Finding, GuidedAnswers, LocalWorkspaceState, WorkflowResolution } from "./types";
import { reservationInputs } from "./discovery";
import { countCodePoints } from "./offsets";

export type ConfirmedWorkflowRule = {
  selection: WorkflowResolution;
  alternative: string;
};

export function rebaseWorkflowRule(rule: ConfirmedWorkflowRule, source: string): ConfirmedWorkflowRule[] {
  const { selection, alternative } = rule;
  const first = source.indexOf(selection.quote);
  const other = source.indexOf(alternative);
  if (first < 0 || first !== source.lastIndexOf(selection.quote) ||
      other < 0 || other !== source.lastIndexOf(alternative)) return [];
  const start = countCodePoints(source.slice(0, first));
  return [{ alternative, selection: { ...selection, start, end: start + countCodePoints(selection.quote),
    previous_alternative: alternative } }];
}

export type EvidenceChange = { title: string; before: string; after?: string; approvedAgain?: boolean };

export type RevisionReview = {
  from: number;
  to: number;
  previousSource: string;
  currentSource: string;
  changes: EvidenceChange[];
};

function findingKey(finding: Finding) {
  return JSON.stringify([finding.field_id, finding.title, finding.description, finding.category,
    finding.state, finding.conflict_group_id, finding.evidence.map(evidence => evidence.quote)]);
}

function guidedSourceAnswers(guided?: GuidedAnswers) {
  const answers = guided?.answers ?? [];
  let offset = "Client discovery answers".length;
  return answers.map(entry => {
    const start = offset + 2 + entry.question.length + 1;
    offset = start + entry.answer.length;
    return { ...entry, start, end: offset };
  });
}

export function compareEvidence(
  previous: LocalWorkspaceState,
  current: LocalWorkspaceState,
  previousGuided?: GuidedAnswers,
  currentGuided?: GuidedAnswers,
): EvidenceChange[] {
  const oldAnswers = guidedSourceAnswers(previousGuided);
  const newAnswers = new Map(currentGuided?.answers.map(entry => [entry.question_id, entry.answer]));
  const currentFindings = new Set(current.findings.map(findingKey));
  const changes: EvidenceChange[] = [];
  const points = Array.from(previous.originalRequest);
  for (const finding of previous.findings) {
    if (finding.category === "missing") continue;
    for (const evidence of finding.evidence) {
      if (!evidence.quote || evidence.start === null || evidence.end === null) continue;
      const start = points.slice(0, evidence.start).join("").length;
      const end = start + evidence.quote.length;
      const recorded = oldAnswers.find(entry => start >= entry.start && end <= entry.end);
      if (recorded && currentGuided) {
        const replacement = newAnswers.get(recorded.question_id);
        if (replacement !== recorded.answer) {
          changes.push({ title: finding.title, before: recorded.answer, after: replacement });
          break;
        }
      }
      const previousOccurrences = previous.originalRequest.split(evidence.quote).length;
      const currentOccurrences = current.originalRequest.split(evidence.quote).length;
      if (!currentFindings.has(findingKey(finding)) && currentOccurrences < previousOccurrences) {
        changes.push({ title: finding.title, before: evidence.quote });
        break;
      }
    }
  }

  const approvedTest = oldAnswers.find(entry => entry.question_id === "reservationTest" && entry.answer !== "To be confirmed");
  if (approvedTest && currentGuided) {
    const changedRule = oldAnswers.find(entry => reservationInputs.includes(entry.question_id) &&
      entry.answer !== newAnswers.get(entry.question_id));
    if (changedRule) {
      const approvedAgain = current.findings.some(finding => finding.title === "Reservation acceptance check" &&
        finding.category === "confirmed");
      const change = { title: "Reservation acceptance check", before: changedRule.answer,
        after: newAnswers.get(changedRule.question_id), ...(approvedAgain ? { approvedAgain } : {}) };
      const index = changes.findIndex(item => item.title === change.title);
      if (index >= 0) changes[index] = change;
      else changes.push(change);
    }
  }
  return changes;
}

export function keepUnchangedChecks(previous: LocalWorkspaceState, current: LocalWorkspaceState) {
  const key = (workspace: LocalWorkspaceState, item: LocalWorkspaceState["deliverables"][number]) => {
    const sources = item.source_finding_ids.map(id => workspace.findings.find(finding => finding.id === id));
    return JSON.stringify([item.kind, item.title, item.description, sources.map(source => source ? findingKey(source) : null)]);
  };
  const checked = new Set(previous.deliverables.filter(item => item.checked).map(item => key(previous, item)));
  return current.deliverables.map(item => checked.has(key(current, item)) ? { ...item, checked: true } : item);
}

export function keepUnchangedEdits(
  baseline: LocalWorkspaceState,
  previous: LocalWorkspaceState,
  current: LocalWorkspaceState,
): Pick<LocalWorkspaceState, "fields" | "findings"> {
  const previousSources = new Map(baseline.findings.map(finding => [finding.id, findingKey(finding)]));
  const currentSources = new Map(current.findings.map(finding => [finding.id, findingKey(finding)]));
  const editedFields = new Map(previous.fields.filter(field => field.status === "user_edited").map(field => [field.id, field]));
  const previousFields = new Map(baseline.fields.map(field => [field.id, field]));
  const fields = current.fields.map(field => {
    const original = previousFields.get(field.id);
    const edited = editedFields.get(field.id);
    if (!edited || !original || original.value !== field.value || original.status !== field.status) return field;
    const sameEvidence = JSON.stringify(original.source_finding_ids.map(id => previousSources.get(id))) ===
      JSON.stringify(field.source_finding_ids.map(id => currentSources.get(id)));
    return sameEvidence ? edited : field;
  });
  const editedFindings = new Map(previous.findings.filter(finding => finding.edited)
    .map(finding => [previousSources.get(finding.id), finding]));
  const findings = current.findings.map(finding => {
    const edited = editedFindings.get(findingKey(finding));
    return edited ? { ...finding, title: edited.title, description: edited.description,
      category: edited.category, state: edited.state, edited: true } : finding;
  });
  return { fields, findings };
}
