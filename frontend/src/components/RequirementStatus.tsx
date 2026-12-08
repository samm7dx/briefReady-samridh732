export const requirementStatuses = {
  confirmed: { label: "Confirmed", icon: "✓", description: "Supported by source wording" },
  recorded: { label: "Your answers", icon: "✓", description: "Answers you’ve provided" },
  unclear: { label: "Unclear", icon: "?", description: "Needs more detail" },
  unconfirmed: { label: "Unconfirmed", icon: "◷", description: "Left for later" },
  missing: { label: "Missing", icon: "–", description: "Still needs an answer" },
} as const;

export type RequirementStatus = keyof typeof requirementStatuses;

export function StatusTile({ status, count }: { status: RequirementStatus; count: number }) {
  const { label, icon, description } = requirementStatuses[status];
  return <>
    <span className="requirement-status-top"><span className="requirement-status-icon" aria-hidden="true">{icon}</span><strong>{count}</strong></span>
    <span className="requirement-status-label">{label}</span>
    <span className="requirement-status-description" aria-hidden="true">{description}</span>
  </>;
}
