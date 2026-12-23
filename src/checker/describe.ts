// Turns reference strokes into words a learner can find on the page.
import { angle, bbox, dist, length, resample, simplify, turn } from './geometry';
import type { Pt, RefChar, Stroke } from './types';

/** Converts a hanzi-writer-data centre line (1024 grid, y up) and trims brush artefacts. */
export function cleanMedian(m: number[][]): Stroke {
  let s: Stroke = m.map(([x, y]) => [x / 1024, (900 - y) / 1024] as Pt);
  const total = length(s);
  // The brush often enters with a small sideways blob that nobody writes with a pen.
  for (let i = 0; i < 3 && s.length > 2; i++) {
    const seg = dist(s[0], s[1]);
    const ahead = resample(s.slice(1), 8);
    if (seg < Math.min(0.075, total * 0.25) && turn(angle(s[0], s[1]), angle(ahead[0], ahead[2])) > 35) s = s.slice(1);
    else break;
  }
  while (s.length > 2 && dist(s[s.length - 1], s[s.length - 2]) < 0.018) s = [...s.slice(0, -2), s[s.length - 1]];
  return s;
}

interface Leg { a: number; len: number }

/** Straight-ish parts of a stroke; gentle curves stay in one leg. */
export function legs(s: Stroke): Leg[] {
  const pts = simplify(resample(s, 40), Math.max(0.012, length(s) * 0.035));
  const out: Leg[] = [];
  let start = pts[0];
  for (let i = 1; i < pts.length; i++) {
    const here = angle(pts[i - 1], pts[i]);
    if (i < pts.length - 1 && turn(here, angle(pts[i], pts[i + 1])) < 48) continue;
    out.push({ a: angle(start, pts[i]), len: dist(start, pts[i]) });
    start = pts[i];
  }
  return out;
}

export function hasHook(s: Stroke): boolean {
  const l = legs(s);
  if (l.length < 2) return false;
  const [prev, last] = [l[l.length - 2], l[l.length - 1]];
  const total = l.reduce((t, x) => t + x.len, 0);
  // Hooks flick up or to the left; a short final downstroke is a corner instead.
  return last.len < total * 0.34 && last.len < 0.2 && turn(prev.a, last.a) > 62 && !(last.a > 20 && last.a < 125) && !(last.a >= -20 && last.a <= 20);
}

export type Kind = 'horizontal' | 'vertical' | 'left-falling' | 'right-falling' | 'rising' | 'dot' | 'turning';

export function kind(s: Stroke): Kind {
  const l = legs(s);
  const hook = hasHook(s);
  if (l.length - (hook ? 1 : 0) > 1) return 'turning';
  const a = hook ? l[0].a : angle(s[0], s[s.length - 1]);
  const len = length(s);
  if (len < 0.19 && a > 15 && a < 165 && !hook) return 'dot';
  if (a > -22 && a <= 20) return 'horizontal';
  if (a > 20 && a <= 72) return 'right-falling';
  if (a > 72 && a <= 104) return 'vertical';
  if (a >= -80 && a <= -22) return 'rising';
  return 'left-falling';
}

/** Where a stroke should be heading, in plain words. */
export function directionWords(s: Stroke): string {
  const l = legs(s);
  if (l.length > 1) {
    const [x, y] = [s[0][0], s[0][1]];
    const e = s[s.length - 1];
    if (Math.abs(e[1] - y) >= Math.abs(e[0] - x)) return e[1] > y ? 'starting from the top' : 'starting from the bottom';
    return e[0] > x ? 'starting from the left' : 'starting from the right';
  }
  const a = angle(s[0], s[s.length - 1]);
  if (a > -22 && a <= 22) return 'from left to right';
  if (a > 22 && a <= 68) return 'from the top left down to the right';
  if (a > 68 && a <= 112) return 'from top to bottom';
  if (a > 112 && a <= 170) return 'from the top right down to the left';
  if (a >= -80 && a <= -22) return 'from the bottom left up to the right';
  return a > 0 || a < -150 ? 'from right to left' : 'from bottom to top';
}

const NAMES: Record<Kind, string> = {
  horizontal: 'horizontal stroke', vertical: 'vertical stroke',
  'left-falling': 'left-falling stroke', 'right-falling': 'right-falling stroke',
  rising: 'rising stroke', dot: 'dot', turning: 'bent stroke',
};
const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
export const ordinal = (i: number) => ORD[i] ?? `${i + 1}th`;

function place(box: ReturnType<typeof bbox>, all: ReturnType<typeof bbox>): string {
  const fx = ((box.x0 + box.x1) / 2 - all.x0) / Math.max(0.05, all.x1 - all.x0);
  const fy = ((box.y0 + box.y1) / 2 - all.y0) / Math.max(0.05, all.y1 - all.y0);
  const v = fy < 0.36 ? 'top' : fy > 0.64 ? 'bottom' : '';
  const h = fx < 0.36 ? 'left' : fx > 0.64 ? 'right' : '';
  if (v && h) return `at the ${v} ${h}`;
  if (v) return `at the ${v}`;
  if (h) return `on the ${h}`;
  return 'in the middle';
}

/** Shortest description that picks out exactly one stroke, for example "the dot at the top right". */
export function describe(ref: RefChar, i: number): string {
  const kinds = ref.strokes.map(kind);
  const k = kinds[i];
  const name = NAMES[k];
  const same = kinds.map((x, j) => (x === k ? j : -1)).filter((j) => j >= 0);
  if (same.length === 1) return `the ${name}`;
  const boxes = ref.strokes.map((s) => bbox([s]));
  if (same.length <= 3 && (k === 'horizontal' || k === 'vertical')) {
    const axis = k === 'horizontal' ? 1 : 0;
    const mid = (j: number) => (axis ? (boxes[j].y0 + boxes[j].y1) / 2 : (boxes[j].x0 + boxes[j].x1) / 2);
    const sorted = [...same].sort((a, b) => mid(a) - mid(b));
    const gaps = sorted.slice(1).map((j, n) => mid(j) - mid(sorted[n]));
    if (Math.min(...gaps) > 0.06) {
      const words = axis ? ['top', 'middle', 'bottom'] : ['left', 'middle', 'right'];
      const at = sorted.indexOf(i);
      return `the ${at === 0 ? words[0] : at === sorted.length - 1 ? words[2] : words[1]} ${name}`;
    }
  }
  const all = bbox(ref.strokes);
  const where = place(boxes[i], all);
  if (same.filter((j) => place(boxes[j], all) === where).length === 1) return `the ${name} ${where}`;
  return `the ${ordinal(i)} stroke (${name} ${where})`;
}

/** Splits a character into the radical and the rest, when they sit clearly apart. */
export function parts(ref: RefChar): { idx: number[]; name: string }[] {
  const rad = ref.radical;
  if (!rad || rad.length < 2 || ref.strokes.length - rad.length < 2) return [];
  const rest = ref.strokes.map((_, i) => i).filter((i) => !rad.includes(i));
  const [a, b] = [rad, rest].map((g) => bbox(g.map((i) => ref.strokes[i])));
  const overlap = (p0: number, p1: number, q0: number, q1: number) => Math.max(0, Math.min(p1, q1) - Math.max(p0, q0)) / Math.min(p1 - p0, q1 - q0);
  if (overlap(a.x0, a.x1, b.x0, b.x1) < 0.3) {
    const radLeft = a.x0 < b.x0;
    return [{ idx: rad, name: radLeft ? 'left part' : 'right part' }, { idx: rest, name: radLeft ? 'right part' : 'left part' }];
  }
  if (overlap(a.y0, a.y1, b.y0, b.y1) < 0.3) {
    const radTop = a.y0 < b.y0;
    return [{ idx: rad, name: radTop ? 'top part' : 'bottom part' }, { idx: rest, name: radTop ? 'bottom part' : 'top part' }];
  }
  return [];
}
