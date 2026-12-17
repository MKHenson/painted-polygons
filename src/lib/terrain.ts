/** A low-poly heightfield seen in perspective, drawn on a 2D canvas. It can form from a flat wireframe and carry a pulse. */

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const smooth = (t: number) => t * t * (3 - 2 * t);
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
type RGB = [number, number, number];
const mix3 = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

function noise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = smooth(x - xi);
  const yf = smooth(y - yi);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
}

function ridged(x: number, y: number): number {
  let s = 0;
  let amp = 0.55;
  let f = 1;
  for (let o = 0; o < 4; o++) {
    const n = 1 - Math.abs(noise(x * f, y * f) * 2 - 1);
    s += n * n * amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return s;
}

/** Camera height above the ground and the focal length as a share of the canvas width. */
export const CAM = 1.05;
export const FOCAL = 0.62;

interface Palette {
  grass: RGB;
  forest: RGB;
  soil: RGB;
  rock: RGB;
  snow: RGB;
  fog: RGB;
  fogK: number;
  dim: number;
  wire: RGB;
  ground: RGB;
  edge?: string;
  flat?: boolean;
}

const PALETTES: Record<'night' | 'deep' | 'paper', Palette> = {
  night: { grass: [34, 52, 50], forest: [26, 40, 42], soil: [92, 74, 62], rock: [74, 68, 98], snow: [196, 204, 232], fog: [52, 40, 78], fogK: 0.6, dim: 1, wire: [63, 211, 255], ground: [10, 12, 22] },
  deep: { grass: [26, 36, 40], forest: [20, 28, 34], soil: [60, 50, 52], rock: [54, 48, 74], snow: [120, 124, 150], fog: [24, 20, 38], fogK: 0.5, dim: 0.8, wire: [63, 211, 255], ground: [10, 12, 22] },
  paper: { grass: [238, 229, 211], forest: [234, 224, 204], soil: [229, 215, 190], rock: [222, 207, 182], snow: [246, 240, 230], fog: [244, 236, 221], fogK: 0.8, dim: 1, wire: [107, 74, 47], ground: [244, 236, 221], edge: 'rgba(107,74,47,0.07)', flat: true },
};
export type PaletteName = keyof typeof PALETTES;

const LIGHT = (() => {
  const v = [-0.45, 0.75, 0.5];
  const n = Math.hypot(...v);
  return v.map((x) => x / n);
})();

/** A light source on the ground, such as the portal. `flash` is extra brightness from its bolts. */
export interface GroundLight {
  x: number;
  z: number;
  flash: number;
}

/** A ring that travels out from a point. Triangles under it rise a little and show their edges. */
export interface Pulse {
  x: number;
  z: number;
  radius: number;
  width: number;
  strength: number;
}

export interface DrawOptions {
  horizon: number;
  /** Forming time: 0 is a flat wireframe, 1.2 is fully formed. */
  T?: number;
  pal?: PaletteName;
  light?: GroundLight | null;
  pulses?: Pulse[];
  /** Focal length in pixels. Defaults to the canvas width times FOCAL. */
  focal?: number;
}

interface Vertex {
  x: number;
  z: number;
  h: number;
  delay: number;
}

interface Projected {
  sx: number;
  sy: number;
  x: number;
  y: number;
  z: number;
  p: number;
  w: number;
}

export interface WorldOptions {
  seed: number;
  cols?: number;
  rows?: number;
  near?: number;
  far?: number;
  amp?: number;
  base?: number;
  /** How many canvas widths the mesh spans at FOCAL. Columns scale with it to keep triangles the same size. */
  spread?: number;
  clearing?: { x: number; z: number; r: number } | null;
}

export class World {
  private readonly verts: Vertex[] = [];
  private readonly tris: [number, number, number][] = [];
  private readonly proj: Projected[];
  private readonly far: number;

  constructor({ seed, cols = 44, rows = 24, near = 1.15, far = 16, amp = 1.6, base = 0.18, spread = 1, clearing = null }: WorldOptions) {
    const r = rng(seed);
    cols = Math.round(cols * spread);
    this.far = far;
    for (let j = 0; j <= rows; j++) {
      const z0 = near * Math.pow(far / near, j / rows);
      for (let i = 0; i <= cols; i++) {
        const u = ((i / cols) * 2 - 1) * spread + (i > 0 && i < cols ? ((r() - 0.5) * 0.7 * spread) / cols : 0);
        const z = z0 * (1 + (j > 0 && j < rows ? (r() - 0.5) * 0.06 : 0));
        const x = u * z * 0.98;
        const farK = smooth(clamp((z - 3) / 9, 0, 1));
        let h = ridged(x * 0.3 + seed * 0.37, z * 0.3) * (base + amp * farK) + noise(x * 1.3, z * 1.3) * 0.1;
        if (clearing) {
          const d = Math.hypot(x - clearing.x, z - clearing.z);
          h *= lerp(0.08, 1, smooth(clamp((d - clearing.r) / (clearing.r * 1.6), 0, 1)));
        }
        const dist = Math.hypot(clamp(u, -1, 1) * 0.6, 1 - j / rows);
        this.verts.push({ x, z, h, delay: clamp(0.05 + dist * 0.55 + (r() - 0.5) * 0.12, 0, 0.8) });
      }
    }
    for (let j = rows - 1; j >= 0; j--) {
      for (let i = 0; i < cols; i++) {
        const a = j * (cols + 1) + i;
        const b = a + 1;
        const c = a + cols + 1;
        const d = c + 1;
        if ((i + j) % 2) this.tris.push([a, b, d], [a, d, c]);
        else this.tris.push([a, b, c], [b, d, c]);
      }
    }
    this.proj = this.verts.map(() => ({ sx: 0, sy: 0, x: 0, y: 0, z: 0, p: 0, w: 0 }));
  }

  /** The height of the vertex nearest to a ground point. */
  heightAt(x: number, z: number): number {
    let best = this.verts[0];
    let bd = Infinity;
    for (const v of this.verts) {
      const d = (v.x - x) ** 2 + (v.z - z) ** 2;
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best.h;
  }

  draw(g: CanvasRenderingContext2D, W: number, H: number, { horizon, T = 1.2, pal = 'night', light = null, pulses = [], focal }: DrawOptions) {
    const P = PALETTES[pal];
    const f = focal ?? W * FOCAL;
    const lw = Math.max(1, W / 1300);
    for (let k = 0; k < this.verts.length; k++) {
      const v = this.verts[k];
      const p = clamp((T - v.delay) / 0.32, 0, 1);
      let w = 0;
      for (const pulse of pulses) w += pulse.strength * Math.exp(-(((Math.hypot(v.x - pulse.x, v.z - pulse.z) - pulse.radius) / pulse.width) ** 2));
      w = Math.min(1, w);
      const y = v.h * easeOut(p) + w * 0.14;
      const o = this.proj[k];
      o.sx = W / 2 + (v.x * f) / v.z;
      o.sy = horizon + ((CAM - y) * f) / v.z;
      o.x = v.x;
      o.y = y;
      o.z = v.z;
      o.p = p;
      o.w = w;
    }
    for (const t of this.tris) {
      const A = this.proj[t[0]];
      const B = this.proj[t[1]];
      const C = this.proj[t[2]];
      if (A.sy > H + 40 && B.sy > H + 40 && C.sy > H + 40) continue;
      if ((A.sx < -40 && B.sx < -40 && C.sx < -40) || (A.sx > W + 40 && B.sx > W + 40 && C.sx > W + 40)) continue;
      const fill = smooth(clamp(((A.p + B.p + C.p) / 3 - 0.35) / 0.65, 0, 1));
      const far = clamp((A.z - 2) / (this.far - 2), 0, 1);
      let c = this.shade(A, B, C, far, P, light);
      g.beginPath();
      g.moveTo(A.sx, A.sy);
      g.lineTo(B.sx, B.sy);
      g.lineTo(C.sx, C.sy);
      g.closePath();
      if (fill < 1) {
        g.fillStyle = `rgb(${mix3(P.ground, c, fill).map(Math.round)})`;
        g.fill();
        g.strokeStyle = `rgba(${P.wire},${(1 - fill) * (0.3 + 0.5 * (1 - far))})`;
        g.lineWidth = lw;
        g.stroke();
        continue;
      }
      const w = (A.w + B.w + C.w) / 3;
      if (w > 0.02) c = mix3(c, P.ground, w * 0.35).map(Math.round) as RGB;
      g.fillStyle = `rgb(${c})`;
      g.fill();
      if (w > 0.02) {
        g.strokeStyle = `rgba(${P.wire},${Math.min(0.85, w * 0.9)})`;
        g.lineWidth = lw * 1.2;
      } else {
        g.strokeStyle = P.edge ?? `rgb(${c})`;
        g.lineWidth = P.edge ? lw : 0.6;
      }
      g.stroke();
    }
  }

  private shade(A: Projected, B: Projected, C: Projected, far: number, P: Palette, light: GroundLight | null): RGB {
    const ab = [B.x - A.x, B.y - A.y, B.z - A.z];
    const ac = [C.x - A.x, C.y - A.y, C.z - A.z];
    let n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    const len = Math.hypot(...n) || 1;
    n = n.map((v) => v / len);
    if (n[1] < 0) n = n.map((v) => -v);
    const h = (A.y + B.y + C.y) / 3;
    const slope = 1 - n[1];
    let base = h < 0.3 ? mix3(P.grass, P.forest, clamp(slope * 2, 0, 1)) : mix3(P.soil, P.rock, clamp((h - 0.3) * 1.4 + slope, 0, 1));
    if (h > 1.3 && slope < 0.5) base = mix3(base, P.snow, clamp((h - 1.3) * 1.8, 0, 1));
    const d = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
    const lit = P.flat ? 0.92 + 0.1 * d : (0.32 + 1.05 * d) * P.dim;
    let c: RGB = [base[0] * lit, base[1] * lit, base[2] * lit];
    if (light) {
      const cx = (A.x + B.x + C.x) / 3;
      const cz = (A.z + B.z + C.z) / 3;
      const dd = Math.hypot(cx - light.x, cz - light.z);
      const k = (((0.9 + light.flash * 1.6) * 1.4) / (1 + dd * dd * 1.1)) * (0.4 + 0.6 * Math.max(0, n[1])) * 0.55;
      c = [c[0] + 115 * k, c[1] + 179 * k, c[2] + 255 * k];
    }
    return mix3(c, P.fog, far * P.fogK).map((v) => Math.round(clamp(v, 0, 255))) as RGB;
  }
}

/** Matches a canvas's backing store to its CSS size, capped at 2x. Returns the size in device pixels. */
export function fit(canvas: HTMLCanvasElement): [number, number] {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const b = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(b.width * dpr));
  const h = Math.max(1, Math.round(b.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return [w, h];
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Scatters small stars between two heights. The same seed gives the same sky. */
export function drawStars(g: CanvasRenderingContext2D, W: number, top: number, bottom: number, seed: number) {
  const r = rng(seed);
  const count = Math.round((W * (bottom - top)) / 2600);
  const k = Math.max(1, W / 1400);
  g.fillStyle = '#e8ecff';
  for (let i = 0; i < count; i++) {
    const x = r() * W;
    const y = top + Math.pow(r(), 1.4) * (bottom - top);
    const s = (r() * 1.4 + 0.5) * k;
    g.globalAlpha = 0.25 + r() * 0.6;
    g.fillRect(x, y, s, s);
  }
  g.globalAlpha = 1;
}

/** Forms a short strip of terrain once, then leaves it still. Used by the page bands and the footer. */
export function formStrip(canvas: HTMLCanvasElement, world: World, opts: { horizon: (H: number, W: number) => number; pal: PaletteName; ms: number; stars?: number }) {
  const t0 = performance.now();
  const step = (now: number) => {
    const [W, H] = fit(canvas);
    const g = canvas.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, W, H);
    const T = reducedMotion() || opts.ms === 0 ? 1.2 : ((now - t0) / opts.ms) * 1.2;
    const horizon = opts.horizon(H, W);
    if (opts.stars !== undefined) drawStars(g, W, 0, horizon, opts.stars);
    world.draw(g, W, H, { horizon, T: Math.min(T, 1.2), pal: opts.pal });
    if (T < 1.2) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
