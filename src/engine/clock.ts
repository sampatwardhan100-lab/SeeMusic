// Playback clock. Owns time; the UI and renderers only read it.
// Time advances from requestAnimationFrame when no audio is driving it.
// The audio engine can call setTimeFromAudio() to keep visuals locked to sound.
import type { Ms } from '../model/normalized';

export interface LoopRange {
  startMs: Ms;
  endMs: Ms;
}

type Listener = () => void;

export class Clock {
  private timeMs = 0;
  private playing = false;
  private speed = 1;
  private loop: LoopRange | null = null;
  private duration = 0;
  private lastFrame: number | null = null;
  private raf: number | null = null;
  private listeners = new Set<Listener>();
  private onLoopWrap: ((ms: Ms) => void) | null = null;

  constructor(private readonly onRequestFrame = (cb: FrameRequestCallback) => requestAnimationFrame(cb)) {}

  setDuration(ms: Ms) {
    this.duration = ms;
  }

  now(): Ms {
    return this.timeMs;
  }

  isPlaying(): boolean {
    return this.playing;
  }

  getSpeed(): number {
    return this.speed;
  }

  getLoop(): LoopRange | null {
    return this.loop;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  // Called by the audio layer when a loop wraps, so audio can seek too.
  onLoop(fn: (ms: Ms) => void) {
    this.onLoopWrap = fn;
  }

  play() {
    if (this.playing) return;
    if (this.duration > 0 && this.timeMs >= this.duration) this.seek(0);
    this.playing = true;
    this.lastFrame = null;
    this.raf = this.onRequestFrame(this.tick);
    this.emit();
  }

  pause() {
    this.playing = false;
    if (this.raf !== null && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(this.raf);
    this.raf = null;
    this.emit();
  }

  toggle() {
    this.playing ? this.pause() : this.play();
  }

  seek(ms: Ms) {
    this.timeMs = clamp(ms, 0, this.duration || ms);
    this.emit();
  }

  setSpeed(speed: number) {
    this.speed = clamp(speed, 0.25, 1.5);
    this.emit();
  }

  setLoop(loop: LoopRange | null) {
    this.loop = loop && loop.endMs > loop.startMs ? loop : null;
    this.emit();
  }

  // Audio drives time when it reports a position.
  setTimeFromAudio(ms: Ms) {
    this.timeMs = clamp(ms, 0, this.duration || ms);
    this.emit();
  }

  private tick = (frame: number): void => {
    if (!this.playing) return;
    if (this.lastFrame !== null) {
      this.timeMs += (frame - this.lastFrame) * this.speed;
      if (this.loop && this.timeMs >= this.loop.endMs) {
        this.timeMs = this.loop.startMs;
        this.onLoopWrap?.(this.loop.startMs);
      } else if (this.timeMs >= this.duration) {
        this.timeMs = this.duration;
        this.playing = false;
        this.emit();
        return;
      }
      this.emit();
    }
    this.lastFrame = frame;
    this.raf = this.onRequestFrame(this.tick);
  };

  private emit() {
    for (const fn of this.listeners) fn();
  }
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}
