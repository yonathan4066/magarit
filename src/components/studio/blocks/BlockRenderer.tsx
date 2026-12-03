"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { Check, PencilLine } from "lucide-react";
import type { UIBlock } from "@/lib/agent/types";
import { cn } from "@/lib/utils";
import { ChoicesBlock, MaterialBlock, RecommendationBlock, VariantsBlock } from "./ChoiceBlocks";
import { ColorBlock, DimensionsBlock, QuantityBlock, TextContentBlock } from "./InputBlocks";
import { UploadBlock } from "./UploadBlock";
import { ComparisonBlock, HandoffBlock, NoticeBlock, QuoteBlock, SummaryBlock, VisualizationBlock } from "./InfoBlocks";
import type { BlockCtx } from "./types";

/** Blocks that ask the user for a decision — they collapse to a read-only answer once given. */
const ANSWERABLE = new Set<UIBlock["type"]>([
  "choices",
  "material-picker",
  "dimensions",
  "quantity",
  "text-content",
  "color-picker",
  "upload-request",
  "recommendation",
  "variants",
]);

export function BlockRenderer({ block, ctx }: { block: UIBlock; ctx: BlockCtx }) {
  const [reopen, setReopen] = useState(false);
  const answerable = ANSWERABLE.has(block.type);

  if (block.type === "notice")
    return (
      <div data-block-type="notice" data-block-id={block.id} data-answered="false">
        <NoticeBlock block={block} />
      </div>
    );

  // read-only: answered (or superseded) — show the decision, allow changing it
  if (answerable && !reopen && (ctx.answered || !ctx.latest)) {
    return (
      <motion.div layout="position" data-block-type={block.type} data-block-id={block.id} data-answered={ctx.answered ? "true" : "false"} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-iron/50 px-3.5 py-2">
        <span className="text-[0.8125rem] text-steel">{"title" in block ? block.title : ""}</span>
        {ctx.answered ? (
          <span className="inline-flex items-center gap-1.5 text-sm text-chalk">
            <Check className="size-3.5 text-amber" aria-hidden />
            {ctx.answered}
          </span>
        ) : (
          <span className="text-sm text-iron">לא נענה</span>
        )}
        <button
          type="button"
          disabled={ctx.busy}
          onClick={() => setReopen(true)}
          className="ms-auto inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-steel transition-colors hover:text-chalk disabled:opacity-40"
        >
          <PencilLine className="size-3.5" aria-hidden />
          {ctx.answered ? "שינוי" : "לענות"}
        </button>
      </motion.div>
    );
  }

  const live: BlockCtx = reopen
    ? {
        ...ctx,
        act: (a, extra) => {
          setReopen(false);
          ctx.act(a, extra);
        },
      }
    : ctx;

  const body = (() => {
    switch (block.type) {
      case "choices":
        return <ChoicesBlock block={block} ctx={live} />;
      case "material-picker":
        return <MaterialBlock block={block} ctx={live} />;
      case "recommendation":
        return <RecommendationBlock block={block} ctx={live} />;
      case "variants":
        return <VariantsBlock block={block} ctx={live} />;
      case "dimensions":
        return <DimensionsBlock block={block} ctx={live} />;
      case "quantity":
        return <QuantityBlock block={block} ctx={live} />;
      case "text-content":
        return <TextContentBlock block={block} ctx={live} />;
      case "color-picker":
        return <ColorBlock block={block} ctx={live} />;
      case "upload-request":
        return <UploadBlock block={block} ctx={live} />;
      case "visualization":
        return <VisualizationBlock block={block} ctx={live} />;
      case "comparison":
        return <ComparisonBlock block={block} />;
      case "summary":
        return <SummaryBlock block={block} ctx={live} />;
      case "quote-form":
        return <QuoteBlock block={block} ctx={live} />;
      case "handoff":
        return <HandoffBlock block={block} ctx={live} />;
      default:
        return null;
    }
  })();
  if (!body) return null;

  const title = "title" in block && block.title && block.type !== "recommendation" && block.type !== "visualization" ? block.title : null;

  return (
    <motion.section
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      aria-label={title ?? undefined}
      data-block-type={block.type}
      data-block-id={block.id}
      data-answered={ctx.answered ? "true" : "false"}
      className={cn("grid gap-3")}
    >
      {title && <h3 className="text-[0.9375rem] font-medium text-chalk">{title}</h3>}
      {body}
      {reopen && (
        <button type="button" onClick={() => setReopen(false)} className="justify-self-start text-xs text-steel hover:text-mist">
          ביטול שינוי
        </button>
      )}
    </motion.section>
  );
}
