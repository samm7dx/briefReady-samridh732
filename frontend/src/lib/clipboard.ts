import type { LocalWorkspaceState } from "./types";

function formatFieldStatus(status: "confirmed" | "to_be_confirmed" | "user_edited"): string {
  if (status === "confirmed") return "Confirmed";
  if (status === "user_edited") return "Edited by user (unverified)";
  return "To be confirmed";
}

export function formatBriefSection(state: LocalWorkspaceState): string {
  const lines: string[] = [
    `${state.briefTitle.toUpperCase()}`,
    `Status: ${state.draftLabel}`,
    "",
  ];
  for (const field of state.fields) {
    lines.push(`- ${field.label}: ${field.value} [${formatFieldStatus(field.status)}]`);
  }
  return lines.join("\n");
}

export function formatDeliverablesSection(state: LocalWorkspaceState): string {
  const lines: string[] = ["DELIVERABLES CHECKLIST"];
  if (state.deliverables.length === 0) {
    lines.push("- None listed");
    return lines.join("\n");
  }
  for (const item of state.deliverables) {
    const box = item.checked ? "[x]" : "[ ]";
    const tag = item.kind === "confirmed_scope" ? "Confirmed scope" : "Clarification task";
    lines.push(`- ${box} ${item.title} (${tag})`);
  }
  return lines.join("\n");
}

export function formatQuestionsSection(state: LocalWorkspaceState): string {
  const lines: string[] = ["CLIENT QUESTIONS"];
  if (state.questions.length === 0) {
    lines.push("- No open questions");
    return lines.join("\n");
  }
  state.questions.forEach((q, idx) => {
    const priority = q.priority ? `[${q.priority}] ` : "";
    const reason = q.priority_reason ? ` — ${q.priority_reason}` : "";
    lines.push(`${idx + 1}. ${priority}${q.text}${reason}`);
  });
  return lines.join("\n");
}

export function formatCompleteBrief(state: LocalWorkspaceState): string {
  const confirmed = state.findings.filter((f) => f.category === "confirmed");
  const unclear = state.findings.filter((f) => f.category === "unclear");
  const missing = state.findings.filter((f) => f.category === "missing");

  const sections: string[] = [
    "DEVELOPER BRIEF",
    `${state.draftLabel.toUpperCase()}`,
    "========================================",
    "",
    formatBriefSection(state),
    "",
    "CONFIRMED REQUIREMENTS",
    ...(confirmed.length > 0
      ? confirmed.map(
          (f) =>
            `- ${f.title}: ${f.description}${
              f.evidence[0]?.quote ? ` (Quote: "${f.evidence[0].quote}")` : ""
            }`
        )
      : ["- None confirmed"]),
    "",
    "UNCLEAR DETAILS",
    ...(unclear.length > 0
      ? unclear.map((f) => {
          const tag = f.state === "user_edited" ? " [Edited]" : "";
          const quote = f.evidence[0]?.quote ? ` (Quote: "${f.evidence[0].quote}")` : "";
          return `- ${f.title}${tag}: ${f.description}${quote}`;
        })
      : ["- None"]),
    "",
    "MISSING DECISIONS (TO BE CONFIRMED)",
    ...(missing.length > 0
      ? missing.map((f) => `- ${f.title}: ${f.description}`)
      : ["- None"]),
    "",
    formatDeliverablesSection(state),
    "",
    formatQuestionsSection(state),
    "",
    "ORIGINAL REQUEST (READ-ONLY REFERENCE)",
    state.originalRequest,
  ];

  return sections.join("\n");
}

export function clientBriefDecisions(state: LocalWorkspaceState) {
  return state.fields.filter(field => field.status !== "to_be_confirmed" && field.value.trim());
}

export function formatClientBrief(state: LocalWorkspaceState): string {
  const decisions = clientBriefDecisions(state);
  return [
    "CLIENT BRIEF",
    state.draftLabel,
    "",
    "PROJECT DECISIONS",
    ...(decisions.length
      ? decisions.map(field => `- ${field.label}: ${field.value}${field.status === "user_edited" ? " (please review)" : ""}`)
      : ["- No project decisions have been recorded yet."]),
    "",
    "STILL TO DECIDE",
    ...(state.questions.length
      ? state.questions.map(question => `- ${question.text}`)
      : ["- No follow-up questions were flagged."]),
  ].join("\n");
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
