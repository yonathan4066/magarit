import Link from "next/link";
import { business } from "@/lib/site";

/** Closing call: three equal ways in. The chat is one option, never a requirement (brief §20). */
export function FinalCta() {
  return (
    <section aria-labelledby="cta-title" data-theme="night" className="relative isolate overflow-hidden bg-ink text-chalk">
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 -z-10 h-[70%] bg-[radial-gradient(50%_60%_at_50%_0%,rgb(255_181_71/.14),transparent_75%)]"
      />
      <div className="mx-auto max-w-[1440px] px-5 py-24 text-center md:px-8 md:py-36">
        <h2 id="cta-title" className="lit mx-auto max-w-[14ch] text-h1 font-[840] tracking-[-0.035em]">
          ספרו לנו על השלט.
        </h2>
        <p className="mx-auto mt-6 max-w-[34rem] text-lead text-mist">בשיחה, בטופס או בטלפון. איך שנוח לכם.</p>

        <ul className="mx-auto mt-14 grid max-w-[60rem] gap-px overflow-hidden rounded-md border border-white/10 bg-white/10 text-start md:grid-cols-3">
          <li className="bg-ink">
            <Link href="/studio" className="group flex h-full flex-col gap-2 p-7 transition-colors hover:bg-graphite">
              <span className="flex items-center gap-2 text-sm text-amber">
                <span aria-hidden className="size-1.5 rounded-full bg-amber shadow-[0_0_8px_var(--color-amber)]" />
                Magarit Studio
              </span>
              <span className="text-[1.35rem] font-[750]">התחילו שיחה</span>
              <span className="text-sm leading-relaxed text-mist">אפיון, הדמיה ובקשת הצעת מחיר. בלי הרשמה.</span>
            </Link>
          </li>
          <li className="bg-ink">
            <Link href="/contact" className="group flex h-full flex-col gap-2 p-7 transition-colors hover:bg-graphite">
              <span className="text-sm text-aluminium">טופס</span>
              <span className="text-[1.35rem] font-[750]">השאירו פרטים</span>
              <span className="text-sm leading-relaxed text-mist">כמה שורות על מה שאתם צריכים, ונחזור אליכם.</span>
            </Link>
          </li>
          <li className="bg-ink">
            <a href={`tel:${business.phone.e164}`} className="group flex h-full flex-col gap-2 p-7 transition-colors hover:bg-graphite">
              <span className="text-sm text-aluminium">טלפון</span>
              <span className="num self-end text-[1.35rem] font-[750] rtl:self-start">{business.phone.display}</span>
              <span className="text-sm leading-relaxed text-mist">מעדיפים לדבר עם אדם? זה המספר.</span>
            </a>
          </li>
        </ul>
        <p className="mt-8 text-sm text-steel">
          או במייל:{" "}
          <a href={`mailto:${business.leadsEmail}`} className="text-aluminium underline-offset-4 hover:underline">
            {business.leadsEmail}
          </a>
        </p>
      </div>
    </section>
  );
}
