import type { Metadata } from "next";
import { requireAdmin } from "@/lib/server/admin-auth";
import { uploads } from "@/lib/server/uploads";
import { AdminShell, Badge, DataTable, fmtDate, td } from "../_components/ui";

export const metadata: Metadata = { title: "קבצים" };
export const dynamic = "force-dynamic";

const KIND: Record<string, string> = { "storefront-photo": "תמונת חזית", "site-photo": "תמונת אתר", logo: "לוגו", "brand-book": "ספר מותג", "design-file": "קובץ עיצוב", "voice-note": "הקלטה", other: "אחר" };
const RASTER = new Set(["jpeg", "png", "webp", "gif", "avif"]);

export default async function AdminUploads() {
  await requireAdmin();
  const list = (await uploads.all()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <AdminShell active="uploads" title="קבצים" subtitle="נבדקו לפי חתימת בייטים (לא לפי סיומת), נשמרו בשם אקראי, ותמונות נוקו ממטא-דאטה (EXIF/GPS).">
      <DataTable caption="קבצים שהועלו" head={["", "תאריך", "שם", "סוג", "פורמט", "גודל", "מידות", "בדיקות"]} empty={!list.length}>
        {list.map((u) => (
          <tr key={u.id} className="hover:bg-paper/50">
            <td className={td}>
              {RASTER.has(u.type) || u.type === "svg" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/uploads/${u.id}`} alt="" width={56} height={56} loading="lazy" className="size-14 rounded-[var(--radius-xs)] border border-line bg-paper object-contain" />
              ) : (
                <span className="grid size-14 place-items-center rounded-[var(--radius-xs)] border border-line bg-paper text-xs font-bold uppercase text-iron">{u.ext}</span>
              )}
            </td>
            <td className={td}>{fmtDate(u.createdAt)}</td>
            <td className={td}>
              <a href={`/api/uploads/${u.id}`} className="font-semibold underline-offset-4 hover:underline" target="_blank" rel="noopener noreferrer">
                {u.name}
              </a>
              {u.projectId && <span className="block font-mono text-xs text-steel" dir="ltr">project {u.projectId.slice(0, 8)}…</span>}
            </td>
            <td className={td}>{KIND[u.kind] ?? u.kind}</td>
            <td className={td}>
              <code className="font-mono text-xs">{u.mime}</code>
              {u.sanitized && <span className="block text-xs text-ok">נוקה מ-EXIF</span>}
            </td>
            <td className={td}>
              <span className="num">{(u.size / 1024).toFixed(0)} KB</span>
            </td>
            <td className={td}>{u.width && u.height ? <span className="num">{`${u.width}×${u.height}`}</span> : "—"}</td>
            <td className={td}>{u.warnings.length ? u.warnings.map((w) => <span key={w} className="mb-1 block"><Badge tone="warn">{w}</Badge></span>) : <Badge tone="ok">תקין</Badge>}</td>
          </tr>
        ))}
      </DataTable>
    </AdminShell>
  );
}
