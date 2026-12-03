import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { btnGhostOnDark, btnPrimary, wrap } from "./ui";

/** פאנל "לילה" בתוך עמוד יום — רגע ההמרה: פעולה ראשית אחת (ענבר) ופעולה משנית. */
export function CtaPanel({
  title,
  text,
  primary,
  secondary,
  as = "section",
  children,
}: {
  title: ReactNode;
  text?: ReactNode;
  primary: { href: string; label: string };
  secondary?: { href: string; label: string };
  as?: "section" | "div";
  children?: ReactNode;
}) {
  const Tag = as;
  return (
    <Tag className="bg-ink text-chalk">
      <div className={`${wrap} grid gap-8 py-14 md:grid-cols-12 md:items-center md:py-20`}>
        <div className="md:col-span-7">
          <h2 className="text-h2 font-[850] leading-[1.05] tracking-[-0.03em] text-balance">{title}</h2>
          {text ? <p className="mt-5 max-w-[56ch] text-lead text-mist/90">{text}</p> : null}
          {children}
        </div>
        <div className="flex flex-wrap items-center gap-3 md:col-span-5 md:justify-end">
          <Link href={primary.href} className={btnPrimary}>
            {primary.label}
            <ArrowLeft aria-hidden className="size-5" strokeWidth={1.75} />
          </Link>
          {secondary ? (
            <Link href={secondary.href} className={btnGhostOnDark}>
              {secondary.label}
            </Link>
          ) : null}
        </div>
      </div>
    </Tag>
  );
}
