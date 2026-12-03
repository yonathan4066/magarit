import Link from "next/link";
import { Wordmark } from "@/components/site/Wordmark";
import { cn } from "@/lib/utils";
import { usingDevFallback } from "@/lib/server/admin-auth";

export const ADMIN_NAV = [
  { href: "/admin", label: "לוח בקרה", key: "dashboard" },
  { href: "/admin/leads", label: "לידים", key: "leads" },
  { href: "/admin/projects", label: "פרויקטים", key: "projects" },
  { href: "/admin/uploads", label: "קבצים", key: "uploads" },
  { href: "/admin/outbox", label: "Outbox", key: "outbox" },
  { href: "/admin/integrations", label: "אינטגרציות", key: "integrations" },
  { href: "/admin/audit", label: "יומן ביקורת", key: "audit" },
] as const;

export type AdminNavKey = (typeof ADMIN_NAV)[number]["key"];

export function fmtDate(iso: string | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export function AdminShell({ active, title, subtitle, actions, children }: { active: AdminNavKey; title: string; subtitle?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-paper text-ink md:grid md:grid-cols-[240px_1fr]">
      <aside className="border-b border-line bg-chalk md:border-b-0 md:border-e">
        <div className="md:sticky md:top-0">
        <div className="flex items-center justify-between gap-3 px-5 py-4 md:block md:px-6 md:py-6">
          <Link href="/admin" className="block" aria-label="לוח הניהול — מאגרית מימד">
            <Wordmark className="text-xl" />
          </Link>
          <p className="eyebrow mt-0 text-steel md:mt-4">Back-office · מקומי</p>
        </div>
        <nav aria-label="ניווט ניהול" className="overflow-x-auto px-3 pb-3 md:px-3">
          <ul className="flex gap-1 md:flex-col">
            {ADMIN_NAV.map((n) => (
              <li key={n.key}>
                <Link
                  href={n.href}
                  aria-current={n.key === active ? "page" : undefined}
                  className={cn(
                    "block whitespace-nowrap rounded-[var(--radius-sm)] px-3 py-2 text-[0.95rem] font-medium transition",
                    n.key === active ? "bg-ink text-chalk" : "text-iron hover:bg-paper hover:text-ink",
                  )}
                >
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <form action="/admin/api/logout" method="post" className="hidden px-6 pt-4 md:block">
          <button type="submit" className="text-sm font-semibold text-iron underline underline-offset-4 hover:text-ink">
            יציאה
          </button>
        </form>
        </div>
      </aside>
      <main id="main" className="min-w-0 px-5 py-8 md:px-10 md:py-10">
        {usingDevFallback() && (
          <p role="note" className="mb-6 rounded-[var(--radius-sm)] border border-amber-deep/30 bg-[#fff6e6] px-4 py-2.5 text-sm text-amber-deep">
            סביבת פיתוח: הסיסמה היא ברירת המחדל. בייצור חובה להגדיר <code className="font-mono">ADMIN_PASSWORD</code> (בלעדיו הניהול מושבת).
          </p>
        )}
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
          <div>
            <h1 className="text-h2 font-extrabold tracking-[-0.03em]">{title}</h1>
            {subtitle && <p className="mt-2 max-w-2xl text-iron">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-3">
            {actions}
            <form action="/admin/api/logout" method="post" className="md:hidden">
              <button type="submit" className="text-sm font-semibold text-iron underline underline-offset-4">
                יציאה
              </button>
            </form>
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: string; tone?: "warn" | "ok" }) {
  return (
    <div className="rounded-[var(--radius-md)] border border-line bg-chalk p-5">
      <p className="text-sm font-medium text-iron">{label}</p>
      <p className={cn("num mt-2 font-serif text-[2.4rem] font-semibold leading-none tracking-tight", tone === "warn" && "text-danger", tone === "ok" && "text-ok")}>{value}</p>
      {hint && <p className="mt-2 text-xs text-steel">{hint}</p>}
    </div>
  );
}

export function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "hot" | "warm" | "cold" | "ok" | "warn" | "danger" | "ink" }) {
  const cls = {
    neutral: "border-line text-iron",
    hot: "border-danger/40 bg-[#fdf1ef] text-danger",
    warm: "border-amber-deep/30 bg-[#fff6e6] text-amber-deep",
    cold: "border-line bg-paper text-steel",
    ok: "border-ok/30 bg-[#eef7f2] text-ok",
    warn: "border-amber-deep/30 bg-[#fff6e6] text-amber-deep",
    danger: "border-danger/40 bg-[#fdf1ef] text-danger",
    ink: "border-ink bg-ink text-chalk",
  }[tone];
  return <span className={cn("inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold", cls)}>{children}</span>;
}

export function DataTable({ caption, head, children, empty }: { caption: string; head: string[]; children: React.ReactNode; empty?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-[var(--radius-md)] border border-line bg-chalk">
      <table className="w-full min-w-[640px] border-collapse text-start text-[0.92rem]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line bg-paper/60">
            {head.map((h) => (
              <th key={h} scope="col" className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wide text-iron">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
      {empty && <p className="px-4 py-10 text-center text-iron">אין נתונים עדיין.</p>}
    </div>
  );
}

export const td = "px-4 py-3 align-top";

export function deliveryBadge(status: string) {
  if (status === "sent") return <Badge tone="ok">נשלח</Badge>;
  if (status === "mocked") return <Badge tone="warn">הדגמה (MOCK)</Badge>;
  if (status === "skipped") return <Badge>לא נשלח</Badge>;
  return <Badge tone="danger">נכשל</Badge>;
}

export function tierBadge(tier: string) {
  return <Badge tone={tier === "hot" ? "hot" : tier === "warm" ? "warm" : "cold"}>{tier === "hot" ? "חם" : tier === "warm" ? "פושר" : "קר"}</Badge>;
}
