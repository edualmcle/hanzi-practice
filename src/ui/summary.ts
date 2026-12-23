import { isStructural, type Hint, type HintKind } from '../checker/types';
import { char, type Word } from '../data';
import { written } from '../store';
import type { Rating } from '../srs';
import { button, h, show } from './dom';
import { glyph } from './glyph';

export interface Outcome { word: Word; rating: Rating | null; hints: Hint[]; revisit: string[] }

export const KIND_TEXT: Record<HintKind, string> = {
  missing: 'Missing strokes', extra: 'Extra strokes', joined: 'Strokes joined together', split: 'Strokes split in two', order: 'Stroke order',
  direction: 'Stroke direction', lookalike: 'Mixed up with a similar character', hook: 'Hooks', shape: 'Stroke form', position: 'Placement', proportion: 'Length and proportion', general: 'Character not recognised',
};

export function summary(all: Outcome[], exit: () => void) {
  const well = all.filter((o) => !o.revisit.length && o.rating !== 0);
  const again = [...new Set(all.flatMap((o) => o.revisit))];
  const tally = new Map<HintKind, number>();
  all.forEach((o) => new Set(o.hints.map((x) => x.kind)).forEach((k) => tally.set(k, (tally.get(k) ?? 0) + 1)));
  const top = [...tally].sort((a, b) => b[1] - a[1])[0];
  const structural = all.some((o) => o.hints.some((x) => isStructural(x.kind)));
  show(h('main', { class: 'page' },
    h('h1', {}, 'Session finished'),
    h('p', { class: 'lead' }, `You practised ${all.length} word${all.length === 1 ? '' : 's'}. ${all.length && !structural ? 'All the strokes were in the right order and direction.' : top ? `Most to gain from: ${KIND_TEXT[top[0]].toLowerCase()}.` : ''}`),
    well.length ? h('section', { class: 'card' }, h('h2', {}, 'Went well'), h('div', { class: 'words' }, ...well.map((o) => h('span', { class: 'word' }, written(o.word), h('small', {}, o.word[2]))))) : null,
    again.length ? h('section', { class: 'card' }, h('h2', {}, 'Worth another look'), h('div', { class: 'glyphs' }, ...again.map((c) => {
      const d = char(c);
      return d ? glyph(d, 'glyph tile') : null;
    }))) : null,
    button('Done', exit, 'main wide')));
}
