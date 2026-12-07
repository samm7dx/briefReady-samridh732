"use client";
import { useEffect, useId, useRef, useState } from "react";

type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
export type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean;
  processLocally?: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<RecognitionResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void; stop: () => void; abort: () => void;
};
type LocalOptions = { langs: string[]; processLocally: true };
type LocalAvailability = "available" | "downloadable" | "downloading" | "unavailable";
type RecognitionConstructor = {
  new (): Recognition;
  available?: (options: LocalOptions) => Promise<LocalAvailability>;
  install?: (options: LocalOptions) => Promise<boolean>;
};
type SpeechWindow = Window & { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };

function getRecognition(): RecognitionConstructor | undefined {
  const host = window as SpeechWindow;
  return host.SpeechRecognition || host.webkitSpeechRecognition;
}

export function VoiceInput({ onTranscript, disabled = false, answerId }: { onTranscript: (text: string) => void; disabled?: boolean; answerId?: string }) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [language, setLanguage] = useState("en-IN");
  const [transcript, setTranscript] = useState("");
  const [message, setMessage] = useState("");
  const [offerDeviceDictation, setOfferDeviceDictation] = useState(false);
  const [localPack, setLocalPack] = useState<{ language: string; status: LocalAvailability }>();
  const [installing, setInstalling] = useState(false);
  const [platform, setPlatform] = useState("");
  const transcriptId = useId();
  const recognition = useRef<Recognition | null>(null);
  useEffect(() => {
    setSupported(!!getRecognition());
    setPlatform(navigator.platform);
    return () => {
      const active = recognition.current;
      recognition.current = null;
      if (active) { active.onresult = null; active.onerror = null; active.onend = null; active.abort(); }
    };
  }, []);
  useEffect(() => {
    const Constructor = getRecognition();
    if (!Constructor?.available) return;
    let active = true;
    void Constructor.available({ langs: [language], processLocally: true }).then(status => {
      if (active) setLocalPack({ language, status });
    }).catch(() => { /* Some embedded browsers block on-device speech. */ });
    return () => { active = false; };
  }, [language]);

  const localStatus = localPack?.language === language ? localPack.status : undefined;
  const installPack = async () => {
    const Constructor = getRecognition();
    if (!Constructor?.install) return;
    setInstalling(true);
    setMessage("");
    try {
      if (!await Constructor.install({ langs: [language], processLocally: true })) {
        throw new Error("Language pack unavailable");
      }
      setLocalPack({ language, status: "available" });
      setOfferDeviceDictation(false);
      setMessage("On-device speech is ready. Select Speak your answer to start.");
    } catch {
      setMessage("The browser could not install this language pack. You can still use your device’s dictation.");
    } finally {
      setInstalling(false);
    }
  };
  const start = () => {
    const Constructor = getRecognition();
    if (!Constructor || recognition.current) return;
    const active = new Constructor();
    recognition.current = active;
    active.lang = language;
    if (localStatus === "available") active.processLocally = true;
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
        "network": "This browser could not reach its speech service.",
        "service-not-allowed": "This browser blocked its speech service.",
        "language-not-supported": "The speech service does not support the selected language here.",
        "no-speech": "No speech was detected. Try again when you are ready.",
      };
      setMessage(errors[event.error] ?? "Voice input stopped. You can retry or type your answer.");
      setOfferDeviceDictation(true);
      recognition.current = null;
      setListening(false);
    };
    active.onend = () => { if (recognition.current === active) { recognition.current = null; setListening(false); } };
    try { active.start(); setListening(true); }
    catch { recognition.current = null; setListening(false); setOfferDeviceDictation(true); setMessage("Voice input could not start in this browser."); }
  };
  const showFallback = !supported || offerDeviceDictation;
  return <div className="voice-input">
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className={`voice-button ${listening ? "is-listening" : ""}`} disabled={disabled || !supported || installing} onClick={() => listening ? recognition.current?.stop() : start()}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></svg>
        {listening ? "Stop listening" : "Speak your answer"}
      </button>
      <select aria-label="Voice language" value={language} disabled={listening || disabled || installing || !supported} onChange={e => { setLanguage(e.target.value); setMessage(""); }} className="voice-language"><option value="en-IN">English · India</option><option value="hi-IN">हिन्दी · India</option><option value="en-US">English · US</option></select>
      {answerId && !showFallback && !listening && <button type="button" className="text-xs font-semibold text-teal-800" disabled={disabled} onClick={() => { setOfferDeviceDictation(true); document.getElementById(answerId)?.focus(); }}>Use device dictation</button>}
    </div>
    <p className="mt-2 text-xs text-slate-500">{!supported ? "This browser has no built-in speech recognition." : localStatus === "available" ? "Speech is processed on this device. Review the transcript before using it." : "Your browser’s speech service may process audio. Review the transcript before using it."}</p>
    {listening && <p role="status" className="mt-2 text-sm text-teal-800">Listening… speak naturally. Stop when you are done.</p>}
    {message && <p role="alert" className="mt-2 text-sm text-amber-800">{message}</p>}
    {showFallback && !listening && <div className="mt-3 rounded-xl border border-teal-200 bg-white p-3 text-sm">
      <p>{platform.startsWith("Win") ? <>To dictate with Windows, focus the answer field and press <kbd className="font-semibold">Win + H</kbd>. Your words appear directly in the answer.</> : "Use your device’s dictation shortcut or your keyboard’s microphone in the answer field."}</p>
      {answerId && <button type="button" className="mt-2 font-semibold text-teal-800" disabled={disabled} onClick={() => document.getElementById(answerId)?.focus()}>Focus answer for dictation</button>}
      {localStatus === "downloadable" && typeof getRecognition()?.install === "function" && <button type="button" className="mt-2 block font-semibold text-teal-800" disabled={disabled || installing} onClick={() => void installPack()}>{installing ? "Downloading language pack…" : "Set up on-device speech"}</button>}
    </div>}
    {transcript && <div className="mt-3 rounded-xl border border-teal-200 bg-white p-3">
      <label className="text-xs font-semibold" htmlFor={transcriptId}>Review your transcript</label>
      <textarea id={transcriptId} value={transcript} disabled={listening} onChange={e => setTranscript(e.target.value)} rows={3} maxLength={700} className="mt-2 w-full rounded-lg border p-2 text-sm" />
      <div className="mt-2 flex gap-3"><button type="button" className="text-sm font-semibold text-teal-800" disabled={listening || disabled || !transcript.trim()} onClick={() => { onTranscript(transcript.trim()); setTranscript(""); }}>Use transcript</button><button type="button" className="text-sm text-slate-500" disabled={listening} onClick={() => setTranscript("")}>Discard</button></div>
    </div>}
  </div>;
}
