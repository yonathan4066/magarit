import { describe, expect, it } from "vitest";
import { extract } from "@/lib/agent/nlu";
import { choose, simulate } from "@/lib/agent/simulate";
import { projectSchema, specPatchSchema, uiBlockSchema } from "@/lib/agent/schema";
import { emptyProject, type ChatResponse, type ProjectSpec, type UIBlock } from "@/lib/agent/types";
import { projectSummaryLines } from "@/lib/server/lead-rules";
import { projectSummaryText, relevantFields } from "@/components/studio/labels";
import { decalEnvelope, decalLayout, paneRects } from "@/lib/visualizer/decal";
import { applyVariant, defaultPlacement, generateVariants, projectToScene, signFromProject } from "@/lib/visualizer";

const blocks = (r: ChatResponse) => r.messages.flatMap((m) => m.ui ?? []);
const find = <T extends UIBlock["type"]>(r: ChatResponse, type: T, id?: string) =>
  blocks(r).find((b) => b.type === type && (!id || b.id === id)) as Extract<UIBlock, { type: T }> | undefined;
const text = (r: ChatResponse) => r.messages.map((m) => m.text).join("\n");
const P = (o: Partial<ProjectSpec> = {}): ProjectSpec => ({
  ...emptyProject("d", "2026-12-04T00:00:00.000Z"),
  journey: "window-decal",
  style: "window-decal",
  ...o,
});

/* ───────────────────────────── NLU ───────────────────────────── */

describe("window decals — NLU routes natural phrasings to the decal journey", () => {
  it.each([
    "אני צריך מדבקות לחלון הראווה של החנות",
    "מדבקה לויטרינה 2 על 1.5 מטר",
    "רוצה מדבקת חלון מחורר לחלון ראווה",
    "מדבקות לחלון הראווה",
    "מדבקת חלון",
    "מיתוג חלונות",
    "מדבקות לזכוכית",
    "ויניל מחורר",
    "אמרקי לחלונות המשרד",
    "one way לחלון",
    "מדבקה על הדלת",
    "מדבקות לחלונות של המשרד",
    "סטיקרים לחלון",
    "גרפיקה על החלון של החנות",
    "דמוי חול לזכוכית של המשרד",
  ])("'%s' → window-decal", (t) => {
    const ex = extract(t);
    expect(ex.journey).toBe("window-decal");
    expect(ex.style).toBe("window-decal");
  });

  it("reads the film type from the sentence", () => {
    expect(extract("רוצה מדבקת חלון מחורר לחלון ראווה").decalType).toBe("perforated");
    expect(extract("one way לחלון 150X220 ס\"מ").decalType).toBe("perforated");
    expect(extract("אמרקי לחלונות המשרד").decalType).toBe("frosted");
    expect(extract("דמוי חול לזכוכית של המשרד").decalType).toBe("frosted");
    expect(extract("אותיות ויניל לבנות לחלון הראווה").decalType).toBe("cut-vinyl");
  });

  it("bare answers to the decal questions", () => {
    const ctx = { journey: "window-decal" as const };
    expect(extract("חלבי", { ...ctx, lastAsked: ["decalType"] }).decalType).toBe("frosted");
    expect(extract("הדפסה מלאה", { ...ctx, lastAsked: ["decalType"] }).decalType).toBe("full-print");
    expect(extract("חיתוך ויניל", { ...ctx, lastAsked: ["decalType"] }).decalType).toBe("cut-vinyl");
    expect(extract("מבפנים", { ...ctx, lastAsked: ["decalSide"] }).decalSide).toBe("inside");
    expect(extract("מבחוץ", { ...ctx, lastAsked: ["decalSide"] }).decalSide).toBe("outside");
    expect(extract("נדביק לבד", { ...ctx, lastAsked: ["install"] }).installNeeded).toBe(false);
    expect(extract("חלבי חלק בלי כיתוב", { ...ctx, lastAsked: ["text"] }).decalPlain).toBe(true);
    expect(extract("3", { ...ctx, lastAsked: ["quantity"] }).quantity).toBe(3);
  });

  it("in-sentence dimensions (cm / m, על / x / ×) and pane counts", () => {
    const d = (t: string) => extract(t).dims.map((x) => `${x.widthCm}x${x.heightCm}`);
    expect(d("מדבקה לויטרינה 2 על 1.5 מטר")).toEqual(["200x150"]);
    expect(d("מדבקה לויטרינה 2.5 x 1.8 מטר")).toEqual(["250x180"]);
    expect(d("מדבקה לויטרינה 250×180 ס\"מ")).toEqual(["250x180"]);
    expect(d("one way לחלון 150X220 ס\"מ")).toEqual(["150x220"]);

    const two = extract("2 זגוגיות של 150 על 220, ויניל מחורר מבחוץ");
    expect(two).toMatchObject({ journey: "window-decal", decalType: "perforated", decalSide: "outside", quantity: 2 });
    expect(two.dims[0]).toMatchObject({ widthCm: 150, heightCm: 220 });

    const cut = extract("אותיות ויניל לבנות לחלון הראווה 300 על 200 שיהיה כתוב קפה לנדוור");
    expect(cut).toMatchObject({ journey: "window-decal", decalType: "cut-vinyl", vinylColor: "#FFFFFF", text: "קפה לנדוור" });
    expect(cut.dims[0]).toMatchObject({ widthCm: 300, heightCm: 200 });
  });

  it("a visibility phrase is not a side ('שיראו מבחוץ')", () => {
    expect(extract("מדבקות שיראו מבחוץ על החלון").decalSide).toBeUndefined();
  });

  it.each([
    ["אני צריך שלט זכוכית למשרד", undefined, "glass-spacers"],
    ["שלט זכוכית עם ספייסרים", undefined, "glass-spacers"],
    ["שמשונית מחוררת לגדר 3 על 1", "banner", undefined],
    ["אני צריך שלט לחנות", "store-sign", undefined],
    ["שלט לחלון ראווה", "store-sign", undefined],
    ["שלט מואר לחלון ראווה", "store-sign", undefined],
    ["אני צריך שלטים לחניון", "parking", undefined],
    ["ארגז אור חלבי", "store-sign", "lightbox"],
  ])("no hijack: '%s'", (t, journey, style) => {
    const ex = extract(t);
    expect(ex.journey).not.toBe("window-decal");
    expect(ex.decal).toBeFalsy();
    if (journey) expect(ex.journey).toBe(journey);
    if (style) expect(ex.style).toBe(style);
  });

  it.each(["מדבקות לרכב", "מדבקות על הקיר", "פרספקס חלבי לשלט"])("not a window film: '%s'", (t) => {
    expect(extract(t).journey).not.toBe("window-decal");
  });
});

/* ───────────────────────────── conversations ───────────────────────────── */

describe("window decals — the three phrasings that used to fail", () => {
  it("'מדבקות לחלון הראווה' asks for the film type with four cards (no prices)", async () => {
    const { turns, project } = await simulate(["אני צריך מדבקות לחלון הראווה של החנות"]);
    const r = turns[0].response;
    expect(project).toMatchObject({ journey: "window-decal", style: "window-decal", productId: 197, lighting: "none" });
    const cards = find(r, "choices", "decalType")!;
    expect(cards.options.map((o) => o.id)).toEqual(expect.arrayContaining(["cut-vinyl", "full-print", "frosted", "perforated", "unknown"]));
    for (const o of cards.options) expect(o.description ?? "").not.toMatch(/₪|ש״ח|שקל|מחיר/);
    expect(project.missing).not.toContain("תאורה");
  });

  it("'מדבקה לויטרינה 2 על 1.5 מטר' keeps the size and asks the film", async () => {
    const { turns, project } = await simulate(["מדבקה לויטרינה 2 על 1.5 מטר"]);
    expect(project).toMatchObject({ journey: "window-decal", widthCm: 200, heightCm: 150 });
    expect(find(turns[0].response, "choices", "decalType")).toBeTruthy();
  });

  it("'רוצה מדבקת חלון מחורר' is a perforated film, not a shop sign", async () => {
    const { project } = await simulate(["רוצה מדבקת חלון מחורר לחלון ראווה"]);
    expect(project).toMatchObject({ journey: "window-decal", decal: { type: "perforated" }, productId: 197 });
    expect(project.productId).not.toBe(169);
  });
});

describe("window decals — full conversations to the summary", () => {
  it("cut-vinyl lettering on a 300 × 200 cm display window", async () => {
    const { turns, project } = await simulate([
      "אני צריך מדבקות לחלון הראווה של החנות",
      choose("decalType", "cut-vinyl", { style: "window-decal", decal: { type: "cut-vinyl" }, material: "ויניל חיתוך", lighting: "none" }, "חיתוך ויניל"),
      "300 על 200",
      "זגוגית אחת",
      "קפה לנדוור",
      "לבן",
      "מבפנים",
      "עם הדבקה",
      "קומת קרקע",
    ]);
    const last = turns.at(-1)!.response;
    expect(find(last, "summary")).toBeTruthy();
    expect(project).toMatchObject({
      journey: "window-decal",
      stage: "summary",
      productId: 197,
      widthCm: 300,
      heightCm: 200,
      quantity: 1,
      text: "קפה לנדוור",
      decal: { type: "cut-vinyl", side: "inside" },
      installation: { needed: true },
      lighting: "none",
    });
    expect(project.colors?.foreground?.toLowerCase()).toBe("#ffffff");
    expect(project.missing).toEqual([]);
    // a film has no light: never asked, never listed
    expect(turns.map((t) => text(t.response)).join("\n")).not.toMatch(/תאורה/);
    for (const t of turns) for (const b of blocks(t.response)) expect(uiBlockSchema.safeParse(b).success).toBe(true);
    // the persisted project survives the zod gate with the decal intact
    const parsed = projectSchema.safeParse(project);
    expect(parsed.success).toBe(true);
    expect(parsed.data?.decal).toMatchObject({ type: "cut-vinyl", side: "inside" });
  });

  it("perforated One Way Vision on 2 panes of 150 × 220 cm", async () => {
    const { turns, project } = await simulate([
      "רוצה מדבקת ויניל מחורר one way לחלון הראווה",
      "דלג",
      "150 על 220",
      "2",
      "אין לי קובץ, צריך עיצוב",
      "כתוב מבצעי חורף",
      "מבחוץ",
      "תדביקו",
      "קומת קרקע",
    ]);
    expect(find(turns.at(-1)!.response, "summary")).toBeTruthy();
    expect(project).toMatchObject({
      journey: "window-decal",
      stage: "summary",
      widthCm: 150,
      heightCm: 220,
      quantity: 2,
      decal: { type: "perforated", side: "outside" },
      design: { needsDesign: true },
      text: "מבצעי חורף",
      material: "ויניל מחורר (One Way Vision)",
    });
    expect(project.missing).toEqual([]);
    // the optional brand-assets request answered around is not repeated
    const assetAsks = turns.filter((t) => find(t.response, "upload-request", "designAssets")).length;
    expect(assetAsks).toBe(1);
  });

  it("'לא בטוחים' on the film type shows the four-film comparison", async () => {
    const { turns } = await simulate([
      "מדבקות לחלונות של המשרד",
      choose("decalType", "unknown", undefined, "לא בטוחים — תמליצו"),
    ]);
    const cmp = find(turns[1].response, "comparison");
    expect(cmp?.id).toBe("decal-compare");
    expect(JSON.stringify(cmp)).not.toMatch(/₪|ש״ח|מחיר/);
  });

  it("a spec-sheet edit switches the film and the side", async () => {
    const { project } = await simulate([
      "אותיות ויניל לבנות לחלון הראווה 300 על 200 שיהיה כתוב קפה לנדוור",
      { action: { blockId: "spec-edit", type: "submit", patch: { decal: { type: "frosted" } }, label: "סוג המדבקה: ויניל חלבי" } },
      { action: { blockId: "spec-edit", type: "submit", patch: { decal: { side: "outside" } }, label: "צד ההדבקה: מבחוץ" } },
    ]);
    expect(project.decal).toMatchObject({ type: "frosted", side: "outside" });
    expect(project.material).toBe("ויניל חלבי (אמרקי)");
    expect(project.text).toBe("קפה לנדוור");
  });
});

/* ───────────────────────────── schema, summaries ───────────────────────────── */

describe("window decals — schema and summaries", () => {
  it("the decal patch survives the schema (unknown keys are stripped, ours are not)", () => {
    const r = specPatchSchema.safeParse({ decal: { type: "perforated", side: "outside", plain: false } });
    expect(r.success).toBe(true);
    expect(r.success && r.data.decal).toEqual({ type: "perforated", side: "outside", plain: false });
    expect(specPatchSchema.safeParse({ decal: { type: "neon" } }).success).toBe(false);
  });

  const done = P({
    productName: "מדבקות לחלון ראווה",
    decal: { type: "perforated", side: "outside" },
    widthCm: 150,
    heightCm: 220,
    quantity: 2,
    text: "מבצעי חורף",
    installation: { needed: true, heightM: 2.5 },
    lighting: "none",
  });

  it("the lead summary lists the film, panes and side — no lighting", () => {
    const lines = projectSummaryLines(done);
    const get = (l: string) => lines.find((x) => x.label === l)?.value;
    expect(get("סוג המדבקה")).toBe("ויניל מחורר (One Way Vision)");
    expect(get("מידות הזגוגית")).toBe("150 × 220 ס״מ");
    expect(get("מספר זגוגיות")).toBe("2");
    expect(get("צד ההדבקה")).toMatch(/מבחוץ/);
    expect(get("הדבקה")).toMatch(/קומת קרקע/);
    expect(get("תאורה")).toBeUndefined();
  });

  it("the shareable text and the spec rows speak decal", () => {
    const t = projectSummaryText(done);
    expect(t).toMatch(/סוג המדבקה: ויניל מחורר/);
    expect(t).toMatch(/מספר זגוגיות: 2/);
    expect(t).not.toMatch(/תאורה/);
    const f = relevantFields(done);
    expect(f.has("decalSide")).toBe(true);
    expect(f.has("lighting")).toBe(false);
    expect(f.has("material")).toBe(false);
  });
});

/* ───────────────────────────── visualization ───────────────────────────── */

describe("window decals — visualization", () => {
  it("one pane = W × H; the group spans the drawn panes and mullions", () => {
    const s = signFromProject(P({ decal: { type: "perforated" }, widthCm: 150, heightCm: 220, quantity: 2 }));
    expect(s.decal).toMatchObject({ type: "perforated", side: "outside", panes: 2, drawnPanes: 2 });
    expect(decalEnvelope(s).widthCm).toBe(150 * 2 + s.decal!.mullionCm);
    const panes = paneRects(s);
    expect(panes).toHaveLength(2);
    expect(panes[0].w).toBe(150);
    expect(panes[1].x - panes[0].x).toBe(150 + s.decal!.mullionCm);
  });

  it("many panes are capped for drawing and the note says so", () => {
    const sc = projectToScene(P({ decal: { type: "cut-vinyl" }, widthCm: 90, heightCm: 240, quantity: 6, text: "בוטיק" }));
    expect(sc.sign.decal).toMatchObject({ panes: 6, drawnPanes: 4 });
    expect(sc.notes.join(" ")).toMatch(/4 זגוגיות מתוך 6/);
  });

  it("illustrated display window: real cm scale, a 175 cm person, glass above a riser", () => {
    const sc = projectToScene(P({ decal: { type: "cut-vinyl", side: "inside" }, widthCm: 300, heightCm: 200, text: "קפה לנדוור" }));
    expect(sc.kind).toBe("shopwindow");
    expect(sc.reference).toMatchObject({ kind: "person", heightCm: 175 });
    expect(sc.sign.lighting).toBe("none");
    // the glass bottom sits above the pavement, the whole group is inside the camera
    expect(sc.signY + 100).toBeLessThan(0);
    expect(sc.camera.x).toBeLessThan(-150);
    expect(sc.camera.x + sc.camera.width).toBeGreaterThan(150);
    expect(sc.notes.join(" ")).toMatch(/היפוך ראי/);
    expect(sc.sign.font.letterHeightCm).toBeGreaterThan(10);
  });

  it("on a customer photo the group is placed on the glass and scaled by its full width", () => {
    const p = P({
      decal: { type: "frosted" },
      widthCm: 150,
      heightCm: 220,
      quantity: 2,
      attachments: [{ id: "a", kind: "storefront-photo", name: "s.jpg", mime: "image/jpeg", size: 1, url: "/api/uploads/a" }],
    });
    const sc = projectToScene(p, { photoSize: { width: 1600, height: 1000 } });
    expect(sc.kind).toBe("photo");
    const pl = defaultPlacement(sc.sign, { width: 1600, height: 1000 });
    const env = decalEnvelope(sc.sign);
    expect((pl.w * 1600) / (env.widthCm / env.heightCm) / 1000).toBeLessThanOrEqual(0.62 + 1e-6);
  });

  it("layout: frosted plain carries no text; cut lettering sits in the upper half", () => {
    expect(signFromProject(P({ decal: { type: "frosted", plain: true } })).text).toBe("");
    const L = decalLayout("cut-vinyl", 300, 200, "קפה לנדוור");
    expect(L.text!.y).toBeLessThan(0);
    expect(L.letterHeightCm).toBeGreaterThan(0);
  });

  it("variants are other films, and applying one changes only the film", () => {
    const p = P({ decal: { type: "cut-vinyl", side: "inside" }, widthCm: 300, heightCm: 200, text: "קפה" });
    const v = generateVariants(p);
    expect(v.map((x) => x.patch.decal?.type)).toEqual(["cut-vinyl", "frosted", "full-print"]);
    const applied = applyVariant(p, v[1]);
    expect(applied.decal).toMatchObject({ type: "frosted", side: "inside" });
    expect(applied.style).toBe("window-decal");
    expect(applied.lighting).toBe("none");
  });
});
