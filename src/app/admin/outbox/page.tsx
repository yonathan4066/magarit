import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/server/admin-auth";
import { outboxLog, readOutboxFile } from "@/lib/integrations/outbox";
import { AdminShell, Badge, DataTable, fmtDate, td } from "../_components/ui";

export const metadata: Metadata = { title: "Outbox" };
export const dynamic = "force-dynamic";

const CHANNEL: Record<string, string> = { email: "דוא״ל", whatsapp: "WhatsApp", crm: "CRM" };

export default async function AdminOutbox({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  await requireAdmin();
  const { id } = await searchParams;
  const all = (await outboxLog.readAll(2000)).reverse();
  const selected = id ? all.find((e) => e.id === id) : all.find((e) => e.channel === "email");
  const content = selected ? await readOutboxFile(selected) : null;
  return (
    <AdminShell active="outbox" title="Outbox" subtitle="כל הודעה שהמערכת הייתה שולחת — בדיוק כפי שהייתה נשלחת. במצב MOCK שום דבר לא יוצא מהשרת.">
      <div className="grid gap-8 2xl:grid-cols-[1fr_1.1fr]">
        <DataTable caption="הודעות יוצאות" head={["זמן", "ערוץ", "נמען", "נושא / תבנית", "מצב"]} empty={!all.length}>
          {all.slice(0, 200).map((e) => (
            <tr key={e.id} className={e.id === selected?.id ? "bg-paper" : "hover:bg-paper/50"}>
              <td className={td}>{fmtDate(e.ts)}</td>
              <td className={td}>{CHANNEL[e.channel] ?? e.channel}</td>
              <td className={td}>
                <span dir="ltr" className="text-sm">
                  {e.to.join(", ")}
                </span>
              </td>
              <td className={td}>
                <Link href={`/admin/outbox?id=${e.id}`} aria-current={e.id === selected?.id ? "true" : undefined} className="font-semibold underline-offset-4 hover:underline">
                  {e.subject || e.tag}
                </Link>
              </td>
              <td className={td}>{e.status === "sent" ? <Badge tone="ok">נשלח</Badge> : e.status === "mocked" ? <Badge tone="warn">MOCK · לא נשלח</Badge> : <Badge tone="danger">נכשל{e.error ? ` · ${e.error}` : ""}</Badge>}</td>
            </tr>
          ))}
        </DataTable>

        <section aria-labelledby="h-preview" className="min-w-0">
          <h2 id="h-preview" className="mb-3 text-lg font-extrabold">
            תצוגה מקדימה
          </h2>
          {!selected || !content ? (
            <p className="rounded-[var(--radius-md)] border border-line bg-chalk p-6 text-iron">בחרו הודעה מהרשימה.</p>
          ) : selected.channel === "email" ? (
            <div className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-chalk">
              <div className="border-b border-line px-4 py-3 text-sm">
                <p>
                  <span className="text-iron">אל:</span> <span dir="ltr">{selected.to.join(", ")}</span>
                </p>
                <p>
                  <span className="text-iron">נושא:</span> <strong>{selected.subject}</strong>
                </p>
              </div>
              {/* sandboxed: no scripts, no same-origin, no navigation */}
              <iframe title={`תצוגת מייל: ${selected.subject ?? ""}`} srcDoc={content} sandbox="" className="h-[900px] w-full bg-paper" />
            </div>
          ) : (
            <pre dir="ltr" className="overflow-auto rounded-[var(--radius-md)] border border-line bg-ink p-5 text-left font-mono text-sm leading-relaxed text-mist">
              {content}
            </pre>
          )}
        </section>
      </div>
    </AdminShell>
  );
}
