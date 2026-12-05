import { cn } from "@/lib/utils";
import s from "./RolloutGrid.module.css";

/** pseudo-random install order (0–99), so the field switches the way a rollout does: everywhere at once, not row by row */
const order = [12, 71, 33, 90, 5, 58, 24, 82, 41, 66, 2, 49, 95, 17, 74, 29, 61, 8, 86, 38, 53, 20, 78, 45];

/**
 * המחשת פריסה ארצית: שדה חזיתות שעוברות מהשילוט הקיים למיתוג החדש.
 * גרסה קלה של NationalRollout בעמוד הבית — CSS בלבד, פעם אחת בטעינה, בלי מספר סניפים אמיתי.
 */
export function RolloutGrid({ className }: { className?: string }) {
  return (
    <figure className={cn("w-full max-w-[30rem] lg:ms-auto", className)}>
      <div className={s.field} aria-hidden>
        {order.map((d, i) => (
          <div key={i} className={s.tile}>
            <span className={s.old} style={{ ["--d" as string]: d }} />
            <span className={s.sign} style={{ ["--d" as string]: d }} />
          </div>
        ))}
      </div>
      <figcaption className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[0.8125rem] text-iron">
        <span className="sr-only">המחשה: חזיתות סניפים ברחבי הארץ עוברות מהשילוט הקיים למיתוג החדש.</span>
        <span aria-hidden className="flex items-center gap-2">
          <span className={s.legendOld} /> שילוט קיים
        </span>
        <span aria-hidden className="flex items-center gap-2">
          <span className={s.legendNew} /> מיתוג חדש
        </span>
        <span aria-hidden className="ms-auto text-steel">
          המחשה
        </span>
      </figcaption>
    </figure>
  );
}
