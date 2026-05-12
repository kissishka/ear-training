/**
 * Pure helpers for StaffAnswerInterface — extracted so the component file
 * exports only its component (react-refresh/only-export-components).
 */

import type { Alteration } from '../types/recipe';

const TREBLE_BASE = [
  57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84,
] as const;
const TREBLE_BASE_OFFSET = 4;
const TREBLE_POS_MIN = -4;
const TREBLE_POS_MAX = 12;

export function staffPositionToBaseMidi(position: number): number {
  const clamped = Math.max(TREBLE_POS_MIN, Math.min(TREBLE_POS_MAX, position));
  return TREBLE_BASE[clamped + TREBLE_BASE_OFFSET] as number;
}

export function alterationToOffset(alteration: Alteration): number {
  if (alteration === 'flat') return -1;
  if (alteration === 'sharp') return 1;
  return 0;
}
