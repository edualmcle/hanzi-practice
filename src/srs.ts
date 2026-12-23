// Spaced repetition: a small variant of the SM-2 algorithm.
export type Rating = 0 | 1 | 2 | 3;
export const RATINGS = ['Again', 'Hard', 'Good', 'Easy'] as const;

export interface Card {
  /** The word as she writes it, so simplified and traditional forms are learned separately. */
  id: string;
  due: number;
  interval: number;
  ease: number;
  reps: number;
  lapses: number;
  added: number;
}

/** Local day number. A new day starts at 4 in the morning, for late sessions. */
export function today(now = new Date()): number {
  return Math.floor((now.getTime() - now.getTimezoneOffset() * 60000 - 4 * 3600000) / 86400000);
}

export const newCard = (id: string, day: number): Card => ({ id, due: day, interval: 0, ease: 2.5, reps: 0, lapses: 0, added: day });

export function review(card: Card, rating: Rating, day: number): Card {
  const c = { ...card };
  if (rating === 0) {
    c.ease = Math.max(1.3, c.ease - 0.2);
    if (c.reps > 0) c.lapses++;
    c.reps = 0;
    c.interval = 0;
    c.due = day;
    return c;
  }
  if (rating === 1) {
    c.ease = Math.max(1.3, c.ease - 0.15);
    c.interval = Math.max(1, Math.round(c.interval * 1.2));
  } else if (rating === 2) {
    c.interval = c.reps === 0 ? 1 : c.reps === 1 ? 3 : Math.max(c.interval + 1, Math.round(c.interval * c.ease));
  } else {
    c.ease = Math.min(3, c.ease + 0.15);
    c.interval = c.reps === 0 ? 3 : c.reps === 1 ? 6 : Math.max(c.interval + 2, Math.round(c.interval * c.ease * 1.3));
  }
  c.interval = Math.min(c.interval, 365);
  c.reps++;
  c.due = day + c.interval;
  return c;
}

export function wait(card: Card, rating: Rating, day: number): string {
  if (rating === 0) return 'later today';
  const d = review(card, rating, day).interval;
  return d === 1 ? 'tomorrow' : d < 14 ? `in ${d} days` : d < 60 ? `in ${Math.round(d / 7)} weeks` : `in ${Math.round(d / 30)} months`;
}
