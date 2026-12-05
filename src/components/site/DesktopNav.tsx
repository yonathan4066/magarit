"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { nav } from "@/lib/site";

/** Desktop primary navigation with `aria-current` on the active section. */
export function DesktopNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="ניווט ראשי" className="hidden lg:block">
      <ul className="flex items-center gap-1 text-[0.94rem]">
        {nav.slice(1).map((item) => {
          const current = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={current ? "page" : undefined}
                className="relative inline-flex min-h-10 items-center rounded-pill px-3.5 opacity-75 transition-opacity hover:opacity-100 aria-[current=page]:opacity-100 aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-3.5 aria-[current=page]:after:bottom-1.5 aria-[current=page]:after:h-px aria-[current=page]:after:bg-current"
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
