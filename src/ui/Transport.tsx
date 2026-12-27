import type { Clock } from '../engine/clock';
import type { ClockSnapshot } from './hooks';

export interface TransportActions {
  togglePlay: () => void;
  restart: () => void;
  seek: (ms: number) => void;
  setSpeed: (s: number) => void;
  setLoopA: () => void;
  setLoopB: () => void;
  clearLoop: () => void;
}

function fmt(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function Transport({
  snap,
  duration,
  actions,
  barNumber,
  totalBars,
  clock,
}: {
  snap: ClockSnapshot;
  duration: number;
  actions: TransportActions;
  barNumber: number;
  totalBars: number;
  clock: Clock;
}) {
  void clock;
  const btn = 'rounded-lg border border-neutral-700 px-3 py-1.5 text-sm hover:bg-neutral-800';
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button className="rounded-lg bg-amber-300 px-4 py-2 font-semibold text-neutral-900" onClick={actions.togglePlay}>
          {snap.playing ? 'Pause' : 'Play'}
        </button>
        <button className={btn} onClick={actions.restart}>Restart</button>
        <label className="flex items-center gap-2 text-sm text-neutral-300">
          Speed {snap.speed.toFixed(2)}×
          <input
            type="range"
            min={0.25}
            max={1.5}
            step={0.05}
            value={snap.speed}
            onChange={(e) => actions.setSpeed(Number(e.target.value))}
          />
        </label>
        <div className="flex items-center gap-1">
          <button className={btn} onClick={actions.setLoopA}>Set A</button>
          <button className={btn} onClick={actions.setLoopB}>Set B</button>
          <button className={btn} onClick={actions.clearLoop} disabled={!snap.loop}>Clear loop</button>
          <span className="ml-2 text-xs text-neutral-400">
            {snap.loop ? `Loop ${fmt(snap.loop.startMs)}–${fmt(snap.loop.endMs)}` : 'No loop'}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3 text-sm text-neutral-300">
        <span className="w-12 tabular-nums">{fmt(snap.time)}</span>
        <input
          className="flex-1"
          type="range"
          min={0}
          max={duration || 1}
          step={10}
          value={Math.min(snap.time, duration || 1)}
          onChange={(e) => actions.seek(Number(e.target.value))}
          aria-label="Scrub"
        />
        <span className="w-12 text-right tabular-nums">{fmt(duration)}</span>
      </div>
      <p className="text-xs text-neutral-400">
        Bar {barNumber} of {totalBars}
      </p>
    </div>
  );
}
