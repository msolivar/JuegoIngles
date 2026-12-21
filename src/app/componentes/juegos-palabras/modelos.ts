import type { PairFirebase } from '../../servicios/firebase-words.service';

export type GamePair = PairFirebase & {
  id: string;
};

export interface LetterCell {
  letter: string;
  hidden: boolean;
  value: string;
  correct: boolean | null;
  isSpace: boolean;
  bankIndex?: number;
}

export interface ExercisePair {
  id: string;
  leftOriginal: string;
  rightOriginal: string;
  meaning: string;
  leftCells: LetterCell[];
  rightCells: LetterCell[];
  completed: boolean;
  errorCount: number;
}
