// Which frets are on screen. PURE.
// Presets are the fret counts a player picks; zoom steps through them.
import type { ViewState } from '../model/normalized';

export const FRET_PRESETS = [5, 8, 12, 15, 22] as const;

export interface FretWindow {
  start: number;
  end: number;
}

// Where the window should be, given the view and the frets it should keep in sight.
export function targetWindow(
  view: Pick<ViewState, 'visibleFrets' | 'follow' | 'panFret'>,
  nFrets: number,
  focus: number[],
  current: FretWindow
): FretWindow {
  const visible = Math.min(Math.max(3, view.visibleFrets), nFrets);
  const maxStart = Math.max(0, nFrets - visible);
  let start: number;
  if (view.follow) {
    if (focus.length === 0) {
      start = clamp(current.start, 0, maxStart);
    } else {
      const lo = Math.min(...focus);
      const hi = Math.max(...focus);
      start = clamp(Math.round((lo + hi) / 2 - visible / 2), 0, maxStart);
    }
  } else {
    start = clamp(Math.round(view.panFret), 0, maxStart);
  }
  return { start, end: start + visible };
}

// Zoom in or out one preset. The window keeps its start fret where it can.
export function stepZoom(visible: number, nFrets: number, direction: 1 | -1): number {
  const options = [...FRET_PRESETS.filter((p) => p < nFrets), nFrets];
  const current = visible >= nFrets ? nFrets : visible;
  if (direction === 1) {
    // Zoom in = fewer frets.
    const smaller = options.filter((p) => p < current);
    return smaller.length ? smaller[smaller.length - 1] : options[0];
  }
  const bigger = options.filter((p) => p > current);
  return bigger.length ? bigger[0] : nFrets;
}

export function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

// Move the window part of the way to its target. Called once per display frame.
export function stepEase(current: FretWindow, target: FretWindow, rate = 0.16): FretWindow {
  const ease = (a: number, b: number) => (Math.abs(b - a) < 0.005 ? b : a + (b - a) * rate);
  const start = ease(current.start, target.start);
  const end = ease(current.end, target.end);
  return { start, end };
}
