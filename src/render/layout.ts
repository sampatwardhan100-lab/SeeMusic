// Fretboard geometry. Pure: maps (string, fret) to canvas pixels.
// Landscape: frets run left-right, strings top-bottom (high string on top).
// Portrait: frets run top-bottom, strings left-right.
// Perspective: "player" puts the nut on the left/top; "viewer" mirrors it.
import type { ViewState } from '../model/normalized';

export interface BoardLayout {
  width: number;
  height: number;
  nStrings: number;
  nFrets: number;
  fretSpacing: number; // px per fret along the neck
  stringSpacing: number; // px between strings across the neck
  point: (string: number, fret: number) => { x: number; y: number };
  nutPoint: (string: number) => { x: number; y: number }; // open-string marker position
  // Pixel coordinate of the nut line and of the far end of the neck, along the fret axis.
  nutAxis: number;
  endAxis: number;
  // Neck bounds across the strings (for drawing the board).
  crossMin: number;
  crossMax: number;
}

export function boardLayout(
  width: number,
  height: number,
  nStrings: number,
  maxFret: number,
  view: Pick<ViewState, 'orientation' | 'perspective'>
): BoardLayout {
  const nFrets = Math.max(12, maxFret);
  const pad = 36;
  const portrait = view.orientation === 'portrait';
  const viewer = view.perspective === 'viewer';

  if (!portrait) {
    const left = pad + 22;
    const right = width - pad;
    const top = pad;
    const bottom = height - pad - 14;
    const fretSpacing = (right - left) / (nFrets + 0.5);
    const stringSpacing = nStrings > 1 ? (bottom - top) / (nStrings - 1) : 0;
    const nutAxis = viewer ? right : left;
    const dir = viewer ? -1 : 1;
    const fretX = (fret: number) => nutAxis + dir * (fret === 0 ? -22 : (fret - 0.5) * fretSpacing);
    const stringY = (s: number) => top + (s - 1) * stringSpacing;
    return {
      width,
      height,
      nStrings,
      nFrets,
      fretSpacing,
      stringSpacing,
      point: (s, f) => ({ x: fretX(f), y: stringY(s) }),
      nutPoint: (s) => ({ x: nutAxis - dir * 22, y: stringY(s) }),
      nutAxis,
      endAxis: nutAxis + dir * nFrets * fretSpacing,
      crossMin: top,
      crossMax: bottom,
    };
  }

  const left = pad;
  const right = width - pad;
  const top = pad + 22;
  const bottom = height - pad;
  const fretSpacing = (bottom - top) / (nFrets + 0.5);
  const stringSpacing = nStrings > 1 ? (right - left) / (nStrings - 1) : 0;
  const nutAxis = viewer ? bottom : top;
  const dir = viewer ? -1 : 1;
  const fretY = (fret: number) => nutAxis + dir * (fret === 0 ? -22 : (fret - 0.5) * fretSpacing);
  const stringX = (s: number) => left + (s - 1) * stringSpacing;
  return {
    width,
    height,
    nStrings,
    nFrets,
    fretSpacing,
    stringSpacing,
    point: (s, f) => ({ x: stringX(s), y: fretY(f) }),
    nutPoint: (s) => ({ x: stringX(s), y: nutAxis - dir * 22 }),
    nutAxis,
    endAxis: nutAxis + dir * nFrets * fretSpacing,
    crossMin: left,
    crossMax: right,
  };
}
