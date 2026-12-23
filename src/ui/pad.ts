// The writing square: Apple Pencil input, palm rejection and ink.
import { resample } from '../checker/geometry';
import type { Pt, Stroke } from '../checker/types';
import type { CharData } from '../data';
import { save, state } from '../store';
import { h, svg } from './dom';
import { animate, board, outline, pathOf } from './glyph';

/** x and y in the unit square, then pen pressure. */
type InkPoint = [number, number, number];
export type Ink = InkPoint[];
export const toStroke = (ink: Ink): Stroke => ink.map(([x, y]) => [x, y] as Pt);

const INK = '#1b2624';
const FADED = '#b3bcb9';
const HALO = '#f2a541';

export class Pad {
  readonly el: HTMLElement;
  private canvas = h('canvas', { class: 'ink' });
  private under = board('layer under');
  private over = board('layer over');
  private ctx = this.canvas.getContext('2d')!;
  private ink: Ink[] = [];
  private marked = new Set<number>();
  private rejected: number | null = null;
  private live: { id: number; type: string; pts: Ink } | null = null;
  private stop: (() => void) | null = null;
  private size = 0;
  private watch: ResizeObserver;
  enabled = true;
  onStroke: (ink: Ink) => void = () => {};
  /** Runs just before a new stroke begins. */
  onStart: () => void = () => {};

  constructor() {
    const grid = svg('g', { class: 'grid' },
      svg('path', { d: 'M512 0V1024M0 512H1024' }), svg('path', { d: 'M0 0L1024 1024M1024 0L0 1024', class: 'diag' }));
    this.under.append(grid);
    this.el = h('div', { class: 'pad' }, this.under, this.canvas, this.over);
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => this.down(e));
    c.addEventListener('pointermove', (e) => this.move(e));
    c.addEventListener('pointerup', (e) => this.up(e));
    c.addEventListener('pointercancel', (e) => this.up(e, true));
    // Keeps Safari from scrolling, zooming, selecting text or starting Scribble here.
    for (const t of ['touchstart', 'touchmove', 'touchend']) this.el.addEventListener(t, (e) => e.cancelable && e.preventDefault(), { passive: false });
    for (const t of ['contextmenu', 'selectstart', 'dragstart']) this.el.addEventListener(t, (e) => e.preventDefault());
    this.watch = new ResizeObserver(() => this.resize());
    this.watch.observe(this.el);
  }

  destroy() {
    this.watch.disconnect();
    this.stop?.();
  }

  private resize() {
    const w = this.el.clientWidth;
    if (!w) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    this.size = w;
    this.canvas.width = this.canvas.height = Math.round(w * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.redraw();
  }

  private point(e: PointerEvent): InkPoint {
    const r = this.canvas.getBoundingClientRect();
    // Mice and some fingers report 0 or a constant; 0.5 gives them an even line.
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5];
  }

  private down(e: PointerEvent) {
    e.preventDefault();
    if (!this.enabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const s = state.settings;
    if (e.pointerType === 'pen' && !s.penSeen) {
      s.penSeen = true;
      void save('settings');
    }
    if (e.pointerType === 'touch') {
      // Once a Pencil has been used, touches are most likely the resting hand.
      if (s.input === 'pen' || (s.input === 'auto' && s.penSeen) || !e.isPrimary) return;
    }
    if (this.live) {
      // A palm can land before the pen does: the pen wins and the palm mark goes.
      if (!(e.pointerType === 'pen' && this.live.type !== 'pen')) return;
      this.live = null;
      this.redraw();
    }
    this.onStart();
    this.live = { id: e.pointerId, type: e.pointerType, pts: [this.point(e)] };
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* not all pointers can be captured */ }
  }

  private move(e: PointerEvent) {
    const l = this.live;
    if (!l || e.pointerId !== l.id) return;
    e.preventDefault();
    const many = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const ev of many.length ? many : [e]) {
      const p = this.point(ev);
      const q = l.pts[l.pts.length - 1];
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.0015) continue;
      l.pts.push([p[0], p[1], q[2] + (p[2] - q[2]) * 0.4]);
      this.segment(l.pts, l.pts.length - 1, INK);
    }
  }

  private up(e: PointerEvent, cancelled = false) {
    const l = this.live;
    if (!l || e.pointerId !== l.id) return;
    this.live = null;
    let len = 0;
    for (let i = 1; i < l.pts.length; i++) len += Math.hypot(l.pts[i][0] - l.pts[i - 1][0], l.pts[i][1] - l.pts[i - 1][1]);
    // Ignore taps, and touches the system took over.
    if (len < 0.015 || (cancelled && l.type !== 'pen')) return this.redraw();
    this.ink.push(l.pts);
    this.onStroke(l.pts);
  }

  private width(pressure: number) { return this.size * (0.011 + 0.026 * Math.min(1, pressure)); }

  private segment(s: Ink, i: number, color: string, extra = 0) {
    const c = this.ctx;
    const k = this.size;
    const [a, b] = [s[i - 1], s[i]];
    const mid = (p: InkPoint, q: InkPoint) => [((p[0] + q[0]) / 2) * k, ((p[1] + q[1]) / 2) * k] as const;
    c.strokeStyle = color;
    c.lineCap = c.lineJoin = 'round';
    c.lineWidth = this.width((a[2] + b[2]) / 2) + extra;
    c.beginPath();
    if (i === 1) c.moveTo(a[0] * k, a[1] * k);
    else c.moveTo(...mid(s[i - 2], a));
    c.quadraticCurveTo(a[0] * k, a[1] * k, ...mid(a, b));
    if (i === s.length - 1) c.lineTo(b[0] * k, b[1] * k);
    c.stroke();
  }

  private redraw() {
    this.ctx.clearRect(0, 0, this.size, this.size);
    this.ink.forEach((s, n) => { if (this.marked.has(n)) for (let i = 1; i < s.length; i++) this.segment(s, i, HALO, this.size * 0.028); });
    this.ink.forEach((s, n) => { for (let i = 1; i < s.length; i++) this.segment(s, i, n === this.rejected ? FADED : INK); });
  }

  get strokes(): Ink[] { return this.ink; }
  set strokes(s: Ink[]) {
    this.ink = [...s];
    this.marked.clear();
    this.rejected = null;
    this.redraw();
  }

  /** Puts a halo behind some of her strokes. */
  mark(user: number[]) {
    this.marked = new Set(user);
    this.redraw();
  }

  /** Fades a stroke that has to be written again; it stays visible until the next one starts. */
  reject(i: number) {
    this.rejected = i;
    this.redraw();
  }

  clearOver() {
    this.stop?.();
    this.stop = null;
    this.over.replaceChildren();
    this.canvas.style.opacity = '';
  }

  ghost(c: CharData | null) {
    this.under.querySelector('.ghost')?.remove();
    if (c) this.under.append(outline(c, 'ghost'));
  }

  /** Shows where a stroke belongs: a blue line with a start dot and an arrow head. */
  model(strokes: Stroke[], numbers?: number[]) {
    strokes.forEach((s, n) => {
      const pts = resample(s, 24);
      const [a, b] = [pts[20], pts[23]];
      const t = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const [x, y] = [b[0] * 1024, b[1] * 1024];
      const wing = (d: number) => `${(x - 46 * Math.cos(t + d)).toFixed(1)} ${(y - 46 * Math.sin(t + d)).toFixed(1)}`;
      this.over.append(svg('g', { class: 'model' },
        svg('path', { d: pathOf(s), class: 'model-line' }),
        svg('path', { d: `M${wing(0.5)}L${x.toFixed(1)} ${y.toFixed(1)}L${wing(-0.5)}`, class: 'model-line solid' })));
      this.dot(s[0], numbers ? String(numbers[n]) : '');
    });
  }

  dot(p: Pt, label = '') {
    this.over.append(svg('circle', { cx: p[0] * 1024, cy: p[1] * 1024, r: 27, class: 'start-dot' }));
    if (label) this.over.append(svg('text', { x: p[0] * 1024, y: p[1] * 1024 + 13, class: 'dot-text' }, label));
  }

  /** Plays strokes over her own faded writing, then restores the view. */
  play(c: CharData, strokes: number[], done: () => void = () => {}) {
    this.clearOver();
    this.canvas.style.opacity = '.18';
    this.stop = animate(this.over, c, strokes, () => {
      this.clearOver();
      done();
    });
  }
}
