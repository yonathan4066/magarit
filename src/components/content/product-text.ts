import { getProduct, productHref, type Product } from "@/lib/catalog";

/** שאלות ה-AI/יועץ → רשימה (פיצול בפסיקים, בלי לפצל בתוך סוגריים). */
export function chatQuestionList(p: Pick<Product, "chatQuestions">): string[] {
  return p.chatQuestions
    .split(/[,،](?![^()]*\))/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * ה"שדרוג החכם" בקטלוג כתוב כהנחיה לצ'אט ("הצע…", "המלץ…"). כאן הוא מוצג ללקוח, בלשון "נציע".
 * הפניות "מוצר N" מוסרות (חלקן בקטלוג מצביעות על פריט לא מתאים).
 */
export function upsellForDisplay(p: Pick<Product, "upsell">): string {
  return p.upsell
    .replace(/^המלצה חכמה לצ['׳]אט:\s*/, "")
    .replace(/,\s*מוצר(?:ים)?\s*\d+(?:\s*(?:או|ו)\s*\d+)?/g, "")
    .replace(/\s*\(מוצר(?:ים)?\s*\d+(?:\s*(?:או|ו)\s*\d+)?\)/g, "")
    .replace(/חובה להמליץ על/g, "נמליץ על")
    .replace(/(?<![\u0590-\u05FF])הצע(?=\s)/g, "נציע")
    .replace(/(?<![\u0590-\u05FF])המלץ(?=\s)/g, "נמליץ")
    .replace(/(?<![\u0590-\u05FF])הפנה(?=\s)/g, "נפנה")
    .replace(/אם הלקוח מבקש/g, "אם אתם מבקשים")
    .replace(/^ללקוח (ש\S+)/, "למי $1")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([),.;])/g, "$1")
    .trim();
}

/** "(מוצר 66)" בתוך תיאור → קישור פנימי לעמוד המוצר. */
export function linkProductRefs(text: string): string {
  return text.replace(/\(מוצר\s*(\d+)\)/g, (m, id) => {
    const p = getProduct(Number(id));
    return p ? `([${p.nameHe.replace(/\s*\(.*$/, "")}](${productHref(p)}))` : "";
  });
}

export const envLabel = { indoor: "פנים", outdoor: "חוץ", both: "פנים וחוץ" } as const;
export const lightingLabel = { lit: "מואר", none: "לא מואר", optional: "תאורה אופציונלית" } as const;

/** תיאור מטא: משפטים מהתיאור עד כ-155 תווים. */
export function metaDescription(p: Pick<Product, "description">, max = 155): string {
  const text = p.description.replace(/\s*טיפ מקצועי:.*$/s, "").replace(/\(מוצר\s*\d+\)/g, "");
  const sentences = text.split(/(?<=[.!?])\s+/);
  let out = "";
  for (const s of sentences) {
    if (out && (out + " " + s).length > max) break;
    out = out ? `${out} ${s}` : s;
    if (out.length >= 110) break;
  }
  if (out.length < 70 && text.trim().length > out.length) {
    // first sentence too short for a useful snippet → take more text, cut on a word boundary
    const t = text.replace(/\s+/g, " ").trim();
    const cut = t.slice(0, max - 1);
    const sp = cut.lastIndexOf(" ");
    return (sp > 70 ? cut.slice(0, sp) : cut).replace(/[\s,.;:—–-]+$/, "") + "…";
  }
  return out.length > max ? out.slice(0, max - 1).trimEnd() + "…" : out;
}

/** מקצר טקסט לגבול תווים בסוף משפט/מילה. */
export function clip(text: string, max = 160): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  return cut.slice(0, sp > 80 ? sp : cut.length).replace(/[,;:–-]\s*$/, "") + "…";
}
