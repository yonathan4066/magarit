"use client";
import { useEffect, useRef, useState } from "react";
import s from "./GlassNameplate.module.css";

const CAPS = ["tr", "tl", "br", "bl"] as const;

/**
 * Founder nameplate: 10 mm sandblasted glass on brushed stainless stand-offs, rendered live.
 *
 * The server HTML is a CSS still of the same plate (real text, fixed aspect — no layout shift). When the
 * stage comes within ~600px of the viewport the WebGL renderer is imported on demand (its own chunk) and
 * cross-fades in over the still once its first frame is on screen. No WebGL, a failed shader or a lost
 * context simply leave (or bring back) the CSS still.
 */
export function GlassNameplate({ name, role }: { name: string; role: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    let cancelled = false;
    let unmount: (() => void) | undefined;
    let io: IntersectionObserver | undefined;
    const start = () => {
      import("./glass/renderer")
        .then(({ mountGlass }) => {
          if (cancelled) return;
          unmount = mountGlass({
            stage: el,
            zone: el.closest("section") ?? el,
            canvasClass: s.canvas,
            name,
            role,
            onReady: () => setLive(true),
            onDown: () => setLive(false),
          });
        })
        .catch(() => {
          /* chunk failed to load: the CSS still stays */
        });
    };
    if ("IntersectionObserver" in window) {
      io = new IntersectionObserver(
        (entries) => {
          if (!entries.some((e) => e.isIntersecting)) return;
          io?.disconnect();
          start();
        },
        { rootMargin: "600px 0px" },
      );
      io.observe(el);
    } else {
      start();
    }
    return () => {
      cancelled = true;
      io?.disconnect();
      unmount?.();
    };
  }, [name, role]);

  return (
    <div ref={stage} className={s.stage} data-live={live ? "" : undefined}>
      <div className={s.still}>
        <div aria-hidden className={s.plate} />
        {CAPS.map((c) => (
          <span key={c} aria-hidden className={s.cap} data-at={c} />
        ))}
        <div className={s.text}>
          <p className={s.name}>{name}</p>
          <span aria-hidden className={s.rule} />
          <p className={s.role}>{role}</p>
        </div>
      </div>
    </div>
  );
}
