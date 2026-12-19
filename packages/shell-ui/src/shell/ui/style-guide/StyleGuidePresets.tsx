import * as React from "react";
import { Input } from "@/components/ui/input";
import { SearchIcon } from "lucide-react";
import {
  filterDesignPresets,
  groupDesignPresets,
  type IDesignSystemGroup,
  type IDesignSystemPreset,
} from "../../engine/style-guide-presets";

let presetCache: Promise<IDesignSystemPreset[]> | null = null;

const loadDesignPresets = () => {
  if (!presetCache) {
    presetCache = fetch("/design-system-presets.json")
      .then(response => {
        if (!response.ok) {
          throw new Error(`Could not load design systems (${response.status})`);
        }
        return response.json() as Promise<{ presets?: IDesignSystemPreset[] }>;
      })
      .then(data => data.presets ?? [])
      .catch(error => {
        presetCache = null;
        throw error;
      });
  }
  return presetCache;
};

const useDesignPresets = () => {
  const [presets, setPresets] = React.useState<IDesignSystemPreset[] | null>(
    null,
  );
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    let alive = true;
    loadDesignPresets()
      .then(next => {
        if (alive) setPresets(next);
      })
      .catch(nextError => {
        if (alive) {
          setError(
            nextError instanceof Error
              ? nextError.message
              : "Could not load design systems",
          );
        }
      });
    return () => {
      alive = false;
    };
  }, []);
  return { presets, error };
};

function PresetOptgroups({
  groups,
}: {
  groups: readonly IDesignSystemGroup[];
}) {
  return (
    <>
      {groups.map(group => (
        <optgroup key={group.category} label={group.category}>
          {group.items.map(item => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  );
}

function PresetPickerControls({
  presets,
  groups,
  query,
  selectedId,
  onQuery,
  onSelect,
}: {
  presets: readonly IDesignSystemPreset[] | null;
  groups: readonly IDesignSystemGroup[];
  query: string;
  selectedId: string;
  onQuery: (value: string) => void;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="shell-preset-picker-controls">
      <div className="shell-drive-search shell-preset-search">
        <SearchIcon size={14} aria-hidden="true" />
        <Input
          aria-label="Search design system presets"
          placeholder="Search presets (e.g. Stripe, editorial)…"
          value={query}
          onChange={event => onQuery(event.currentTarget.value)}
        />
      </div>
      <select
        className="shell-preset-select"
        aria-label="Design system preset"
        disabled={presets === null}
        value={selectedId}
        onChange={event => onSelect(event.target.value)}
      >
        <option value="">
          {presets === null
            ? "Loading presets…"
            : `Choose a preset (${presets.length})…`}
        </option>
        <PresetOptgroups groups={groups} />
      </select>
    </div>
  );
}

export function StyleGuidePresetPicker({
  disabled,
  onPick,
}: {
  disabled: boolean;
  onPick: (preset: IDesignSystemPreset) => void;
}) {
  const { presets, error } = useDesignPresets();
  const [query, setQuery] = React.useState("");
  const [selectedId, setSelectedId] = React.useState("");
  const filtered = React.useMemo(
    () => filterDesignPresets(presets ?? [], query),
    [presets, query],
  );
  const groups = React.useMemo(() => groupDesignPresets(filtered), [filtered]);
  const selected = (presets ?? []).find(item => item.id === selectedId) ?? null;
  const choose = (id: string) => {
    setSelectedId(id);
    const preset = (presets ?? []).find(item => item.id === id);
    if (preset) onPick(preset);
  };
  return (
    <div className="shell-preset-picker" data-disabled={disabled || undefined}>
      <PresetPickerControls
        presets={presets}
        groups={groups}
        query={query}
        selectedId={selectedId}
        onQuery={value => {
          setQuery(value);
          setSelectedId("");
        }}
        onSelect={choose}
      />
      {selected ? (
        <p className="shell-field-hint">
          {selected.category} · {selected.summary}
        </p>
      ) : null}
      {error ? (
        <p className="shell-form-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
