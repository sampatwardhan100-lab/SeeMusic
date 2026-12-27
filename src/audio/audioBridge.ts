// Audio: alphaTab's built-in SoundFont player. It is the audio master: when it
// reports a position, the clock follows it, so visuals stay locked to sound.
import type { Clock } from '../engine/clock';

// alphaTab is loaded as a plain script in index.html; it exposes window.alphaTab.
type AlphaTabApi = any;
const alphaTabGlobal = (window as unknown as { alphaTab: { AlphaTabApi: new (el: HTMLElement, s: unknown) => AlphaTabApi } }).alphaTab;

export class AudioBridge {
  private api: AlphaTabApi | null = null;
  private ready = false;
  private unsubscribe: (() => void) | null = null;

  constructor(private readonly host: HTMLElement, private readonly clock: Clock) {}

  // Loads the same bytes as the importer, rendering only the chosen track (for playback).
  load(bytes: Uint8Array, trackIndex: number, onReady: (ok: boolean, message?: string) => void) {
    this.ready = false;
    if (!this.api) {
      this.api = new alphaTabGlobal.AlphaTabApi(this.host, {
        // scriptFile: the audio worklet loads alphaTab itself from this file (public/alphatab).
        core: { fontDirectory: './alphatab/font/', useWorkers: false, engine: 'default', enableLazyLoading: false },
        player: {
          enablePlayer: true,
          enableCursor: true,
          enableAnimatedBeatCursor: true,
          enableUserInteraction: false,
          // Notation scrolls inside its own panel, never the page.
          scrollElement: '#seemusic-notation',
          scrollMode: 'Continuous',
          soundFont: './soundfont/sonivox.sf2',
        },
      });
      this.api.error.on((e: unknown) => onReady(false, String((e as Error)?.message ?? e)));
      this.api.playerReady.on(() => {
        this.ready = true;
        onReady(true);
      });
      this.unsubscribe = null;
      this.api.playerPositionChanged.on((args: { currentTime: number }) => {
        if (this.api) this.clock.setTimeFromAudio(args.currentTime);
      });
    }
    this.api.load(bytes, [trackIndex]);
  }

  isReady() {
    return this.ready;
  }

  play() {
    if (this.api && this.ready && !this.isPlaying()) this.api.playPause();
  }

  pause() {
    if (this.api && this.ready && this.isPlaying()) this.api.playPause();
  }

  stop() {
    this.api?.stop();
  }

  seek(ms: number) {
    if (this.api) this.api.timePosition = ms;
  }

  setSpeed(speed: number) {
    if (this.api) this.api.playbackSpeed = speed;
  }

  private isPlaying(): boolean {
    return !!this.api && this.api.playerState === 1; // alphaTab PlayerState.Playing
  }

  dispose() {
    this.unsubscribe?.();
    this.api?.destroy();
    this.api = null;
  }
}
