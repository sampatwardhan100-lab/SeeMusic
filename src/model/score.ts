import type { NormalizedScore } from './normalized';

export function maxFretOf(score: NormalizedScore): number {
  let max = 0;
  for (const e of score.events) if (e.fret > max) max = e.fret;
  return max;
}
