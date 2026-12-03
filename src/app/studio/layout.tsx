import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Magarit Studio — תכננו שלט בשיחה",
  description:
    "Magarit Studio: ספרו מה תרצו לשלט, צרפו תמונה או לוגו, קבלו מפרט מקצועי והדמיה רעיונית — ושלחו בקשה להצעת מחיר לצוות מאגרית מימד. בלי הרשמה.",
  alternates: { canonical: "/studio" },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0b",
  // keep the composer above the virtual keyboard on mobile
  interactiveWidget: "resizes-content",
};

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-theme="night" className="dark min-h-dvh bg-ink text-chalk [color-scheme:dark]">
      {children}
    </div>
  );
}
