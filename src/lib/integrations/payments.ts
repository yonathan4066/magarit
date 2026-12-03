import "server-only";

/**
 * PaymentProvider — MOCK ONLY (D-014, E7, E10). Never charges.
 * Online payment is relevant only for the "online + shipping" route, and only after: approved design (E6),
 * a verified price from the pricing engine (no invented prices — D-009), and a human-reviewed quote.
 * Future providers: Cardcom / Tranzila / PayPlus / Meshulam / Stripe (via hosted checkout page; no card data on our servers).
 */
export interface CheckoutRequest {
  projectId: string;
  approvalId?: string;
  amountAgorot?: number;
  description: string;
}

export type CheckoutResult =
  | { status: "not-configured"; message: string }
  | { status: "requires-approval"; message: string }
  | { status: "redirect"; url: string; sessionId: string };

export interface PaymentProvider {
  name: string;
  createCheckout(req: CheckoutRequest): Promise<CheckoutResult>;
}

class NotConfiguredPayments implements PaymentProvider {
  name = "none";
  async createCheckout(req: CheckoutRequest): Promise<CheckoutResult> {
    if (!req.approvalId) return { status: "requires-approval", message: "יש לאשר את העיצוב לפני תשלום." };
    return { status: "not-configured", message: "תשלום אונליין אינו פעיל עדיין — דורש חיבור לספק סליקה. צוות מאגרית ישלח הצעת מחיר ופרטי תשלום." };
  }
}

export function paymentProvider(): PaymentProvider {
  // A live provider must be added deliberately (contract, PCI scope review) — env alone never enables charging.
  return new NotConfiguredPayments();
}
