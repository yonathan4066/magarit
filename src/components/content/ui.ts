/** מחלקות משותפות לעמודי התוכן — מחזיקות את שפת העיצוב ("Night & Daylight") במקום אחד. */
export const wrap = "mx-auto w-full max-w-[1440px] px-5 md:px-8";
export const readable = "max-w-[68ch]";

const btnBase =
  "inline-flex items-center justify-center gap-2.5 rounded-pill font-medium transition-colors duration-200 focus-visible:outline-offset-4 disabled:opacity-50";
/** CTA ראשי — ענבר ("מואר"). רק פעולה אחת בכל מקטע. */
export const btnPrimary = `${btnBase} h-14 px-8 bg-amber text-ink hover:bg-amber-soft text-[1.05rem] font-semibold`;
export const btnDark = `${btnBase} h-12 px-6 bg-ink text-chalk hover:bg-graphite`;
export const btnGhost = `${btnBase} h-12 px-6 border border-ink/25 text-ink hover:border-ink hover:bg-ink hover:text-chalk`;
export const btnGhostOnDark = `${btnBase} h-12 px-6 border border-white/30 text-chalk hover:border-chalk hover:bg-white/10`;
