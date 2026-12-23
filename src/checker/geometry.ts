import type { Pt, Stroke } from './types';

export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function length(s: Stroke): number {
  let l = 0;
  for (let i = 1; i < s.length; i++) l += dist(s[i], s[i - 1]);
  return l;
}

/** n points evenly spaced along the stroke. */
export function resample(s: Stroke, n: number): Stroke {
  const total = length(s);
  if (s.length < 2 || total < 1e-9) return Array.from({ length: n }, () => [...(s[0] ?? [0, 0])] as Pt);
  const out: Stroke = [[...s[0]]];
  let i = 1;
  let walked = 0;
  for (let k = 1; k < n; k++) {
    const target = (total * k) / (n - 1);
    while (i < s.length - 1 && walked + dist(s[i], s[i - 1]) < target) walked += dist(s[i], s[i - 1]), i++;
    const seg = dist(s[i], s[i - 1]) || 1e-9;
    const t = clamp((target - walked) / seg, 0, 1);
    out.push([s[i - 1][0] + (s[i][0] - s[i - 1][0]) * t, s[i - 1][1] + (s[i][1] - s[i - 1][1]) * t]);
  }
  return out;
}

export function centroid(s: Stroke): Pt {
  let x = 0;
  let y = 0;
  for (const p of s) (x += p[0]), (y += p[1]);
  return [x / s.length, y / s.length];
}

export interface Box { x0: number; y0: number; x1: number; y1: number }
export function bbox(strokes: Stroke[]): Box {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const s of strokes) for (const [x, y] of s) {
    b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x);
    b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
  }
  return b;
}

/** Ramer-Douglas-Peucker: keeps only the points that define the stroke's form. */
export function simplify(s: Stroke, eps: number): Stroke {
  if (s.length < 3) return s;
  const [a, b] = [s[0], s[s.length - 1]];
  const len = dist(a, b);
  let worst = 0;
  let at = 0;
  for (let i = 1; i < s.length - 1; i++) {
    const p = s[i];
    const d = len < 1e-9 ? dist(p, a) : Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / len;
    if (d > worst) (worst = d), (at = i);
  }
  if (worst <= eps) return [a, b];
  return [...simplify(s.slice(0, at + 1), eps).slice(0, -1), ...simplify(s.slice(at), eps)];
}

/** Direction in degrees with y down: 0 right, 90 down, 180 left, -90 up. */
export const angle = (a: Pt, b: Pt) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
export const turn = (a: number, b: number) => Math.abs(((b - a + 540) % 360) - 180);

/** Uniform scale, move, and a little slant: what counts as "just her handwriting". */
export interface Fit { s: number; x: number; y: number; kx: number; ky: number }
export const IDENTITY: Fit = { s: 1, x: 0, y: 0, kx: 0, ky: 0 };
export const apply = (f: Fit, s: Stroke): Stroke =>
  s.map(([x, y]) => [f.s * x + f.x + f.kx * (y - 0.5), f.s * y + f.y + f.ky * (x - 0.5)]);

/** Maps a reference point back onto the page as she wrote it. */
export function unapply(f: Fit, s: Stroke): Stroke {
  const det = f.s * f.s - f.kx * f.ky;
  return s.map(([u, v]) => {
    const a = u - f.x + f.kx * 0.5;
    const b = v - f.y + f.ky * 0.5;
    return [(f.s * a - f.kx * b) / det, (f.s * b - f.ky * a) / det];
  });
}

const MAX_SLANT = 0.17;

/** Least-squares fit of `from` onto `to`; `prior` pulls it towards "no change". */
export function fit(from: Stroke[], to: Stroke[], prior: number): Fit {
  const p: Pt[] = [];
  const q: Pt[] = [];
  const w: number[] = [];
  from.forEach((s, i) => s.forEach((pt, k) => (p.push(pt), q.push(to[i][k]), w.push(1 / s.length))));
  if (prior > 0) for (const c of [[0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]] as Pt[]) p.push(c), q.push(c), w.push(prior / 4);
  let W = 0, px = 0, py = 0, qx = 0, qy = 0;
  p.forEach((a, i) => { W += w[i]; px += w[i] * a[0]; py += w[i] * a[1]; qx += w[i] * q[i][0]; qy += w[i] * q[i][1]; });
  if (!W) return IDENTITY;
  px /= W; py /= W; qx /= W; qy /= W;
  let num = 0, den = 0, xx = 1e-3, yy = 1e-3;
  p.forEach((a, i) => {
    const [dx, dy] = [a[0] - px, a[1] - py];
    num += w[i] * (dx * (q[i][0] - qx) + dy * (q[i][1] - qy));
    den += w[i] * (dx * dx + dy * dy);
    xx += w[i] * dx * dx; yy += w[i] * dy * dy;
  });
  const s = clamp(den > 1e-6 ? num / den : 1, 0.55, 3);
  let ax = 0, ay = 0;
  p.forEach((a, i) => {
    const [dx, dy] = [a[0] - px, a[1] - py];
    ay += w[i] * dx * (q[i][1] - qy - s * dy);
    ax += w[i] * dy * (q[i][0] - qx - s * dx);
  });
  const kx = clamp(ax / yy, -MAX_SLANT, MAX_SLANT);
  const ky = clamp(ay / xx, -MAX_SLANT, MAX_SLANT);
  return { s, kx, ky, x: qx - s * px - kx * (py - 0.5), y: qy - s * py - ky * (px - 0.5) };
}

/**
 * Cheapest one-to-one pairing of rows with columns (Hungarian algorithm).
 * Returns the column for each row; the matrix must be square.
 */
export function assign(cost: number[][]): number[] {
  const n = cost.length;
  const u = new Array(n + 1).fill(0);
  const v = new Array(n + 1).fill(0);
  const p = new Array(n + 1).fill(0);
  const way = new Array(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const min = new Array(n + 1).fill(Infinity);
    const used = new Array(n + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= n; j++) if (!used[j]) {
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < min[j]) (min[j] = cur), (way[j] = j0);
        if (min[j] < delta) (delta = min[j]), (j1 = j);
      }
      for (let j = 0; j <= n; j++) if (used[j]) (u[p[j]] += delta), (v[j] -= delta); else min[j] -= delta;
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const out = new Array(n).fill(-1);
  for (let j = 1; j <= n; j++) out[p[j] - 1] = j - 1;
  return out;
}
