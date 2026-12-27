// Draws the 2D fretboard from a FrameModel. No timing logic here.
import type { ChordSpan, NoteEvent, ViewState } from '../model/normalized';
import type { FrameModel } from '../engine/renderFrame';
import { boardLayout, type BoardLayout } from './layout';
import { letterOf } from '../model/notes';

export const COLORS = {
  bg: '#0c0d11',
  wood: '#2b1c12',
  woodEdge: '#4a3320',
  nut: '#e8e2d2',
  fret: '#8c8474',
  string: '#e6dfcd',
  accent: '#ffb347',
  accentGlow: 'rgba(255, 179, 71, 0.85)',
  ghost: '#7fd0ff',
  text: '#eef1f6',
  muted: '#8b92a1',
};

export interface DrawOptions {
  view: ViewState;
  tuning: number[];
  maxFret: number;
}

export function drawFretboard(
  ctx: CanvasRenderingContext2D,
  frame: FrameModel,
  opts: DrawOptions,
  width: number,
  height: number
) {
  const { view, tuning } = opts;
  const L = boardLayout(width, height, tuning.length, opts.maxFret, view);
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, width, height);

  drawBoard(ctx, L, view);
  drawStringsAndNames(ctx, L, tuning, view);
  drawGhosts(ctx, frame, L, view);
  drawActive(ctx, frame, L, view);
  drawChord(ctx, frame.chord, width);
  ctx.restore();
}

function drawBoard(ctx: CanvasRenderingContext2D, L: BoardLayout, view: ViewState) {
  const portrait = view.orientation === 'portrait';
  const a0 = Math.min(L.nutAxis, L.endAxis);
  const a1 = Math.max(L.nutAxis, L.endAxis);
  ctx.fillStyle = COLORS.wood;
  if (portrait) ctx.fillRect(L.crossMin - 14, a0, L.crossMax - L.crossMin + 28, a1 - a0);
  else ctx.fillRect(a0, L.crossMin - 14, a1 - a0, L.crossMax - L.crossMin + 28);

  // Fret wires; the nut is thicker.
  for (let k = 0; k <= L.nFrets; k++) {
    const a = L.nutAxis + (L.endAxis - L.nutAxis) * (k / L.nFrets);
    ctx.strokeStyle = k === 0 ? COLORS.nut : COLORS.fret;
    ctx.lineWidth = k === 0 ? 7 : 2;
    ctx.beginPath();
    if (portrait) {
      ctx.moveTo(L.crossMin - 14, a);
      ctx.lineTo(L.crossMax + 14, a);
    } else {
      ctx.moveTo(a, L.crossMin - 14);
      ctx.lineTo(a, L.crossMax + 14);
    }
    ctx.stroke();
  }

  // Inlays at 3, 5, 7, 9, 12 (double at 12).
  ctx.fillStyle = 'rgba(240, 235, 225, 0.22)';
  for (const f of [3, 5, 7, 9, 12, 15, 17, 19, 21, 24]) {
    if (f > L.nFrets) break;
    const axis = L.nutAxis + (L.endAxis - L.nutAxis) * ((f - 0.5) / L.nFrets);
    const mid = (L.crossMin + L.crossMax) / 2;
    const dots = f === 12 || f === 24 ? [-L.stringSpacing, L.stringSpacing] : [0];
    for (const d of dots) {
      const x = portrait ? mid + d : axis;
      const y = portrait ? axis : mid + d;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawStringsAndNames(ctx: CanvasRenderingContext2D, L: BoardLayout, tuning: number[], view: ViewState) {
  const portrait = view.orientation === 'portrait';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let s = 1; s <= L.nStrings; s++) {
    const thickness = 1.2 + (L.nStrings - s) * 0.5;
    ctx.strokeStyle = COLORS.string;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    const a = portrait ? L.nutAxis : L.nutAxis;
    const b = portrait ? L.endAxis : L.endAxis;
    const c = portrait ? L.point(s, 0).x : L.point(s, 0).y;
    if (portrait) {
      ctx.moveTo(c, a);
      ctx.lineTo(c, b);
    } else {
      ctx.moveTo(a, c);
      ctx.lineTo(b, c);
    }
    ctx.stroke();

    const label = letterOf(tuning[s - 1]);
    ctx.fillStyle = COLORS.text;
    const p = L.nutPoint(s);
    ctx.fillText(label, p.x, p.y);
  }
}

function labelFor(e: NoteEvent, view: ViewState, lowest: number | null): string {
  if (view.labels === 'fret') return String(e.fret);
  if (view.labels === 'name') return letterOf(e.midiNote);
  if (lowest === null) return '';
  const interval = e.midiNote - lowest;
  return interval === 0 ? 'R' : String(interval);
}

function drawGhosts(ctx: CanvasRenderingContext2D, frame: FrameModel, L: BoardLayout, view: ViewState) {
  for (const g of frame.ghosts) {
    const p = L.point(g.event.string, g.event.fret);
    const t = 1 - g.msUntil / view.lookaheadMs; // 0 far, 1 due
    ctx.beginPath();
    ctx.arc(p.x, p.y, 12 + t * 4, 0, Math.PI * 2);
    ctx.strokeStyle = COLORS.ghost;
    ctx.globalAlpha = 0.25 + 0.6 * t;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawActive(ctx: CanvasRenderingContext2D, frame: FrameModel, L: BoardLayout, view: ViewState) {
  for (const e of frame.active) {
    const p = L.point(e.string, e.fret);
    ctx.save();
    ctx.shadowColor = COLORS.accentGlow;
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 17, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.accent;
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#1a1a1a';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelFor(e, view, frame.lowestActiveMidi), p.x, p.y);

    drawTechniques(ctx, e, p, view, L);
  }
}

function drawTechniques(
  ctx: CanvasRenderingContext2D,
  e: NoteEvent,
  p: { x: number; y: number },
  view: ViewState,
  L: BoardLayout
) {
  const portrait = view.orientation === 'portrait';
  ctx.strokeStyle = COLORS.accent;
  ctx.fillStyle = COLORS.accent;
  ctx.lineWidth = 2;
  // Bend: an arrow pointing away from the string, toward the bend's peak.
  const peak = e.bendPoints?.reduce((m, b) => (Math.abs(b.semitones) > Math.abs(m) ? b.semitones : m), 0) ?? 0;
  if (peak) {
    const len = Math.min(40, 10 + Math.abs(peak) * 10);
    ctx.beginPath();
    if (portrait) {
      ctx.moveTo(p.x + 22, p.y);
      ctx.lineTo(p.x + 22, p.y + Math.sign(peak) * len);
    } else {
      ctx.moveTo(p.x, p.y - 22);
      ctx.lineTo(p.x, p.y - 22 - len);
    }
    ctx.stroke();
  }
  if (e.slide) {
    ctx.beginPath();
    if (portrait) {
      ctx.moveTo(p.x - 6, p.y - 26);
      ctx.lineTo(p.x + 6, p.y - 36);
    } else {
      ctx.moveTo(p.x - 26, p.y + 6);
      ctx.lineTo(p.x - 36, p.y - 6);
    }
    ctx.stroke();
  }
  if (e.vibrato) {
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('~', p.x + (portrait ? 26 : 0), p.y + (portrait ? 0 : 28));
  }
  void L;
}

function drawChord(ctx: CanvasRenderingContext2D, chord: ChordSpan | null, width: number) {
  if (!chord) return;
  ctx.fillStyle = COLORS.text;
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText(chord.name, width - 12, 10);
}

