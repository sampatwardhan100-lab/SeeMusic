import { describe, expect, it } from 'vitest';
import { stepEase, stepZoom, targetWindow } from '../src/render/fretWindow';
import { DEFAULT_VIEW } from '../src/model/normalized';

const view = { ...DEFAULT_VIEW, visibleFrets: 8, follow: true, panFret: 0 };

describe('fret window', () => {
  it('centres the window on the frets in use', () => {
    const w = targetWindow(view, 22, [14, 16], { start: 0, end: 8 });
    expect(w.end - w.start).toBe(8);
    expect(w.start).toBeLessThanOrEqual(14);
    expect(w.end).toBeGreaterThanOrEqual(16);
  });
  it('never runs past the last fret', () => {
    const w = targetWindow(view, 12, [12], { start: 0, end: 8 });
    expect(w.end).toBeLessThanOrEqual(12);
  });
  it('manual window uses the pan position', () => {
    const w = targetWindow({ ...view, follow: false, panFret: 6 }, 22, [1], { start: 0, end: 8 });
    expect(w.start).toBe(6);
  });
  it('zoom steps through the presets', () => {
    expect(stepZoom(8, 22, 1)).toBe(5);
    expect(stepZoom(8, 22, -1)).toBe(12);
    expect(stepZoom(22, 22, -1)).toBe(22);
  });
  it('easing moves toward the target and lands on it', () => {
    let w = { start: 0, end: 8 };
    for (let i = 0; i < 200; i++) w = stepEase(w, { start: 10, end: 18 });
    expect(w.start).toBeCloseTo(10, 2);
    expect(w.end).toBeCloseTo(18, 2);
  });
});
