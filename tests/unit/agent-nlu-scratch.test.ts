import { test } from "vitest";
import { extract } from "@/lib/agent/nlu";
const cases = [
  "אני צריך 4 שלטים לחניון 1 על 1 מטר מפח שיהיה כתוב יציאה עם חץ שמאלה",
  "1x1 מ׳", "100 על 100", "3 מטר על 80 ס״מ", "120X60", "רוחב 2.5 מטר", "מטר על מטר", "שלושה שלטים", "שמשונית 3 על 1 עם טבעות, אין לי עיצוב",
  "בעצם 2 על 1", "אני רוצה 1 על 1 או 2 על 2", "שלט לחנות בגדים בתל אביב, אותיות מוארות, שם החנות \"לולו\"", "אני רוצה לדבר עם נציג", "צריך בילבורד על הכביש", "מסך לד לחזית",
  "לא פח, בעצם אלוקובונד", "3 ס\"מ על 2 ס\"מ", "רשת של 12 סניפים צריכה להחליף שילוט", "האתר שלנו www.lulu.co.il",
];
test("scratch", () => {
  for (const c of cases) { const e = extract(c); process.stdout.write(c + " => " + JSON.stringify({ j: e.journey, d: e.dims, w: e.widthCm, q: e.quantity, t: e.text, a: e.arrow, m: e.material, s: e.style, l: e.lighting, i: e.intents, br: e.branches, city: e.city, url: e.websiteUrl, g: e.grommets, f: e.hasPrintReadyFile, sus: e.suspiciousDims }) + "\n"); }
});
