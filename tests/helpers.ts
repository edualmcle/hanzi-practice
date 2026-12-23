import { readFileSync } from 'node:fs';
import { checkCharacter } from '../src/checker/check';
import type { Strictness } from '../src/checker/config';
import { cleanMedian } from '../src/checker/describe';
import type { RefChar } from '../src/checker/types';

const data = JSON.parse(readFileSync('public/data/starter.json', 'utf8')) as Record<string, { m: number[][][]; r?: number[] }>;
const groups = JSON.parse(readFileSync('data/lookalikes.json', 'utf8')) as string[];
export const CHARS = Object.keys(data).filter((c) => c !== '_');
export const ref = (c: string): RefChar => ({ char: c, strokes: data[c].m.map(cleanMedian), radical: data[c].r });
export const lookalikes = (c: string): RefChar[] =>
  [...new Set(groups.filter((g) => g.includes(c)).join(''))].filter((x) => x !== c).map(ref);

/** Starter characters whose own reference strokes would trigger a hint. */
export const selfCheck = (strictness: Strictness) =>
  CHARS.filter((c) => !checkCharacter(ref(c), ref(c).strokes, { strictness, lookalikes: lookalikes(c) }).ok);
