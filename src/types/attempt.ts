import type { GeneratedMelody } from './melody';

export type PlayerMode = 'dictation' | 'sightSinging' | 'intervalRecognition' | 'scaleDegree';
export type AnswerInterface = 'staff' | 'piano';

export interface Attempt {
  id: string;
  recipeId: string;
  mode: PlayerMode;
  answerInterface: AnswerInterface;
  melody: GeneratedMelody;
  answer: unknown;       // mode-specific; narrowed at scoring time
  score: 0 | 0.5 | 1;
  startedAt: number;
  completedAt: number;
}
