"use client";
import { useEffect, useRef, useState } from "react";

type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
export type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<RecognitionResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void; stop: () => void; abort: () => void;
};
type SpeechWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

export function VoiceInput({ onTranscript, disabled = false }: { onTranscript: (text: string) => void; disabled?: boolean }) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [language, setLanguage] = useState("en-IN");
  const [transcript, setTranscript] = useState("");
  const [message, setMessage] = useState("");
  const recognition = useRef<Recognition | null>(null);
  useEffect(() => {
    const host = window as SpeechWindow;
    setSupported(!!(host.SpeechRecognition || host.webkitSpeechRecognition));
    return () => {
      const active = recognition.current;
      recognition.current = null;
      if (active) { active.onresult = null; active.onerror = null; active.onend = null; active.abort(); }
    };
  }, []);
  const start = () => {
    const host = window as SpeechWindow;
    const Constructor = host.SpeechRecognition || host.webkitSpeechRecognition;
    if (!Constructor || recognition.current) return;
    const active = new Constructor();
    recognition.current = active;
    active.lang = language;
    active.continuous = true;
    active.interimResults = true;
    setTranscript(""); setMessage("");
    active.onresult = event => {
      if (recognition.current !== active) return;
      // The result list contains the whole session; replacing avoids duplicate final results.
      setTranscript(Array.from(event.results).map(result => result[0].transcript).join(" ").slice(0, 700));
    };
    active.onerror = event => {
      if (recognition.current !== active) return;
      const errors: Record<string, string> = {
        "not-allowed": "Microphone permission was denied. Allow it in your browser, or type your answer.",
        "audio-capture": "No microphone is available. You can type your answer.",
        "network": "The speech service could not connect. Try again or type your answer.",
        "no-speech": "No speech was detected. Try again when you are ready.",
      };
      setMessage(errors[event.error] ?? "Voice input stopped. You can retry or type your answer.");
      setListening(false);
    };
    active.onend = () => { if (recognition.current === active) { recognition.current = null; setListening(false); } };
    try { active.start(); setListening(true); }
    catch { recognition.current = null; setListening(false); setMessage("Voice input could not start. Try again or type your answer."); }
  };
  return <div className="voice-input">
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className={`voice-button ${listening ? "is-listening" : ""}`} disabled={disabled || !supported} onClick={() => listening ? recognition.current?.stop() : start()}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></svg>
        {listening ? "Stop listening" : "Speak your answer"}
      </button>
      <select aria-label="Voice language" value={language} disabled={listening || disabled} onChange={e => setLanguage(e.target.value)} className="voice-language"><option value="en-IN">English · India</option><option value="hi-IN">हिन्दी · India</option></select>
    </div>
    <p className="mt-2 text-xs text-slate-500">{supported ? "Your browser’s speech service may process audio. Review the transcript before using it." : "Voice is unavailable in this browser. You can continue by typing, or try a browser with speech recognition."}</p>
    {listening && <p role="status" className="mt-2 text-sm text-teal-800">Listening… speak naturally. Stop when you are done.</p>}
    {message && <p role="alert" className="mt-2 text-sm text-amber-800">{message}</p>}
    {transcript && <div className="mt-3 rounded-xl border border-teal-200 bg-white p-3">
      <label className="text-xs font-semibold" htmlFor="voice-transcript">Review your transcript</label>
      <textarea id="voice-transcript" value={transcript} disabled={listening} onChange={e => setTranscript(e.target.value)} rows={3} maxLength={700} className="mt-2 w-full rounded-lg border p-2 text-sm" />
      <div className="mt-2 flex gap-3"><button type="button" className="text-sm font-semibold text-teal-800" disabled={listening || disabled || !transcript.trim()} onClick={() => { onTranscript(transcript.trim()); setTranscript(""); }}>Use transcript</button><button type="button" className="text-sm text-slate-500" disabled={listening} onClick={() => setTranscript("")}>Discard</button></div>
    </div>}
  </div>;
}
