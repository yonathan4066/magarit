"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/* Minimal typings for the Web Speech API (not in lib.dom for all TS versions) */
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export type VoiceSupport = "dictation" | "recorder" | "none";

export function detectVoiceSupport(): VoiceSupport {
  if (typeof window === "undefined") return "none";
  if (getCtor()) return "dictation";
  if (typeof MediaRecorder !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function") return "recorder";
  return "none";
}

/**
 * Live Hebrew dictation (he-IL). `onText(final, interim)` gets the accumulated final transcript of this
 * session and the current interim phrase, so the caller can show `base + final + interim` in the textarea.
 */
export function useDictation(onText: (finalText: string, interim: string) => void) {
  const [support, setSupport] = useState<VoiceSupport>("none");
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const cb = useRef(onText);
  useEffect(() => {
    cb.current = onText;
  }, [onText]);

  useEffect(() => {
    // feature detection must run after hydration
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupport(detectVoiceSupport());
    return () => recRef.current?.abort();
  }, []);

  const stop = useCallback(() => {
    recRef.current?.stop();
  }, []);

  const start = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor) return false;
    setError(null);
    const rec = new Ctor();
    rec.lang = "he-IL";
    rec.continuous = true;
    rec.interimResults = true;
    let finalText = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      cb.current(finalText, interim);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") setError("אין הרשאת מיקרופון. אפשר להקליד במקום.");
      else if (e.error === "no-speech") setError("לא שמענו כלום. נסו שוב, או הקלידו.");
      else if (e.error !== "aborted") setError("ההכתבה נעצרה. אפשר להקליד במקום.");
    };
    rec.onend = () => {
      setListening(false);
      recRef.current = null;
    };
    try {
      rec.start();
      recRef.current = rec;
      setListening(true);
      return true;
    } catch {
      setError("לא ניתן להפעיל הכתבה בדפדפן זה.");
      return false;
    }
  }, []);

  return { support, listening, error, start, stop, clearError: () => setError(null) };
}
