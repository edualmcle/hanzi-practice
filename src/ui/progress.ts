import type { HintKind } from '../checker/types';
import { char, hanOf } from '../data';
import { today } from '../srs';
import { state } from '../store';
import { h } from './dom';
import { glyph } from './glyph';
import { page } from './page';
import { KIND_TEXT } from './summary';

export function progress(back: () => void): void {
  const cards = [...state.cards.values()];
  const day = today();
  const chars = (ids: string[]) => new Set(ids.flatMap(hanOf)).size;
  const learned = cards.filter((c) => c.interval >= 7).map((c) => c.id);
  const due = cards.filter((c) => c.due <= day).map((c) => c.id);
  const tile = (n: number, label: string) => h('div', { class: 'stat' }, h('strong', {}, String(n)), h('span', {}, label));
  const mistakes = (Object.entries(state.stats.mistakes) as [HintKind, number][]).filter(([k]) => KIND_TEXT[k]).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const most = mistakes[0]?.[1] ?? 1;
  const hard = Object.entries(state.stats.chars).filter(([, s]) => s.seen > s.clean).sort((a, b) => (b[1].seen - b[1].clean) - (a[1].seen - a[1].clean) || a[1].clean - b[1].clean).slice(0, 12);
  page('Progress', back,
    h('section', { class: 'stats' }, tile(chars(learned), 'characters learned'), tile(chars(due), 'characters due today'), tile(chars(cards.map((c) => c.id)), 'characters started')),
    h('p', { class: 'sub' }, 'Learned means the word now comes back after a week or more.'),
    h('section', { class: 'card' }, h('h2', {}, 'Most frequent mistakes'),
      ...(mistakes.length ? mistakes.map(([k, n]) => h('div', { class: 'meter' }, h('span', {}, KIND_TEXT[k]), h('span', { class: 'track' }, h('span', { style: `width:${(100 * n) / most}%` })), h('span', { class: 'n' }, String(n))))
        : [h('p', { class: 'sub' }, 'Nothing here yet. It fills in as you practise.')])),
    hard.length ? h('section', { class: 'card' }, h('h2', {}, 'Characters to work on'), h('div', { class: 'glyphs' }, ...hard.map(([c]) => {
      const d = char(c);
      return d ? glyph(d, 'glyph tile') : null;
    }))) : null);
}
