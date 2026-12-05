import { guidesA } from "./guides-a";
import { guidesB } from "./guides-b";
import type { Guide } from "./guides.types";

export type { Guide, GuideBlock, GuideSection } from "./guides.types";

/** סדר התצוגה — לפי הסדר שבו השאלות מופיעות באפיון (S1 §22). */
export const guides: Guide[] = [...guidesA, ...guidesB];

export function getGuide(slug: string): Guide | undefined {
  return guides.find((g) => g.slug === slug);
}

export function guideHref(g: Pick<Guide, "slug">): string {
  return `/guides/${g.slug}`;
}
