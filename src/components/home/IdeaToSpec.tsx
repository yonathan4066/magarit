"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { studioHref } from "@/lib/catalog";
import s from "./IdeaToSpec.module.css";

const PROMPT = "4 שלטי חניון 1×1 מ׳ מפח, עם ׳יציאה׳ וחץ שמאלה";

type Phase = "idle" | "typing" | "spec" | "done";

const spec: { k: string; v: React.ReactNode; note?: string }[] = [
  { k: "מוצר", v: "שלט חניון / הכוונה" },
  { k: "כמות", v: <><span className="num">4</span> יחידות זהות</> },
  { k: "מידה", v: <><span className="num">100 × 100</span>{"\u00a0"}ס״מ</> },
  { k: "כיתוב", v: "״יציאה״ וחץ שמאלה" },
  {
    k: "חומר מומלץ",
    v: <>אלוקובונד <span className="num">3</span> מ״מ במקום פח</>,
    note: "לא מחליד, קל יותר להתקנה ונראה נקי יותר.",
  },
  { k: "שאלות פתוחות", v: "חורי עיגון? מחזיר אור?" },
  { k: "הצעת מחיר", v: "נבדקת ומתומחרת ע״י צוות מאגרית" },
];

/** Idea → structured, manufacturable spec. A recorded demo, clearly labelled as such. */
export function IdeaToSpec() {
  const root = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>("done");
  const [typed, setTyped] = useState(PROMPT.length);
  const timers = useRef<number[]>([]);

  const play = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setTyped(0);
    setPhase("typing");
    const chars = [...PROMPT];
    chars.forEach((_, i) => {
      timers.current.push(window.setTimeout(() => setTyped(i + 1), 220 + i * 38));
    });
    const end = 220 + chars.length * 38;
    timers.current.push(window.setTimeout(() => setPhase("spec"), end + 380));
    timers.current.push(window.setTimeout(() => setPhase("done"), end + 1900));
  };
  const playRef = useRef(play);
  useEffect(() => {
    playRef.current = play;
  });

  useEffect(() => {
    const el = root.current;
    if (!el || !("IntersectionObserver" in window)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let armed = false;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!armed) {
          armed = true;
          // already on screen (deep link / reload mid-page): keep the finished state
          if (e.isIntersecting && e.intersectionRatio > 0.05) {
            io.disconnect();
            return;
          }
          setTyped(0);
          setPhase("idle");
          return;
        }
        if (e.isIntersecting && e.intersectionRatio >= 0.35) {
          io.disconnect();
          playRef.current();
        }
      },
      { threshold: [0, 0.05, 0.35] },
    );
    io.observe(el);
    const t = timers.current;
    return () => {
      io.disconnect();
      t.forEach(clearTimeout);
    };
  }, []);

  const text = [...PROMPT].slice(0, typed).join("");

  return (
    <div ref={root} className={s.root} data-phase={phase}>
      <div className={`${s.device} p-4 sm:p-6 md:p-10`}>
        <div className="flex items-center justify-between gap-4 text-xs text-steel">
          <span className="flex items-center gap-2">
            <span aria-hidden className="size-1.5 rounded-full bg-amber shadow-[0_0_8px_var(--color-amber)]" />
            Magarit Studio
          </span>
          <span className="rounded-xs border border-white/15 px-2 py-0.5 text-aluminium">הדגמה</span>
        </div>

        <p className={`${s.prompt} mt-5 flex items-center px-5 py-3 text-[1.05rem] leading-snug md:text-lead`}>
          <span className="sr-only">הלקוח כותב: </span>
          <span aria-hidden={phase !== "done"}>
            {phase === "done" ? PROMPT : text}
            <span aria-hidden className={s.caret} />
          </span>
          {phase !== "done" ? <span className="sr-only">{PROMPT}</span> : null}
        </p>

        <div className="mt-8 grid items-center gap-10 md:mt-10 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:gap-14">
          {/* drawing */}
          <figure className={`${s.reveal} mx-auto w-full max-w-[22rem]`} style={{ ["--i" as string]: 0 }}>
            <div className="grid grid-cols-[1fr_2.25rem] grid-rows-[2.25rem_1fr] gap-0">
              <div className="col-start-1 row-start-1 flex items-center gap-2 pe-1 text-xs text-aluminium">
                <span className={`${s.dimH} flex flex-1 items-center gap-2`}>
                  <span aria-hidden className="h-2.5 w-px bg-current" />
                  <span aria-hidden className="h-px flex-1 bg-current opacity-60" />
                  <span className="whitespace-nowrap">
                    <span className="num">100</span>{"\u00a0"}ס״מ
                  </span>
                  <span aria-hidden className="h-px flex-1 bg-current opacity-60" />
                  <span aria-hidden className="h-2.5 w-px bg-current" />
                </span>
              </div>
              <div className={`${s.stack} col-start-1 row-start-2 aspect-square`}>
                <span aria-hidden className={s.ghost} style={{ translate: "-18px -18px", opacity: 0.35 }} />
                <span aria-hidden className={s.ghost} style={{ translate: "-12px -12px", opacity: 0.55 }} />
                <span aria-hidden className={s.ghost} style={{ translate: "-6px -6px", opacity: 0.8 }} />
                <ParkingSign />
              </div>
              <div className="col-start-2 row-start-2 flex flex-col items-center gap-2 text-xs text-aluminium">
                <span className={`${s.dimV} flex flex-1 flex-col items-center gap-2`}>
                  <span aria-hidden className="h-px w-2.5 bg-current" />
                  <span aria-hidden className="w-px flex-1 bg-current opacity-60" />
                  <span className="whitespace-nowrap [writing-mode:vertical-rl]">
                    <span className="num">100</span>{"\u00a0"}ס״מ
                  </span>
                  <span aria-hidden className="w-px flex-1 bg-current opacity-60" />
                  <span aria-hidden className="h-px w-2.5 bg-current" />
                </span>
              </div>
            </div>
            <figcaption className="mt-4 flex items-center justify-between text-xs text-steel">
              <span>
                <span className="num">×4</span> יחידות
              </span>
              <span>המחשה</span>
            </figcaption>
          </figure>

          {/* spec */}
          <dl className="text-[0.98rem]">
            {spec.map((row, i) => (
              <div
                key={row.k}
                className={`${s.reveal} grid grid-cols-[7.5rem_1fr] gap-4 border-t border-white/10 py-3.5 md:grid-cols-[9rem_1fr]`}
                style={{ ["--i" as string]: i + 1 }}
              >
                <dt className="text-steel">{row.k}</dt>
                <dd className={i === spec.length - 1 ? "text-amber-soft" : "text-chalk"}>
                  {row.v}
                  {row.note ? <span className="mt-1 block text-sm text-aluminium">{row.note}</span> : null}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-white/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-[30rem] text-sm leading-relaxed text-aluminium">
            יועץ השילוט (AI) ממליץ ושואל רק את מה שחסר. צוות מאגרית בודק כל מפרט לפני ייצור.
          </p>
          <button
            type="button"
            onClick={() => play()}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-pill border border-white/15 px-4 text-sm text-chalk transition-colors hover:border-white/40 sm:self-auto"
          >
            <span aria-hidden>↻</span>
            הפעלה חוזרת
          </button>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Link
          href="/studio"
          className="inline-flex min-h-12 items-center rounded-pill bg-ink px-6 font-medium text-chalk transition-colors hover:bg-graphite"
        >
          התחילו שיחה בסטודיו
        </Link>
        <Link
          href={studioHref(undefined, PROMPT)}
          className="inline-flex min-h-12 items-center rounded-pill border border-ink/20 px-6 font-medium transition-colors hover:border-ink/50"
        >
          נסו עם המשפט הזה
        </Link>
      </div>
    </div>
  );
}

function ParkingSign() {
  return (
    <svg viewBox="0 0 200 200" className="relative block size-full" role="img" aria-label="המחשת שלט חניון: יציאה וחץ שמאלה">
      <rect x="0.5" y="0.5" width="199" height="199" rx="4" fill="#f6f5f2" />
      <rect x="9" y="9" width="182" height="182" rx="2" fill="none" stroke="#1b1b1e" strokeWidth="3" />
      <text
        x="100"
        y="84"
        textAnchor="middle"
        direction="rtl"
        fontFamily="Heebo, sans-serif"
        fontWeight={850}
        fontSize="50"
        letterSpacing="-1"
        fill="#1b1b1e"
      >
        יציאה
      </text>
      <path d="M150 136 H64 M88 110 L60 136 L88 162" fill="none" stroke="#1b1b1e" strokeWidth="13" strokeLinecap="square" />
      {[
        [20, 20],
        [180, 20],
        [20, 180],
        [180, 180],
      ].map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="3.2" fill="none" stroke="#8b8e95" strokeDasharray="2 2" />
      ))}
    </svg>
  );
}
