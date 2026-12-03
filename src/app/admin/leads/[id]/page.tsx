import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/server/admin-auth";
import { leads } from "@/lib/server/leads";
import { isValidId } from "@/lib/server/ids";
import { outboxLog } from "@/lib/integrations/outbox";
import { displayIsraeliPhone } from "@/components/forms/phone";
import { AdminShell, Badge, deliveryBadge, fmtDate, tierBadge } from "../../_components/ui";

export const metadata: Metadata = { title: "ליד" };
export const dynamic = "force-dynamic";

const STATUSES = [
  ["new", "חדש"],
  ["contacted", "נוצר קשר"],
  ["quoted", "נשלחה הצעה"],
  ["won", "נסגר"],
  ["lost", "לא רלוונטי"],
] as const;

export default async function AdminLead({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!isValidId(id)) notFound();
  const l = await leads.get(id);
  if (!l) notFound();
  const messages = (await outboxLog.readAll(5000)).filter((o) => o.refId === l.id);
  return (
    <AdminShell
      active="leads"
      title={l.name}
      subtitle={`${l.kind === "quote" ? "בקשת הצעת מחיר" : "פנייה מטופס צור קשר"} · ${fmtDate(l.createdAt)}`}
      actions={
        <Link href="/admin/leads" className="text-sm font-semibold text-iron underline underline-offset-4">
          חזרה לרשימה
        </Link>
      }
    >
      <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <section aria-labelledby="h-sum" className="rounded-[var(--radius-md)] border border-line bg-chalk p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="num font-serif text-4xl font-semibold">{l.score}</span>
            {tierBadge(l.tier)}
            {l.needsHuman && <Badge tone="ink">דורש שיחת נציג</Badge>}
          </div>
          <h2 id="h-sum" className="mt-6 text-lg font-extrabold">
            סיכום למכירות
          </h2>
          <pre className="mt-3 whitespace-pre-wrap rounded-[var(--radius-sm)] bg-paper p-4 font-sans text-[0.95rem] leading-relaxed">{l.summary}</pre>
          <h3 className="mt-6 text-sm font-bold text-iron">למה הציון הזה</h3>
          <ul className="mt-2 list-disc space-y-1 ps-5 text-sm text-iron">
            {l.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          {l.projectId && (
            <p className="mt-6">
              <Link href={`/project/${l.projectId}`} className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 font-bold text-chalk hover:bg-graphite">
                פתיחת הפרויקט וההדמיה
              </Link>
            </p>
          )}
        </section>

        <div className="space-y-6">
          <section aria-labelledby="h-contact" className="rounded-[var(--radius-md)] border border-line bg-chalk p-6">
            <h2 id="h-contact" className="text-lg font-extrabold">
              פרטי קשר
            </h2>
            <dl className="mt-4 space-y-3 text-[0.95rem]">
              <div>
                <dt className="text-xs text-iron">טלפון</dt>
                <dd>
                  <a href={`tel:${l.phone}`} className="num font-bold underline underline-offset-4">
                    {displayIsraeliPhone(l.phone)}
                  </a>
                </dd>
              </div>
              {l.email && (
                <div>
                  <dt className="text-xs text-iron">דוא״ל</dt>
                  <dd>
                    <a href={`mailto:${l.email}`} className="font-bold underline underline-offset-4" dir="ltr">
                      {l.email}
                    </a>
                  </dd>
                </div>
              )}
              {l.company && (
                <div>
                  <dt className="text-xs text-iron">חברה</dt>
                  <dd>{l.company}</dd>
                </div>
              )}
              <div>
                <dt className="text-xs text-iron">הסכמה לדיוור</dt>
                <dd>{l.consentMarketing ? `כן (${fmtDate(l.consentMarketingAt)})` : "לא"}</dd>
              </div>
              {l.utm && (
                <div>
                  <dt className="text-xs text-iron">מקור (UTM)</dt>
                  <dd className="text-sm" dir="ltr">
                    {Object.entries(l.utm)
                      .map(([k, v]) => `${k}=${v}`)
                      .join(" · ")}
                  </dd>
                </div>
              )}
            </dl>
          </section>

          <section aria-labelledby="h-status" className="rounded-[var(--radius-md)] border border-line bg-chalk p-6">
            <h2 id="h-status" className="text-lg font-extrabold">
              סטטוס טיפול
            </h2>
            <form action={`/admin/api/leads/${l.id}/status`} method="post" className="mt-4 flex flex-wrap items-end gap-3">
              <label className="block text-sm font-semibold" htmlFor="st">
                סטטוס
                <select id="st" name="status" defaultValue={l.status} className="mt-1 block min-h-11 rounded-[var(--radius-sm)] border border-[#cfcac1] bg-chalk px-3">
                  {STATUSES.map(([v, label]) => (
                    <option key={v} value={v}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" className="min-h-11 rounded-full border border-ink px-5 font-semibold hover:bg-ink hover:text-chalk">
                עדכון
              </button>
            </form>
          </section>

          <section aria-labelledby="h-del" className="rounded-[var(--radius-md)] border border-line bg-chalk p-6">
            <h2 id="h-del" className="text-lg font-extrabold">
              מסירה
            </h2>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt>מייל לצוות</dt>
                <dd>{deliveryBadge(l.delivery.team)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>עותק ללקוח</dt>
                <dd>{deliveryBadge(l.delivery.customer)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>ספק · ניסיונות</dt>
                <dd>
                  {l.delivery.provider} · <span className="num">{l.delivery.attempts}</span>
                </dd>
              </div>
            </dl>
            {messages.length > 0 && (
              <ul className="mt-4 space-y-1 border-t border-line pt-4 text-sm">
                {messages.map((m) => (
                  <li key={m.id}>
                    <Link href={`/admin/outbox?id=${m.id}`} className="underline underline-offset-4">
                      {m.channel} · {m.tag}
                    </Link>{" "}
                    <span className="text-iron">({m.status})</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </AdminShell>
  );
}
