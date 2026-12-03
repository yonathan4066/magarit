import Link from "next/link";
import { SignArt } from "@/components/visualizer/SignArt";
import { notServices } from "@/lib/site";
import s from "./Gallery.module.css";

function Panel({
  className,
  href,
  title,
  body,
  art,
  extra,
  artLabel = "המחשה",
}: {
  className: string;
  href: string;
  title: string;
  body: string;
  art: React.ReactNode;
  extra?: React.ReactNode;
  artLabel?: string;
}) {
  return (
    <article className={`${s.panel} ${className}`}>
      <div className={s.art}>
        {art}
        <span className={s.label}>{artLabel}</span>
      </div>
      <div className={s.text}>
        <h3 className="text-[1.45rem] leading-tight font-[780] tracking-[-0.02em] md:text-[1.65rem]">
          <Link href={href} className={s.cover}>
            {title}
          </Link>
        </h3>
        <p className="mt-2 max-w-[32rem] leading-relaxed opacity-80">{body}</p>
        {extra}
      </div>
    </article>
  );
}

export function SolutionsGallery() {
  return (
    <section aria-labelledby="gallery-title" className="bg-chalk text-ink">
      <div className="mx-auto max-w-[1440px] px-5 py-24 md:px-8 md:py-36">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-medium text-amber-deep">פתרונות שילוט</p>
            <h2 id="gallery-title" className="mt-4 max-w-[18ch] text-h1 font-[820] tracking-[-0.035em]">
              לכל שלט יש חומר, אור וקנה מידה משלו.
            </h2>
          </div>
          <Link
            href="/signage"
            className="inline-flex min-h-12 shrink-0 items-center self-start rounded-pill border border-ink/20 px-6 font-medium transition-colors hover:border-ink/50 md:self-auto"
          >
            לכל פתרונות השילוט
          </Link>
        </div>

        <div className={`${s.grid} mt-12 md:mt-16`}>
          <Panel
            className={`${s.a} ${s.graphite}`}
            href="/signage/3d-letters-cnc"
            title="אותיות תלת־ממד"
            body="עומק אמיתי: דפנות, צל וגימור. אותיות שבולטות מהקיר, לא מודפסות עליו."
            art={<SignArt style="flat-letters" />}
          />

          <article className={`${s.panel} ${s.b} ${s.paper} ${s.switchable}`}>
            <div className={`${s.art} grid`}>
              <SignArt style="lightbox" className={s.dayArt} />
              <SignArt style="lightbox" lit className={s.nightArt} />
              <span className={s.label}>המחשה</span>
            </div>
            <div className={s.text}>
              <h3 className="text-[1.45rem] leading-tight font-[780] tracking-[-0.02em] md:text-[1.65rem]">
                <Link href="/signage/illuminated-lightboxes" className={s.cover}>
                  שילוט מואר
                </Link>
              </h3>
              <p className="mt-2 max-w-[32rem] leading-relaxed opacity-80">
                ביום הוא חומר וצבע. בלילה הוא אור. ארגזי אור ואותיות מוארות מתוכננים לשני המצבים.
              </p>
              <label className={`${s.toggle} mt-4`}>
                <input type="checkbox" className="sr-only" />
                <span aria-hidden className={s.track} />
                הדליקו את השלט
              </label>
            </div>
          </article>

          <Panel
            className={`${s.c} ${s.paper} ${s.glass}`}
            href="/signage/p/standoff-glass-sign"
            title="זכוכית וספייסרים"
            body="שקיפות, השתקפות ומרווח מדויק מהקיר. ספייסרים הם מרווחנים שמרחיקים את השלט מהקיר ויוצרים עומק."
            art={<SignArt style="glass-spacers" />}
          />

          <Panel
            className={`${s.d} ${s.paper}`}
            href="/signage/p/large-format-printed-pvc-banner"
            title="שמשוניות"
            body="באנר ויניל מודפס בפורמט רחב, עם תפירה וטבעות לתלייה. כאן מודדים במטרים."
            artLabel="המחשה, הדמות לקנה מידה"
            art={
              <div className={s.scaleArt}>
                <SignArt style="banner" className="min-w-0 flex-1" />
                <HumanFigure className={s.figure} />
              </div>
            }
          />

          <Panel
            className={`${s.e} ${s.paper} ${s.blueprint}`}
            href="/signage/p/cnc-cut-aluminum-letters"
            title="חיתוך CNC"
            body="אלומיניום, אלוקובונד, פרספקס, PVC מוקצף ועץ, בחיתוך ממוחשב לפי קובץ וקטורי."
            art={<CncArt />}
          />

          <Panel
            className={`${s.f} ${s.paper}`}
            href="/signage/large-format-stickers"
            title="מדבקות בפורמט רחב"
            body="חלון ראווה, קיר או דלת זכוכית: מדבקה אחת משנה את כל החלל."
            art={<WindowArt />}
          />

          <Panel
            className={`${s.g} ${s.graphite}`}
            href="/signage/wayfinding-parking-safety"
            title="חניונים והכוונה"
            body="שלטים קריאים מרחוק, אחידים בכל הקומות, עם כיתוב וחצים לפי הצורך."
            art={<SignArt style="parking-sign" text="יציאה" />}
          />
        </div>

        <p className="mt-10 max-w-[44rem] text-sm leading-relaxed text-iron">
          לא בתחום שלנו: {notServices.join(" ו")}. בכל השאר, מהשלט הקטן ועד פרויקט ארצי, נשמח לעזור.
        </p>
      </div>
    </section>
  );
}

function HumanFigure({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 90" className={className} aria-hidden>
      <circle cx="12" cy="7" r="6" fill="currentColor" />
      <path d="M4 18 Q12 14 20 18 L21 50 L17 50 L16 88 L13 88 L12 56 L11 88 L8 88 L7 50 L3 50 Z" fill="currentColor" />
    </svg>
  );
}

function CncArt() {
  return (
    <svg viewBox="0 0 240 170" aria-hidden className="text-ink">
      {/* registration crosshairs */}
      {[
        [16, 16],
        [224, 16],
        [16, 154],
        [224, 154],
      ].map(([x, y]) => (
        <g key={`${x}${y}`} stroke="currentColor" strokeWidth="1" opacity="0.55">
          <line x1={x - 8} y1={y} x2={x + 8} y2={y} />
          <line x1={x} y1={y - 8} x2={x} y2={y + 8} />
          <circle cx={x} cy={y} r="3.5" fill="none" />
        </g>
      ))}
      {/* cut part (solid) */}
      <text
        x="120"
        y="118"
        textAnchor="middle"
        direction="rtl"
        fontFamily="Heebo, sans-serif"
        fontWeight={850}
        fontSize="104"
        fill="#d6d3cc"
      >
        מ
      </text>
      {/* tool path: kerf band + dashed centre line */}
      <text
        x="120"
        y="118"
        textAnchor="middle"
        direction="rtl"
        fontFamily="Heebo, sans-serif"
        fontWeight={850}
        fontSize="104"
        fill="none"
        stroke="#8a4b00"
        strokeOpacity="0.1"
        strokeWidth="7"
        strokeLinejoin="round"
      >
        מ
      </text>
      <text
        x="120"
        y="118"
        textAnchor="middle"
        direction="rtl"
        fontFamily="Heebo, sans-serif"
        fontWeight={850}
        fontSize="104"
        fill="none"
        stroke="#8a4b00"
        strokeWidth="0.9"
        strokeDasharray="5 3"
      >
        מ
      </text>
      {/* width dimension */}
      <g stroke="currentColor" strokeWidth="1" opacity="0.6">
        <line x1="78" y1="138" x2="162" y2="138" />
        <line x1="78" y1="133" x2="78" y2="143" />
        <line x1="162" y1="133" x2="162" y2="143" />
      </g>
    </svg>
  );
}

function WindowArt() {
  return (
    <svg viewBox="0 0 240 170" aria-hidden>
      <rect x="10" y="8" width="220" height="154" fill="#2a2b2e" />
      {/* glass panes */}
      <rect x="18" y="16" width="100" height="138" fill="#a9a69f" />
      <rect x="122" y="16" width="100" height="138" fill="#a9a69f" />
      {/* printed supergraphic on pane 1 */}
      <clipPath id="pane-a">
        <rect x="18" y="16" width="100" height="138" />
      </clipPath>
      <rect x="18" y="16" width="100" height="138" fill="#1b1b1e" />
      <text clipPath="url(#pane-a)" x="68" y="128" textAnchor="middle" direction="rtl" fontFamily="Heebo, sans-serif" fontWeight={850} fontSize="92" fill="#f4f2ee">
        קיץ
      </text>
      <rect x="18" y="16" width="100" height="10" fill="#f4f2ee" opacity="0.9" />
      {/* frosted privacy band on pane 2 */}
      <rect x="122" y="70" width="100" height="56" fill="#f4f2ee" opacity="0.85" />
      <g fill="#cbc7bf">
        {Array.from({ length: 9 }).map((_, i) => (
          <circle key={i} cx={130 + i * 11} cy="98" r="2" />
        ))}
      </g>
      {/* reflection */}
      <path d="M150 16 L178 16 L130 154 L122 154 L122 100 Z" fill="#ffffff" opacity="0.16" />
      <rect x="10" y="158" width="220" height="6" fill="#151517" />
    </svg>
  );
}
