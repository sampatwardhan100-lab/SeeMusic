// Draws the fretboard from a FrameModel. Reads only frame + view + window; never the clock.
// Every animation is a function of frame.tMs and each note's start time, so it stays
// in step with the sound and replays exactly when the playhead is scrubbed.
import type { ChordSpan, NoteEvent, ViewState } from '../model/normalized';
import type { FrameModel } from '../engine/renderFrame';
import { buildGeometry, OPEN_MARKER_FRET, type Geometry, type Pt, type Mode } from './fretboard/geometry';
import type { FretWindow } from './fretWindow';
import { letterOf } from '../model/notes';
import { COLORS } from './theme';

export const ANIM = {
  attackMs: 260, // a note's head swells for this long after it is struck
  rippleMs: 480, // a ring expands from a struck note
  stringMs: 1100, // a plucked string keeps vibrating for this long
};

export interface DrawOptions {
  view: ViewState;
  tuning: number[];
  win: FretWindow;
  nFrets: number;
  // Wall-clock seconds, used only for gentle idle motion that runs while paused.
  idleS?: number;
}

export function modeOf(view: ViewState): Mode {
  if (view.orientation === 'portrait') return 'vertical';
  if (view.orientation === 'perspective') return 'perspective';
  return 'horizontal';
}

export function drawFretboard(
  ctx: CanvasRenderingContext2D,
  frame: FrameModel,
  opts: DrawOptions,
  width: number,
  height: number
) {
  const { view, tuning, win, nFrets } = opts;
  const idleS = opts.idleS ?? 0;
  const geo = buildGeometry({
    width,
    height,
    nStrings: tuning.length,
    mode: modeOf(view),
    nutRight: view.nutRight,
    stringOneBottom: view.stringOneBottom,
    fretStart: win.start,
    fretEnd: win.end,
  });
  void nFrets;
  const wood = view.style === 'wood';

  ctx.save();
  ctx.clearRect(0, 0, width, height);
  paintBackground(ctx, width, height, wood);
  paintBoard(ctx, geo, wood);
  paintFrets(ctx, geo, wood);
  paintInlays(ctx, geo, wood);
  paintFretNumbers(ctx, geo);
  paintStrings(ctx, geo, wood, frame, idleS);
  if (geo.hasNut) paintOpenStrings(ctx, geo, tuning, view, wood);
  paintGhosts(ctx, frame, geo, view, idleS);
  paintActive(ctx, frame, geo, view, wood);
  paintChord(ctx, frame.chord, width);
  ctx.restore();
}

function paintBackground(ctx: CanvasRenderingContext2D, w: number, h: number, wood: boolean) {
  if (wood) {
    const g = ctx.createRadialGradient(w / 2, h * 0.45, 10, w / 2, h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, COLORS.bgGlow);
    g.addColorStop(1, COLORS.bg);
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = COLORS.bg;
  }
  ctx.fillRect(0, 0, w, h);
}

function polygon(ctx: CanvasRenderingContext2D, pts: Pt[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

function paintBoard(ctx: CanvasRenderingContext2D, geo: Geometry, wood: boolean) {
  const [a, b, c, d] = geo.board;
  polygon(ctx, geo.board);
  if (wood) {
    // Light across the board, darker toward the edges, like a lacquered fingerboard.
    const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
    g.addColorStop(0, COLORS.woodDark);
    g.addColorStop(0.5, COLORS.woodLight);
    g.addColorStop(1, COLORS.woodDark);
    ctx.fillStyle = g;
    ctx.fill();
    // Grain: long, gently wavy lines along the neck.
    ctx.save();
    ctx.clip();
    ctx.lineWidth = 1;
    const lines = 26;
    for (let i = 0; i < lines; i++) {
      const t = (i + 0.5) / lines;
      const start = lerp(a, b, t);
      const end = lerp(d, c, t);
      const wobble = 6 + (i % 5) * 2;
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      const mid = lerp(start, end, 0.5);
      ctx.quadraticCurveTo(mid.x + wobble * Math.sin(i), mid.y + wobble * Math.cos(i), end.x, end.y);
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(255,220,170,0.07)';
      ctx.stroke();
    }
    ctx.restore();
  } else {
    ctx.fillStyle = COLORS.flatBoard;
    ctx.fill();
    polygon(ctx, geo.board);
    ctx.strokeStyle = COLORS.flatEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function paintFrets(ctx: CanvasRenderingContext2D, geo: Geometry, wood: boolean) {
  if (geo.hasNut) {
    const a = geo.project(1, 0);
    const b = geo.project(geo.nStrings, 0);
    ctx.lineCap = 'butt';
    ctx.strokeStyle = wood ? COLORS.nut : COLORS.flatNut;
    ctx.lineWidth = wood ? 6 : 4;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (let k = Math.max(1, Math.ceil(geo.fretStart)); k <= Math.floor(geo.fretEnd); k++) {
    const a = geo.project(1, k);
    const b = geo.project(geo.nStrings, k);
    if (wood) {
      // Shadow line under each metal fret, then the bright wire.
      ctx.strokeStyle = COLORS.fretShadow;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(a.x + 0.8, a.y + 0.8);
      ctx.lineTo(b.x + 0.8, b.y + 0.8);
      ctx.stroke();
      ctx.strokeStyle = COLORS.fret;
      ctx.lineWidth = 1.8;
    } else {
      ctx.strokeStyle = COLORS.flatFret;
      ctx.lineWidth = 1.6;
    }
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

// Markers keep a near-constant size in 3D (the neck already foreshortens them), so they never balloon.
function markScale(geo: Geometry, f: number): number {
  if (geo.mode !== 'perspective') return 1;
  return Math.min(1.1, Math.max(0.6, geo.scaleAt(f)));
}

function paintFretNumbers(ctx: CanvasRenderingContext2D, geo: Geometry) {
  if (geo.mode === 'perspective') return; // numbers would sit on the foreshortened neck
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = COLORS.muted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let k = Math.max(1, Math.ceil(geo.fretStart)); k <= Math.floor(geo.fretEnd); k++) {
    const mid = geo.project(1, k - 0.5);
    // Numbers sit on the side away from string 1, so they never collide with the note markers.
    const p = { x: mid.x - geo.upDir.x * 26, y: mid.y - geo.upDir.y * 26 };
    ctx.fillText(String(k), p.x, p.y);
  }
}

function paintInlays(ctx: CanvasRenderingContext2D, geo: Geometry, wood: boolean) {
  const mid = (geo.nStrings + 1) / 2;
  const single = [3, 5, 7, 9, 15, 17, 19, 21];
  const double = [12, 24];
  const dot = (p: Pt, r: number) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    if (wood) {
      const g = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, 0, p.x, p.y, r);
      g.addColorStop(0, COLORS.pearl);
      g.addColorStop(1, '#a89f8a');
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = COLORS.flatInlay;
    }
    ctx.fill();
  };
  for (const f of [...single, ...double]) {
    if (f < geo.fretStart || f > geo.fretEnd) continue;
    const at = f - 0.5; // midway between the frets on either side of the inlay
    const r = Math.max(3, 5.5 * geo.scaleAt(at));
    if (double.includes(f)) {
      dot(geo.project(mid - 1, at), r);
      dot(geo.project(mid + 1, at), r);
    } else {
      dot(geo.project(mid, at), r);
    }
  }
}

// How far a string is displaced right now, from the notes that just rang on it.
function stringAmplitude(frame: FrameModel, s: number): number {
  let amp = 0;
  for (const e of frame.active) {
    if (e.string !== s) continue;
    const age = frame.tMs - e.startMs;
    if (age < 0 || age > ANIM.stringMs) continue;
    amp = Math.max(amp, 3.4 * Math.exp(-age / 260));
  }
  return amp;
}

function paintStrings(ctx: CanvasRenderingContext2D, geo: Geometry, wood: boolean, frame: FrameModel, idleS: number) {
  const cross = geo.upDir;
  const segs = 28;
  for (let s = 1; s <= geo.nStrings; s++) {
    const a = geo.project(s, geo.fretStart);
    const b = geo.project(s, geo.fretEnd);
    const wound = s >= 4; // lower strings are wound on a core
    const width = (1.6 + (geo.nStrings - s) * 0.7) * (wood ? 1 : 0.85);
    // Idle sway: a very small, slow drift so the neck never looks frozen.
    const amp = stringAmplitude(frame, s) + 0.35 * Math.sin(idleS * 0.9 + s * 0.7);
    ctx.lineCap = 'round';
    ctx.strokeStyle = wood ? (wound ? COLORS.woundString : COLORS.string) : COLORS.flatString;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = lerp(a, b, t);
      // Standing-wave shape: zero at both ends, one bulge in the middle, swinging as it decays.
      const bend = amp * Math.sin(Math.PI * t) * Math.cos(frame.tMs * 0.05 * (s + 2));
      const x = p.x + cross.x * bend;
      const y = p.y + cross.y * bend;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    if (wood && wound && amp < 0.2) {
      // Thin highlight along the wound string, so it reads as metal.
      ctx.strokeStyle = 'rgba(255, 245, 215, 0.45)';
      ctx.lineWidth = Math.max(0.5, width * 0.3);
      ctx.beginPath();
      ctx.moveTo(a.x + cross.x * -width * 0.25, a.y + cross.y * -width * 0.25);
      ctx.lineTo(b.x + cross.x * -width * 0.25, b.y + cross.y * -width * 0.25);
      ctx.stroke();
    }
  }
}

function paintOpenStrings(
  ctx: CanvasRenderingContext2D,
  geo: Geometry,
  tuning: number[],
  view: ViewState,
  wood: boolean
) {
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let s = 1; s <= geo.nStrings; s++) {
    const p = geo.project(s, OPEN_MARKER_FRET);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 11 * markScale(geo, 0), 0, Math.PI * 2);
    ctx.strokeStyle = wood ? 'rgba(239,231,208,0.55)' : COLORS.flatFret;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(view.labels === 'interval' ? '' : letterOf(tuning[s - 1]), p.x, p.y);
  }
}



function labelFor(e: NoteEvent, view: ViewState, lowest: number | null): string {
  if (view.labels === 'fret') return String(e.fret);
  if (view.labels === 'name') return letterOf(e.midiNote);
  if (lowest === null) return '';
  const interval = e.midiNote - lowest;
  return interval === 0 ? 'R' : String(interval);
}

function paintGhosts(ctx: CanvasRenderingContext2D, frame: FrameModel, geo: Geometry, view: ViewState, idleS: number) {
  for (const g of frame.ghosts) {
    const p = geo.project(g.event.string, g.event.fret);
    const t = 1 - g.msUntil / view.lookaheadMs; // 0 far away, 1 due now
    // The ring breathes as the note approaches.
    const breath = 1 + 0.05 * Math.sin(idleS * 2.2 + g.event.startMs / 300);
    ctx.beginPath();
    ctx.arc(p.x, p.y, (12 + t * 4) * breath * markScale(geo, g.event.fret), 0, Math.PI * 2);
    ctx.strokeStyle = COLORS.ghost;
    ctx.globalAlpha = 0.25 + 0.6 * t;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function paintActive(
  ctx: CanvasRenderingContext2D,
  frame: FrameModel,
  geo: Geometry,
  view: ViewState,
  wood: boolean
) {
  for (const e of frame.active) {
    const p = geo.project(e.string, e.fret);
    const age = frame.tMs - e.startMs;
    const base = 16 * markScale(geo, e.fret);
    // Strike: the head swells then settles, and a ring ripples outward.
    const swell = 1 + 0.35 * Math.exp(-age / (ANIM.attackMs / 3));
    if (age >= 0 && age < ANIM.rippleMs) {
      const k = age / ANIM.rippleMs;
      ctx.beginPath();
      ctx.arc(p.x, p.y, base * (1 + k * 1.6), 0, Math.PI * 2);
      ctx.strokeStyle = COLORS.accent;
      ctx.globalAlpha = (1 - k) * 0.7;
      ctx.lineWidth = 2.5 * (1 - k) + 0.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.save();
    if (wood) {
      ctx.shadowColor = COLORS.accentGlow;
      ctx.shadowBlur = 20;
    }
    ctx.beginPath();
    ctx.arc(p.x, p.y, base * swell, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.accent;
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#1a1a1a';
    ctx.font = `700 ${Math.round(13 * markScale(geo, e.fret))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelFor(e, view, frame.lowestActiveMidi), p.x, p.y);

    paintTechniques(ctx, e, p, geo);
  }
}

function paintTechniques(ctx: CanvasRenderingContext2D, e: NoteEvent, p: Pt, geo: Geometry) {
  ctx.strokeStyle = COLORS.accent;
  ctx.fillStyle = COLORS.accent;
  ctx.lineWidth = 2;
  const up = geo.upDir;
  const along = geo.alongDir;
  const offset = 26;

  const peak = e.bendPoints?.reduce((m, b) => (Math.abs(b.semitones) > Math.abs(m) ? b.semitones : m), 0) ?? 0;
  if (peak) {
    // Bend: an arrow toward the higher pitch (across the strings, toward string 1).
    const len = Math.min(44, 12 + Math.abs(peak) * 10);
    const dir = Math.sign(peak);
    const base = { x: p.x + up.x * offset, y: p.y + up.y * offset };
    const tip = { x: base.x + up.x * len * dir, y: base.y + up.y * len * dir };
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
    arrowHead(ctx, base, tip);
  }
  if (e.slide) {
    const a = { x: p.x - along.x * 28 - up.x * 6, y: p.y - along.y * 28 - up.y * 6 };
    const b = { x: p.x - along.x * 10 + up.x * 6, y: p.y - along.y * 10 + up.y * 6 };
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  if (e.vibrato) {
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) {
      const t = (i - 6) * 1.6;
      const wave = Math.sin(i * 1.3) * 3.2;
      const x = p.x + along.x * (30 + t) + up.x * (-offset + wave);
      const y = p.y + along.y * (30 + t) + up.y * (-offset + wave);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function arrowHead(ctx: CanvasRenderingContext2D, from: Pt, to: Pt) {
  const ang = Math.atan2(to.y - from.y, to.x - from.x);
  const size = 7;
  ctx.beginPath();
  ctx.moveTo(to.x, to.y);
  ctx.lineTo(to.x - size * Math.cos(ang - 0.45), to.y - size * Math.sin(ang - 0.45));
  ctx.moveTo(to.x, to.y);
  ctx.lineTo(to.x - size * Math.cos(ang + 0.45), to.y - size * Math.sin(ang + 0.45));
  ctx.stroke();
}

function paintChord(ctx: CanvasRenderingContext2D, chord: ChordSpan | null, width: number) {
  if (!chord) return;
  ctx.fillStyle = COLORS.text;
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText(chord.name, width - 12, 10);
}
