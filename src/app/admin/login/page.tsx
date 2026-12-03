import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Wordmark } from "@/components/site/Wordmark";
import { adminDisabledReason, adminEnabled, isAdmin, usingDevFallback } from "@/lib/server/admin-auth";

export const metadata: Metadata = { title: "כניסה" };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  "1": "הסיסמה שגויה.",
  rate: "יותר מדי ניסיונות. נסו שוב בעוד 15 דקות.",
  origin: "בקשה ממקור לא מורשה.",
  disabled: "הניהול מושבת: לא הוגדרה ADMIN_PASSWORD בסביבת הייצור.",
  weak: "הניהול מושבת: ADMIN_PASSWORD בסביבת הייצור קצרה מ-12 תווים. הגדירו סיסמה חזקה יותר.",
};

export default async function AdminLogin({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  if (await isAdmin()) redirect("/admin");
  const { e } = await searchParams;
  const enabled = adminEnabled();
  // own keys only: "?e=constructor" / "?e=toString" must not resolve to Object.prototype members (S6)
  const error = e ? (typeof e === "string" && Object.hasOwn(ERRORS, e) ? ERRORS[e] : ERRORS["1"]) : null;
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-paper px-5 py-16 text-ink">
      <div className="w-full max-w-[420px]">
        <Wordmark className="text-3xl" />
        <div className="mt-10 rounded-[var(--radius-lg)] border border-line bg-chalk p-7">
          <h1 className="text-2xl font-extrabold tracking-tight">כניסה ללוח הניהול</h1>
          <p className="mt-2 text-sm leading-relaxed text-iron">לידים, פרויקטים, קבצים, הודעות יוצאות ומצב האינטגרציות. גישה לצוות מאגרית בלבד.</p>
          {!enabled ? (
            <p role="alert" className="mt-6 rounded-[var(--radius-sm)] border border-danger/40 bg-[#fdf1ef] p-4 text-sm font-medium text-danger">
              {adminDisabledReason() === "weak" ? ERRORS.weak : ERRORS.disabled}
            </p>
          ) : (
            <form action="/admin/api/login" method="post" className="mt-6">
              <label htmlFor="pw" className="block font-semibold">
                סיסמה
              </label>
              <input
                id="pw"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                maxLength={200}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "pw-e" : undefined}
                className="mt-1.5 block min-h-12 w-full rounded-[var(--radius-sm)] border border-[#cfcac1] bg-chalk px-3.5 text-base outline-none focus:border-ink focus:shadow-[0_0_0_3px_rgb(10_10_11/0.08)]"
              />
              {error && (
                <p id="pw-e" role="alert" className="mt-2 text-sm font-medium text-danger">
                  {error}
                </p>
              )}
              <button type="submit" className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-ink px-6 font-bold text-chalk hover:bg-graphite">
                כניסה
              </button>
              {usingDevFallback() && <p className="mt-4 text-xs text-steel">פיתוח מקומי: ללא ADMIN_PASSWORD הסיסמה היא <code className="font-mono">magarit-admin</code>. בייצור — מושבת ללא הגדרה.</p>}
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
