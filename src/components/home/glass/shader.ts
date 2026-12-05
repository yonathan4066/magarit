/**
 * Glass nameplate — fragment-shader ray tracer (GLSL ES 1.00 body, wrapped for WebGL2 or WebGL1).
 *
 * Why a ray tracer and not CSS layers: what makes thick glass read as glass is light *transport* —
 * the wall seen through it is displaced at the bevel, the plate throws a pale shadow with a dark rim
 * and a bright caustic line inside it, the etched letters throw their own soft shadow, the polished
 * edge glows green with light piped through the plate, and every one of those moves consistently when
 * the light moves. Faking each with CSS gives a collage; tracing one small analytic scene gives all of
 * it at once and keeps it physically coherent. The scene is tiny (a plane, a bevelled slab as a height
 * field, eight cylinders), so it is a single full-screen pass: no meshes, no buffers, no dependencies.
 *
 * Scene, in millimetres. Wall: z = 0, sealed micro-cement (procedural albedo + bump, satin sheen).
 * Glass: 600 × 300 × 10 mm soda-lime, back face z = 25 (the stand-off gap), front face z = 35, R18
 * corners, 14 mm polished bevel dropping 2.6 mm. Stand-offs: Ø25 brushed stainless barrels (wall →
 * glass) and domed, spun-finish caps (glass → z = 48), 38 mm in from the edges. Lights: a 110 × 420 mm
 * strip softbox facing the wall that follows the pointer (key), a cool directional fill from the upper
 * right, and a large diffusion scrim behind the camera that only shows up in reflections.
 *
 * Per pixel: the primary ray hits a cap (anisotropic Ward highlight → the radial streak of a spun
 * finish), or the glass (Schlick fresnel reflection of the studio + Snell refraction through front and
 * back faces, Beer–Lambert green absorption over the path), or the wall. Wall points take soft shadows
 * from analytic occluders: a capsule per stand-off (penumbra grows with height above the wall), and the
 * plate itself — pale (≈ 0.88 transmittance), with a dark rim behind the edge face, the bevel acting as
 * a thin prism that shifts its light ≈ 3 mm inwards (dark line outside, bright caustic line inside), the
 * sandblasted letters scattering part of the light (their shadow, blurred anisotropically along the
 * strip light via mip LOD + taps), and a faint green line where light piped along the glass leaves its
 * edge. Sandblast: the mask gradient tilts the shading normal, so letter edges facing the light glint.
 * Every stand-off lookup uses quadrant symmetry (the nearest one is in the point's quadrant): no loops
 * over geometry. Output: ACES-fitted tone curve, gamma, light vignette, ±½ LSB dither.
 */

/* Scene + shading. Kept compact on purpose: this string ships in the lazy chunk as-is. */
const BODY = /* glsl */ `
uniform vec3 uCam;
uniform vec3 uF;
uniform vec3 uR;
uniform vec3 uU;
uniform vec3 uL;
uniform float uPix;
uniform float uKey;
uniform float uSky;
uniform float uExpo;
uniform vec2 uTexel;
uniform sampler2D uEtch;

const vec2 PH = vec2(300.0, 150.0);
const float RC = 18.0;
const float ZB = 25.0;
const float ZF = 35.0;
const float BW = 14.0;
const float BD = 2.6;
const float SR = 12.5;
const float CT = 48.0;
const vec2 SO = vec2(262.0, 112.0);
const vec2 STRIP = vec2(55.0, 210.0);
const vec3 KEY = vec3(1.0, 0.96, 0.91);
const vec3 SKY = vec3(0.78, 0.87, 1.0);
const vec3 WDIR = vec3(0.4997, 0.5496, 0.6695);
const vec3 AMB = vec3(0.034, 0.034, 0.036);
const vec3 SIG = vec3(0.0055, 0.0018, 0.0040);
const vec3 GLASS_T = vec3(0.87, 0.905, 0.885);

float sq(float x) { return x * x; }
vec2 sgn(vec2 p) { return vec2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0); }

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec3 vnoised(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  vec2 du = 6.0 * f * (1.0 - f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  float k = a - b - c + d;
  return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, du * (vec2(b - a, c - a) + k * u.yx));
}
float vnoise(vec2 p) { return vnoised(p).x; }
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.0;
    a *= 0.5;
  }
  return s;
}

float sdBox(vec2 p, vec2 b) {
  vec2 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
}
float sdPlate(vec2 p, out vec2 n) {
  vec2 s = sgn(p);
  vec2 q = abs(p) - PH + RC;
  if (max(q.x, q.y) > 0.0) {
    vec2 m = max(q, 0.0);
    float l = max(length(m), 1e-4);
    n = s * m / l;
    return l - RC;
  }
  n = q.x > q.y ? vec2(s.x, 0.0) : vec2(0.0, s.y);
  return max(q.x, q.y) - RC;
}
float ramp(float u) { return u > 0.035 ? u : (u < -0.035 ? 0.0 : sq(u + 0.035) / 0.14); }
float dramp(float u) { return u > 0.035 ? 1.0 : (u < -0.035 ? 0.0 : (u + 0.035) / 0.07); }

float keyIrr(vec3 P, vec3 n) {
  vec3 d = uL - P;
  float d2 = dot(d, d);
  vec3 l = d * inversesqrt(d2);
  return max(dot(n, l), 0.0) * max(l.z, 0.0) * uL.z * uL.z / d2;
}

vec3 env(vec3 P, vec3 R, float rough) {
  vec3 c = mix(vec3(0.05, 0.048, 0.046), vec3(0.2, 0.198, 0.194), smoothstep(-0.7, 0.8, R.y)) * (0.6 + 0.6 * max(R.z, 0.0));
  if (R.z > 0.02) {
    vec2 s = R.xy / R.z;
    float ew = 0.05 + rough * 0.12;
    float scrim = smoothstep(-ew, ew, dot(s, vec2(0.82, 0.57)) - 0.07) * (1.0 - smoothstep(0.3, 0.55, length(s - vec2(0.2, 0.14))));
    c += SKY * uSky * 3.4 * scrim * (0.75 + 0.25 * smoothstep(-0.1, 0.25, s.y));
    float t = (uL.z - P.z) / R.z;
    vec2 q = P.xy + R.xy * t - uL.xy;
    float es = 9.0 + rough * 160.0;
    float k = 1.0 - smoothstep(-es, es, sdBox(q, STRIP - 30.0) - 30.0);
    float hot = 1.0 - 0.55 * smoothstep(0.0, 1.0, length(q / STRIP));
    c += KEY * uKey * (3.2 * k * hot / (1.0 + rough * 4.0) + 0.1 * exp(-dot(q, q) / 120000.0));
  }
  return c;
}

float etchSoft(vec2 p, vec2 pen) {
  vec2 uv = p / (2.0 * PH) + 0.5;
  float lod = log2(max(pen.x * 3.4, 1.0));
  float dy = pen.y / (2.0 * PH.y);
  return 0.25 * (TEXL(uEtch, uv + vec2(0.0, -0.75 * dy), lod).r + TEXL(uEtch, uv + vec2(0.0, -0.25 * dy), lod).r +
                 TEXL(uEtch, uv + vec2(0.0, 0.25 * dy), lod).r + TEXL(uEtch, uv + vec2(0.0, 0.75 * dy), lod).r);
}

vec3 occlusion(vec3 W, vec3 L, vec2 lh, float full) {
  vec3 D = L - W;
  vec2 sl = D.xy / D.z;
  vec2 a = W.xy - SO * sgn(W.xy);
  vec2 ab = sl * CT;
  float h = clamp(-dot(a, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
  vec2 cp = a + ab * h;
  float dl = max(length(cp), 1e-3);
  float pen = 0.4 + h * CT * length(lh * cp / dl) / D.z;
  float vis = smoothstep(-pen, pen, dl - SR);
  vec2 gn;
  float sd = sdPlate(W.xy + sl * 30.0, gn);
  float pg = 0.35 + 30.0 * length(lh * gn) / D.z;
  float tp = abs(dot(sl, gn));
  float e = 0.6 + 3.6 * tp;
  float o = smoothstep(-pg, pg, sd - e);
  float i = 1.0 - smoothstep(-pg, pg, sd + BW);
  float b = smoothstep(-pg, pg, sd + BW + 3.0) - smoothstep(-pg, pg, sd + 3.0);
  float k = 0.3 * (smoothstep(-pg, pg, sd + 3.0) - o);
  vec3 tr = vec3(o) + GLASS_T * (i + 0.94 * b + k);
  if (full > 0.5) {
    tr *= 1.0 - 0.4 * etchSoft(W.xy + sl * ZF, 0.3 + ZF * lh * vec2(1.0, 0.55) / D.z);
    tr += vec3(0.05, 0.24, 0.16) * exp(-sq((sd - e - 1.2) / (1.0 + pg))) * min(tp * 3.0, 1.0);
  }
  return tr * vis;
}

vec3 shadeWall(vec3 W, vec3 V) {
  vec2 p = W.xy;
  vec3 mid = vnoised(p * 0.022 + 3.0);
  vec3 sw = vnoised(p * 0.008 - 11.0);
  float big = fbm(p * 0.005 + vec2(mid.x, sw.x) * 1.4);
  vec3 gr = vnoised(p * 1.25);
  float pore = step(0.995, hash12(floor(p * 0.9)));
  float v = 1.0 + 0.34 * (big - 0.5) + 0.1 * (mid.x - 0.5) + 0.08 * (gr.x - 0.5) - 0.22 * pore;
  vec3 alb = vec3(0.128, 0.124, 0.119) * v * mix(vec3(0.97, 1.0, 1.035), vec3(1.035, 1.0, 0.96), big);
  vec2 g = mid.yz * 0.022 * 0.7 + sw.yz * 0.008 * 1.5 + gr.yz * 1.25 * 0.03;
  vec3 n = normalize(vec3(-g, 1.0));
  vec3 tk = occlusion(W, uL, STRIP, 1.0);
  vec3 tw = occlusion(W, W + WDIR * 3000.0, vec2(1100.0), 0.0);
  float ek = keyIrr(W, n);
  vec2 c = SO * sgn(p);
  float ao = 1.0 - 0.5 * exp(-max(length(p - c) - SR, 0.0) / 6.0);
  vec2 gn;
  ao *= 1.0 - 0.12 * (1.0 - smoothstep(-30.0, 40.0, sdPlate(p, gn)));
  vec3 col = alb * (KEY * uKey * ek * tk + SKY * uSky * max(dot(n, WDIR), 0.0) * tw + AMB * ao);
  vec3 h = normalize(normalize(uL - W) + V);
  col += KEY * uKey * tk * ek * 0.05 * pow(max(dot(n, h), 0.0), 24.0);
  return col;
}

vec3 steel(vec3 P, vec3 N, vec3 V, vec3 T, float lathe) {
  vec3 F0 = vec3(0.57, 0.575, 0.58);
  float nv = max(dot(N, V), 1e-3);
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - nv, 5.0);
  vec3 c = F * env(P, reflect(-V, N), 0.55);
  vec3 l = normalize(uL - P);
  vec3 H = normalize(l + V);
  vec3 B = normalize(cross(N, T));
  float nh = max(dot(N, H), 1e-3);
  float nl = max(dot(N, l), 0.0);
  float ht = dot(H, T) / 0.06;
  float hb = dot(H, B) / 0.38;
  float w = exp(-(ht * ht + hb * hb) / (nh * nh)) / (12.566 * 0.06 * 0.38 * sqrt(max(nl, 1e-3) * nv));
  float e = keyIrr(P, N);
  c += F * KEY * uKey * (0.11 * w * nl * (0.75 + 0.25 * lathe) * e / max(nl, 1e-3) + 0.05 * e);
  c += F0 * SKY * uSky * 0.05 * max(dot(N, WDIR), 0.0);
  return c;
}

float hitCap(vec3 ro, vec3 rd, out vec2 cc, out float top) {
  cc = SO * sgn(ro.xy + rd.xy * ((41.5 - ro.z) / rd.z));
  top = 0.0;
  vec2 o = ro.xy - cc;
  float t = (CT - ro.z) / rd.z;
  vec2 q = o + rd.xy * t;
  if (dot(q, q) < SR * SR) { top = 1.0; return t; }
  float a = dot(rd.xy, rd.xy);
  float b = dot(o, rd.xy);
  float h = b * b - a * (dot(o, o) - SR * SR);
  if (h < 0.0) return 1e9;
  t = (-b - sqrt(h)) / a;
  float z = ro.z + rd.z * t;
  return (z > ZF && z < CT) ? t : 1e9;
}

vec3 shadeCap(vec3 P, vec2 c, float top, vec3 rd) {
  vec2 o = P.xy - c;
  float r = max(length(o), 1e-3);
  vec2 e = o / r;
  vec3 N;
  if (top > 0.5) {
    N = normalize(vec3(e * (0.34 * r / SR + 1.3 * smoothstep(SR - 1.8, SR, r)), 1.0));
  } else {
    N = normalize(vec3(e, 1.3 * smoothstep(CT - 1.8, CT, P.z)));
  }
  float lathe = vnoise(vec2(r * 9.0, top * 7.0));
  vec3 col = steel(P, N, -rd, vec3(-e.y, e.x, 0.0), lathe);
  return col * (top > 0.5 ? 1.0 : mix(0.45, 1.0, smoothstep(ZF, ZF + 3.0, P.z)));
}

vec3 traceBehind(vec3 Q, vec3 d) {
  vec2 c = SO * sgn(Q.xy + d.xy * ((12.5 - Q.z) / d.z));
  vec2 o = Q.xy - c;
  if (dot(o, o) < SR * SR) return vec3(0.012);
  float a = dot(d.xy, d.xy);
  float b = dot(o, d.xy);
  float h = b * b - a * (dot(o, o) - SR * SR);
  if (h > 0.0) {
    float t = (-b - sqrt(h)) / a;
    vec3 P = Q + d * t;
    if (t > 0.0 && P.z > 0.0) {
      vec2 e = normalize(P.xy - c);
      return steel(P, vec3(e, 0.0), -d, vec3(0.0, 0.0, 1.0), 0.5) * mix(0.4, 1.0, smoothstep(0.0, 5.0, P.z) * smoothstep(ZB, ZB - 3.0, P.z));
    }
  }
  return shadeWall(Q + d * (-Q.z / d.z), -d);
}

vec3 shadeGlass(vec3 P, vec3 rd, float sd, vec2 gn, float fp) {
  vec3 N = normalize(vec3(gn * (BD / BW) * dramp(1.0 + sd / BW), 1.0));
  vec3 V = -rd;
  vec2 uv = P.xy / (2.0 * PH) + 0.5;
  float m = TEX(uEtch, uv).r;
  vec2 o = uTexel * 1.5;
  vec2 g = vec2(TEX(uEtch, uv + vec2(o.x, 0.0)).r - TEX(uEtch, uv - vec2(o.x, 0.0)).r,
                TEX(uEtch, uv + vec2(0.0, o.y)).r - TEX(uEtch, uv - vec2(0.0, o.y)).r);
  float F = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 refl = env(P, reflect(rd, N), 0.0);
  vec3 T = refract(rd, N, 0.6667);
  float s = (ZB - P.z) / min(T.z, -0.05);
  vec3 Q = P + T * s;
  vec3 behind = traceBehind(Q, refract(T, vec3(0.0, 0.0, 1.0), 1.5)) * exp(-SIG * s) * 0.96;
  vec3 Nb = normalize(vec3(N.xy + g * 0.55, N.z));
  vec3 lit = KEY * uKey * keyIrr(P, Nb) + SKY * uSky * max(dot(Nb, WDIR), 0.0) + AMB;
  float grain = vnoise(P.xy * 2.6);
  vec3 frost = (0.44 * lit + 0.42 * behind) * (0.9 + 0.2 * grain);
  vec3 col = mix(behind * (1.0 - F), frost, m * 0.92) + refl * F * (1.0 - 0.85 * m);
  vec3 H = normalize(normalize(uL - P) + V);
  col += KEY * uKey * 0.9 * pow(max(dot(Nb, H), 0.0), 16.0) * min(length(g) * 2.5, 1.0) * keyIrr(P, vec3(0.0, 0.0, 1.0));
  vec2 c = SO * sgn(P.xy);
  col *= mix(0.25, 1.0, smoothstep(SR, SR + 1.3, length(P.xy - c)));
  float din = -sd;
  float band = 1.0 - smoothstep(0.0, max(2.4, fp * 1.5), din);
  col = mix(col, vec3(0.09, 0.3, 0.21) * (0.3 * uKey * keyIrr(P, vec3(0.0, 0.0, 1.0)) + 0.05), band * 0.55);
  float ar = 1.0 - smoothstep(0.0, max(0.9, fp), din);
  vec2 hx = H.xy / max(length(H.xy), 1e-4);
  col += KEY * uKey * 1.4 * ar * pow(max(dot(hx, gn), 0.0), 8.0) * smoothstep(0.04, 0.2, length(H.xy));
  return col;
}

vec3 aces(vec3 x) { return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 rd = normalize(uF + ndc.x * uR + ndc.y * uU);
  vec3 ro = uCam;
  vec2 cc;
  float top;
  float tc = hitCap(ro, rd, cc, top);
  vec3 col;
  if (tc < 1e8) {
    col = shadeCap(ro + rd * tc, cc, top, rd);
  } else {
    float t = (ZF - ro.z) / rd.z;
    for (int i = 0; i < 3; i++) {
      vec2 n;
      float d = sdPlate(ro.xy + rd.xy * t, n);
      t = (ZF - BD * ramp(1.0 + d / BW) - ro.z) / rd.z;
    }
    vec3 P = ro + rd * t;
    vec2 gn;
    float sd = sdPlate(P.xy, gn);
    float fp = t * uPix;
    float cov = clamp(0.5 - sd / fp, 0.0, 1.0);
    vec3 cg = vec3(0.0);
    vec3 cw = vec3(0.0);
    if (cov > 0.0) cg = shadeGlass(P, rd, sd, gn, fp);
    if (cov < 1.0) cw = shadeWall(ro + rd * (-ro.z / rd.z), -rd);
    col = mix(cw, cg, cov);
  }
  col *= 1.0 - 0.3 * dot(ndc * vec2(0.75, 0.95), ndc * vec2(0.75, 0.95));
  col = pow(aces(col * uExpo), vec3(0.4545));
  oColor = vec4(col + (hash12(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}
`;

const HEAD2 = "#version 300 es\nprecision highp float;\n";
const HEAD1 =
  "#extension GL_EXT_shader_texture_lod : enable\n" +
  "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n";

/** Builds the vertex + fragment sources for the context flavour. */
export function sources(webgl2: boolean): { vert: string; frag: string } {
  if (webgl2) {
    return {
      vert: `${HEAD2}in vec2 aPos;\nout vec2 vUv;\nvoid main(){vUv=aPos*0.5+0.5;gl_Position=vec4(aPos,0.0,1.0);}`,
      frag: `${HEAD2}in vec2 vUv;\nout vec4 oColor;\n#define TEX texture\n#define TEXL(s,u,l) textureLod(s,u,l)\n${BODY}`,
    };
  }
  return {
    vert: `attribute vec2 aPos;\nvarying vec2 vUv;\nvoid main(){vUv=aPos*0.5+0.5;gl_Position=vec4(aPos,0.0,1.0);}`,
    frag:
      `${HEAD1}varying vec2 vUv;\n#define oColor gl_FragColor\n#define TEX texture2D\n` +
      `#ifdef GL_EXT_shader_texture_lod\n#define TEXL(s,u,l) texture2DLodEXT(s,u,l)\n#else\n#define TEXL(s,u,l) texture2D(s,u,(l)-1.0)\n#endif\n${BODY}`,
  };
}
