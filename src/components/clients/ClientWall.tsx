"use client";

import Link from "next/link";
import { useEffect, useRef, type CSSProperties, type PointerEvent } from "react";
import { clientLogos, clients } from "@/lib/site";
import s from "./ClientWall.module.css";

/**
 * Client wall — the real client logos drawn like an architectural elevation sheet (D-039).
 *
 * Each logo rests in graphite; on hover (or, on touch screens, as it scrolls into view) the brand colour
 * fills it from the bottom up behind a scanning light line, a soft backlight warms up behind it, the corner
 * registration marks open and a dimension line draws under the name. A spotlight follows the pointer across
 * the sheet and reveals the drafting grid. Pure CSS animation; JS only tracks the pointer and the viewport.
 *
 * Optical sizing: logos range from 0.6:1 (Bezeq) to 5.8:1 (Roladin). Sizing them to an equal area
 * (w·h ≈ AREA) instead of an equal height keeps their visual weight even.
 *
 * 17 clients + one closing tile ("the next project") = 18, which fills 2, 3 and 6 columns without a ragged row.
 */
const AREA = 7000; // px², at --k = 1
const MAX_W = 200;
const MIN_H = 34;
const MAX_H = 88;

function box(ratio: number) {
  let h = Math.sqrt(AREA / ratio);
  let w = h * ratio;
  if (h < MIN_H) {
    h = MIN_H;
    w = h * ratio;
  }
  if (h > MAX_H) {
    h = MAX_H;
    w = h * ratio;
  }
  if (w > MAX_W) {
    w = MAX_W;
    h = w / ratio;
  }
  return { w: Math.round(w), h: Math.round(h) };
}

type Vars = CSSProperties & Record<`--${string}`, string | number>;

export function ClientWall({ className = "" }: { className?: string }) {
  const wallRef = useRef<HTMLDivElement>(null);

  // touch screens have no hover: light each tile once as it comes into view, one after another
  useEffect(() => {
    const wall = wallRef.current;
    if (!wall || !window.matchMedia("(hover: none)").matches) return;
    const tiles = Array.from(wall.querySelectorAll<HTMLElement>("[data-tile]"));
    const list = wall.querySelector("ul");
    const cols = list ? Math.max(1, getComputedStyle(list).gridTemplateColumns.split(" ").length) : 2;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const el = e.target as HTMLElement;
          const i = Number(el.dataset.index ?? 0);
          window.setTimeout(() => el.setAttribute("data-lit", ""), (i % cols) * 140);
          io.unobserve(el);
        }
      },
      { threshold: 0.6 },
    );
    tiles.forEach((t) => io.observe(t));
    return () => io.disconnect();
  }, []);

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const el = wallRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--my", `${e.clientY - r.top}px`);
    el.dataset.pointer = "";
  };
  const onLeave = () => {
    if (wallRef.current) delete wallRef.current.dataset.pointer;
  };

  return (
    <div ref={wallRef} className={`${s.wall} ${className}`} onPointerMove={onMove} onPointerLeave={onLeave}>
      <div aria-hidden className={s.grid} />
      <ul className={s.list}>
        {clients.map((name, i) => {
          const logo = clientLogos[name];
          const size = logo ? box(logo.ratio) : null;
          const style: Vars = { "--brand": logo?.brand ?? "var(--color-amber-deep)", "--i": i };
          return (
            <li key={name} data-tile="" data-index={i} className={s.tile} style={style}>
              <span aria-hidden className={s.marks}>
                <i />
                <i />
                <i />
                <i />
              </span>
              <span aria-hidden className={s.glow} />
              {logo && size ? (
                <span className={s.logo} style={{ "--lw": `${size.w}px`, "--ar": `${size.w} / ${size.h}` } as Vars}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className={s.mono} src={logo.src} alt="" aria-hidden width={size.w} height={size.h} loading="lazy" decoding="async" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className={s.color} src={logo.src} alt={name} width={size.w} height={size.h} loading="lazy" decoding="async" />
                  <span aria-hidden className={s.scan} />
                </span>
              ) : (
                <span className={s.wordmark}>{name}</span>
              )}
              <span aria-hidden className={s.label}>
                {name}
              </span>
            </li>
          );
        })}
        <li data-tile="" data-index={clients.length} className={`${s.tile} ${s.next}`} style={{ "--brand": "var(--color-amber-deep)" } as Vars}>
          <span aria-hidden className={s.marks}>
            <i />
            <i />
            <i />
            <i />
          </span>
          <span aria-hidden className={s.glow} />
          <Link href="/studio" className={s.nextLink}>
            <span aria-hidden className={s.slot}>
              <span className={s.plus} />
            </span>
            <span className={s.label}>הפרויקט הבא — שלכם</span>
          </Link>
        </li>
      </ul>
    </div>
  );
}
