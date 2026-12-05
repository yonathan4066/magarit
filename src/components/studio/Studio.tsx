"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from "motion/react";
import { ArrowUpLeft, History } from "lucide-react";
import type { Attachment, ChatMessage, OrderRoute, ProjectSpec, UIBlock, UserAction } from "@/lib/agent/types";
import { cn } from "@/lib/utils";
import { readHandoff, track, uploadFile } from "@/components/composer/client-lib";
import { saveProjectClient } from "@/components/forms/project-client";
import { ConsentSlot } from "@/components/consent/ConsentSlot";
import { AdvisorEyebrow, Conversation, StageIntro, StarterChips } from "./Conversation";
import { StudioComposer, type ComposerHandle } from "./StudioComposer";
import { StudioHeader } from "./StudioHeader";
import { HumanStrip, PricingStatus, StageStepper, VisualPanel, Workspace } from "./Workspace";
import { SpecSheet } from "./SpecSheet";
import { scanBrand } from "./BrandCard";
import { projectTitle } from "./labels";
import type { BlockCtx } from "./blocks/types";
import { DEMO_MARK } from "./blocks/InfoBlocks";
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

/**
 * The on-screen keyboard is "really open" when the visual viewport is well below the tallest height seen
 * at this width (works with interactive-widget=resizes-content and on iOS). Focus alone is not enough:
 * a focused textarea without a keyboard (hardware keyboard, emulators) must not hide the tab bar.
 */
function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    let width = vv.width;
    let tallest = vv.height;
    const check = () => {
      if (Math.abs(vv.width - width) > 2) {
        width = vv.width;
        tallest = vv.height;
      }
      tallest = Math.max(tallest, vv.height);
      setOpen(vv.height < tallest * 0.78);
    };
    vv.addEventListener("resize", check);
    return () => vv.removeEventListener("resize", check);
  }, []);
  return open;
}

export const QUOTE_CHIP = "לשלוח בקשה להצעת מחיר";

/** The live (unsent) quote form in the chat, if any. */
function liveQuoteInput(): HTMLInputElement | null {
  const forms = document.querySelectorAll<HTMLElement>('section[data-block-type="quote-form"][data-answered="false"]');
  return forms[forms.length - 1]?.querySelector<HTMLInputElement>('input[name="name"]') ?? null;
}

const VISUAL_BLOCKS = new Set<UIBlock["type"]>(["visualization", "variants", "summary", "quote-form"]);

/** Quick replies that only repeat a button of the live block above them are noise — drop them. */
function dedupeSuggestions(suggestions: string[], last: ChatMessage | undefined, answers: Record<string, string>): string[] {
  if (!last || last.role !== "assistant" || !last.ui?.length) return suggestions;
  const live = last.ui.filter((b) => !answers[`${last.id}:${b.id}`]);
  const labels = new Set<string>();
  let optionalUpload = false;
  for (const b of live) {
    if (b.type === "choices" || b.type === "material-picker") b.options.forEach((o) => labels.add(o.label.trim()));
    if (b.type === "recommendation") {
      labels.add(b.accept.label.trim());
      labels.add((b.decline?.label || "לא, תודה").trim());
    }
    if (b.type === "upload-request" && b.optional) optionalUpload = true;
  }
  return suggestions.filter((s) => !labels.has(s.trim()) && !(optionalUpload && /^אין לי/.test(s.trim())));
}

/** A13: what the screen reader hears after a turn — the gist, plus what is waiting below. */
function announcement(m: ChatMessage | undefined): string {
  if (!m || m.role !== "assistant") return "";
  const text = (m.text ?? "").replace(/\*\*/g, "").trim();
  const first = text.split(/(?<=[.!?])\s|\n/)[0] ?? "";
  const parts: string[] = [first.length < text.length ? `${first} · ההודעה המלאה בשיחה` : first];
  for (const b of m.ui ?? []) {
    if (b.type === "choices" || b.type === "material-picker") parts.push(`${b.options.length} אפשרויות לבחירה למטה`);
    else if (b.type === "variants") parts.push("חלופות עיצוב לבחירה למטה");
    else if (b.type === "dimensions") parts.push("שדות מידות ממתינים למטה");
    else if (b.type === "quantity") parts.push("בחירת כמות ממתינה למטה");
    else if (b.type === "text-content") parts.push("שדה טקסט לשלט ממתין למטה");
    else if (b.type === "color-picker") parts.push("בחירת צבעים ממתינה למטה");
    else if (b.type === "upload-request") parts.push("אפשר לצרף קובץ למטה");
    else if (b.type === "recommendation") parts.push("המלצה לאישור למטה");
    else if (b.type === "visualization") parts.push("ההדמיה עודכנה");
    else if (b.type === "summary") parts.push("סיכום הפרויקט מוכן");
    else if (b.type === "quote-form") parts.push("טופס בקשת הצעת מחיר ממתין למטה");
    else if (b.type === "handoff") parts.push("אפשרות לשיחה עם נציג");
  }
  return parts.filter(Boolean).join(". ");
}

/** What the visualizer draws — a change while the user is on another tab earns the dot badge. */
function visualSignature(p: ProjectSpec) {
  return JSON.stringify([p.style, p.text, p.subtext, p.arrow, p.widthCm, p.heightCm, p.material, p.lighting, p.colors, p.variant, p.productId, p.attachments.length]);
}

const LAYOUT_T = { layout: { duration: 0.7, ease: [0.16, 1, 0.3, 1] as const } };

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
  const keyboardOpen = useKeyboardOpen();
  const composerRef = useRef<ComposerHandle>(null);
  const newRef = useRef<HTMLButtonElement>(null);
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

  /* ── the visual changed while the user is elsewhere → dot badge on the mobile "הדמיה" tab ── */
  const lastMsg = session?.messages[session.messages.length - 1];
  const sig = session ? visualSignature(session.project) : "";
  const prevSig = useRef(sig);
  useEffect(() => {
    if (sig === prevSig.current) return;
    const hadVisual = prevSig.current !== "";
    prevSig.current = sig;
    if (hadVisual && tab !== "visual" && session?.messages.length) {
      setVisualPing(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);


  const showVisual = useCallback(() => {
    if (isMobile) {
      setTab("visual");
      setVisualPing(false);
      // N6: the card that was activated unmounts with the chat tab — continue from the visual, never from <body>
      requestAnimationFrame(() => document.getElementById("studio-visual")?.focus());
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
      transcript: session?.messages ?? [],
      isMobile,
      saved: session?.saved,
      act: (a: UserAction, extra?: { attachments?: Attachment[] }) => send({ action: a, attachments: extra?.attachments, answerOf: messageId }),
      showVisual,
      save,
    }),
    [pending, project, isMobile, session?.saved, session?.messages, send, showVisual, save],
  );

  /** A live quote form is already on screen → bring it to the user instead of asking the advisor again. */
  const focusQuoteForm = useCallback(() => {
    const input = liveQuoteInput();
    if (!input) return false;
    if (isMobile) setTab("chat");
    requestAnimationFrame(() => {
      const target = liveQuoteInput() ?? input;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.closest("section")?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
      target.focus({ preventScroll: true });
    });
    track("quote_form_viewed", { where: "chip-focus" });
    return true;
  }, [isMobile]);

  /** returns true when handled on the client — the composer then must not pull focus back to itself (M4) */
  const onSend = useCallback(
    (text: string, attachments: Attachment[]): boolean => {
      if (text.trim() === QUOTE_CHIP && !attachments.length && focusQuoteForm()) return true;
      if (session && !session.messages.some((m) => m.role === "user")) track("chat_started", { source: "studio" });
      const id = send({ text, attachments });
      const url = text ? findUrl(text) : null;
      if (id && url) {
        void scanBrand(url).then((b) => commit((s) => ({ ...s, brands: { ...s.brands, [id]: b } })));
      }
      return false;
    },
    [send, commit, session, focusQuoteForm],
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

  /** m4: "החלפת קובץ" in the visualizer — upload the new print file and send it as a chat turn (the same flow as a
   *  file attached in the conversation). The newest design file is the one the visual shows. */
  const onReplaceFile = useCallback(
    async (file: File): Promise<string | null> => {
      if (pending) return "היועץ עונה כרגע — נסו שוב בעוד רגע.";
      const r = await uploadFile(file, "design-file");
      if (!r.ok) {
        track("upload_failed", { kind: "design-file" });
        return r.error;
      }
      track("file_uploaded", { kind: "design-file", mime: file.type || "unknown", where: "visualizer" });
      send({ attachments: [r.attachment] });
      return null;
    },
    [pending, send],
  );
  const onRequestQuote = useCallback(() => {
    if (focusQuoteForm()) return;
    send({ text: "אני רוצה לקבל הצעת מחיר" });
    if (isMobile) setTab("chat");
  }, [send, isMobile, focusQuoteForm]);

  const startNew = () => {
    if (session) archiveSession(session);
    init(newSession());
    setHasPrev(true);
    setRestored(false);
    setConfirmNew(false);
    setTab("chat");
    setVisualPing(false);
    setTimeout(() => composerRef.current?.focus(), 50);
  };
  const cancelNew = () => {
    setConfirmNew(false);
    requestAnimationFrame(() => newRef.current?.focus());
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
  const transcriptBlocks = session?.messages.flatMap((m) => m.ui ?? []) ?? [];
  /** desktop: the workspace earns its place with the first real spec or visual */
  const split =
    started &&
    !!project &&
    (project.journey !== "general" || !!project.style || !!project.text || !!project.productId || transcriptBlocks.some((b) => VISUAL_BLOCKS.has(b.type)));
  const chatHasHandoff = transcriptBlocks.some((b) => b.type === "handoff");
  /** a quote request stored in demo mode (nobody notified) — the workspace must not say "received" */
  const quoteDemo = !!session && Object.values(session.answers).some((a) => a.includes(DEMO_MARK));
  const suggestions = useMemo(
    () => (session ? dedupeSuggestions(session.suggestions, lastMsg, session.answers) : []),
    [session, lastMsg],
  );
  const lastAssistant = session ? [...session.messages].reverse().find((m) => m.role === "assistant") : undefined;
  const live = pending ? "היועץ מקליד…" : announcement(lastAssistant);

  if (!session || !project) {
    return (
      <div className="flex h-dvh flex-col bg-ink">
        <StudioHeader started={false} onNew={() => undefined} />
        {/* Server-rendered first paint (the LCP element) with the same copy as the interactive stage. The session
            lives in localStorage, so the interactive studio mounts on the client and replaces this shell. */}
        <div aria-hidden className="flex min-h-0 flex-1 flex-col justify-end px-4 pb-44 lg:items-center lg:justify-center lg:px-6 lg:pb-[16vh]">
          <div className="lg:hidden">
            <AdvisorEyebrow />
            <p className="mt-3 text-[clamp(1.9rem,1.4rem+1.6vw,2.6rem)] leading-[1.08] font-[800] tracking-[-0.03em] text-chalk">
              איזה שלט תרצו
              <br />
              <span className="lit">ליצור היום?</span>
            </p>
          </div>
          <StageIntro className="hidden lg:flex" />
        </div>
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
    <StudioComposer
      ref={composerRef}
      busy={pending}
      suggestions={suggestions}
      isMobile={isMobile}
      keyboardOpen={keyboardOpen}
      onSend={onSend}
      hero={!isMobile && !started}
    />
  );

  const transparency = (
    <p className="mt-2 text-center text-[0.75rem] leading-snug text-steel">
      עוזר AI · כל מפרט נבדק ע״י צוות מאגרית לפני ייצור ·{" "}
      <Link href="/ai-transparency" className="underline decoration-iron underline-offset-2 hover:text-mist">
        איך זה עובד
      </Link>
    </p>
  );
  const hideNav = keyboardOpen && tab === "chat";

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
        <StudioHeader project={project} started={started} onNew={() => setConfirmNew(true)} newRef={newRef} />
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
                    <h2 className="mt-0.5 text-lg font-semibold text-chalk">{projectTitle(project)}</h2>
                  </div>
                  <section id="studio-visual" aria-label="הדמיה" tabIndex={-1} className="scroll-mt-4 outline-none focus-visible:ring-1 focus-visible:ring-amber/60">
                    <VisualPanel project={project} onPatchLocal={patchLocal} onReplaceFile={onReplaceFile} variant="full" />
                  </section>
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
                  <PricingStatus project={project} pricingMethod={pricingMethod} onRequestQuote={onRequestQuote} busy={pending} demo={quoteDemo} />
                  {session.saved && (
                    <Link href={session.saved.url} className="flex items-center justify-between rounded-md border border-iron/60 bg-night p-4 text-sm text-mist">
                      סיכום פרויקט להדפסה ושיתוף
                      <ArrowUpLeft className="size-4" aria-hidden />
                    </Link>
                  )}
                  {(!chatHasHandoff || quoteDemo) && <HumanStrip project={project} saved={session.saved} />}
                </div>
              )}
            </div>
            <div className="shrink-0 border-t border-iron/50 bg-ink/95 px-3 pt-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
              <ConsentSlot />
              {tab === "chat" && (
                <div className="pb-2">
                  {composer}
                  {!keyboardOpen && !started && transparency}
                </div>
              )}
              {!hideNav && (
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
                      data-testid={`tab-${id}`}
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
                        <>
                          <span aria-hidden className="absolute top-2 end-[22%] size-2 rounded-full bg-amber shadow-[0_0_8px_rgb(255_181_71/0.9)]" />
                          <span className="sr-only"> (עודכנה)</span>
                        </>
                      )}
                    </button>
                  ))}
                </nav>
              )}
            </div>
          </>
        ) : (
          /* ───────────── desktop: a centred night stage → conversation (≈40%) + workspace (≈60%) ─────────────
             The composer and the conversation keep their place in the tree, so `layout` glides them from the
             centred stage into the split; MotionConfig reducedMotion="user" turns the glide off. */
          <LayoutGroup>
            <div className="flex min-h-0 flex-1">
              <motion.section
                layout
                transition={LAYOUT_T}
                aria-label="שיחה עם יועץ השילוט"
                className={cn("flex min-h-0 flex-col bg-night", split ? "w-[40%] min-w-[400px] shrink-0 border-e border-iron/50" : "w-full")}
              >
                <motion.div layout="position" layoutScroll transition={LAYOUT_T} className={cn("min-h-0 flex-1 overflow-y-auto px-6 xl:px-10", started ? "pt-8" : "pt-10")}>
                  <div className={cn("mx-auto flex min-h-full w-full flex-col", !split && "max-w-[680px]")}>
                    {started ? conversation : <StageIntro className="mt-auto pb-9" />}
                  </div>
                </motion.div>
                <motion.div layout="position" transition={LAYOUT_T} className="px-5 pt-2 pb-4 xl:px-8">
                  <div className={cn("mx-auto w-full", !split && "max-w-[680px]")}>
                    <ConsentSlot />
                    {composer}
                    {!started && <StarterChips onStarter={(t) => onSend(t, [])} className="mt-5 justify-center" />}
                    <div className={cn(!started && "mt-4")}>{transparency}</div>
                  </div>
                </motion.div>
                {!started && <div aria-hidden className="flex-[0.85]" />}
              </motion.section>
              <AnimatePresence initial={false}>
                {split && (
                  <motion.section
                    key="workspace"
                    aria-label="סביבת העבודה"
                    initial={{ opacity: 0, x: -32 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.12 }}
                    className="min-h-0 min-w-0 flex-1 overflow-y-auto"
                  >
                    <Workspace
                      project={project}
                      busy={pending}
                      saved={session.saved}
                      pricingMethod={pricingMethod}
                      onEdit={onEdit}
                      onPatchLocal={patchLocal}
                      onRequestQuote={onRequestQuote}
                      onReplaceFile={onReplaceFile}
                      chatHasHandoff={chatHasHandoff}
                      quoteDemo={quoteDemo}
                    />
                  </motion.section>
                )}
              </AnimatePresence>
            </div>
          </LayoutGroup>
        )}

        {/* A13: one polite live region at the root — never inside a hidden mobile tab */}
        <div aria-live="polite" aria-atomic="true" className="sr-only">
          {live}
        </div>

        {confirmNew && <ConfirmNewDialog savedNote={!!session.saved} onCancel={cancelNew} onConfirm={startNew} />}
      </div>
    </MotionConfig>
  );
}

/** A2: a real modal — native <dialog> (focus trap, Escape, inert page), focus back to the trigger on cancel. */
function ConfirmNewDialog({ savedNote, onCancel, onConfirm }: { savedNote: boolean; onCancel: () => void; onConfirm: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      dir="rtl"
      role="alertdialog"
      aria-labelledby="new-h"
      aria-describedby="new-d"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => e.target === e.currentTarget && onCancel()}
      className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-md border border-iron bg-graphite p-0 text-chalk backdrop:bg-ink/70"
    >
      <div className="p-6">
        <h2 id="new-h" className="text-lg font-semibold text-chalk">
          להתחיל פרויקט חדש?
        </h2>
        <p id="new-d" className="mt-2 text-sm leading-relaxed text-steel">
          השיחה הנוכחית תישמר בצד, ותוכלו לחזור אליה מהקישור ״שיחה קודמת״.{savedNote ? " הסיכום השמור נשאר זמין בקישור שלו." : ""}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" autoFocus onClick={onCancel} className="h-10 rounded-full border border-iron px-5 text-sm text-mist hover:text-chalk">
            ביטול
          </button>
          <button type="button" onClick={onConfirm} className="h-10 rounded-full bg-amber px-5 text-sm font-medium text-ink hover:bg-amber-soft">
            פרויקט חדש
          </button>
        </div>
      </div>
    </dialog>
  );
}
