import { describe, expect, it } from 'vitest';
import { makeTickToMs, msPerTick } from '../src/model/time';

describe('tempo mapping', () => {
  it('converts one quarter note at 90 BPM to 666.67 ms', () => {
    const toMs = makeTickToMs([{ tick: 0, bpm: 90 }]);
    expect(toMs(960)).toBeCloseTo(666.6667, 3);
  });

  it('follows a tempo change at a tick', () => {
    const toMs = makeTickToMs([
      { tick: 0, bpm: 60 },
      { tick: 960, bpm: 120 },
    ]);
    expect(toMs(960)).toBeCloseTo(1000, 6);
    expect(toMs(1920)).toBeCloseTo(1500, 6);
  });

  it('msPerTick matches 60000 / bpm / 960', () => {
    expect(msPerTick(120)).toBeCloseTo(60000 / 120 / 960, 9);
  });
});
