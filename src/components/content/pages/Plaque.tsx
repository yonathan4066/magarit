import { business } from "@/lib/site";
import { cn } from "@/lib/utils";
import s from "./Plaque.module.css";

/**
 * לוחית אלומיניום מוברש על ספייסרים — האובייקט של עמוד "החברה".
 * עובדות בלבד מתוך site.ts: שם, תפקיד, שם החברה ו"מעל 30 שנות ניסיון" (חרוט, לא כמספר ענק שני).
 */
export function Plaque({ className }: { className?: string }) {
  return (
    <figure className={cn("w-full max-w-[30rem] lg:ms-auto", className)}>
      <div className={s.plate}>
        <span aria-hidden className={s.sheen} />
        {[
          ["top-[8%] start-[4.5%]", "18deg"],
          ["top-[8%] end-[4.5%]", "62deg"],
          ["bottom-[8%] start-[4.5%]", "-24deg"],
          ["bottom-[8%] end-[4.5%]", "40deg"],
        ].map(([pos, r]) => (
          <span key={pos} aria-hidden className={cn(s.screw, pos)} style={{ ["--r" as string]: r }} />
        ))}
        <div className="absolute inset-x-[13%] inset-y-0 flex flex-col justify-center text-center">
          <p className={cn(s.engraved, "font-serif text-[clamp(1.9rem,1.3rem+2.2vw,3rem)] font-[600] leading-none tracking-[-0.01em]")}>{business.leader.name}</p>
          <p className={cn(s.engravedSoft, "mt-3 text-[0.875rem] font-medium tracking-[0.04em]")}>
            {business.leader.role} · {business.shortName}
          </p>
          <span aria-hidden className={cn(s.rule, "mx-auto mt-[7%] w-full")} />
          <p className={cn(s.engravedSoft, "mt-[5%] flex items-baseline justify-center gap-2 text-[0.8125rem] font-medium tracking-[0.03em]")}>
            <span className="num font-serif text-[1.35rem] font-[600] leading-none tracking-normal">30+</span>
            <span>שנות תכנון, ייצור והתקנה</span>
          </p>
        </div>
      </div>
      <figcaption className="mt-4 text-center text-[0.75rem] text-steel lg:text-end">המחשה: לוחית אלומיניום מוברש על ספייסרים</figcaption>
    </figure>
  );
}
