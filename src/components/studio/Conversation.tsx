"use client";

import { Fragment, useEffect, useLayoutEffect, useRef } from "react";
import { motion } from "motion/react";
import { FileText, Mic, RotateCcw } from "lucide-react";
import { STARTER_PROMPTS, type ChatMessage } from "@/lib/agent/types";
import { cn } from "@/lib/utils";
import { BlockRenderer } from "./blocks/BlockRenderer";
import type { BlockCtx } from "./blocks/types";
import type { BrandScan, StudioError } from "./useStudioSession";
import { BrandCard } from "./BrandCard";

interface Props {
  messages: ChatMessage[];
  answers: Record<string, string>;
  brands: Record<string, BrandScan>;
  pending: boolean;
  error: StudioError;
  restored: boolean;
  onRetry: () => void;
  onStarter: (text: string) => void;
  makeCtx: (messageId: string, blockId: string, latest: boolean) => BlockCtx;
  onUseBrand: (b: BrandScan) => void;
  className?: string;
}

export function Conversation({ messages, answers, brands, pending, error, restored, onRetry, onStarter, makeCtx, onUseBrand, className }: Props) {
  const endRef = useRef<HTMLDivElement>(null);
  const lastAssistantRef = useRef<HTMLDivElement>(null);
  const prevLen = useRef(messages.length);
  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const lastAssistantId = lastAssistant?.id;

  // Scroll: on a new user turn → bottom; on a new assistant turn → its top (long generative blocks stay readable).
  useLayoutEffect(() => {
    const grew = messages.length > prevLen.current;
    const first = prevLen.current === 0;
    prevLen.current = messages.length;
    if (!grew && !pending) return;
    const last = messages[messages.length - 1];
    const smooth = !first && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (last?.role === "assistant" && lastAssistantRef.current && !first) {
      const turn = lastAssistantRef.current;
      turn.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
      // N7: focus sat on the collapsed answer the user acted from (BlockRenderer keeps it there while the advisor
      // thinks). The new turn scrolls it out of view — continue from the new turn instead, so focus stays visible.
      const a = document.activeElement;
      if (a instanceof HTMLElement && !turn.contains(a) && a.matches('[data-block-type][tabindex="-1"]')) turn.focus({ preventScroll: true });
    } else {
      endRef.current?.scrollIntoView({ block: "end", behavior: smooth ? "smooth" : "auto" });
    }
  }, [messages, pending]);

  useEffect(() => {
    if (error) endRef.current?.scrollIntoView({ block: "end" });
  }, [error]);

  if (messages.length === 0 && !pending) return <EmptyState onStarter={onStarter} className={className} />;

  return (
    <div className={cn("flex flex-col gap-7 pb-6", className)}>
      {restored && (
        <p className="flex items-center gap-3 text-xs text-steel">
          <span className="h-px flex-1 bg-iron/60" />
          ממשיכים מאיפה שעצרתם
          <span className="h-px flex-1 bg-iron/60" />
        </p>
      )}
      {messages.map((m, i) => {
        const prev = messages[i - 1];
        const isLast = m.id === lastAssistantId;
        if (m.role === "user")
          return (
            <Fragment key={m.id}>
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col items-end gap-2"
                data-message-role="user"
              >
                {m.attachments?.length ? <AttachmentStrip m={m} /> : null}
                {m.text && (
                  <p dir="auto" className="max-w-[85%] rounded-[18px] rounded-ee-sm bg-carbon px-4 py-2.5 text-[0.9375rem] leading-relaxed whitespace-pre-wrap text-chalk">
                    {m.text}
                  </p>
                )}
              </motion.div>
              {brands[m.id] && <BrandCard brand={brands[m.id]} onUse={onUseBrand} />}
            </Fragment>
          );
        return (
          <div
            key={m.id}
            ref={isLast ? lastAssistantRef : undefined}
            tabIndex={isLast ? -1 : undefined}
            className="scroll-mt-4 rounded-sm outline-none focus-visible:ring-1 focus-visible:ring-amber/50 focus-visible:ring-offset-4 focus-visible:ring-offset-night"
            data-message-role="assistant"
          >
            {prev?.role !== "assistant" && (
              <p className="mb-2 flex items-center gap-2 text-xs text-steel">
                <span aria-hidden className="size-1.5 rounded-full bg-amber shadow-[0_0_8px_rgb(255_181_71/0.8)]" />
                יועץ השילוט · AI
              </p>
            )}
            {m.text && <RichText text={m.text} />}
            {m.ui?.length ? (
              <div className="mt-4 flex flex-col gap-5">
                {m.ui.map((b) => (
                  <BlockRenderer key={b.id} block={b} ctx={{ ...makeCtx(m.id, b.id, isLast), answered: answers[`${m.id}:${b.id}`] }} />
                ))}
              </div>
            ) : null}
          </div>
        );
      })}

      {pending && <Thinking />}

      {error && !pending && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-md border border-amber/30 bg-graphite px-4 py-3 text-sm">
          <span className="text-mist">{error.message}</span>
          {error.kind !== "rate" && (
            <button type="button" onClick={onRetry} className="inline-flex items-center gap-1.5 text-amber hover:text-amber-soft">
              <RotateCcw className="size-3.5" aria-hidden />
              ניסיון חוזר
            </button>
          )}
        </div>
      )}

      {/* the polite live region lives at the Studio root (never inside a hidden mobile tab) — see Studio.tsx */}
      <div ref={endRef} />
    </div>
  );
}

function Thinking() {
  return (
    <div className="flex items-center gap-3 text-sm text-steel" aria-hidden data-testid="assistant-thinking">
      <span className="relative grid size-3 place-items-center">
        <span className="absolute size-3 animate-ping rounded-full bg-amber/40 motion-reduce:hidden" />
        <span className="size-1.5 rounded-full bg-amber shadow-[0_0_10px_rgb(255_181_71/0.9)]" />
      </span>
      <span className="animate-pulse motion-reduce:animate-none">חושב על זה…</span>
    </div>
  );
}

function AttachmentStrip({ m }: { m: ChatMessage }) {
  return (
    <ul className="flex max-w-[85%] flex-wrap justify-end gap-2">
      {m.attachments!.map((a) => (
        <li key={a.id}>
          {a.mime.startsWith("image/") && a.mime !== "image/svg+xml" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={a.url} alt={a.name} className="h-28 w-auto max-w-[220px] rounded-md object-cover ring-1 ring-iron" loading="lazy" />
          ) : (
            <span className="flex items-center gap-2 rounded-md border border-iron bg-graphite px-3 py-2 text-xs text-mist">
              {a.kind === "voice-note" ? <Mic className="size-4 text-amber" aria-hidden /> : <FileText className="size-4" aria-hidden />}
              {a.kind === "voice-note" ? "ההקלטה צורפה — הצוות יאזין לה" : a.name}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Tiny, safe formatter: paragraphs, "- " bullets and **bold**. No HTML injection. */
export function RichText({ text, className }: { text: string; className?: string }) {
  const paras = text.split(/\n{2,}/);
  return (
    <div dir="auto" className={cn("flex flex-col gap-2.5 text-[0.9875rem] leading-[1.7] text-mist", className)}>
      {paras.map((p, i) => {
        const lines = p.split("\n");
        if (lines.every((l) => /^\s*[-•]\s+/.test(l)))
          return (
            <ul key={i} className="flex flex-col gap-1">
              {lines.map((l, j) => (
                <li key={j} className="flex gap-2">
                  <span aria-hidden className="mt-[0.7em] size-1 shrink-0 rounded-full bg-steel" />
                  <span>{bold(l.replace(/^\s*[-•]\s+/, ""))}</span>
                </li>
              ))}
            </ul>
          );
        return (
          <p key={i} className="whitespace-pre-wrap">
            {bold(p)}
          </p>
        );
      })}
    </div>
  );
}
function bold(s: string) {
  return s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={i} className="font-semibold text-chalk">
        {widthFirst(part.slice(2, -2))}
      </strong>
    ) : (
      <Fragment key={i}>{widthFirst(part)}</Fragment>
    ),
  );
}

/** "400×80" / "400 x 80" inside Hebrew text: an un-isolated pair renders right-to-left ("80×400"). Wrap each pair
 *  in an LTR-isolated .num span so the width always reads first, whatever the engine sent (M5). */
const DIM_PAIR = /(\d+(?:[.,]\d+)?\s?[×xX]\s?\d+(?:[.,]\d+)?)/g;
function widthFirst(s: string) {
  if (!/\d\s?[×xX]\s?\d/.test(s)) return s;
  return s.split(DIM_PAIR).map((part, i) =>
    i % 2 === 1 ? (
      <span key={i} className="num">
        {part}
      </span>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

/** Hebrew eyebrow of the advisor — "Magarit Studio" stays the product name (normal case), never a shouted Latin label. */
export function AdvisorEyebrow({ className }: { className?: string }) {
  return (
    <p className={cn("flex items-center gap-2 text-[0.8125rem] text-steel", className)}>
      <span aria-hidden className="size-1.5 rounded-full bg-amber shadow-[0_0_8px_rgb(255_181_71/0.8)]" />
      יועץ השילוט של מאגרית · AI
    </p>
  );
}

export function StarterChips({ onStarter, className }: { onStarter: (t: string) => void; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-2", className)} aria-label="התחלות מוכנות">
      {STARTER_PROMPTS.map((p) => (
        <li key={p}>
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => onStarter(p)}
            className="min-h-10 rounded-full border border-iron/80 px-4 py-2 text-sm text-aluminium transition-colors duration-300 [touch-action:manipulation] hover:border-amber/50 hover:text-chalk"
          >
            {p}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Desktop pre-conversation stage: the lit headline above a centred composer (Studio renders composer + chips). */
export function StageIntro({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col items-center text-center", className)}>
      <AdvisorEyebrow />
      {/* h2: the page's single h1 is server-rendered in app/studio/page.tsx (SEO: present without JS) */}
      <h2 className="mt-5 text-[clamp(2.4rem,1.6rem+2.4vw,3.6rem)] leading-[1.04] font-[800] tracking-[-0.035em] text-chalk">
        איזה שלט תרצו <span className="lit">ליצור היום?</span>
      </h2>
      <p className="mt-5 max-w-[34rem] text-[1rem] leading-relaxed text-steel">
        ספרו במילים שלכם, צרפו תמונה של החזית או לוגו — ונבנה יחד מפרט, הדמיה רעיונית ובקשה להצעת מחיר. בלי הרשמה.
      </p>
    </div>
  );
}

function EmptyState({ onStarter, className }: { onStarter: (t: string) => void; className?: string }) {
  return (
    <div className={cn("flex min-h-full flex-col justify-end pb-6 lg:justify-center", className)}>
      <AdvisorEyebrow />
      {/* h2: the page's single h1 is server-rendered in app/studio/page.tsx (SEO: present without JS) */}
      <h2 className="mt-3 text-[clamp(1.9rem,1.4rem+1.6vw,2.6rem)] leading-[1.08] font-[800] tracking-[-0.03em] text-chalk">
        איזה שלט תרצו
        <br />
        <span className="lit">ליצור היום?</span>
      </h2>
      <p className="mt-4 max-w-md text-[0.9375rem] leading-relaxed text-steel">
        ספרו במילים שלכם, צרפו תמונה של החזית או לוגו — ונבנה יחד מפרט, הדמיה ובקשה להצעת מחיר. בלי הרשמה.
      </p>
      <StarterChips onStarter={onStarter} className="mt-7" />
    </div>
  );
}
