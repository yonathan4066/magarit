"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, Camera, FileText, RotateCcw, UploadCloud, X } from "lucide-react";
import type { Attachment, AttachmentKind } from "@/lib/agent/types";
import { cn } from "@/lib/utils";
import { ACCEPT_FILES, guessKind, track, uploadFile } from "@/components/composer/client-lib";
import { KIND_LABEL } from "../labels";
import type { BlockCtx, BlockOf } from "./types";
import { GhostButton, PrimaryButton } from "./ui";

interface Item {
  key: string;
  file: File;
  preview?: string;
  progress: number;
  status: "uploading" | "done" | "error";
  error?: string;
  attachment?: Attachment;
  lowRes?: boolean;
}

const PHOTO_KINDS: AttachmentKind[] = ["storefront-photo", "site-photo"];

function imageSize(src: string): Promise<{ w: number; h: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function UploadBlock({ block, ctx }: { block: BlockOf<"upload-request">; ctx: BlockCtx }) {
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [drag, setDrag] = useState(false);
  const [kind, setKind] = useState<AttachmentKind>(block.kinds[0] ?? "other");
  const wantsPhoto = block.kinds.some((k) => PHOTO_KINDS.includes(k));
  const isPhotoKind = PHOTO_KINDS.includes(kind);

  useEffect(() => () => items.forEach((i) => i.preview && URL.revokeObjectURL(i.preview)), [items]);

  const update = (key: string, p: Partial<Item>) => setItems((cur) => cur.map((i) => (i.key === key ? { ...i, ...p } : i)));

  const start = async (file: File) => {
    const key = `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 6)}`;
    const isImg = file.type.startsWith("image/") && file.type !== "image/svg+xml" && !/hei[cf]/.test(file.type);
    const preview = isImg ? URL.createObjectURL(file) : undefined;
    setItems((cur) => [...cur, { key, file, preview, progress: 0, status: "uploading" }]);
    let lowRes = false;
    if (preview) {
      const s = await imageSize(preview);
      if (s && Math.max(s.w, s.h) < 1000) lowRes = true;
    }
    const k = block.kinds.includes(guessKind(file, kind)) ? guessKind(file, kind) : kind;
    const r = await uploadFile(file, k, (pct) => update(key, { progress: pct }));
    if (r.ok) {
      update(key, { status: "done", progress: 100, attachment: r.attachment, lowRes });
      track("file_uploaded", { kind: k, mime: file.type || "unknown", where: "block" });
    } else {
      update(key, { status: "error", error: r.error });
      track("upload_failed", { kind: k });
    }
  };

  const add = (list: FileList | null) => {
    if (!list) return;
    Array.from(list)
      .slice(0, 6)
      .forEach((f) => void start(f));
  };

  const done = items.filter((i) => i.status === "done" && i.attachment);
  const uploading = items.some((i) => i.status === "uploading");

  const submit = () => {
    if (ctx.busy) return;
    const atts = done.map((i) => i.attachment!);
    if (!atts.length) return;
    ctx.act(
      {
        blockId: block.id,
        type: "submit",
        label: atts.length === 1 ? `צירפתי ${KIND_LABEL[atts[0].kind]}` : `צירפתי ${atts.length} קבצים`,
      },
      { attachments: atts },
    );
  };

  return (
    <div className="grid gap-3">
      {block.kinds.length > 1 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="סוג הקובץ">
          {block.kinds.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={cn(
                "rounded-full border px-3 py-1 text-[0.8125rem] transition-colors duration-300",
                kind === k ? "border-amber/70 text-chalk" : "border-iron text-steel hover:text-mist",
              )}
            >
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>
      )}

      <input ref={fileRef} data-testid="upload-input" id={`${id}-f`} type="file" multiple accept={isPhotoKind ? "image/*" : ACCEPT_FILES} className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      <input ref={camRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          add(e.dataTransfer.files);
        }}
        className={cn(
          "relative grid gap-3 rounded-md border border-dashed p-5 text-center transition-colors duration-300",
          drag ? "border-amber/70 bg-amber/5" : "border-iron bg-ink/40",
        )}
      >
        <UploadCloud className="mx-auto size-7 text-aluminium" strokeWidth={1.25} aria-hidden />
        <p className="text-sm text-mist">
          {ctx.isMobile ? "בחרו קובץ מהטלפון" : "גררו לכאן קובץ, או"}{" "}
          {!ctx.isMobile && (
            <button type="button" onClick={() => fileRef.current?.click()} className="text-amber underline decoration-amber/40 underline-offset-4 hover:decoration-amber">
              בחרו מהמחשב
            </button>
          )}
        </p>
        {ctx.isMobile && (
          <div className="flex flex-wrap justify-center gap-2">
            {wantsPhoto && (
              <PrimaryButton onClick={() => camRef.current?.click()}>
                <Camera className="size-4" aria-hidden /> צילום עכשיו
              </PrimaryButton>
            )}
            <GhostButton onClick={() => fileRef.current?.click()}>
              <FileText className="size-4" aria-hidden /> מהגלריה / קבצים
            </GhostButton>
          </div>
        )}
        <p className="text-xs text-steel">
          {block.hint || (isPhotoKind ? "צלמו את החזית ישר מול הקיר, באור יום, עם כל הרוחב בתמונה." : "JPG, PNG, PDF, AI, EPS או SVG · עד 15MB")}
        </p>
      </div>

      {items.length > 0 && (
        <ul className="grid gap-2" aria-live="polite">
          {items.map((i) => (
            <li key={i.key} className="flex items-center gap-3 rounded-sm border border-iron/60 bg-graphite p-2">
              {i.preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={i.preview} alt="" className="size-12 shrink-0 rounded-xs object-cover" />
              ) : (
                <span className="grid size-12 shrink-0 place-items-center rounded-xs bg-carbon">
                  <FileText className="size-5 text-aluminium" strokeWidth={1.25} aria-hidden />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-chalk">{i.file.name}</p>
                {i.status === "uploading" && (
                  <div className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-carbon" role="progressbar" aria-valuenow={i.progress} aria-valuemin={0} aria-valuemax={100} aria-label="התקדמות העלאה">
                    <div className="h-full bg-amber transition-[width] duration-300" style={{ width: `${Math.max(4, i.progress)}%` }} />
                  </div>
                )}
                {i.status === "error" && <p className="mt-0.5 text-xs text-amber-soft">{i.error}</p>}
                {i.status === "done" && (i.lowRes || i.attachment?.warnings?.length) ? (
                  <p className="mt-0.5 flex items-start gap-1 text-xs text-amber-soft">
                    <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden />
                    {[...(i.attachment?.warnings ?? []), ...(i.lowRes && !i.attachment?.warnings?.length ? ["רזולוציה נמוכה — מתאים להדמיה, לא לדפוס"] : [])].join(" · ")}
                  </p>
                ) : i.status === "done" ? (
                  <p className="mt-0.5 text-xs text-steel">הועלה</p>
                ) : null}
              </div>
              {i.status === "error" ? (
                <button
                  type="button"
                  onClick={() => {
                    setItems((c) => c.filter((x) => x.key !== i.key));
                    void start(i.file);
                  }}
                  className="grid size-9 place-items-center rounded-full text-mist hover:bg-carbon"
                  aria-label="ניסיון חוזר"
                >
                  <RotateCcw className="size-4" aria-hidden />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={i.status === "uploading"}
                  onClick={() => setItems((c) => c.filter((x) => x.key !== i.key))}
                  className="grid size-9 place-items-center rounded-full text-steel hover:bg-carbon hover:text-mist disabled:opacity-30"
                  aria-label={`הסרת ${i.file.name}`}
                >
                  <X className="size-4" aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        {block.optional && (
          <GhostButton disabled={ctx.busy || uploading} onClick={() => !ctx.busy && ctx.act({ blockId: block.id, type: "skip", label: "אין לי כרגע — נמשיך בלי" })}>
            אין לי כרגע
          </GhostButton>
        )}
        <PrimaryButton disabled={!done.length || uploading || ctx.busy} onClick={submit}>
          {uploading ? "מעלה…" : "שליחה"}
        </PrimaryButton>
      </div>
    </div>
  );
}
