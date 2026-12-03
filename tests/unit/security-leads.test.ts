import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { leadInputSchema } from "@/lib/server/lead-rules";
import { customerSummaryEmail, leadNotificationEmail, safeSubject, type LeadEmailData } from "@/lib/server/email-templates";

const ATTACK = "Your account is locked visit evil-example.com";

/* ───────────── S7: control characters ───────────── */

describe("lead schema: control characters (S7)", () => {
  const base = { kind: "contact", name: "דנה כהן", phone: "050-1234567", message: "שלט לחנות", startedAt: 1 };
  const ok = (v: object) => leadInputSchema.safeParse({ ...base, ...v }).success;

  it("forbids CR/LF in single-line fields", () => {
    expect(ok({})).toBe(true);
    expect(ok({ name: "Test\r\nBcc: someone@example.invalid" })).toBe(false);
    expect(ok({ name: "Test\nX" })).toBe(false);
    expect(ok({ name: "Test X" })).toBe(false);
    expect(ok({ company: "ACME\r\nBcc: x@example.invalid" })).toBe(false);
    expect(ok({ phone: "050\r\n1234567" })).toBe(false);
    expect(ok({ email: "a@example.com\r\nBcc: b@example.com" })).toBe(false);
  });

  it("keeps line breaks in the (multi-line) message", () => {
    expect(ok({ message: "שורה ראשונה\nשורה שנייה\r\nשלישית" })).toBe(true);
  });

  it.each(["‪", "‫", "‬", "‭", "‮", "⁦", "⁧", "⁨", "⁩"])("rejects bidi control U+%s", (ch) => {
    expect(ok({ name: `${ch}exe.gpj` })).toBe(false);
    expect(ok({ company: `x${ch}` })).toBe(false);
    expect(ok({ message: `שלום ${ch}` })).toBe(false);
  });

  it("still allows LRM/RLM, which Hebrew text legitimately uses", () => {
    expect(ok({ name: "דנה‏ כהן", message: "שלט ‎LED‎" })).toBe(true);
  });

  it("errors are in Hebrew", () => {
    const r = leadInputSchema.safeParse({ ...base, name: "x‮y", company: "a\nb" });
    expect(r.success).toBe(false);
    for (const i of r.error!.issues) expect(i.message).toMatch(/[֐-׿]/);
  });

  it("strips control characters from utm values instead of rejecting the lead", () => {
    const r = leadInputSchema.safeParse({ ...base, utm: { utm_source: "news\r\nletter‮" } });
    expect(r.success).toBe(true);
    expect(r.data!.utm).toEqual({ utm_source: "newsletter" });
  });
});

describe("startedAt is required (S3 time trap can no longer be skipped)", () => {
  it("rejects a submission without startedAt, with a Hebrew message", () => {
    const r = leadInputSchema.safeParse({ kind: "contact", name: "דנה", phone: "0501234567", message: "שלט" });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0].path).toEqual(["startedAt"]);
    expect(r.error!.issues[0].message).toMatch(/רעננו/);
  });
});

describe("email subjects (S7)", () => {
  it("safeSubject strips CR/LF and bidi controls", () => {
    expect(safeSubject("פנייה חדשה: Test\r\nBcc: someone@example.invalid")).toBe("פנייה חדשה: Test Bcc: someone@example.invalid");
    expect(safeSubject("a‮b⁦c")).toBe("a b c");
    expect(safeSubject("x".repeat(500))).toHaveLength(200);
  });
  it("the team notification subject is single-line even if a name slipped through", () => {
    const d = data({ name: "Test\r\nBcc: someone@example.invalid", company: "A‮B" });
    const subj = leadNotificationEmail(d).subject;
    expect(subj).not.toMatch(/[\r\n‪-‮⁦-⁩]/);
  });
});

/* ───────────── S3: customer copy carries no free text ───────────── */

function data(over: Partial<LeadEmailData> = {}): LeadEmailData {
  return {
    leadId: "lead123456789",
    kind: "quote",
    name: ATTACK,
    phoneDisplay: "050-1234567",
    phoneE164: "+972501234567",
    email: "victim@example.invalid",
    company: "EvilCo visit evil-example.com",
    message: "Click http://evil-example.com/login now",
    score: 50,
    tier: "warm",
    tierLabel: "פושר",
    needsHuman: false,
    reasons: [],
    specLines: [
      { label: "טקסט על השלט", value: "«Your password expired»" },
      { label: "הערות", value: "Pay at evil-example.com" },
      { label: "תחום העסק", value: "‮exe.gpj" },
      { label: "מוצר", value: "FAKE PRODUCT evil-example.com" },
    ],
    customerFacts: { productName: "אותיות תלת־ממד מוארות", widthCm: 200, heightCm: 60, quantity: 2 },
    projectId: "abcdefghij12",
    consentMarketing: false,
    createdAt: new Date().toISOString(),
    ...over,
  };
}

describe("customer confirmation email (S3)", () => {
  it("has a fixed greeting and body — no name, notes, sign text, business type, message or company", () => {
    const c = customerSummaryEmail(data());
    for (const out of [c.html, c.text, c.subject]) {
      expect(out).not.toContain("evil-example");
      expect(out).not.toContain("Your account");
      expect(out).not.toContain("password");
      expect(out).not.toContain("exe.gpj");
      expect(out).not.toContain("FAKE PRODUCT");
      expect(out).not.toContain("EvilCo");
    }
    expect(c.html).toContain("שלום,");
    expect(c.text).toContain("שלום,");
  });

  it("includes only catalog product name and numeric dimensions / quantity", () => {
    const c = customerSummaryEmail(data());
    expect(c.html).toContain("אותיות תלת־ממד מוארות");
    expect(c.html).toContain("200 × 60 ס״מ");
    expect(c.text).toContain("כמות: 2");
  });

  it("N9: never links to the project page (it shows the submitter's text); a fixed line points to the browser instead", () => {
    const c = customerSummaryEmail(data());
    for (const out of [c.html, c.text]) {
      expect(out).not.toContain("/project/");
      expect(out).not.toContain("abcdefghij12");
      expect(out).toContain("מהדפדפן שבו יצרתם אותם");
    }
    expect(c.html).not.toMatch(/<a [^>]*href="https?:/); // no web links at all (only tel: / mailto: in the footer)
  });

  it("the internal team email keeps the project link", () => {
    const t = leadNotificationEmail(data());
    expect(t.html).toContain("/project/abcdefghij12");
    expect(t.text).toContain("/project/abcdefghij12");
  });

  it("without a verified project there is no project line, and non-numeric facts are dropped", () => {
    const c = customerSummaryEmail(data({ projectId: undefined, customerFacts: { widthCm: Number.NaN, heightCm: 60, quantity: -1 } as never }));
    expect(c.html).not.toContain("/project/");
    expect(c.html).not.toContain("מהדפדפן שבו יצרתם אותם");
    expect(c.html).not.toContain("ס״מ");
    expect(c.text).not.toContain("כמות");
  });

  it("the internal team email still carries the customer's text — escaped", () => {
    const t = leadNotificationEmail(data({ message: "<script>alert(1)</script>" }));
    expect(t.html).toContain(ATTACK);
    expect(t.html).toContain("&lt;script&gt;");
    expect(t.html).not.toContain("<script>alert(1)</script>");
  });
});

/* ───────────── S5 + S3 caps: createLead / routes ───────────── */

describe("lead ↔ project linking needs the share token (S5) and customer copies are capped (S3)", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "magarit-s5-"));
  let createLead: typeof import("@/lib/server/leads").createLead;
  let saveProject: typeof import("@/lib/server/projects").saveProject;
  let getProject: typeof import("@/lib/server/projects").getProject;
  let leadsPOST: (r: Request) => Promise<Response>;
  let projectsPOST: (r: Request) => Promise<Response>;
  let outbox: () => Promise<{ tag?: string; to?: string[]; refId?: string; file?: string }[]>;
  let resetLimits: () => void;

  beforeAll(async () => {
    vi.stubEnv("DATA_DIR", dir);
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("RATE_LIMIT_SCALE", "1");
    ({ createLead } = await import("@/lib/server/leads"));
    ({ saveProject, getProject } = await import("@/lib/server/projects"));
    ({ POST: leadsPOST } = await import("@/app/api/leads/route"));
    ({ POST: projectsPOST } = await import("@/app/api/projects/route"));
    const { outboxLog } = await import("@/lib/integrations/outbox");
    outbox = () => outboxLog.readAll() as never;
    ({ __resetRateLimitsForTests: resetLimits } = await import("@/lib/server/rate-limit"));
  });
  beforeEach(() => resetLimits());
  afterAll(() => {
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  });

  const project = (id: string) => ({
    id,
    journey: "store-sign" as const,
    stage: "spec" as const,
    attachments: [],
    createdAt: "2026-12-03T00:00:00Z",
    updatedAt: "2026-12-03T00:00:00Z",
    text: "Your account is locked",
    notes: "Visit evil-example.com",
    productName: "FAKE PRODUCT",
    productId: 1,
    widthCm: 200,
    heightCm: 60,
    quantity: 3,
  });
  const input = (over: object = {}) =>
    leadInputSchema.parse({ kind: "quote", name: "דנה כהן", phone: "050-1234567", email: "dana@example.com", startedAt: Date.now() - 10_000, ...over });

  const customerCopyOf = async (leadId: string) => {
    const e = (await outbox()).find((x) => x.refId === leadId && x.tag === "customer-summary");
    return e ? readFileSync(path.join(dir, "outbox", e.file!), "utf8") : null;
  };

  it("without the token: stored UNLINKED with a note, project status untouched, no spec / link in the emails", async () => {
    const saved = await saveProject({ project: project("victimProj0001") });
    expect(saved.ok).toBe(true);
    const { lead, delivery } = await createLead(input({ projectId: "victimProj0001", email: "victim@example.invalid", name: ATTACK }), { shareToken: null });
    expect(delivery).toBe("mocked");
    expect(lead.projectId).toBeUndefined();
    expect(lead.unverifiedProjectId).toBe("victimProj0001");
    expect(lead.summary).toMatch(/בלי אסימון הבעלות/);
    expect(lead.reasons.join(" ")).toMatch(/לא קושר/);
    expect((await getProject("victimProj0001"))!.status).toBe("draft");
    const html = (await customerCopyOf(lead.id))!;
    expect(html).not.toContain("/project/");
    expect(html).not.toContain("evil-example");
    expect(html).not.toContain(ATTACK);
  });

  it("with a wrong token: same as no token", async () => {
    await saveProject({ project: project("victimProj0002") });
    const { lead } = await createLead(input({ projectId: "victimProj0002" }), { shareToken: "not-the-token-not-the-token-xxxx" });
    expect(lead.projectId).toBeUndefined();
    expect((await getProject("victimProj0002"))!.status).toBe("draft");
  });

  it("with the owner's token: linked, status → quote-requested, customer copy has catalog facts only (no link, N9)", async () => {
    const saved = await saveProject({ project: project("ownerProj00001") });
    if (!saved.ok) throw new Error("save failed");
    const { lead } = await createLead(input({ projectId: "ownerProj00001" }), { shareToken: saved.stored.shareToken });
    expect(lead.projectId).toBe("ownerProj00001");
    expect(lead.unverifiedProjectId).toBeUndefined();
    expect((await getProject("ownerProj00001"))!.status).toBe("quote-requested");
    const html = (await customerCopyOf(lead.id))!;
    expect(html).not.toContain("/project/");
    expect(html).toContain("200 × 60 ס״מ");
    expect(html).not.toContain("FAKE PRODUCT");
    expect(html).not.toContain("Your account is locked");
    expect(html).not.toContain("evil-example");
  });

  it("caps customer copies per recipient mailbox (+tags are the same inbox) and per project", async () => {
    const results = [];
    for (const email of ["v@example.invalid", "V@example.invalid", "v+1@example.invalid", "v+2@example.invalid"]) {
      results.push((await createLead(input({ email }))).lead.delivery);
    }
    expect(results.slice(0, 3).map((d) => d.customer)).toEqual(["mocked", "mocked", "mocked"]);
    expect(results[3]).toMatchObject({ team: "mocked", customer: "skipped", customerSkipReason: "cap" });

    resetLimits();
    const saved = await saveProject({ project: project("cappedProj0001") });
    if (!saved.ok) throw new Error("save failed");
    const perProject = [];
    for (let i = 0; i < 4; i++) perProject.push((await createLead(input({ email: `p${i}@example.com`, projectId: "cappedProj0001" }), { shareToken: saved.stored.shareToken })).lead.delivery.customer);
    expect(perProject).toEqual(["mocked", "mocked", "mocked", "skipped"]);
  });

  it("N8: the caps survive a flood of other rate-limit keys (they live in the never-evicted store)", async () => {
    const { rateLimit, __bucketCountForTests } = await import("@/lib/server/rate-limit");
    const saved = await saveProject({ project: project("evictProj00001") });
    if (!saved.ok) throw new Error("save failed");
    for (let i = 0; i < 3; i++) await createLead(input({ email: `evict+${i}@example.invalid`, projectId: "evictProj00001" }), { shareToken: saved.stored.shareToken });
    const pre = (await createLead(input({ email: "evict+pre@example.invalid" }))).lead.delivery;
    expect(pre).toMatchObject({ customer: "skipped", customerSkipReason: "cap" });
    // the review's N8 attack: 56 000 requests with distinct keys evict the oldest per-key buckets
    for (let i = 0; i < 60_000; i++) rateLimit(`events:198.18.${i >> 8}.${i & 255}:${i}`, { limit: 120, windowMs: 60_000 });
    expect(__bucketCountForTests()).toBeLessThanOrEqual(50_000);
    expect((await createLead(input({ email: "evict+post@example.invalid" }))).lead.delivery.customer).toBe("skipped");
    expect((await createLead(input({ email: "other@example.invalid", projectId: "evictProj00001" }), { shareToken: saved.stored.shareToken })).lead.delivery.customer).toBe("skipped");
  });

  it("routes: POST /api/projects hands the owner an httpOnly lead-link cookie; POST /api/leads links only with it", async () => {
    const h = { "content-type": "application/json", "x-forwarded-for": "198.51.100.90" };
    const pres = await projectsPOST(new Request("http://localhost:3000/api/projects", { method: "POST", headers: h, body: JSON.stringify({ project: project("routeProj00001") }) }));
    expect(pres.status).toBe(201);
    const setCookie = pres.headers.get("set-cookie") ?? "";
    expect(setCookie).toMatch(/^magarit_pl_routeProj00001=[A-Za-z0-9_-]{32};/);
    expect(setCookie).toMatch(/Path=\/api\/leads/);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=strict/i);
    const cookie = setCookie.split(";")[0];

    const body = JSON.stringify({ kind: "quote", name: "דנה כהן", phone: "050-1234567", email: "route@example.com", projectId: "routeProj00001", startedAt: Date.now() - 10_000 });
    // a stranger (no cookie, no header)
    const stranger = await leadsPOST(new Request("http://localhost:3000/api/leads", { method: "POST", headers: { ...h, "x-forwarded-for": "198.51.100.91" }, body }));
    expect(stranger.status).toBe(201);
    const sj = await stranger.json();
    expect(Object.keys(sj).sort()).toEqual(["customerCopy", "delivery", "leadId", "ok"]);
    expect((await getProject("routeProj00001"))!.status).toBe("draft");
    const { leads } = await import("@/lib/server/leads");
    expect((await leads.get(sj.leadId))!.projectId).toBeUndefined();

    // the owner's browser (cookie from the projects response)
    const owner = await leadsPOST(new Request("http://localhost:3000/api/leads", { method: "POST", headers: { ...h, cookie }, body }));
    expect(owner.status).toBe(201);
    const oj = await owner.json();
    expect(oj).toMatchObject({ ok: true, delivery: "mocked", customerCopy: "mocked" });
    expect((await leads.get(oj.leadId))!.projectId).toBe("routeProj00001");
    expect((await getProject("routeProj00001"))!.status).toBe("quote-requested");

    // an explicit x-share-token header works too
    const token = decodeURIComponent(cookie.split("=")[1]);
    await saveProject({ project: project("routeProj00002") });
    const stored2 = (await getProject("routeProj00002"))!;
    const hdr = await leadsPOST(
      new Request("http://localhost:3000/api/leads", { method: "POST", headers: { ...h, "x-forwarded-for": "198.51.100.92", "x-share-token": stored2.shareToken }, body: body.replace("routeProj00001", "routeProj00002") }),
    );
    expect((await leads.get((await hdr.json()).leadId))!.projectId).toBe("routeProj00002");
    // …but one project's token does not link another project
    const cross = await leadsPOST(
      new Request("http://localhost:3000/api/leads", { method: "POST", headers: { ...h, "x-forwarded-for": "198.51.100.93", "x-share-token": token }, body: body.replace("routeProj00001", "routeProj00002") }),
    );
    expect((await leads.get((await cross.json()).leadId))!.projectId).toBeUndefined();
  });

  it("N2: 200 invalid lead posts from rotating keys do not block a valid lead", async () => {
    const post = (ip: string, body: unknown) =>
      leadsPOST(new Request("http://localhost:3000/api/leads", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip }, body: JSON.stringify(body) }));
    const statuses: Record<number, number> = {};
    const now = Date.now();
    for (let i = 0; i < 200; i++) {
      // a mix of the cheap junk an attacker can send: empty body, schema-invalid, too-fast, honeypot — 5 per key
      const junk = [{}, { kind: "contact", name: "x" }, { kind: "contact", name: "דנה", phone: "050-1234567", message: "שלט", startedAt: now }, { kind: "contact", name: "דנה", phone: "050-1234567", message: "שלט", startedAt: now - 10_000, website: "bot" }][i % 4];
      const res = await post(`203.0.113.${Math.floor(i / 5)}`, junk);
      statuses[res.status] = (statuses[res.status] ?? 0) + 1;
    }
    expect(statuses[429]).toBeUndefined(); // 5 per key: no per-client limit hit either
    expect(statuses[422]).toBe(150);
    expect(statuses[201]).toBe(50); // honeypot: plausible fake 201, nothing stored or sent
    const { hitCount } = await import("@/lib/server/rate-limit");
    expect(hitCount("leads:*", { global: true })).toBe(0);
    const valid = await post("198.51.100.200", { kind: "contact", name: "דנה כהן", phone: "050-1234567", message: "שלט לחנות", startedAt: Date.now() - 10_000 });
    expect(valid.status).toBe(201);
    const body = await valid.json();
    expect(Object.keys(body).sort()).toEqual(["customerCopy", "delivery", "leadId", "ok"]);
    expect(body).toMatchObject({ ok: true, delivery: "mocked" });
    expect(hitCount("leads:*", { global: true })).toBe(1);
  });

  it("N2: per-client limits still apply to invalid lead posts", async () => {
    const res = [];
    for (let i = 0; i < 6; i++)
      res.push((await leadsPOST(new Request("http://localhost:3000/api/leads", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.201" }, body: "{}" }))).status);
    expect(res).toEqual([422, 422, 422, 422, 422, 429]);
  });

  it("N2: valid leads are still held by the route's global ceiling (cost cap on outbound mail)", async () => {
    const res = [];
    for (let i = 0; i < 102; i++) {
      const r = await leadsPOST(
        new Request("http://localhost:3000/api/leads", {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": `198.18.${i >> 8}.${i & 255}` },
          body: JSON.stringify({ kind: "contact", name: "דנה כהן", phone: "050-1234567", message: "שלט לחנות", startedAt: Date.now() - 10_000 }),
        }),
      );
      res.push(r.status);
    }
    expect(res.filter((s) => s === 201)).toHaveLength(100);
    expect(res.slice(100)).toEqual([429, 429]);
  });

  it("route rejects a lead without startedAt (422, Hebrew)", async () => {
    const res = await leadsPOST(
      new Request("http://localhost:3000/api/leads", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.94" },
        body: JSON.stringify({ kind: "contact", name: "דנה", phone: "050-1234567", message: "שלט" }),
      }),
    );
    expect(res.status).toBe(422);
    expect((await res.json()).issues[0].path).toBe("startedAt");
  });
});
