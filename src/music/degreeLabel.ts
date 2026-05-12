import type { ScaleDegree } from '../types/recipe';

export function degreeLabel(d: ScaleDegree): string {
  const symbol = d.alteration === 'flat' ? '♭' : d.alteration === 'sharp' ? '♯' : '';
  return `${symbol}${d.degree}`;
}
