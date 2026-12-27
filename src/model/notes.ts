const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const letterOf = (midi: number) => NAMES[((midi % 12) + 12) % 12];
export const nameOf = (midi: number) => letterOf(midi) + (Math.floor(midi / 12) - 1);
