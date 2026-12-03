import type { Metadata } from "next";
import { VisualizerDemo } from "@/components/visualizer/VisualizerDemo";

export const metadata: Metadata = {
  title: "הדמיה על חזית העסק — ראו את השלט שלכם ביום ובלילה",
  description:
    "העלו תמונה של חזית העסק, כתבו את שם העסק ובחרו סוג שלט — וראו הדמיה רעיונית ביום ובלילה, לפני ואחרי, עם מידות בקירוב. הדגמה של Magarit Studio.",
  alternates: { canonical: "/visualizer" },
};

export default function VisualizerPage() {
  return (
    <div className="mx-auto max-w-[1440px] px-5 pt-10 pb-20 md:px-8 md:pt-14">
      <header className="mb-8 grid gap-3 md:mb-10 md:max-w-3xl">
        <p className="eyebrow flex items-center gap-2 text-amber-deep">
          <span aria-hidden className="inline-block h-px w-6 bg-current" />
          הדגמה · Photo to Sign
        </p>
        <h1 className="text-h2 font-extrabold tracking-[-0.03em]">הדמיה על חזית העסק</h1>
        <p className="text-lead text-ink/75">
          העלו תמונה של החזית, כתבו את שם העסק ובחרו סוג שלט. עברו בין יום ללילה, השוו לפני ואחרי — ושנו צבע, תאורה וגודל בזמן אמת.
        </p>
        <p className="text-[0.8125rem] text-ink/60">
          זוהי הדמיה רעיונית שנוצרת בדפדפן (ללא בינה מלאכותית יוצרת תמונות), לצורך המחשה בלבד. המידות בקירוב; התוצאה הסופית נקבעת אחרי מדידה, טיוטת עיצוב ואישור שלכם.
        </p>
      </header>
      <VisualizerDemo />
    </div>
  );
}
