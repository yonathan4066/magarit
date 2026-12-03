import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "ניהול", template: "%s · ניהול" },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className="bg-paper">{children}</div>;
}
