import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { VoiceInput, type Recognition } from "@/components/VoiceInput";

afterEach(() => vi.unstubAllGlobals());

it("releases an unresponsive microphone and offers dictation", () => {
  const abort = vi.fn();
  class StalledRecognition {
    start = vi.fn();
    abort = abort;
  }
  vi.useFakeTimers();
  vi.stubGlobal("SpeechRecognition", StalledRecognition);
  try {
    render(<VoiceInput onTranscript={vi.fn()} answerId="answer" />);
    fireEvent.click(screen.getByRole("button", { name: "Speak your answer" }));
    expect(screen.getByRole("status")).toHaveTextContent("Starting microphone");
    act(() => vi.advanceTimersByTime(8000));
    expect(abort).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Focus answer for dictation" })).toBeVisible();
  } finally {
    vi.useRealTimers();
  }
});

it("lets a Hindi transcript be corrected before accepting it", () => {
  const session: { active?: Recognition } = {};
  class FakeRecognition implements Recognition {
    lang = "";
    continuous = false;
    interimResults = false;
    onresult: Recognition["onresult"] = null;
    onerror: Recognition["onerror"] = null;
    onend: Recognition["onend"] = null;
    start = () => { session.active = this; };
    stop = () => this.onend?.();
    abort = vi.fn();
  }
  vi.stubGlobal("SpeechRecognition", FakeRecognition);
  const onTranscript = vi.fn();
  render(<VoiceInput onTranscript={onTranscript} />);
  fireEvent.change(screen.getByRole("combobox", { name: "Voice language" }), { target: { value: "hi-IN" } });
  fireEvent.click(screen.getByRole("button", { name: "Speak your answer" }));
  expect(session.active?.lang).toBe("hi-IN");
  expect(session.active?.continuous).toBe(false);
  act(() => session.active?.onresult?.({ resultIndex: 0, results: [{ isFinal: false, 0: { transcript: "जै" } }] }));
  expect(screen.getByRole("textbox", { name: "Live transcript" })).toHaveValue("जै");
  act(() => session.active?.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: "जैकेट" } }] }));
  expect(onTranscript).not.toHaveBeenCalled();
  act(() => session.active?.onend?.());
  fireEvent.change(screen.getByRole("textbox", { name: "Review your transcript" }), { target: { value: "पुराने जैकेट बेचने हैं" } });
  fireEvent.click(screen.getByRole("button", { name: "Use transcript" }));
  expect(onTranscript).toHaveBeenCalledWith("पुराने जैकेट बेचने हैं");
});

it("explains denied microphone access without committing an answer", async () => {
  class DeniedRecognition {
    onerror: Recognition["onerror"] = null;
    onend: Recognition["onend"] = null;
    start = () => {
      queueMicrotask(() => {
        this.onerror?.({ error: "not-allowed" });
        this.onend?.();
      });
    };
    abort = vi.fn();
  }
  vi.stubGlobal("SpeechRecognition", DeniedRecognition);
  const onTranscript = vi.fn();
  render(<VoiceInput onTranscript={onTranscript} />);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Speak your answer" }));
    await Promise.resolve();
  });
  expect(screen.getByRole("alert")).toHaveTextContent("Microphone permission was denied");
  expect(screen.getByRole("button", { name: "Speak your answer" })).toBeEnabled();
  expect(onTranscript).not.toHaveBeenCalled();
});

it("offers Windows dictation when speech fails without an end event", async () => {
  class UnreachableRecognition {
    onerror: Recognition["onerror"] = null;
    start = () => queueMicrotask(() => this.onerror?.({ error: "network" }));
  }
  vi.stubGlobal("SpeechRecognition", UnreachableRecognition);
  const platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("Win32");
  try {
    render(<><textarea id="answer" aria-label="Answer" /><VoiceInput answerId="answer" onTranscript={vi.fn()} /></>);
    fireEvent.click(screen.getByRole("button", { name: "Speak your answer" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("could not reach its speech service");
    expect(screen.getByText("Win + H")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Focus answer for dictation" }));
    expect(screen.getByRole("textbox", { name: "Answer" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Speak your answer" }));
    expect(await screen.findByRole("alert")).toBeVisible();
  } finally {
    platform.mockRestore();
  }
});
