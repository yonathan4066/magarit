"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { nav, business } from "@/lib/site";

export function MobileNav({ night }: { night?: boolean }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const pathname = usePathname();
  const btn = useRef<HTMLButtonElement>(null);
  // close on navigation — keyed by pathname to avoid setState-in-effect loops
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    if (open) setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btn.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);
  return (
    <div className="lg:hidden">
      <button
        ref={btn}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className={"grid size-11 place-items-center rounded-pill border " + (night ? "border-white/20" : "border-ink/15")}
      >
        <span className="sr-only">{open ? "סגירת תפריט" : "פתיחת תפריט"}</span>
        <span aria-hidden className="flex w-5 flex-col gap-[5px]">
          <span className={"h-[1.5px] bg-current transition-transform " + (open ? "translate-y-[6.5px] rotate-45" : "")} />
          <span className={"h-[1.5px] bg-current transition-opacity " + (open ? "opacity-0" : "")} />
          <span className={"h-[1.5px] bg-current transition-transform " + (open ? "-translate-y-[6.5px] -rotate-45" : "")} />
        </span>
      </button>
      <div
        id={id}
        hidden={!open}
        className="fixed inset-x-0 top-[var(--header-h)] bottom-0 z-50 overflow-y-auto bg-ink text-chalk"
      >
        <nav aria-label="ניווט ראשי (נייד)" className="px-6 pt-8 pb-[calc(2rem+var(--safe-b))]">
          <ul className="flex flex-col">
            {nav.map((item) => (
              <li key={item.href} className="border-b border-white/10">
                <Link href={item.href} className="flex min-h-14 items-center text-2xl font-semibold">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-10 space-y-2 text-sm text-mist">
            <p>{business.legalName}</p>
            <p>
              <a href={`tel:${business.phone.e164}`} className="num underline-offset-4 hover:underline">
                {business.phone.display}
              </a>
            </p>
          </div>
        </nav>
      </div>
    </div>
  );
}
