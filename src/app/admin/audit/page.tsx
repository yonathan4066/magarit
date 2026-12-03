import type { Metadata } from "next";
import { requireAdmin } from "@/lib/server/admin-auth";
import { auditLog } from "@/lib/server/audit";
import { AdminShell, Badge, DataTable, fmtDate, td } from "../_components/ui";

export const metadata: Metadata = { title: "יומן ביקורת" };
export const dynamic = "force-dynamic";

export default async function AdminAudit() {
  await requireAdmin();
  const list = (await auditLog.readAll(1000)).reverse();
  return (
    <AdminShell active="audit" title="יומן ביקורת" subtitle="רישום append-only של כניסות, אישורי עיצוב, מחיקות ופניות. ללא PII — מזהים ותמצית IP מגובבת בלבד.">
      <DataTable caption="יומן ביקורת" head={["זמן", "פעולה", "גורם", "יעד", "פרטים", "IP#"]} empty={!list.length}>
        {list.slice(0, 500).map((e, i) => (
          <tr key={`${e.ts}-${i}`}>
            <td className={td}>{fmtDate(e.ts)}</td>
            <td className={td}>
              <Badge tone={e.action.includes("failed") ? "danger" : e.action.startsWith("approval") ? "ok" : e.action.includes("deleted") ? "warn" : "neutral"}>{e.action}</Badge>
            </td>
            <td className={td}>{e.actor}</td>
            <td className={td}>
              <code className="font-mono text-xs" dir="ltr">
                {e.target ?? "—"}
              </code>
            </td>
            <td className={td}>
              <code className="font-mono text-xs" dir="ltr">
                {e.detail ? JSON.stringify(e.detail) : ""}
              </code>
            </td>
            <td className={td}>
              <code className="font-mono text-xs">{e.ipHash ?? ""}</code>
            </td>
          </tr>
        ))}
      </DataTable>
    </AdminShell>
  );
}
