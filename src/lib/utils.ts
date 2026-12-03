import { clsx, type ClassValue } from "clsx";

export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}

/** Format centimetres for display: 100 → "100 ס״מ", 250 → "2.5 מ׳" when `metric` */
export function formatCm(cm: number, preferMeters = false): string {
  if (preferMeters && cm >= 100) return `${+(cm / 100).toFixed(2)} מ׳`;
  return `${cm} ס״מ`;
}

export function formatDims(w?: number, h?: number): string {
  if (!w || !h) return "—";
  return `${w} × ${h} ס״מ`;
}
