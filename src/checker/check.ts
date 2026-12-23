// Compares what she wrote with the reference strokes and turns differences into hints.
import { MAX_HINTS, THRESHOLDS, type Strictness, type Thresholds } from './config';
import { contrast } from './contrasts';
import { describe, directionWords, hasHook, kind, legs, parts } from './describe';
import { IDENTITY, angle, apply, assign, bbox, centroid, dist, fit, length, resample, turn, type Fit } from './geometry';
import { isStructural, type Hint, type Pt, type RefChar, type Stroke } from './types';

const N = 20;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

interface Cost { c: number; reversed: boolean; shape: number }

/** How badly stroke `u` (already moved into place) matches reference `r`. Both have N points. */
function compare(u: Stroke, r: Stroke): Cost {
  const lu = length(u);
  const lr = length(r);
  const cu = centroid(u);
  const cr = centroid(r);
  const k = Math.min(1.6, Math.max(0.6, lr / Math.max(lu, 0.02)));
  const run = (rev: boolean) => {
    let pos = 0;
    let shape = 0;
    for (let i = 0; i < N; i++) {
      const p = u[rev ? N - 1 - i : i];
      pos += dist(p, r[i]);
      shape += dist([(p[0] - cu[0]) * k + cr[0], (p[1] - cu[1]) * k + cr[1]], r[i]);
    }
    return { pos: pos / N, shape: shape / N };
  };
  const f = run(false);
  const b = run(true);
  const lengthGap = 0.05 * Math.min(1.5, Math.abs(Math.log(Math.max(lu, 0.02) / Math.max(lr, 0.02))));
  const cf = 0.55 * f.pos + 0.45 * f.shape + lengthGap;
  const cb = 0.55 * b.pos + 0.45 * b.shape + lengthGap;
  // Tiny strokes have no reliable direction, so those need a much clearer signal.
  const margin = lr < 0.12 ? 0.03 : 0.02;
  return cb + margin < cf ? { c: cb + 0.004, reversed: true, shape: b.shape } : { c: cf, reversed: false, shape: f.shape };
}

const join = (a: Stroke, b: Stroke): Stroke => resample([...a, ...b], N);
const orient = (s: Stroke, rev: boolean) => (rev ? [...s].reverse() : s);

interface Pair { u: number; r: number; cost: Cost }
interface Match { fit: Fit; pairs: Pair[]; extra: number[]; missing: number[]; total: number }

function pairUp(user: Stroke[], ref: Stroke[], f: Fit, t: Thresholds) {
  const moved = user.map((s) => apply(f, s));
  const n = user.length + ref.length;
  const costs = moved.map((u) => ref.map((r) => compare(u, r)));
  const none = t.match;
  const m: number[][] = [];
  for (let i = 0; i < n; i++) {
    m.push([]);
    for (let j = 0; j < n; j++) {
      if (i < user.length && j < ref.length) m[i].push(costs[i][j].c < none * 1.5 ? costs[i][j].c + 0.0015 * Math.abs(i - j) : 9);
      else if (i < user.length || j < ref.length) m[i].push(none * 0.75);
      else m[i].push(0);
    }
  }
  const col = assign(m);
  const pairs: Pair[] = [];
  let total = 0;
  for (let i = 0; i < user.length; i++) if (col[i] < ref.length) pairs.push({ u: i, r: col[i], cost: costs[i][col[i]] });
  for (let i = 0; i < n; i++) total += m[i][col[i]];
  const usedR = new Set(pairs.map((p) => p.r));
  const usedU = new Set(pairs.map((p) => p.u));
  return {
    pairs, total,
    extra: user.map((_, i) => i).filter((i) => !usedU.has(i)),
    missing: ref.map((_, i) => i).filter((i) => !usedR.has(i)),
  };
}

function boxFit(user: Stroke[], ref: Stroke[]): Fit {
  const a = bbox(user);
  const b = bbox(ref);
  const s = Math.min(3, Math.max(0.55, Math.max(b.x1 - b.x0, b.y1 - b.y0) / Math.max(0.05, Math.max(a.x1 - a.x0, a.y1 - a.y0))));
  return { ...IDENTITY, s, x: (b.x0 + b.x1) / 2 - (s * (a.x0 + a.x1)) / 2, y: (b.y0 + b.y1) / 2 - (s * (a.y0 + a.y1)) / 2 };
}

/** Finds the size, placement and pairing that explain her writing best. */
export function match(user: Stroke[], ref: Stroke[], t: Thresholds): Match {
  const starts = [boxFit(user, ref), IDENTITY];
  const k = Math.min(user.length, ref.length);
  if (k > 1) starts.push(fit(user.slice(0, k), ref.slice(0, k), 0.3));
  let best: Match | null = null;
  for (let f of starts) {
    for (let round = 0; round < 3; round++) {
      const p = pairUp(user, ref, f, t);
      if (!best || p.total < best.total - 1e-6) best = { fit: f, ...p };
      if (!p.pairs.length) break;
      f = fit(p.pairs.map((x) => orient(user[x.u], x.cost.reversed)), p.pairs.map((x) => ref[x.r]), 0.35);
    }
  }
  return best!;
}

const prepRef = (ref: RefChar) => ref.strokes.map((s) => resample(s, N));

export interface CheckOptions {
  strictness: Strictness;
  /** Characters easily confused with this one. */
  lookalikes?: RefChar[];
}

export interface CheckResult {
  ok: boolean;
  /** At most two, most important first. */
  hints: Hint[];
  /** Everything noticed, for progress statistics. */
  all: Hint[];
  praise: string;
  /** Reference stroke paired with each of her strokes, or -1. */
  pairing: number[];
  missing: number[];
  /** Reference strokes moved to where she is writing. */
  placed: (refIndex: number) => Stroke;
}

const LINES = ['horizontal', 'vertical'];

export function checkCharacter(ref: RefChar, input: Stroke[], opt: CheckOptions): CheckResult {
  const t = THRESHOLDS[opt.strictness];
  const user = input.map((s) => resample(s, N));
  const R = prepRef(ref);
  const m = match(user, R, t);
  const moved = user.map((s) => apply(m.fit, s));
  const inv = m.fit.s * m.fit.s - m.fit.kx * m.fit.ky;
  const placed = (i: number): Stroke =>
    ref.strokes[i].map(([u, v]) => {
      const a = u - m.fit.x + m.fit.kx * 0.5;
      const b = v - m.fit.y + m.fit.ky * 0.5;
      return [(m.fit.s * a - m.fit.kx * b) / inv, (m.fit.s * b - m.fit.ky * a) / inv];
    });
  const pairing = user.map((_, i) => m.pairs.find((p) => p.u === i)?.r ?? -1);
  const of = (r: number) => m.pairs.find((p) => p.r === r);
  const all: Hint[] = [];
  const add = (h: Hint) => all.push(h);
  const name = (i: number) => describe(ref, i);

  let { extra, missing } = m;

  // Two reference strokes written as one, or one written as two.
  for (const r of [...missing]) for (const a of [r - 1, r + 1]) {
    const p = of(a);
    if (!p || !missing.includes(r)) continue;
    const [first, second] = a < r ? [a, r] : [r, a];
    const both = compare(moved[p.u], join(R[first], R[second]));
    if (!both.reversed && both.c < t.match * 0.62 && both.c < p.cost.c - 0.015) {
      missing = missing.filter((x) => x !== r);
      add({ kind: 'joined', user: [p.u], ref: [first, second], weight: 88, text: `Lift the pen here: ${name(first)} and ${name(second)} are two separate strokes.` });
    }
  }
  for (const u of [...extra]) for (const v of [u - 1, u + 1]) {
    const p = m.pairs.find((x) => x.u === v);
    if (!p || !extra.includes(u)) continue;
    const [first, second] = v < u ? [v, u] : [u, v];
    if (dist(moved[first][N - 1], moved[second][0]) > 0.14) continue;
    const both = compare(join(moved[first], moved[second]), R[p.r]);
    if (!both.reversed && both.c < t.match * 0.62 && both.c < p.cost.c - 0.012) {
      extra = extra.filter((x) => x !== u);
      add({ kind: 'split', user: [first, second], ref: [p.r], weight: 86, text: `Write ${name(p.r)} in one movement, without lifting the pen.` });
    }
  }

  const avg = m.pairs.length ? m.pairs.reduce((s, p) => s + p.cost.c, 0) / m.pairs.length : 1;
  const matched = m.pairs.length / ref.strokes.length;
  const lost = (matched < 0.5 && ref.strokes.length > 1 && !all.length) || !m.pairs.length || avg > t.match * 0.85;

  if (lost) {
    const n = ref.strokes.length;
    const text = user.length !== n
      ? `This is hard to match with the character. It has ${n} stroke${n > 1 ? 's' : ''}, and you wrote ${user.length}. Watch it once, then try again.`
      : 'This is hard to match with the character. Watch it once, then try again stroke by stroke.';
    const h: Hint = { kind: 'general', user: [], ref: [], weight: 100, text };
    return { ok: false, hints: [h], all: [h], praise: '', pairing, missing: m.missing, placed };
  }

  if (missing.length === 1) add({ kind: 'missing', user: [], ref: missing, weight: 95, text: `One stroke is missing: ${name(missing[0])}.` });
  else if (missing.length > 1) add({ kind: 'missing', user: [], ref: missing, weight: 95, text: `${cap(['', '', 'two', 'three', 'four', 'five'][missing.length] ?? String(missing.length))} strokes are missing. The first is ${name(missing[0])}.` });
  if (extra.length) add({ kind: 'extra', user: extra, ref: [], weight: 90, text: extra.length === 1 ? 'There is one stroke too many: the highlighted one.' : `There are ${extra.length} strokes too many: the highlighted ones.` });

  // Order: look for the earliest stroke that should have waited.
  const seq = [...m.pairs].sort((a, b) => a.u - b.u);
  for (let i = 0; i + 1 < seq.length; i++) {
    const later = seq.slice(i + 1).filter((x) => x.r < seq[i].r).sort((a, b) => a.r - b.r)[0];
    if (!later) continue;
    const swapped = compare(moved[seq[i].u], R[later.r]).c + compare(moved[later.u], R[seq[i].r]).c;
    // If swapping the two would fit nearly as well, we cannot be sure which is which.
    if (swapped - seq[i].cost.c - later.cost.c < 0.05) continue;
    add({ kind: 'order', user: [seq[i].u, later.u], ref: [later.r, seq[i].r], weight: 80, text: `Order: write ${name(later.r)} before ${name(seq[i].r)}.` });
    break;
  }

  for (const p of m.pairs) if (p.cost.reversed) {
    add({ kind: 'direction', user: [p.u], ref: [p.r], weight: 75 - p.r * 0.01, text: `${cap(name(p.r))} is in the right place, but draw it ${directionWords(ref.strokes[p.r])}.` });
  }

  const complete = !all.some((h) => ['missing', 'extra', 'joined', 'split'].includes(h.kind));

  // Look-alikes: does this fit a neighbour better than the character she wanted?
  if (complete && opt.lookalikes) {
    const mine = m.pairs.reduce((s, p) => s + p.cost.c, 0) / m.pairs.length;
    for (const other of opt.lookalikes) {
      if (other.strokes.length !== user.length || other.char === ref.char) continue;
      const O = prepRef(other);
      const om = match(user, O, t);
      if (om.pairs.length < user.length) continue;
      const theirs = om.pairs.reduce((s, p) => s + p.cost.c, 0) / om.pairs.length;
      if (theirs > mine * 0.86 || mine - theirs < 0.0045) continue;
      const worst = [...m.pairs].sort((a, b) => b.cost.c - a.cost.c)[0];
      add({ kind: 'lookalike', user: [worst.u], ref: [worst.r], weight: 85, text: `This looks more like ${other.char}. ${contrast(ref.char, other.char) ?? `In ${ref.char}, look closely at ${name(worst.r)}.`}` });
      break;
    }
  }

  // Appearance. Only worth discussing for strokes she got structurally right.
  const good = m.pairs.filter((p) => !p.cost.reversed && !all.some((h) => ['joined', 'split'].includes(h.kind) && h.user.includes(p.u)));
  const len = (p: Pair) => length(moved[p.u]);
  const rl = (r: number) => length(R[r]);

  let bestPair: Hint | null = null;
  for (const a of good) for (const b of good) {
    if (a.r === b.r || kind(ref.strokes[a.r]) !== kind(ref.strokes[b.r]) || !LINES.includes(kind(ref.strokes[a.r]))) continue;
    const want = rl(a.r) / rl(b.r);
    const got = len(a) / Math.max(0.01, len(b));
    if (want < 1.28 || got >= Math.min(t.pairRatio, want * 0.8)) continue;
    const weight = 58 + Math.min(6, (want / got - 1) * 4);
    if (!bestPair || weight > bestPair.weight) bestPair = { kind: 'proportion', user: [a.u, b.u], ref: [a.r, b.r], weight, text: `Make ${name(a.r)} longer than ${name(b.r)}.` };
  }
  if (bestPair) add(bestPair);

  for (const p of good) {
    const r = ref.strokes[p.r];
    const u = moved[p.u];
    const ratio = len(p) / rl(p.r);
    if (rl(p.r) > 0.15 && !bestPair?.user.includes(p.u)) {
      if (ratio < t.tooShort) add({ kind: 'proportion', user: [p.u], ref: [p.r], weight: 50 + (t.tooShort - ratio) * 10, text: `Make ${name(p.r)} longer.` });
      if (ratio > t.tooLong) add({ kind: 'proportion', user: [p.u], ref: [p.r], weight: 50 + (ratio - t.tooLong) * 4, text: `Make ${name(p.r)} shorter.` });
    }
    const wantTurn = kind(r) === 'turning';
    const isStraight = directness(u) > 0.975 && directness(r) < 0.92;
    if (wantTurn && isStraight && p.cost.shape > 0.05) {
      add({ kind: 'shape', user: [p.u], ref: [p.r], weight: 62, text: `${cap(name(p.r))} should turn a corner instead of staying straight.` });
    } else if (t.hooks && lacksHook(u, r)) {
      add({ kind: 'hook', user: [p.u], ref: [p.r], weight: 40, text: `${cap(name(p.r))} needs a small hook at the end.` });
    } else if (p.cost.shape > t.shape) {
      add({ kind: 'shape', user: [p.u], ref: [p.r], weight: 48 + p.cost.shape * 10, text: `Look at the form of ${name(p.r)}: compare yours with the model.` });
    }
  }

  // Position: first whole components, then single strokes.
  const off = (p: Pair): Pt => {
    const a = centroid(moved[p.u]);
    const b = centroid(R[p.r]);
    return [a[0] - b[0], a[1] - b[1]];
  };
  const place = (d: Pt) => (Math.abs(d[0]) > Math.abs(d[1]) ? (d[0] < 0 ? 'too far to the left' : 'too far to the right') : d[1] < 0 ? 'too high' : 'too low');
  let groupHit = false;
  if (complete) for (const g of parts(ref)) {
    const inside = good.filter((p) => g.idx.includes(p.r));
    if (inside.length < 2 || inside.length * 2 > good.length + 1) continue;
    const ds = inside.map(off);
    const d: Pt = [ds.reduce((s, x) => s + x[0], 0) / ds.length, ds.reduce((s, x) => s + x[1], 0) / ds.length];
    // The fit absorbs part of the shift, in proportion to the size of the component.
    const share = 1 - inside.length / good.length;
    const size = Math.hypot(d[0], d[1]) / Math.max(0.45, share);
    if (size > t.groupPosition && !groupHit) {
      groupHit = true;
      add({ kind: 'position', user: inside.map((p) => p.u), ref: inside.map((p) => p.r), weight: 56 + size * 10, text: `The ${g.name} sits ${place(d)}.` });
    }
  }
  if (!groupHit) for (const p of good) {
    const d = off(p);
    const size = Math.hypot(d[0], d[1]);
    if (size > t.position) add({ kind: 'position', user: [p.u], ref: [p.r], weight: 45 + size * 20, text: `${cap(name(p.r))} sits ${place(d)}.` });
  }

  all.sort((a, b) => b.weight - a.weight);
  const hints: Hint[] = [];
  for (const h of all) {
    if (hints.length === MAX_HINTS) break;
    // Two remarks about the same stroke are one too many.
    if (hints.some((x) => x.user.length && h.user.some((u) => x.user.includes(u)) && !isStructural(h.kind))) continue;
    hints.push(h);
  }
  return { ok: !all.length, hints, all, praise: praise(all, ref), pairing, missing: m.missing, placed };
}

/** True when the reference ends in a hook and her stroke simply carries straight on. */
export function lacksHook(u: Stroke, r: Stroke): boolean {
  if (!hasHook(r)) return false;
  const l = legs(r);
  const pts = resample(r, 60);
  const from = Math.max(8, Math.round(60 * (1 - (l[l.length - 1].len * 1.1) / length(r))));
  const before = angle(pts[from - 8], pts[from - 1]);
  const hook = l[l.length - 1].a;
  const mine = resample(u, 30);
  // Look at a few spots near the end: any flick towards the hook counts.
  for (const [a, b] of [[27, 29], [25, 28], [24, 29]]) {
    const end = angle(mine[a], mine[b]);
    if (turn(end, before) > 38 || turn(end, hook) < 45) return false;
  }
  return true;
}

/** How direct a stroke is: 1 for a ruler line, lower the more it bends. */
const directness = (s: Stroke) => dist(s[0], s[s.length - 1]) / Math.max(length(s), 0.01);

function praise(all: Hint[], ref: RefChar): string {
  const has = (...k: string[]) => all.some((h) => k.includes(h.kind));
  if (!all.length) return 'Clear and well balanced.';
  if (!all.some((h) => isStructural(h.kind))) return ref.strokes.length > 1 ? 'Every stroke is there, in the right order.' : 'The stroke itself is right.';
  if (!has('missing', 'extra', 'joined', 'split', 'lookalike')) return 'All the strokes are there.';
  if (!has('order', 'direction') && ref.strokes.length > 2) return 'The order of your strokes was right.';
  return '';
}

export interface StrokeResult {
  ok: boolean;
  hint: Hint | null;
}

/**
 * Checks one stroke as she writes it. `done` are her accepted strokes, which
 * correspond to reference strokes 0 to done.length - 1.
 */
export function checkNextStroke(ref: RefChar, done: Stroke[], input: Stroke, strictness: Strictness): StrokeResult {
  const t = THRESHOLDS[strictness];
  const k = done.length;
  const R = prepRef(ref);
  const u = resample(input, N);
  const prev = done.map((s) => resample(s, N));
  const name = (i: number) => describe(ref, i);
  const base = k ? fit(prev, R.slice(0, k), 0.6) : IDENTITY;
  // Early on we do not know where she is placing the character, so allow for a shift.
  const slack = k === 0 ? 0.5 : k === 1 ? 0.25 : 0;
  const cost = (r: Stroke) => {
    const moved = apply(base, u);
    const plain = compare(moved, r);
    if (!slack) return plain;
    const a = centroid(moved);
    const b = centroid(r);
    const near = moved.map(([x, y]) => [x + (b[0] - a[0]) * slack, y + (b[1] - a[1]) * slack] as Pt);
    const c = compare(near, r);
    return c.c < plain.c ? c : plain;
  };
  const limit = t.matchLive * 0.78;
  const want = cost(R[k]);
  const fail = (h: Omit<Hint, 'user' | 'weight'>): StrokeResult => ({ ok: false, hint: { ...h, user: [k], weight: 80 } });

  let other = -1;
  let otherCost = Infinity;
  for (let i = k + 1; i < R.length; i++) {
    const c = cost(R[i]);
    if (c.c < otherCost) (otherCost = c.c), (other = i);
  }
  const joined = k + 1 < R.length ? cost(join(R[k], R[k + 1])) : null;
  if (joined && !joined.reversed && joined.c < limit * 0.7 && joined.c < want.c - 0.02) {
    return fail({ kind: 'joined', ref: [k, k + 1], text: `Lift the pen here: ${name(k)} and ${name(k + 1)} are two separate strokes.` });
  }
  if (other >= 0 && otherCost < limit * 0.75 && otherCost < want.c - (k === 0 ? 0.075 : 0.035)) {
    return fail({ kind: 'order', ref: [k], text: `Order: write ${name(k)} before ${name(other)}.` });
  }
  if (want.c <= limit) {
    if (want.reversed) return fail({ kind: 'direction', ref: [k], text: `Right stroke, but draw it ${directionWords(ref.strokes[k])}.` });
    const r = ref.strokes[k];
    const straight = directness(u) > 0.975 && directness(r) < 0.92;
    if (kind(r) === 'turning' && straight) {
      return fail({ kind: 'shape', ref: [k], text: `Keep going without lifting the pen: ${name(k)} turns a corner.` });
    }
    if (t.hooks && lacksHook(u, r)) {
      return { ok: true, hint: { kind: 'hook', ref: [k], user: [k], weight: 40, text: `${cap(name(k))} needs a small hook at the end.` } };
    }
    return { ok: true, hint: null };
  }
  // Only the first part of a stroke that continues?
  const turning = kind(ref.strokes[k]) === 'turning';
  if (turning && length(apply(base, u)) < length(R[k]) * 0.75) {
    const part = resample(R[k].slice(0, Math.max(3, Math.round((N * length(apply(base, u))) / length(R[k])))), N);
    const c = cost(part);
    if (!c.reversed && c.c < limit * 0.8) return fail({ kind: 'split', ref: [k], text: `Keep going without lifting the pen: ${name(k)} turns a corner.` });
  }
  return fail({ kind: 'general', ref: [k], text: `Not quite. Stroke ${k + 1} is ${name(k)}, ${directionWords(ref.strokes[k])}.` });
}
