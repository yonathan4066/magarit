import { Hammer, HelpCircle, Layers, Palette, Upload } from "lucide-react";
import type { ChoiceOption, SignStyle } from "@/lib/agent/types";
import { cn } from "@/lib/utils";

/**
 * Lightweight local sign illustrations for choice cards.
 * Agent C's `SignArt` (src/components/visualizer/SignArt.tsx) is the richer version; this is the
 * fallback used until it exists and for non-style visuals (material/color/install/upload/unknown).
 */
export function StyleArt({ visual, lit = true, className }: { visual: NonNullable<ChoiceOption["visual"]>; lit?: boolean; className?: string }) {
  const icon = "size-7 text-aluminium";
  switch (visual) {
    case "material":
      return <IconTile className={className}><Layers className={icon} strokeWidth={1.25} /></IconTile>;
    case "color":
      return <IconTile className={className}><Palette className={icon} strokeWidth={1.25} /></IconTile>;
    case "install":
      return <IconTile className={className}><Hammer className={icon} strokeWidth={1.25} /></IconTile>;
    case "upload":
      return <IconTile className={className}><Upload className={icon} strokeWidth={1.25} /></IconTile>;
    case "unknown":
      return <IconTile className={className}><HelpCircle className={icon} strokeWidth={1.25} /></IconTile>;
    default:
      return <SignSvg style={visual} lit={lit} className={className} />;
  }
}

function IconTile({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div aria-hidden className={cn("brushed grid aspect-[3/2] w-full place-items-center rounded-sm", className)}>
      {children}
    </div>
  );
}

const AMBER = "#ffb547";
const SOFT = "#ffd59a";

function SignSvg({ style, lit, className }: { style: SignStyle; lit: boolean; className?: string }) {
  const id = `g-${style}`;
  return (
    <svg viewBox="0 0 120 80" aria-hidden className={cn("block aspect-[3/2] w-full rounded-sm", className)}>
      <defs>
        <linearGradient id={`${id}-wall`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#232327" />
          <stop offset="1" stopColor="#151517" />
        </linearGradient>
        <filter id={`${id}-glow`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
      </defs>
      <rect width="120" height="80" fill={`url(#${id}-wall)`} />
      {/* faint brick / panel joints */}
      <g stroke="#ffffff" strokeOpacity="0.035">
        <path d="M0 20H120M0 40H120M0 60H120" />
      </g>
      {renderStyle(style, lit, id)}
    </svg>
  );
}

function Letters({ fill, y = 44, glow, id }: { fill: string; y?: number; glow?: string; id: string }) {
  const word = (
    <text x="60" y={y} textAnchor="middle" fontFamily="Heebo, sans-serif" fontWeight="850" fontSize="22" direction="rtl">
      מאגרית
    </text>
  );
  return (
    <g>
      {glow && (
        <g fill={glow} filter={`url(#${id}-glow)`} opacity="0.9">
          {word}
        </g>
      )}
      <g fill={fill}>{word}</g>
    </g>
  );
}

function renderStyle(style: SignStyle, lit: boolean, id: string) {
  switch (style) {
    case "channel-letters":
      return <Letters id={id} fill={lit ? SOFT : "#c9c9cc"} glow={lit ? AMBER : undefined} />;
    case "halo-letters":
      return (
        <g>
          {lit && (
            <g fill={AMBER} filter={`url(#${id}-glow)`} opacity="0.95" transform="translate(0 1)">
              <text x="60" y="44" textAnchor="middle" fontFamily="Heebo, sans-serif" fontWeight="850" fontSize="22">מאגרית</text>
            </g>
          )}
          <Letters id={id} fill="#18181b" />
        </g>
      );
    case "flat-letters":
      return <Letters id={id} fill="#b9bcc2" />;
    case "lightbox":
      return (
        <g>
          {lit && <rect x="18" y="22" width="84" height="34" rx="2" fill={AMBER} opacity="0.35" filter={`url(#${id}-glow)`} />}
          <rect x="18" y="22" width="84" height="34" rx="2" fill={lit ? "#fff3dc" : "#d9d7d2"} stroke="#3a3a40" strokeWidth="2" />
          <text x="60" y="44.5" textAnchor="middle" fontFamily="Heebo, sans-serif" fontWeight="800" fontSize="13" fill="#0a0a0b">מאגרית</text>
        </g>
      );
    case "panel":
      return (
        <g>
          <rect x="16" y="22" width="88" height="36" fill="#f4f2ee" />
          <rect x="16" y="22" width="88" height="36" fill="none" stroke="#b9bcc2" strokeWidth="0.75" />
          <text x="60" y="41" textAnchor="middle" fontFamily="Heebo, sans-serif" fontWeight="800" fontSize="12" fill="#0a0a0b">מאגרית</text>
          <rect x="40" y="46" width="40" height="2" fill="#8a4b00" />
        </g>
      );
    case "banner":
      return (
        <g>
          <path d="M12 20 L108 20 L108 60 Q60 63 12 60 Z" fill="#f4f2ee" />
          <text x="60" y="44" textAnchor="middle" fontFamily="Heebo, sans-serif" fontWeight="850" fontSize="13" fill="#0a0a0b">מבצע פתיחה</text>
          {[
            [15, 23],
            [105, 23],
            [15, 57],
            [105, 57],
            [60, 23],
          ].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.6" fill="none" stroke="#8b8e95" strokeWidth="0.9" />
          ))}
          <path d="M15 23 L8 6 M105 23 L112 6" stroke="#8b8e95" strokeWidth="0.6" />
        </g>
      );
    case "glass-spacers":
      return (
        <g>
          <rect x="20" y="20" width="80" height="40" fill="#dcecff" opacity="0.14" stroke="#dcecff" strokeOpacity="0.45" strokeWidth="0.8" />
          <rect x="23" y="23" width="80" height="40" fill="none" stroke="#000" strokeOpacity="0.35" strokeWidth="0.6" />
          {[
            [25, 25],
            [95, 25],
            [25, 55],
            [95, 55],
          ].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2" fill="#b9bcc2" />
          ))}
          <text x="60" y="44" textAnchor="middle" fontFamily="Heebo, sans-serif" fontWeight="700" fontSize="12" fill="#d9d7d2">מאגרית</text>
        </g>
      );
    case "neon-flex":
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {lit && (
            <path d="M28 50 C32 26 44 26 46 44 C48 60 60 58 62 40 C64 26 76 26 78 42 C80 56 90 54 94 34" stroke={AMBER} strokeWidth="6" opacity="0.5" filter={`url(#${id}-glow)`} />
          )}
          <path d="M28 50 C32 26 44 26 46 44 C48 60 60 58 62 40 C64 26 76 26 78 42 C80 56 90 54 94 34" stroke={lit ? "#fff1d6" : "#8b8e95"} strokeWidth="2.2" />
        </g>
      );
    case "parking-sign":
      return (
        <g>
          <rect x="34" y="12" width="52" height="52" fill="#f4f2ee" />
          <rect x="37" y="15" width="46" height="46" fill="none" stroke="#0a0a0b" strokeWidth="1" />
          <text x="60" y="38" textAnchor="middle" fontFamily="Heebo, sans-serif" fontWeight="850" fontSize="12" fill="#0a0a0b">יציאה</text>
          <path d="M72 49 H48 M54 43 L48 49 L54 55" stroke="#0a0a0b" strokeWidth="2.4" fill="none" strokeLinecap="square" />
          <rect x="58" y="64" width="4" height="16" fill="#3a3a40" />
        </g>
      );
  }
}
