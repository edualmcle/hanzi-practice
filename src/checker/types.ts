/** All checker coordinates are in a unit square: x to the right, y down, 0 to 1. */
export type Pt = [number, number];
export type Stroke = Pt[];

export interface RefChar {
  char: string;
  /** Centre line of each stroke, in writing order and writing direction. */
  strokes: Stroke[];
  /** Indexes of the strokes that form the radical, when the data has them. */
  radical?: number[];
}

export type HintKind =
  | 'missing' | 'extra' | 'joined' | 'split' | 'order' | 'direction'
  | 'lookalike' | 'hook' | 'shape' | 'position' | 'proportion' | 'general';

export interface Hint {
  kind: HintKind;
  text: string;
  /** Strokes she wrote that the hint is about. */
  user: number[];
  /** Reference strokes to show as the correct version. */
  ref: number[];
  /** Larger is more important. */
  weight: number;
}

export const STRUCTURAL: HintKind[] = ['missing', 'extra', 'joined', 'split', 'order', 'direction', 'lookalike', 'general'];
export const isStructural = (k: HintKind) => STRUCTURAL.includes(k);
