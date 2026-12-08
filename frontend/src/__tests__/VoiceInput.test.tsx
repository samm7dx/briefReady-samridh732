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

it("can install a language pack before the browser speech service fails", async () => {
  const start = vi.fn();
  class LocalRecognition {
    static available = vi.fn().mockResolvedValue("downloadable");
    static install = vi.fn().mockResolvedValue(true);
    lang = "";
    processLocally = false;
    start = () => start(this.lang, this.processLocally);
    abort = vi.fn();
  }
  vi.stubGlobal("SpeechRecognition", LocalRecognition);
  render(<VoiceInput onTranscript={vi.fn()} />);
  fireEvent.click(await screen.findByRole("button", { name: "Set up on-device speech" }));
  expect(await screen.findByText(/On-device speech is ready/)).toBeVisible();
  expect(LocalRecognition.install).toHaveBeenCalledWith({ langs: ["en-IN"], processLocally: true });
  fireEvent.click(screen.getByRole("button", { name: "Speak your answer" }));
  expect(start).toHaveBeenCalledWith("en-IN", true);
});

it("keeps an edited transcript when retrying speech fails", () => {
  let attempts = 0;
  class RetryRecognition {
    onresult: Recognition["onresult"] = null;
    onerror: Recognition["onerror"] = null;
    onend: Recognition["onend"] = null;
    start = () => {
      if (attempts++ === 0) {
        this.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: "Jacket shop" } }] });
        this.onend?.();
      } else {
        this.onerror?.({ error: "network" });
      }
    };
    abort = vi.fn();
  }
  vi.stubGlobal("SpeechRecognition", RetryRecognition);
  const onTranscript = vi.fn();
  render(<VoiceInput onTranscript={onTranscript} />);
  const speak = screen.getByRole("button", { name: "Speak your answer" });
  fireEvent.click(speak);
  fireEvent.change(screen.getByRole("textbox", { name: "Review your transcript" }), { target: { value: "Thrifted jacket shop" } });
  fireEvent.click(speak);
  expect(screen.getByRole("alert")).toHaveTextContent("Use device dictation");
  expect(screen.getByRole("textbox", { name: "Review your transcript" })).toHaveValue("Thrifted jacket shop");
  fireEvent.click(screen.getByRole("button", { name: "Use transcript" }));
  expect(onTranscript).toHaveBeenCalledWith("Thrifted jacket shop");
});

it("opens the transcript for review when stopping never receives an end event", () => {
  const abort = vi.fn();
  class NoEndRecognition {
    onresult: Recognition["onresult"] = null;
    start = () => this.onresult?.({ resultIndex: 0, results: [{ isFinal: false, 0: { transcript: "Jacket shop" } }] });
    stop = vi.fn();
    abort = abort;
  }
  vi.useFakeTimers();
  vi.stubGlobal("SpeechRecognition", NoEndRecognition);
  try {
    render(<VoiceInput onTranscript={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Speak your answer" }));
    fireEvent.click(screen.getByRole("button", { name: "Stop listening" }));
    act(() => vi.advanceTimersByTime(2000));
    expect(abort).toHaveBeenCalledOnce();
    expect(screen.getByRole("textbox", { name: "Review your transcript" })).toHaveValue("Jacket shop");
  } finally {
    vi.useRealTimers();
  }
});
