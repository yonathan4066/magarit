import { describe, expect, it } from "vitest";
import { extract, parseDimensions, parseSignText } from "@/lib/agent/nlu";

describe("NLU — dimensions", () => {
  it.each([
    ["1 מטר על 1 מטר", 100, 100],
    ["1x1 מ׳", 100, 100],
    ["100 על 100", 100, 100],
    ["3 מטר על 80 ס״מ", 300, 80],
    ["120X60", 120, 60],
    ["מטר על מטר", 100, 100],
    ["2.5 × 1.2 מטר", 250, 120],
    ["שלושה מטר על מטר", 300, 100],
    ["60 על 40 ס\"מ", 60, 40],
  ])("%s → %i×%i cm", (text, w, h) => {
    const d = parseDimensions(text);
    expect(d[0]).toMatchObject({ widthCm: w, heightCm: h });
  });

  it("single labelled dimension: רוחב 2.5 מטר", () => {
    expect(extract("רוחב 2.5 מטר").widthCm).toBe(250);
  });

  it("flags suspicious sizes (3 ס״מ / 300 מטר)", () => {
    expect(extract('3 ס"מ על 2 ס"מ').suspiciousDims).toBeTruthy();
    expect(extract("300 מטר על 200 מטר").suspiciousDims).toBeTruthy();
  });

  it("detects two different sizes in one message", () => {
    expect(extract("1 על 1 או 2 על 2").dims).toHaveLength(2);
  });
});

describe("NLU — quantity", () => {
  it.each([
    ["אני צריך 4 שלטים", 4],
    ["ארבעה שלטים לחניון", 4],
    ["שלושה שלטים", 3],
    ["כמות 10", 10],
    ["שתי שמשוניות", 2],
    ["עשרה שלטים", 10],
    ["עשרים יחידות", 20],
  ])("%s → %i", (text, q) => expect(extract(text).quantity).toBe(q));

  it("bare number only when quantity was just asked", () => {
    expect(extract("6").quantity).toBeUndefined();
    expect(extract("6", { lastAsked: ["quantity"] }).quantity).toBe(6);
    expect(extract("חמישה", { lastAsked: ["quantity"] }).quantity).toBe(5);
  });
});

describe("NLU — the parking brief sentence", () => {
  const ex = extract("אני צריך 4 שלטים לחניון 1 על 1 מטר מפח שיהיה כתוב יציאה עם חץ שמאלה");
  it("extracts everything", () => {
    expect(ex.journey).toBe("parking");
    expect(ex.quantity).toBe(4);
    expect(ex.dims[0]).toMatchObject({ widthCm: 100, heightCm: 100 });
    expect(ex.material).toBe("פח");
    expect(ex.text).toBe("יציאה");
    expect(ex.arrow).toBe("left");
  });
});

describe("NLU — sign text", () => {
  it("quoted text wins", () => expect(parseSignText('שלט עם הכיתוב "חניה לדיירים בלבד" בגודל 60 על 40')).toBe("חניה לדיירים בלבד"));
  it("after כתוב", () => expect(parseSignText("שיהיה כתוב כניסה, 2 שלטים")).toBe("כניסה"));
  it("business name", () => expect(parseSignText("החנות נקראת לולו")).toBe("לולו"));
  it("bare answer only when text was asked", () => {
    expect(extract("חניה לאורחים", { lastAsked: ["text"], journey: "parking" }).text).toBe("חניה לאורחים");
    expect(extract("חניה לאורחים").text).toBeUndefined();
  });
  it("does not capture a journey change as text", () => {
    expect(extract("רגע, בעצם אני צריך שמשונית", { lastAsked: ["text"] }).text).toBeUndefined();
  });
});

describe("NLU — arrows, materials, lighting", () => {
  it.each([
    ["חץ ימינה", "right"],
    ["חץ לשמאל", "left"],
    ["חץ ישר", "up"],
    ["בלי חץ", "none"],
  ])("%s → %s", (t, a) => expect(extract(t).arrow).toBe(a));

  it.each([
    ["מאלוקובונד", "אלוקובונד"],
    ["לוח PVC", "PVC"],
    ["שלט פרספקס", "פרספקס"],
    ["מנירוסטה", "נירוסטה"],
    ["קאפה", "קאפה"],
    ["ויניל", "ויניל"],
  ])("material %s → %s", (t, m) => expect(extract(t).material).toBe(m));

  it("negated material is ignored; correction picks the last one", () => {
    expect(extract("לא פח, בעצם אלוקובונד").material).toBe("אלוקובונד");
  });
  it("lighting & styles", () => {
    expect(extract("אותיות מוארות").style).toBe("channel-letters");
    expect(extract("אותיות עם תאורת הילה").lighting).toBe("halo");
    expect(extract("ארגז אור").style).toBe("lightbox");
    expect(extract("שלט לא מואר").lighting).toBe("none");
    expect(extract("לבן חם").colorTemperatureK).toBe(3000);
  });
});

describe("NLU — intents & context", () => {
  it("journeys", () => {
    expect(extract("אני צריך שלט לחנות").journey).toBe("store-sign");
    expect(extract("אני רוצה להזמין שמשונית").journey).toBe("banner");
    expect(extract("באנר לגדר עם טבעות").journey).toBe("banner");
    expect(extract("אני צריך שלטים לחניון").journey).toBe("parking");
    expect(extract("שמשונית לחנות").journey).toBe("banner");
  });
  it("private parking", () => expect(extract("שלט לחניה לדיירים בלבד, רכב זר ייגרר").privateParking).toBe(true));
  it("unknown need / visualization / quote / handoff", () => {
    expect(extract("אני לא יודע איזה שלט מתאים לי").intents.unknownNeed).toBe(true);
    expect(extract("אני רוצה לראות הדמיה").intents.visualization).toBe(true);
    expect(extract("אני רוצה לקבל הצעת מחיר").intents.quote).toBe(true);
    expect(extract("אפשר לדבר עם בן אדם?").intents.handoff).toBe(true);
    expect(extract("תתקשרו אליי").intents.handoff).toBe(true);
  });
  it("out of scope", () => {
    expect(extract("צריך בילבורד על הכביש").intents.outOfScope).toBe("billboard");
    expect(extract("מסך לד לחזית").intents.outOfScope).toBe("digital");
    expect(extract("שלט לד מואר").intents.outOfScope).toBeUndefined();
  });
  it("installation, files, website, business, branches, city, urgency", () => {
    expect(extract("עם התקנה").installNeeded).toBe(true);
    expect(extract("לא צריך התקנה, רק משלוח").installNeeded).toBe(false);
    const e = extract("אין לי עיצוב, האתר שלנו www.lulu.co.il, יש לנו מספרה בחיפה, דחוף");
    expect(e.hasPrintReadyFile).toBe(false);
    expect(e.needsDesign).toBe(true);
    expect(e.websiteUrl).toBe("https://www.lulu.co.il");
    expect(e.businessType).toBe("מספרה / יופי");
    expect(e.city).toBe("חיפה");
    expect(e.urgency).toBe("urgent");
    expect(extract("רשת של 12 סניפים").branches).toBe(12);
    expect(extract("יש לי קובץ PDF מוכן").hasPrintReadyFile).toBe(true);
  });
  it("banner finishing", () => {
    expect(extract("עם טבעות רק למעלה")).toMatchObject({ grommets: true, grommetsWhere: "top" });
    expect(extract("בלי טבעות").grommets).toBe(false);
  });
  it("installation height answer", () => {
    expect(extract("עד 2.5 מטר", { lastAsked: ["installDetails"] }).installHeightM).toBe(2.5);
    expect(extract("השלט יותקן בגובה 4 מטר").installHeightM).toBe(4);
  });
});
