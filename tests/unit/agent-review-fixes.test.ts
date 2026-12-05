/**
 * Review round 1 — engine fixes (docs/reviews/round-1-ux.md #2 #4 #5 #6 #7 #8 #9 #10 #12 #15, creative #3)
 * and the schema security items S4 (hex-only colours) / S7 (control + bidi characters).
 */
import { describe, expect, it } from "vitest";
import { classifyAttachment, fmtPricingMethod, productLabel, runTurn, sentenceCount } from "@/lib/agent/engine";
import { parseCity } from "@/lib/agent/nlu";
import { attachment, choose, simulate, type SimStep } from "@/lib/agent/simulate";
import { chatRequestSchema, coerceColors, projectSchema, specPatchSchema, stripUnsafeChars, uiBlockSchema } from "@/lib/agent/schema";
import { emptyProject, STARTER_PROMPTS, type ChatResponse, type UIBlock } from "@/lib/agent/types";

const blocks = (r: ChatResponse) => r.messages.flatMap((m) => m.ui ?? []);
const ids = (r: ChatResponse) => blocks(r).map((b) => b.id);
const text = (r: ChatResponse) => r.messages.map((m) => m.text).join("\n");
const lastLine = (r: ChatResponse) => text(r).split("\n").filter(Boolean).pop() ?? "";
const ACTION_TYPES = new Set<UIBlock["type"]>(["choices", "material-picker", "dimensions", "quantity", "text-content", "color-picker", "upload-request", "recommendation", "variants"]);

/** store sign up to the dims answer, lightbox 400 cm wide → the flex recommendation is offered */
const STORE_TO_DIMS: SimStep[] = [
  "אני צריך שלט לחנות",
  { action: { blockId: "photo", type: "submit", label: "צירפתי תמונת חזית" }, attachments: [attachment("storefront-photo", { name: "storefront.jpg", mime: "image/jpeg", width: 1600, height: 900 })] },
  choose("style", "lightbox", { style: "lightbox", lighting: "internal", productId: 2 }, "ארגז אור"),
  { action: { blockId: "text", type: "submit", patch: { text: "קפה לוטוס" }, label: "קפה לוטוס" } },
  { action: { blockId: "dims", type: "submit", patch: { widthCm: 400, heightCm: 80 }, label: "400 × 80 ס״מ" } },
];
const STORE_REST: SimStep[] = [
  choose("lighting", "3000", { colorTemperatureK: 3000, lighting: "internal" }, "3000K"),
  choose("install", "install", { installation: { needed: true } }, "התקנה ע״י מאגרית"),
  choose("install-height", "low", { installation: { heightM: 2.5 } }, "עד 2.5 מ׳"),
  choose("electricity", "yes", { installation: { electricityPoint: true } }, "יש נקודת חשמל"),
];

describe("UX #2 — a recommendation stays live until it is answered", () => {
  it("leads its turn: block first, lead-in sentence last, no question after it", async () => {
    const { turns } = await simulate(STORE_TO_DIMS);
    const r = turns[4].response;
    expect(ids(r)[0]).toBe("rec-lightbox-flex");
    expect(lastLine(r)).toMatch(/יש לי המלצה מקצועית אחת:$/);
    expect(blocks(r).filter((b) => ACTION_TYPES.has(b.type)).length).toBeLessThanOrEqual(2);
    expect(r.project.engineState?.answered ?? []).toEqual([]);
  });

  it("answering another block first does not drop it — it is re-offered above the summary", async () => {
    const { turns, project } = await simulate([...STORE_TO_DIMS, ...STORE_REST]);
    const middle = turns.slice(5, -1).map((t) => t.response);
    for (const r of middle) expect(ids(r)).not.toContain("rec-lightbox-flex"); // not repeated every turn
    const last = turns[turns.length - 1].response;
    expect(ids(last)).toEqual(expect.arrayContaining(["rec-lightbox-flex", "summary", "quote-form"]));
    expect(ids(last)[0]).toBe("rec-lightbox-flex");
    expect(lastLine(last)).toMatch(/נשארה פתוחה/);
    expect(project.engineState?.lastAsked).toContain("rec:rec-lightbox-flex");
  });

  it("once answered (declined) it is never offered again", async () => {
    const { turns } = await simulate([
      ...STORE_TO_DIMS,
      { action: { blockId: "rec-lightbox-flex", type: "decline", label: "נשארים עם פרספקס" } },
      ...STORE_REST,
    ]);
    expect(turns[5].response.project.engineState?.answered).toContain("rec-lightbox-flex:declined");
    expect(turns[5].response.project.material).toBe("חזית פרספקס");
    for (const t of turns.slice(5)) expect(ids(t.response)).not.toContain("rec-lightbox-flex");
  });

  it("a design-file upload while the mesh advice is live does not drop it (J2)", async () => {
    const { turns } = await simulate([
      "שמשונית 3 על 1, 2 יחידות, טבעות מסביב",
      choose("usage", "fence", { environment: "outdoor", notes: "תלייה על גדר / שטח פתוח" }, "על גדר / בשטח פתוח"),
      choose("designFile", "has-file", { design: { hasPrintReadyFile: true } }, "יש קובץ מוכן"),
      { action: { blockId: "designUpload", type: "submit", label: "צירפתי קובץ" }, attachments: [attachment("design-file", { name: "banner-design.pdf", mime: "application/pdf" })] },
    ]);
    expect(ids(turns[1].response)[0]).toBe("rec-banner-mesh");
    const last = turns[3].response;
    expect(ids(last)).toEqual(expect.arrayContaining(["rec-banner-mesh", "summary", "quote-form"]));
    expect(last.project.design?.hasPrintReadyFile).toBe(true);
  });

  it("a bare 'כן' answers the leading recommendation only, not its companion question", async () => {
    const { turns } = await simulate(["שמשונית 3 על 1, 2 יחידות, טבעות מסביב", choose("usage", "fence", { environment: "outdoor", notes: "תלייה על גדר / שטח פתוח" }, "על גדר"), "כן"]);
    expect(ids(turns[1].response)).toEqual(["rec-banner-mesh", "designFile"]);
    const p = turns[2].response.project;
    expect(p.productId).toBe(66);
    expect(p.material).toBe("רשת מאש");
    expect(p.design?.hasPrintReadyFile).toBeUndefined();
    expect(ids(turns[2].response)).toContain("designFile");
  });

  it("a short 'כן' accepts the recommendation that was just asked", async () => {
    const { turns } = await simulate(["אני צריך 4 שלטים לחניון 1 על 1 מטר מפח שיהיה כתוב יציאה", "כן"]);
    expect(turns[1].response.project.material).toBe("אלוקובונד 3 מ״מ");
    expect(turns[1].response.project.engineState?.answered).toContain("rec-parking-alucobond:accepted");
  });
});

describe("UX #4 — untyped uploads are classified, acknowledged, written back and never re-requested", () => {
  it("a hero logo ('other' + 'לוגו' in the text) becomes kind logo and the logo is not asked again", async () => {
    const { turns, project } = await simulate([
      { text: "זה הלוגו שלי, אני צריך שלט מואר לחזית של מספרה", attachments: [attachment("other", { name: "IMG_2231.png" })] },
      "ארגז אור",
      "3 מטר על 80",
      "לבן חם",
    ]);
    expect(project.attachments[0].kind).toBe("logo");
    expect(text(turns[0].response)).toMatch(/קיבלתי את הלוגו/);
    for (const t of turns) {
      expect(ids(t.response)).not.toContain("logo");
      expect(text(t.response)).not.toMatch(/העלו אותו|העלו את הלוגו/);
    }
    // round 2, M3: the logo no longer stands in for the wording — it is asked, with a one-tap "רק הלוגו"
    expect(ids(turns[1].response)).toEqual(expect.arrayContaining(["text", "logo-only"]));
    expect(project.text).toBeUndefined(); // "לבן חם" is a light colour, not the sign's wording
    expect(project.colorTemperatureK).toBe(3000);
  });

  it("classifies by file name, print format and photo shape", () => {
    expect(classifyAttachment({ name: "my-logo.png", mime: "image/png" })).toBe("logo");
    expect(classifyAttachment({ name: "sign.pdf", mime: "application/pdf" })).toBe("design-file");
    expect(classifyAttachment({ name: "art.ai", mime: "application/postscript" })).toBe("design-file");
    expect(classifyAttachment({ name: "front.png", mime: "image/png", width: 1600, height: 900 })).toBe("storefront-photo");
    expect(classifyAttachment({ name: "x.png", mime: "image/png", width: 800, height: 800 })).toBe("other");
    expect(classifyAttachment({ name: "x.png", mime: "image/png" }, "מצרף את הלוגו")).toBe("logo");
  });

  it("an ambiguous upload gets one question with a one-tap choice that writes the kind back", async () => {
    const { turns, project } = await simulate([
      "אני צריך שלט לחנות",
      { attachments: [attachment("other", { name: "IMG_1.png", width: 900, height: 900 })] },
      choose("file-kind", "logo", undefined, "לוגו"),
    ]);
    const asked = turns[1].response;
    expect(text(asked)).toContain("קיבלתי — זה לוגו, תמונת חזית או קובץ להדפסה?");
    const kinds = blocks(asked).find((b) => b.id === "file-kind");
    expect(kinds?.type).toBe("choices");
    expect(project.attachments[0].kind).toBe("logo");
    expect(text(turns[2].response)).toMatch(/קיבלתי את הלוגו/);
  });

  it("a composer JPEG keeps its storefront guess, unless the text says it is a logo", async () => {
    const photo = await simulate(["אני צריך שלט לחנות", { attachments: [attachment("storefront-photo", { name: "IMG_9.jpg", mime: "image/jpeg" })] }]);
    expect(photo.project.attachments[0].kind).toBe("storefront-photo");
    const logo = await simulate(["אני צריך שלט לחנות", { text: "זה הלוגו", attachments: [attachment("storefront-photo", { name: "IMG_9.jpg", mime: "image/jpeg" })] }]);
    expect(logo.project.attachments[0].kind).toBe("logo");
  });
});

describe("UX #5 — a design file means print-ready: no text / colour questions", () => {
  it("sets hasPrintReadyFile and never asks for text or colours", async () => {
    const { turns, project } = await simulate([
      "אני צריך שמשונית",
      { text: "זה הקובץ", attachments: [attachment("other", { name: "banner.pdf", mime: "application/pdf" })] },
      "3 על 1, 2 יחידות, טבעות מסביב, על גדר",
      "זהו",
    ]);
    expect(project.attachments[0].kind).toBe("design-file");
    expect(project.design?.hasPrintReadyFile).toBe(true);
    expect(text(turns[1].response)).toMatch(/קיבלתי את קובץ העיצוב/);
    for (const t of turns) for (const id of ["text", "colors", "designFile", "designUpload", "designAssets"]) expect(ids(t.response)).not.toContain(id);
  });
});

describe("UX #6 — accept patches set the material; honest summary wording", () => {
  it("accepting the flex advice sets product 3 AND the flex material", async () => {
    const { turns } = await simulate([...STORE_TO_DIMS, { action: { blockId: "rec-lightbox-flex", type: "choose", optionId: "accept", patch: { productId: 3 }, label: "עוברים לארגז פלקס" } }]);
    const p = turns[5].response.project;
    expect(p.productId).toBe(3);
    expect(p.material).toBe("חזית פלקס מתוחה");
    expect(p.engineState?.answered).toContain("rec-lightbox-flex:accepted");
  });

  it("every material recommendation's accept patch carries a material", async () => {
    const parking = await simulate(["אני צריך 4 שלטים לחניון 1 על 1 מטר מפח שיהיה כתוב יציאה"]);
    const mesh = await simulate(["שמשונית 3 על 1, 2 יחידות, טבעות מסביב", choose("usage", "fence", { environment: "outdoor", notes: "תלייה על גדר / שטח פתוח" }, "על גדר")]);
    const flex = await simulate(STORE_TO_DIMS);
    for (const r of [parking.turns[0].response, mesh.turns[1].response, flex.turns[4].response]) {
      const rec = blocks(r).find((b) => b.type === "recommendation") as Extract<UIBlock, { type: "recommendation" }>;
      expect(rec.accept.patch.material).toBeTruthy();
    }
  });

  it("a single store sign defaults to quantity 1 and says so", async () => {
    const { project, turns } = await simulate([...STORE_TO_DIMS, { action: { blockId: "rec-lightbox-flex", type: "decline" } }, ...STORE_REST]);
    expect(project.quantity).toBe(1);
    expect(text(turns[turns.length - 1].response)).toContain("כמות: 1 — אפשר לשנות.");
  });

  it("never says 'סיימנו לאפיין' while required details are missing", async () => {
    const { turns } = await simulate(["אני צריך שמשונית", "זהו, תסכם"]);
    const r = turns[1].response;
    expect(r.project.missing?.length).toBeGreaterThan(0);
    expect(text(r)).not.toMatch(/סיימנו לאפיין/);
    expect(text(r)).toMatch(/(כמעט סיימנו|סיכום ביניים) — חסר עוד: /);
    expect(ids(r)).toContain("summary");
  });
});

describe("UX #7 — the summary upsell never contradicts size or accepted advice", () => {
  it("no product-3 'up to 3 m' upsell for a 400 cm box (accepted flex advice)", async () => {
    const { turns } = await simulate([
      ...STORE_TO_DIMS,
      { action: { blockId: "rec-lightbox-flex", type: "choose", optionId: "accept", patch: { productId: 3 }, label: "עוברים לארגז פלקס" } },
      ...STORE_REST,
    ]);
    for (const t of turns) expect(ids(t.response)).not.toContain("rec-upsell-3");
  });

  it("no product-3 upsell for a 400 cm flex box chosen directly either", async () => {
    const { turns } = await simulate(["ארגז אור עם חזית מתוחה פלקס 4 על 1 מטר, כתוב לולו, לבן חם, בלי התקנה", "זהו"]);
    for (const t of turns) expect(ids(t.response)).not.toContain("rec-upsell-3");
  });
});

describe("UX #8 — the quote CTA typed again while the form is on screen", () => {
  it("answers in one line, without reprinting the summary or new blocks", async () => {
    const { turns } = await simulate([
      "אני צריך 4 שלטים לחניון 1 על 1 מטר מפח שיהיה כתוב יציאה עם חץ שמאלה",
      { action: { blockId: "rec-parking-alucobond", type: "decline" } },
      choose("finishing", "reflective", { finishing: { reflective: true } }, "מחזיר אור"),
      choose("install", "self", { installation: { needed: false } }, "משלוח"),
      "לשלוח בקשה להצעת מחיר",
    ]);
    expect(turns[3].response.suggestions).toContain("לשלוח בקשה להצעת מחיר");
    const r = turns[4].response;
    expect(text(r)).toBe("הטופס להצעת מחיר נמצא כאן למטה — נשאר רק למלא פרטי קשר.");
    expect(blocks(r)).toHaveLength(0);
    expect(r.project.stage).toBe("summary");
  });

  it("with no live form, the CTA goes straight to the summary and the quote form", async () => {
    const { turns } = await simulate(["אני רוצה להזמין שמשונית 3 על 1, 2 יחידות", "לשלוח בקשה להצעת מחיר"]);
    const r = turns[1].response;
    expect(ids(r)).toEqual(expect.arrayContaining(["summary", "quote-form"]));
    expect(text(r)).toMatch(/כמעט סיימנו — חסר עוד: /); // 3 details missing → "כמעט", never "סיימנו לאפיין"
    expect(text(r)).not.toMatch(/סיימנו לאפיין/);
  });
});

describe("UX #9 — installation city", () => {
  it("is captured from free text", async () => {
    const { project } = await simulate(["שלט לחנות, ארגז אור 3 על 1 מטר, כתוב לולו, לבן חם, עם התקנה בחיפה"]);
    expect(project.installation?.city).toBe("חיפה");
  });

  it("is offered as an optional input when installation is needed, and the answer lands in installation.city", async () => {
    const { turns, project } = await simulate([...STORE_TO_DIMS, { action: { blockId: "rec-lightbox-flex", type: "decline" } }, ...STORE_REST.slice(0, 3)]);
    const withCity = turns.find((t) => ids(t.response).includes("install-city"));
    expect(withCity).toBeDefined();
    const block = blocks(withCity!.response).find((b) => b.id === "install-city");
    expect(block).toMatchObject({ type: "text-content", title: "עיר / יישוב ההתקנה" });
    expect(project.installation?.city).toBeUndefined();
    const after = await simulate([{ action: { blockId: "install-city", type: "submit", patch: { text: "כפר סבא" }, label: "כפר סבא" } }], { llm: null }, project);
    expect(after.project.installation?.city).toBe("כפר סבא");
    expect(after.project.text).toBe("קפה לוטוס"); // the city input never overwrites the sign text
  });

  it("a bare answer right after the city question is taken as the city", async () => {
    const { project } = await simulate([...STORE_TO_DIMS, { action: { blockId: "rec-lightbox-flex", type: "decline" } }, ...STORE_REST.slice(0, 3), "ברעננה"]);
    expect(project.installation?.city).toBe("רעננה");
  });

  it("never blocks the summary", async () => {
    const { turns, project } = await simulate([...STORE_TO_DIMS, { action: { blockId: "rec-lightbox-flex", type: "decline" } }, ...STORE_REST]);
    expect(project.installation?.city).toBeUndefined();
    expect(project.missing).toEqual([]);
    expect(ids(turns[turns.length - 1].response)).toContain("summary");
  });

  it("parseCity: clear phrases only", () => {
    expect(parseCity("ההתקנה בתל אביב", new Set())).toBe("תל אביב");
    expect(parseCity("אנחנו ביישוב צור הדסה", new Set())).toBe("צור הדסה");
    expect(parseCity("יש חשמל", new Set(["installCity"]))).toBeUndefined();
    expect(parseCity("בשלט גדול", new Set())).toBeUndefined();
  });
});

describe("UX #10 — honest quote confirmation", () => {
  it("demo / unknown delivery: saved in demo mode, team not notified, phone given", async () => {
    // the UI reports a demo-stored lead ("(מצב הדגמה)") and its delivery card says so (role=status) → round 2, m1: the
    // reply does not restate it — ONE short next-step line with the phone, and no repeated notice
    const { turns } = await simulate(["4 שלטים לחניון 1 על 1", { action: { blockId: "quote-form", type: "submit", patch: { stage: "quote-requested" }, label: "שלחתי בקשה להצעת מחיר (מצב הדגמה)" } }]);
    const r = turns[1].response;
    expect(text(r)).not.toMatch(/מצב הדגמה|לא נשלח מייל/);
    expect(text(r).split("\n")).toHaveLength(1);
    expect(text(r)).toContain("050-5365460");
    expect(text(r)).not.toMatch(/נשלחה|מומחה מאגרית עובר/);
    expect(blocks(r).find((b) => b.id === "quote-ack")).toBeUndefined();
    // delivery not reported at all → the full honest wording + the warning notice
    const unknown = (await simulate(["4 שלטים לחניון 1 על 1", { action: { blockId: "quote-form", type: "submit", patch: { stage: "quote-requested" } } }])).turns[1].response;
    expect(text(unknown)).toMatch(/מצב הדגמה[\s\S]*הצוות לא קיבל הודעה/);
    expect(text(unknown)).toContain("050-5365460");
    expect(blocks(unknown).find((b) => b.id === "quote-ack")).toMatchObject({ tone: "warning" });
  });

  it("confirmed delivery: says it was sent and lists the next steps", async () => {
    const { turns } = await simulate(["4 שלטים לחניון 1 על 1", { action: { blockId: "quote-form", type: "submit", optionId: "sent", patch: { stage: "quote-requested" } } }]);
    expect(text(turns[1].response)).toMatch(/נשלחה לצוות מאגרית[\s\S]*מה קורה עכשיו/);
  });
});

describe("UX #12 / creative #3 — copy and block policy", () => {
  const openers = [...STARTER_PROMPTS, "אני צריך 4 שלטים לחניון 1 על 1 מטר מפח שיהיה כתוב יציאה עם חץ שמאלה", "שלט לחנות, ארגז אור 4 על 1 מטר", "אני רוצה לדבר עם נציג", "אני מעצבת ויש לי קובץ PDF סגור לשמשונית 4 על 2", "רשת של 12 סניפים צריכה החלפת שילוט"];
  it.each(openers)("first turn ≤ 2 sentences: %s", async (opener) => {
    const r = await runTurn({ sessionId: "s", project: emptyProject("p"), history: [], message: { text: opener } }, { llm: null });
    expect(sentenceCount(text(r))).toBeLessThanOrEqual(2);
    expect(text(r)).toMatch(/AI/);
  });

  it("the expert card appears once — at the summary for a measure-route sign", async () => {
    const { turns } = await simulate([...STORE_TO_DIMS, { action: { blockId: "rec-lightbox-flex", type: "decline" } }, ...STORE_REST, "לשנות פרט"]);
    const all = turns.flatMap((t) => blocks(t.response)).filter((b) => b.type === "handoff");
    expect(all).toHaveLength(1);
    expect(ids(turns[0].response)).not.toContain("handoff");
    expect(turns.slice(0, -2).every((t) => !(t.response.suggestions ?? []).includes("לדבר עם נציג"))).toBe(true);
  });

  it("the expert card is shown when the customer asks", async () => {
    const { turns } = await simulate(["שמשונית 3 על 1", "אני רוצה לדבר עם נציג"]);
    expect(ids(turns[0].response)).not.toContain("handoff");
    expect(ids(turns[1].response)).toContain("handoff");
    expect(text(turns[1].response)).toContain("050-5365460");
  });

  it("quick replies never duplicate a button of the same turn", async () => {
    const { turns } = await simulate(["אני צריך שלט לחנות", "דלג", "ארגז אור", "כתוב לולו", "3 על 1", "לבן חם", "עם התקנה"]);
    for (const t of turns) {
      const labels = new Set(blocks(t.response).flatMap((b) => ("options" in b ? b.options.map((o) => o.label) : [])));
      for (const s of t.response.suggestions ?? []) expect(labels.has(s)).toBe(false);
    }
    expect(turns[0].response.suggestions ?? []).not.toContain("אין לי תמונה כרגע");
  });

  it("install details: only the missing sub-question, never the one just answered", async () => {
    const { turns } = await simulate(["שלט לחנות, ארגז אור 3 על 1 מטר, כתוב לולו, לבן חם", "עם התקנה, יש נקודת חשמל"]);
    const r = turns[1].response;
    expect(text(r)).not.toMatch(/נקודת חשמל קרובה/);
    expect(ids(r)).not.toContain("electricity");
    expect(ids(r)).toContain("install-height");
  });

  it("no progress counter in the text", async () => {
    const { turns } = await simulate(["אני רוצה להזמין שמשונית", "3 על 1", "2 יחידות"]);
    for (const t of turns) expect(text(t.response)).not.toMatch(/התקדמות|מתוך \d/);
  });

  it("at most one primary action + one related block on question turns", async () => {
    const { turns } = await simulate(["אני צריך 4 שלטים לחניון 1 על 1 מטר מפח שיהיה כתוב יציאה עם חץ שמאלה", "לא", "מחזיר אור", "משלוח"]);
    const first = turns[0].response;
    expect(ids(first)).toEqual(["rec-parking-alucobond", "viz"]);
    for (const t of turns) for (const b of blocks(t.response)) expect(uiBlockSchema.safeParse(b).success).toBe(true);
  });
});

describe("UX #15 — copy glitches", () => {
  it("quote note without nested parentheses", async () => {
    expect(fmtPricingMethod("לפי מ״ר (מינימום הזמנה)")).toBe("לפי מ״ר · מינימום הזמנה");
    const { turns } = await simulate(["שמשונית 3 על 1, 2 יחידות, טבעות מסביב, בפנים, יש לי קובץ", "זהו"]);
    const form = turns.flatMap((t) => blocks(t.response)).find((b) => b.type === "quote-form") as Extract<UIBlock, { type: "quote-form" }>;
    expect(form.note).not.toMatch(/\([^)]*\(/);
  });

  it("product labels drop parenthetical example text", async () => {
    expect(productLabel("שלט לחניון פרטי / בניין מגורים ('חניה לדיירים בלבד – רכב זר ייגרר')")).toBe("שלט לחניון פרטי / בניין מגורים");
    const { project } = await simulate(["שלט חניה לדיירים בלבד לבניין מגורים"]);
    expect(project.productName ?? "").not.toMatch(/[(']/);
  });

  it("a slot captured from free text is not asked again", async () => {
    const { turns } = await simulate(["אני רוצה להזמין שמשונית", "3 על 1, שתי יחידות"]);
    expect(ids(turns[1].response)).not.toContain("dims");
    expect(ids(turns[1].response)).not.toContain("quantity");
  });
});

describe("security S4 — colours are hex-only", () => {
  it("rejects CSS injection in colours", () => {
    const bad = { colors: { foreground: "#b00;position:fixed;scale:300", background: "#fff" } };
    expect(specPatchSchema.safeParse(bad).success).toBe(false);
    expect(projectSchema.safeParse({ ...emptyProject("p"), ...bad }).success).toBe(false);
    expect(specPatchSchema.safeParse({ colors: { foreground: "#B00", background: "#ffffff", accent: "#11223344" } }).success).toBe(true);
    expect(specPatchSchema.safeParse({ colors: { foreground: "red", background: "#fff" } }).success).toBe(false);
    expect(uiBlockSchema.safeParse({ type: "color-picker", id: "c", title: "t", palette: [{ name: "x", value: "url(javascript:alert(1))" }] }).success).toBe(false);
  });

  it("maps named colours to hex and drops a colour object that still is not hex", () => {
    expect(coerceColors({ colors: { foreground: "לבן", background: "black" } })).toEqual({ colors: { foreground: "#FFFFFF", background: "#111111" } });
    expect(coerceColors({ text: "x", colors: { foreground: "#b00;position:fixed", background: "#fff" } })).toEqual({ text: "x" });
  });

  it("an injected colour in a client action never reaches the project", async () => {
    const r = await runTurn(
      { sessionId: "s", project: emptyProject("p"), history: [], action: { blockId: "colors", type: "choose", patch: { journey: "store-sign", colors: { foreground: "#b00;position:fixed", background: "#fff" } } } },
      { llm: null },
    );
    expect(r.project.colors).toBeUndefined();
    expect(r.project.journey).toBe("store-sign");
  });
});

describe("security S7 — control and bidi-override characters are stripped", () => {
  it("strips bidi overrides / isolates and C0/C1 controls from single-line fields", () => {
    expect(stripUnsafeChars("abc‮evil⁦x⁩\u0000\u0007\u009B")).toBe("abcevilx");
    const r = specPatchSchema.parse({ text: "קפה‮ לוטוס\n", businessType: "⁧מספרה⁩" });
    expect(r.text).toBe("קפה לוטוס ");
    expect(r.businessType).toBe("מספרה");
  });

  it("keeps line breaks (and Hebrew marks) in multi-line chat text", () => {
    const parsed = chatRequestSchema.parse({
      sessionId: "s",
      project: emptyProject("p"),
      history: [],
      message: { text: "שורה 1\r\nשורה‮ 2‏" },
    });
    expect(parsed.message?.text).toBe("שורה 1\nשורה 2‏");
  });

  it("applies to attachment names and history too", () => {
    const parsed = chatRequestSchema.parse({
      sessionId: "s",
      project: { ...emptyProject("p"), attachments: [attachment("logo", { name: "logo‮gnp.exe" })] },
      history: [{ id: "u1", role: "user", text: "hi⁦", createdAt: "x" }],
    });
    expect(parsed.project.attachments[0].name).toBe("logognp.exe");
    expect(parsed.history[0].text).toBe("hi");
  });
});
