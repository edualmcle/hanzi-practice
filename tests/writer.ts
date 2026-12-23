// A simulated writer: turns reference strokes into plausible handwriting,
// so the checker can be measured on thousands of samples.
import { bbox, resample } from '../src/checker/geometry';
import type { Pt, Stroke } from '../src/checker/types';

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Hand { size: [number, number]; shift: number; slant: number; move: number; stretch: number; tilt: number; wobble: number }
export const TIDY: Hand = { size: [0.75, 1.05], shift: 0.05, slant: 0.05, move: 0.012, stretch: 0.05, tilt: 2.5, wobble: 0.005 };
export const CASUAL: Hand = { size: [0.6, 1.1], shift: 0.08, slant: 0.1, move: 0.022, stretch: 0.09, tilt: 4.5, wobble: 0.009 };
/** Hurried writing with uneven strokes. Appearance hints are fair here; structural ones are not. */
export const SLOPPY: Hand = { size: [0.4, 1.05], shift: 0.12, slant: 0.15, move: 0.035, stretch: 0.15, tilt: 7, wobble: 0.013 };

export function write(strokes: Stroke[], h: Hand, rand: () => number): Stroke[] {
  const g = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const s = h.size[0] + (h.size[1] - h.size[0]) * rand();
  const [ox, oy] = [(rand() * 2 - 1) * h.shift, (rand() * 2 - 1) * h.shift];
  const slope = -rand() * h.slant;
  return strokes.map((stroke) => {
    const b = bbox([stroke]);
    const c: Pt = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
    const [mx, my, k, a] = [g() * h.move, g() * h.move, 1 + g() * h.stretch, (g() * h.tilt * Math.PI) / 180];
    const [f1, f2, p1, p2] = [1 + rand() * 2, 1 + rand() * 2, rand() * 6, rand() * 6];
    const pts = resample(stroke, 48);
    // A pen rounds corners a little.
    const soft = pts.map((p, i) => (i && i < 47 ? ([(pts[i - 1][0] + p[0] + pts[i + 1][0]) / 3, (pts[i - 1][1] + p[1] + pts[i + 1][1]) / 3] as Pt) : p));
    return soft.map(([x, y], i) => {
      const [dx, dy] = [(x - c[0]) * k, (y - c[1]) * k];
      const X = c[0] + dx * Math.cos(a) - dy * Math.sin(a) + mx + h.wobble * Math.sin((f1 * i) / 8 + p1);
      const Y = c[1] + dx * Math.sin(a) + dy * Math.cos(a) + my + h.wobble * Math.sin((f2 * i) / 8 + p2);
      return [0.5 + (X - 0.5) * s + ox, 0.5 + (Y - 0.5) * s + oy + slope * (X - 0.5)] as Pt;
    });
  });
}
