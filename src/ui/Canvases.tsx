import { useEffect, useRef } from 'react';
import type { Clock } from '../engine/clock';
import { renderFrame } from '../engine/renderFrame';
import type { NormalizedScore, ViewState } from '../model/normalized';
import { drawFretboard } from '../render/drawFretboard';
import { drawTabStrip } from '../render/drawTabStrip';
import { stepEase, targetWindow, type FretWindow } from '../render/fretWindow';

// Each canvas runs its own animation-frame loop and reads the clock directly.
// React does not re-render per frame.
function useCanvas(draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, deps: unknown[]) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current!;
    const box = boxRef.current!;
    const ctx = canvas.getContext('2d')!;
    let w = 0;
    let h = 0;
    let raf = 0;
    const resize = () => {
      const r = box.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      w = Math.max(1, r.width);
      h = Math.max(1, r.height);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(box);
    resize();
    const loop = () => {
      const dpr = window.devicePixelRatio || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(ctx, w, h);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { canvasRef, boxRef };
}

// The fret window glides toward its target each display frame. Zoom and pan animate
// the same way, so a jump in the music never snaps the neck.
export function FretboardCanvas({
  score,
  view,
  clock,
  nFrets,
}: {
  score: NormalizedScore;
  view: ViewState;
  clock: Clock;
  nFrets: number;
}) {
  const win = useRef<FretWindow | null>(null);
  const { canvasRef, boxRef } = useCanvas(
    (ctx, w, h) => {
      const frame = renderFrame(score, view, clock.now());
      const focus = [...frame.active, ...frame.ghosts.map((g) => g.event)].map((e) => e.fret);
      if (!win.current) win.current = { start: 0, end: Math.min(view.visibleFrets, nFrets) };
      const target = targetWindow(view, nFrets, focus, win.current);
      win.current = stepEase(win.current, target);
      drawFretboard(ctx, frame, { view, tuning: score.tuning, win: win.current, nFrets, idleS: performance.now() / 1000 }, w, h);
    },
    [score, view, clock, nFrets]
  );
  return (
    <div ref={boxRef} className="h-full w-full">
      <canvas ref={canvasRef} aria-label="Fretboard" />
    </div>
  );
}

export function TabStripCanvas({ score, view, clock }: { score: NormalizedScore; view: ViewState; clock: Clock }) {
  const { canvasRef, boxRef } = useCanvas(
    (ctx, w, h) => {
      const frame = renderFrame(score, view, clock.now());
      drawTabStrip(ctx, frame, score.tuning.length, w, h);
    },
    [score, view, clock]
  );
  return (
    <div ref={boxRef} className="h-20 w-full">
      <canvas ref={canvasRef} aria-label="Tab strip" />
    </div>
  );
}
