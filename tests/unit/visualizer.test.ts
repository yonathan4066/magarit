import { describe, expect, it } from "vitest";
import { emptyProject, type ProjectSpec } from "@/lib/agent/types";
import {
  allowedLighting,
  artworkFor,
  materialFromProduct,
  contrast,
  defaultPlacement,
  emittedColor,
  fitText,
  frameCamera,
  generateVariants,
  kelvinTint,
  layoutSign,
  materialLook,
  normalizeColor,
  projectToScene,
  resolveLighting,
  scaleDims,
  signFromProject,
  textWidthEm,
} from "@/lib/visualizer";

const P = (o: Partial<ProjectSpec> = {}): ProjectSpec => ({ ...emptyProject("t", "2026-01-01T00:00:00.000Z"), ...o });

describe("projectToScene — scene type by journey", () => {
  it("store-sign → storefront with a 220 cm door reference", () => {
    const s = projectToScene(P({ journey: "store-sign", style: "channel-letters", text: "קפה", widthCm: 300, heightCm: 60 }));
    expect(s.kind).toBe("storefront");
    expect(s.reference).toMatchObject({ kind: "door", heightCm: 220 });
  });
  it("banner → fence; very large banner → building façade", () => {
    expect(projectToScene(P({ journey: "banner", widthCm: 300, heightCm: 100 })).kind).toBe("fence");
    expect(projectToScene(P({ journey: "banner", widthCm: 800, heightCm: 300 })).kind).toBe("facade");
  });
  it("parking → indoor garage, outdoor → pole", () => {
    expect(projectToScene(P({ journey: "parking" })).kind).toBe("parking-indoor");
    expect(projectToScene(P({ journey: "parking", environment: "outdoor" })).kind).toBe("parking-outdoor");
  });
  it("general → lobby wall", () => {
    expect(projectToScene(P({ journey: "general", style: "halo-letters" })).kind).toBe("lobby");
  });
  it("storefront photo attachment → photo scene using the photo as background", () => {
    const s = projectToScene(
      P({ attachments: [{ id: "a", kind: "storefront-photo", name: "f.jpg", mime: "image/jpeg", size: 1, url: "/api/uploads/a", width: 2000, height: 1500 }] }),
    );
    expect(s.kind).toBe("photo");
    expect(s.photo).toEqual({ url: "/api/uploads/a", width: 2000, height: 1500 });
    expect(s.camera).toEqual({ x: 0, y: 0, width: 2000, height: 1500 });
  });
  it("is deterministic", () => {
    const p = P({ journey: "store-sign", text: "מאפיית הכפר", widthCm: 420, heightCm: 80, lighting: "halo" });
    expect(JSON.stringify(projectToScene(p))).toBe(JSON.stringify(projectToScene(p)));
  });
});

describe("scale math — honest proportions", () => {
  it("world is in cm: the sign keeps its real size and the camera fits it", () => {
    const s = projectToScene(P({ journey: "store-sign", style: "lightbox", widthCm: 600, heightCm: 120 }));
    expect(s.sign.widthCm).toBe(600);
    expect(s.camera.width).toBeGreaterThanOrEqual(600 * 1.75);
    expect(s.pxPerCm).toBeCloseTo(1600 / s.camera.width, 2);
    // whole sign is inside the frame, ground visible
    expect(s.signY - s.sign.heightCm / 2).toBeGreaterThan(s.camera.y);
    expect(s.camera.y + s.camera.height).toBeGreaterThan(0);
  });
  it("a 1 m × 1 m sign is drawn at the same scale as the 175 cm person next to it", () => {
    const s = projectToScene(P({ journey: "general", style: "panel", widthCm: 100, heightCm: 100 }));
    expect(s.figures.some((f) => f.kind === "person")).toBe(true);
    // ratio sign height : person height is 100 : 175 in world units (both in cm)
    expect(s.sign.heightCm / 175).toBeCloseTo(0.571, 2);
  });
  it("frameCamera grows the view when a tall sign would not fit", () => {
    const small = frameCamera("lobby", 0, -165, 100, 50);
    const tall = frameCamera("lobby", 0, -400, 200, 600);
    expect(tall.height).toBeGreaterThan(small.height);
    expect(tall.y).toBeLessThan(-400 - 300);
  });
  it("figures never stand in front of a low sign", () => {
    const s = projectToScene(P({ journey: "banner", widthCm: 500, heightCm: 180 }));
    for (const f of s.figures) {
      const half = f.kind === "car" ? 225 : 27.5;
      const overlaps = f.x + half > s.signX - 250 && f.x - half < s.signX + 250;
      expect(overlaps).toBe(false);
    }
  });
  it("scaleDims keeps proportions and clamps", () => {
    expect(scaleDims(300, 80, 1.1)).toEqual({ widthCm: 330, heightCm: 88 });
    expect(scaleDims(10, 5, 0.1).heightCm).toBeGreaterThanOrEqual(5);
  });
  it("photo default placement keeps the sign under 35% of the photo height", () => {
    const pl = defaultPlacement({ widthCm: 100, heightCm: 100 }, { width: 1600, height: 1000 });
    expect((pl.w * 1600) / 1000).toBeLessThanOrEqual(0.351);
  });
  it("missing dimensions are flagged as assumptions", () => {
    const s = projectToScene(P({ journey: "store-sign" }));
    expect(s.sign.assumedDims).toBe(true);
    expect(s.notes.join(" ")).toContain("מידות משוערות");
    const only = signFromProject(P({ style: "lightbox", widthCm: 600 }));
    expect(only.heightCm).toBe(160); // keeps the style's default proportion 300:80
  });
});

describe("text fitting (Heebo metrics)", () => {
  it("fits inside the envelope", () => {
    const f = fitText("מאגרית", 300, 60);
    expect(f.width).toBeLessThanOrEqual(300.0001);
    expect(f.size * 0.6).toBeLessThanOrEqual(60);
  });
  it("wider words get smaller type", () => {
    expect(fitText("מאפיית השכונה הוותיקה", 300, 60).size).toBeLessThan(fitText("קפה", 300, 60).size);
    expect(textWidthEm("ש")).toBeGreaterThan(textWidthEm("ו"));
  });
  it("layout reserves space for an arrow on the side it points to", () => {
    const L = layoutSign({ style: "parking-sign", text: "יציאה", arrow: "left", widthCm: 200, heightCm: 60 });
    expect(L.arrow).toBeDefined();
    expect(L.arrow!.x).toBeLessThan(0);
    expect(L.textX).toBeGreaterThan(L.arrow!.x + L.arrow!.w);
  });
});

describe("lighting, colour, material", () => {
  it("never offers impossible lighting per style", () => {
    expect(allowedLighting("banner")).not.toContain("internal");
    expect(resolveLighting("lightbox", "front")).toBe("internal");
    expect(resolveLighting("halo-letters", "front")).toBe("halo");
  });
  it("colour temperature tints the emitted light", () => {
    expect(kelvinTint(3000)).not.toBe(kelvinTint(6500));
    expect(emittedColor("#ffffff", 6500)).toBe(kelvinTint(6500));
    expect(emittedColor("#c8102e", 3000)).not.toBe(kelvinTint(3000));
  });
  it("normalises Hebrew / short colours", () => {
    expect(normalizeColor("אדום")).toBe("#c8102e");
    expect(normalizeColor("#FFF")).toBe("#ffffff");
    expect(normalizeColor("nonsense")).toBeUndefined();
    expect(contrast("#ffffff", "#000000")).toBeCloseTo(21, 0);
  });
  it("maps free-text materials to looks", () => {
    expect(materialLook("אלוקובונד 3 מ״מ", "panel")).toBe("alucobond");
    expect(materialLook("זכוכית מחוסמת", "glass-spacers")).toBe("glass");
    expect(materialLook("פרספקס", "lightbox")).toBe("acrylic");
    expect(materialLook(undefined, "banner")).toBe("vinyl");
  });
  it("lighting not possible for a style is explained in the notes", () => {
    const s = projectToScene(P({ style: "banner", lighting: "internal", widthCm: 300, heightCm: 100 }));
    expect(s.sign.lighting).not.toBe("internal");
    expect(s.notes.join(" ")).toContain("אינה אפשרית");
  });
});

describe("variants", () => {
  it("returns three distinct, deterministic options; the first is the spec itself", () => {
    const p = P({ journey: "store-sign", style: "channel-letters", text: "קפה", lighting: "front" });
    const v = generateVariants(p);
    expect(v).toHaveLength(3);
    expect(v[0].patch.style).toBe("channel-letters");
    expect(v.map((x) => x.patch.variant)).toEqual([0, 1, 2]);
    const keys = new Set(v.map((x) => JSON.stringify([x.patch.style, x.patch.colors, x.patch.lighting])));
    expect(keys.size).toBe(3);
    expect(JSON.stringify(generateVariants(p))).toBe(JSON.stringify(v));
  });
  it("every variant uses a lighting mode its style supports", () => {
    for (const style of ["channel-letters", "halo-letters", "flat-letters", "lightbox", "panel", "banner", "glass-spacers", "neon-flex", "parking-sign"] as const) {
      for (const v of generateVariants(P({ style }))) {
        expect(allowedLighting(v.patch.style)).toContain(v.patch.lighting);
      }
    }
  });
});

describe("material from the product (no explicit material)", () => {
  it("a flex lightbox is flex, never acrylic", () => {
    const sign = signFromProject(P({ journey: "store-sign", style: "lightbox", productName: "שלט מואר פלקס (ארגז תאורה)" }));
    expect(sign.materialLabel).toBe("פלקס מתוח");
    expect(sign.materialLabel).not.toMatch(/אקריל/);
    expect(sign.assumedMaterial).toBe(false);
  });
  it("recognises tin / aluminium composite / mesh with Hebrew word boundaries", () => {
    expect(materialFromProduct("שלט פח מודפס")?.look).toBe("aluminium");
    expect(materialFromProduct("שלט אלוקובונד")?.look).toBeDefined();
    expect(materialFromProduct("שמשונית רשת מאש")?.label).toBe("רשת מאש");
    // "מפחית" contains פח but is not tin
    expect(materialFromProduct("שלט מפחית רעש")).toBeUndefined();
  });
  it("an explicit material always wins over the product", () => {
    const sign = signFromProject(P({ style: "lightbox", productName: "ארגז תאורה פלקס", material: "אקריליק חלבי" }));
    expect(sign.materialLabel).toBe("אקריליק חלבי");
  });
  it("with neither, the default look is flagged as assumed", () => {
    expect(signFromProject(P({ style: "panel" })).assumedMaterial).toBe(true);
  });
});

describe("customer artwork / print-ready file", () => {
  const att = (o: Partial<ProjectSpec["attachments"][number]>) => ({ id: "a", kind: "design-file" as const, name: "logo.png", mime: "image/png", size: 10, url: "/api/uploads/a", ...o });
  it("an image design file is drawn on the sign face", () => {
    const p = P({ journey: "store-sign", style: "lightbox", attachments: [att({})], design: { hasPrintReadyFile: true } });
    expect(artworkFor(p)).toEqual({ kind: "image", url: "/api/uploads/a", name: "logo.png" });
    const sign = signFromProject(p);
    expect(sign.artwork?.kind).toBe("image");
    expect(sign.text).not.toBe("שם העסק");
  });
  it("a PDF becomes a neutral placard with the file name, never the placeholder business name", () => {
    const p = P({ journey: "banner", attachments: [att({ name: "banner-final.pdf", mime: "application/pdf" })], design: { hasPrintReadyFile: true } });
    expect(artworkFor(p)).toEqual({ kind: "file", name: "banner-final.pdf" });
    expect(signFromProject(p).text).toBe("העיצוב שלכם");
  });
  it("print-ready flag without an upload still marks the design as the customer's", () => {
    const p = P({ journey: "banner", design: { hasPrintReadyFile: true } });
    expect(artworkFor(p)).toEqual({ kind: "file" });
    expect(signFromProject(p).text).not.toBe("שם העסק");
  });
  it("no file → no artwork", () => {
    expect(artworkFor(P({ journey: "store-sign", text: "קפה" }))).toBeUndefined();
  });
  it("a replaced file wins: the newest design file is the one drawn", () => {
    const p = P({
      journey: "banner",
      attachments: [att({ id: "a", name: "old.png" }), att({ id: "b", name: "new.pdf", mime: "application/pdf", url: "/api/uploads/b" })],
      design: { hasPrintReadyFile: true },
    });
    expect(artworkFor(p)).toEqual({ kind: "file", name: "new.pdf" });
  });
});

describe("customer logo on the sign face (M3)", () => {
  const logo = (o: Partial<ProjectSpec["attachments"][number]> = {}) => ({ id: "l", kind: "logo" as const, name: "logo.png", mime: "image/png", size: 10, url: "/api/uploads/l", width: 1200, height: 300, ...o });
  it("logo and no text: the logo fills the face, never the 'שם העסק' placeholder", () => {
    const sign = signFromProject(P({ journey: "store-sign", style: "lightbox", widthCm: 300, heightCm: 80, attachments: [logo()] }));
    expect(sign.text).toBe("");
    expect(sign.logoAspect).toBe(4);
    const L = layoutSign(sign);
    expect(L.textSize).toBe(0);
    expect(L.logo).toBeDefined();
    // a 4:1 wordmark on a 300 × 80 box: limited by the face height, most of it used
    expect(L.logo!.h).toBeGreaterThan(L.face.h * 0.8);
    expect(L.logo!.w / L.logo!.h).toBeCloseTo(4, 3);
    // centred and inside the face
    expect(L.logo!.x).toBeGreaterThanOrEqual(L.face.x);
    expect(L.logo!.x + L.logo!.w).toBeLessThanOrEqual(L.face.x + L.face.w + 1e-6);
  });
  it("design.logoOnly (optional engine field) drops the text even when one was typed", () => {
    const p = { ...P({ journey: "store-sign", style: "panel", text: "מספרה", attachments: [logo()] }), design: { logoOnly: true } } as ProjectSpec;
    expect(signFromProject(p).text).toBe("");
  });
  it("logo beside text: a readable box with the logo's own proportions, not a square badge", () => {
    const sign = signFromProject(P({ journey: "store-sign", style: "lightbox", text: "קפה לוטוס", widthCm: 300, heightCm: 80, attachments: [logo()] }));
    expect(sign.text).toBe("קפה לוטוס");
    const L = layoutSign(sign);
    expect(L.logo!.w / L.logo!.h).toBeCloseTo(4, 3);
    expect(L.logo!.w).toBeGreaterThan(sign.widthCm * 0.3);
    // logo at the start (right) side, text to its left, no overlap
    expect(L.textX + L.textWidth / 2).toBeLessThanOrEqual(L.logo!.x + 1e-6);
    expect(L.textSize).toBeGreaterThan(0);
  });
  it("a square logo keeps the full text height", () => {
    const sign = signFromProject(P({ style: "channel-letters", text: "קפה", widthCm: 280, heightCm: 60, attachments: [logo({ width: 500, height: 500 })] }));
    const L = layoutSign(sign);
    expect(L.logo!.h).toBeCloseTo(60, 3);
    expect(L.logo!.w).toBeCloseTo(60, 3);
  });
  it("a logo file that cannot be drawn (PDF) shows a neutral 'הלוגו שלכם', not 'שם העסק'", () => {
    const sign = signFromProject(P({ journey: "store-sign", style: "lightbox", attachments: [logo({ name: "logo.pdf", mime: "application/pdf", width: undefined, height: undefined })] }));
    expect(sign.logoUrl).toBeUndefined();
    expect(sign.text).toBe("הלוגו שלכם");
  });
  it("the assumed-dimensions note reads width-first (LTR isolate around the numbers, M5)", () => {
    const s = projectToScene(P({ journey: "store-sign", style: "lightbox" }));
    expect(s.notes.join(" ")).toContain("\u2066300 × 80\u2069 ס״מ");
  });
});
