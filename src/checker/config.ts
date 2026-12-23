/**
 * Every strictness threshold in one place.
 * Distances are fractions of the writing square; angles are degrees.
 */
export type Strictness = 'relaxed' | 'normal' | 'strict';

export interface Thresholds {
  /** Highest cost at which a written stroke still counts as a given reference stroke. */
  match: number;
  /** Same, for one stroke at a time, when less is known about her size and placement. */
  matchLive: number;
  /** How far a stroke's centre may drift, once overall size and placement are allowed for. */
  position: number;
  /** Same, for a whole component such as the left part. */
  groupPosition: number;
  /** A stroke is too short / too long beyond these multiples of its expected length. */
  tooShort: number;
  tooLong: number;
  /** Two strokes that should differ in length: flag when their ratio falls below this. */
  pairRatio: number;
  /** How different the form of one stroke may be, after moving and scaling it into place. */
  shape: number;
  /** Whether to mention missing hooks. */
  hooks: boolean;
}

export const THRESHOLDS: Record<Strictness, Thresholds> = {
  relaxed: { match: 0.2, matchLive: 0.24, position: 0.15, groupPosition: 0.12, tooShort: 0.45, tooLong: 2.1, pairRatio: 0.88, shape: 0.15, hooks: false },
  normal: { match: 0.18, matchLive: 0.2, position: 0.11, groupPosition: 0.085, tooShort: 0.58, tooLong: 1.7, pairRatio: 0.97, shape: 0.115, hooks: true },
  strict: { match: 0.16, matchLive: 0.17, position: 0.08, groupPosition: 0.06, tooShort: 0.7, tooLong: 1.42, pairRatio: 1.05, shape: 0.085, hooks: true },
};

/** At most this many hints per attempt. */
export const MAX_HINTS = 2;
