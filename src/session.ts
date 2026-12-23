// Pure session logic, separate from the screen so it can be tested.
import { isStructural, type Hint } from './checker/types';
import type { Rating } from './srs';

/** What happened the first time she wrote one character of a word. */
export interface Attempt {
  hints: Hint[];
  /** 0 none, 1 stroke count, 2 starting point, 3 whole stroke or animation. */
  helped: number;
  /** Strokes that had to be repeated in guided or trace mode. */
  retries: number;
  strokes: number;
}

/** Suggests a rating; the word is only as strong as its weakest character. */
export function suggest(attempts: Attempt[], known: boolean): Rating {
  let r: Rating = known ? 3 : 2;
  for (const a of attempts) {
    const structural = a.hints.filter((h) => isStructural(h.kind));
    const missing = structural.filter((h) => h.kind === 'missing').reduce((n, h) => n + h.ref.length, 0);
    let s: Rating = 3;
    if (a.hints.some((h) => h.kind === 'general') || missing > Math.max(1, a.strokes / 3) || a.helped === 3 || a.retries > Math.max(2, a.strokes / 3)) s = 0;
    else if (structural.length > 0 || a.helped > 0 || a.retries > 0) s = 1;
    else if (a.hints.length) s = 2;
    r = Math.min(r, s) as Rating;
  }
  return r;
}
