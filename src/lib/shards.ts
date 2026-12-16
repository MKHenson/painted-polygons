export const PALETTE = ['#1d1a17', '#3b2c20', '#6b4a2f', '#a8743f', '#d9a35b', '#e8c690', '#f3e3c3'];

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function random(seed: string): () => number {
  let a = hash(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ShardOptions {
  seed: string;
  cols: number;
  rows: number;
  width: number;
  height: number;
  palette?: string[];
}

/** A jittered grid split into triangles, each filled from the palette: the site's low-poly paint texture. */
export function shards({ seed, cols, rows, width, height, palette = PALETTE }: ShardOptions): string {
  const rand = random(seed);
  const cw = width / cols;
  const ch = height / rows;
  const points: [number, number][][] = [];
  for (let y = 0; y <= rows; y++) {
    const row: [number, number][] = [];
    for (let x = 0; x <= cols; x++) {
      const jx = x > 0 && x < cols ? (rand() - 0.5) * cw * 0.8 : 0;
      const jy = y > 0 && y < rows ? (rand() - 0.5) * ch * 0.8 : 0;
      row.push([+(x * cw + jx).toFixed(1), +(y * ch + jy).toFixed(1)]);
    }
    points.push(row);
  }

  const polys: string[] = [];
  const tri = (a: [number, number], b: [number, number], c: [number, number]) => {
    const fill = palette[Math.floor(rand() * palette.length)];
    const opacity = (0.75 + rand() * 0.25).toFixed(2);
    polys.push(`<polygon points="${a} ${b} ${c}" fill="${fill}" fill-opacity="${opacity}"/>`);
  };
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const p00 = points[y][x];
      const p10 = points[y][x + 1];
      const p01 = points[y + 1][x];
      const p11 = points[y + 1][x + 1];
      if (rand() < 0.5) {
        tri(p00, p10, p11);
        tri(p00, p11, p01);
      } else {
        tri(p00, p10, p01);
        tri(p10, p11, p01);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">${polys.join('')}</svg>`;
}

export function shardsUrl(options: ShardOptions): string {
  return `url("data:image/svg+xml,${encodeURIComponent(shards(options))}")`;
}
