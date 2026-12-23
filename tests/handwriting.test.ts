import { expect, test } from 'vitest';
import { checkCharacter, checkNextStroke } from '../src/checker/check';
import { CHARS, lookalikes, ref } from './helpers';
import { CASUAL, rng, write } from './writer';

test('every starter character passes stroke by stroke', () => {
  const bad = CHARS.filter((c) => ref(c).strokes.some((s, i, all) => !checkNextStroke(ref(c), all.slice(0, i), s, 'normal').ok));
  expect(bad).toEqual([]);
}, 60000);

test('ordinary handwriting rarely gets a hint, and almost never a structural one', () => {
  const rand = rng(42);
  let any = 0;
  let structural = 0;
  for (const c of CHARS) {
    const r = checkCharacter(ref(c), write(ref(c).strokes, CASUAL, rand), { strictness: 'normal', lookalikes: lookalikes(c) });
    if (!r.ok) any++;
    if (r.all.some((h) => h.weight >= 75)) structural++;
  }
  expect(any / CHARS.length).toBeLessThan(0.06);
  expect(structural / CHARS.length).toBeLessThan(0.005);
}, 60000);
