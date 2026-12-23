import { describe, expect, test } from 'vitest';
import type { Hint, HintKind } from '../src/checker/types';
import { suggest, type Attempt } from '../src/session';
import { newCard, review, today, wait } from '../src/srs';

const hint = (kind: HintKind, ref = [0]): Hint => ({ kind, ref, user: [], text: '', weight: 1 });
const attempt = (a: Partial<Attempt> = {}): Attempt => ({ hints: [], helped: 0, retries: 0, strokes: 8, ...a });

describe('spaced repetition', () => {
  test('intervals grow with good reviews', () => {
    let c = newCard('你', 100);
    const seen: number[] = [];
    for (let i = 0; i < 5; i++) seen.push((c = review(c, 2, c.due)).interval);
    expect(seen).toEqual([1, 3, 8, 20, 50]);
  });
  test('difficult words return sooner', () => {
    const c = { ...newCard('你', 100), reps: 3, interval: 10 };
    const [again, hard, good, easy] = ([0, 1, 2, 3] as const).map((r) => review(c, r, 100).due);
    expect(again).toBe(100);
    expect(hard).toBeLessThan(good);
    expect(good).toBeLessThan(easy);
    expect(review(c, 0, 100).lapses).toBe(1);
  });
  test('ease never falls below its floor and intervals stay within a year', () => {
    let c = newCard('你', 0);
    for (let i = 0; i < 20; i++) c = review(c, 0, 0);
    expect(c.ease).toBe(1.3);
    for (let i = 0; i < 30; i++) c = review(c, 3, c.due);
    expect(c.interval).toBe(365);
  });
  test('late evenings belong to the same day', () => {
    expect(today(new Date(2026, 5, 2, 1, 0))).toBe(today(new Date(2026, 5, 1, 22, 0)));
    expect(today(new Date(2026, 5, 2, 9, 0))).toBe(today(new Date(2026, 5, 1, 22, 0)) + 1);
    expect(wait(newCard('你', 0), 2, 0)).toBe('tomorrow');
  });
});

describe('suggested rating', () => {
  test('follows the first attempt', () => {
    expect(suggest([attempt()], true)).toBe(3);
    expect(suggest([attempt()], false)).toBe(2);
    expect(suggest([attempt({ hints: [hint('position')] })], true)).toBe(2);
    expect(suggest([attempt({ hints: [hint('order')] })], true)).toBe(1);
    expect(suggest([attempt({ helped: 3 })], true)).toBe(0);
    expect(suggest([attempt({ hints: [hint('missing', [1, 2, 3, 4])] })], true)).toBe(0);
  });
  test('the weakest character decides', () => {
    expect(suggest([attempt(), attempt({ hints: [hint('direction')] })], true)).toBe(1);
  });
});
