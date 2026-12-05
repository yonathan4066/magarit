"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, ViewTransition, type KeyboardEvent } from "react";
import { ArrowUp, Camera, FileText, Loader2, Mic, Paperclip, Square, X } from "lucide-react";
import type { Attachment } from "@/lib/agent/types";
import { cn } from "@/lib/utils";
import { ACCEPT_FILES, guessKind, track, uploadFile } from "@/components/composer/client-lib";
import { useDictation } from "@/components/composer/useDictation";

interface Pending {
  key: string;
  name: string;
  preview?: string;
  progress: number;
  status: "uploading" | "done" | "error";
  error?: string;
  attachment?: Attachment;
  voice?: boolean;
}

export interface ComposerHandle {
  focus: () => void;
  startRecorder: () => void;
}

interface Props {
  busy: boolean;
  suggestions: string[];
  isMobile: boolean;
  /** the on-screen keyboard is really open (Studio's visual-viewport detection) — not just a narrow / zoomed window */
  keyboardOpen?: boolean;
  /** return `true` when the text was handled on the client (e.g. the quote chip moved focus to the live form) —
   *  the composer then leaves focus where the handler put it */
  onSend: (text: string, attachments: Attachment[]) => boolean | void;
  /** pre-conversation stage: the resting amber hairline of the home hero composer */
  hero?: boolean;
  className?: string;
}

const MAX_REC_S = 120;

/** Touch-first input (phones, tablets) — the modality, not the window width. */
const coarsePointer = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

export const StudioComposer = forwardRef<ComposerHandle, Props>(function StudioComposer({ busy, suggestions, isMobile, keyboardOpen = false, onSend, hero, className }, ref) {
  const taRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [items, setItems] = useState<Pending[]>([]);
  const baseRef = useRef("");
  const dictation = useDictation((finalText, interim) => {
    const base = baseRef.current;
    setText((base ? base + " " : "") + finalText + interim);
  });

  /* ── recorder fallback (MediaRecorder → voice-note attachment) ── */
  const [rec, setRec] = useState<{ on: boolean; secs: number; error?: string }>({ on: false, secs: 0 });
  const recRef = useRef<MediaRecorder | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const update = (key: string, p: Partial<Pending>) => setItems((cur) => cur.map((i) => (i.key === key ? { ...i, ...p } : i)));

  const uploadOne = useCallback(async (file: File, voice = false) => {
    const key = `${file.name}-${file.size}-${Date.now()}`;
    const isImg = file.type.startsWith("image/") && file.type !== "image/svg+xml" && !/hei[cf]/.test(file.type);
    setItems((cur) => [...cur, { key, name: file.name, preview: isImg ? URL.createObjectURL(file) : undefined, progress: 0, status: "uploading", voice }]);
    const kind = voice ? "voice-note" : guessKind(file);
    const r = await uploadFile(file, kind, (pct) => update(key, { progress: pct }));
    if (r.ok) {
      update(key, { status: "done", progress: 100, attachment: r.attachment });
      track("file_uploaded", { kind, mime: file.type || "unknown", where: "composer" });
    } else {
      update(key, { status: "error", error: r.error });
      track("upload_failed", { kind: kind });
    }
  }, []);

  const startRecorder = useCallback(async () => {
    if (rec.on) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported?.(t));
      const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (tickRef.current) clearInterval(tickRef.current);
        setRec({ on: false, secs: 0 });
        const type = mr.mimeType || "audio/webm";
        const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
        const blob = new Blob(chunks, { type });
        if (blob.size > 0) void uploadOne(new File([blob], `הקלטה-${new Date().toLocaleTimeString("he-IL").replace(/:/g, "-")}.${ext}`, { type }), true);
      };
      mr.start(1000);
      recRef.current = mr;
      setRec({ on: true, secs: 0 });
      tickRef.current = setInterval(() => {
        setRec((r) => {
          if (r.secs + 1 >= MAX_REC_S) recRef.current?.stop();
          return { ...r, secs: r.secs + 1 };
        });
      }, 1000);
      track("voice_used", { mode: "recorder", where: "studio" });
    } catch {
      setRec({ on: false, secs: 0, error: "אין גישה למיקרופון. אפשר להקליד במקום." });
    }
  }, [rec.on, uploadOne]);

  const stopRecorder = () => recRef.current?.state === "recording" && recRef.current.stop();

  useEffect(
    () => () => {
      if (tickRef.current) clearInterval(tickRef.current);
      if (recRef.current?.state === "recording") recRef.current.stop();
    },
    [],
  );

  useImperativeHandle(ref, () => ({ focus: () => taRef.current?.focus(), startRecorder: () => void startRecorder() }), [startRecorder]);

  /* ── auto-grow ── */
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, isMobile ? 140 : 200) + "px";
  }, [text, isMobile]);

  const uploading = items.some((i) => i.status === "uploading");
  const ready = items.filter((i) => i.status === "done" && i.attachment).map((i) => i.attachment!);
  const canSend = !busy && !uploading && (text.trim().length > 0 || ready.length > 0);

  const send = (override?: string): boolean => {
    const t = (override ?? text).trim();
    if (busy || uploading) return false;
    if (!t && !ready.length) return false;
    if (dictation.listening) dictation.stop();
    const handled = onSend(t, override ? [] : ready) === true;
    if (!override) {
      setText("");
      items.forEach((i) => i.preview && URL.revokeObjectURL(i.preview));
      setItems([]);
      // phone: close the keyboard so the answer gets the screen (and the tab bar comes back). Only when an on-screen
      // keyboard is really open — a narrow or zoomed desktop window keeps focus in the textarea (N4)
      if (keyboardOpen) taRef.current?.blur();
    }
    return handled;
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends unless the input is touch-first (a phone keyboard's Enter is a new line); width says nothing (N4)
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !coarsePointer()) {
      e.preventDefault();
      send();
    }
  };

  const onVoice = () => {
    if (dictation.support === "dictation") {
      if (dictation.listening) dictation.stop();
      else {
        baseRef.current = text.trim();
        if (dictation.start()) track("voice_used", { mode: "dictation", where: "studio" });
      }
    } else if (dictation.support === "recorder") {
      if (rec.on) stopRecorder();
      else void startRecorder();
    }
  };

  const listening = dictation.listening || rec.on;
  const voiceError = dictation.error || rec.error;

  return (
    <div className={cn("flex flex-col gap-2.5", className)}>
      {suggestions.length > 0 && !busy && (
        <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="תשובות מהירות">
          {suggestions.slice(0, 6).map((s) => (
            <li key={s} className="shrink-0">
              <button
                type="button"
                // a pointer tap must not move focus: on phones that closes the keyboard / shows the tab bar,
                // the layout jumps between pointerdown and pointerup and the first tap is lost
                onPointerDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  const fromKeyboard = e.detail === 0;
                  track("suggestion_clicked", { position: suggestions.indexOf(s) });
                  // handled on the client (the quote chip focused the live form): focus is already where it belongs —
                  // re-focusing the composer here would race that move and blur the form field (M4)
                  if (send(s)) return;
                  // chips unmount while the advisor answers — keep focus in the composer (no drop to <body>);
                  // on a phone a tap closes the keyboard instead, so the answer has the whole screen
                  if (fromKeyboard || !coarsePointer()) requestAnimationFrame(() => taRef.current?.focus({ preventScroll: true }));
                  else if (keyboardOpen) taRef.current?.blur();
                }}
                className="min-h-9 rounded-full border border-iron/80 bg-night px-3.5 py-1.5 text-[0.8125rem] whitespace-nowrap text-aluminium transition-colors duration-300 [touch-action:manipulation] hover:border-amber/50 hover:text-chalk"
              >
                {s}
              </button>
            </li>
          ))}
        </ul>
      )}

      <ViewTransition name="composer" update="none" enter="none" exit="none">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const a = document.activeElement;
            const fromButton = a instanceof HTMLButtonElement && e.currentTarget.contains(a);
            send();
            // the send button disables itself while the answer is on its way — keyboard focus would fall to <body> (N4)
            if (fromButton && !keyboardOpen) taRef.current?.focus({ preventScroll: true });
          }}
          className={cn(
            "rounded-[24px] border bg-graphite transition-[border-color,box-shadow] duration-500 ease-out-expo",
            hero
              ? "border-amber/45 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.9),0_0_60px_-28px_rgb(255_181_71/0.35)]"
              : "border-iron/80",
            // focused: a solid 2px amber edge (border + 1px ring) — unmistakable, not just a tint
            "has-[textarea:focus]:border-amber has-[textarea:focus]:shadow-[0_0_0_1px_var(--color-amber),0_20px_60px_-30px_rgb(255_181_71/0.45)]",
          )}
        >
          {items.length > 0 && (
            <ul className="flex flex-wrap gap-2 px-4 pt-3" aria-label="קבצים מצורפים" aria-live="polite">
              {items.map((i) => (
                <li
                  key={i.key}
                  className={cn(
                    "relative flex items-center gap-2 overflow-hidden rounded-md border bg-carbon py-1 ps-1 pe-2 text-xs",
                    i.status === "error" ? "border-amber/50 text-amber-soft" : "border-iron text-mist",
                  )}
                  title={i.error}
                >
                  {i.preview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={i.preview} alt="" className="size-8 rounded-xs object-cover" />
                  ) : (
                    <span className="grid size-8 place-items-center">
                      {i.voice ? <Mic className="size-4 text-amber" aria-hidden /> : <FileText className="size-4" strokeWidth={1.5} aria-hidden />}
                    </span>
                  )}
                  <span className="max-w-[11rem] truncate">
                    {i.status === "error" ? i.error : i.voice && i.status === "done" ? "ההקלטה צורפה — הצוות יאזין לה" : i.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setItems((c) => c.filter((x) => x.key !== i.key))}
                    className="grid size-6 place-items-center rounded-full text-steel hover:text-chalk"
                    aria-label={`הסרת ${i.name}`}
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                  {i.status === "uploading" && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-iron">
                      <span className="block h-full bg-amber transition-[width]" style={{ width: `${Math.max(5, i.progress)}%` }} />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}

          {rec.on ? (
            <div className="flex min-h-[3.25rem] items-center gap-3 px-5 pt-3 text-sm text-mist" aria-live="polite">
              <span className="relative grid size-3 place-items-center">
                <span className="absolute size-3 animate-ping rounded-full bg-amber/50 motion-reduce:hidden" />
                <span className="size-2 rounded-full bg-amber" />
              </span>
              מקליטים…
              <span className="num text-steel">
                {Math.floor(rec.secs / 60)}:{String(rec.secs % 60).padStart(2, "0")}
              </span>
              <span className="text-xs text-steel">(עד 2 דקות)</span>
            </div>
          ) : (
            <>
              <label htmlFor="studio-input" className="sr-only">
                הודעה ליועץ השילוט
              </label>
              <textarea
                id="studio-input"
                data-testid="studio-input"
                ref={taRef}
                rows={1}
                dir="auto"
                value={text}
                maxLength={2000}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={onKey}
                placeholder={busy ? "היועץ עונה…" : isMobile ? "כתבו או צרפו תמונה…" : "כתבו, הדביקו קישור לאתר, או צרפו תמונה…"}
                enterKeyHint="send"
                className="block max-h-[200px] min-h-[3.25rem] w-full resize-none bg-transparent px-5 pt-3.5 pb-1 text-base leading-relaxed text-chalk caret-amber outline-none placeholder:text-steel"
                style={{ textAlign: "start" }}
              />
            </>
          )}

          <div className="flex items-center gap-0.5 px-2 pb-2">
            <input ref={fileRef} data-testid="composer-file-input" type="file" multiple accept={ACCEPT_FILES} className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { Array.from(e.target.files ?? []).slice(0, 5).forEach((f) => void uploadOne(f)); e.target.value = ""; }} />
            <input ref={camRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { Array.from(e.target.files ?? []).slice(0, 1).forEach((f) => void uploadOne(f)); e.target.value = ""; }} />
            <ToolBtn label="צירוף תמונה או קובץ" onClick={() => fileRef.current?.click()}>
              <Paperclip className="size-[1.1rem]" strokeWidth={1.5} aria-hidden />
            </ToolBtn>
            {isMobile && (
              <ToolBtn label="צילום חזית החנות" onClick={() => camRef.current?.click()}>
                <Camera className="size-[1.1rem]" strokeWidth={1.5} aria-hidden />
              </ToolBtn>
            )}
            {dictation.support !== "none" && (
              <ToolBtn label={listening ? "עצירה" : dictation.support === "dictation" ? "הכתבה קולית" : "הקלטה קולית"} onClick={onVoice} pressed={listening}>
                {listening ? <Square className="size-3.5 fill-current text-amber" aria-hidden /> : <Mic className="size-[1.1rem]" strokeWidth={1.5} aria-hidden />}
              </ToolBtn>
            )}
            {dictation.listening && <span className="ms-1 text-xs text-steel">מקשיבים…</span>}
            <button
              type="submit"
              data-testid="studio-send"
              // keep focus (and the phone keyboard) where it is until the send happens — no layout jump mid-tap
              onPointerDown={(e) => e.preventDefault()}
              disabled={!canSend}
              aria-label="שליחה"
              className={cn(
                "ms-auto grid size-10 place-items-center rounded-full transition-all duration-300 ease-out-expo",
                canSend ? "bg-amber text-ink shadow-[0_0_20px_-4px_rgb(255_181_71/0.7)] hover:bg-amber-soft" : "bg-carbon text-steel",
              )}
            >
              {busy || uploading ? <Loader2 className="size-[1.1rem] animate-spin" aria-hidden /> : <ArrowUp className="size-[1.1rem]" strokeWidth={2} aria-hidden />}
            </button>
          </div>
        </form>
      </ViewTransition>
      {voiceError && (
        <p role="alert" className="px-3 text-xs text-amber-soft">
          {voiceError}
        </p>
      )}
    </div>
  );
});

function ToolBtn({ label, onClick, pressed, children }: { label: string; onClick: () => void; pressed?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onPointerDown={(e) => e.preventDefault()}
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={cn(
        "grid size-10 place-items-center rounded-full text-aluminium transition-colors duration-300 hover:bg-carbon hover:text-chalk",
        pressed && "bg-carbon",
      )}
    >
      {children}
    </button>
  );
}
