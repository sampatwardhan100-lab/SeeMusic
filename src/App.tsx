import { useEffect, useMemo, useRef, useState } from 'react';
import { Clock } from './engine/clock';
import { AudioBridge } from './audio/audioBridge';
import { detectFormat, listTracks, loadAlphaTabScore, normalizeTrack, type TrackInfo } from './import/alphaTabAdapter';
import type { NormalizedScore, ViewState } from './model/normalized';
import { DEFAULT_VIEW } from './model/normalized';
import { measureAt } from './engine/renderFrame';
import { Dropzone } from './ui/Dropzone';
import { FretboardCanvas, TabStripCanvas } from './ui/Canvases';
import { Transport, type TransportActions } from './ui/Transport';
import { ViewControls } from './ui/Controls';
import { useClockSnapshot } from './ui/hooks';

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
  const [view, setView] = useState<ViewState>(DEFAULT_VIEW);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>('');
  const [soundStatus, setSoundStatus] = useState<string>('');
  const [showNotation, setShowNotation] = useState(true);

  const snap = useClockSnapshot(clock);

  useEffect(() => {
    if (!audioHost.current) return;
    const bridge = new AudioBridge(audioHost.current, clock);
    audio.current = bridge;
    clock.onLoop((ms) => bridge.seek(ms));
    const unsub = clock.subscribe(() => {
      if (!clock.isPlaying()) bridge.pause();
    });
    return () => {
      unsub();
      bridge.dispose();
      audio.current = null;
    };
  }, [clock]);

  const loadTrack = (alpha: ReturnType<typeof loadAlphaTabScore>, index: number) => {
    const normalized = normalizeTrack(alpha, index, formatRef.current);
    setScore(normalized);
    setTrackIndex(index);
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
    audio.current?.load(bytesRef.current, score.source.trackIndex, (ok, msg) => {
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

  // Keyboard: space toggles play.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement) && score) {
        e.preventDefault();
        actions.togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [score]);

  const barIndex = score ? measureAt(score.measures, snap.time) : -1;
  const barNumber = score && barIndex >= 0 ? score.measures[barIndex].number : 0;

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">SeeMusic prototype</h1>
          <p className="text-sm text-neutral-400">Tab-to-visual player. Phase 1: fretboard, tab strip, transport.</p>
        </div>
        {score && (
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
        )}
      </header>

      <Dropzone onFile={onFile} busy={busy} />
      {message && <p className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{message}</p>}

      {score && (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">{score.title}</h2>
            <p className="text-xs text-neutral-400">
              {score.source.trackName} · {score.tuning.length} strings · {score.measures.length} bars ·{' '}
              {soundStatus}
            </p>
          </div>

          <ViewControls view={view} onChange={(next) => setView((v) => ({ ...v, ...next }))} />

          <div className="flex justify-center">
            <div
              className="relative w-full overflow-hidden rounded-xl bg-black"
              style={{
                aspectRatio: view.aspect === '16:9' ? '16 / 9' : '9 / 16',
                width: view.aspect === '9:16' ? 'min(100%, calc(70vh * 9 / 16))' : '100%',
              }}
            >
              <FretboardCanvas score={score} view={view} clock={clock} />
            </div>
          </div>

          <div className="rounded-xl bg-neutral-900 p-2">
            <TabStripCanvas score={score} view={view} clock={clock} />
          </div>



          <div className="rounded-xl bg-neutral-900 p-4">
            <Transport
              snap={snap}
              duration={score.durationMs}
              actions={actions}
              barNumber={barNumber}
              totalBars={score.measures.length}
              clock={clock}
            />
          </div>
        </>
      )}

      <section className={`rounded-xl bg-neutral-900 p-3 ${score ? '' : 'hidden'}`}>
        <label className="mb-2 flex items-center gap-2 text-sm text-neutral-300">
          <input type="checkbox" checked={showNotation} onChange={(e) => setShowNotation(e.target.checked)} />
          Notation (alphaTab, follows playback)
        </label>
        <div
          ref={audioHost}
          className={`overflow-x-auto rounded-lg bg-white text-black ${showNotation ? '' : 'hidden'}`}
          style={{ minHeight: showNotation ? 220 : 0, maxHeight: 620, overflowY: "auto" }}
        />
      </section>
      <footer className="pt-2 text-xs text-neutral-500">
        Prototype. Sound is alphaTab's built-in SoundFont. MIDI, 3D view, and MP4 export come later.
      </footer>
    </div>
  );
}
