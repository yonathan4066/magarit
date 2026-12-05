import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

let dir = "";
beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), "magarit-f-"));
  vi.stubEnv("DATA_DIR", dir);
  vi.stubEnv("RESEND_API_KEY", "");
});
afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

describe("email (MOCK)", () => {
  it("writes the rendered HTML to the outbox and never sends", async () => {
    vi.resetModules();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { emailProvider } = await import("@/lib/integrations/email");
    const { outboxLog } = await import("@/lib/integrations/outbox");
    const p = emailProvider();
    expect(p.mode).toBe("mock");
    const res = await p.send({ to: ["team@example.com"], subject: "בדיקה", html: "<p dir='rtl'>שלום</p>", text: "שלום", tag: "lead-notification", refId: "lead123456789" });
    expect(res.status).toBe("mocked");
    expect(fetchSpy).not.toHaveBeenCalled();
    const entries = await outboxLog.readAll();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ channel: "email", mode: "mock", status: "mocked", subject: "בדיקה", refId: "lead123456789" });
    expect(readFileSync(path.join(dir, "outbox", entries[0].file!), "utf8")).toContain("שלום");
  });

  it("templates escape user input and are RTL", async () => {
    const { leadNotificationEmail, customerSummaryEmail } = await import("@/lib/server/email-templates");
    const d = {
      leadId: "lead123456789", kind: "quote" as const, name: '<img src=x onerror="alert(1)">', phoneDisplay: "050-1234567", phoneE164: "+972501234567",
      email: "a@b.co", message: "<script>x</script>", score: 70, tier: "hot" as const, tierLabel: "חם", needsHuman: true, reasons: ["+10 בקשת הצעת מחיר"],
      specLines: [{ label: "מידות", value: "300 × 80 ס״מ" }], projectId: "abcdefghij12", consentMarketing: false, createdAt: new Date().toISOString(),
    };
    const team = leadNotificationEmail(d);
    expect(team.html).toContain('dir="rtl"');
    expect(team.html).not.toContain("<script>x</script>");
    expect(team.html).not.toContain("<img src=x");
    expect(team.html).toContain("&lt;script&gt;");
    expect(team.subject).toMatch(/לחזור טלפונית/);
    // S3: the customer copy carries only catalog / numeric facts (customerFacts), never free-text spec lines or the name
    const cust = customerSummaryEmail({ ...d, customerFacts: { widthCm: 300, heightCm: 80 } });
    expect(cust.html).toContain("300 × 80 ס״מ");
    expect(cust.html).not.toMatch(/ציון|score/i);
    expect(cust.html).not.toContain("&lt;img");
    expect(cust.html).not.toContain("&lt;script&gt;");
  });
});
