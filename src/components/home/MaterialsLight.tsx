import { business } from "@/lib/site";
import s from "./Materials.module.css";

/* ── exploded channel letter (oblique projection, generated at render) ── */
const OUTLINE: [number, number][] = [
  [0, 0],
  [132, 0],
  [132, 28],
  [120, 28],
  [120, 140],
  [92, 140],
  [92, 28],
  [0, 28],
];
const P = (x: number, y: number, z: number): [number, number] => [x - z * 0.55 + 150, y + z * 0.32 + 18];
const pts = (z: number) => OUTLINE.map(([x, y]) => P(x, y, z).join(",")).join(" ");
const Z = { back: 0, led: 62, ret: 124, face: 200 };
const RET_D = 22;
/** Callout anchor for a layer: 22 units off its leading edge, so no badge touches geometry.
    In the exploded (resting) state neighbouring badges are 38–50 units apart: ≥ 45px centre to centre
    (≥ 26px clear between badges) on a 390px phone. */
const TAG = (z: number) => P(-22, 6, z);
/** Drawing bounds (exploded state, incl. badges and the wall rail) — the viewBox is cropped to these. */
const VIEWBOX = "4 8 292 224";
const LEDS: [number, number][] = [
  ...[12, 34, 56, 78, 100, 122].map((x) => [x, 14] as [number, number]),
  ...[48, 74, 100, 126].map((y) => [106, y] as [number, number]),
];

const layers = [
  { n: 1, t: "חזית פרספקס חלבי", d: <><span className="num">3–5</span> מ״מ. מפזרת את האור באופן אחיד.</> },
  { n: 2, t: "מודולי LED לחוץ", d: <>בדרגת אטימות <span className="num">IP65</span>: אטום לאבק ומוגן מפני סילוני מים.</> },
  { n: 3, t: "דפנות אלומיניום", d: <><span className="num">0.8–1</span> מ״מ, צבועות בתנור.</> },
  { n: 4, t: "גב ועיגון לקיר", d: "רייל אלומיניום או פלדה מגולוונת, דיבלים כימיים." },
];

function ExplodedLetter() {
  const order: { key: string; k: number; el: React.ReactNode }[] = [
    {
      key: "back",
      k: 0,
      el: (
        <g>
          <polygon points={pts(Z.back)} fill="#26262a" stroke="#8b8e95" strokeWidth="1" />
          <line x1={P(-8, 60, Z.back)[0]} y1={P(-8, 60, Z.back)[1]} x2={P(140, 60, Z.back)[0]} y2={P(140, 60, Z.back)[1]} stroke="#8b8e95" strokeWidth="3" opacity="0.6" />
          <Tag at={TAG(Z.back)} n={4} />
        </g>
      ),
    },
    {
      key: "led",
      k: 1,
      el: (
        <g>
          <polygon points={pts(Z.led)} fill="none" stroke="#3a3a40" strokeWidth="1" strokeDasharray="3 3" />
          {LEDS.map(([x, y]) => {
            const [cx, cy] = P(x, y, Z.led);
            return <rect key={`${x}-${y}`} x={cx - 4} y={cy - 2.5} width="8" height="5" rx="1" fill="#ffd59a" />;
          })}
          <Tag at={TAG(Z.led)} n={2} />
        </g>
      ),
    },
    {
      key: "ret",
      k: 2,
      el: (
        <g fill="none" stroke="#b9bcc2" strokeWidth="1.1">
          <polygon points={pts(Z.ret)} />
          <polygon points={pts(Z.ret + RET_D)} />
          {OUTLINE.map(([x, y]) => {
            const a = P(x, y, Z.ret);
            const b = P(x, y, Z.ret + RET_D);
            return <line key={`${x}-${y}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />;
          })}
          <Tag at={TAG(Z.ret + RET_D * 0.75)} n={3} />
        </g>
      ),
    },
    {
      key: "face",
      k: 3,
      el: (
        <g>
          <polygon className={s.face} points={pts(Z.face)} fill="#ffe6bd" stroke="#fff3dc" strokeWidth="1" />
          <Tag at={TAG(Z.face)} n={1} />
        </g>
      ),
    },
  ];
  return (
    <svg viewBox={VIEWBOX} className={`${s.drawing} w-full overflow-visible`} aria-hidden>
      {/* alignment guides */}
      <g className={s.guides} stroke="#8b8e95" strokeWidth="0.75" strokeDasharray="2 4" opacity="0.6">
        {[OUTLINE[1], OUTLINE[4], OUTLINE[7]].map(([x, y]) => {
          const a = P(x, y, Z.back);
          const b = P(x, y, Z.face);
          return <line key={`${x}-${y}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />;
        })}
      </g>
      {order.map((l) => (
        <g key={l.key} className={s.layer} style={{ ["--k" as string]: l.k }}>
          {l.el}
        </g>
      ))}
    </svg>
  );
}

function Tag({ at: [x, y], n }: { at: [number, number]; n: number }) {
  return (
    <g className={s.tag}>
      <circle cx={x} cy={y} r="8" fill="#0a0a0b" stroke="#b9bcc2" strokeWidth="0.8" />
      <text x={x} y={y + 3.5} textAnchor="middle" fontSize="10" fontFamily="Heebo, sans-serif" fill="#fbfaf8" stroke="none">
        {n}
      </text>
    </g>
  );
}

const temps = [
  { k: "3000", name: "לבן חם", d: "אור רך ונעים, קרוב לגוון של נורת להט.", c: "#ffc977" },
  { k: "4000", name: "לבן ניטרלי", d: "באמצע הדרך בין חם לקר. נקי ומאוזן.", c: "#fff1dc" },
  { k: "6500", name: "לבן קר", d: "קרוב לאור יום. חד ובולט במיוחד.", c: "#dcecff" },
];

export function MaterialsLight() {
  return (
    <section aria-labelledby="materials-title" data-theme="night" className={s.section}>
      <div className="mx-auto max-w-[1440px] px-5 py-24 md:px-8 md:py-36">
        <p className="text-sm font-medium text-amber">חומרים, תאורה וייצור</p>
        <h2 id="materials-title" className="mt-4 max-w-[18ch] text-h1 font-[820] tracking-[-0.035em]">
          מה יש בתוך אות מוארת אחת.
        </h2>
        <p className="mt-6 max-w-[40rem] text-lead text-mist">
          שלט טוב נראה פשוט מבחוץ. מבפנים הוא שכבות של חומר, אור ועיגון שנבחרו לסביבה שבה הוא יעמוד.
        </p>

        <div className="mt-14 grid items-center gap-12 md:mt-20 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-20">
          <figure className="mx-auto w-full max-w-[34rem]">
            <ExplodedLetter />
            <figcaption className="mt-2 text-center text-xs text-steel">המחשה: מבט מפורק של אות תלת־ממד מוארת (Channel Letter)</figcaption>
          </figure>
          <ol className="space-y-0">
            {layers.map((l) => (
              <li key={l.n} className="grid grid-cols-[2.5rem_1fr] gap-x-3 border-t border-white/10 py-5">
                <span aria-hidden className="num grid size-7 place-items-center rounded-full border border-aluminium/60 text-sm">
                  {l.n}
                </span>
                <div>
                  <h3 className="text-[1.2rem] font-[700]">{l.t}</h3>
                  <p className="mt-1 leading-relaxed text-mist">{l.d}</p>
                </div>
              </li>
            ))}
            <li className="grid grid-cols-[2.5rem_1fr] gap-x-3 border-t border-white/10 py-5">
              <span aria-hidden className="num grid size-7 place-items-center rounded-full border border-dashed border-aluminium/60 text-sm">
                +
              </span>
              <div>
                <h3 className="text-[1.2rem] font-[700]">ספק כוח והפעלה</h3>
                <p className="mt-1 leading-relaxed text-mist">
                  <span className="num">12V</span> בדרגת <span className="num">IP67</span>, בקופסה אטומה, עם שעון שבת או פוטוצל.
                </p>
              </div>
            </li>
          </ol>
        </div>

        {/* colour temperature */}
        <div className={`${s.temps} mt-24 grid gap-10 md:mt-32 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-20`}>
          <div>
            <h3 className="text-h2 font-[800] tracking-[-0.03em]">אותו שלט, שלושה גוונים של לבן.</h3>
            <p className="mt-5 max-w-[30rem] leading-relaxed text-mist">
              טמפרטורת הצבע של הלדים נמדדת בקלווין. ככל שהמספר נמוך יותר, האור חם יותר.
            </p>
            <fieldset className="mt-8">
              <legend className="mb-3 text-sm text-steel">בחרו טמפרטורת צבע</legend>
              <div className="grid gap-2.5">
                {temps.map((t, i) => (
                  <label key={t.k} className={s.option}>
                    <input type="radio" name="led-temp" value={t.k} defaultChecked={i === 0} className="sr-only" />
                    <span className="flex items-center gap-3 font-medium">
                      <span aria-hidden className={s.swatch} style={{ background: t.c, boxShadow: `0 0 10px ${t.c}` }} />
                      <span className="num">{t.k}K</span>
                      <span className="text-aluminium">{t.name}</span>
                    </span>
                    <span className="ps-[22px] text-sm text-mist">{t.d}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="mt-6 text-sm leading-relaxed text-steel">
              במפרט לדוגמה של החברה: לדים לחוץ, <span className="num">4000K</span> או <span className="num">6500K</span>. תאורה אחורית
              (Halo), <span className="num">3000K</span> או <span className="num">4000K</span>.
            </p>
          </div>
          <div className="lg:pt-4">
            <div className={s.sample}>
              <span aria-hidden className={s.sampleText}>
                מימד
              </span>
              <span className="absolute bottom-3 start-4 text-xs text-steel">המחשה</span>
            </div>
            <dl className="mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-2">
              <div className="border-t border-white/10 pt-4">
                <dt className="text-sm text-steel">התקנה בגובה</dt>
                <dd className="mt-1 leading-relaxed">במנוף סל, על ידי מתקינים מוסמכים לעבודה בגובה.</dd>
              </div>
              <div className="border-t border-white/10 pt-4">
                <dt className="text-sm text-steel">אישור לפני ייצור</dt>
                <dd className="mt-1 leading-relaxed">{business.statedTerms.approvalFlow}.</dd>
              </div>
              <div className="border-t border-white/10 pt-4 sm:col-span-2">
                <dt className="text-sm text-steel">אחריות (בהצעה לדוגמה)</dt>
                <dd className="mt-1 leading-relaxed">
                  {business.statedTerms.warrantyLighting}; {business.statedTerms.warrantyStructure}.
                </dd>
              </div>
            </dl>
          </div>
        </div>

        <p className="mt-14 max-w-[48rem] text-xs leading-relaxed text-steel">
          מתוך הצעת מחיר לדוגמה; כל הצעה מפרטת תנאים משלה.
        </p>
      </div>
    </section>
  );
}
