import { useEffect, useState } from 'react';
import type { Clock } from '../engine/clock';

export interface ClockSnapshot {
  time: number;
  playing: boolean;
  speed: number;
  loop: { startMs: number; endMs: number } | null;
}

// Coarse subscription for React controls. Updates at most every `intervalMs`
// so the UI does not re-render at 60fps. The canvases read the clock directly.
export function useClockSnapshot(clock: Clock, intervalMs = 100): ClockSnapshot {
  const read = (): ClockSnapshot => ({
    time: clock.now(),
    playing: clock.isPlaying(),
    speed: clock.getSpeed(),
    loop: clock.getLoop(),
  });
  const [snap, setSnap] = useState<ClockSnapshot>(read);
  useEffect(() => {
    let last = 0;
    const unsub = clock.subscribe(() => {
      const now = performance.now();
      const forced = !clock.isPlaying();
      if (forced || now - last >= intervalMs) {
        last = now;
        setSnap(read());
      }
    });
    setSnap(read());
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clock, intervalMs]);
  return snap;
}
