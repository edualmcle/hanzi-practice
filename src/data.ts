// Loads word lists and stroke data. Everything is served with the app; nothing else is contacted.
import { cleanMedian } from './checker/describe';
import type { RefChar } from './checker/types';
import { CHUNKS } from '../scripts/chunks.mjs';
import lookalikeGroups from '../data/lookalikes.json';
import { db } from './db';

/** Simplified, traditional, pinyin, meaning. */
export type Word = [string, string, string, string];
export type Script = 's' | 't';
export interface RawChar { s: string[]; m: number[][][]; r?: number[] }
export interface CharData extends RefChar { outlines: string[] }

const raw = new Map<string, RawChar>();
const ready = new Map<string, CharData>();
export const hsk: Record<string, Word[]> = {};
let supported = new Set<string>();
let dictionary: Map<string, Word> | null = null;

async function json<T>(path: string): Promise<T> {
  const res = await fetch(`./data/${path}`);
  if (!res.ok) throw new Error(`Could not load ${path} (${res.status})`);
  return res.json();
}

export async function loadCore(): Promise<void> {
  const [words, all, starter] = await Promise.all([
    json<Record<string, Word[]>>('hsk.json'), json<string>('supported.json'), json<Record<string, RawChar>>('starter.json'),
  ]);
  Object.assign(hsk, words);
  supported = new Set(all);
  for (const c in starter) if (c !== '_') raw.set(c, starter[c]);
  for (const row of await db.all<{ c: string; d: RawChar }>('chars')) raw.set(row.c, row.d);
}

export const isHan = (c: string) => /[\u3400-\u9fff\uf900-\ufaff\u{20000}-\u{3ffff}]/u.test(c);
export const hanOf = (text: string) => [...text].filter(isHan);
export const hasStrokes = (c: string) => supported.has(c);

/** Makes sure stroke data for these characters is on the device, so practice works offline. */
export async function fetchChars(chars: string[]): Promise<void> {
  const need = [...new Set(chars)].filter((c) => supported.has(c) && !raw.has(c));
  const chunks = new Map<number, string[]>();
  for (const c of need) {
    const n = c.codePointAt(0)! % CHUNKS;
    chunks.set(n, [...(chunks.get(n) ?? []), c]);
  }
  await Promise.all([...chunks].map(async ([n, cs]) => {
    const pack = await json<Record<string, RawChar>>(`more/${n}.json`);
    for (const c of cs) if (pack[c]) {
      raw.set(c, pack[c]);
      await db.put('chars', { c, d: pack[c] });
    }
  }));
}

export function char(c: string): CharData | null {
  const hit = ready.get(c);
  if (hit) return hit;
  const d = raw.get(c);
  if (!d) return null;
  const v: CharData = { char: c, strokes: d.m.map(cleanMedian), radical: d.r, outlines: d.s };
  ready.set(c, v);
  return v;
}

export function lookalikes(c: string): RefChar[] {
  const near = new Set((lookalikeGroups as string[]).filter((g) => g.includes(c)).join(''));
  near.delete(c);
  return [...near].map(char).filter((x): x is CharData => !!x);
}

export async function loadDictionary(): Promise<Map<string, Word>> {
  if (dictionary) return dictionary;
  const m = new Map<string, Word>();
  const add = (w: Word) => {
    if (!m.has(w[0])) m.set(w[0], w);
    if (!m.has(w[1])) m.set(w[1], w);
  };
  for (const l of ['1', '2', '3', '4']) hsk[l]?.forEach(add);
  (await json<Word[]>('lookup.json')).forEach(add);
  return (dictionary = m);
}

export interface ParsedWords { words: Word[]; noStrokes: string[]; noMeaning: string[]; ignored: string[] }

/**
 * Reads pasted text. Each line is either "word, pinyin, meaning" or any number
 * of words separated by spaces or punctuation.
 */
export async function parseWords(text: string): Promise<ParsedWords> {
  const dict = await loadDictionary();
  const out: ParsedWords = { words: [], noStrokes: [], noMeaning: [], ignored: [] };
  const seen = new Set<string>();
  const add = (token: string, pinyin = '', meaning = '') => {
    const w = hanOf(token).join('');
    if (!w || seen.has(w)) return;
    seen.add(w);
    const hit = dict.get(w);
    const [s, t] = hit ? [hit[0], hit[1]] : [w, w];
    const missing = [...new Set([...s, ...t])].filter((c) => !hasStrokes(c));
    if (missing.length) {
      out.noStrokes.push([...w].length > 1 ? `${w} (${missing.join('')})` : w);
      return;
    }
    const spelled = [...w].map((c) => dict.get(c)?.[2] ?? '?').join(' ');
    const word: Word = [s, t, pinyin || hit?.[2] || spelled, meaning || hit?.[3] || ''];
    if (!word[3]) out.noMeaning.push(w);
    out.words.push(word);
  };
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const fields = line.split(/\t|[,;，；]/).map((f) => f.trim()).filter(Boolean);
    const han = fields.filter((f) => hanOf(f).length);
    if (!han.length) out.ignored.push(line.trim());
    else if (han.length === 1 && fields.length > 1 && fields[0] === han[0]) add(fields[0], fields[1], fields.slice(2).join('; '));
    else for (const tok of line.split(/[^\u3400-\u9fff\uf900-\ufaff\u{20000}-\u{3ffff}]+/u)) add(tok);
  }
  return out;
}
