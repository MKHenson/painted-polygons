/** The time portal on the home page: a sphere with another world inside, a light ring, and bolts. Timings follow rewild's PortalArcs. */

const between = ([a, b]: [number, number]) => a + Math.random() * (b - a);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

type Point = [number, number];

interface Arc {
  age: number;
  life: number;
  ang: number;
  reach: number;
  bend: number;
  branch: number;
  pts?: Point[];
  br?: Point[];
}

const MAX_ARCS = 6;
const BURST_EVERY: [number, number] = [0.15, 1.1];
const BURST_SIZE = 3;
const ARC_LIFE: [number, number] = [0.1, 0.3];
const ARC_REACH: [number, number] = [0.4, 1.4];
const ARC_JAGGED = 0.18;
const CRACKLE_EVERY = 1 / 30;

export class Arcs {
  list: Arc[] = [];
  flash = 0;
  private next = between(BURST_EVERY);
  private crackle = 0;

  update(dt: number, R: number) {
    this.next -= dt;
    if (this.next <= 0) {
      const n = 1 + Math.floor(Math.random() * BURST_SIZE);
      for (let i = 0; i < n && this.list.length < MAX_ARCS; i++) {
        this.list.push({ age: 0, life: between(ARC_LIFE), ang: Math.random() * Math.PI * 2, reach: between(ARC_REACH), bend: Math.random() - 0.5, branch: (Math.random() - 0.5) * 1.4 });
      }
      this.next = between(BURST_EVERY);
    }
    this.crackle += dt;
    const rejitter = this.crackle >= CRACKLE_EVERY;
    if (rejitter) this.crackle = 0;
    this.flash = 0;
    this.list = this.list.filter((a) => (a.age += dt) < a.life);
    for (const a of this.list) {
      if (rejitter || !a.pts) this.build(a, R);
      this.flash += 1 - a.age / a.life;
    }
  }

  private build(a: Arc, R: number) {
    const sx = Math.cos(a.ang) * R * 0.97;
    const sy = Math.sin(a.ang) * R * 0.97;
    const ea = a.ang + a.bend * 0.5;
    const ed = R * (1 + a.reach);
    const ex = Math.cos(ea) * ed;
    const ey = Math.sin(ea) * ed;
    const path = (x0: number, y0: number, x1: number, y1: number, n: number): Point[] => {
      const len = Math.hypot(x1 - x0, y1 - y0);
      const nx = -(y1 - y0) / len;
      const ny = (x1 - x0) / len;
      const pts: Point[] = [];
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const j = (Math.random() - 0.5) * 2 * ARC_JAGGED * len * Math.sin(Math.PI * t);
        pts.push([lerp(x0, x1, t) + nx * j, lerp(y0, y1, t) + ny * j]);
      }
      return pts;
    };
    a.pts = path(sx, sy, ex, ey, 14);
    const [bx, by] = a.pts[5];
    const L = Math.hypot(ex - sx, ey - sy) * 0.45;
    const ang = Math.atan2(ey - sy, ex - sx) + a.branch;
    a.br = path(bx, by, bx + Math.cos(ang) * L, by + Math.sin(ang) * L, 6);
  }
}

export function drawPortal(g: CanvasRenderingContext2D, cx: number, cy: number, R: number, now: number, arcs: Arcs, inner: HTMLImageElement, alpha: number) {
  if (alpha <= 0) return;
  const flash = Math.min(1.5, arcs.flash);
  g.save();
  g.globalAlpha = alpha;

  g.save();
  g.translate(cx, cy + R * 0.96);
  g.scale(1, 0.2);
  let gr = g.createRadialGradient(0, 0, 0, 0, 0, R * 2);
  gr.addColorStop(0, `rgba(115,179,255,${0.5 + 0.3 * flash})`);
  gr.addColorStop(1, 'rgba(115,179,255,0)');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(0, 0, R * 2, 0, Math.PI * 2);
  g.fill();
  g.restore();

  g.globalCompositeOperation = 'lighter';
  gr = g.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 2.3);
  gr.addColorStop(0, `rgba(115,179,255,${0.32 + 0.25 * flash})`);
  gr.addColorStop(1, 'rgba(115,179,255,0)');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(cx, cy, R * 2.3, 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = 'source-over';

  g.save();
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.clip();
  if (inner.complete && inner.naturalWidth) {
    const ih = R * 2.3;
    const iw = (ih * inner.naturalWidth) / inner.naturalHeight;
    const pan = Math.sin(now * 0.00015) * R * 0.35;
    g.drawImage(inner, cx - iw / 2 + pan, cy - ih * 0.52, iw, ih);
  } else {
    g.fillStyle = '#6d7f8a';
    g.fillRect(cx - R, cy - R, R * 2, R * 2);
  }
  gr = g.createRadialGradient(cx - R * 0.25, cy - R * 0.3, R * 0.1, cx, cy, R);
  gr.addColorStop(0, 'rgba(255,255,255,0.12)');
  gr.addColorStop(0.62, 'rgba(115,179,255,0.05)');
  gr.addColorStop(0.9, 'rgba(20,40,90,0.45)');
  gr.addColorStop(1, 'rgba(160,210,255,0.35)');
  g.fillStyle = gr;
  g.fillRect(cx - R, cy - R, R * 2, R * 2);
  g.restore();

  // A soft rim: light builds up towards the sphere's edge and falls away outside it, with no hard line.
  g.globalCompositeOperation = 'lighter';
  const rimIn = R * 0.7;
  const rimOut = R * 1.7;
  const at = (r: number) => (r - rimIn) / (rimOut - rimIn);
  gr = g.createRadialGradient(cx, cy, rimIn, cx, cy, rimOut);
  gr.addColorStop(0, 'rgba(115,179,255,0)');
  gr.addColorStop(at(R * 0.9), `rgba(140,195,255,${0.18 + 0.1 * flash})`);
  gr.addColorStop(at(R), `rgba(205,232,255,${0.5 + 0.25 * flash})`);
  gr.addColorStop(at(R * 1.12), `rgba(115,179,255,${0.22 + 0.15 * flash})`);
  gr.addColorStop(1, 'rgba(115,179,255,0)');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(cx, cy, rimOut, 0, Math.PI * 2);
  g.fill();
  g.shadowColor = 'rgba(115,179,255,1)';

  for (const a of arcs.list) {
    const b = 1 - a.age / a.life;
    for (const pts of [a.pts, a.br]) {
      if (!pts) continue;
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(cx + x, cy + y) : g.moveTo(cx + x, cy + y)));
      g.shadowBlur = R * 0.18;
      g.lineWidth = Math.max(1.5, R * 0.025) * (pts === a.br ? 0.6 : 1);
      g.strokeStyle = `rgba(150,200,255,${b})`;
      g.stroke();
      g.shadowBlur = 0;
      g.lineWidth *= 0.4;
      g.strokeStyle = `rgba(255,255,255,${b})`;
      g.stroke();
    }
  }
  g.restore();
}
