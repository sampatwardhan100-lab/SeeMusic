// Fretboard geometry. PURE: maps (string, fret) to screen pixels for each orientation.
// No drawing and no timing here, so it is testable without a canvas.
//
// Conventions
//  - string 1 is the highest-pitched string; string n the lowest.
//  - fret 0 is the nut. Negative fret values (down to -0.6) sit just in front of the nut,
//    which is where open-string markers go.
//  - Fret spacing follows equal temperament: a fret sits at 1 - 2^(-f/12) of the scale length.
//    That is what makes the frets bunch up toward the body, as on a real instrument.
//  - Horizontal: nut on the left (right when mirrored), string 1 at the top.
//  - Vertical:   nut at the top (bottom when mirrored), string 1 on the left.
//  - Perspective: a 3D neck seen from an angled camera, then fitted into the box.

export type Mode = 'horizontal' | 'vertical' | 'perspective';

export interface Pt {
  x: number;
  y: number;
}

export interface Geometry {
  mode: Mode;
  nStrings: number;
  nFrets: number;
  // Screen position of string s at fret f.
  project: (s: number, f: number) => Pt;
  // Corners of the fingerboard, clockwise: nut side first string, nut side last string, far last, far first.
  board: [Pt, Pt, Pt, Pt];
  // Unit vectors in screen space.
  alongDir: Pt; // nut toward the far end of the neck
  upDir: Pt; // low string toward high string
  // Pixels per unit of string spacing at fret f (1 = the nut value). Used to scale markers in perspective.
  scaleAt: (f: number) => number;
}

// Equal-temperament position of fret f along a scale length of 1 (0 = nut).
export function fretPosition(f: number): number {
  return 1 - Math.pow(2, -f / 12);
}

export interface GeometryOptions {
  width: number;
  height: number;
  nStrings: number;
  nFrets: number;
  mode: Mode;
  mirrored: boolean; // "viewer" perspective: the nut sits on the far side
}

const PAD = 40; // room for labels and wood edges
const OPEN_OFFSET = 0.3; // open-string markers: fret -0.3 is in front of the nut

export function buildGeometry(o: GeometryOptions): Geometry {
  if (o.mode === 'perspective') return perspectiveGeometry(o);
  return flatGeometry(o);
}

function flatGeometry(o: GeometryOptions): Geometry {
  const { width, height, nStrings, nFrets, mode, mirrored } = o;
  const norm = fretPosition(nFrets); // length of the neck in scale-length units
  const alongFrac = (f: number) => fretPosition(f) / norm;

  if (mode === 'horizontal') {
    const left = PAD + 30;
    const right = width - PAD;
    const top = PAD;
    const bottom = height - PAD;
    const len = right - left;
    const dir = mirrored ? -1 : 1;
    const nutX = mirrored ? right : left;
    const x = (f: number) => nutX + dir * alongFrac(f) * len;
    const y = (s: number) => top + ((s - 1) / Math.max(1, nStrings - 1)) * (bottom - top);
    const project = (s: number, f: number) => ({ x: x(f), y: y(s) });
    const pad = 12;
    return {
      mode,
      nStrings,
      nFrets,
      project,
      board: [
        { x: nutX, y: top - pad },
        { x: nutX, y: bottom + pad },
        { x: x(nFrets), y: bottom + pad },
        { x: x(nFrets), y: top - pad },
      ],
      alongDir: { x: dir, y: 0 },
      upDir: { x: 0, y: -1 },
      scaleAt: () => 1,
    };
  }

  // vertical
  const top = PAD + 30;
  const bottom = height - PAD;
  const left = PAD;
  const right = width - PAD;
  const len = bottom - top;
  const dir = mirrored ? -1 : 1;
  const nutY = mirrored ? bottom : top;
  const y = (f: number) => nutY + dir * alongFrac(f) * len;
  const x = (s: number) => left + ((s - 1) / Math.max(1, nStrings - 1)) * (right - left);
  const project = (s: number, f: number) => ({ x: x(s), y: y(f) });
  const pad = 12;
  return {
    mode,
    nStrings,
    nFrets,
    project,
    board: [
      { x: left - pad, y: nutY },
      { x: right + pad, y: nutY },
      { x: right + pad, y: y(nFrets) },
      { x: left - pad, y: y(nFrets) },
    ],
    alongDir: { x: 0, y: dir },
    upDir: { x: -1, y: 0 },
    scaleAt: () => 1,
  };
}

// 3D neck. World units: 1 = scale length. The neck lies in the y = 0 plane,
// nut at z = 0, running toward +z. Strings are spread across x.
function perspectiveGeometry(o: GeometryOptions): Geometry {
  const { width, height, nStrings, nFrets, mirrored } = o;
  const neckLen = fretPosition(nFrets);
  const spacing = 0.046; // exaggerated string spacing so the neck reads at a glance
  const halfWidth = (spacing * (nStrings - 1)) / 2;
  const worldX = (s: number) => (s - 1) * spacing - halfWidth;

  // Camera sits above and behind the nut (or above the far end when mirrored),
  // looking at the middle of the neck.
  const height3d = 0.6;
  const back = 0.42;
  // Normal view: camera behind the nut. Mirrored (viewer): camera beyond the fret end.
  const sign = mirrored ? 1 : -1;
  const camPos = { x: 0, y: height3d, z: (mirrored ? neckLen : 0) + sign * back };
  const target = { x: 0, y: 0, z: neckLen / 2 };
  const fwd = normalize(sub(target, camPos));
  // Camera up: perpendicular to forward and tilted toward world up (y > 0).
  let up = normalize({ x: 0, y: fwd.z, z: -fwd.y });
  if (up.y < 0) up = { x: -up.x, y: -up.y, z: -up.z };
  const r = normalize(cross(up, fwd)); // screen right

  const camCoords = (wx: number, wy: number, wz: number) => {
    const rel = { x: wx - camPos.x, y: wy - camPos.y, z: wz - camPos.z };
    const depth = dot(rel, fwd);
    return { x: dot(rel, r) / depth, y: dot(rel, up) / depth };
  };
  const worldZ = (f: number) => fretPosition(f); // nut at z = 0 in both views
  const rawProject = (s: number, f: number) => camCoords(worldX(s), 0, worldZ(f));

  // Fit the projected neck into the box, keeping the aspect ratio.
  const corners = [
    rawProject(1, 0),
    rawProject(nStrings, 0),
    rawProject(nStrings, nFrets),
    rawProject(1, nFrets),
  ];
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

  const pxNut = Math.hypot(project(1, 0).x - project(nStrings, 0).x, project(1, 0).y - project(nStrings, 0).y);
  const scaleAt = (f: number) => {
    const a = project(1, f);
    const b = project(nStrings, f);
    const px = Math.hypot(a.x - b.x, a.y - b.y);
    return pxNut > 0 ? px / pxNut : 1;
  };

  const board = [project(1, 0), project(nStrings, 0), project(nStrings, nFrets), project(1, nFrets)] as [
    Pt,
    Pt,
    Pt,
    Pt,
  ];
  const alongDir = unit2(sub2(project(1, nFrets), project(1, 0)));
  const upDir = unit2(sub2(project(1, 0), project(nStrings, 0)));
  return { mode: 'perspective', nStrings, nFrets, project, board, alongDir, upDir, scaleAt };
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

export const OPEN_MARKER_FRET = -OPEN_OFFSET;
