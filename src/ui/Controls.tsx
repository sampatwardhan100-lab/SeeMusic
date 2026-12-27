import type { ViewState } from '../model/normalized';

function Segmented<T extends string>({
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
      <span className="text-xs uppercase tracking-wide text-neutral-400">{label}</span>
      <div className="flex overflow-hidden rounded-lg border border-neutral-700" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            onClick={() => onChange(o.value)}
            aria-pressed={value === o.value}
            className={`px-3 py-1.5 text-sm ${value === o.value ? 'bg-neutral-200 text-neutral-900' : 'hover:bg-neutral-800'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ViewControls({
  view,
  onChange,
}: {
  view: ViewState;
  onChange: (next: Partial<ViewState>) => void;
}) {
  return (
    <div className="flex flex-wrap gap-4">
      <Segmented
        label="Orientation"
        value={view.orientation}
        options={[
          { value: 'landscape', label: 'Horizontal' },
          { value: 'portrait', label: 'Vertical' },
          { value: 'perspective', label: '3D' },
        ]}
        onChange={(orientation) => onChange({ orientation })}
      />
      <Segmented
        label="Style"
        value={view.style}
        options={[
          { value: 'wood', label: 'Wood' },
          { value: 'flat', label: 'Flat' },
        ]}
        onChange={(style) => onChange({ style })}
      />
      <Segmented
        label="Seat"
        value={view.perspective}
        options={[
          { value: 'player', label: 'Player' },
          { value: 'viewer', label: 'Viewer' },
        ]}
        onChange={(perspective) => onChange({ perspective })}
      />
      <Segmented
        label="Labels"
        value={view.labels}
        options={[
          { value: 'name', label: 'Note name' },
          { value: 'interval', label: 'Interval' },
          { value: 'fret', label: 'Fret' },
        ]}
        onChange={(labels) => onChange({ labels })}
      />
      <Segmented
        label="Preview"
        value={view.aspect}
        options={[
          { value: '16:9', label: '16:9' },
          { value: '9:16', label: '9:16' },
        ]}
        onChange={(aspect) => onChange({ aspect })}
      />
    </div>
  );
}
