// Normalized score: the only shape the rest of the app reads.
// Every importer (Guitar Pro, MusicXML, later MIDI) must produce this.

export type Ms = number;

export interface BpmPoint {
  atMs: Ms;
  bpm: number;
}

export interface BpmMap {
  points: BpmPoint[]; // sorted by atMs; the bpm holds until the next point
}

export interface Measure {
  index: number; // 0-based position in the score
  number: number; // displayed bar number
  startMs: Ms;
  endMs: Ms;
  timeSig: { num: number; den: number };
}

export interface BendPoint {
  tMs: Ms; // time from the note start
  semitones: number; // raw alphaTab value is kept in `raw` for now; see importer notes
  raw: number;
}

export type SlideKind = 'shiftIn' | 'shiftOut' | 'legato' | 'intoBelow' | 'intoAbove' | 'outUp' | 'outDown';

export interface NoteEvent {
  id: string;
  measure: number; // index into NormalizedScore.measures
  startMs: Ms;
  endMs: Ms;
  string: number; // 1 = highest-pitched string
  fret: number; // 0 = open
  midiNote: number;
  velocity: number; // 0..127
  slide?: { kind: SlideKind };
  bendPoints?: BendPoint[];
  vibrato?: 'slight' | 'wide';
  hammerOnPullOff?: 'origin' | 'destination';
  palmMute?: boolean;
  ghostNote?: boolean;
}

export interface ChordSpan {
  id: string;
  name: string;
  startMs: Ms;
  endMs: Ms;
  frets: (number | null)[]; // index 0 = string 1; null = not played
}

export interface NormalizedScore {
  title: string;
  source: { format: 'gp' | 'musicxml'; trackName: string; trackIndex: number };
  tuning: number[]; // MIDI pitch per string, index 0 = string 1
  capo: number;
  bpmMap: BpmMap;
  measures: Measure[];
  events: NoteEvent[]; // sorted by startMs
  chords: ChordSpan[]; // sorted by startMs
  durationMs: Ms;
}

export interface ViewState {
  orientation: 'landscape' | 'portrait' | 'perspective';
  style: 'wood' | 'flat';
  perspective: 'player' | 'viewer'; // which side of the neck the player sits on
  labels: 'name' | 'interval' | 'fret';
  lookaheadMs: number;
  aspect: '16:9' | '9:16';
}

export const DEFAULT_VIEW: ViewState = {
  orientation: 'landscape',
  style: 'wood',
  perspective: 'player',
  labels: 'fret',
  lookaheadMs: 600,
  aspect: '16:9',
};
