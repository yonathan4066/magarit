import { describe, expect, it } from "vitest";
import { products } from "@/lib/catalog";
import { emptyProject, type ProjectSpec } from "@/lib/agent/types";
import { getPricingProvider, priceTable, pricingInputsMissing, ReviewRequiredPricing, TablePricing, type PriceTable } from "@/lib/pricing";

const product = (id: number) => products.find((p) => p.id === id)!;
const spec = (patch: Partial<ProjectSpec>): ProjectSpec => ({ ...emptyProject("p", "2026-12-03T00:00:00.000Z"), ...patch });

const parkingDone = spec({ journey: "parking", productId: 108, widthCm: 100, heightCm: 100, quantity: 4 });

describe("shipped price table", () => {
  it("is empty and unapproved (D-009) → default provider is review-required", () => {
    expect(Object.keys(priceTable.entries)).toHaveLength(0);
    expect(priceTable.approvedBy).toBeNull();
    expect(getPricingProvider().name).toBe("review-required");
  });
});

describe("ReviewRequiredPricing", () => {
  const pricing = new ReviewRequiredPricing();

  it("never returns a number — explains the catalog pricing method", () => {
    const r = pricing.quote(parkingDone, product(108));
    expect(r).toMatchObject({ status: "requires-review", pricingMethod: product(108).pricingMethod, missingInputs: [], isBinding: false });
    expect(r.explanation).toContain("לפי יחידה ומידה");
    expect(r.explanation).toMatch(/המפרט מוכן לבדיקה/);
    expect(r.explanation).not.toMatch(/\d|₪/);
  });

  it("lists missing inputs in Hebrew", () => {
    const r = pricing.quote(spec({ journey: "parking", productId: 108 }), product(108));
    expect(r.missingInputs).toEqual(["מידות", "כמות"]);
    expect(r.explanation).toMatch(/כדי לתמחר צריך עוד: מידות, כמות/);
  });

  it("measure-route products always need a site survey; store signs do not need a quantity", () => {
    const missing = pricingInputsMissing(spec({ journey: "store-sign", productId: 2, widthCm: 300, heightCm: 80, installation: { needed: true, city: "חיפה" } }), product(2));
    expect(missing).toEqual(["מדידה בשטח ע״י צוות מאגרית"]);
  });

  it("letter-based pricing asks for the text; installation needs a city", () => {
    const missing = pricingInputsMissing(spec({ journey: "store-sign", productId: 16, widthCm: 300, heightCm: 60, installation: { needed: true } }), product(16));
    expect(missing).toEqual(expect.arrayContaining(["הכיתוב / הלוגו (מספר וגובה האותיות)", "עיר ההתקנה"]));
  });

  it("without a product asks for the sign type", () => {
    expect(pricing.quote(spec({}), undefined).missingInputs).toContain("סוג השלט");
  });
});

describe("TablePricing", () => {
  const table: PriceTable = {
    version: 1,
    currency: "ILS",
    vatIncluded: false,
    updatedAt: "2026-12-01",
    approvedBy: "test-fixture",
    conditions: ["fixture condition"],
    entries: {
      "108": {
        productId: 108,
        unit: "unit",
        minCharge: 50,
        tiers: [
          { id: "good", label: "A", spec: "פח", basePrice: 10 },
          { id: "better", label: "B", spec: "אלוקובונד", basePrice: 20 },
        ],
        volumeBreaks: [{ minQty: 4, multiplier: 0.5 }],
        addOns: [{ id: "reflective", label: "מחזיר אור", price: 3, per: "unit" }],
      },
      "64": { productId: 64, unit: "sqm", tiers: [{ id: "good", label: "A", spec: "פלקס", basePrice: 7 }] },
      "2": { productId: 2, unit: "sqm", tiers: [{ id: "good", label: "A", spec: "x", basePrice: 9 }] },
      "16": { productId: 16, unit: "unit", tiers: [{ id: "good", label: "A", spec: "x", basePrice: 0 }] },
    },
  };
  const pricing = new TablePricing(table);

  it("computes non-binding tiered estimates only from configured entries", () => {
    const r = pricing.quote({ ...parkingDone, finishing: { reflective: true } }, product(108));
    expect(r.status).toBe("estimate");
    if (r.status !== "estimate") return;
    expect(r.isBinding).toBe(false);
    // good: max(50, 10*4*0.5=20) + 3*4 = 62 ; better: max(50, 40) + 12 = 62
    expect(r.tiers).toEqual([
      { id: "good", label: "A", spec: "פח", total: 62 },
      { id: "better", label: "B", spec: "אלוקובונד", total: 62 },
    ]);
    expect(r.conditions).toContain("fixture condition");
    expect(r.explanation).toMatch(/אינה הצעה מחייבת/);
  });

  it("per-sqm pricing uses area × quantity", () => {
    const r = pricing.quote(spec({ journey: "banner", productId: 64, widthCm: 300, heightCm: 100, quantity: 2 }), product(64));
    expect(r.status === "estimate" && r.tiers[0].total).toBe(42);
  });

  it("falls back to review for incomplete specs, measure-route products, unusable or missing entries", () => {
    expect(pricing.quote(spec({ journey: "parking", productId: 108 }), product(108)).status).toBe("requires-review");
    expect(pricing.quote(spec({ journey: "store-sign", productId: 2, widthCm: 300, heightCm: 80, installation: { needed: false } }), product(2)).status).toBe("requires-review");
    expect(pricing.quote(spec({ productId: 16, widthCm: 100, heightCm: 30, quantity: 1, text: "x" }), product(16)).status).toBe("requires-review");
    expect(pricing.quote(spec({ productId: 194, widthCm: 50, heightCm: 30, quantity: 1 }), product(194)).status).toBe("requires-review");
    expect(pricing.quote(parkingDone, undefined).status).toBe("requires-review");
  });

  it("getPricingProvider switches to the table only when a usable entry exists", () => {
    expect(getPricingProvider(table).name).toBe("price-table");
    expect(getPricingProvider({ ...table, entries: { "16": table.entries["16"] } }).name).toBe("review-required");
  });
});
