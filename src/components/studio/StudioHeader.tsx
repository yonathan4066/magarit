"use client";

import { useEffect, useId, useRef, useState, type RefObject } from "react";
import Link from "next/link";
import { Mail, MessageCircle, Phone, Plus, UserRound } from "lucide-react";
import type { ProjectSpec } from "@/lib/agent/types";
import { Wordmark } from "@/components/site/Wordmark";
import { cn } from "@/lib/utils";
import { track } from "@/components/composer/client-lib";
import { handoffLinks } from "./contact";
import { JOURNEY_LABEL, STAGES, stageIndex } from "./labels";

export function StudioHeader({
  project,
  started,
  onNew,
  newRef,
}: {
  project?: ProjectSpec;
  started: boolean;
  onNew: () => void;
  /** the "פרויקט חדש" trigger — focus returns here when its confirm dialog closes */
  newRef?: RefObject<HTMLButtonElement | null>;
}) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  // disclosure (not a menu): Tab moves through the links; Escape or a click outside closes,
  // and Escape returns focus to the trigger
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    const onFocusOut = (e: FocusEvent) => {
      if (e.relatedTarget && !boxRef.current?.contains(e.relatedTarget as Node)) setOpen(false);
    };
    const box = boxRef.current;
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    box?.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      box?.removeEventListener("focusout", onFocusOut);
    };
  }, [open]);

  const stage = project ? STAGES[stageIndex(project.stage)] : undefined;
  const l = handoffLinks(project);

  return (
    <header
      className="relative z-30 flex h-14 shrink-0 items-center gap-3 border-b border-iron/50 bg-ink px-4 pt-[env(safe-area-inset-top)] lg:px-6"
      data-no-print
    >
      <Link href="/" className="flex items-center gap-2.5 rounded-xs" aria-label="מאגרית מימד — לדף הבית">
        <Wordmark tone="light" className="text-[1.05rem]" />
      </Link>
      <span aria-hidden className="h-4 w-px bg-iron" />
      <span className="text-[0.8125rem] font-medium text-aluminium">סטודיו</span>

      {started && stage && project && (
        <span
          className="ms-2 hidden items-center gap-2 rounded-full border border-iron/70 px-3 py-1 text-xs text-mist sm:inline-flex"
          aria-label={`סטטוס: ${stage.label}`}
        >
          <span aria-hidden className="size-1.5 rounded-full bg-amber shadow-[0_0_8px_rgb(255_181_71/0.8)]" />
          {project.journey !== "general" ? `${JOURNEY_LABEL[project.journey]} · ` : ""}
          {stage.label}
        </span>
      )}

      <div className="ms-auto flex items-center gap-1">
        <div ref={boxRef} className="relative">
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls={panelId}
            className="inline-flex h-9 items-center gap-2 rounded-full px-3 text-[0.8125rem] text-mist transition-colors hover:bg-graphite hover:text-chalk"
          >
            <UserRound className="size-4" strokeWidth={1.5} aria-hidden />
            <span className="hidden sm:inline">דברו עם נציג</span>
            <span className="sm:hidden">נציג</span>
          </button>
          {open && (
            <div id={panelId} className="absolute end-0 top-11 w-64 rounded-md border border-iron bg-graphite p-2 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.9)]">
              <p className="px-3 pt-2 pb-2.5 text-xs leading-relaxed text-steel">צוות מאגרית זמין גם בטלפון ובוואטסאפ. הסיכום שלכם יצורף להודעה.</p>
              <ul>
                {[
                  {
                    href: l.tel,
                    icon: Phone,
                    label: l.phoneDisplay,
                    ch: "phone",
                    num: true,
                  },
                  {
                    href: l.whatsapp,
                    icon: MessageCircle,
                    label: "וואטסאפ",
                    ch: "whatsapp",
                    ext: true,
                  },
                  { href: l.mailto, icon: Mail, label: "מייל", ch: "email" },
                ].map((it) => (
                  <li key={it.ch}>
                    <a
                      href={it.href}
                      target={it.ext ? "_blank" : undefined}
                      rel={it.ext ? "noopener noreferrer" : undefined}
                      onClick={() => {
                        track("handoff_clicked", {
                          channel: it.ch,
                          where: "header",
                        });
                        setOpen(false);
                      }}
                      className="flex min-h-11 items-center gap-3 rounded-sm px-3 text-sm text-mist hover:bg-carbon hover:text-chalk"
                    >
                      <it.icon className="size-4" strokeWidth={1.5} aria-hidden />
                      <span className={cn(it.num && "num")}>{it.label}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        {started && (
          <button
            ref={newRef}
            type="button"
            aria-haspopup="dialog"
            onClick={onNew}
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[0.8125rem] text-mist transition-colors hover:bg-graphite hover:text-chalk"
          >
            <Plus className="size-4" strokeWidth={1.5} aria-hidden />
            <span className="hidden sm:inline">פרויקט חדש</span>
            <span className="sr-only sm:hidden">פרויקט חדש</span>
          </button>
        )}
      </div>
    </header>
  );
}
