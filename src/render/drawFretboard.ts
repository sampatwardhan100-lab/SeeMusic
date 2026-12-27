// Draws the fretboard from a FrameModel. Reads only frame + view; never the clock.
import type { ChordSpan, NoteEvent, ViewState } from '../model/normalized';
import type { FrameModel } from '../engine/renderFrame';
import { buildGeometry, OPEN_MARKER_FRET, type Geometry, type Pt, type Mode } from './fretboard/geometry';
import { letterOf } from '../model/notes';
import { COLORS } from './theme';

export interface DrawOptions {
  view: ViewState;
  tuning: number[];
  maxFret: number;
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
  const { view, tuning } = opts;
  const nStrings = tuning.length;
  const nFrets = Math.max(12, opts.maxFret);
  const geo = buildGeometry({
    width,
    height,
    nStrings,
    nFrets,
    mode: modeOf(view),
    mirrored: view.perspective === 'viewer',
  });
  const wood = view.style === 'wood';

  ctx.save();
  ctx.clearRect(0, 0, width, height);
  paintBackground(ctx, width, height, wood);
  paintBoard(ctx, geo, wood);
  paintFrets(ctx, geo, wood);
  paintInlays(ctx, geo, wood);
  paintStrings(ctx, geo, wood);
  paintOpenStrings(ctx, geo, tuning, view, wood);
  paintGhosts(ctx, frame, geo, view);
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
    // Grain: long, gently wavy lines along the neck, drawn with low alpha.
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
  for (let k = 0; k <= geo.nFrets; k++) {
    const a = geo.project(1, k);
    const b = geo.project(geo.nStrings, k);
    if (k === 0) {
      ctx.lineCap = 'butt';
      ctx.strokeStyle = wood ? COLORS.nut : COLORS.flatNut;
      ctx.lineWidth = wood ? 6 : 4;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      continue;
    }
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
    if (f > geo.nFrets) continue;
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

function paintStrings(ctx: CanvasRenderingContext2D, geo: Geometry, wood: boolean) {
  for (let s = 1; s <= geo.nStrings; s++) {
    const a = geo.project(s, 0);
    const b = geo.project(s, geo.nFrets);
    const wound = s >= 4; // lower strings are wound on a core
    const width = (1.6 + (geo.nStrings - s) * 0.7) * (wood ? 1 : 0.85);
    ctx.lineCap = 'round';
    if (wood) {
      ctx.strokeStyle = wound ? COLORS.woundString : COLORS.string;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      if (wound) {
        // Thin highlight along the wound string, so it reads as metal.
        ctx.strokeStyle = 'rgba(255, 245, 215, 0.45)';
        ctx.lineWidth = Math.max(0.5, width * 0.3);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - width * 0.25);
        ctx.lineTo(b.x, b.y - width * 0.25);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = COLORS.flatString;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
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
    ctx.arc(p.x, p.y, 11 * clampScale(geo.scaleAt(0)), 0, Math.PI * 2);
    ctx.strokeStyle = wood ? 'rgba(239,231,208,0.55)' : COLORS.flatFret;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    if (view.labels !== 'interval') {
      ctx.fillStyle = COLORS.muted;
      ctx.fillText(letterOf(tuning[s - 1]), p.x, p.y);
    }
  }
}

const clampScale = (v: number) => Math.min(1.6, Math.max(0.6, v));

function labelFor(e: NoteEvent, view: ViewState, lowest: number | null): string {
  if (view.labels === 'fret') return String(e.fret);
  if (view.labels === 'name') return letterOf(e.midiNote);
  if (lowest === null) return '';
  const interval = e.midiNote - lowest;
  return interval === 0 ? 'R' : String(interval);
}

function paintGhosts(ctx: CanvasRenderingContext2D, frame: FrameModel, geo: Geometry, view: ViewState) {
  for (const g of frame.ghosts) {
    const p = geo.project(g.event.string, g.event.fret);
    const t = 1 - g.msUntil / view.lookaheadMs; // 0 far away, 1 due now
    ctx.beginPath();
    ctx.arc(p.x, p.y, (12 + t * 4) * clampScale(geo.scaleAt(g.event.fret)), 0, Math.PI * 2);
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
    const r = 16 * clampScale(geo.scaleAt(e.fret));
    ctx.save();
    if (wood) {
      ctx.shadowColor = COLORS.accentGlow;
      ctx.shadowBlur = 20;
    }
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.accent;
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#1a1a1a';
    ctx.font = `700 ${Math.round(13 * clampScale(geo.scaleAt(e.fret)))}px system-ui, sans-serif`;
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
    // Bend: an arrow pointing toward the higher pitch (up across the strings).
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
    // Slide: a short diagonal stroke along the neck, beside the note.
    const a = { x: p.x - along.x * 28 - up.x * 6, y: p.y - along.y * 28 - up.y * 6 };
    const b = { x: p.x - along.x * 10 + up.x * 6, y: p.y - along.y * 10 + up.y * 6 };
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  if (e.vibrato) {
    // Vibrato: a small wave running along the string.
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
