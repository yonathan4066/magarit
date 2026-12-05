/**
 * Review round 2 — engine fixes (docs/reviews/round-2-visual-ux.md M2, M3, M5, m1, m2, m3).
 */
import { describe, expect, it } from "vitest";
import { isoLtr, isolateNumberRuns, LRI, PDI } from "@/lib/agent/bidi";
import { runTurn, type LlmAdapter } from "@/lib/agent/engine";
import { choiceText, extract, fmtDims, isQuestion } from "@/lib/agent/nlu";
import { chatMessageSchema, projectSchema, specPatchSchema } from "@/lib/agent/schema";
import { attachment, choose, simulate, type SimStep } from "@/lib/agent/simulate";
import { BLOCK_TO_SLOT, COMPARE_CHIP } from "@/lib/agent/slots";
import { emptyProject, type ChatResponse, type UIBlock } from "@/lib/agent/types";

const blocks = (r: ChatResponse) => r.messages.flatMap((m) => m.ui ?? []);
const ids = (r: ChatResponse) => blocks(r).map((b) => b.id);
const text = (r: ChatResponse) => r.messages.map((m) => m.text).join("\n");
const find = <T extends UIBlock["type"]>(r: ChatResponse, type: T, id?: string) =>
  blocks(r).find((b) => b.type === type && (!id || b.id === id)) as Extract<UIBlock, { type: T }> | undefined;
const BIDI = /[\u2066-\u2069]/;

const STORE_TO_STYLE: SimStep[] = ["אני צריך שלט לחנות", "דלג"];
const HERO_LOGO: SimStep = { text: "זה הלוגו שלי, אני צריך שלט מואר לחזית של מספרה", attachments: [attachment("other", { name: "IMG_2231.png" })] };

/** the three E2E journeys of tests/e2e/journeys.spec.ts, as the UI drives them */
const E2E_PARKING: SimStep[] = [
  "אני צריך 4 שלטים לחניון 1 על 1 מטר מפח שיהיה כתוב יציאה עם חץ שמאלה",
  { action: { blockId: "rec-parking-alucobond", type: "decline", label: "נשארים עם פח" } },
  choose("finishing", "reflective", { finishing: { reflective: true } }, "מחזיר אור"),
  choose("install", "self", { installation: { needed: false } }, "משלוח / איסוף — נתקין בעצמנו"),
];
const E2E_BANNER: SimStep[] = [
  "אני רוצה להזמין שמשונית",
  { action: { blockId: "dims", type: "submit", patch: { widthCm: 300, heightCm: 100 }, label: "300 × 100 ס״מ" } },
  { action: { blockId: "quantity", type: "submit", patch: { quantity: 2 }, label: "2" } },
  choose("finishing", "grommets-all", { finishing: { grommets: true, hem: true }, notes: "טבעות: היקפיות" }, "טבעות מסביב"),
  choose("usage", "fence", { environment: "outdoor", notes: "תלייה על גדר / שטח פתוח" }, "על גדר / בשטח פתוח"),
  choose("rec-banner-mesh", "accept", { productId: 66, material: "רשת מאש" }, "עוברים לרשת מאש"),
  choose("designFile", "has-file", { design: { hasPrintReadyFile: true } }, "יש קובץ מוכן"),
  { action: { blockId: "designUpload", type: "submit", label: "banner-design.pdf" }, attachments: [attachment("design-file", { name: "banner-design.pdf", mime: "application/pdf" })] },
];
const E2E_STORE: SimStep[] = [
  "אני צריך שלט לחנות",
  { action: { blockId: "photo", type: "submit", label: "storefront.jpg" }, attachments: [attachment("storefront-photo", { name: "storefront.jpg", mime: "image/jpeg", width: 1600, height: 900 })] },
  choose("style", "lightbox", { style: "lightbox", lighting: "internal", productId: 2 }, "ארגז אור"),
  { action: { blockId: "text", type: "submit", patch: { text: "קפה לוטוס" }, label: "קפה לוטוס" } },
  { action: { blockId: "variants", type: "choose", optionId: "0", patch: { variant: 0 }, label: "חלופה 1" } },
  { action: { blockId: "dims", type: "submit", patch: { widthCm: 400, heightCm: 80 }, label: "400 × 80 ס״מ" } },
  choose("lighting", "3000", { colorTemperatureK: 3000, lighting: "internal" }, "3000K"),
  choose("install", "install", { installation: { needed: true } }, "התקנה ע״י מאגרית"),
  choose("install-height", "low", { installation: { heightM: 2.5 } }, "עד 2.5 מ׳"),
  choose("electricity", "yes", { installation: { electricityPoint: true } }, "יש נקודת חשמל"),
];

describe("M2 — a question about options is answered, never recorded as a choice", () => {
  it("the style step's own chip: comparison + short answer, nothing recorded, style choices stay live", async () => {
    const { turns, project } = await simulate([...STORE_TO_STYLE, COMPARE_CHIP]);
    expect(turns[1].response.suggestions).toContain(COMPARE_CHIP);
    const r = turns[2].response;
    expect(project.style).toBeUndefined();
    expect(text(r)).not.toMatch(/רשמתי/);
    const cmp = find(r, "comparison");
    expect(cmp?.columns).toEqual(["ארגז אור", "אותיות בנויות מוארות"]);
    expect(cmp?.rows.map((x) => x.label)).toEqual(expect.arrayContaining(["מראה", "בלילה", "שיטת תמחור"]));
    // the answer: one sentence naming both options, then one line pointing at the live choices
    expect(text(r).split("\n")).toHaveLength(2);
    expect(text(r)).toMatch(/^ההבדל בקצרה: ארגז אור — .+; אותיות בנויות מוארות — .+\.\n/);
    expect(ids(r)).toEqual(["style-compare", "style"]);
    expect(r.project.engineState?.lastAsked).toEqual(["style"]);
    expect(r.suggestions).not.toContain(COMPARE_CHIP); // answered — not offered again
  });

  it("a statement still records: 'אני רוצה ארגז אור' after the question", async () => {
    const { turns, project } = await simulate([...STORE_TO_STYLE, COMPARE_CHIP, "אני רוצה ארגז אור"]);
    expect(project.style).toBe("lightbox");
    expect(text(turns[3].response)).toMatch(/רשמתי: ארגז אור/);
  });

  it("free-form questions: styles, materials, 'מה עדיף?' under the cards", async () => {
    const styles = await simulate([...STORE_TO_STYLE, "ארגז אור או אותיות?", "מה עדיף?"]);
    expect(styles.project.style).toBeUndefined();
    expect(find(styles.turns[2].response, "comparison")?.id).toBe("style-compare");
    expect(find(styles.turns[3].response, "comparison")?.id).toBe("storefront-compare"); // nothing named → the common trio
    expect(ids(styles.turns[3].response)).toContain("style");

    const mats = await simulate(["אני צריך 4 שלטים לחניון 1 על 1 מטר", "מה עדיף, אלוקובונד או פח?"]);
    const r = mats.turns[1].response;
    expect(mats.project.material).toBeUndefined();
    expect(find(r, "comparison", "material-compare")?.columns).toEqual(["אלוקובונד 3 מ״מ", "פח מגולוון"]);
    expect(find(r, "material-picker")).toBeDefined();
    expect(text(r)).toMatch(/^ההבדל בקצרה: אלוקובונד 3 מ״מ — /);
  });

  it("a stated choice + a question in one message: the choice is recorded, the question answered", async () => {
    const { turns, project } = await simulate([...STORE_TO_STYLE, "אני רוצה אותיות מוארות, מה ההבדל בגוון?"]);
    const r = turns[2].response;
    expect(project.style).toBe("channel-letters");
    expect(project.colorTemperatureK).toBeUndefined();
    expect(text(r)).toMatch(/רשמתי: אותיות בנויות מוארות/);
    expect(ids(r)).toEqual(["temp-compare", "lighting"]);
  });

  it("a first-message question: disclosure + the answer (two sentences), the style cards live", async () => {
    const { turns, project } = await simulate([COMPARE_CHIP]);
    const r = turns[0].response;
    expect(project.style).toBeUndefined();
    expect(text(r).split("\n")).toHaveLength(2);
    expect(text(r).split("\n")[1]).toMatch(/^ההבדל בקצרה:/);
    expect(ids(r)).toEqual(["style-compare", "style"]);
  });

  it("a question never switches the journey mid-flow", async () => {
    const { project } = await simulate([...STORE_TO_STYLE, "מה עדיף, שלט או שמשונית?"]);
    expect(project.journey).toBe("store-sign");
  });

  it("NLU: question vs request vs a stated need", () => {
    expect(isQuestion("מה ההבדל בין ארגז אור לאותיות?")).toBe(true);
    expect(isQuestion("איזה עדיף לחזית")).toBe(true);
    expect(isQuestion("אפשר ארגז אור?")).toBe(false);
    expect(extract("מה ההבדל בין ארגז אור לאותיות?").style).toBeUndefined();
    expect(extract("מה עדיף, אלוקובונד או פח?").material).toBeUndefined();
    expect(extract("מה עדיף, עם התקנה או בלי?").installNeeded).toBeUndefined();
    expect(extract("אפשר ארגז אור?").style).toBe("lightbox");
    expect(extract("אני רוצה ארגז אור").style).toBe("lightbox");
    expect(choiceText("אני צריך שלט מואר, מה עדיף?")).toBe("אני צריך שלט מואר");
    expect(extract("אני צריך שלט מואר, מה עדיף?").lit).toBe(true);
  });
});

describe("M3 — a logo does not fill the sign text; 'רק הלוגו' is one tap", () => {
  it("hero logo: the wording is asked with a 'רק הלוגו' chip; the logo is never re-requested", async () => {
    const { turns } = await simulate([HERO_LOGO, "ארגז אור"]);
    const r = turns[1].response;
    expect(text(r)).toMatch(/מה ייכתב על השלט\? .*רק הלוגו/);
    const chip = find(r, "choices", "logo-only");
    expect(chip?.options).toEqual([expect.objectContaining({ label: "רק הלוגו", patch: { design: { logoOnly: true } } })]);
    expect(ids(r)).not.toContain("logo");
    expect(ids(r)).not.toContain("variants"); // variants wait until the sign face is decided
    expect(BLOCK_TO_SLOT["logo-only"]).toBe("text");
  });

  it("one tap → design.logoOnly, the text slot is done and the flow moves on", async () => {
    const { turns, project } = await simulate([HERO_LOGO, "ארגז אור", choose("logo-only", "logo-only", { design: { logoOnly: true } }, "רק הלוגו")]);
    const r = turns[2].response;
    expect(project.design?.logoOnly).toBe(true);
    expect(project.text).toBeUndefined();
    expect(text(r)).toMatch(/רשמתי: רק הלוגו, בלי טקסט/);
    expect(ids(r)).not.toContain("text");
    expect(project.missing).not.toContain("כיתוב / לוגו");
  });

  it("typed 'רק הלוגו' works too; giving text later clears it", async () => {
    const { turns, project } = await simulate([
      { text: "אני צריך שלט לחנות, יש לי לוגו", attachments: [attachment("logo")] },
      "אותיות בנויות מוארות",
      "רק הלוגו",
      "בעצם שיהיה כתוב קפה לוטוס",
    ]);
    expect(turns[2].response.project.design?.logoOnly).toBe(true);
    expect(turns[2].response.project.text).toBeUndefined();
    expect(project.text).toBe("קפה לוטוס");
    expect(project.design?.logoOnly).toBe(false);
  });

  it("'רק הלוגו' without a logo asks for the logo itself", async () => {
    const { turns, project } = await simulate(["אני צריך שלט לחנות", "דלג", "ארגז אור", "רק הלוגו"]);
    expect(project.design?.logoOnly).toBe(true);
    const up = find(turns[3].response, "upload-request", "logo");
    expect(up?.kinds).toEqual(["logo"]);
  });

  it("a print-ready file still fills the wording ('לפי הקובץ'): the banner E2E never asks for text", async () => {
    const { turns } = await simulate(E2E_BANNER);
    for (const t of turns) expect(ids(t.response)).not.toContain("text");
  });

  it("logoOnly is part of the spec contract (patch + project schema)", () => {
    expect(specPatchSchema.parse({ design: { logoOnly: true } }).design?.logoOnly).toBe(true);
    const p = projectSchema.parse({ ...emptyProject("p1"), design: { logoOnly: true } });
    expect(p.design?.logoOnly).toBe(true);
  });
});

describe("M5 — W×H keeps width first in RTL (LTR isolate around the numbers)", () => {
  it("the echo of a typed size", async () => {
    const { turns, project } = await simulate(['שלט לחנות 400 על 80 ס"מ']);
    expect(text(turns[0].response)).toContain(`רשמתי: ${isoLtr("400 × 80")} ס״מ`);
    expect(`${LRI}400 × 80${PDI}`).toBe(isoLtr("400 × 80"));
    // the spec itself never carries bidi controls (it reaches the lead API, which rejects them)
    expect(JSON.stringify(project)).not.toMatch(BIDI);
  });

  it("fmtDims and every W×H / range in blocks", async () => {
    expect(fmtDims(400, 80)).toBe(`${isoLtr("400 × 80")} ס״מ`);
    expect(fmtDims(100, 100)).toBe(`${isoLtr("1 × 1")} מ׳`);
    expect(fmtDims(400, 150)).toBe(`${isoLtr("4 × 1.5")} מ׳`);
    const banner = await simulate(["אני רוצה להזמין שמשונית"]);
    expect(find(banner.turns[0].response, "dimensions")?.presets?.map((x) => x.label)).toEqual([`${isoLtr("2 × 1")} מ׳`, `${isoLtr("3 × 1")} מ׳`, `${isoLtr("4 × 1.5")} מ׳`]);
    const store = await simulate(E2E_STORE.slice(0, 8));
    const height = find(store.turns[7].response, "choices", "install-height");
    expect(height?.options.map((o) => o.label)).toContain(`${isoLtr("2.5–4")} מ׳`);
    expect(isolateNumberRuns("למשל 120×60 או 2–5")).toBe(`למשל ${isoLtr("120×60")} או ${isoLtr("2–5")}`);
    expect(isolateNumberRuns(isolateNumberRuns("1×1 מ׳"))).toBe(`${isoLtr("1×1")} מ׳`); // idempotent
  });

  it("no spec field or patch carries an isolate in the three E2E journeys", async () => {
    for (const steps of [E2E_PARKING, E2E_BANNER, E2E_STORE]) {
      const { turns, project } = await simulate(steps);
      expect(JSON.stringify(project)).not.toMatch(BIDI);
      for (const t of turns)
        for (const b of blocks(t.response)) {
          const patches = "options" in b ? b.options.map((o) => o.patch) : b.type === "recommendation" ? [b.accept.patch] : [];
          expect(JSON.stringify(patches)).not.toMatch(BIDI);
        }
    }
  });

  it("the chat history schema keeps the engine's numeric isolates and strips every other bidi control", () => {
    const ok = chatMessageSchema.parse({ id: "a1", role: "assistant", text: `רשמתי: ${isoLtr("400 × 80")} ס״מ`, createdAt: "2026-12-03T00:00:00.000Z" });
    expect(ok.text).toContain(isoLtr("400 × 80"));
    const spoof = chatMessageSchema.parse({ id: "u1", role: "user", text: `${LRI}abc${PDI} \u202eevil`, createdAt: "2026-12-03T00:00:00.000Z" });
    expect(spoof.text).not.toMatch(/[\u2066-\u2069\u202a-\u202e]/);
  });

  it("LLM wording gets the same isolation (and no stray bidi controls)", async () => {
    const llm: LlmAdapter = { model: "fake", assist: async () => ({ model: "fake", text: `רשמתי 400×80 \u202eס״מ. מה עוד?` }) };
    const history = [{ id: "a0", role: "assistant" as const, text: "שלום", createdAt: "2026-12-03T00:00:00.000Z" }];
    const r = await runTurn({ sessionId: "s", project: emptyProject("p"), history, message: { text: "שלט לחנות 400 על 80" } }, { llm });
    expect(r.engine.mode).toBe("llm");
    expect(r.messages[0].text).toContain(isoLtr("400×80"));
    expect(r.messages[0].text).not.toContain("\u202e");
  });
});

describe("m1 — demo-mode quote: the reply is one next-step line, no repeated demo sentence or notice", () => {
  it("mocked delivery", async () => {
    const { turns } = await simulate([...E2E_PARKING, { action: { blockId: "quote-form", type: "submit", optionId: "mocked", patch: { stage: "quote-requested" }, label: "שלחתי בקשה להצעת מחיר (מצב הדגמה)" } }]);
    const r = turns[turns.length - 1].response;
    // the UI's delivery card says "מצב הדגמה" (with phone / WhatsApp) — the reply only gives the next step
    expect(text(r)).toBe("המפרט שמור כאן — אפשר להמשיך לעדכן פרטים או להוסיף קובץ; לפנייה מיידית: 050-5365460 או וואטסאפ.");
    expect(text(r)).not.toMatch(/מצב הדגמה|נשלח/);
    expect(blocks(r).filter((b) => b.type === "notice")).toEqual([]);
    expect(r.project.stage).toBe("quote-requested");
  });

  it("sent delivery is unchanged", async () => {
    const { turns } = await simulate([...E2E_PARKING, { action: { blockId: "quote-form", type: "submit", optionId: "sent", patch: { stage: "quote-requested" } } }]);
    const r = turns[turns.length - 1].response;
    expect(text(r)).toMatch(/^תודה! הבקשה נשלחה לצוות מאגרית\./);
    expect(find(r, "notice", "quote-ack")).toMatchObject({ tone: "success" });
  });
});

describe("m2 — 'סיימנו לאפיין' only when nothing is missing; one missing list everywhere", () => {
  it("banner (E2E path): reaches the summary, installation assumed as delivery and offered right there", async () => {
    const { turns, project } = await simulate(E2E_BANNER);
    const r = turns[turns.length - 1].response;
    expect(ids(r)).toEqual(expect.arrayContaining(["summary", "quote-form", "install"]));
    expect(ids(r).indexOf("install")).toBeLessThan(ids(r).indexOf("quote-form"));
    expect(project.installation?.needed).toBe(false);
    expect(project.missing).toEqual([]);
    expect(text(r)).toMatch(/סיימנו לאפיין/);
    expect(text(r)).toMatch(/הנחתי משלוח או איסוף, בלי התקנה/);
    const install = find(r, "choices", "install");
    expect(install?.options.map((o) => o.label)).toEqual(["התקנה ע״י מאגרית", "משלוח / איסוף — נתלה בעצמנו"]);
    // before the summary the open choice is listed with everything else
    expect(turns[5].response.project.missing).toContain("התקנה או משלוח");
  });

  it("the summary's price line never lists 'still needed' next to 'סיימנו'", async () => {
    for (const steps of [E2E_PARKING, E2E_BANNER, E2E_STORE]) {
      const { turns, project } = await simulate(steps);
      const t = text(turns[turns.length - 1].response);
      expect(project.missing).toEqual([]);
      expect(t).toMatch(/סיימנו לאפיין/);
      expect(t).not.toMatch(/כדי לתמחר צריך עוד/);
      expect(t).toMatch(/לא מוצג כאן מחיר אוטומטי/);
    }
  });

  it("finishing early: the chat lists exactly project.missing", async () => {
    const { turns, project } = await simulate(["אני רוצה להזמין שמשונית", "3 על 1 מטר", "תסכם"]);
    const t = text(turns[2].response);
    expect(t).not.toMatch(/סיימנו לאפיין/);
    expect(project.missing?.length).toBeGreaterThan(0);
    expect(t).toContain(`חסר עוד: ${project.missing!.join(", ")}.`);
  });
});

describe("m3 — no block co-issued only to be re-asked alone next turn", () => {
  /** question slots in a response, minus a recommendation, its single companion and the optional city */
  const slots = (r: ChatResponse) =>
    new Set(blocks(r).filter((b) => !["recommendation", "variants", "visualization", "comparison", "summary", "quote-form", "handoff", "notice"].includes(b.type) && b.id !== "install-city").map((b) => BLOCK_TO_SLOT[b.id] ?? b.id));

  it("one question per turn across the three E2E journeys (the summary's related block aside)", async () => {
    for (const steps of [E2E_PARKING, E2E_BANNER, E2E_STORE]) {
      const { turns } = await simulate(steps);
      for (const t of turns) if (!ids(t.response).includes("summary")) expect(slots(t.response).size).toBeLessThanOrEqual(1);
    }
  });

  it("installation details: height, then electricity (+ the optional city)", async () => {
    const { turns } = await simulate(E2E_STORE);
    expect(ids(turns[7].response)).toEqual(["install-height"]);
    expect(ids(turns[8].response)).toEqual(["electricity", "install-city"]);
    expect(ids(turns[9].response)).toContain("summary");
  });
});

describe("banner hanging location — facade phrasings (engine gap noted in round 2)", () => {
  it.each(["שמשונית לחזית המבנה", "שמשונית בחזית הבניין", "שמשונית על החזית"])("%s → outdoor + facade note", async (msg) => {
    const { project } = await simulate([msg]);
    expect(project.journey).toBe("banner");
    expect(project.environment).toBe("outdoor");
    expect(project.notes ?? "").toContain("תלייה על חזית");
  });
});

describe("closure N-B — declining the logo is not declining the sign text", () => {
  const toLogo: SimStep[] = ["אני צריך שלט לחנות", { action: { blockId: "photo", type: "skip" } }, "ארגז אור"];
  it("skipping the logo upload still asks for the text — without the upload again", async () => {
    const { turns, project } = await simulate([...toLogo, { action: { blockId: "logo", type: "skip" } }]);
    const asked = turns.at(-2)!.response;
    expect(ids(asked)).toContain("logo"); // the turn before offered text + logo
    const next = turns.at(-1)!.response;
    expect(ids(next)).toContain("text");
    expect(ids(next)).not.toContain("logo");
    expect(project.text).toBeUndefined();
  });
  it("then typing the name fills the text and moves on", async () => {
    const { turns, project } = await simulate([...toLogo, { action: { blockId: "logo", type: "skip" } }, "קפה לוטוס"]);
    expect(project.text).toBe("קפה לוטוס");
    expect(ids(turns.at(-1)!.response)).not.toContain("logo");
  });
  it("'אין לי לוגו' typed behaves the same", async () => {
    const { turns } = await simulate([...toLogo, "אין לי לוגו"]);
    expect(ids(turns.at(-1)!.response)).toContain("text");
    expect(ids(turns.at(-1)!.response)).not.toContain("logo");
  });
});
