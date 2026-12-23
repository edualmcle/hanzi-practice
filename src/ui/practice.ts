import { checkCharacter, checkNextStroke, match, type CheckResult } from '../checker/check';
import { THRESHOLDS } from '../checker/config';
import { resample } from '../checker/geometry';
import type { Hint, HintKind } from '../checker/types';
import { char, hanOf, lookalikes, type CharData, type Word } from '../data';
import { suggest, type Attempt } from '../session';
import { canSpeak, speak, whenVoicesLoad } from '../speech';
import { newCard, RATINGS, today, wait, type Rating } from '../srs';
import { otherForm, rate, record, state, supportFor, written, type Support } from '../store';
import { button, h, show } from './dom';
import { glyph } from './glyph';
import { Pad, toStroke, type Ink } from './pad';
import { summary, type Outcome } from './summary';

interface Item { word: Word; support: Support; intro: boolean }
interface Slot { data: CharData; ink: Ink[]; attempt: Attempt; result: CheckResult | null; first: boolean }

const SUPPORT: [Support, string][] = [['trace', 'Trace'], ['guided', 'Guided'], ['memory', 'From memory']];

export function practice(words: Word[], exit: () => void, scheduled = true): void {
  const queue: Item[] = words.map((word) => {
    const support = supportFor(word);
    return { word, support, intro: support === 'trace' && state.settings.support === 'auto' };
  });
  const outcomes = new Map<string, Outcome>();
  let total = queue.length;
  let at = 0;

  const pad = new Pad();
  const panel = h('section', { class: 'panel', 'aria-live': 'polite' });
  const tools = h('div', { class: 'tools' });
  const strip = h('div', { class: 'strip' });
  const prompt = h('div', { class: 'prompt' });
  const bar = h('div', { class: 'bar-fill' });
  const levels = h('div', { class: 'choice levels', role: 'group', 'aria-label': 'Support' });
  const count = h('span', { class: 'count' });

  let item!: Item;
  let slots: Slot[] = [];
  let cur = 0;
  let hintStep = 0;
  let rejected = false;
  let fails = 0;
  let mode: 'write' | 'review' | 'rate' = 'write';

  const slot = () => slots[cur];
  const live = () => item.support !== 'memory';
  const strictness = () => state.settings.strictness;

  function leave(finished: boolean) {
    pad.destroy();
    if (finished || outcomes.size) summary([...outcomes.values()], exit);
    else exit();
  }

  function start(): void {
    if (at >= queue.length) return leave(true);
    item = queue[at];
    slots = hanOf(written(item.word)).map((c) => char(c)).filter((d): d is CharData => !!d).map((data) => fresh(data));
    if (!slots.length) {
      at++;
      return start();
    }
    cur = 0;
    bar.style.width = `${(100 * at) / total}%`;
    count.textContent = `${at + 1} of ${total}`;
    open();
  }

  const fresh = (data: CharData): Slot => ({ data, ink: [], result: null, first: true, attempt: { hints: [], helped: 0, retries: 0, strokes: data.strokes.length } });

  function open() {
    mode = 'write';
    hintStep = fails = 0;
    rejected = false;
    slot().ink = [];
    slot().result = null;
    pad.enabled = true;
    pad.clearOver();
    pad.strokes = [];
    pad.ghost(item.support === 'trace' ? slot().data : null);
    drawPrompt();
    drawStrip();
    drawTools();
    const n = slot().data.strokes.length;
    say(item.support === 'trace' ? `Write over the pale character. It has ${n} stroke${n === 1 ? '' : 's'}.`
      : item.support === 'guided' ? 'Write it stroke by stroke. Hints appear as you go.'
      : 'Write it from memory, then tap Check.', 'plain');
  }

  function say(text: string, kind: 'plain' | 'good' | 'hint', ...more: (Node | null)[]) {
    panel.replaceChildren(h('div', { class: `note ${kind}` }, h('p', {}, text)), ...(more.filter(Boolean) as Node[]));
  }

  function drawPrompt() {
    const [, , pinyin, meaning] = item.word;
    prompt.replaceChildren(h('div', { class: 'grow' },
      h('div', { class: 'pinyin', lang: 'zh-Latn' }, pinyin),
      h('div', { class: 'meaning' }, meaning || 'No meaning saved for this word')));
    drawListen();
    levels.replaceChildren(...SUPPORT.map(([v, label]) => button(label, () => {
      if (mode !== 'write' || v === item.support) return;
      item.support = v;
      item.intro = false;
      open();
    }, 'seg', { 'aria-pressed': String(v === item.support) })));
  }

  function drawListen() {
    const s = state.settings.script;
    if (!item || prompt.querySelector('.listen') || !canSpeak(s)) return;
    prompt.append(button('Listen', () => speak(written(item.word), s), 'quiet small listen'));
  }

  function drawStrip() {
    strip.replaceChildren();
    if (slots.length < 2) return;
    slots.forEach((s, i) => {
      const finished = !!s.result;
      strip.append(h('div', { class: `cell ${i === cur ? 'now' : ''}`, 'aria-label': `Character ${i + 1}${finished ? ', written' : ''}` },
        finished ? glyph(s.data) : String(i + 1)));
    });
  }

  function drawTools() {
    tools.replaceChildren();
    if (mode !== 'write') return;
    const none = pad.strokes.length === 0;
    tools.append(
      button('Hint', hint, 'quiet'),
      button('Undo', () => { dropRejected(); pad.strokes = pad.strokes.slice(0, -1); pad.clearOver(); drawTools(); }, 'quiet', { disabled: none }),
      button('Clear', () => { rejected = false; pad.strokes = []; pad.clearOver(); drawTools(); }, 'quiet', { disabled: none }),
    );
    if (!live()) tools.append(button('Check', finish, 'main', { disabled: none }));
  }

  function dropRejected() {
    if (!rejected) return;
    rejected = false;
    pad.strokes = pad.strokes.slice(0, -1);
  }

  pad.onStart = () => {
    pad.clearOver();
    dropRejected();
  };

  pad.onStroke = (ink) => {
    hintStep = 0;
    if (!live()) return drawTools();
    const s = slot();
    const k = pad.strokes.length - 1;
    const r = checkNextStroke(s.data, pad.strokes.slice(0, k).map(toStroke), toStroke(ink), strictness());
    if (r.ok) {
      fails = 0;
      if (k + 1 === s.data.strokes.length) return finish();
      if (r.hint) say(r.hint.text, 'hint');
      else say(`Good. ${k + 1} of ${s.data.strokes.length} strokes.`, 'good');
    } else {
      fails++;
      if (s.first) s.attempt.retries++, s.attempt.hints.push(r.hint!);
      rejected = true;
      pad.reject(k);
      say(r.hint!.text, 'hint', h('p', { class: 'sub' }, 'Your stroke stays until you write it again.'));
      if (fails > 1) pad.model([place(k)], [k + 1]);
      else pad.dot(place(k)[0], String(k + 1));
    }
    drawTools();
  };

  /** A reference stroke, moved to fit the size and place of what she has written so far. */
  function place(i: number) {
    const s = slot();
    const base = rejected ? pad.strokes.slice(0, -1) : pad.strokes;
    if (item.support === 'trace' || base.length < 2) return s.data.strokes[i];
    return checkCharacter(s.data, base.map(toStroke), { strictness: 'relaxed' }).placed(i);
  }

  /** The first stroke she has not written yet. */
  function nextStroke(): number {
    const s = slot();
    const n = pad.strokes.length - (rejected ? 1 : 0);
    if (live()) return n;
    if (!n) return 0;
    const m = match(pad.strokes.map((x) => resample(toStroke(x), 20)), s.data.strokes.map((x) => resample(x, 20)), THRESHOLDS.relaxed);
    return m.missing.length ? Math.min(...m.missing) : -1;
  }

  function hint() {
    const s = slot();
    const i = nextStroke();
    pad.clearOver();
    if (i < 0) return say('All the strokes seem to be there. Tap Check when you are ready.', 'plain');
    hintStep = Math.min(3, hintStep + 1);
    // The number of strokes is already shown when tracing, so skip that step.
    if (hintStep === 1 && item.support === 'trace') hintStep = 2;
    if (s.first && item.support !== 'trace') s.attempt.helped = Math.max(s.attempt.helped, hintStep);
    const n = s.data.strokes.length;
    if (hintStep === 1) say(`It has ${n} stroke${n === 1 ? '' : 's'}. Tap Hint again to see where stroke ${i + 1} starts.`, 'plain');
    else if (hintStep === 2) {
      pad.dot(place(i)[0], String(i + 1));
      say(`Stroke ${i + 1} starts at the dot. Tap Hint again to see the whole stroke.`, 'plain');
    } else {
      pad.model([place(i)], [i + 1]);
      say(`This is stroke ${i + 1}. Follow the arrow.`, 'plain');
      hintStep = 2;
    }
  }

  function finish() {
    const s = slot();
    dropRejected();
    pad.clearOver();
    mode = 'review';
    pad.enabled = false;
    s.ink = pad.strokes;
    const r = checkCharacter(s.data, s.ink.map(toStroke), { strictness: strictness(), lookalikes: lookalikes(s.data.char) });
    // Stroke by stroke she has already been told about structure, so only appearance is new.
    if (live()) r.hints = r.hints.filter((x) => !['order', 'missing', 'extra', 'general'].includes(x.kind));
    s.result = r;
    if (s.first) {
      s.first = false;
      if (!live()) s.attempt.hints = r.all;
      record(s.data.char, [...new Set<HintKind>(live() ? [...s.attempt.hints, ...r.hints].map((x) => x.kind) : r.all.map((x) => x.kind))]);
    }
    drawStrip();
    review();
  }

  function review() {
    const s = slot();
    const r = s.result!;
    tools.replaceChildren();
    const clean = !r.hints.length;
    const redo = s.attempt.retries;
    const verdict = live() && redo ? `Done. ${redo === 1 ? 'One stroke' : `${redo} strokes`} needed another try.` : r.praise || 'Done.';
    const lines = clean
      ? [h('div', { class: 'note good' }, h('p', {}, verdict))]
      : [r.praise && !(live() && redo) ? h('p', { class: 'praise' }, r.praise) : null, ...r.hints.map((x, i) => hintCard(x, i, r))];
    const last = cur + 1 >= slots.length;
    const go = h('div', { class: 'compare' }, glyph(s.data, 'glyph big', r.hints[0]?.ref ?? []), h('div', { class: 'actions' },
      button('Try again', () => open(), 'quiet'),
      button('Watch strokes', () => pad.play(s.data, s.data.strokes.map((_, i) => i), () => { if (r.hints[0]) point(r.hints[0], r); }), 'quiet'),
      last ? null : button('Next character', () => { cur++; open(); }, 'main')));
    panel.replaceChildren(...(lines.filter(Boolean) as Node[]), go);
    if (last) panel.append(rating());
    if (r.hints[0]) point(r.hints[0], r);
  }

  function hintCard(x: Hint, i: number, r: CheckResult) {
    return h('button', { type: 'button', class: 'note hint tap', 'aria-pressed': String(i === 0), onclick: (e: Event) => {
      panel.querySelectorAll('.tap').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      point(x, r);
    } }, h('p', {}, x.text), r.hints.length > 1 ? h('span', { class: 'see' }, 'Show') : null);
  }

  /** Highlights her stroke and draws the correct one next to it. */
  function point(x: Hint, r: CheckResult) {
    pad.clearOver();
    pad.mark(x.user);
    const refs = x.kind === 'position' && x.ref.length > 2 ? x.ref : x.ref.slice(0, x.kind === 'missing' ? 9 : 2);
    pad.model(refs.map((i) => r.placed(i)), refs.map((i) => i + 1));
  }

  function rating(): HTMLElement {
    const id = written(item.word);
    const box = h('div', { class: 'rating' });
    const alt = otherForm(item.word);
    if (alt !== id) box.append(h('p', { class: 'sub' }, `${state.settings.script === 's' ? 'Traditional' : 'Simplified'} form: `, h('span', { class: 'alt', lang: state.settings.script === 's' ? 'zh-Hant' : 'zh-Hans' }, alt)));
    if (item.intro) {
      box.append(button('Continue', () => {
        note(null);
        // First met by tracing; it comes back later in this session without the outline.
        const back = { word: item.word, support: 'guided' as Support, intro: false };
        queue.splice(Math.min(queue.length, at + 4), 0, back);
        total = queue.length;
        at++;
        start();
      }, 'main'));
      return box;
    }
    const card = state.cards.get(id);
    if (!scheduled) {
      box.append(button('Continue', () => { note(null); at++; start(); }, 'main'));
      return box;
    }
    const best = Math.min(item.support === 'memory' ? 3 : 2, suggest(slots.map((s) => s.attempt), (card?.reps ?? 0) >= 2)) as Rating;
    box.append(h('p', { class: 'ask' }, 'How well did you know it?'), h('div', { class: 'rates' }, ...RATINGS.map((label, i) => {
      const r = i as Rating;
      return h('button', { type: 'button', class: `btn rate ${r === best ? 'main' : 'quiet'}`, onclick: () => choose(r) },
        label, h('small', {}, wait(card ?? newCard(id, today()), r, today())), r === best ? h('small', { class: 'tag' }, 'suggested') : null);
    })));
    return box;
  }

  function note(r: Rating | null) {
    const id = written(item.word);
    const old = outcomes.get(id);
    const hints = slots.flatMap((s) => s.attempt.hints);
    const chars = slots.filter((s) => s.attempt.hints.length || s.attempt.helped > 1).map((s) => s.data.char);
    outcomes.set(id, { word: item.word, rating: old?.rating === 0 ? 0 : r ?? old?.rating ?? null, hints: [...(old?.hints ?? []), ...hints], revisit: [...new Set([...(old?.revisit ?? []), ...chars])] });
  }

  let busy = false;
  async function choose(r: Rating) {
    if (busy) return;
    busy = true;
    try {
      await rate(item.word, r);
    } finally {
      busy = false;
    }
    note(r);
    if (r === 0) {
      queue.splice(Math.min(queue.length, at + 5), 0, { word: item.word, support: state.settings.support === 'auto' ? 'guided' : item.support, intro: false });
      total = queue.length;
    }
    at++;
    start();
  }

  show(h('main', { class: `practice ${state.settings.hand}` },
    h('header', { class: 'top' }, button('Finish', () => leave(false), 'quiet small'), h('div', { class: 'bar', 'aria-hidden': 'true' }, bar), count),
    h('div', { class: 'side' }, prompt, strip, levels, panel),
    h('div', { class: 'stage' }, pad.el, tools)));
  start();
  whenVoicesLoad(drawListen);
}
