// Scrolling tab strip. Time runs left to right; the playhead is fixed.
// Pure: reads only the FrameModel and the score's strings.
import type { FrameModel } from '../engine/renderFrame';
import { TAB_AHEAD_MS, TAB_BEHIND_MS } from '../engine/renderFrame';
import type { NoteEvent } from '../model/normalized';
import { COLORS } from './draw2d';

export function drawTabStrip(
  ctx: CanvasRenderingContext2D,
  frame: FrameModel,
  nStrings: number,
  width: number,
  height: number
) {
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, width, height);

  const top = 34;
  const bottom = height - 14;
  const span = TAB_BEHIND_MS + TAB_AHEAD_MS;
  const pxPerMs = width / span;
  const playheadX = TAB_BEHIND_MS * pxPerMs;
  const rowY = (s: number) => top + (s - 1) * ((bottom - top) / Math.max(1, nStrings - 1));
  const xFor = (ms: number) => playheadX + (ms - frame.tMs) * pxPerMs;

  // String lines
  ctx.strokeStyle = COLORS.fret;
  ctx.lineWidth = 1;
  for (let s = 1; s <= nStrings; s++) {
    ctx.beginPath();
    ctx.moveTo(0, rowY(s));
    ctx.lineTo(width, rowY(s));
    ctx.stroke();
  }

  // Notes with technique pills
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const e of frame.tabWindow) {
    const x = xFor(e.startMs);
    const y = rowY(e.string);
    const isActive = e.startMs <= frame.tMs && frame.tMs < e.endMs;
    drawFretBox(ctx, x, y, String(e.fret), isActive);
    const pills = techniquePills(e);
    pills.forEach((label, i) => drawPill(ctx, x, top - 16 - i * 0, label));
  }

  // Playhead
  ctx.strokeStyle = COLORS.accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(playheadX, 6);
  ctx.lineTo(playheadX, height - 4);
  ctx.stroke();
  ctx.restore();
}

function drawFretBox(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, active: boolean) {
  ctx.font = '600 14px system-ui, sans-serif';
  const w = Math.max(20, ctx.measureText(text).width + 10);
  ctx.fillStyle = active ? COLORS.accent : '#1d212b';
  roundRect(ctx, x - w / 2, y - 11, w, 22, 6);
  ctx.fill();
  ctx.fillStyle = active ? '#1a1a1a' : COLORS.text;
  ctx.fillText(text, x, y);
}

function drawPill(ctx: CanvasRenderingContext2D, x: number, y: number, label: string) {
  ctx.font = '600 11px system-ui, sans-serif';
  const w = ctx.measureText(label).width + 12;
  ctx.fillStyle = 'rgba(127, 208, 255, 0.18)';
  roundRect(ctx, x - w / 2, y - 9, w, 18, 9);
  ctx.fill();
  ctx.fillStyle = COLORS.ghost;
  ctx.fillText(label, x, y);
}

export function techniquePills(e: NoteEvent): string[] {
  const out: string[] = [];
  if (e.bendPoints?.some((b) => b.semitones !== 0)) out.push('bend');
  if (e.slide) out.push('slide');
  if (e.vibrato) out.push('vib');
  if (e.hammerOnPullOff) out.push(e.hammerOnPullOff === 'origin' ? 'H/P' : 'h/p');
  if (e.palmMute) out.push('PM');
  if (e.ghostNote) out.push('ghost');
  return out;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
