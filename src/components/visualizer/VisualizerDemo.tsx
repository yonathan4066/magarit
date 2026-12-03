"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Camera, ImagePlus, Loader2, X } from "lucide-react";
import type { Attachment, ProjectSpec, SignStyle } from "@/lib/agent/types";
import { emptyProject } from "@/lib/agent/types";
import { uploadFile, writeHandoff } from "@/components/composer/client-lib";
import { STYLE_DEFAULTS, STYLE_LABELS } from "@/lib/visualizer/scene";
import { cn } from "@/lib/utils";
import { SignArt } from "./SignArt";
import { SignVisualizer } from "./SignVisualizer";

const DEMO_STYLES: SignStyle[] = ["channel-letters", "halo-letters", "lightbox", "flat-letters", "panel", "neon-flex"];

/** "Photo-to-Sign" demo: upload a storefront photo, type a name, pick a style, see it day & night. */
export function VisualizerDemo() {
  const router = useRouter();
  const [project, setProject] = useState<ProjectSpec>(() => ({
    ...emptyProject("visualizer-demo", "2026-01-01T00:00:00.000Z"),
    journey: "store-sign",
    stage: "visualize",
    style: "channel-letters",
    lighting: "front",
    widthCm: 300,
    heightCm: 70,
    environment: "outdoor",
  }));
  const [upload, setUpload] = useState<{ state: "idle" | "busy" | "local" | "server" | "error"; message?: string }>({ state: "idle" });
  const localUrl = useRef<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);

  useEffect(() => () => void (localUrl.current && URL.revokeObjectURL(localUrl.current)), []);

  const patch = (p: Partial<ProjectSpec>) => setProject((cur) => ({ ...cur, ...p, updatedAt: new Date().toISOString() }));

  const setPhoto = (att: Attachment | null) =>
    setProject((cur) => ({ ...cur, attachments: [...cur.attachments.filter((a) => a.kind !== "storefront-photo"), ...(att ? [att] : [])] }));

  const onFile = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setUpload({ state: "error", message: "יש לבחור קובץ תמונה (JPG / PNG / WEBP)." });
      return;
    }
    setUpload({ state: "busy" });
    const res = await uploadFile(file, "storefront-photo");
    if (res.ok) {
      setPhoto(res.attachment);
      setUpload({ state: "server" });
      return;
    }
    // fallback: local preview only (nothing leaves the device)
    if (localUrl.current) URL.revokeObjectURL(localUrl.current);
    const url = URL.createObjectURL(file);
    localUrl.current = url;
    setPhoto({ id: `local-${file.size}-${file.lastModified}`, kind: "storefront-photo", name: file.name, mime: file.type, size: file.size, url });
    setUpload({ state: "local", message: "התמונה מוצגת מקומית בדפדפן בלבד (השרת לא זמין כרגע)." });
  };

  const removePhoto = () => {
    setPhoto(null);
    setUpload({ state: "idle" });
  };

  const goStudio = () => {
    const serverAtts = project.attachments.filter((a) => !a.id.startsWith("local-"));
    const name = project.text?.trim();
    writeHandoff({ text: name ? `אני צריך שלט לחנות — "${name}"` : "אני צריך שלט לחנות", attachments: serverAtts });
    router.push("/studio");
  };

  const hasPhoto = project.attachments.some((a) => a.kind === "storefront-photo");

  return (
    <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-8">
      <div className="order-1 lg:order-2">
        <SignVisualizer project={project} onPatch={patch} variant="full" />
      </div>

      <aside className="order-2 grid content-start gap-5 lg:order-1" aria-label="הגדרות ההדמיה">
        {/* 1 · photo */}
        <section className="grid gap-2">
          <h2 className="flex items-baseline gap-2 text-[0.9375rem] font-semibold">
            <span className="num text-[0.75rem] text-steel">01</span> תמונת החזית
          </h2>
          {hasPhoto ? (
            <div className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-line bg-chalk px-3 py-2 text-[0.8125rem]">
              <span className="truncate">{project.attachments.find((a) => a.kind === "storefront-photo")?.name}</span>
              <button type="button" onClick={removePhoto} className="inline-flex items-center gap-1 text-steel hover:text-ink">
                <X aria-hidden className="size-3.5" /> הסרה
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="flex h-20 flex-col items-center justify-center gap-1 rounded-[var(--radius-md)] border border-dashed border-ink/25 bg-chalk text-[0.8125rem] font-medium transition hover:border-ink/50"
              >
                <ImagePlus aria-hidden className="size-5" /> העלאת תמונה
              </button>
              <button
                type="button"
                onClick={() => cameraInput.current?.click()}
                className="flex h-20 flex-col items-center justify-center gap-1 rounded-[var(--radius-md)] border border-dashed border-ink/25 bg-chalk text-[0.8125rem] font-medium transition hover:border-ink/50"
              >
                <Camera aria-hidden className="size-5" /> צילום עכשיו
              </button>
            </div>
          )}
          <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-label="בחירת תמונת חזית" onChange={(e) => onFile(e.target.files?.[0])} />
          <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-label="צילום חזית" onChange={(e) => onFile(e.target.files?.[0])} />
          <p className="text-[0.75rem] leading-relaxed text-steel" aria-live="polite">
            {upload.state === "busy" ? (
              <span className="inline-flex items-center gap-1">
                <Loader2 aria-hidden className="size-3 animate-spin" /> מעלה…
              </span>
            ) : upload.message ? (
              upload.message
            ) : hasPhoto ? (
              "גררו את השלט למקום, שנו גודל בגלגלת הגודל או בכפתורי + / − במקלדת."
            ) : (
              "צלמו את החזית ישר ככל האפשר, באור יום. בלי תמונה — נציג חזית מאוירת בקנה מידה אמיתי."
            )}
          </p>
        </section>

        {/* 2 · name */}
        <section className="grid gap-2">
          <label htmlFor="vz-name" className="flex items-baseline gap-2 text-[0.9375rem] font-semibold">
            <span className="num text-[0.75rem] text-steel">02</span> שם העסק
          </label>
          <input
            id="vz-name"
            type="text"
            dir="rtl"
            maxLength={40}
            value={project.text ?? ""}
            onChange={(e) => patch({ text: e.target.value })}
            placeholder="לדוגמה: קפה לוטם"
            className="h-11 rounded-[var(--radius-md)] border border-line bg-chalk px-3 text-base outline-none focus:border-ink/40"
          />
        </section>

        {/* 3 · style */}
        <section className="grid gap-2">
          <h2 className="flex items-baseline gap-2 text-[0.9375rem] font-semibold">
            <span className="num text-[0.75rem] text-steel">03</span> סוג השלט
          </h2>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="סוג השלט">
            {DEMO_STYLES.map((s) => {
              const active = project.style === s;
              return (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => patch({ style: s, lighting: STYLE_DEFAULTS[s].lighting, colors: undefined, variant: undefined })}
                  className={cn(
                    "overflow-hidden rounded-[var(--radius-md)] border bg-chalk text-start transition",
                    active ? "border-ink ring-1 ring-ink" : "border-line hover:border-ink/40",
                  )}
                >
                  <SignArt style={s} lit={STYLE_DEFAULTS[s].lighting !== "none"} className="block aspect-[16/10] w-full" />
                  <span className="block px-1.5 py-1 text-[0.6875rem] leading-tight font-medium">{STYLE_LABELS[s]}</span>
                </button>
              );
            })}
          </div>
        </section>

        <div className="grid gap-2 border-t border-line pt-5">
          <button
            type="button"
            onClick={goStudio}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-ink px-5 py-3 text-[0.9375rem] font-medium text-chalk transition hover:bg-graphite"
          >
            <span aria-hidden className="size-1.5 rounded-full bg-amber shadow-[0_0_6px_var(--color-amber)]" />
            המשיכו לאפיון והצעת מחיר ב-Magarit Studio
            <ArrowLeft aria-hidden className="size-4" />
          </button>
          <p className="text-[0.75rem] leading-relaxed text-steel">
            בסטודיו נשלים מידות, חומר, התקנה ותאורה — וההדמיה תתעדכן תוך כדי השיחה. כל מפרט נבדק על ידי צוות מאגרית לפני ייצור.
          </p>
        </div>
      </aside>
    </div>
  );
}

export default VisualizerDemo;
