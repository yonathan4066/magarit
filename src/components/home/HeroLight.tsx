"use client";
import { useEffect, useRef } from "react";

/**
 * Pointer-reactive wall light for the hero. Renders a soft spotlight that follows the
 * pointer (transform only) and writes `--px` (-1..1) on the hero so the letters' cast
 * shadow leans away from the light. rAF-throttled; disabled on touch and reduced motion.
 */
export function HeroLight({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const spot = ref.current;
    const host = spot?.closest<HTMLElement>("[data-hero]");
    if (!spot || !host) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!fine.matches || calm.matches) return;

    let frame = 0;
    let x = 0;
    let y = 0;
    const paint = () => {
      frame = 0;
      const r = host.getBoundingClientRect();
      spot.style.transform = `translate3d(${x - r.left}px, ${y - r.top}px, 0)`;
      const px = Math.max(-1, Math.min(1, ((x - r.left) / r.width - 0.5) * 2));
      host.style.setProperty("--px", px.toFixed(3));
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      x = e.clientX;
      y = e.clientY;
      spot.dataset.on = "true";
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const onLeave = () => {
      spot.dataset.on = "false";
    };
    host.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerleave", onLeave);
    return () => {
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return <div ref={ref} aria-hidden className={className} data-on="false" />;
}
