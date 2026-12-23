import { describe as group, expect, test } from 'vitest';
import { checkCharacter, checkNextStroke } from '../src/checker/check';
import type { Pt, Stroke } from '../src/checker/types';
import { lookalikes, ref } from './helpers';
import { TIDY, rng, write } from './writer';

const check = (c: string, strokes: Stroke[]) => checkCharacter(ref(c), strokes, { strictness: 'normal', lookalikes: lookalikes(c) });
const written = (c: string, seed = 1) => write(ref(c).strokes, TIDY, rng(seed));
const shift = (s: Stroke, x: number, y: number): Stroke => s.map((p) => [p[0] + x, p[1] + y] as Pt);

group('whole characters', () => {
  test('accepts a correct character', () => {
    for (const c of '永你好我学爱') expect(check(c, written(c)).hints, c).toEqual([]);
  });

  test('accepts a correct character written small and off-centre', () => {
    for (const c of '永你好我土') {
      const small = ref(c).strokes.map((s) => s.map(([x, y]) => [x * 0.45 + 0.5, y * 0.45 + 0.05] as Pt));
      expect(check(c, small).hints, c).toEqual([]);
    }
  });

  test('names the missing stroke', () => {
    const r = check('我', written('我').filter((_, i) => i !== 6));
    expect(r.hints[0]).toMatchObject({ kind: 'missing', ref: [6], text: 'One stroke is missing: the dot.' });
  });

  test('points at an extra stroke', () => {
    const r = check('大', [...written('大'), [[0.75, 0.1], [0.85, 0.25]]]);
    expect(r.hints[0]).toMatchObject({ kind: 'extra', user: [3] });
  });

  test('explains wrong order', () => {
    const [a, b, c] = written('十').concat([[]]);
    expect(c).toEqual([]);
    const r = check('十', [b, a]);
    expect(r.hints[0]).toMatchObject({ kind: 'order', text: 'Order: write the horizontal stroke before the vertical stroke.' });
  });

  test('explains a reversed stroke', () => {
    const w = written('三');
    w[1].reverse();
    const r = check('三', w);
    expect(r.hints[0]).toMatchObject({ kind: 'direction', ref: [1], text: 'The middle horizontal stroke is in the right place, but draw it from left to right.' });
  });

  test('points out a badly placed stroke', () => {
    const w = written('我');
    w[6] = shift(w[6], 0.02, 0.24);
    expect(check('我', w).hints[0]).toMatchObject({ kind: 'position', user: [6] });
  });

  test('points out a component that sits too low', () => {
    const w = written('你').map((s, i) => (i < 2 ? shift(s, 0, 0.2) : s));
    expect(check('你', w).hints[0].text).toBe('The left part sits too low.');
  });

  test('notices two strokes written as one, and one written as two', () => {
    const w = written('口');
    expect(check('口', [w[0], [...w[1], ...w[2]]]).hints[0].kind).toMatch(/joined|missing/);
    const half = Math.floor(w[1].length * 0.4);
    expect(check('口', [w[0], w[1].slice(0, half), w[1].slice(half), w[2]]).hints[0].kind).toBe('split');
  });

  test('never gives more than two hints, structural first', () => {
    const w = written('我').reverse().map((s, i) => (i % 2 ? [...s].reverse() : shift(s, 0.1, 0)));
    const r = check('我', w);
    expect(r.hints.length).toBeLessThanOrEqual(2);
    expect(r.hints[0].weight).toBeGreaterThanOrEqual(r.hints[r.hints.length - 1].weight);
  });

  test('stays general when the writing cannot be matched', () => {
    const r = check('我', [[[0.1, 0.1], [0.2, 0.9], [0.8, 0.2]], [[0.9, 0.9], [0.1, 0.8]]]);
    expect(r.hints).toHaveLength(1);
    expect(r.hints[0].kind).toBe('general');
  });

  test('survives taps and empty input', () => {
    expect(check('一', [[[0.5, 0.5]]]).ok).toBe(false);
    expect(check('一', []).ok).toBe(false);
  });
});

group('look-alikes', () => {
  for (const [a, b] of ['土士', '未末', '人入', '己已'].flatMap((g) => [[g[0], g[1]], [g[1], g[0]]])) {
    test(`asked for ${a}, wrote ${b}`, () => {
      const model = check(a, ref(b).strokes);
      expect(model.ok).toBe(false);
      expect(model.hints[0].text).toContain(b);
      let told = 0;
      for (let i = 0; i < 40; i++) if (!check(a, written(b, i)).ok) told++;
      // 己 and 已 differ by a few millimetres, so messy samples are sometimes ambiguous.
      expect(told).toBeGreaterThanOrEqual(a + b === '己已' || a + b === '已己' ? 28 : 40);
    });
  }
});

group('one stroke at a time', () => {
  const live = (c: string, done: Stroke[], s: Stroke) => checkNextStroke(ref(c), done, s, 'normal');
  test('accepts each stroke of a correct character', () => {
    const w = written('你');
    w.forEach((s, i) => expect(live('你', w.slice(0, i), s).ok, String(i)).toBe(true));
  });
  test('explains wrong order, direction and a missing corner', () => {
    const w = written('口');
    expect(live('口', [w[0]], w[2]).hint?.kind).toBe('order');
    expect(live('口', [], [...w[0]].reverse()).hint?.kind).toBe('direction');
    expect(live('口', [w[0]], w[1].slice(0, Math.floor(w[1].length * 0.5))).hint?.text).toContain('turns a corner');
  });
});
