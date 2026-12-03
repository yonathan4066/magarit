"use client";

import { Globe } from "lucide-react";
import type { BrandScan } from "./useStudioSession";

export async function scanBrand(url: string): Promise<BrandScan> {
  try {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 12_000);
    const res = await fetch("/api/brand-scan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url }),
      signal: ac.signal,
    });
    clearTimeout(t);
    const b = (await res.json().catch(() => null)) as Partial<BrandScan> & { ok?: boolean } | null;
    if (!res.ok || !b?.ok) return { url, ok: false };
    return {
      url,
      ok: true,
      title: b.title,
      description: b.description,
      themeColor: b.themeColor,
      colors: (b.colors ?? []).filter((c) => /^#[0-9a-f]{3,8}$/i.test(c)).slice(0, 6),
      logo: b.logo && b.logo.startsWith("/") ? b.logo : undefined,
    };
  } catch {
    return { url, ok: false };
  }
}

export function BrandCard({ brand, onUse }: { brand: BrandScan; onUse: (b: BrandScan) => void }) {
  const host = brand.url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const colors = [...new Set([...(brand.themeColor ? [brand.themeColor] : []), ...(brand.colors ?? [])])].slice(0, 6);
  if (!brand.ok)
    return (
      <p className="flex items-center gap-2 self-end text-xs text-steel">
        <Globe className="size-3.5" aria-hidden />
        לא הצלחנו לקרוא את {host} — אפשר לצרף לוגו במקום.
      </p>
    );
  return (
    <div className="ms-auto w-full max-w-[85%] rounded-md border border-iron/60 bg-graphite p-3.5">
      <p className="flex items-center gap-2 text-xs text-steel">
        <Globe className="size-3.5" aria-hidden />
        <span dir="ltr">{host}</span>
      </p>
      {brand.title && <p className="mt-1.5 text-sm font-medium text-chalk">{brand.title}</p>}
      {colors.length > 0 && (
        <div className="mt-3 flex items-center gap-3">
          <ul className="flex" aria-label="צבעי המותג שזוהו">
            {colors.map((c) => (
              <li key={c} className="-ms-1 first:ms-0">
                <span className="block size-6 rounded-full ring-2 ring-graphite" style={{ background: c }} title={c} />
              </li>
            ))}
          </ul>
          {colors.length >= 2 && (
            <button type="button" onClick={() => onUse(brand)} className="ms-auto text-xs text-amber underline decoration-amber/30 underline-offset-4 hover:decoration-amber">
              להשתמש בצבעים האלה
            </button>
          )}
        </div>
      )}
    </div>
  );
}
