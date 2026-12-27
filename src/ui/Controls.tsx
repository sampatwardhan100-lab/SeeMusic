import type { ViewState } from '../model/normalized';
import { FRET_PRESETS, stepZoom } from '../render/fretWindow';
import { PRESETS, type InstrumentPreset } from '../model/instruments';

export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[11px] uppercase tracking-wide text-neutral-500">{label}</span>
      <div className="flex overflow-hidden rounded-lg border border-neutral-700" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            onClick={() => onChange(o.value)}
            aria-pressed={value === o.value}
            className={`px-2.5 py-1 text-sm ${value === o.value ? 'bg-amber-300 text-neutral-900' : 'text-neutral-200 hover:bg-neutral-800'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function InstrumentPicker({
  value,
  onChange,
}: {
  value: InstrumentPreset['id'] | 'custom';
  onChange: (id: InstrumentPreset['id']) => void;
}) {
  return (
    <Segmented
      label="Strings"
      value={value === 'custom' ? ('' as never) : value}
      options={PRESETS.map((p) => ({ value: p.id, label: p.name }))}
      onChange={onChange}
    />
  );
}

// Labels follow the orientation: in the vertical view string 1 and the nut are left/right or top/bottom.
export function ViewControls({
  view,
  onChange,
  nFrets,
  panMax,
}: {
  view: ViewState;
  onChange: (next: Partial<ViewState>) => void;
  nFrets: number;
  panMax: number;
}) {
  const vertical = view.orientation === 'portrait';
  const stringLabels = vertical
    ? [{ value: 'a', label: 'Left' }, { value: 'b', label: 'Right' }]
    : [{ value: 'a', label: 'Top' }, { value: 'b', label: 'Bottom' }];
  const nutLabels = vertical
    ? [{ value: 'a', label: 'Top' }, { value: 'b', label: 'Bottom' }]
    : [{ value: 'a', label: 'Left' }, { value: 'b', label: 'Right' }];
  const presets = [...FRET_PRESETS.filter((p) => p < nFrets), nFrets];
  const current = Math.min(view.visibleFrets, nFrets);

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <Segmented
        label="View"
        value={view.orientation}
        options={[
          { value: 'landscape', label: 'Horizontal' },
          { value: 'portrait', label: 'Vertical' },
          { value: 'perspective', label: '3D' },
        ]}
        onChange={(orientation) => onChange({ orientation })}
      />
      <Segmented
        label="String 1"
        value={view.stringOneBottom ? 'b' : 'a'}
        options={stringLabels}
        onChange={(v) => onChange({ stringOneBottom: v === 'b' })}
      />
      <Segmented
        label="Nut"
        value={view.nutRight ? 'b' : 'a'}
        options={nutLabels}
        onChange={(v) => onChange({ nutRight: v === 'b' })}
      />
      <Segmented
        label="Wood"
        value={view.style}
        options={[
          { value: 'wood', label: 'Wood' },
          { value: 'flat', label: 'Flat' },
        ]}
        onChange={(style) => onChange({ style })}
      />
      <div className="flex items-center gap-1">
        <span className="mr-1 text-[11px] uppercase tracking-wide text-neutral-500">Frets</span>
        <button
          aria-label="Zoom in"
          className="rounded-lg border border-neutral-700 px-2.5 py-1 hover:bg-neutral-800"
          onClick={() => onChange({ visibleFrets: stepZoom(current, nFrets, 1) })}
        >
          −
        </button>
        <div className="flex overflow-hidden rounded-lg border border-neutral-700" role="group" aria-label="Frets visible">
          {presets.map((p) => (
            <button
              key={p}
              onClick={() => onChange({ visibleFrets: p })}
              aria-pressed={current === p}
              className={`px-2.5 py-1 text-sm ${current === p ? 'bg-amber-300 text-neutral-900' : 'text-neutral-200 hover:bg-neutral-800'}`}
            >
              {p === nFrets && !FRET_PRESETS.includes(p as (typeof FRET_PRESETS)[number]) ? 'All' : p}
            </button>
          ))}
        </div>
        <button
          aria-label="Zoom out"
          className="rounded-lg border border-neutral-700 px-2.5 py-1 hover:bg-neutral-800"
          onClick={() => onChange({ visibleFrets: stepZoom(current, nFrets, -1) })}
        >
          +
        </button>
      </div>
      <Segmented
        label="Window"
        value={view.follow ? 'follow' : 'manual'}
        options={[
          { value: 'follow', label: 'Follow' },
          { value: 'manual', label: 'Manual' },
        ]}
        onChange={(v) => onChange({ follow: v === 'follow' })}
      />
      {!view.follow && (
        <label className="flex items-center gap-2 text-xs text-neutral-400">
          Pan
          <input
            type="range"
            min={0}
            max={Math.max(0, panMax)}
            value={Math.min(view.panFret, panMax)}
            onChange={(e) => onChange({ panFret: Number(e.target.value) })}
            aria-label="Pan fret window"
          />
        </label>
      )}
      <Segmented
        label="Labels"
        value={view.labels}
        options={[
          { value: 'name', label: 'Note' },
          { value: 'interval', label: 'Interval' },
          { value: 'fret', label: 'Fret' },
        ]}
        onChange={(labels) => onChange({ labels })}
      />
    </div>
  );
}
