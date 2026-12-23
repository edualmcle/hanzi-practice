// Draws characters from the stroke data, so shapes always match what she is taught.
import type { CharData } from '../data';
import type { Stroke } from '../checker/types';
import { length } from '../checker/geometry';
import { svg } from './dom';

/** The data uses a 1024 grid with y pointing up. */
const FLIP = 'translate(0 900) scale(1 -1)';
export const board = (cls = '') => svg('svg', { viewBox: '0 0 1024 1024', class: cls, 'aria-hidden': 'true' });

export function outline(c: CharData, cls: string, mark: number[] = []): SVGGElement {
  return svg('g', { transform: FLIP, class: cls }, ...c.outlines.map((d, i) => svg('path', { d, class: mark.includes(i) ? 'marked' : '' })));
}
export function glyph(c: CharData, cls = 'glyph', mark: number[] = []): SVGSVGElement {
  const s = board(cls);
  s.setAttribute('role', 'img');
  s.removeAttribute('aria-hidden');
  s.setAttribute('aria-label', c.char);
  s.append(outline(c, 'glyph-ink', mark));
  return s;
}
export const pathOf = (s: Stroke) => s.map(([x, y], i) => `${i ? 'L' : 'M'}${(x * 1024).toFixed(1)} ${(y * 1024).toFixed(1)}`).join('');

let uid = 0;
/** Animates strokes one after another inside `target`. Returns a function that stops it. */
export function animate(target: SVGElement, c: CharData, strokes: number[], done: () => void): () => void {
  let frame = 0;
  let stopped = false;
  const g = svg('g', { class: 'anim' });
  target.append(g);
  const next = (n: number) => {
    if (stopped) return;
    if (n === strokes.length) {
      frame = window.setTimeout(() => !stopped && done(), 700);
      return;
    }
    const i = strokes[n];
    const id = `clip${uid++}`;
    // The centre line stops short of the brush tip, so extend it a little at both ends.
    const m = c.strokes[i];
    const ext = (a: number[], b: number[]) => {
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
      return [a[0] + ((a[0] - b[0]) / d) * 0.05, a[1] + ((a[1] - b[1]) / d) * 0.05] as [number, number];
    };
    const line: Stroke = [ext(m[0], m[1]), ...m, ext(m[m.length - 1], m[m.length - 2])];
    const len = length(line) * 1024;
    const p = svg('path', { d: pathOf(line), 'stroke-dasharray': `${len} ${len + 300}`, 'stroke-dashoffset': len, class: 'anim-stroke' });
    g.append(svg('clipPath', { id }, svg('path', { d: c.outlines[i], transform: FLIP })), svg('g', { 'clip-path': `url(#${id})` }, p));
    const time = 260 + len * 0.75;
    let t0 = 0;
    const step = (t: number) => {
      if (stopped) return;
      t0 = t0 || t;
      const k = Math.min(1, (t - t0) / time);
      p.setAttribute('stroke-dashoffset', String(len * (1 - k)));
      if (k < 1) frame = requestAnimationFrame(step);
      else frame = window.setTimeout(() => next(n + 1), 180);
    };
    frame = requestAnimationFrame(step);
  };
  next(0);
  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
    clearTimeout(frame);
    g.remove();
  };
}
