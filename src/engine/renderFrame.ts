// PURE: the whole visual state is a function of (score, view, tMs).
// Nothing here reads the clock, React state, or the wall clock. Live preview and
// future offline export both call this with their own time values.
import type { ChordSpan, Measure, Ms, NormalizedScore, NoteEvent, ViewState } from '../model/normalized';

export interface Ghost {
  event: NoteEvent;
  msUntil: number; // 0 = due now, lookaheadMs = furthest ahead
}

export interface FrameModel {
  tMs: Ms;
  measure: number; // index into measures, -1 before the first bar
  active: NoteEvent[]; // sounding at tMs
  ghosts: Ghost[]; // upcoming within the lookahead window
  tabWindow: NoteEvent[]; // events around the playhead, for the tab strip
  chord: ChordSpan | null;
  lowestActiveMidi: number | null; // used for interval labels
}

// Strip covers this much time behind and ahead of the playhead.
export const TAB_BEHIND_MS = 1500;
export const TAB_AHEAD_MS = 4000;

export function renderFrame(score: NormalizedScore, view: ViewState, tMs: Ms): FrameModel {
  const active: NoteEvent[] = [];
  const ghosts: Ghost[] = [];
  const tabWindow: NoteEvent[] = [];

  for (const e of score.events) {
    if (e.startMs > tMs + TAB_AHEAD_MS) break; // events are sorted by start
    if (e.endMs < tMs - TAB_BEHIND_MS) continue;
    if (e.startMs <= tMs && tMs < e.endMs) active.push(e);
    if (e.startMs > tMs && e.startMs <= tMs + view.lookaheadMs) {
      ghosts.push({ event: e, msUntil: e.startMs - tMs });
    }
    tabWindow.push(e);
  }

  let chord: ChordSpan | null = null;
  for (const c of score.chords) {
    if (c.startMs > tMs) break;
    if (tMs < c.endMs) chord = c;
  }

  const measure = measureAt(score.measures, tMs);
  const lowestActiveMidi = active.length ? Math.min(...active.map((e) => e.midiNote)) : null;

  return { tMs, measure, active, ghosts, tabWindow, chord, lowestActiveMidi };
}

// Index of the measure containing tMs, or -1 before the score starts.
export function measureAt(measures: Measure[], tMs: Ms): number {
  let lo = 0;
  let hi = measures.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (measures[mid].startMs <= tMs) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}
