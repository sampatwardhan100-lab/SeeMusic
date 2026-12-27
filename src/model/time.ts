import type { BpmMap, Ms } from './normalized';

export const TICKS_PER_QUARTER = 960; // alphaTab's playback resolution

export interface TempoPoint {
  tick: number;
  bpm: number;
}

// Returns a function converting a tick to milliseconds, given tempo changes at ticks.
// Tempo holds from each point until the next one.
export function makeTickToMs(points: TempoPoint[]): (tick: number) => Ms {
  const pts = [...points].sort((a, b) => a.tick - b.tick);
  if (!pts.length || pts[0].tick > 0) pts.unshift({ tick: 0, bpm: pts[0]?.bpm ?? 120 });
  // Precompute ms at the start of each segment.
  const startMs: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    const dTicks = pts[i].tick - pts[i - 1].tick;
    startMs.push(startMs[i - 1] + dTicks * msPerTick(pts[i - 1].bpm));
  }
  return (tick: number) => {
    let i = 0;
    while (i + 1 < pts.length && pts[i + 1].tick <= tick) i++;
    return startMs[i] + (tick - pts[i].tick) * msPerTick(pts[i].bpm);
  };
}

export function msPerTick(bpm: number): number {
  return 60000 / bpm / TICKS_PER_QUARTER;
}

export function toBpmMap(points: TempoPoint[], tickToMs: (t: number) => Ms): BpmMap {
  return {
    points: [...points]
      .sort((a, b) => a.tick - b.tick)
      .map((p) => ({ atMs: tickToMs(p.tick), bpm: p.bpm })),
  };
}
