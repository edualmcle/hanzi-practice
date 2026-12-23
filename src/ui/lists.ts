import { parseWords } from '../data';
import { addList, builtIn, lists as allLists, otherForm, save, state, written, type WordList } from '../store';
import { button, h } from './dom';
import { page } from './page';
import { practice } from './practice';

export function lists(back: () => void): void {
  const self = () => lists(back);
  const row = (l: WordList) => {
    const on = state.active.includes(l.id);
    const learned = l.words.filter((w) => (state.cards.get(written(w))?.interval ?? 0) >= 7).length;
    return h('div', { class: 'row' },
      h('div', { class: 'grow' }, h('strong', {}, l.name), h('div', { class: 'sub' }, `${l.words.length} words, ${learned} learned`)),
      button('Open', () => openList(l, self), 'quiet small'),
      button(on ? 'Studying' : 'Study this', () => {
        state.active = on ? state.active.filter((x) => x !== l.id) : [...state.active, l.id];
        void save('active');
        self();
      }, `small ${on ? 'main' : 'quiet'}`, { 'aria-pressed': String(on) }));
  };
  page('Word lists', back,
    h('section', { class: 'card' }, h('h2', {}, 'My lists'),
      ...(state.custom.length ? state.custom.map(row) : [h('p', { class: 'sub' }, 'Add the words from your course to practise them here.')]),
      button('New list', () => create(self), 'main')),
    h('section', { class: 'card' }, h('h2', {}, 'Starter lists'), h('p', { class: 'sub' }, 'HSK 1 and 2 suit beginners, HSK 3 and 4 intermediate learners. The most common words come first.'), ...builtIn().map(row)));
}

function openList(l: WordList, back: () => void) {
  const own = state.custom.includes(l);
  const foot = h('div', { class: 'actions' });
  if (own) foot.append(button('Delete list', () => foot.replaceChildren(
    h('p', {}, 'Delete this list? Your progress on its words is kept.'),
    button('Delete', async () => {
      state.custom = state.custom.filter((x) => x !== l);
      state.active = state.active.filter((x) => x !== l.id);
      await Promise.all([save('custom'), save('active')]);
      back();
    }, 'main'), button('Keep it', () => openList(l, back), 'quiet')), 'quiet'));
  page(l.name, back,
    h('p', { class: 'sub' }, 'Tap a word to practise it now. This does not change your revision schedule.'),
    button('Practise 10 random words', () => practice([...l.words].sort(() => Math.random() - 0.5).slice(0, 10), () => openList(l, back), false), 'main', { disabled: !l.words.length }),
    h('div', { class: 'table' }, ...l.words.map((w) => h('button', { type: 'button', class: 'word-row', onclick: () => practice([w], () => openList(l, back), false) },
      h('span', { class: 'han', lang: state.settings.script === 's' ? 'zh-Hans' : 'zh-Hant' }, written(w), otherForm(w) !== written(w) ? h('small', {}, ` ${otherForm(w)}`) : null),
      h('span', {}, w[2]), h('span', { class: 'sub' }, w[3])))),
    foot);
}

function create(back: () => void) {
  const name = h('input', { type: 'text', id: 'name', maxlength: 60, value: `List ${allLists().length - 3}` });
  const text = h('textarea', { id: 'words', rows: 9, placeholder: '苹果 朋友 学校', lang: 'zh', autocapitalize: 'off', spellcheck: 'false' });
  const status = h('div', { 'aria-live': 'polite' });
  const add = button('Add words', async () => {
    add.disabled = true;
    try {
      const p = await parseWords(text.value);
      if (!p.words.length) {
        status.replaceChildren(h('p', { class: 'note hint' }, p.noStrokes.length ? `No stroke data for: ${p.noStrokes.join(', ')}.` : 'No Chinese words found. Type or paste some characters above.'));
        return;
      }
      await addList(name.value.trim() || 'My list', p.words);
      const line = (label: string, xs: string[]) => (xs.length ? h('p', { class: 'note hint' }, `${label}: ${xs.join(', ')}`) : null);
      page('List added', back,
        h('p', { class: 'note good' }, `${p.words.length} word${p.words.length === 1 ? '' : 's'} added.`),
        line('Left out, because there is no stroke data for them', p.noStrokes),
        line('Added without a meaning. The pinyin is put together from single characters, so check it', p.noMeaning),
        line('Lines without Chinese characters were skipped', p.ignored),
        button('Done', back, 'main'));
    } catch {
      status.replaceChildren(h('p', { class: 'note hint' }, 'The words could not be added. Adding new characters needs an internet connection once; check it and try again.'));
    } finally {
      add.disabled = false;
    }
  }, 'main');
  page('New list', back,
    h('section', { class: 'card form' },
      h('label', { for: 'name' }, 'Name'), name,
      h('label', { for: 'words' }, 'Words'), text,
      h('p', { class: 'sub' }, 'Separate words with spaces, commas or new lines. Pinyin and meaning are looked up for you. To set them yourself, put one word on each line: 苹果, píng guǒ, apple'),
      status, add));
}
