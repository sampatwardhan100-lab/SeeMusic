import { describe, expect, it } from 'vitest';
import { buildGeometry, fretPosition } from '../src/render/fretboard/geometry';

const base = { width: 1200, height: 600, nStrings: 6, nFrets: 22 };
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('equal-temperament fret spacing', () => {
  it('places fret 12 at half the scale length', () => {
    expect(fretPosition(12)).toBeCloseTo(0.5, 6);
  });
  it('bunches frets toward the body', () => {
    expect(fretPosition(2) - fretPosition(1)).toBeGreaterThan(fretPosition(13) - fretPosition(12));
  });
});

describe('horizontal orientation', () => {
  const g = buildGeometry({ ...base, mode: 'horizontal', mirrored: false });
  it('nut on the left, far end on the right', () => {
    expect(g.project(1, 0).x).toBeLessThan(g.project(1, 22).x);
  });
  it('string 1 is at the top', () => {
    expect(g.project(1, 5).y).toBeLessThan(g.project(6, 5).y);
  });
  it('open markers sit just in front of the nut', () => {
    expect(g.project(1, -0.6).x).toBeLessThan(g.project(1, 0).x);
  });
});

describe('vertical orientation', () => {
  const g = buildGeometry({ ...base, mode: 'vertical', mirrored: false });
  it('nut at the top, far end at the bottom', () => {
    expect(g.project(1, 0).y).toBeLessThan(g.project(1, 22).y);
  });
  it('string 1 is on the left', () => {
    expect(g.project(1, 5).x).toBeLessThan(g.project(6, 5).x);
  });
});

describe('perspective orientation', () => {
  const g = buildGeometry({ ...base, mode: 'perspective', mirrored: false });
  it('keeps every board corner inside the canvas', () => {
    for (const p of g.board) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(base.width);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(base.height);
    }
  });
  it('frets get smaller on screen as the neck recedes', () => {
    const near = dist(g.project(1, 1), g.project(6, 1));
    const far = dist(g.project(1, 12), g.project(6, 12));
    expect(near).toBeGreaterThan(far);
  });
  it('fret wires bunch up toward the far end', () => {
    const a = dist(g.project(1, 1), g.project(1, 0));
    const b = dist(g.project(1, 13), g.project(1, 12));
    expect(a).toBeGreaterThan(b);
  });
  it('mirrored view puts the nut on the opposite side', () => {
    const m = buildGeometry({ ...base, mode: 'perspective', mirrored: true });
    const nutY = g.project(1, 0).y;
    const mirNutY = m.project(1, 0).y;
    expect(Math.sign(mirNutY - base.height / 2)).not.toBe(Math.sign(nutY - base.height / 2));
  });
});
