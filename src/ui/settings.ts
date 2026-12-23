import { exportBackup, importBackup, save, state, type Settings } from '../store';
import { button, choice, h } from './dom';
import { page } from './page';

declare const __VERSION__: string;

export function settings(back: () => void): void {
  const s = state.settings;
  const set = <K extends keyof Settings>(k: K) => (v: Settings[K]) => {
    s[k] = v;
    void save('settings');
  };
  const item = (title: string, note: string, control: Node) => h('div', { class: 'setting' }, h('div', {}, h('strong', {}, title), note ? h('div', { class: 'sub' }, note) : null), control);
  const status = h('div', { 'aria-live': 'polite' });
  const file = h('input', { type: 'file', accept: '.json,application/json', class: 'hidden', id: 'restore', onchange: async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    status.replaceChildren(h('p', { class: 'note hint' }, `Restoring "${f.name}" replaces everything now in the app.`), h('div', { class: 'actions' },
      button('Restore', async () => {
        try {
          await importBackup(await f.text());
          settings(back);
          document.querySelector('.page')?.append(h('p', { class: 'note good' }, 'Backup restored.'));
        } catch (e) {
          status.replaceChildren(h('p', { class: 'note hint' }, e instanceof Error ? e.message : 'The backup could not be read.'));
        }
      }, 'main'), button('Cancel', () => status.replaceChildren(), 'quiet')));
  } });

  page('Settings', back,
    h('section', { class: 'card' }, h('h2', {}, 'Practice'),
      item('Characters', 'Each form has its own revision schedule.', choice('Characters', [['s', 'Simplified'], ['t', 'Traditional']], s.script, set('script'))),
      item('Checking', 'How strict the hints are.', choice('Checking', [['relaxed', 'Relaxed'], ['normal', 'Normal'], ['strict', 'Strict']], s.strictness, set('strictness'))),
      item('Support', 'Automatic starts by tracing and moves to memory.', choice('Support', [['auto', 'Automatic'], ['trace', 'Trace'], ['guided', 'Guided'], ['memory', 'From memory']], s.support, set('support'))),
      item('New words per day', '', choice('New words per day', [[0, '0'], [3, '3'], [5, '5'], [10, '10'], [20, '20']], s.newPerDay, set('newPerDay'))),
      item('Words per session', '', choice('Words per session', [[5, '5'], [10, '10'], [20, '20'], [0, 'No limit']], s.sessionSize, set('sessionSize')))),
    h('section', { class: 'card' }, h('h2', {}, 'Writing'),
      item('Writing hand', 'Keeps the hints clear of your hand.', choice('Writing hand', [['right', 'Right'], ['left', 'Left']], s.hand, set('hand'))),
      item('Write with', 'Automatic ignores touch once a Pencil has been used.', choice('Write with', [['auto', 'Automatic'], ['pen', 'Pencil only'], ['any', 'Pencil or finger']], s.input, set('input')))),
    h('section', { class: 'card' }, h('h2', {}, 'Backup'),
      h('p', { class: 'sub' }, 'Your lists and progress are stored only on this device. Save a backup now and then.'),
      h('div', { class: 'actions' }, button('Save a backup', () => void saveBackup(status), 'main'), button('Restore a backup', () => file.click(), 'quiet')), file, status),
    h('section', { class: 'card about' }, h('h2', {}, 'About'),
      h('p', {}, 'Hanzi Practice checks handwriting on this device. It has no accounts, no tracking and no advertising. Version ', __VERSION__, '.'),
      h('p', {}, 'Stroke data: Make Me a Hanzi, by way of hanzi-writer-data, derived from fonts by Arphic Technology. Copyright 1999 Arphic Technology Co., Ltd. ', h('a', { href: './data/ARPHICPL.TXT', target: '_blank', rel: 'noopener' }, 'Arphic Public License')),
      h('p', {}, 'Word lists: Complete HSK Vocabulary by Yanis Zafirópulos (MIT License), shortened and corrected.'),
      h('p', {}, 'Definitions: CC-CEDICT, shortened and corrected, under ', h('a', { href: 'https://creativecommons.org/licenses/by-sa/4.0/', target: '_blank', rel: 'noopener' }, 'CC BY-SA 4.0'), '.'),
      h('p', {}, h('a', { href: './LICENSES.txt', target: '_blank', rel: 'noopener' }, 'All licence notices'))));
}

async function saveBackup(status: HTMLElement) {
  const name = `hanzi-practice-${new Date().toISOString().slice(0, 10)}.json`;
  const f = new File([exportBackup()], name, { type: 'application/json' });
  // The share sheet is the only dependable way to save a file from a Home Screen app.
  if (navigator.canShare?.({ files: [f] }) && navigator.maxTouchPoints > 0) {
    try { await navigator.share({ files: [f] }); return; } catch (e) { if (e instanceof DOMException && e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(f);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  status.replaceChildren(h('p', { class: 'note good' }, `Saved as ${name}.`));
}
