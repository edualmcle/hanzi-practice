// Everything the app remembers, kept in memory and written to IndexedDB on the device.
import type { Strictness } from './checker/config';
import type { HintKind } from './checker/types';
import { fetchChars, hsk, type Script, type Word } from './data';
import { db } from './db';
import { newCard, review, today, type Card, type Rating } from './srs';

export type Support = 'trace' | 'guided' | 'memory';
export interface Settings {
  script: Script;
  strictness: Strictness;
  support: Support | 'auto';
  hand: 'right' | 'left';
  input: 'auto' | 'pen' | 'any';
  penSeen: boolean;
  newPerDay: number;
  /** Words per session; 0 means no limit. */
  sessionSize: number;
}
export interface WordList { id: string; name: string; words: Word[] }
export interface CharStat { seen: number; clean: number }
export interface Stats {
  chars: Record<string, CharStat>;
  mistakes: Partial<Record<HintKind, number>>;
}

const DEFAULTS: Settings = { script: 's', strictness: 'normal', support: 'auto', hand: 'right', input: 'auto', penSeen: false, newPerDay: 5, sessionSize: 20 };

export const state = {
  settings: { ...DEFAULTS },
  /** Ids of the lists she is studying: "hsk1" to "hsk4" or a custom list. */
  active: ['hsk1'] as string[],
  custom: [] as WordList[],
  stats: { chars: {}, mistakes: {} } as Stats,
  cards: new Map<string, Card>(),
};

type Saved = 'settings' | 'active' | 'custom' | 'stats';
export const save = (k: Saved) => db.put('kv', { k, v: state[k] });

export async function loadState(): Promise<void> {
  for (const { k, v } of await db.all<{ k: Saved; v: never }>('kv')) {
    if (k === 'settings') state.settings = { ...DEFAULTS, ...(v as Settings) };
    else (state[k] as unknown) = v;
  }
  for (const c of await db.all<Card>('cards')) state.cards.set(c.id, c);
}

export const builtIn = (): WordList[] => Object.keys(hsk).map((l) => ({ id: `hsk${l}`, name: `HSK ${l}`, words: hsk[l] }));
export const lists = (): WordList[] => [...builtIn(), ...state.custom];
export const written = (w: Word) => (state.settings.script === 's' ? w[0] : w[1]);
export const otherForm = (w: Word) => (state.settings.script === 's' ? w[1] : w[0]);

export function activeWords(): Word[] {
  const seen = new Set<string>();
  const out: Word[] = [];
  // Her own lists come first: she added those words for a reason.
  for (const l of [...state.custom, ...builtIn()]) if (state.active.includes(l.id)) for (const w of l.words) {
    if (!seen.has(written(w))) seen.add(written(w)), out.push(w);
  }
  return out;
}

export interface Plan { due: Word[]; fresh: Word[]; ahead: Word[] }

/** What today's session consists of. `extra` adds new words beyond the daily number. */
export function plan(extra = 0): Plan {
  const day = today();
  const words = activeWords();
  const card = (w: Word) => state.cards.get(written(w));
  const due = words.filter((w) => (card(w)?.due ?? Infinity) <= day).sort((a, b) => card(a)!.due - card(b)!.due);
  let introduced = 0;
  state.cards.forEach((c) => { if (c.added === day) introduced++; });
  const room = Math.max(0, state.settings.newPerDay - introduced) + extra;
  const fresh = words.filter((w) => !card(w)).slice(0, room);
  const ahead = words.filter((w) => (card(w)?.due ?? 0) > day).sort((a, b) => card(a)!.due - card(b)!.due);
  return { due, fresh, ahead };
}

export function todaysWords(extra = 0): Word[] {
  const { due, fresh } = plan(extra);
  const n = state.settings.sessionSize || Infinity;
  // Keep some room for new words even when a lot is due.
  const f = fresh.slice(0, Math.max(n - due.length, Math.min(3, fresh.length)));
  return [...due.slice(0, Math.max(0, n - f.length)), ...f];
}

export async function rate(word: Word, rating: Rating): Promise<Card> {
  const day = today();
  const id = written(word);
  const c = review(state.cards.get(id) ?? newCard(id, day), rating, day);
  state.cards.set(id, c);
  await db.put('cards', c);
  return c;
}

export function record(char: string, kinds: HintKind[]): void {
  const s = (state.stats.chars[char] ??= { seen: 0, clean: 0 });
  s.seen++;
  if (!kinds.length) s.clean++;
  for (const k of kinds) state.stats.mistakes[k] = (state.stats.mistakes[k] ?? 0) + 1;
  void save('stats');
}

/** Which support level fits this word right now. */
export function supportFor(word: Word): Support {
  if (state.settings.support !== 'auto') return state.settings.support;
  const c = state.cards.get(written(word));
  if (!c) return 'trace';
  return c.reps === 0 ? 'guided' : 'memory';
}

export async function addList(name: string, words: Word[]): Promise<WordList> {
  await fetchChars(words.flatMap((w) => [...w[0], ...w[1]]));
  const list = { id: `own-${Date.now().toString(36)}`, name, words };
  state.custom.push(list);
  state.active.push(list.id);
  await Promise.all([save('custom'), save('active')]);
  return list;
}

export function exportBackup(): string {
  const { settings, active, custom, stats, cards } = state;
  return JSON.stringify({ app: 'hanzi-practice', version: 1, saved: new Date().toISOString(), settings, active, custom, stats, cards: [...cards.values()] });
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const oneOf = <T>(v: unknown, options: readonly T[], d: T) => (options.includes(v as T) ? (v as T) : d);

/** Checks a backup before touching anything, then replaces the current data. */
export async function importBackup(text: string): Promise<void> {
  let b: unknown;
  try { b = JSON.parse(text); } catch { throw new Error('This file is not a Hanzi Practice backup.'); }
  if (!isObj(b) || b.app !== 'hanzi-practice' || !Array.isArray(b.cards) || !Array.isArray(b.custom) || !Array.isArray(b.active)) throw new Error('This file is not a Hanzi Practice backup.');
  if (num(b.version, 99) > 1) throw new Error('This backup comes from a newer version of the app.');
  const day = today();
  const cards: Card[] = b.cards.filter((c) => isObj(c) && typeof c.id === 'string').map((c) => ({
    id: c.id, due: num(c.due, day), interval: num(c.interval, 0), ease: num(c.ease, 2.5), reps: num(c.reps, 0), lapses: num(c.lapses, 0), added: num(c.added, day),
  }));
  const custom: WordList[] = b.custom.filter((l) => isObj(l) && typeof l.id === 'string' && typeof l.name === 'string' && Array.isArray(l.words)).map((l) => ({
    id: l.id, name: l.name, words: l.words.filter((w: unknown) => Array.isArray(w) && w.length === 4 && w.every((x) => typeof x === 'string')),
  }));
  const s = isObj(b.settings) ? b.settings : {};
  const stats = isObj(b.stats) ? b.stats : {};
  const chars: Stats['chars'] = {};
  if (isObj(stats.chars)) for (const [k, v] of Object.entries(stats.chars)) if (isObj(v)) chars[k] = { seen: num(v.seen, 0), clean: num(v.clean, 0) };
  const mistakes: Stats['mistakes'] = {};
  if (isObj(stats.mistakes)) for (const [k, v] of Object.entries(stats.mistakes)) mistakes[k as HintKind] = num(v, 0);
  await fetchChars(custom.flatMap((l) => l.words.flatMap((w) => [...w[0], ...w[1]])));
  state.settings = {
    script: oneOf(s.script, ['s', 't'] as const, 's'), strictness: oneOf(s.strictness, ['relaxed', 'normal', 'strict'] as const, 'normal'),
    support: oneOf(s.support, ['auto', 'trace', 'guided', 'memory'] as const, 'auto'), hand: oneOf(s.hand, ['right', 'left'] as const, 'right'),
    input: oneOf(s.input, ['auto', 'pen', 'any'] as const, 'auto'), penSeen: state.settings.penSeen,
    newPerDay: num(s.newPerDay, 5), sessionSize: num(s.sessionSize, 20),
  };
  state.active = b.active.filter((x): x is string => typeof x === 'string');
  state.custom = custom;
  state.stats = { chars, mistakes };
  state.cards = new Map(cards.map((c) => [c.id, c]));
  await Promise.all([db.replace('cards', cards), save('settings'), save('active'), save('custom'), save('stats')]);
}
