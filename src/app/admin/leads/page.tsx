import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/server/admin-auth";
import { leads } from "@/lib/server/leads";
import { displayIsraeliPhone } from "@/components/forms/phone";
import { AdminShell, Badge, DataTable, deliveryBadge, fmtDate, td, tierBadge } from "../_components/ui";

export const metadata: Metadata = { title: "לידים" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { new: "חדש", contacted: "נוצר קשר", quoted: "נשלחה הצעה", won: "נסגר", lost: "לא רלוונטי" };

export default async function AdminLeads({ searchParams }: { searchParams: Promise<{ tier?: string }> }) {
  await requireAdmin();
  const { tier } = await searchParams;
  const all = (await leads.all()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const list = tier && ["hot", "warm", "cold"].includes(tier) ? all.filter((l) => l.tier === tier) : all;
  const filters = [
    { v: "", label: `הכול (${all.length})` },
    { v: "hot", label: `חמים (${all.filter((l) => l.tier === "hot").length})` },
    { v: "warm", label: `פושרים (${all.filter((l) => l.tier === "warm").length})` },
    { v: "cold", label: `קרים (${all.filter((l) => l.tier === "cold").length})` },
  ];
  return (
    <AdminShell active="leads" title="לידים" subtitle="כל פנייה נשמרת לפני ניסיון המסירה — גם אם המייל נכשל, הליד כאן.">
      <nav aria-label="סינון לפי דירוג" className="mb-5 flex flex-wrap gap-2">
        {filters.map((f) => (
          <Link
            key={f.v}
            href={f.v ? `/admin/leads?tier=${f.v}` : "/admin/leads"}
            aria-current={(tier ?? "") === f.v ? "page" : undefined}
            className="rounded-full border border-line bg-chalk px-3.5 py-1.5 text-sm font-medium aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-chalk"
          >
            {f.label}
          </Link>
        ))}
      </nav>
      <DataTable caption="רשימת לידים" head={["תאריך", "לקוח", "טלפון", "סוג", "ציון", "נציג", "סטטוס", "מסירה לצוות"]} empty={!list.length}>
        {list.map((l) => (
          <tr key={l.id} className="hover:bg-paper/50">
            <td className={td}>{fmtDate(l.createdAt)}</td>
            <td className={td}>
              <Link href={`/admin/leads/${l.id}`} className="font-semibold underline-offset-4 hover:underline">
                {l.name}
              </Link>
              {l.company && <span className="block text-xs text-iron">{l.company}</span>}
            </td>
            <td className={td}>
              <a href={`tel:${l.phone}`} className="num underline-offset-4 hover:underline">
                {displayIsraeliPhone(l.phone)}
              </a>
            </td>
            <td className={td}>{l.kind === "quote" ? "הצעת מחיר" : "צור קשר"}{l.projectId && <span className="block text-xs text-iron">עם מפרט</span>}</td>
            <td className={td}>
              <span className="num me-2 font-bold">{l.score}</span>
              {tierBadge(l.tier)}
            </td>
            <td className={td}>{l.needsHuman ? <Badge tone="ink">לחזור</Badge> : "—"}</td>
            <td className={td}>{STATUS[l.status] ?? l.status}</td>
            <td className={td}>{deliveryBadge(l.delivery.team)}</td>
          </tr>
        ))}
      </DataTable>
    </AdminShell>
  );
}
