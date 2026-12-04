/**
 * Lazy WebGL renderer for the glass nameplate (loaded with `import()` only when the figure nears the
 * viewport — see GlassNameplate.tsx). One full-screen triangle, one fragment shader (shader.ts), one
 * single-channel mipmapped texture (the sandblast mask, etch.ts). No dependencies.
 *
 * Frame policy: draws only while the stage is on screen and the tab is visible, and only when something
 * changes — the eased light/camera are still converging, or the idle drift is running (drawn at ~30 fps,
 * it is slow). prefers-reduced-motion gets one static frame (re-drawn on resize). A GPU that the browser
 * blocklists (software rasteriser — `failIfMajorPerformanceCaveat`) gets no context at all: the CSS still
 * stays, rather than stalling the main thread for a CPU-rendered frame.
 */
import { sources } from "./shader";
import { drawEtchMask } from "./etch";

export type GlassMount = {
  stage: HTMLElement;
  /** Area whose mouse movement steers the light (the whole section, so the text column also plays). */
  zone: HTMLElement;
  canvasClass: string;
  name: string;
  role: string;
  onReady: () => void;
  onDown: () => void;
};

type GL = WebGLRenderingContext | WebGL2RenderingContext;
type Vec3 = [number, number, number];

const DIST = 1700; // camera distance (mm) from the target point
const TARGET: Vec3 = [0, 0, 20];
const LIGHT = { x: 470, y: 300, z: 460 }; // strip softbox travel (mm)
const DEG = Math.PI / 180;
const YAW = 2.6 * DEG; // max viewer parallax
const PITCH = 1.8 * DEG;
const IDLE_AFTER = 1800; // ms after the pointer leaves before the light starts drifting
const STATIC_POSE = { x: -0.5, y: 0.55 }; // key light upper-left: reduced motion, first frame, CSS still

const UNIFORMS = ["uCam", "uF", "uR", "uU", "uL", "uPix", "uKey", "uSky", "uExpo", "uTexel", "uEtch"] as const;
type Uniform = (typeof UNIFORMS)[number];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const norm = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Slow Lissajous wander of the key light, kept in the upper half like a studio key. */
function drift(t: number) {
  return {
    x: 0.58 * Math.sin(0.21 * t - 0.9) + 0.1 * Math.sin(0.57 * t),
    y: 0.4 + 0.2 * Math.sin(0.15 * t + 1.1),
  };
}

function getContext(canvas: HTMLCanvasElement): { gl: GL; gl2: boolean } | null {
  const attrs: WebGLContextAttributes = {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: false,
    powerPreference: "default",
    failIfMajorPerformanceCaveat: true,
  };
  const gl2 = canvas.getContext("webgl2", attrs);
  if (gl2) return { gl: gl2, gl2: true };
  const gl1 = canvas.getContext("webgl", attrs);
  return gl1 ? { gl: gl1, gl2: false } : null;
}

function compile(gl: GL, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  return sh;
}

/** Links the program; with KHR_parallel_shader_compile the wait happens off the main thread. */
async function buildProgram(gl: GL, gl2: boolean, alive: () => boolean): Promise<WebGLProgram | null> {
  if (!gl2) gl.getExtension("EXT_shader_texture_lod");
  const { vert, frag } = sources(gl2);
  const vs = compile(gl, gl.VERTEX_SHADER, vert);
  const fs = compile(gl, gl.FRAGMENT_SHADER, frag);
  const prog = gl.createProgram();
  if (!vs || !fs || !prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.bindAttribLocation(prog, 0, "aPos");
  gl.linkProgram(prog);
  const par = gl.getExtension("KHR_parallel_shader_compile");
  if (par) {
    while (!gl.getProgramParameter(prog, par.COMPLETION_STATUS_KHR)) {
      await new Promise((r) => setTimeout(r, 24));
      if (!alive()) return null;
    }
  }
  const ok = gl.getProgramParameter(prog, gl.LINK_STATUS) as boolean;
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!ok) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

export function mountGlass(o: GlassMount): () => void {
  const { stage, zone } = o;
  const canvas = document.createElement("canvas");
  canvas.className = o.canvasClass;
  canvas.setAttribute("aria-hidden", "true");

  const ctx = getContext(canvas);
  if (!ctx) return () => {};
  const { gl, gl2 } = ctx;
  stage.prepend(canvas);

  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches; // one static frame
  const coarse = window.matchMedia("(pointer: coarse)").matches;

  let disposed = false;
  let lost = false;
  let prog: WebGLProgram | null = null;
  let tex: WebGLTexture | null = null;
  let mask: HTMLCanvasElement | null = null;
  let loc = {} as Record<Uniform, WebGLUniformLocation | null>;
  let ready = false;

  // view + interaction state (light and camera in normalised -1..1 units, y up)
  let cssW = 0;
  let cssH = 0;
  // Pixel ratio capped at 2×; 1× screens render at 1.5× and let the compositor downsample (cheap
  // supersampling). `quality` only ever steps down, if frames are consistently slow.
  const ratio = () => Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
  let quality = 1;
  let scale = ratio();
  const light = { ...STATIC_POSE };
  const lightTo = { ...STATIC_POSE };
  const cam = { x: 0, y: 0 };
  const camTo = { x: 0, y: 0 };
  const tilt = { x: 0, y: 0, b: NaN, g: NaN };
  let pointerIn = false;
  let idleSince = still ? 0 : performance.now();
  let idleTimer = 0;
  let visible = false;
  let raf = 0;
  let last = 0;
  let tick = 0;
  const slow = { n: 0, sum: 0 };

  /* ── GL resources ─────────────────────────────────────────────── */
  async function init(): Promise<boolean> {
    const p = await buildProgram(gl, gl2, () => !disposed && !lost);
    prog = p;
    if (!p || disposed || lost) return false;
    loc = Object.fromEntries(UNIFORMS.map((u) => [u, gl.getUniformLocation(p, u)])) as typeof loc;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    if (!mask) {
      const big = Math.max(stage.clientWidth, 320) * scale > 900;
      mask = await drawEtchMask(o.name, o.role, big ? 2048 : 1024);
      if (disposed || lost) return false;
    }
    tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, mask);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.useProgram(prog);
    gl.uniform1i(loc.uEtch, 0);
    gl.uniform2f(loc.uTexel, 1 / mask.width, 1 / mask.height);
    gl.uniform1f(loc.uKey, 2.1);
    gl.uniform1f(loc.uSky, 0.26);
    gl.uniform1f(loc.uExpo, 1.0);
    return true;
  }

  /* ── sizing ───────────────────────────────────────────────────── */
  function resize(): boolean {
    scale = Math.max(1, ratio() * quality);
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return false;
    const pw = Math.round(w * scale);
    const ph = Math.round(h * scale);
    const changed = pw !== canvas.width || ph !== canvas.height || w !== cssW || h !== cssH;
    cssW = w;
    cssH = h;
    if (pw !== canvas.width || ph !== canvas.height) {
      canvas.width = pw;
      canvas.height = ph;
    }
    return changed;
  }

  /* ── one frame ────────────────────────────────────────────────── */
  function draw() {
    if (!prog || lost || !cssW) return;
    // Frame the plate: ~74% of the width on desktop, 80% on narrow stages (the role line stays legible).
    const plateFrac = cssW < 520 ? 0.8 : 0.74;
    const viewW = 600 / plateFrac;
    const yaw = cam.x * YAW;
    const pitch = cam.y * PITCH;
    const pos: Vec3 = [
      TARGET[0] + DIST * Math.sin(yaw) * Math.cos(pitch),
      TARGET[1] + DIST * Math.sin(pitch),
      TARGET[2] + DIST * Math.cos(yaw) * Math.cos(pitch),
    ];
    const f = norm([TARGET[0] - pos[0], TARGET[1] - pos[1], TARGET[2] - pos[2]]);
    const r = norm(cross(f, [0, 1, 0]));
    const u = cross(r, f);
    const tanX = viewW / 2 / (DIST + TARGET[2]);
    const tanY = (tanX * cssH) / cssW;

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(prog);
    gl.uniform3f(loc.uCam, pos[0], pos[1], pos[2]);
    gl.uniform3f(loc.uF, f[0], f[1], f[2]);
    gl.uniform3f(loc.uR, r[0] * tanX, r[1] * tanX, r[2] * tanX);
    gl.uniform3f(loc.uU, u[0] * tanY, u[1] * tanY, u[2] * tanY);
    gl.uniform3f(loc.uL, light.x * LIGHT.x, light.y * LIGHT.y, LIGHT.z);
    gl.uniform1f(loc.uPix, (2 * tanY) / canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (!ready) {
      ready = true;
      requestAnimationFrame(() => !disposed && o.onReady());
    }
  }

  /* ── loop ─────────────────────────────────────────────────────── */
  const running = () => visible && !document.hidden && !lost && !!prog;
  function schedule() {
    if (!raf && !still && running()) raf = requestAnimationFrame(frame);
  }
  function frame(now: number) {
    raf = 0;
    const raw = last ? now - last : 16.7;
    const dt = Math.min(0.1, raw / 1000);
    last = now;
    const idle = idleSince > 0;
    if (idle) {
      const d = drift((now - idleSince) / 1000 + 4);
      lightTo.x = d.x + tilt.x;
      lightTo.y = d.y + tilt.y;
      camTo.x = tilt.x * 0.8;
      camTo.y = tilt.y * 0.8;
    }
    // Exponential easing: quick under the hand, languid while drifting.
    const kl = 1 - Math.exp(-dt * (idle ? 1.6 : 5.5));
    const kc = 1 - Math.exp(-dt * (idle ? 1.2 : 3.2));
    light.x += (lightTo.x - light.x) * kl;
    light.y += (lightTo.y - light.y) * kl;
    cam.x += (camTo.x - cam.x) * kc;
    cam.y += (camTo.y - cam.y) * kc;
    const moving = Math.abs(lightTo.x - light.x) + Math.abs(lightTo.y - light.y) + Math.abs(camTo.x - cam.x) + Math.abs(camTo.y - cam.y) > 5e-4;

    // Adaptive resolution: if frames are consistently slow, render fewer pixels (never below 1×).
    let resized = false;
    if (raw < 250) {
      slow.n += 1;
      slow.sum += raw;
      if (slow.n >= 45) {
        if (slow.sum / slow.n > 28 && scale > 1) {
          quality *= 0.75;
          resized = resize();
        }
        slow.n = 0;
        slow.sum = 0;
      }
    }

    tick += 1;
    if (resized || !idle || tick % 2 === 0) draw(); // a resized canvas is blank until drawn
    if (idle || moving) schedule();
    else last = 0;
  }

  /* ── input ────────────────────────────────────────────────────── */
  function aim(clientX: number, clientY: number) {
    const r = stage.getBoundingClientRect();
    const nx = ((clientX - r.left) / r.width) * 2 - 1;
    const ny = 1 - ((clientY - r.top) / r.height) * 2;
    lightTo.x = clamp(nx, -1.25, 1.25);
    lightTo.y = clamp(ny, -1.1, 1.2);
    camTo.x = clamp(nx, -1, 1);
    camTo.y = clamp(ny, -1, 1);
    if (idleSince) idleSince = 0;
    window.clearTimeout(idleTimer);
    schedule();
  }
  function rest() {
    window.clearTimeout(idleTimer);
    idleTimer = window.setTimeout(() => {
      idleSince = performance.now();
      last = 0;
      schedule();
    }, IDLE_AFTER);
  }
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === "touch" && !pointerIn) return;
    if (e.pointerType !== "touch") pointerIn = true;
    aim(e.clientX, e.clientY);
  };
  const onLeave = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    pointerIn = false;
    rest();
  };
  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== "touch") return;
    pointerIn = true;
    aim(e.clientX, e.clientY);
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerType !== "touch") return;
    pointerIn = false;
    rest();
  };
  // Gentle device tilt where the browser grants it without a prompt (Android); iOS needs a gesture-gated
  // permission request, which a decorative effect should not ask for — there the idle drift plays instead.
  const onTilt = (e: DeviceOrientationEvent) => {
    if (e.beta == null || e.gamma == null) return;
    if (Number.isNaN(tilt.b)) {
      tilt.b = e.beta;
      tilt.g = e.gamma;
    }
    tilt.b += (e.beta - tilt.b) * 0.01; // the neutral pose follows how the phone is held
    tilt.g += (e.gamma - tilt.g) * 0.01;
    tilt.x = clamp((e.gamma - tilt.g) / 16, -0.6, 0.6);
    tilt.y = clamp((tilt.b - e.beta) / 16, -0.4, 0.4);
  };
  const DOE = (window as Window & { DeviceOrientationEvent?: { requestPermission?: unknown } }).DeviceOrientationEvent;
  const useTilt = !still && coarse && !!DOE && typeof DOE.requestPermission !== "function";

  /* ── lifecycle ────────────────────────────────────────────────── */
  const io = new IntersectionObserver(
    (entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      if (visible) schedule();
      else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
        last = 0;
      }
    },
    { threshold: 0 },
  );
  const ro = new ResizeObserver(() => {
    if (resize()) draw(); // same task as the canvas resize, so no blank frame
  });
  // Moving the window to a screen with another pixel ratio resizes the backing store too.
  let dpr: MediaQueryList | null = null;
  const onDpr = () => {
    if (resize()) draw();
    watchDpr();
  };
  function watchDpr() {
    dpr?.removeEventListener("change", onDpr);
    dpr = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    dpr.addEventListener("change", onDpr);
  }
  const onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
    } else schedule();
  };
  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
    prog = null;
    tex = null;
    cancelAnimationFrame(raf);
    raf = 0;
    o.onDown();
  };
  const onRestored = () => {
    lost = false;
    ready = false;
    void init().then((ok) => {
      if (!ok) return;
      resize();
      draw();
      schedule();
    });
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  void init().then((ok) => {
    if (!ok || disposed) {
      if (!disposed) o.onDown();
      return;
    }
    resize();
    draw();
    ro.observe(stage);
    io.observe(stage);
    watchDpr();
    document.addEventListener("visibilitychange", onVisibility);
    if (!still) {
      zone.addEventListener("pointermove", onMove, { passive: true });
      zone.addEventListener("pointerleave", onLeave);
      stage.addEventListener("pointerdown", onDown, { passive: true });
      window.addEventListener("pointerup", onUp, { passive: true });
      window.addEventListener("pointercancel", onUp, { passive: true });
      if (useTilt) window.addEventListener("deviceorientation", onTilt, { passive: true });
    }
  });

  return () => {
    disposed = true;
    cancelAnimationFrame(raf);
    window.clearTimeout(idleTimer);
    io.disconnect();
    ro.disconnect();
    dpr?.removeEventListener("change", onDpr);
    document.removeEventListener("visibilitychange", onVisibility);
    zone.removeEventListener("pointermove", onMove);
    zone.removeEventListener("pointerleave", onLeave);
    stage.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    window.removeEventListener("deviceorientation", onTilt);
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onRestored);
    if (!lost) {
      if (tex) gl.deleteTexture(tex);
      if (prog) gl.deleteProgram(prog);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
    canvas.remove();
  };
}
