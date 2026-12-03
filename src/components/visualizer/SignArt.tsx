import type { SignStyle } from "@/lib/agent/types";

export interface SignArtProps {
  style: SignStyle;
  lit?: boolean;
  className?: string;
  title?: string;
  text?: string;
}

/** Placeholder — full art-directed version in progress (Agent C). */
export function SignArt({ style, lit = false, className, title, text = "מאגרית" }: SignArtProps) {
  return (
    <svg viewBox="0 0 320 200" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} data-style={style}>
      {title ? <title>{title}</title> : null}
      <rect width="320" height="200" fill={lit ? "#141416" : "#e9e6e0"} />
      <text x="160" y="112" textAnchor="middle" direction="rtl" fontFamily="Heebo, sans-serif" fontWeight={800} fontSize="44" fill={lit ? "#ffd59a" : "#1b1b1e"}>
        {text}
      </text>
    </svg>
  );
}

export default SignArt;
