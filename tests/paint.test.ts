import { describe, expect, it } from 'vitest';
import { drawFretboard, modeOf } from '../src/render/drawFretboard';
import { DEFAULT_VIEW, type NormalizedScore, type ViewState } from '../src/model/normalized';
import { renderFrame } from '../src/engine/renderFrame';

// Records every draw call so we can check the painter runs for each style without a real canvas.
function recordingContext() {
  const calls: string[] = [];
  const noop = () => undefined;
  const handler: ProxyHandler<object> = {
    get(_t, prop) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
        return () => ({ addColorStop: noop });
      }
      if (prop === 'measureText') return () => ({ width: 10 });
      return (...args: unknown[]) => {
        calls.push(String(prop));
        void args;
        return undefined;
      };
    },
    set() {
      return true;
    },
  };
  return { ctx: new Proxy({}, handler) as unknown as CanvasRenderingContext2D, calls };
}

const score: NormalizedScore = {
  title: 't',
  source: { format: 'gp', trackName: 'x', trackIndex: 0 },
  tuning: [64, 59, 55, 50, 45, 40],
  capo: 0,
  bpmMap: { points: [{ atMs: 0, bpm: 120 }] },
  measures: [{ index: 0, number: 1, startMs: 0, endMs: 2000, timeSig: { num: 4, den: 4 } }],
  events: [
    { id: 'a', measure: 0, startMs: 0, endMs: 900, string: 1, fret: 3, midiNote: 67, velocity: 90, bendPoints: [{ tMs: 0, semitones: 2, raw: 4 }] },
    { id: 'b', measure: 0, startMs: 1000, endMs: 1800, string: 6, fret: 0, midiNote: 40, velocity: 90, vibrato: 'slight' },
  ],
  chords: [],
  durationMs: 2000,
};

describe('fretboard painter', () => {
  const styles: ViewState['style'][] = ['wood', 'flat'];
  const orientations: ViewState['orientation'][] = ['landscape', 'portrait', 'perspective'];
  for (const style of styles) {
    for (const orientation of orientations) {
      it(`draws ${style} / ${orientation} without errors`, () => {
        const view: ViewState = { ...DEFAULT_VIEW, style, orientation };
        const { ctx, calls } = recordingContext();
        const frame = renderFrame(score, view, 500);
        expect(() => drawFretboard(ctx, frame, { view, tuning: score.tuning, win: { start: 0, end: 12 }, nFrets: 12 }, 1200, 700)).not.toThrow();
        expect(calls).toContain('stroke');
        expect(calls).toContain('arc');
      });
    }
  }
  it('maps orientations to geometry modes', () => {
    expect(modeOf({ ...DEFAULT_VIEW, orientation: 'landscape' })).toBe('horizontal');
    expect(modeOf({ ...DEFAULT_VIEW, orientation: 'portrait' })).toBe('vertical');
    expect(modeOf({ ...DEFAULT_VIEW, orientation: 'perspective' })).toBe('perspective');
  });
});
