import { useEffect, useRef } from 'react';
import type { Clock } from '../engine/clock';
import { renderFrame } from '../engine/renderFrame';
import type { NormalizedScore, ViewState } from '../model/normalized';
import { maxFretOf } from '../model/score';
import { drawFretboard } from '../render/drawFretboard';
import { drawTabStrip } from '../render/drawTabStrip';

// Each canvas runs its own animation-frame loop and reads the clock directly.
// React does not re-render per frame.
function useCanvas(
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  deps: unknown[]
) {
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

export function FretboardCanvas({
  score,
  view,
  clock,
}: {
  score: NormalizedScore;
  view: ViewState;
  clock: Clock;
}) {
  const maxFret = maxFretOf(score);
  const { canvasRef, boxRef } = useCanvas(
    (ctx, w, h) => {
      const frame = renderFrame(score, view, clock.now());
      drawFretboard(ctx, frame, { view, tuning: score.tuning, maxFret }, w, h);
    },
    [score, view, clock, maxFret]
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
    <div ref={boxRef} className="h-24 w-full">
      <canvas ref={canvasRef} aria-label="Tab strip" />
    </div>
  );
}
