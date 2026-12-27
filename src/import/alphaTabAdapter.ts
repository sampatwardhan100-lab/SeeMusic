// Converts an alphaTab Score (Guitar Pro, MusicXML) into a NormalizedScore.
// alphaTab's enums are used as plain numbers to avoid depending on how they are exported.
import { importer } from '@coderline/alphatab';
import type { ChordSpan, Measure, NoteEvent, NormalizedScore, SlideKind } from '../model/normalized';
import { makeTickToMs, toBpmMap, type TempoPoint } from '../model/time';

export type SourceFormat = 'gp' | 'musicxml';

export interface TrackInfo {
  index: number;
  name: string;
  stringCount: number;
  hasTab: boolean;
}

// alphaTab enum values we rely on (checked against alphaTab 1.9 typings).
const SLIDE_OUT = { Shift: 1, Legato: 2, OutUp: 3, OutDown: 4 } as const;
const SLIDE_IN = { FromBelow: 1, FromAbove: 2 } as const;
const VIBRATO = { Slight: 1, Wide: 2 } as const;
const VELOCITY_BY_DYNAMIC = [20, 35, 50, 65, 80, 95, 110, 125]; // PPP..FFF

export function detectFormat(fileName: string): SourceFormat | 'midi' | null {
  const ext = fileName.toLowerCase().split('.').pop() ?? '';
  if (['gp', 'gp3', 'gp4', 'gp5', 'gpx'].includes(ext)) return 'gp';
  if (['xml', 'musicxml', 'mxl'].includes(ext)) return 'musicxml';
  if (['mid', 'midi'].includes(ext)) return 'midi';
  return null;
}

export function loadAlphaTabScore(bytes: Uint8Array) {
  return importer.ScoreLoader.loadScoreFromBytes(bytes);
}

export function listTracks(score: ReturnType<typeof loadAlphaTabScore>): TrackInfo[] {
  return score.tracks.map((t, i) => {
    const staff = t.staves[0];
    return {
      index: i,
      name: t.name || `Track ${i + 1}`,
      stringCount: staff?.tuning.length ?? 0,
      hasTab: !!staff && staff.tuning.length > 0,
    };
  });
}

export function normalizeTrack(
  score: ReturnType<typeof loadAlphaTabScore>,
  trackIndex: number,
  format: SourceFormat
): NormalizedScore {
  const track = score.tracks[trackIndex];
  const staff = track.staves[0];
  if (!staff || !staff.tuning.length) {
    throw new Error('This track has no tablature. Pick a different track.');
  }

  // alphaTab lists string tunings low-to-high; we use string 1 = highest.
  const stringTuning = staff.tuning;
  const n = stringTuning.length;
  const tuning = Array.from({ length: n }, (_, i) => stringTuning[n - 1 - i]);

  // Tempo: tempo automations on each bar (start of bar only in Phase 1).
  const tempoPoints: TempoPoint[] = [];
  score.masterBars.forEach((mb) => {
    const auto = mb.tempoAutomations?.[0];
    if (auto) tempoPoints.push({ tick: mb.start, bpm: auto.value });
  });
  if (!tempoPoints.length) tempoPoints.push({ tick: 0, bpm: 120 });
  const tickToMs = makeTickToMs(tempoPoints);

  const measures: Measure[] = score.masterBars.map((mb, i) => {
    const next = score.masterBars[i + 1];
    const endTick = next ? next.start : mb.start + mb.calculateDuration();
    return {
      index: i,
      number: mb.barNumber || i + 1,
      startMs: tickToMs(mb.start),
      endMs: tickToMs(endTick),
      timeSig: { num: mb.timeSignatureNumerator, den: mb.timeSignatureDenominator },
    };
  });

  const events: NoteEvent[] = [];
  const eventByNote = new Map<unknown, NoteEvent>();
  const chords: ChordSpan[] = [];

  staff.bars.forEach((bar, measureIndex) => {
    const voice = bar.voices[0];
    if (!voice) return;
    voice.beats.forEach((beat, beatIndex) => {
      if (beat.isEmpty) return;
      const startMs = tickToMs(beat.absolutePlaybackStart);
      const endMs = tickToMs(beat.absolutePlaybackStart + beat.playbackDuration);

      if (beat.hasChord && beat.chord) {
        const frets: (number | null)[] = Array.from({ length: n }, () => null);
        beat.notes.forEach((note) => {
          if (note.string >= 1 && note.string <= n) frets[note.string - 1] = note.fret;
        });
        chords.push({ id: `c${measureIndex}-${beatIndex}`, name: beat.chord.name, startMs, endMs, frets });
      }

      if (beat.isRest) return;
      beat.notes.forEach((note, noteIndex) => {
        // A tie destination extends its origin instead of creating a new event.
        if (note.isTieDestination && note.tieOrigin) {
          const origin = eventByNote.get(note.tieOrigin);
          if (origin) {
            origin.endMs = endMs;
            eventByNote.set(note, origin);
            return;
          }
        }
        if (!(note.string >= 1 && note.string <= n)) return;

        const ev: NoteEvent = {
          id: `e${measureIndex}-${beatIndex}-${noteIndex}`,
          measure: measureIndex,
          startMs,
          endMs,
          string: note.string,
          fret: note.fret,
          midiNote: tuning[note.string - 1] + note.fret,
          velocity: VELOCITY_BY_DYNAMIC[note.dynamics] ?? 80,
        };
        const slide = slideOf(note);
        if (slide) ev.slide = { kind: slide };
        if (note.bendPoints && note.bendPoints.length) {
          // alphaTab offsets run 0..60 across the note. Bend values are kept raw;
          // semitones = raw / 2 is an assumption to confirm with a bend fixture.
          ev.bendPoints = note.bendPoints.map((p) => ({
            tMs: ((p.offset / 60) * (endMs - startMs)),
            raw: p.value,
            semitones: p.value / 2,
          }));
        }
        if (note.vibrato === VIBRATO.Slight) ev.vibrato = 'slight';
        if (note.vibrato === VIBRATO.Wide) ev.vibrato = 'wide';
        if (note.isHammerPullOrigin) ev.hammerOnPullOff = 'origin';
        else if (note.isHammerPullDestination) ev.hammerOnPullOff = 'destination';
        if (note.isPalmMute) ev.palmMute = true;
        if (note.isGhost) ev.ghostNote = true;

        events.push(ev);
        eventByNote.set(note, ev);
      });
    });
  });

  events.sort((a, b) => a.startMs - b.startMs || a.string - b.string);
  chords.sort((a, b) => a.startMs - b.startMs);
  // Each chord lasts until the next chord starts (or the end of the score).
  const durationMs = measures.length ? measures[measures.length - 1].endMs : 0;
  chords.forEach((c, i) => {
    c.endMs = i + 1 < chords.length ? chords[i + 1].startMs : durationMs;
  });

  return {
    title: score.title || 'Untitled',
    source: { format, trackName: track.name || `Track ${trackIndex + 1}`, trackIndex },
    tuning,
    capo: staff.capo ?? 0,
    bpmMap: toBpmMap(tempoPoints, tickToMs),
    measures,
    events,
    chords,
    durationMs,
  };
}

function slideOf(note: { slideOutType: number; slideInType: number }): SlideKind | null {
  switch (note.slideOutType) {
    case SLIDE_OUT.Shift: return 'shiftOut';
    case SLIDE_OUT.Legato: return 'legato';
    case SLIDE_OUT.OutUp: return 'outUp';
    case SLIDE_OUT.OutDown: return 'outDown';
  }
  if (note.slideInType === SLIDE_IN.FromBelow) return 'intoBelow';
  if (note.slideInType === SLIDE_IN.FromAbove) return 'intoAbove';
  return null;
}

