import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadAlphaTabScore, listTracks, normalizeTrack, detectFormat } from '../src/import/alphaTabAdapter';

const bytes = new Uint8Array(readFileSync('fixtures/reference.gp'));

describe('Guitar Pro import (reference ukulele tab)', () => {
  const alpha = loadAlphaTabScore(bytes);
  const tracks = listTracks(alpha);
  const score = normalizeTrack(alpha, tracks[0].index, 'gp');

  it('finds one track with tab', () => {
    expect(tracks).toHaveLength(1);
    expect(tracks[0].hasTab).toBe(true);
  });

  it('uses the reference tuning with string 1 = highest', () => {
    expect(score.tuning).toEqual([67, 60, 64, 69]);
  });

  // Counted directly from alphaTab: 289 notes in 144 non-empty beats across 33 bars.
  // The old prototype reported 144 "events" (beats) and 96 beats total, because it
  // skipped bars with no voice. The new model keeps every bar.
  it('has 289 note events over 33 bars', () => {
    expect(score.events).toHaveLength(289);
    expect(score.measures).toHaveLength(33);
  });

  it('places the first note at 0 ms with the right MIDI pitch', () => {
    const first = score.events[0];
    expect(first.startMs).toBe(0);
    expect(first.midiNote).toBe(score.tuning[first.string - 1] + first.fret);
  });

  it('runs 33 bars of 3/4 at 90 BPM: 99 beats, 66 s', () => {
    expect(score.durationMs).toBeCloseTo(66000, -1);
  });

  it('keeps events sorted by start time', () => {
    for (let i = 1; i < score.events.length; i++) {
      expect(score.events[i].startMs).toBeGreaterThanOrEqual(score.events[i - 1].startMs);
    }
  });
});

describe('format detection', () => {
  it('recognises the supported extensions', () => {
    expect(detectFormat('a.gp')).toBe('gp');
    expect(detectFormat('a.GPX')).toBe('gp');
    expect(detectFormat('a.musicxml')).toBe('musicxml');
    expect(detectFormat('a.mxl')).toBe('musicxml');
    expect(detectFormat('a.mid')).toBe('midi');
    expect(detectFormat('a.txt')).toBeNull();
  });
});
