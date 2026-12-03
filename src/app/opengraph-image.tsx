import { brandImage, OG_SIZE } from "@/lib/seo/og";

export const alt = "מאגרית מימד — תכנון, ייצור והתקנת שילוט";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return brandImage({ title: "הרעיון שלכם.\nהשלט שלנו.", subtitle: "אפיון, הדמיה ובקשת הצעת מחיר לשילוט — בשיחה אחת" });
}
