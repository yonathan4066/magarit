"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { nav, business } from "@/lib/site";

/**
 * Full-screen mobile menu: focus moves into the panel, Tab is trapped, Escape closes and restores focus.
 * The panel is portalled to <body> because the header's backdrop-filter would otherwise become the
 * containing block of a `position: fixed` child.
 */
export function MobileNav({ night }: { night?: boolean }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const pathname = usePathname();
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // close on navigation — keyed by pathname to avoid setState-in-effect loops
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    if (open) setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const first = panel.current?.querySelector<HTMLElement>("a[href]");
    first?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btn.current?.focus();
        return;
      }
      if (e.key !== "Tab" || !panel.current || !btn.current) return;
      const items = [btn.current, ...panel.current.querySelectorAll<HTMLElement>("a[href]")];
      const idx = items.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && idx <= 0) {
        e.preventDefault();
        items[items.length - 1].focus();
      } else if (!e.shiftKey && idx === items.length - 1) {
        e.preventDefault();
        items[0].focus();
      } else if (!e.shiftKey && idx === 0) {
        // the panel lives at the end of <body>, so step into it explicitly
        e.preventDefault();
        items[1]?.focus();
      } else if (idx === -1) {
        e.preventDefault();
        items[0].focus();
      }
    };
    const mq = window.matchMedia("(min-width: 1024px)");
    const onWide = () => {
      if (mq.matches) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    mq.addEventListener("change", onWide);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onWide);
      document.body.style.overflow = prev;
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div className="lg:hidden">
      <button
        ref={btn}
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
        className={
          "grid size-11 place-items-center rounded-pill border transition-colors " +
          (night ? "border-white/20 hover:border-white/45" : "border-ink/15 hover:border-ink/40")
        }
      >
        <span className="sr-only">{open ? "סגירת תפריט" : "פתיחת תפריט"}</span>
        <span aria-hidden className="flex w-5 flex-col gap-[5px]">
          <span className={"h-[1.5px] bg-current transition-transform " + (open ? "translate-y-[6.5px] rotate-45" : "")} />
          <span className={"h-[1.5px] bg-current transition-opacity " + (open ? "opacity-0" : "")} />
          <span className={"h-[1.5px] bg-current transition-transform " + (open ? "-translate-y-[6.5px] -rotate-45" : "")} />
        </span>
      </button>
      {open
        ? createPortal(
            <div
              ref={panel}
              id={id}
              data-theme="night"
              className="fixed inset-x-0 top-[var(--header-h)] bottom-0 z-50 overflow-y-auto overscroll-contain bg-ink text-chalk"
            >
              <nav aria-label="ניווט ראשי (נייד)" className="flex min-h-full flex-col px-6 pt-6 pb-[calc(2rem+var(--safe-b))]">
                <ul className="flex flex-col">
                  {nav.map((item) => {
                    const current = pathname === item.href || pathname.startsWith(item.href + "/");
                    return (
                      <li key={item.href} className="border-b border-white/10">
                        <Link
                          href={item.href}
                          onClick={close}
                          aria-current={current ? "page" : undefined}
                          className="flex min-h-16 items-center justify-between text-[1.65rem] font-[700] tracking-[-0.02em] aria-[current=page]:text-amber"
                        >
                          {item.label}
                          {item.href === "/studio" ? (
                            <span aria-hidden className="size-2 rounded-full bg-amber shadow-[0_0_10px_var(--color-amber)]" />
                          ) : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-auto space-y-3 pt-12 text-mist">
                  <p className="text-sm text-steel">{business.legalName}</p>
                  <a
                    href={`tel:${business.phone.e164}`}
                    onClick={close}
                    className="flex min-h-11 items-center text-xl font-semibold text-chalk"
                  >
                    <span className="num">{business.phone.display}</span>
                  </a>
                  <a href={`mailto:${business.leadsEmail}`} onClick={close} className="flex min-h-11 items-center">
                    {business.leadsEmail}
                  </a>
                </div>
              </nav>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
