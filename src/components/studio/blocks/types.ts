import type { Attachment, ChatMessage, ProjectSpec, UIBlock, UserAction } from "@/lib/agent/types";
import type { SavedInfo } from "../useStudioSession";

export interface BlockCtx {
  messageId: string;
  /** label of the answer if this block was answered */
  answered?: string;
  /** belongs to the newest assistant message */
  latest: boolean;
  /** engine is thinking — inputs are disabled */
  busy: boolean;
  project: ProjectSpec;
  /** visible transcript (stored privately with the quote request) */
  transcript: ChatMessage[];
  isMobile: boolean;
  saved?: SavedInfo;
  act: (action: UserAction, extra?: { attachments?: Attachment[] }) => void;
  showVisual: () => void;
  save: () => Promise<SavedInfo | null>;
}

export type BlockOf<T extends UIBlock["type"]> = Extract<UIBlock, { type: T }>;
