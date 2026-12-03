import { describe, expect, it } from "vitest";
import { runTurn } from "@/lib/agent/engine";
import { attachment, choose, simulate } from "@/lib/agent/simulate";
import { chatRequestSchema, uiBlockSchema } from "@/lib/agent/schema";
import { emptyProject, STARTER_PROMPTS, type ChatResponse, type UIBlock } from "@/lib/agent/types";

const blocks = (r: ChatResponse) => r.messages.flatMap((m) => m.ui ?? []);
const types = (r: ChatResponse) => blocks(r).map((b) => b.type);
const find = <T extends UIBlock["type"]>(r: ChatResponse, type: T) => blocks(r).find((b) => b.type === type) as Extract<UIBlock, { type: T }> | undefined;
const allText = (rs: { response: ChatResponse }[]) => rs.map((t) => t.response.messages.map((m) => m.text).join("\n")).join("\n");

describe("first turn", () => {
  it("greets transparently as an AI and offers journeys", async () => {
    const r = await runTurn({ sessionId: "s", project: emptyProject("p"), history: [] }, { llm: null });
    expect(r.messages[0].text).toMatch(/AI/);
    expect(r.messages[0].text).toMatch(/נבדק ע״י מומחה/);
    expect(types(r)).toContain("choices");
    expect(r.engine.mode).toBe("local-rules");
    expect(r.project.stage).toBe("discover");
  });

  it.each(STARTER_PROMPTS)("starter prompt '%s' gets a structured, useful answer", async (prompt) => {
    const r = await runTurn({ sessionId: "s", project: emptyProject("p"), history: [], message: { text: prompt } }, { llm: null });
    expect(r.messages[0].text.length).toBeGreaterThan(20);
    expect(blocks(r).length).toBeGreaterThan(0);
    for (const b of blocks(r)) expect(uiBlockSchema.safeParse(b).success).toBe(true);
  });
});

describe("journey (a) parking — brief example", () => {
  it("4 signs 1×1 m metal 'יציאה' + left arrow → alucobond recommendation → summary + quote form", async () => {
    const { turns, project } = await simulate([
      "אני צריך 4 שלטים לחניון 1 על 1 מטר מפח שיהיה כתוב יציאה עם חץ שמאלה",
      choose("rec-parking-alucobond", "accept", { material: "אלוקובונד 3 מ״מ" }, "עוברים לאלוקובונד"),
      "עם מחזיר אור",
      "רק משלוח",
    ]);
    const t1 = turns[0].response;
    expect(t1.project).toMatchObject({ journey: "parking", productId: 108, quantity: 4, widthCm: 100, heightCm: 100, text: "יציאה", arrow: "left", material: "פח" });
    const rec = find(t1, "recommendation")!;
    expect(rec.body).toContain("אלוקובונד 3 מ״מ");
    expect(rec.body).toMatch(/לא מחליד/);
    expect(rec.body).toMatch(/קל יותר להתקנה/);
    expect(rec.accept.patch.material).toBe("אלוקובונד 3 מ״מ");
    expect(types(t1)).toContain("visualization");
    // never re-asks known info
    expect(types(t1)).not.toContain("dimensions");
    expect(types(t1)).not.toContain("quantity");
    expect(types(t1)).not.toContain("text-content");

    expect(turns[1].response.project.material).toBe("אלוקובונד 3 מ״מ");
    expect(turns[1].response.messages[0].text).toMatch(/עדכנתי/);
    expect(turns[2].response.project.finishing?.reflective).toBe(true);

    const last = turns[3].response;
    expect(project.installation?.needed).toBe(false);
    expect(last.project.stage).toBe("summary");
    expect(last.project.missing).toEqual([]);
    expect(types(last)).toEqual(expect.arrayContaining(["summary", "quote-form"]));
    // recommendation shown only once
    expect(turns.slice(1).some((t) => types(t.response).includes("recommendation") && find(t.response, "recommendation")!.id === "rec-parking-alucobond")).toBe(false);
  });

  it("accepting the recommendation by text ('כן') also works", async () => {
    const { project } = await simulate(["4 שלטים לחניון 1 על 1 מטר מפח, כתוב יציאה עם חץ שמאלה", "כן"]);
    expect(project.material).toBe("אלוקובונד 3 מ״מ");
  });

  it("private parking maps to product 194 and does not ask for an arrow", async () => {
    const { turns } = await simulate(["שלט לחניה לדיירים בלבד - רכב זר ייגרר"]);
    const r = turns[0].response;
    expect(r.project.productId).toBe(194);
    expect(blocks(r).some((b) => b.id === "arrow")).toBe(false);
  });
});

describe("journey (b) banner / שמשונית", () => {
  it("size, quantity, grommets, no design → asks logo/brand book/website → visualization → summary", async () => {
    const { turns, project } = await simulate([
      "אני רוצה להזמין שמשונית",
      "3 על 1 מטר, 2 יחידות",
      "טבעות מסביב",
      "על חזית המבנה",
      "אין לי עיצוב",
      { attachments: [attachment("logo")] },
      "נפתחנו!",
      "לפי הלוגו",
    ]);
    expect(turns[0].response.project).toMatchObject({ journey: "banner", productId: 64, style: "banner" });
    // one question per turn (review round 2, m3): dimensions first, quantity on its own turn
    expect(types(turns[0].response)).toEqual(["dimensions"]);
    expect(turns[1].response.project).toMatchObject({ widthCm: 300, heightCm: 100, quantity: 2 });
    expect(turns[2].response.project.finishing?.grommets).toBe(true);
    const askAssets = turns[4].response;
    const up = find(askAssets, "upload-request")!;
    expect(up.kinds).toEqual(expect.arrayContaining(["logo", "brand-book"]));
    expect(askAssets.messages[0].text).toMatch(/אתר/);
    expect(askAssets.project.stage).toBe("design");
    expect(types(turns[5].response)).toContain("visualization");
    expect(turns[6].response.project.text).toMatch(/^נפתחנו/);
    const last = turns[7].response;
    expect(project.stage).toBe("summary");
    expect(types(last)).toEqual(expect.arrayContaining(["summary", "quote-form"]));
  });

  it("wind-exposed fence → mesh recommendation from the catalog upsell", async () => {
    const { turns } = await simulate(["שמשונית 6 על 2 מטר לגדר ארוכה בשטח פתוח"]);
    const rec = find(turns[0].response, "recommendation");
    expect(rec?.id).toBe("rec-banner-mesh");
    expect(rec?.accept.patch.productId).toBe(66);
  });
});

describe("journey (c) store sign", () => {
  it("photo → type → dimensions → lighting → install → visualization → summary (+ human review for measure route)", async () => {
    const { turns, project } = await simulate([
      "אני צריך שלט לחנות",
      { attachments: [attachment("storefront-photo")] },
      choose("style", "channel-letters", { style: "channel-letters", lighting: "front", productId: 16 }, "אותיות בנויות מוארות"),
      'השם: "לולו"',
      "4 מטר על 1 מטר",
      "לבן חם",
      "עם התקנה",
      "עד 2.5 מטר, יש חשמל, בתל אביב",
    ]);
    expect(find(turns[0].response, "upload-request")?.kinds).toContain("storefront-photo");
    expect(turns[0].response.project.needsHuman).toBe(true); // measure route
    // the expert card is not part of the first turn any more — it appears once, next to the summary (UX #12)
    expect(types(turns[0].response)).not.toContain("handoff");
    expect(find(turns[1].response, "choices")?.id).toBe("style");
    expect(turns[2].response.project.productId).toBe(16);
    expect(types(turns[3].response)).toContain("visualization");
    expect(find(turns[3].response, "visualization")?.caption).toMatch(/המחשה/);
    expect(find(turns[4].response, "choices")?.id).toBe("lighting");
    expect(find(turns[5].response, "choices")?.id).toBe("install");
    expect(project).toMatchObject({ text: "לולו", widthCm: 400, heightCm: 100, colorTemperatureK: 3000, installation: { needed: true, heightM: 2.5, electricityPoint: true, city: "תל אביב" } });
    const last = turns[7].response;
    expect(project.stage).toBe("summary");
    expect(types(last)).toEqual(expect.arrayContaining(["summary", "quote-form", "handoff"]));
    expect(turns.flatMap((t) => types(t.response)).filter((t) => t === "handoff")).toHaveLength(1);
  });

  it("high installation flags human review", async () => {
    const { project } = await simulate(["שלט מואר לחזית העסק, השלט יותקן בגובה 6 מטר"]);
    expect(project.needsHuman).toBe(true);
    expect(project.humanReason).toMatch(/2\.5/);
  });
});

describe("edge cases (brief NG §38)", () => {
  it("unknown need → asks about the goal, then recommends options with a comparison", async () => {
    const { turns } = await simulate(["אני לא יודע איזה שלט מתאים לי", "יש לי מספרה ברמת גן"]);
    expect(find(turns[0].response, "choices")?.id).toBe("goal");
    const r = turns[1].response;
    const cmp = find(r, "comparison")!;
    expect(cmp.columns.length).toBeGreaterThanOrEqual(2);
    expect(find(r, "choices")?.id).toBe("style");
    expect(r.project.installation?.city).toBe("רמת גן");
  });

  it("out of scope (billboards / screens) → honest redirect with alternatives", async () => {
    const { turns } = await simulate(["אני צריך בילבורד לצד הכביש", "ומסך לד לחזית?"]);
    expect(turns[0].response.messages[0].text).toMatch(/אינו בתחום/);
    expect(find(turns[0].response, "choices")?.options.some((o) => o.patch?.journey === "banner")).toBe(true);
    expect(turns[1].response.messages[0].text).toMatch(/מסכים/);
  });

  it("correction overrides earlier values", async () => {
    const { turns, project } = await simulate(["שלטים לחניון, 2 על 1 מטר, 3 שלטים", "בעצם 1 על 1 מטר"]);
    expect(turns[0].response.project.widthCm).toBe(200);
    expect(project).toMatchObject({ widthCm: 100, heightCm: 100, quantity: 3 });
    expect(turns[1].response.messages[0].text).toMatch(/עדכנתי/);
  });

  it("conflicting sizes → asks which, does not guess", async () => {
    const { turns } = await simulate(["שמשונית 2 על 1 או 3 על 1"]);
    const r = turns[0].response;
    expect(r.project.widthCm).toBeUndefined();
    const c = blocks(r).find((b) => b.id === "dims-conflict") as Extract<UIBlock, { type: "choices" }>;
    expect(c.options).toHaveLength(2);
    expect(c.options[1].patch).toMatchObject({ widthCm: 300, heightCm: 100 });
  });

  it("implausible size → clarifies units", async () => {
    const { turns } = await simulate(['שלט לחניון 3 על 2 ס"מ']);
    const c = blocks(turns[0].response).find((b) => b.id === "dims-clarify") as Extract<UIBlock, { type: "choices" }>;
    expect(c).toBeTruthy();
    expect(c.options[0].patch).toMatchObject({ widthCm: 300, heightCm: 200 });
    expect(turns[0].response.project.widthCm).toBeUndefined();
  });

  it("human handoff request at any stage keeps the spec", async () => {
    const { turns, project } = await simulate(["4 שלטים לחניון 1 על 1", "אפשר לדבר עם נציג?"]);
    const r = turns[1].response;
    expect(project.needsHuman).toBe(true);
    expect(project.humanReason).toMatch(/נציג/);
    expect(types(r)).toContain("handoff");
    expect(r.messages[0].text).toMatch(/050-5365460/);
    expect(project.quantity).toBe(4);
  });

  it("low-resolution file warning is acknowledged with a better-file suggestion", async () => {
    const { turns } = await simulate(["שמשונית", { attachments: [attachment("logo", { warnings: ["רזולוציה נמוכה להדפסה"] })] }]);
    const n = find(turns[1].response, "notice")!;
    expect(n.tone).toBe("warning");
    expect(n.text).toMatch(/וקטורי/);
  });

  it("mid-flow change of mind switches journey and resets journey-specific fields", async () => {
    const { project, turns } = await simulate(["אני צריך שלטים לחניון", "1 על 1, 4 שלטים", "רגע, בעצם אני צריך שמשונית"]);
    expect(project.journey).toBe("banner");
    expect(project.productId).toBe(64);
    expect(project.widthCm).toBeUndefined();
    expect(project.text).toBeUndefined();
    expect(turns[2].response.messages[0].text).toMatch(/עוברים לשמשונית/);
  });

  it("return after abandonment: a later turn continues from the saved project", async () => {
    const first = await simulate(["אני צריך 4 שלטים לחניון 1 על 1 מטר"]);
    const later = await simulate(["כתוב כניסה עם חץ ימינה"], { llm: null }, first.project);
    expect(later.project).toMatchObject({ quantity: 4, widthCm: 100, text: "כניסה", arrow: "right" });
    expect(later.turns[0].response.messages[0].text).not.toMatch(/AI/); // history empty but project restored — no re-greeting
  });

  it("chain / multi-branch → national rollout services, human review, handoff", async () => {
    const { turns, project } = await simulate(["אני מנהל רכש ברשת של 40 סניפים, צריכים להחליף שילוט בכל הארץ"]);
    const r = turns[0].response;
    expect(project.branches).toBe(40);
    expect(project.needsHuman).toBe(true);
    expect(r.messages[0].text).toMatch(/דואר ישראל/);
    const svc = blocks(r).find((b) => b.id === "chain-service") as Extract<UIBlock, { type: "choices" }>;
    expect(svc.options.map((o) => Number(o.id))).toEqual(expect.arrayContaining([151, 168]));
    expect(types(r)).toContain("handoff");
  });

  it("quote request without details explains what is needed (no price)", async () => {
    const { turns } = await simulate(["אני צריך 4 שלטים לחניון", "כמה זה עולה?"]);
    const t = turns[1].response.messages[0].text;
    expect(t).toMatch(/לפי יחידה ומידה/);
    expect(t).toMatch(/צוות מאגרית/);
  });

  it("visualization request before style is known says what is missing", async () => {
    const { turns } = await simulate(["אני צריך שלט לחנות", "אני רוצה לראות הדמיה"]);
    expect(turns[1].response.messages[0].text).toMatch(/כדי להציג הדמיה/);
    expect(find(turns[1].response, "choices")?.id).toBe("style");
  });

  it("voice-note transcript is understood like typed text", async () => {
    const { project } = await simulate([{ attachments: [attachment("voice-note", { transcript: "אני צריך שמשונית שלושה מטר על מטר לגדר" })] }]);
    expect(project).toMatchObject({ journey: "banner", widthCm: 300, heightCm: 100 });
  });

  it("skip on an optional upload is respected (not re-asked)", async () => {
    const { turns } = await simulate(["אני צריך שלט לחנות", { action: { blockId: "photo", type: "skip" } }, "ארגז אור"]);
    expect(blocks(turns[1].response).some((b) => b.id === "photo")).toBe(false);
    expect(blocks(turns[2].response).some((b) => b.id === "photo")).toBe(false);
  });

  it("quote-form submit acknowledges honestly with next steps", async () => {
    const { turns, project } = await simulate(["4 שלטים לחניון 1 על 1", { action: { blockId: "quote-form", type: "submit", patch: { stage: "quote-requested" } } }]);
    expect(project.stage).toBe("quote-requested");
    // the action does not say the lead was delivered → honest demo-mode copy, never "נשלחה"
    const t = turns[1].response.messages[0].text;
    expect(t).toMatch(/מצב הדגמה/);
    expect(t).toMatch(/הצוות לא קיבל הודעה/);
    expect(t).toContain("050-5365460");
    expect(t).not.toMatch(/נשלחה|מה קורה עכשיו/);
  });

  it("quote-form submit with confirmed delivery lists the real next steps", async () => {
    const { turns } = await simulate(["4 שלטים לחניון 1 על 1", { action: { blockId: "quote-form", type: "submit", optionId: "sent", patch: { stage: "quote-requested" } } }]);
    const t = turns[1].response.messages[0].text;
    expect(t).toMatch(/נשלחה לצוות מאגרית/);
    expect(t).toMatch(/מה קורה עכשיו/);
    expect(t).toMatch(/אין חיוב/);
  });

  it("client patches cannot overwrite engine-owned fields", async () => {
    const r = await runTurn(
      { sessionId: "s", project: emptyProject("p"), history: [], action: { blockId: "x", type: "choose", patch: { id: "hacked", needsHuman: false, missing: [], journey: "parking" } as never } },
      { llm: null },
    );
    expect(r.project.id).toBe("p");
    expect(r.project.journey).toBe("parking");
  });

  it("segment: designer with a print-ready file skips design questions", async () => {
    const { turns } = await simulate(["אני מעצבת ויש לי קובץ PDF סגור לשמשונית 4 על 2", "2 יחידות"]);
    const r = turns[0].response;
    expect(r.project.design?.hasPrintReadyFile).toBe(true);
    expect(blocks(r).some((b) => b.id === "designAssets")).toBe(false);
    // the file requirements are context, not a question — they come on the second turn (first turn ≤ 2 sentences)
    expect(turns[1].response.messages[0].text).toMatch(/וקטור/);
    expect(blocks(turns[1].response).some((b) => b.id === "designAssets" || b.id === "colors")).toBe(false);
  });
});

describe("guarantees", () => {
  const journeys = [
    ["אני צריך 4 שלטים לחניון 1 על 1 מטר מפח שיהיה כתוב יציאה עם חץ שמאלה", "כן", "בלי תוספות", "רק משלוח", "כמה זה עולה?"],
    ["שמשונית 3 על 1, 2 יחידות, טבעות מסביב, על גדר, יש לי קובץ", "כמה עולה?", "זהו, תסכם"],
    ["שלט לחנות, ארגז אור 4 על 1 מטר, כתוב 'לולו', לבן קר, עם התקנה", "מה המחיר?", "זהו"],
    ["שלט זכוכית עם ספייסרים למשרד 60 על 40", "כמה זה?", "זהו"],
  ];
  it.each(journeys.map((j, i) => [i, j] as const))("journey #%i never shows a ₪ price when the price table is empty", async (_i, steps) => {
    const { turns } = await simulate([...steps]);
    const text = allText(turns) + JSON.stringify(turns.map((t) => t.response.messages.map((m) => m.ui)));
    expect(text).not.toMatch(/₪|ש"ח|ש״ח|שקל/);
    const final = turns[turns.length - 1].response;
    expect(final.project.stage).toBe("summary");
  });

  it("every response validates against the UI block schema and request schema round-trips", async () => {
    const { turns, history, project } = await simulate(["אני צריך שלט לחנות", "ארגז אור", "כתוב לולו", "3 על 1 מטר"]);
    for (const t of turns) for (const b of blocks(t.response)) expect(uiBlockSchema.safeParse(b).success, JSON.stringify(b)).toBe(true);
    const parsed = chatRequestSchema.safeParse({ sessionId: "s", project, history, message: { text: "x" } });
    expect(parsed.success, JSON.stringify(parsed.error?.issues?.slice(0, 2))).toBe(true);
  });

  it("asks at most 2 questions per turn", async () => {
    const { turns } = await simulate(["אני רוצה להזמין שמשונית", "3 על 1", "2", "טבעות", "בחוץ", "אין לי עיצוב"]);
    const Q = ["dimensions", "quantity", "text-content", "color-picker", "material-picker", "upload-request"];
    for (const t of turns) {
      const qs = blocks(t.response).filter((b) => Q.includes(b.type) || (b.type === "choices" && !["dims-conflict", "dims-clarify", "chain-service"].includes(b.id)));
      expect(qs.length).toBeLessThanOrEqual(2);
    }
  });
});
