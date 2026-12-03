"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { MotionConfig } from "motion/react";
import { ArrowUpLeft, History } from "lucide-react";
import type { Attachment, OrderRoute, ProjectSpec, UserAction } from "@/lib/agent/types";
import { cn } from "@/lib/utils";
import { readHandoff, track } from "@/components/composer/client-lib";
import { saveProjectClient } from "@/components/forms/project-client";
import { Conversation } from "./Conversation";
import { StudioComposer, type ComposerHandle } from "./StudioComposer";
import { StudioHeader } from "./StudioHeader";
import { HumanStrip, PricingStatus, StageStepper, VisualPanel, Workspace } from "./Workspace";
import { SpecSheet } from "./SpecSheet";
import { scanBrand } from "./BrandCard";
import { JOURNEY_LABEL, STYLE_LABEL, dims } from "./labels";
import type { BlockCtx } from "./blocks/types";
import {
  PREV_KEY,
  archiveSession,
  findUrl,
  loadSession,
  newSession,
  useStudioSession,
  type BrandScan,
  type SavedInfo,
} from "./useStudioSession";

export interface InitialProduct {
  id: number;
  name: string;
  categoryId: number;
  orderRoute: OrderRoute;
}

type Tab = "chat" | "visual" | "summary";

const mq = "(max-width: 1023px)";
function useIsMobile() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(mq);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(mq).matches,
    () => false,
  );
}

export function Studio({
  initialProduct,
  initialQuery,
  pricingMethods,
}: {
  initialProduct?: InitialProduct;
  initialQuery?: string;
  pricingMethods: Record<number, string>;
}) {
  const router = useRouter();
  const isMobile = useIsMobile();
  const { session, pending, error, optimistic, init, send, retry, commit, patchLocal } = useStudioSession();
  const [tab, setTab] = useState<Tab>("chat");
  const [restored, setRestored] = useState(false);
  const [hasPrev, setHasPrev] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const [visualPing, setVisualPing] = useState(false);
  const [composerFocus, setComposerFocus] = useState(false);
  const composerRef = useRef<ComposerHandle>(null);
  const didInit = useRef(false);

  /* ── bootstrap: handoff (hero) › ?q › ?product › saved session › fresh ──
     Reads browser-only storage once after hydration, hence setState inside the effect. */
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (didInit.current) return;
    didInit.current = true;
    const handoff = readHandoff();
    const saved = loadSession();
    const seed: Partial<ProjectSpec> | undefined = initialProduct
      ? { productId: initialProduct.id, productName: initialProduct.name, categoryId: initialProduct.categoryId, orderRoute: initialProduct.orderRoute }
      : undefined;
    const text = handoff?.text || initialQuery || (initialProduct ? `אני מעוניין ב${initialProduct.name}` : "");
    const intent = !!handoff || !!initialQuery || !!initialProduct;

    if (intent) {
      if (saved) archiveSession(saved);
      init(newSession(seed));
      if (text || handoff?.attachments?.length) send({ text, attachments: handoff?.attachments });
      if (handoff?.voice) setTimeout(() => composerRef.current?.startRecorder(), 400);
      if (initialProduct || initialQuery) router.replace("/studio", { scroll: false });
      track("chat_started", { source: handoff ? "hero" : initialProduct ? "product" : "query" });
    } else if (saved) {
      init(saved);
      setRestored(saved.messages.length > 0);
    } else {
      init(newSession());
    }
    setHasPrev(!!loadSession(PREV_KEY));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const project = useMemo<ProjectSpec | undefined>(
    () => (session ? (optimistic ? { ...session.project, ...optimistic } : session.project) : undefined),
    [session, optimistic],
  );

  /* ── save to /api/projects (summary link, share, approvals) ── */
  const savingRef = useRef(false);
  const save = useCallback(async (): Promise<SavedInfo | null> => {
    if (!session || savingRef.current) return session?.saved ?? null;
    savingRef.current = true;
    const p = session.project;
    try {
      const r = await saveProjectClient(p, session.messages.slice(-200));
      if (!r.ok) return null;
      const info: SavedInfo = { id: r.id, url: r.url, savedAt: new Date().toISOString(), projectUpdatedAt: p.updatedAt };
      track("project_saved", { stage: p.stage, journey: p.journey });
      commit((s) => ({
        ...s,
        saved: info,
        // the server stores an inline PNG snapshot as an upload — keep its URL instead of the heavy data URL
        project:
          r.project.visualizationUrl && s.project.visualizationUrl?.startsWith("data:") ? { ...s.project, visualizationUrl: r.project.visualizationUrl } : s.project,
      }));
      return info;
    } catch {
      return null;
    } finally {
      savingRef.current = false;
    }
  }, [session, commit]);

  // autosave once the project reaches the summary
  useEffect(() => {
    if (!session || pending) return;
    const st = session.project.stage;
    if (st !== "summary" && st !== "quote-requested") return;
    if (session.saved?.projectUpdatedAt === session.project.updatedAt) return;
    const t = setTimeout(() => void save(), 1200);
    return () => clearTimeout(t);
  }, [session, pending, save]);

  /* ── new visualization → nudge the mobile tab ── */
  const lastMsg = session?.messages[session.messages.length - 1];
  useEffect(() => {
    if (lastMsg?.role === "assistant" && lastMsg.ui?.some((b) => b.type === "visualization" || b.type === "variants") && tab !== "visual") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setVisualPing(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastMsg?.id]);

  const showVisual = useCallback(() => {
    if (isMobile) {
      setTab("visual");
      setVisualPing(false);
    } else {
      const el = document.getElementById("studio-visual");
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
      el?.animate?.([{ boxShadow: "0 0 0 0 rgb(255 181 71 / 0.0)" }, { boxShadow: "0 0 0 6px rgb(255 181 71 / 0.25)" }, { boxShadow: "0 0 0 0 rgb(255 181 71 / 0.0)" }], { duration: 1100, easing: "ease-out" });
    }
  }, [isMobile]);

  const makeCtx = useCallback(
    (messageId: string, _blockId: string, latest: boolean): BlockCtx => ({
      messageId,
      latest,
      busy: pending,
      project: project!,
      isMobile,
      saved: session?.saved,
      act: (a: UserAction, extra?: { attachments?: Attachment[] }) => send({ action: a, attachments: extra?.attachments, answerOf: messageId }),
      showVisual,
      save,
    }),
    [pending, project, isMobile, session?.saved, send, showVisual, save],
  );

  const onSend = useCallback(
    (text: string, attachments: Attachment[]) => {
      if (session && !session.messages.some((m) => m.role === "user")) track("chat_started", { source: "studio" });
      const id = send({ text, attachments });
      const url = text ? findUrl(text) : null;
      if (id && url) {
        void scanBrand(url).then((b) => commit((s) => ({ ...s, brands: { ...s.brands, [id]: b } })));
      }
    },
    [send, commit, session],
  );

  const onUseBrand = useCallback(
    (b: BrandScan) => {
      const cs = [...new Set([...(b.themeColor ? [b.themeColor] : []), ...(b.colors ?? [])])];
      if (cs.length < 2 || !project) return;
      send({
        action: {
          blockId: "brand-scan",
          type: "choose",
          patch: { colors: { background: cs[0], foreground: cs[1], accent: cs[2] }, design: { ...(project.design ?? {}), websiteUrl: b.url } },
          label: "השתמשו בצבעי המותג מהאתר",
        },
      });
    },
    [send, project],
  );

  const onEdit = useCallback((a: UserAction) => send({ action: a }), [send]);
  const onRequestQuote = useCallback(() => {
    send({ text: "אני רוצה לקבל הצעת מחיר" });
    if (isMobile) setTab("chat");
  }, [send, isMobile]);

  const startNew = () => {
    if (session) archiveSession(session);
    init(newSession());
    setHasPrev(true);
    setRestored(false);
    setConfirmNew(false);
    setTab("chat");
    setTimeout(() => composerRef.current?.focus(), 50);
  };

  const restorePrev = () => {
    const prev = loadSession(PREV_KEY);
    if (!prev) return;
    if (session) archiveSession(session);
    init(prev);
    setRestored(true);
    setHasPrev(!!loadSession(PREV_KEY));
  };

  const started = !!session && session.messages.length > 0;
  const pricingMethod = project?.productId ? pricingMethods[project.productId] : undefined;

  if (!session || !project) {
    return (
      <div className="flex h-dvh flex-col">
        <StudioHeader started={false} onNew={() => undefined} />
        <div className="flex-1" />
      </div>
    );
  }

  const conversation = (
    <Conversation
      messages={session.messages}
      answers={session.answers}
      brands={session.brands}
      pending={pending}
      error={error}
      restored={restored}
      onRetry={retry}
      onStarter={(t) => onSend(t, [])}
      makeCtx={makeCtx}
      onUseBrand={onUseBrand}
      className="min-h-full"
    />
  );

  const composer = (
    <div onFocus={() => setComposerFocus(true)} onBlur={() => setComposerFocus(false)}>
      <StudioComposer ref={composerRef} busy={pending} suggestions={session.suggestions} isMobile={isMobile} onSend={onSend} />
    </div>
  );

  const transparency = (
    <p className="mt-2 text-center text-[0.6875rem] leading-snug text-steel">
      עוזר AI · כל מפרט נבדק ע״י צוות מאגרית לפני ייצור ·{" "}
      <Link href="/ai-transparency" className="underline decoration-iron underline-offset-2 hover:text-mist">
        איך זה עובד
      </Link>
    </p>
  );

  const prevBar =
    hasPrev && (!started || session.messages.length <= 2) ? (
      <button
        type="button"
        onClick={restorePrev}
        className="flex w-full items-center justify-center gap-2 border-b border-iron/40 bg-night py-2 text-xs text-steel transition-colors hover:text-mist"
      >
        <History className="size-3.5" aria-hidden />
        יש לכם שיחה קודמת — חזרה אליה
      </button>
    ) : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-dvh flex-col overflow-hidden bg-ink">
        <StudioHeader project={project} started={started} onNew={() => setConfirmNew(true)} />
        {prevBar}

        {isMobile ? (
          /* ───────────── mobile: one column + segmented switch ───────────── */
          <>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" id="studio-scroll">
              <div className={cn("px-4 pt-5", tab !== "chat" && "hidden")}>{conversation}</div>
              {tab === "visual" && (
                <div className="flex flex-col gap-5 px-4 pt-5 pb-8">
                  <StageStepper stage={project.stage} />
                  <div>
                    <p className="text-[0.8125rem] text-steel">הדמיה רעיונית</p>
                    <h2 className="mt-0.5 text-lg font-semibold text-chalk">
                      {project.productName || (project.style ? STYLE_LABEL[project.style] : JOURNEY_LABEL[project.journey])}
                    </h2>
                  </div>
                  <div id="studio-visual">
                    <VisualPanel project={project} onPatchLocal={patchLocal} variant="full" />
                  </div>
                  {dims(project) && (
                    <span className="dim-line dim-tick text-aluminium">
                      <span className="num">{dims(project)}</span>
                    </span>
                  )}
                  <button type="button" onClick={() => setTab("chat")} className="self-start text-sm text-amber underline decoration-amber/30 underline-offset-4">
                    חזרה לשיחה כדי לשנות
                  </button>
                </div>
              )}
              {tab === "summary" && (
                <div className="flex flex-col gap-5 px-4 pt-5 pb-8">
                  <StageStepper stage={project.stage} />
                  <section className="rounded-md border border-iron/60 bg-night px-4 py-2">
                    <SpecSheet project={project} onEdit={(a) => { onEdit(a); setTab("chat"); }} busy={pending} />
                  </section>
                  <PricingStatus project={project} pricingMethod={pricingMethod} onRequestQuote={onRequestQuote} busy={pending} />
                  {session.saved && (
                    <Link href={session.saved.url} className="flex items-center justify-between rounded-md border border-iron/60 bg-night p-4 text-sm text-mist">
                      סיכום פרויקט להדפסה ושיתוף
                      <ArrowUpLeft className="size-4" aria-hidden />
                    </Link>
                  )}
                  <HumanStrip project={project} saved={session.saved} />
                </div>
              )}
            </div>
            <div className="shrink-0 border-t border-iron/50 bg-ink/95 px-3 pt-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
              {tab === "chat" && (
                <div className="pb-2">
                  {composer}
                  {!composerFocus && !started && transparency}
                </div>
              )}
              {!(composerFocus && tab === "chat") && (
                <nav aria-label="תצוגות הסטודיו" className="grid grid-cols-3 gap-1 rounded-full border border-iron/60 bg-night p-1">
                  {(
                    [
                      ["chat", "שיחה"],
                      ["visual", "הדמיה"],
                      ["summary", "סיכום"],
                    ] as [Tab, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={tab === id}
                      onClick={() => {
                        setTab(id);
                        if (id === "visual") {
                          setVisualPing(false);
                          track("visualization_viewed", { from: "tab", device: "mobile" });
                        }
                        if (id === "summary") track("summary_viewed", { from: "tab" });
                        document.getElementById("studio-scroll")?.scrollTo({ top: id === "chat" ? 1e6 : 0 });
                      }}
                      className={cn(
                        "relative h-10 rounded-full text-sm transition-colors duration-300",
                        tab === id ? "bg-carbon text-chalk" : "text-steel hover:text-mist",
                      )}
                    >
                      {label}
                      {id === "visual" && visualPing && tab !== "visual" && (
                        <span aria-label="הדמיה חדשה" className="absolute top-2 end-[22%] size-1.5 rounded-full bg-amber shadow-[0_0_8px_rgb(255_181_71/0.9)]" />
                      )}
                    </button>
                  ))}
                </nav>
              )}
            </div>
          </>
        ) : (
          /* ───────────── desktop: conversation (≈40%) + workspace (≈60%) ───────────── */
          <div className="grid min-h-0 flex-1 grid-cols-[minmax(400px,40%)_1fr]">
            <section aria-label="שיחה עם יועץ השילוט" className="flex min-h-0 flex-col border-e border-iron/50 bg-night">
              <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-8 xl:px-10">{conversation}</div>
              <div className="px-5 pt-2 pb-4 xl:px-8">
                {composer}
                {transparency}
              </div>
            </section>
            <section aria-label="סביבת העבודה" className="min-h-0 overflow-y-auto">
              <Workspace
                project={project}
                busy={pending}
                saved={session.saved}
                pricingMethod={pricingMethod}
                onEdit={onEdit}
                onPatchLocal={patchLocal}
                onRequestQuote={onRequestQuote}
              />
            </section>
          </div>
        )}

        {confirmNew && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-ink/70 p-4" role="presentation" onClick={() => setConfirmNew(false)}>
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="new-h"
              aria-describedby="new-d"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.key === "Escape" && setConfirmNew(false)}
              className="w-full max-w-sm rounded-md border border-iron bg-graphite p-6"
            >
              <h2 id="new-h" className="text-lg font-semibold text-chalk">
                להתחיל פרויקט חדש?
              </h2>
              <p id="new-d" className="mt-2 text-sm leading-relaxed text-steel">
                השיחה הנוכחית תישמר בצד, ותוכלו לחזור אליה מהקישור ״שיחה קודמת״.{session.saved ? " הסיכום השמור נשאר זמין בקישור שלו." : ""}
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" autoFocus onClick={() => setConfirmNew(false)} className="h-10 rounded-full border border-iron px-5 text-sm text-mist hover:text-chalk">
                  ביטול
                </button>
                <button type="button" onClick={startNew} className="h-10 rounded-full bg-amber px-5 text-sm font-medium text-ink hover:bg-amber-soft">
                  פרויקט חדש
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
