import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { getProject, APPROVAL_DISCLAIMER } from "@/lib/server/projects";
import { leads } from "@/lib/server/leads";
import { specHash } from "@/lib/server/canonical";
import { getProduct, getCategory, displayName } from "@/lib/catalog";
import { business, SITE_URL } from "@/lib/site";
import { Wordmark } from "@/components/site/Wordmark";
import { SceneSvg } from "@/components/visualizer/SceneSvg";
import { projectToScene } from "@/lib/visualizer/scene";
import { SpecSheet } from "@/components/studio/SpecSheet";
import { ApprovalPanel, ProjectQuote, ProjectToolbar } from "@/components/studio/project/ProjectClient";
import { DeliveryNotice } from "@/components/studio/QuoteSlot";
import { JOURNEY_LABEL, KIND_LABEL, ROUTE_LABEL, STYLE_LABEL, dims, projectRef } from "@/components/studio/labels";
import { cn } from "@/lib/utils";

type Params = Promise<{ id: string }>;

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const s = await getProject(id);
  return {
    title: s ? `סיכום פרויקט ${projectRef(id)}` : "פרויקט לא נמצא",
    robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
    referrer: "no-referrer",
  };
}

/**
 * What the server actually recorded about delivering this project's quote request (M1):
 *  sent   → the email provider accepted the team notification for a lead linked to this project
 *  failed → the lead is stored, but the team notification could not be sent
 *  demo   → anything else: mock delivery (no email provider), or no linked lead at all (e.g. the stage was only
 *           saved by the Studio). Never "received" unless the server confirmed a real send.
 */
type QuoteDelivery = "none" | "sent" | "failed" | "demo";
async function quoteDeliveryOf(projectId: string, requested: boolean): Promise<QuoteDelivery> {
  if (!requested) return "none";
  try {
    const mine = (await leads.all()).filter((l) => l.projectId === projectId && l.kind === "quote").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    if (mine.some((l) => l.delivery.team === "sent")) return "sent";
    return mine.at(-1)?.delivery.team === "failed" ? "failed" : "demo";
  } catch {
    return "demo";
  }
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("he-IL", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jerusalem" });
}

export default async function ProjectPage({ params }: { params: Params }) {
  const { id } = await params;
  const stored = await getProject(id);
  if (!stored) notFound();

  const p = stored.project;
  const product = p.productId ? getProduct(p.productId) : undefined;
  const category = p.categoryId ? getCategory(p.categoryId) : product ? getCategory(product.categoryId) : undefined;
  // m5: the display name for the heading (no "(מאש / Mesh Banner)" aliases) — the spec rows keep the full catalog name
  const fullName = p.productName || product?.nameHe;
  const title = fullName ? displayName(fullName) : p.style ? STYLE_LABEL[p.style] : JOURNEY_LABEL[p.journey];
  const hash = specHash(p);
  const approvals = stored.approvals.map((a) => ({ id: a.id, signerName: a.signerName, version: a.version, signedAt: a.signedAt, hash: a.hash, specHash: a.specHash }));
  const approved = approvals.some((a) => a.specHash === hash);
  const quoteRequested = stored.status === "quote-requested" || p.stage === "quote-requested";
  const delivery = await quoteDeliveryOf(stored.id, quoteRequested);
  /** requested, but the team was not notified (demo / failed) — never "בטיפול הצוות" */
  const notDelivered = delivery === "demo" || delivery === "failed";
  const designFiles = p.attachments.filter((a) => a.kind === "design-file" || a.kind === "logo" || a.kind === "brand-book");

  const versions: { label: string; state: "now" | "done" | "future"; note: string }[] = [
    { label: "הדמיה רעיונית", state: "done", note: "נוצרה בסטודיו — להמחשה בלבד" },
    {
      label: "טיוטת עיצוב",
      state: designFiles.length || p.design?.needsDesign ? "now" : "future",
      note: designFiles.length ? "קבצי לקוח התקבלו" : p.design?.needsDesign ? "תוכן ע״י המעצבים שלנו" : "לאחר בדיקה מקצועית",
    },
    { label: "גרסה לאישור", state: approved ? "done" : "future", note: approved ? "אושרה בחתימה" : "סקיצה מדויקת לחתימה" },
    { label: "קובץ ייצור", state: "future", note: "נוצר רק לאחר אישור ותשלום מקדמה" },
  ];

  const steps = [
    { label: "בדיקה מקצועית", note: "איש מקצוע עובר על המפרט והקבצים" },
    { label: "הצעת מחיר", note: "הצעה מפורטת לפי המפרט המלא" },
    { label: "אישור עיצוב וחתימה", note: "סקיצה סופית + חתימה דיגיטלית" },
    { label: "תשלום", note: "למוצרים במשלוח — לא פעיל עדיין", disabled: true },
    { label: "ייצור", note: "רק לאחר אישור" },
    { label: p.installation?.needed === false ? "משלוח / איסוף" : "התקנה / משלוח", note: "תיאום מועד מול הצוות" },
  ];
  // demo / failed: nothing reached the team — no step is "done" and the quote step is not current
  const currentStep = approved ? 3 : delivery === "sent" ? 1 : 0;
  const stalled = notDelivered && !approved;

  return (
    <div className="min-h-dvh bg-paper text-ink print:bg-white">
      {/* top bar (screen only) */}
      <div data-no-print className="border-b border-line bg-chalk/70">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-3 md:px-8">
          <Link href="/studio" className="inline-flex items-center gap-2 text-sm text-iron hover:text-ink">
            <ArrowRight className="size-4" strokeWidth={1.5} aria-hidden />
            חזרה לסטודיו
          </Link>
          <ProjectToolbar id={stored.id} />
        </div>
      </div>

      <main id="main" tabIndex={-1} className="mx-auto max-w-5xl outline-none px-5 pt-10 pb-20 md:px-8 md:pt-14 print:max-w-none print:px-0 print:pt-0 print:pb-0">
        {/* letterhead */}
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-ink pb-6">
          <div>
            <Wordmark className="text-2xl" />
            <p className="mt-3 text-xs leading-relaxed text-iron">
              {business.legalName} · {business.companyId.label} <span className="num">{business.companyId.value}</span>
              <br />
              <span className="num">{business.phone.display}</span> · {business.leadsEmail}
            </p>
          </div>
          <div className="text-end">
            <p className="eyebrow text-iron">סיכום פרויקט</p>
            <p className="mt-1 text-sm">
              מס׳ <span className="num font-medium">{projectRef(stored.id)}</span>
            </p>
            <p className="text-sm text-iron">
              נוצר {fmtDate(stored.createdAt)}
              {stored.updatedAt.slice(0, 10) !== stored.createdAt.slice(0, 10) && <> · עודכן {fmtDate(stored.updatedAt)}</>}
            </p>
          </div>
        </header>

        {/* title + version badges */}
        <section className="mt-10 grid gap-8 md:grid-cols-[1.15fr_1fr] md:items-start print:mt-6 print:grid-cols-[1.15fr_1fr]">
          <div>
            <p className="text-sm text-iron">
              {category?.name ?? JOURNEY_LABEL[p.journey]}
              {p.orderRoute && <> · {ROUTE_LABEL[p.orderRoute]}</>}
            </p>
            <h1 className="mt-2 text-[clamp(2rem,1.5rem+2vw,3.25rem)] leading-[1.05] font-[820] tracking-[-0.03em]">{title}</h1>
            {p.text && (
              // N9: the customer's own words, framed as such — not Magarit's copy
              <figure className="mt-3">
                <figcaption className="text-xs font-medium text-steel">הטקסט שהוזן בסטודיו</figcaption>
                <blockquote className="mt-0.5 text-lg text-iron">
                  ״{p.text}״{p.subtext ? ` · ${p.subtext}` : ""}
                </blockquote>
              </figure>
            )}
            {dims(p) && (
              <div className="mt-6 max-w-xs">
                <span className="dim-line dim-tick text-ink">
                  <span className="tabular-nums text-sm">{dims(p)}</span>
                </span>
              </div>
            )}

            <ol className="mt-8 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="סטטוס הגרסאות">
              {versions.map((v) => (
                <li
                  key={v.label}
                  className={cn(
                    "rounded-sm border p-3",
                    v.state === "done" && "border-ink bg-chalk",
                    v.state === "now" && "border-amber-deep/50 bg-chalk",
                    v.state === "future" && "border-dashed border-line text-steel",
                  )}
                >
                  <span className="flex items-center gap-1.5 text-[0.8125rem] font-medium">
                    <span
                      aria-hidden
                      className={cn("size-1.5 rounded-full", v.state === "done" ? "bg-ink" : v.state === "now" ? "bg-amber-deep" : "border border-steel")}
                    />
                    {v.label}
                  </span>
                  <span className="mt-1 block text-[0.6875rem] leading-snug text-iron">{v.note}</span>
                  <span className="sr-only">{v.state === "done" ? "קיים" : v.state === "now" ? "בתהליך" : "שלב עתידי"}</span>
                </li>
              ))}
            </ol>
          </div>

          <figure className="overflow-hidden rounded-md border border-line bg-ink print:break-inside-avoid">
            {p.visualizationUrl && !p.visualizationUrl.startsWith("data:") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.visualizationUrl} alt={`הדמיה רעיונית: ${title}`} className="block w-full" />
            ) : (
              <ProjectScene project={p} title={title} />
            )}
            <figcaption className="bg-chalk px-4 py-2.5 text-xs leading-relaxed text-iron">
              הדמיה רעיונית — אינה התחייבות לתוצאה סופית. צבעים, פרופורציות ופרטי ייצור ייקבעו בסקיצה לאישור.
            </figcaption>
          </figure>
        </section>

        {/* spec */}
        <section className="mt-12 grid gap-10 md:grid-cols-[1.15fr_1fr] print:mt-8 print:grid-cols-[1.15fr_1fr]" aria-labelledby="spec-h">
          <div>
            <h2 id="spec-h" className="flex items-baseline justify-between border-b border-ink pb-2 text-lg font-semibold">
              מפרט
              <span className="text-xs font-normal text-steel">
                חותמת מפרט <span className="num">{hash.slice(0, 12)}</span>
              </span>
            </h2>
            <SpecSheet project={p} tone="day" className="[&_dt]:w-28" />
            {p.notes && (
              <figure className="mt-4 border-s-2 border-line ps-4">
                <figcaption className="text-xs font-medium text-steel">הערות הלקוח — טקסט שהוזן ע״י הלקוח, לא נבדק ע״י מאגרית</figcaption>
                <blockquote className="mt-1 text-sm leading-relaxed whitespace-pre-line text-iron">{p.notes}</blockquote>
              </figure>
            )}
          </div>

          <div className="grid content-start gap-8">
            <section aria-labelledby="price-h">
              <h2 id="price-h" className="border-b border-ink pb-2 text-lg font-semibold">
                מחיר
              </h2>
              {notDelivered ? (
                <DeliveryNotice
                  delivery="mocked"
                  tone="day"
                  project={p}
                  projectUrl={`${SITE_URL}/project/${stored.id}`}
                  where="project-page-demo"
                  className="mt-3"
                  headline={delivery === "failed" ? "הבקשה נשמרה — אבל ההודעה לצוות לא נשלחה" : "הבקשה נשמרה במצב הדגמה — הצוות לא קיבל הודעה"}
                  detail={
                    delivery === "failed"
                      ? "לכן איננו יכולים לאשר שהבקשה התקבלה. לבקשה אמיתית התקשרו או כתבו לנו:"
                      : "שליחת מיילים אינה מחוברת בסביבה זו, ואיש לא מטפל בבקשה. לבקשה אמיתית התקשרו או כתבו לנו:"
                  }
                />
              ) : (
                <p className="mt-3 font-medium">{delivery === "sent" ? "בקשת הצעת מחיר התקבלה — בטיפול הצוות" : "הצעת מחיר תוכן ע״י צוות מאגרית"}</p>
              )}
              <p className="mt-3 text-sm leading-relaxed text-iron">אין במסמך זה מחיר. כל הצעה נבנית לפי המפרט המלא ונבדקת ע״י איש מקצוע.</p>
              {product?.pricingMethod && (
                <p className="mt-3 text-sm">
                  <span className="text-iron">שיטת תמחור: </span>
                  {product.pricingMethod}
                </p>
              )}
              {p.missing?.length ? (
                <div className="mt-3 text-sm">
                  <p className="text-iron">פרטים שעוד נדרשים להצעה:</p>
                  <ul className="mt-1.5 flex flex-wrap gap-1.5">
                    {p.missing.map((m) => (
                      <li key={m} className="rounded-xs border border-line bg-chalk px-2 py-0.5 text-xs">
                        {m}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>

            {p.attachments.length > 0 && (
              <section aria-labelledby="files-h">
                <h2 id="files-h" className="border-b border-ink pb-2 text-lg font-semibold">
                  קבצים מצורפים
                </h2>
                <ul className="mt-2 divide-y divide-line text-sm">
                  {p.attachments.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-3 py-2">
                      <a href={a.url} target="_blank" rel="noopener" className="truncate underline decoration-line underline-offset-4 hover:decoration-ink">
                        {a.name}
                      </a>
                      <span className="shrink-0 text-xs text-iron">
                        {KIND_LABEL[a.kind]}
                        {a.width && a.height ? (
                          <>
                            {" "}
                            · <span className="num">{`${a.width}×${a.height}`}</span>
                          </>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </section>

        {/* next steps */}
        <section className="mt-12 print:mt-8 print:break-inside-avoid" aria-labelledby="next-h">
          <h2 id="next-h" className="border-b border-ink pb-2 text-lg font-semibold">
            השלבים הבאים
          </h2>
          <ol className="mt-5 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
            {steps.map((s, i) => (
              <li
                key={s.label}
                className={cn(
                  "relative border-t-2 pt-3",
                  stalled ? (i === 0 ? "border-dashed border-warn/60" : "border-line") : i < currentStep ? "border-ink" : i === currentStep ? "border-amber-deep" : "border-line",
                  // N5: a disabled step reads as inactive through colour, a dashed rule and its label — never opacity
                  s.disabled && "border-dashed",
                )}
              >
                <span className="num text-xs text-steel">{String(i + 1).padStart(2, "0")}</span>
                <p className={cn("mt-0.5 text-sm font-medium", s.disabled && "text-steel")}>
                  {s.label}
                  {s.disabled && <span className="font-normal"> (לא פעיל)</span>}
                </p>
                <p className="mt-0.5 text-xs leading-snug text-iron">{s.note}</p>
                {stalled
                  ? i === 0 && <span className="mt-1 inline-block text-[0.6875rem] font-medium text-warn">טרם הועבר לצוות</span>
                  : i === currentStep && <span className="mt-1 inline-block text-[0.6875rem] font-medium text-amber-deep">השלב הנוכחי</span>}
              </li>
            ))}
          </ol>
        </section>

        {/* quote */}
        {!quoteRequested && (
          <section data-no-print className="mt-14 rounded-md border border-line bg-chalk p-6 md:p-8" aria-labelledby="quote-h">
            <h2 id="quote-h" className="sr-only">
              בקשת הצעת מחיר
            </h2>
            <ProjectQuote project={p} />
          </section>
        )}

        {/* approval */}
        <section className="mt-14 print:mt-8 print:break-inside-avoid" aria-labelledby="approve-h">
          <h2 id="approve-h" className="border-b border-ink pb-2 text-lg font-semibold">
            אישור גרסה
          </h2>
          <div className="mt-4">
            <ApprovalPanel projectId={stored.id} specHash={hash} approvals={approvals} disclaimer={APPROVAL_DISCLAIMER} />
          </div>
        </section>

        <footer className="mt-16 border-t border-line pt-5 text-xs leading-relaxed text-steel print:mt-8">
          המפרט נבנה בשיחה עם עוזר AI של {business.shortName} ונבדק ע״י צוות החברה לפני ייצור. אין במסמך זה הצעת מחיר או התחייבות. {business.statedTerms.notIncluded} — אינם כלולים
          אלא אם צוין אחרת בהצעה.
          <span className="hidden print:block">
            הודפס מתוך Magarit Studio · <span className="num">{stored.id}</span>
          </span>
        </footer>
      </main>
    </div>
  );
}

/** The same scene engine as the Studio, rendered on the server: over the storefront photo when there is one (day),
 *  otherwise the lit sign on its typical wall at night. The customer's own text, colours, size and file. */
function ProjectScene({ project, title }: { project: Parameters<typeof projectToScene>[0]; title: string }) {
  const scene = projectToScene(project, { aspect: 16 / 10 });
  const night = !scene.photo && scene.sign.lighting !== "none";
  return <SceneSvg scene={scene} night={night} idPrefix={`pj${project.id.slice(0, 6)}`} title={`הדמיה רעיונית: ${title}`} className="block h-auto w-full" />;
}
