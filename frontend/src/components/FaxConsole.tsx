import type { ReactNode } from "react";

export type IntakeMode = "guided" | "paste";
type FaxStage = "intake" | "processing" | "output";

export function FaxConsole({ stage, mode, setMode, intakeVisible, children }: {
  stage: FaxStage;
  mode: IntakeMode;
  setMode: (mode: IntakeMode) => void;
  intakeVisible: boolean;
  children: ReactNode;
}) {
  const message = stage === "processing" ? "Analyzing request…" : stage === "output" ? "Draft ready" : "Ready for input";
  return <section aria-label="Fax console" className="fax-machine" data-stage={stage}>
    <div className="fax-lid" aria-hidden="true">
      <div className="fax-feed-sheet"><i /><i /><i /></div>
      <div className="fax-feed-slot" />
      <div className="fax-vent" />
    </div>
    <div className="fax-console">
      <div className="fax-readout">
        <span className="fax-lamp" aria-hidden="true" />
        <p role="status" aria-live="polite">{message}</p>
      </div>
      <ol className="fax-steps" aria-label="Brief workflow">
        <li aria-current={stage === "intake" ? "step" : undefined}>Intake</li>
        <li aria-current={stage === "processing" ? "step" : undefined}>Analyze</li>
        <li aria-current={stage === "output" ? "step" : undefined}>Brief</li>
      </ol>
    </div>
    <div hidden={!intakeVisible} className="fax-bay">
      <div className="fax-mode-keys" role="group" aria-label="Request input mode">
        <button type="button" aria-pressed={mode === "guided"} disabled={stage === "processing"} onClick={() => setMode("guided")}>Guided intake</button>
        <button type="button" aria-pressed={mode === "paste"} disabled={stage === "processing"} onClick={() => setMode("paste")}>Paste request</button>
      </div>
      {children}
    </div>
    <div className="fax-tray" aria-hidden="true"><div /></div>
  </section>;
}
