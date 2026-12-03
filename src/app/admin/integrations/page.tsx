import type { Metadata } from "next";
import { requireAdmin } from "@/lib/server/admin-auth";
import { integrationsStatus } from "@/lib/integrations/status";
import { AdminShell, Badge, DataTable, td } from "../_components/ui";

export const metadata: Metadata = { title: "אינטגרציות" };
export const dynamic = "force-dynamic";

export default async function AdminIntegrations() {
  await requireAdmin();
  const list = integrationsStatus();
  return (
    <AdminShell active="integrations" title="אינטגרציות" subtitle="כל חיבור חיצוני מוכן לחיבור ומסומן LIVE / MOCK. ערכי המפתחות לעולם אינם מוצגים — רק שמות המשתנים.">
      <DataTable caption="מצב אינטגרציות" head={["שירות", "מצב", "משתני סביבה להפעלה", "תיאור"]}>
        {list.map((i) => (
          <tr key={i.id}>
            <td className={`${td} font-semibold`}>{i.name}</td>
            <td className={td}>{i.mode === "live" ? <Badge tone="ok">LIVE</Badge> : <Badge tone="warn">MOCK</Badge>}</td>
            <td className={td}>
              {i.env.length ? (
                <ul className="space-y-0.5" dir="ltr">
                  {i.env.map((e) => (
                    <li key={e}>
                      <code className="font-mono text-xs">{e}</code>
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="text-sm text-iron">{i.note ?? "—"}</span>
              )}
            </td>
            <td className={`${td} text-iron`}>{i.description}</td>
          </tr>
        ))}
      </DataTable>
    </AdminShell>
  );
}
