import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadAlphaTabScore, listTracks, normalizeTrack } from '../src/import/alphaTabAdapter';
import { renderFrame, measureAt } from '../src/engine/renderFrame';
import { Clock } from '../src/engine/clock';
import { DEFAULT_VIEW } from '../src/model/normalized';

const alpha = loadAlphaTabScore(new Uint8Array(readFileSync('fixtures/reference.gp')));
const score = normalizeTrack(alpha, listTracks(alpha)[0].index, 'gp');

describe('renderFrame is a pure function of time', () => {
  it('returns identical frames for the same time', () => {
    const a = renderFrame(score, DEFAULT_VIEW, 1234);
    const b = renderFrame(score, DEFAULT_VIEW, 1234);
    expect(b).toEqual(a);
  });

  it('shows the first notes as active at t=0 and ghosts ahead within the lookahead', () => {
    const f = renderFrame(score, DEFAULT_VIEW, 0);
    expect(f.active.length).toBeGreaterThan(0);
    for (const g of f.ghosts) {
      expect(g.msUntil).toBeGreaterThan(0);
      expect(g.msUntil).toBeLessThanOrEqual(DEFAULT_VIEW.lookaheadMs);
    }
  });

  it('gives no ghost beyond the lookahead window', () => {
    const t = score.events[10].startMs - 2000;
    const f = renderFrame(score, DEFAULT_VIEW, t);
    expect(f.ghosts.every((g) => g.msUntil <= DEFAULT_VIEW.lookaheadMs)).toBe(true);
  });

  it('finds the measure containing a time', () => {
    expect(measureAt(score.measures, -1)).toBe(-1);
    expect(measureAt(score.measures, score.measures[5].startMs + 1)).toBe(5);
  });
});

describe('Clock', () => {
  it('seeks, pauses and clamps to the duration', () => {
    const clock = new Clock(() => 0);
    clock.setDuration(10000);
    clock.seek(4000);
    expect(clock.now()).toBe(4000);
    clock.seek(99999);
    expect(clock.now()).toBe(10000);
    clock.seek(-5);
    expect(clock.now()).toBe(0);
  });

  it('ignores loops whose end is not after the start', () => {
    const clock = new Clock(() => 0);
    clock.setLoop({ startMs: 500, endMs: 500 });
    expect(clock.getLoop()).toBeNull();
  });

  it('clamps speed to 0.25 to 1.5', () => {
    const clock = new Clock(() => 0);
    clock.setSpeed(5);
    expect(clock.getSpeed()).toBe(1.5);
    clock.setSpeed(0.01);
    expect(clock.getSpeed()).toBe(0.25);
  });
});
