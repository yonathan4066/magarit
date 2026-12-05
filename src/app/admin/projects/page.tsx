import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/server/admin-auth";
import { projects } from "@/lib/server/projects";
import { AdminShell, Badge, DataTable, fmtDate, td } from "../_components/ui";

export const metadata: Metadata = { title: "פרויקטים" };
export const dynamic = "force-dynamic";

const JOURNEY: Record<string, string> = { "store-sign": "שלט לחנות", banner: "שמשונית", parking: "חניון", "window-decal": "מדבקות לחלון", general: "כללי" };

export default async function AdminProjects() {
  await requireAdmin();
  const list = (await projects.all()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return (
    <AdminShell active="projects" title="פרויקטים" subtitle="פרויקטים שנשמרו מהסטודיו. הקישור הציבורי נגיש רק למי שמחזיק במזהה (לא ניתן לניחוש).">
      <DataTable caption="פרויקטים שמורים" head={["עודכן", "פרויקט", "מסע", "מידות", "קבצים", "סטטוס", "אישורים"]} empty={!list.length}>
        {list.map((s) => {
          const p = s.project;
          return (
            <tr key={s.id} className="hover:bg-paper/50">
              <td className={td}>{fmtDate(s.updatedAt)}</td>
              <td className={td}>
                <Link href={`/project/${s.id}`} className="font-semibold underline-offset-4 hover:underline">
                  {p.text ? `«${p.text}»` : p.productName || "ללא טקסט"}
                </Link>
                <span className="block font-mono text-xs text-steel" dir="ltr">
                  {s.id}
                </span>
              </td>
              <td className={td}>{JOURNEY[p.journey] ?? p.journey}</td>
              <td className={td}>{p.widthCm && p.heightCm ? <span className="num">{`${p.widthCm} × ${p.heightCm}`}</span> : "—"}</td>
              <td className={td}>
                <span className="num">{p.attachments.length}</span>
              </td>
              <td className={td}>
                {s.status === "approved" ? <Badge tone="ok">עיצוב אושר</Badge> : s.status === "quote-requested" ? <Badge tone="warm">ביקש הצעה</Badge> : <Badge>טיוטה</Badge>}
                {p.needsHuman && <span className="ms-1"><Badge tone="ink">מומחה</Badge></span>}
              </td>
              <td className={td}>
                {s.approvals.length ? (
                  <span title={s.approvals.at(-1)!.hash}>
                    {s.approvals.at(-1)!.signerName} · {fmtDate(s.approvals.at(-1)!.signedAt)} · <span className="font-mono text-xs">{s.approvals.at(-1)!.hash.slice(0, 10)}…</span>
                  </span>
                ) : (
                  "—"
                )}
              </td>
            </tr>
          );
        })}
      </DataTable>
    </AdminShell>
  );
}
