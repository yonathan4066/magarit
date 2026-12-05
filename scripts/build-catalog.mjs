// Parses the user-supplied catalog CSV parts (source-materials/catalog-csv) into src/data/catalog.json
import fs from "node:fs";
import path from "node:path";

function parseCSV(text) {
  const rows = []; let row = []; let field = ""; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((f) => f.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); if (row.some((f) => f.trim() !== "")) rows.push(row); }
  return rows;
}
const dir = "source-materials/catalog-csv";
const files = fs.readdirSync(dir).filter((f) => f.startsWith("tab3")).sort();
const items = new Map();
for (const f of files) {
  let text = fs.readFileSync(path.join(dir, f), "utf8");
  const m = text.match(/```csv\n([\s\S]*?)```/);
  if (m) text = m[1];
  for (const r of parseCSV(text)) {
    if (r[0] === "ID") continue;
    const id = Number(r[0]);
    if (!Number.isFinite(id)) { console.warn("skip row", f, r[0]?.slice(0, 40)); continue; }
    if (r.length !== 14) console.warn("row", id, "has", r.length, "cols in", f);
    items.set(id, r);
  }
}
const ids = [...items.keys()].sort((a, b) => a - b);
console.log("count", ids.length, "min", ids[0], "max", ids.at(-1));
const missing = []; for (let i = 1; i <= 200; i++) if (!items.has(i)) missing.push(i);
console.log("missing", missing.length ? `${missing[0]}..${missing.at(-1)} (${missing.length})` : "none");
console.log(JSON.stringify(missing));

// ── Structured output ───────────────────────────────────────────
const catRows = parseCSV(fs.readFileSync(path.join(dir, "tab1-dashboard-categories.csv"), "utf8")).slice(1).filter((r) => /^\d+$/.test(r[0]));
const catSlugs = {
  1: "illuminated-lightboxes", 2: "3d-letters-cnc", 3: "non-illuminated-outdoor", 4: "interior-office-branding",
  5: "large-format-banners", 6: "large-format-stickers", 7: "vehicle-branding", 8: "wayfinding-parking-safety",
  9: "exhibitions-pos", 10: "engraving-plaques", 11: "national-rebranding", 12: "industry-solutions",
};
const categories = catRows.map((r) => ({
  id: Number(r[0]), slug: catSlugs[Number(r[0])], name: r[1], idRange: r[2], plannedCount: Number(r[3]),
  routeCounts: { online: Number(r[4]), hybrid: Number(r[5]), measure: Number(r[6]) }, kind: r[7],
}));
const catByName = new Map(categories.map((c) => [c.name, c]));
const routeOf = (s) => (s.startsWith("אונליין") ? "online" : s.startsWith("היברידי") ? "hybrid" : "measure");
const envOf = (s) => (s.includes("פנים וחוץ") ? "both" : s.includes("חוץ") ? "outdoor" : s.includes("פנים") ? "indoor" : "both");
const lightOf = (s) => (s.startsWith("לא מואר") ? "none" : s.includes("אופציונלי") || s.includes("אופציה") ? "optional" : "lit");
const products = ids.map((id) => {
  const r = items.get(id);
  const cat = catByName.get(r[1].trim());
  if (!cat) console.warn("unknown category for", id, r[1]);
  return {
    id, categoryId: cat?.id ?? null, nameHe: r[2].trim(), nameEn: r[3].trim(), description: r[4].trim(),
    materials: r[5].trim(), environmentLabel: r[6].trim(), environment: envOf(r[6]), lightingLabel: r[7].trim(), lighting: lightOf(r[7].trim()),
    orderRouteLabel: r[8].trim(), orderRoute: routeOf(r[8].trim()), pricingMethod: r[9].trim(), chatQuestions: r[10].trim(),
    upsell: r[11].trim(), seoKeyword: r[12].trim(), slug: r[13].trim(), source: "catalog-csv",
  };
});
// Item 108 is referenced explicitly in the catalog usage guide (source-materials/02-catalog-200-usage-guide.md)
// but its CSV part (items 76–150) was not supplied. We include ONLY the facts the guide states.
if (!items.has(108)) {
  products.push({
    id: 108, categoryId: 8, nameHe: "שלט חניון סטנדרטי", nameEn: "Standard Parking Sign",
    description: "שלט לחניון לסימון כניסה, יציאה, כיווני נסיעה וחניות. הכיתוב, כיוון החצים, אופן העיגון והצורך במחזיר אור נקבעים לפי המיקום והשימוש. המלצה מקצועית: בשלט בגודל של כמטר על מטר מומלץ לשקול לוח אלוקובונד 3 מ״מ במקום פח — הוא אינו מחליד, קל יותר להתקנה ונראה נקי יותר.",
    materials: "פח או אלוקובונד 3 מ״מ, הדפסה/חיתוך ויניל, מחזיר אור לפי הצורך", environmentLabel: "חוץ", environment: "outdoor",
    lightingLabel: "לא מואר", lighting: "none", orderRouteLabel: "אונליין + משלוח", orderRoute: "online", pricingMethod: "לפי יחידה ומידה",
    chatQuestions: "כיתוב, כיוון חצים, מידות, כמות, חורי עיגון, מחזיר אור", upsell: "במידה 1x1 מטר — אלוקובונד 3 מ״מ במקום פח: לא מחליד, קל יותר להתקנה ונראה נקי יותר",
    seoKeyword: "שלטים לחניון", slug: "standard-parking-sign", source: "usage-guide-derived",
  });
}
products.sort((a, b) => a.id - b.id);
const flowRows = parseCSV(fs.readFileSync(path.join(dir, "tab2-chat-flow.csv"), "utf8"));
const chatFlow = flowRows.slice(1).map((r) => ({ route: routeOf(r[0]), label: r[0], steps: r.slice(1, 7), destination: r[7] }));
for (const c of categories) c.availableCount = products.filter((p) => p.categoryId === c.id).length;
fs.mkdirSync("src/data", { recursive: true });
fs.writeFileSync("src/data/catalog.json", JSON.stringify({ generatedFrom: "source-materials/catalog-csv", missingIds: missing.filter((i) => i !== 108), categories, products, chatFlow }, null, 1));
const slugs = new Set(); for (const p of products) { if (slugs.has(p.slug)) console.warn("dup slug", p.slug); slugs.add(p.slug); }
console.log("wrote", products.length, "products;", categories.map((c) => `${c.id}:${c.availableCount}/${c.plannedCount}`).join(" "));
