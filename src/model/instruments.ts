// String sets and fingering. PURE.
// Tunings are MIDI pitches, string 1 (highest) first.
import type { NoteEvent } from './normalized';

export interface InstrumentPreset {
  id: 'ukulele' | 'guitar' | 'bass';
  name: string;
  tuning: number[];
  labels: string[];
}

export const PRESETS: InstrumentPreset[] = [
  { id: 'ukulele', name: 'Ukulele GCEA', tuning: [69, 64, 60, 67], labels: ['A', 'E', 'C', 'G'] },
  { id: 'guitar', name: 'Guitar EADGBE', tuning: [64, 59, 55, 50, 45, 40], labels: ['E', 'B', 'G', 'D', 'A', 'E'] },
  { id: 'bass', name: 'Bass EADG', tuning: [43, 38, 33, 28], labels: ['G', 'D', 'A', 'E'] },
];

export function presetFor(id: InstrumentPreset['id']): InstrumentPreset {
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0];
}

// Match an imported tuning to a preset (order-insensitive). Otherwise it is a custom set.
export function detectPreset(tuning: number[]): InstrumentPreset['id'] | 'custom' {
  for (const p of PRESETS) if (sameSet(p.tuning, tuning)) return p.id;
  return 'custom';
}

function sameSet(a: number[], b: number[]) {
  if (a.length !== b.length) return false;
  const sa = [...a].sort((x, y) => x - y);
  const sb = [...b].sort((x, y) => x - y);
  return sa.every((v, i) => v === sb[i]);
}

// Re-finger every note for a new string set. Keeps the note's pitch. Prefers the string it
// was on, then the lowest fret. Returns null for a note the new set cannot play in range.
export function refinger(event: NoteEvent, tuning: number[], maxFret: number): { string: number; fret: number } | null {
  let best: { string: number; fret: number; cost: number } | null = null;
  for (let s = 1; s <= tuning.length; s++) {
    const fret = event.midiNote - tuning[s - 1];
    if (fret < 0 || fret > maxFret) continue;
    const cost = fret + (s === event.string ? 0 : 1.5);
    if (!best || cost < best.cost) best = { string: s, fret, cost };
  }
  return best ? { string: best.string, fret: best.fret } : null;
}

// 'octave': a note the set cannot reach is moved by whole octaves until it fits.
// 'drop': the note is left out and counted.
export type OutOfRange = 'octave' | 'drop';

export function refingerAll(
  events: NoteEvent[],
  tuning: number[],
  maxFret: number,
  mode: OutOfRange = 'octave'
): { events: NoteEvent[]; dropped: number; shifted: number } {
  let dropped = 0;
  let shifted = 0;
  const out: NoteEvent[] = [];
  for (const e of events) {
    let pos = refinger(e, tuning, maxFret);
    let midi = e.midiNote;
    if (!pos && mode === 'octave') {
      for (const shift of [-12, 12, -24, 24, -36, 36]) {
        pos = refinger({ ...e, midiNote: e.midiNote + shift }, tuning, maxFret);
        if (pos) {
          midi = e.midiNote + shift;
          shifted += 1;
          break;
        }
      }
    }
    if (!pos) {
      dropped += 1;
      continue;
    }
    out.push({ ...e, midiNote: midi, string: pos.string, fret: pos.fret });
  }
  return { events: out, dropped, shifted };
}

// A copy of the score re-fingered for another string set. Pitches, timing and chords are unchanged.
export function retuneScore(
  score: import('./normalized').NormalizedScore,
  tuning: number[],
  maxFret: number,
  mode: OutOfRange = 'octave'
): { score: import('./normalized').NormalizedScore; dropped: number; shifted: number } {
  const { events, dropped, shifted } = refingerAll(score.events, tuning, maxFret, mode);
  return { score: { ...score, tuning: [...tuning], events }, dropped, shifted };
}
