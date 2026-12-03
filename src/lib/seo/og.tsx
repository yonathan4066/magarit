import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type React from "react";

export const OG_SIZE = { width: 1200, height: 630 } as const;

/**
 * satori (מנוע ImageResponse) אינו קורא WOFF2 — רק TTF/OTF/WOFF. לכן אי אפשר להשתמש ישירות ב-woff2 שב-public/fonts.
 * ברירת מחדל: Liberation Sans Bold (SIL OFL, תומך בעברית, תואם-מטריקות ל-Arial) מ-src/lib/seo/og-fonts.
 * לקבלת Heebo מדויק: להמיר את ה-woff2 ל-TTF סטטי במשקל 800 ולשמור כ-og-fonts/heebo-800.ttf — הקוד יעדיף אותו אוטומטית.
 */
async function loadFont(): Promise<{ name: string; data: Buffer }> {
  const dir = join(process.cwd(), "src", "lib", "seo", "og-fonts");
  try {
    return { name: "Heebo", data: await readFile(join(dir, "heebo-800.ttf")) };
  } catch {
    return { name: "Liberation Sans", data: await readFile(join(dir, "LiberationSans-Bold.ttf")) };
  }
}

/**
 * satori אינו מבצע סידור דו-כיווני (bidi): עברית נפרסת משמאל לימין ונראית הפוכה.
 * לכן מסדרים "סדר חזותי" ידנית — הפיכת המחרוזת, והחזרת רצפים לטיניים/ספרות לסדרם — ומציגים ב-direction:ltr
 * עם יישור לימין. עובד לשורות שאינן מכילות סוגריים (שמתהפכים). פיצול לשורות נעשה לפני ההפיכה.
 */
export function visual(s: string): string {
  const rev = [...s].reverse().join("");
  return rev.replace(/[A-Za-z0-9][A-Za-z0-9 .\-+/:]*[A-Za-z0-9]|[A-Za-z0-9]/g, (m) => [...m].reverse().join(""));
}

function wrapWords(text: string, maxChars: number): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const w of text.split(/\s+/)) {
    if (cur && (cur + " " + w).length > maxChars) {
      lines.push(cur);
      cur = w;
    } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** שורת טקסט בסדר חזותי, מיושרת לימין. */
function Line({ text, style }: { text: string; style?: React.CSSProperties }) {
  return <div style={{ display: "flex", justifyContent: "flex-end", direction: "ltr", ...style }}>{visual(text)}</div>;
}

/**
 * תמונת שיתוף בעלת מראה מותג (לילה + ענבר LED + קו מידה), עם גופן עם תמיכה בעברית (ראו loadFont).
 * title/subtitle/eyebrow אופציונליים — משמשים גם לתמונות לפי עמוד.
 */
export async function brandImage({ eyebrow, title, subtitle, footer }: { eyebrow?: string; title: string; subtitle?: string; footer?: string }) {
  const f = await loadFont();
  const amber = "#ffb547";
  const longest = Math.max(...title.split("\n").map((l) => l.length));
  const size = longest <= 14 ? 120 : longest <= 22 ? 96 : longest <= 34 ? 76 : 60;
  const titleLines = title.split("\n").flatMap((l) => wrapWords(l, Math.floor(1056 / (size * 0.6))));
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#0a0a0b",
          padding: "64px 72px",
          color: "#fbfaf8",
          fontFamily: f.name,
          direction: "ltr",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 30, color: "#b9bcc2" }}>
          {eyebrow ? <span style={{ color: amber, display: "flex" }}>{visual(eyebrow)}</span> : <span />}
          <div style={{ display: "flex", alignItems: "baseline", gap: 14, direction: "ltr" }}>
            <span style={{ fontSize: 32, display: "flex" }}>{visual("מימד")}</span>
            <span style={{ fontSize: 40, color: "#fbfaf8", display: "flex" }}>{visual("מאגרית")}</span>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {titleLines.map((l) => (
              <Line
                key={l}
                text={l}
                style={{
                  fontSize: size,
                  lineHeight: 1.08,
                  color: "#ffd59a",
                  textShadow: "0 0 28px rgba(255,181,71,0.55), 0 0 90px rgba(255,181,71,0.3)",
                }}
              />
            ))}
          </div>
          {subtitle ? <Line text={subtitle} style={{ fontSize: 38, color: "#d9d7d2" }} /> : null}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 2, height: 22, background: "#8b8e95" }} />
            <div style={{ flex: 1, height: 2, background: "#3a3a40" }} />
            <div style={{ width: 2, height: 22, background: "#8b8e95" }} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28, color: "#b9bcc2" }}>
            <span style={{ color: "#8b8e95", display: "flex" }}>Magarit Studio</span>
            <span style={{ display: "flex" }}>{visual(footer ?? "תכנון, ייצור והתקנת שילוט · מעל 30 שנות ניסיון")}</span>
          </div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [{ name: f.name, data: f.data, weight: 800, style: "normal" }],
    },
  );
}
