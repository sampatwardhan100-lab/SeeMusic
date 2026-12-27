// Fretboard geometry. PURE: maps (string, fret) to screen pixels for each orientation.
// No drawing and no timing here, so it is testable without a canvas.
//
// Conventions
//  - string 1 is the highest-pitched string; string n the lowest.
//  - fret 0 is the nut. Open-string markers sit at fret -OPEN_OFFSET, just in front of the nut.
//  - A fret window [fretStart, fretEnd] is what is on screen. Its left (or top) edge is fretStart.
//    The nut is only drawn when fretStart is 0.
//  - Fret spacing follows equal temperament: fret f sits at 1 - 2^(-f/12) of the scale length.
//
// Orientation switches (all three views share them)
//  - nutRight:        the nut is on the right (horizontal) or at the bottom (vertical).
//  - stringOneBottom: string 1 is at the bottom (horizontal) or on the right (vertical).
//    For the perspective view, nutRight moves the camera to the fret end and stringOneBottom flips the strings.

export type Mode = 'horizontal' | 'vertical' | 'perspective';

export interface Pt {
  x: number;
  y: number;
}

export interface Geometry {
  mode: Mode;
  nStrings: number;
  fretStart: number;
  fretEnd: number;
  hasNut: boolean;
  // Screen position of string s at fret f (f may be fractional or -OPEN_OFFSET for open markers).
  project: (s: number, f: number) => Pt;
  // Fingerboard corners: [string 1 at the start, string n at the start, string n at the end, string 1 at the end].
  board: [Pt, Pt, Pt, Pt];
  // Unit screen vectors: along the neck (window start to end) and across it (from low to high string).
  alongDir: Pt;
  upDir: Pt;
  // Relative size at fret f (1 at the nut). Used to scale markers in perspective.
  scaleAt: (f: number) => number;
}

export const OPEN_OFFSET = 0.3;
export const OPEN_MARKER_FRET = -OPEN_OFFSET;

// Equal-temperament position of fret f along a scale length of 1 (0 = nut).
export function fretPosition(f: number): number {
  return 1 - Math.pow(2, -f / 12);
}

export interface GeometryOptions {
  width: number;
  height: number;
  nStrings: number;
  mode: Mode;
  nutRight: boolean;
  stringOneBottom: boolean;
  fretStart?: number;
  fretEnd: number;
}

const PAD = 40;
// String spread as a fraction of the neck length (about a real neck's proportions).
const CROSS_RATIO = 0.55;

export function buildGeometry(o: GeometryOptions): Geometry {
  const opts = { ...o, fretStart: o.fretStart ?? 0 };
  if (opts.fretEnd <= opts.fretStart) opts.fretEnd = opts.fretStart + 1;
  if (opts.mode === 'perspective') return perspectiveGeometry(opts);
  return flatGeometry(opts);
}

function flatGeometry(o: Required<Omit<GeometryOptions, 'fretStart'>> & { fretStart: number }): Geometry {
  const { width, height, nStrings, mode, nutRight, stringOneBottom, fretStart, fretEnd } = o;
  const pa = fretPosition(fretStart);
  const span = fretPosition(fretEnd) - pa;
  // Fraction of the window length from its start edge. 0 at the start, 1 at the end.
  const frac = (f: number) => (fretPosition(f) - pa) / span;
  const hasNut = fretStart <= 0.001;

  if (mode === 'horizontal') {
    const left = PAD + 30;
    const right = width - PAD;
    const len = right - left;
    // Keep the string spread in proportion to the neck: a real neck is long and narrow.
    const spread = Math.min(height - PAD * 2, Math.max(90, len * CROSS_RATIO));
    const top = (height - spread) / 2;
    const bottom = top + spread;
    const dir = nutRight ? -1 : 1;
    const startX = nutRight ? right : left;
    const x = (f: number) => startX + dir * frac(f) * len;
    const y = (s: number) => {
      const t = (s - 1) / Math.max(1, nStrings - 1);
      return stringOneBottom ? bottom - t * (bottom - top) : top + t * (bottom - top);
    };
    const pad = 12;
    return {
      mode,
      nStrings,
      fretStart,
      fretEnd,
      hasNut,
      project: (s, f) => ({ x: x(f), y: y(s) }),
      board: [
        { x: x(fretStart), y: y(1) - pad * (stringOneBottom ? -1 : 1) },
        { x: x(fretStart), y: y(nStrings) + pad * (stringOneBottom ? -1 : 1) },
        { x: x(fretEnd), y: y(nStrings) + pad * (stringOneBottom ? -1 : 1) },
        { x: x(fretEnd), y: y(1) - pad * (stringOneBottom ? -1 : 1) },
      ],
      alongDir: { x: dir, y: 0 },
      upDir: { x: 0, y: stringOneBottom ? 1 : -1 },
      scaleAt: () => 1,
    };
  }

  // Vertical: the neck runs top to bottom. Nut at the top, or at the bottom when nutRight.
  const top = PAD + 30;
  const bottom = height - PAD;
  const len = bottom - top;
  const spread = Math.min(width - PAD * 2, Math.max(90, len * CROSS_RATIO));
  const left = (width - spread) / 2;
  const right = left + spread;
  const dir = nutRight ? -1 : 1;
  const startY = nutRight ? bottom : top;
  const y = (f: number) => startY + dir * frac(f) * len;
  const x = (s: number) => {
    const t = (s - 1) / Math.max(1, nStrings - 1);
    return stringOneBottom ? right - t * (right - left) : left + t * (right - left);
  };
  const pad = 12;
  const sx = stringOneBottom ? -1 : 1;
  return {
    mode,
    nStrings,
    fretStart,
    fretEnd,
    hasNut,
    project: (s, f) => ({ x: x(s), y: y(f) }),
    board: [
      { x: x(1) - pad * sx, y: y(fretStart) },
      { x: x(nStrings) + pad * sx, y: y(fretStart) },
      { x: x(nStrings) + pad * sx, y: y(fretEnd) },
      { x: x(1) - pad * sx, y: y(fretEnd) },
    ],
    alongDir: { x: 0, y: dir },
    upDir: { x: stringOneBottom ? 1 : -1, y: 0 },
    scaleAt: () => 1,
  };
}

// 3D neck. World units: 1 = scale length. The neck lies in the y = 0 plane,
// nut at z = 0, running toward +z. Strings are spread across x.
function perspectiveGeometry(o: Required<Omit<GeometryOptions, 'fretStart'>> & { fretStart: number }): Geometry {
  const { width, height, nStrings, nutRight, stringOneBottom, fretStart, fretEnd } = o;
  const pa = fretPosition(fretStart);
  const neckLen = fretPosition(fretEnd) - pa;
  const spacing = 0.046; // exaggerated string spacing so the neck reads at a glance
  const halfWidth = (spacing * (nStrings - 1)) / 2;
  const sx = stringOneBottom ? -1 : 1;
  const worldX = (s: number) => sx * ((s - 1) * spacing - halfWidth);
  const worldZ = (f: number) => fretPosition(f) - pa;

  // Normal view: camera behind the nut. nutRight: camera beyond the fret end, looking back.
  const height3d = 0.6;
  const back = 0.42;
  const sign = nutRight ? 1 : -1;
  const camPos = { x: 0, y: height3d, z: (nutRight ? neckLen : 0) + sign * back };
  const target = { x: 0, y: 0, z: neckLen / 2 };
  const fwd = normalize(sub(target, camPos));
  let up = normalize({ x: 0, y: fwd.z, z: -fwd.y });
  if (up.y < 0) up = { x: -up.x, y: -up.y, z: -up.z };
  const r = normalize(cross(up, fwd));

  const camCoords = (wx: number, wy: number, wz: number) => {
    const rel = { x: wx - camPos.x, y: wy - camPos.y, z: wz - camPos.z };
    const depth = dot(rel, fwd);
    return { x: dot(rel, r) / depth, y: dot(rel, up) / depth };
  };
  const rawProject = (s: number, f: number) => camCoords(worldX(s), 0, worldZ(f));

  // Fit the projected neck into the box, keeping the aspect ratio.
  const corners = [rawProject(1, fretStart), rawProject(nStrings, fretStart), rawProject(nStrings, fretEnd), rawProject(1, fretEnd)];
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const margin = 36;
  const scale = Math.min((width - margin * 2) / (maxX - minX), (height - margin * 2) / (maxY - minY));
  const offX = (width - (maxX - minX) * scale) / 2 - minX * scale;
  const offY = (height - (maxY - minY) * scale) / 2 + maxY * scale; // y is flipped on screen
  const toScreen = (p: { x: number; y: number }) => ({ x: p.x * scale + offX, y: offY - p.y * scale });
  const project = (s: number, f: number) => toScreen(rawProject(s, f));

  const pxNut = Math.hypot(project(1, fretStart).x - project(nStrings, fretStart).x, project(1, fretStart).y - project(nStrings, fretStart).y);
  const scaleAt = (f: number) => {
    const a = project(1, f);
    const b = project(nStrings, f);
    const px = Math.hypot(a.x - b.x, a.y - b.y);
    return pxNut > 0 ? px / pxNut : 1;
  };
  const board = [project(1, fretStart), project(nStrings, fretStart), project(nStrings, fretEnd), project(1, fretEnd)] as [Pt, Pt, Pt, Pt];
  const alongDir = unit2(sub2(project(1, fretEnd), project(1, fretStart)));
  const upDir = unit2(sub2(project(1, fretStart), project(nStrings, fretStart)));
  return { mode: 'perspective', nStrings, fretStart, fretEnd, hasNut: fretStart <= 0.001, project, board, alongDir, upDir, scaleAt };
}

interface V3 {
  x: number;
  y: number;
  z: number;
}
const sub = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: V3, b: V3): V3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
function normalize(v: V3): V3 {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}
const sub2 = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const unit2 = (v: Pt): Pt => {
  const l = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / l, y: v.y / l };
};
