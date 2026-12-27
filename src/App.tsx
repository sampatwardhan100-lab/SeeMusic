import { useEffect, useMemo, useRef, useState } from 'react';
import { Clock } from './engine/clock';
import { AudioBridge } from './audio/audioBridge';
import { detectFormat, listTracks, loadAlphaTabScore, normalizeTrack, type TrackInfo } from './import/alphaTabAdapter';
import type { NormalizedScore, ViewState } from './model/normalized';
import { DEFAULT_VIEW } from './model/normalized';
import { measureAt, renderFrame } from './engine/renderFrame';
import { maxFretOf } from './model/score';
import { detectPreset, presetFor, retuneScore, type InstrumentPreset, type OutOfRange } from './model/instruments';
import { Segmented } from './ui/Controls';
import { letterOf } from './model/notes';
import { Dropzone } from './ui/Dropzone';
import { FretboardCanvas, TabStripCanvas } from './ui/Canvases';
import { Transport, type TransportActions } from './ui/Transport';
import { InstrumentPicker, ViewControls } from './ui/Controls';
import { useClockSnapshot } from './ui/hooks';

// Notes are re-fingered up to this fret when the string set changes.
const FINGER_LIMIT = 24;
type ScoreMode = 'both' | 'notation' | 'tab';

export default function App() {
  const clock = useMemo(() => new Clock(), []);
  const audioHost = useRef<HTMLDivElement>(null);
  const audio = useRef<AudioBridge | null>(null);
  const alphaScore = useRef<ReturnType<typeof loadAlphaTabScore> | null>(null);
  const bytesRef = useRef<Uint8Array | null>(null);
  const formatRef = useRef<'gp' | 'musicxml'>('gp');

  const [score, setScore] = useState<NormalizedScore | null>(null);
  const [tracks, setTracks] = useState<TrackInfo[]>([]);
  const [trackIndex, setTrackIndex] = useState(0);
  const [instrument, setInstrument] = useState<InstrumentPreset['id'] | 'custom'>('guitar');
  const [view, setView] = useState<ViewState>(DEFAULT_VIEW);
  const [scoreMode, setScoreMode] = useState<ScoreMode>('both');
  const [outOfRange, setOutOfRange] = useState<OutOfRange>('octave');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>('');
  const [soundStatus, setSoundStatus] = useState<string>('');

  const snap = useClockSnapshot(clock);

  // The score shown is the imported score, re-fingered for the chosen string set.
  const retuned = useMemo(() => {
    if (!score) return null;
    if (instrument === 'custom') return { score, dropped: 0, shifted: 0 };
    return retuneScore(score, presetFor(instrument).tuning, FINGER_LIMIT, outOfRange);
  }, [score, instrument, outOfRange]);
  const shown = retuned?.score ?? null;
  const nFrets = shown ? Math.max(1, maxFretOf(shown)) : 1;

  // The notation host only exists once a score is shown, so the audio bridge is created then.
  const ensureBridge = () => {
    if (audio.current || !audioHost.current) return audio.current;
    const bridge = new AudioBridge(audioHost.current, clock);
    audio.current = bridge;
    clock.onLoop((ms) => bridge.seek(ms));
    clock.subscribe(() => {
      if (!clock.isPlaying()) bridge.pause();
    });
    return bridge;
  };
  useEffect(() => () => audio.current?.dispose(), []);

  const loadTrack = (alpha: ReturnType<typeof loadAlphaTabScore>, index: number) => {
    const normalized = normalizeTrack(alpha, index, formatRef.current);
    setScore(normalized);
    setTrackIndex(index);
    setInstrument(detectPreset(normalized.tuning));
    clock.pause();
    clock.setDuration(normalized.durationMs);
    clock.setLoop(null);
    clock.seek(0);
    audio.current?.seek(0);
  };

  // Load audio and notation after React has shown the panel, so alphaTab can size itself.
  useEffect(() => {
    if (!score || !bytesRef.current) return;
    setSoundStatus('Loading sound…');
    ensureBridge()?.load(bytesRef.current, score.source.trackIndex, (ok, msg) => {
      setSoundStatus(ok ? 'Sound ready' : `Sound unavailable: ${msg ?? 'unknown error'}`);
    });
  }, [score]);

  const onFile = async (file: File) => {
    setMessage('');
    const format = detectFormat(file.name);
    if (format === 'midi') {
      setMessage('MIDI import is planned for Phase 2. Use Guitar Pro or MusicXML for now.');
      return;
    }
    if (!format) {
      setMessage('This file type is not supported.');
      return;
    }
    setBusy(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const alpha = loadAlphaTabScore(bytes);
      const list = listTracks(alpha);
      const first = list.find((t) => t.hasTab);
      if (!first) throw new Error('No tablature was found in this file.');
      alphaScore.current = alpha;
      bytesRef.current = bytes;
      formatRef.current = format;
      setTracks(list);
      loadTrack(alpha, first.index);
    } catch (err) {
      setScore(null);
      setMessage(err instanceof Error ? err.message : 'The file could not be read.');
    } finally {
      setBusy(false);
    }
  };

  const onTrackChange = (index: number) => {
    if (alphaScore.current) {
      try {
        loadTrack(alphaScore.current, index);
      } catch (err) {
        setMessage(err instanceof Error ? err.message : 'This track could not be shown.');
      }
    }
  };

  const actions: TransportActions = {
    togglePlay: () => {
      if (!score) return;
      if (clock.isPlaying()) {
        clock.pause();
        audio.current?.pause();
      } else {
        audio.current?.seek(clock.now());
        audio.current?.setSpeed(clock.getSpeed());
        clock.play();
        audio.current?.play();
      }
    },
    restart: () => {
      clock.seek(0);
      audio.current?.seek(0);
    },
    seek: (ms) => {
      clock.seek(ms);
      audio.current?.seek(ms);
    },
    setSpeed: (s) => {
      clock.setSpeed(s);
      audio.current?.setSpeed(clock.getSpeed());
    },
    setLoopA: () => {
      const cur = clock.getLoop();
      const end = cur?.endMs ?? (score?.durationMs ?? 0);
      clock.setLoop({ startMs: clock.now(), endMs: end });
    },
    setLoopB: () => {
      const cur = clock.getLoop();
      clock.setLoop({ startMs: cur?.startMs ?? 0, endMs: clock.now() });
    },
    clearLoop: () => clock.setLoop(null),
  };

  // Keyboard: space toggles play, unless a control has focus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.code === 'Space' && tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'BUTTON' && score) {
        e.preventDefault();
        actions.togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [score]);

  const barIndex = shown ? measureAt(shown.measures, snap.time) : -1;
  const barNumber = shown && barIndex >= 0 ? shown.measures[barIndex].number : 0;
  const tuningLabel = shown
    ? shown.tuning
        .slice()
        .reverse()
        .map((m) => letterOf(m))
        .reverse()
        .join(' ')
    : '';

  return (
    <div className={`bg-[#0b0c10] text-neutral-100 ${shown ? 'flex h-dvh flex-col overflow-hidden' : 'min-h-dvh'}`}>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-neutral-800 px-4 py-2">
        <div className="flex items-baseline gap-2">
          <span className="text-lg font-bold tracking-tight text-amber-300">SeeMusic</span>
          {shown && <span className="truncate text-sm text-neutral-400">{shown.title}</span>}
        </div>
        {shown && (
          <>
            <InstrumentPicker value={instrument} onChange={setInstrument} />
            <Segmented
              label="Out of range"
              value={outOfRange}
              options={[
                { value: 'octave', label: 'Octave shift' },
                { value: 'drop', label: 'Leave out' },
              ]}
              onChange={setOutOfRange}
            />
            <span className="rounded-md bg-neutral-900 px-2 py-1 font-mono text-xs text-neutral-300" title="Tuning, string 1 first">
              {instrument === 'custom' ? 'Custom tuning' : tuningLabel}
            </span>
            <label className="flex items-center gap-2 text-sm">
              Track
              <select
                className="rounded-lg border border-neutral-700 bg-neutral-900 px-2 py-1"
                value={trackIndex}
                onChange={(e) => onTrackChange(Number(e.target.value))}
              >
                {tracks.map((t) => (
                  <option key={t.index} value={t.index} disabled={!t.hasTab}>
                    {t.name}
                    {!t.hasTab ? ' (no tab)' : ''}
                  </option>
                ))}
              </select>
            </label>
            <details className="ml-auto">
              <summary className="cursor-pointer text-sm text-neutral-300">Open another file</summary>
              <div className="mt-2 w-80">
                <Dropzone onFile={onFile} busy={busy} />
              </div>
            </details>
          </>
        )}
      </header>

      {!shown && (
        <main className="mx-auto w-full max-w-3xl space-y-4 p-6">
          <h1 className="text-3xl font-bold tracking-tight">SeeMusic</h1>
          <p className="text-neutral-400">Open a Guitar Pro or MusicXML file to see it played on a fretboard, with tab and notation.</p>
          <Dropzone onFile={onFile} busy={busy} />
          {message && <p className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{message}</p>}
        </main>
      )}

      {shown && (
        <>
          {message && <p className="border-b border-red-500/40 bg-red-500/10 px-4 py-2 text-sm text-red-300">{message}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 px-4 py-2">
            <ViewControls
              view={view}
              nFrets={nFrets}
              panMax={nFrets - Math.min(view.visibleFrets, nFrets)}
              onChange={(next) => setView((v) => ({ ...v, ...next }))}
            />
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-3">
            <div className="flex min-h-0 flex-1 gap-3">
              <div className="relative flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden rounded-xl bg-black">
                <div
                  className="relative"
                  style={
                    view.aspect === '9:16'
                      ? { aspectRatio: '9 / 16', height: '100%', maxWidth: '100%' }
                      : { width: '100%', height: '100%' }
                  }
                >
                  <FretboardCanvas score={shown} view={view} clock={clock} nFrets={nFrets} />
                </div>
                <button
                  onClick={() => setView((v) => ({ ...v, aspect: v.aspect === '16:9' ? '9:16' : '16:9' }))}
                  className="absolute bottom-2 right-2 rounded-md bg-neutral-900/80 px-2 py-1 text-xs text-neutral-300 hover:bg-neutral-800"
                  aria-label="Toggle preview aspect"
                  title="Full uses the whole stage. 9:16 previews a vertical export frame."
                >
                  {view.aspect === '16:9' ? 'Full stage' : '9:16 preview'}
                </button>
              </div>
              <aside className="hidden w-52 shrink-0 flex-col gap-3 rounded-xl bg-neutral-900 p-3 lg:flex">
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-neutral-500">Bar</div>
                  <div className="text-2xl font-semibold tabular-nums">
                    {barNumber} <span className="text-sm text-neutral-500">/ {shown.measures.length}</span>
                  </div>
                </div>
                <Upcoming score={shown} clock={clock} view={view} />
                <div className="mt-auto text-xs text-neutral-500">{soundStatus}</div>
                {retuned && retuned.shifted > 0 && (
                  <div className="text-xs text-amber-300">
                    {retuned.shifted} notes moved by octaves to fit this string set. Sound stays as the original recording.
                  </div>
                )}
                {retuned && retuned.dropped > 0 && (
                  <div className="text-xs text-amber-300">
                    {retuned.dropped} notes are out of range for this string set and are left out.
                  </div>
                )}
              </aside>
            </div>

            <section className="flex flex-none flex-col rounded-xl bg-neutral-900">
              <div className="flex items-center gap-3 border-b border-neutral-800 px-3 py-2">
                <span className="text-[11px] uppercase tracking-wide text-neutral-500">Score</span>
                <div className="flex overflow-hidden rounded-lg border border-neutral-700" role="group" aria-label="Score view">
                  {(
                    [
                      ['both', 'Notation + tab'],
                      ['notation', 'Notation'],
                      ['tab', 'Tab'],
                    ] as [ScoreMode, string][]
                  ).map(([v, label]) => (
                    <button
                      key={v}
                      onClick={() => setScoreMode(v)}
                      aria-pressed={scoreMode === v}
                      className={`px-2.5 py-1 text-sm ${scoreMode === v ? 'bg-amber-300 text-neutral-900' : 'text-neutral-200 hover:bg-neutral-800'}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <span className="ml-auto truncate text-xs text-neutral-500">{shown.source.trackName}</span>
              </div>
              <div className="flex min-h-0 flex-col gap-2 p-2">
                <div
                  id="seemusic-notation"
                  ref={audioHost}
                  className={`overflow-y-auto rounded-lg bg-white text-black ${scoreMode === 'tab' ? 'hidden' : ''}`}
                  style={{ height: '24vh' }}
                />
                <div className={scoreMode === 'notation' ? 'hidden' : ''}>
                  <TabStripCanvas score={shown} view={view} clock={clock} />
                </div>
              </div>
            </section>

            <div className="rounded-xl bg-neutral-900 p-3">
              <Transport
                snap={snap}
                duration={shown.durationMs}
                actions={actions}
                barNumber={barNumber}
                totalBars={shown.measures.length}
                clock={clock}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// The next few notes, read from the same frame model as the fretboard.
function Upcoming({ score, clock, view }: { score: NormalizedScore; clock: Clock; view: ViewState }) {
  const [items, setItems] = useState<string[]>([]);
  useEffect(() => {
    const id = window.setInterval(() => {
      const frame = renderFrame(score, { ...view, lookaheadMs: 2500 }, clock.now());
      const next = frame.ghosts
        .slice(0, 5)
        .map((g) => `${letterOf(g.event.midiNote)} · string ${g.event.string}, fret ${g.event.fret}`);
      setItems(next);
    }, 150);
    return () => window.clearInterval(id);
  }, [score, clock, view]);
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wide text-neutral-500">Coming up</div>
      <ul className="mt-1 space-y-1 text-sm text-neutral-300">
        {items.length === 0 && <li className="text-neutral-500">Nothing in the next moments</li>}
        {items.map((t, i) => (
          <li key={i} className="tabular-nums">
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}
