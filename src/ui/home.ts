import { plan, state, todaysWords } from '../store';
import { button, h, show } from './dom';
import { lists as listsPage } from './lists';
import { practice } from './practice';
import { progress } from './progress';
import { settings } from './settings';

let update: (() => void) | null = null;
export function offerUpdate(apply: () => void) {
  update = apply;
  if (document.querySelector('.home')) home();
}

export function home(): void {
  const p = plan();
  const words = todaysWords();
  const learned = [...state.cards.values()].filter((c) => c.interval >= 7).length;
  const more = !words.length && plan(5).fresh.length > 0;
  let line = `${p.due.length} to revise, ${p.fresh.length} new`;
  let start: HTMLElement;
  if (words.length) start = button("Start today's revision", () => practice(words, home), 'main huge');
  else if (!state.active.length) {
    line = 'Choose at least one word list to begin.';
    start = button('Choose word lists', () => listsPage(home), 'main huge');
  } else if (more) {
    line = 'Nothing left for today.';
    start = button('Learn 5 more words', () => practice(todaysWords(5).slice(0, 5), home), 'main huge');
  } else {
    line = 'Nothing left for today.';
    start = button('Practise ahead', () => practice(plan().ahead.slice(0, 10), home, false), 'main huge', { disabled: !p.ahead.length });
  }
  show(h('main', { class: 'page home' },
    h('h1', {}, 'Hanzi Practice'),
    h('section', { class: 'hero' }, h('p', { class: 'lead' }, line), start,
      learned ? h('p', { class: 'sub' }, `${learned} word${learned === 1 ? '' : 's'} learned so far`) : null),
    h('nav', { class: 'menu' },
      button('Word lists', () => listsPage(home), 'quiet'), button('Progress', () => progress(home), 'quiet'), button('Settings', () => settings(home), 'quiet')),
    update ? h('p', { class: 'sub' }, 'A new version is ready. ', button('Update now', update, 'quiet small')) : null));
}
