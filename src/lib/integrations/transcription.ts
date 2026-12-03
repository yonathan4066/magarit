import "server-only";
import { envMode } from "./types";

/**
 * TranscriptionProvider (D-012) — server-side speech-to-text (e.g., Whisper) for recorded voice notes.
 * Today: live dictation runs in the browser (Web Speech API, he-IL); recordings are stored as attachments.
 * MOCK until TRANSCRIPTION_API_KEY — returns no transcript (the UI keeps the user's typed/dictated text).
 */
export type TranscriptionResult = { status: "mock"; message: string } | { status: "ok"; text: string; language: string } | { status: "failed"; error: string };

export interface TranscriptionProvider {
  name: string;
  transcribe(uploadId: string): Promise<TranscriptionResult>;
}

export function transcriptionProvider(): TranscriptionProvider {
  return {
    name: envMode("TRANSCRIPTION_API_KEY") === "live" ? "whisper (not wired)" : "mock",
    async transcribe() {
      return { status: "mock", message: "תמלול בשרת אינו מחובר — נעשה שימוש בתמלול החי בדפדפן." };
    },
  };
}
