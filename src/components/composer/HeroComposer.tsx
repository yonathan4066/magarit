"use client";

import { useCallback, useEffect, useId, useRef, useState, ViewTransition, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, Loader2, Mic, Paperclip, Square, X, FileText } from "lucide-react";
import { STARTER_PROMPTS, type Attachment } from "@/lib/agent/types";
import { cn } from "@/lib/utils";
import { ACCEPT_FILES, guessKind, track, uploadFile, writeHandoff } from "./client-lib";
import { useDictation } from "./useDictation";

interface Props {
  className?: string;
  autoFocus?: boolean;
  tone?: "night" | "day";
}

interface Pending {
  key: string;
  file: File;
  preview?: string;
}

/**
 * The hero "ignition switch": one large composer that hands the first message (and files) to /studio.
 * The same `view-transition-name: composer` lives on the studio composer, so the box morphs into place.
 */
export function HeroComposer({ className, autoFocus = false, tone = "night" }: Props) {
  const router = useRouter();
  const night = tone === "night";
  const inputId = useId();
  const taRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Pending[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const baseRef = useRef("");

  const dictation = useDictation((finalText, interim) => {
    const base = baseRef.current;
    setText((base ? base + " " : "") + finalText + interim);
  });

  const grow = useCallback(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 220) + "px";
  }, []);
  useEffect(grow, [text, grow]);

  useEffect(() => {
    if (autoFocus && window.matchMedia("(min-width: 768px)").matches) taRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  useEffect(() => () => files.forEach((f) => f.preview && URL.revokeObjectURL(f.preview)), [files]);

  const go = useCallback(
    async (value: string, opts?: { voice?: boolean; source?: string }) => {
      const t = value.trim();
      if (!t && files.length === 0 && !opts?.voice) {
        taRef.current?.focus();
        return;
      }
      if (dictation.listening) dictation.stop();
      setBusy(true);
      setError(null);
      const attachments: Attachment[] = [];
      for (const p of files) {
        const r = await uploadFile(p.file, guessKind(p.file));
        if (r.ok) attachments.push(r.attachment);
        else {
          setError(r.error);
          setBusy(false);
          return;
        }
      }
      writeHandoff({ text: t, attachments: attachments.length ? attachments : undefined, voice: opts?.voice });
      router.push("/studio");
    },
    [files, router, dictation],
  );

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void go(text, { source: "hero" });
    }
  };

  const onVoice = () => {
    if (dictation.support === "dictation") {
      if (dictation.listening) dictation.stop();
      else {
        baseRef.current = text.trim();
        if (dictation.start()) track("voice_used", { mode: "dictation", where: "hero" });
      }
    } else if (dictation.support === "recorder") {
      // No live dictation here (e.g. Firefox): open the studio straight into the voice recorder.
      track("voice_used", { mode: "recorder", where: "hero" });
      void go(text, { voice: true, source: "hero-voice" });
    }
  };

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const next = Array.from(list)
      .slice(0, 5)
      .map((file) => ({
        key: `${file.name}-${file.size}-${file.lastModified}`,
        file,
        preview: file.type.startsWith("image/") && file.type !== "image/svg+xml" ? URL.createObjectURL(file) : undefined,
      }));
    setFiles((cur) => [...cur, ...next.filter((n) => !cur.some((c) => c.key === n.key))].slice(0, 5));
    setError(null);
  };

  const hasContent = text.trim().length > 0 || files.length > 0;

  return (
    <div className={cn("w-full", className)} data-tone={tone}>
      <ViewTransition name="composer" update="none" enter="none" exit="none">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void go(text, { source: "hero" });
          }}
          className={cn(
            "group/composer relative rounded-[28px] border transition-[border-color,box-shadow] duration-500 ease-out-expo",
            // resting: the amber hairline (the "power switch", ≈3:1 against the night); focused: a solid 2px
            // amber ring outside it, so focus is unmistakable without autofocus
            night
              ? "border-amber/45 bg-graphite/85 text-chalk shadow-[0_30px_80px_-30px_rgb(0_0_0/0.9)] focus-within:border-amber/60 focus-within:shadow-[0_30px_90px_-30px_rgb(255_181_71/0.28)] focus-within:ring-2 focus-within:ring-amber focus-within:ring-offset-2 focus-within:ring-offset-night"
              : "border-line bg-chalk text-ink shadow-[0_24px_60px_-34px_rgb(10_10_11/0.35)] focus-within:border-ink/40 focus-within:ring-2 focus-within:ring-amber-deep focus-within:ring-offset-2 focus-within:ring-offset-paper",
          )}
        >
          <label htmlFor={inputId} className="sr-only">
            תארו את השלט שתרצו ליצור
          </label>

          {files.length > 0 && (
            <ul className="flex flex-wrap gap-2 px-5 pt-4" aria-label="קבצים מצורפים">
              {files.map((f) => (
                <li
                  key={f.key}
                  className={cn(
                    "flex items-center gap-2 rounded-md border py-1 ps-1 pe-2 text-xs",
                    night ? "border-iron bg-carbon text-mist" : "border-line bg-paper text-iron",
                  )}
                >
                  {f.preview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={f.preview} alt="" className="size-7 rounded-xs object-cover" />
                  ) : (
                    <span className="grid size-7 place-items-center">
                      <FileText className="size-4" strokeWidth={1.5} aria-hidden />
                    </span>
                  )}
                  <span className="max-w-[10rem] truncate">{f.file.name}</span>
                  <button
                    type="button"
                    onClick={() => setFiles((c) => c.filter((x) => x.key !== f.key))}
                    className="grid size-5 place-items-center rounded-full opacity-70 hover:opacity-100"
                    aria-label={`הסרת ${f.file.name}`}
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <textarea
            id={inputId}
            ref={taRef}
            rows={1}
            dir="auto"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKey}
            placeholder="איזה שלט תרצו ליצור היום?"
            enterKeyHint="send"
            className={cn(
              "block w-full resize-none bg-transparent px-6 pt-5 pb-2 text-[1.0625rem] leading-relaxed outline-none md:px-7 md:pt-6 md:text-xl",
              "min-h-[3.5rem] [scrollbar-width:thin]",
              night ? "caret-amber placeholder:text-steel" : "caret-amber-deep placeholder:text-steel",
            )}
            style={{ textAlign: "start" }}
            aria-describedby={error ? `${inputId}-err` : undefined}
          />

          <div className="flex items-center gap-1 px-3 pb-3 md:px-4 md:pb-4">
            <input
              ref={fileRef}
              type="file"
              multiple
              accept={ACCEPT_FILES}
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <IconButton night={night} label="צירוף תמונה או קובץ עיצוב" onClick={() => fileRef.current?.click()}>
              <Paperclip className="size-[1.15rem]" strokeWidth={1.5} aria-hidden />
            </IconButton>
            {dictation.support !== "none" && (
              <IconButton
                night={night}
                label={dictation.listening ? "עצירת הכתבה" : "הכתבה קולית"}
                pressed={dictation.listening}
                onClick={onVoice}
              >
                {dictation.listening ? (
                  <span className="relative grid place-items-center">
                    <span className="absolute size-6 animate-ping rounded-full bg-amber/30 motion-reduce:hidden" />
                    <Square className="size-3.5 fill-current" aria-hidden />
                  </span>
                ) : (
                  <Mic className="size-[1.15rem]" strokeWidth={1.5} aria-hidden />
                )}
              </IconButton>
            )}
            <span className={cn("ms-2 hidden text-xs sm:inline", night ? "text-steel" : "text-steel")} aria-live="polite">
              {dictation.listening ? "מקשיבים… דברו בחופשיות" : "תמונה של החזית, לוגו או קובץ — הכל עוזר"}
            </span>

            <button
              type="submit"
              disabled={busy}
              aria-label="התחלת שיחה בסטודיו"
              className={cn(
                "ms-auto grid size-11 shrink-0 place-items-center rounded-full transition-all duration-300 ease-out-expo",
                "disabled:cursor-wait",
                hasContent
                  ? night
                    ? "bg-amber text-ink shadow-[0_0_24px_-4px_rgb(255_181_71/0.7)] hover:bg-amber-soft"
                    : "bg-ink text-chalk hover:bg-graphite"
                  : night
                    ? "bg-carbon text-aluminium hover:bg-iron"
                    : "bg-paper text-iron hover:bg-line",
              )}
            >
              {busy ? (
                <Loader2 className="size-5 animate-spin" aria-hidden />
              ) : (
                <ArrowUp className="size-5" strokeWidth={2} aria-hidden />
              )}
            </button>
          </div>
        </form>
      </ViewTransition>

      {(error || dictation.error) && (
        <p id={`${inputId}-err`} role="alert" className={cn("mt-3 px-2 text-sm", night ? "text-amber-soft" : "text-danger")}>
          {error || dictation.error}
        </p>
      )}

      <div className="relative mt-5 md:mt-6">
        <p className="sr-only" id={`${inputId}-chips`}>
          או התחילו מאחת ההצעות
        </p>
        <ul
          aria-labelledby={`${inputId}-chips`}
          className={cn(
            "-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            "snap-x snap-mandatory scroll-px-5 md:mx-0 md:flex-wrap md:justify-center md:overflow-visible md:px-0",
            // RTL: the row overflows toward the inline-end (left) edge, so only that edge fades out
            "[mask-image:linear-gradient(to_left,#000_calc(100%-4.5rem),transparent)] md:[mask-image:none]",
          )}
        >
          {STARTER_PROMPTS.map((p) => (
            <li key={p} className="shrink-0 snap-start">
              <button
                type="button"
                disabled={busy}
                onClick={() => void go(p, { source: "starter-chip" })}
                className={cn(
                  "rounded-full border px-4 py-2 text-sm whitespace-nowrap transition-colors duration-300",
                  night
                    ? "border-iron/70 text-aluminium hover:border-amber/50 hover:text-chalk"
                    : "border-line text-iron hover:border-ink/40 hover:text-ink",
                )}
              >
                {p}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function IconButton({
  night,
  label,
  onClick,
  pressed,
  children,
}: {
  night: boolean;
  label: string;
  onClick: () => void;
  pressed?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={cn(
        "grid size-10 place-items-center rounded-full transition-colors duration-300",
        night ? "text-aluminium hover:bg-carbon hover:text-chalk" : "text-iron hover:bg-paper hover:text-ink",
        pressed && (night ? "bg-carbon text-amber" : "bg-paper text-amber-deep"),
      )}
    >
      {children}
    </button>
  );
}
