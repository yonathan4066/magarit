import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/server/admin-auth";
import { leads } from "@/lib/server/leads";
import { projects } from "@/lib/server/projects";
import { uploads } from "@/lib/server/uploads";
import { log } from "@/lib/server/store";
import { aiStats, funnel, type AiUsageLike, type EventLike } from "@/lib/server/admin-metrics";
import { outboxLog } from "@/lib/integrations/outbox";
import { integrationsStatus } from "@/lib/integrations/status";
import { AdminShell, Badge, DataTable, Stat, fmtDate, td, tierBadge, deliveryBadge } from "./_components/ui";

export const metadata: Metadata = { title: "לוח בקרה" };
export const dynamic = "force-dynamic";

export default async function AdminDashboard() {
  await requireAdmin();
  const [allLeads, allProjects, allUploads, events, ai, outbox] = await Promise.all([
    leads.all(),
    projects.all(),
    uploads.all(),
    log<EventLike>("events").readAll(50_000),
    log<AiUsageLike>("ai-usage").readAll(50_000),
    outboxLog.readAll(2000),
  ]);
  const sortedLeads = [...allLeads].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const hot = allLeads.filter((l) => l.tier === "hot").length;
  const human = allLeads.filter((l) => l.needsHuman && l.status === "new").length;
  const failed = allLeads.filter((l) => l.delivery.team === "failed").length;
  const approvals = allProjects.reduce((s, p) => s + p.approvals.length, 0);
  const f = funnel(events);
  const a = aiStats(ai);
  const live = integrationsStatus().filter((i) => i.mode === "live").length;

  return (
    <AdminShell active="dashboard" title="לוח בקרה" subtitle="תמונת מצב מקומית: פניות, משפך המרה מהסטודיו ושימוש במנוע ה-AI.">
      <section aria-labelledby="h-leads">
        <h2 id="h-leads" className="sr-only">
          לידים
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="לידים" value={allLeads.length} hint={`${hot} חמים`} />
          <Stat label="ממתינים לשיחת נציג" value={human} tone={human ? "warn" : undefined} hint="needsHuman · סטטוס חדש" />
          <Stat label="מסירה נכשלה" value={failed} tone={failed ? "warn" : "ok"} hint="נשמרו אך לא נשלחו במייל" />
          <Stat label="פרויקטים שמורים" value={allProjects.length} hint={`${approvals} אישורי עיצוב · ${allUploads.length} קבצים`} />
        </div>
      </section>

      <div className="mt-10 grid gap-8 xl:grid-cols-2">
        <section aria-labelledby="h-funnel" className="rounded-[var(--radius-md)] border border-line bg-chalk p-6">
          <h2 id="h-funnel" className="text-lg font-extrabold">
            משפך המרה (סשנים ייחודיים)
          </h2>
          <p className="mt-1 text-sm text-iron">מבוסס אירועים מ-/api/events — נאספים רק ממבקרים שאישרו אנליטיקס.</p>
          <ol className="mt-6 space-y-5">
            {f.map((s, i) => (
              <li key={s.name}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">
                    {i + 1}. {s.label} <code className="ms-1 font-mono text-xs text-steel">{s.name}</code>
                  </span>
                  <span className="num font-serif text-2xl font-semibold">{s.sessions}</span>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-paper" aria-hidden>
                  <div className="h-full rounded-full bg-ink" style={{ width: `${Math.max(s.ofStart, s.sessions ? 2 : 0)}%` }} />
                </div>
                <p className="mt-1 text-xs text-iron">
                  {i === 0 ? "בסיס המשפך" : (
                    <>
                      <span className="num">{s.ofPrev}%</span> מהשלב הקודם · <span className="num">{s.ofStart}%</span> מתחילת המשפך
                    </>
                  )}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="h-ai" className="rounded-[var(--radius-md)] border border-line bg-chalk p-6">
          <h2 id="h-ai" className="text-lg font-extrabold">
            שימוש ב-AI
          </h2>
          <p className="mt-1 text-sm text-iron">מתוך log(&apos;ai-usage&apos;) — ללא תוכן שיחות.</p>
          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
            {[
              ["תורות שיחה", a.turns],
              ["סשנים", a.sessions],
              ["זמן תגובה ממוצע", `${a.avgLatencyMs} ms`],
              ["p95", `${a.p95LatencyMs} ms`],
              ["LLM / מקומי", `${a.llmPct}% / ${a.localPct}%`],
              ["נפילות ל-Fallback", a.fallbacks],
              ["העברה לנציג (סשנים)", `${a.handoffSessionsPct}%`],
              ["עלות משוערת", `$${a.costUsd.toFixed(4)}`],
              ["עלות לסשן", `$${a.costPerSessionUsd.toFixed(4)}`],
            ].map(([k, v]) => (
              <div key={String(k)}>
                <dt className="text-xs font-medium text-iron">{k}</dt>
                <dd className="num mt-1 text-lg font-bold">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section aria-labelledby="h-recent" className="mt-10">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 id="h-recent" className="text-lg font-extrabold">
            לידים אחרונים
          </h2>
          <Link href="/admin/leads" className="text-sm font-semibold text-amber-deep underline underline-offset-4">
            לכל הלידים
          </Link>
        </div>
        <DataTable caption="לידים אחרונים" head={["תאריך", "שם", "סוג", "ציון", "נציג", "מסירה"]} empty={!sortedLeads.length}>
          {sortedLeads.slice(0, 6).map((l) => (
            <tr key={l.id} className="hover:bg-paper/50">
              <td className={td}>{fmtDate(l.createdAt)}</td>
              <td className={td}>
                <Link href={`/admin/leads/${l.id}`} className="font-semibold underline-offset-4 hover:underline">
                  {l.name}
                </Link>
                {l.company && <span className="block text-xs text-iron">{l.company}</span>}
              </td>
              <td className={td}>{l.kind === "quote" ? "הצעת מחיר" : "צור קשר"}</td>
              <td className={td}>
                <span className="num me-2 font-bold">{l.score}</span>
                {tierBadge(l.tier)}
              </td>
              <td className={td}>{l.needsHuman ? <Badge tone="ink">לחזור</Badge> : "—"}</td>
              <td className={td}>{deliveryBadge(l.delivery.team)}</td>
            </tr>
          ))}
        </DataTable>
      </section>

      <p className="mt-10 text-sm text-iron">
        אינטגרציות פעילות (LIVE): <span className="num font-bold">{live}</span> · הודעות ב-Outbox: <span className="num font-bold">{outbox.length}</span> ·{" "}
        <Link href="/admin/integrations" className="font-semibold text-amber-deep underline underline-offset-4">
          מצב אינטגרציות
        </Link>
      </p>
    </AdminShell>
  );
}
