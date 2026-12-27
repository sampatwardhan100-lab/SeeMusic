import { describe, expect, it } from 'vitest';
import { detectPreset, PRESETS, refinger, retuneScore } from '../src/model/instruments';
import type { NormalizedScore, NoteEvent } from '../src/model/normalized';

const note = (midi: number, string: number, fret: number): NoteEvent => ({
  id: `${midi}`,
  measure: 0,
  startMs: 0,
  endMs: 500,
  string,
  fret,
  midiNote: midi,
  velocity: 90,
});

describe('string sets', () => {
  it('ukulele, guitar and bass tunings match the standard sets, string 1 highest', () => {
    const uke = PRESETS.find((p) => p.id === 'ukulele')!;
    expect(uke.labels.join('')).toBe('AECG');
    expect(uke.tuning).toEqual([69, 64, 60, 67]);
    const guitar = PRESETS.find((p) => p.id === 'guitar')!;
    expect(guitar.labels.join('')).toBe('EBGDAE');
    const bass = PRESETS.find((p) => p.id === 'bass')!;
    expect(bass.labels.join('')).toBe('GDAE');
  });
  it('detects a preset regardless of order, else custom', () => {
    expect(detectPreset([40, 45, 50, 55, 59, 64])).toBe('guitar');
    expect(detectPreset([1, 2, 3])).toBe('custom');
  });
});

describe('re-fingering', () => {
  it('keeps the pitch and prefers the current string', () => {
    const guitar = PRESETS.find((p) => p.id === 'guitar')!.tuning;
    // A4 (69) on string 1 of the guitar set (E4 = 64) is fret 5.
    expect(refinger(note(69, 1, 0), guitar, 24)).toEqual({ string: 1, fret: 5 });
  });
  it('returns null when the pitch is out of range for the set', () => {
    const bass = PRESETS.find((p) => p.id === 'bass')!.tuning;
    expect(refinger(note(90, 1, 0), bass, 12)).toBeNull();
  });
  it('retunes a whole score and counts dropped notes', () => {
    const score = {
      title: 't',
      source: { trackName: 'x', trackIndex: 0 },
      tuning: [69, 64, 60, 67],
      capo: 0,
      bpmMap: [],
      measures: [],
      events: [note(69, 1, 0), note(90, 1, 0)],
      chords: [],
      durationMs: 1000,
    } as unknown as NormalizedScore;
    const out = retuneScore(score, PRESETS[1].tuning, 24);
    expect(out.dropped).toBe(0);
    expect(out.shifted).toBe(1);
    const left = retuneScore(score, PRESETS[1].tuning, 24, 'drop');
    expect(left.dropped).toBe(1);
    expect(out.score.tuning).toEqual(PRESETS[1].tuning);
    expect(out.score.events).toHaveLength(2);
  });
});
