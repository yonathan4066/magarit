// Generates synthetic E2E fixtures (NOT real project photos — test data only).
import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const out = join(process.cwd(), "tests/e2e/fixtures");
mkdirSync(out, { recursive: true });

// A plain, obviously-synthetic "storefront" — flat facade with a blank sign band and a door.
const facade = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000">
  <rect width="1600" height="1000" fill="#cfc8bc"/>
  <rect x="0" y="820" width="1600" height="180" fill="#8d8a84"/>
  <rect x="180" y="160" width="1240" height="190" fill="#e9e5dd" stroke="#9a948a" stroke-width="6"/>
  <rect x="180" y="400" width="760" height="420" fill="#6f7b86"/>
  <rect x="1000" y="400" width="420" height="420" fill="#4a3f36"/>
  <text x="800" y="975" font-family="sans-serif" font-size="34" text-anchor="middle" fill="#ffffff">TEST FIXTURE — synthetic facade</text>
</svg>`;
await sharp(Buffer.from(facade)).jpeg({ quality: 82 }).toFile(join(out, "storefront.jpg"));

const logo = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="600">
  <rect width="1200" height="600" fill="#ffffff"/>
  <circle cx="300" cy="300" r="180" fill="#0f6b5c"/>
  <text x="560" y="340" font-family="sans-serif" font-size="120" font-weight="700" fill="#0f6b5c">LOTUS</text>
</svg>`;
await sharp(Buffer.from(logo)).png().toFile(join(out, "logo.png"));

// Minimal valid one-page PDF (design file)
const pdf = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 850 283]>>endobj
trailer<</Root 1 0 R>>
%%EOF
`;
writeFileSync(join(out, "banner-design.pdf"), pdf);
console.log("fixtures written to", out);
