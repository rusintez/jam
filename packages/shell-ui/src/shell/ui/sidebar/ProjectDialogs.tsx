import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { IProjectColor, IProjectGlyph } from "@uikit/shell-api/contracts";
import { ArchiveIcon, SearchIcon, XIcon } from "lucide-react";
import {
  DEFAULT_PROJECT_COLOR,
  DEFAULT_PROJECT_GLYPH,
  PROJECT_COLOR_OPTIONS,
  PROJECT_GLYPH_OPTIONS,
  projectColorValue,
} from "../../engine/project-appearance";
import {
  loadLucideCatalog,
  type ILucideIconOption,
} from "../../engine/lucide-catalog";

export type IProjectDraft = {
  name: string;
  glyph: IProjectGlyph;
  color: IProjectColor;
};

type IProjectSubmit = (input: IProjectDraft) => Promise<string | null>;

function ProjectDialogFrame({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog
      open
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="shell-dialog shell-site-dialog"
      >
        <header className="shell-dialog-head">
          <div>
            <DialogTitle className="shell-dialog-title">{title}</DialogTitle>
            <DialogDescription className="shell-dialog-description">
              {description}
            </DialogDescription>
          </div>
          <DialogClose aria-label="Close project dialog">
            <XIcon size={15} />
          </DialogClose>
        </header>
        {children}
      </DialogContent>
    </Dialog>
  );
}

type IProjectForm = {
  name: string;
  setName: (value: string) => void;
  glyph: IProjectGlyph;
  setGlyph: (value: IProjectGlyph) => void;
  color: IProjectColor;
  setColor: (value: IProjectColor) => void;
  error: string;
  busy: boolean;
  submit: () => void;
};

const useProjectForm = (
  initial: IProjectDraft,
  onClose: () => void,
  onSubmit: IProjectSubmit,
): IProjectForm => {
  const [name, setNameState] = React.useState(initial.name);
  const [glyph, setGlyphState] = React.useState(initial.glyph);
  const [color, setColorState] = React.useState(initial.color);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const edit =
    <T,>(setter: (value: T) => void) =>
    (value: T) => {
      setter(value);
      setError("");
    };
  const submit = () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    setError("");
    void onSubmit({ name: name.trim(), glyph, color }).then(nextError => {
      setBusy(false);
      if (nextError) setError(nextError);
      else onClose();
    });
  };
  return {
    name,
    setName: edit(setNameState),
    glyph,
    setGlyph: edit(setGlyphState),
    color,
    setColor: edit(setColorState),
    error,
    busy,
    submit,
  };
};

const GLYPH_PAGE_SIZE = 96;
type IProjectGlyphMode = "popular" | "all";
const glyphMatches = (option: ILucideIconOption, query: string) => {
  const clean = query.trim().toLowerCase();
  if (!clean) return true;
  return (
    option.id.includes(clean) || option.label.toLowerCase().includes(clean)
  );
};
const isCustomGlyph = (glyph: IProjectGlyph) =>
  !PROJECT_GLYPH_OPTIONS.some(option => option.id === glyph);
const findSelectedGlyph = (
  value: IProjectGlyph,
  catalog: readonly ILucideIconOption[] | null,
) => {
  if (!value) return undefined;
  return [...PROJECT_GLYPH_OPTIONS, ...(catalog ?? [])].find(
    option => option.id === value,
  );
};
const includeSelectedGlyph = (
  options: readonly ILucideIconOption[],
  selected: ILucideIconOption | undefined,
  query: string,
) => {
  if (!selected || query.trim().length > 0) return options;
  if (options.some(option => option.id === selected.id)) return options;
  return [selected, ...options];
};
const useProjectGlyphCatalog = (enabled: boolean) => {
  const [catalog, setCatalog] = React.useState<
    readonly ILucideIconOption[] | null
  >(null);
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    if (!enabled || catalog || error) return;
    let alive = true;
    void loadLucideCatalog()
      .then(entries => {
        if (alive) setCatalog(entries);
      })
      .catch(() => {
        if (alive) setError("Could not load Lucide icons");
      });
    return () => {
      alive = false;
    };
  }, [enabled, catalog, error]);
  return { catalog, loading: enabled && !catalog && !error, error };
};
function GlyphOptionButton({
  option,
  selected,
  onChange,
}: {
  option: ILucideIconOption;
  selected: boolean;
  onChange: (value: IProjectGlyph) => void;
}) {
  const Icon = option.icon;
  return (
    <Button
      type="button"
      variant={selected ? "secondary" : "ghost"}
      size="icon-sm"
      className={
        selected
          ? "ring-2 ring-ring ring-offset-2 ring-offset-background"
          : "text-muted-foreground"
      }
      aria-label={option.label}
      aria-pressed={selected}
      title={option.label}
      onClick={() => onChange(option.id)}
    >
      <Icon className="size-4" />
    </Button>
  );
}
function ProjectGlyphGrid({
  options,
  value,
  onChange,
}: {
  options: readonly ILucideIconOption[];
  value: IProjectGlyph;
  onChange: (value: IProjectGlyph) => void;
}) {
  return (
    <div className="shell-project-glyph-grid">
      {options.map(option => (
        <GlyphOptionButton
          key={option.id}
          option={option}
          selected={option.id === value}
          onChange={onChange}
        />
      ))}
    </div>
  );
}
function ProjectGlyphToolbar({
  query,
  all,
  onQuery,
  onToggleAll,
}: {
  query: string;
  all: boolean;
  onQuery: (value: string) => void;
  onToggleAll: () => void;
}) {
  return (
    <div className="shell-project-glyph-toolbar">
      <div className="shell-project-glyph-search">
        <SearchIcon size={14} aria-hidden="true" />
        <Input
          name="project-glyph-search"
          value={query}
          onChange={event => onQuery(event.currentTarget.value)}
          placeholder="Search Lucide icons..."
          aria-label="Search Lucide icons"
        />
      </div>
      <Button
        type="button"
        size="sm"
        variant={all ? "secondary" : "ghost"}
        aria-pressed={all}
        onClick={onToggleAll}
      >
        {all ? "Popular" : "All icons"}
      </Button>
    </div>
  );
}
type IProjectGlyphResultsProps = {
  loading: boolean;
  error: string;
  options: readonly ILucideIconOption[];
  visible: readonly ILucideIconOption[];
  limit: number;
  value: IProjectGlyph;
  onMore: () => void;
  onChange: (value: IProjectGlyph) => void;
};
function ProjectGlyphResults({
  loading,
  error,
  options,
  visible,
  limit,
  value,
  onMore,
  onChange,
}: IProjectGlyphResultsProps) {
  return (
    <>
      {loading ? (
        <p className="shell-project-glyph-status">Loading Lucide icons...</p>
      ) : null}
      {error ? (
        <p className="shell-form-error" role="alert">
          {error}
        </p>
      ) : null}
      <ProjectGlyphGrid options={visible} value={value} onChange={onChange} />
      {!loading && !error && options.length === 0 ? (
        <p className="shell-project-glyph-status">No icons match.</p>
      ) : null}
      {options.length > limit ? (
        <Button type="button" variant="ghost" size="sm" onClick={onMore}>
          Show more ({options.length - limit} left)
        </Button>
      ) : null}
    </>
  );
}
type IProjectGlyphPickerViewProps = IProjectGlyphResultsProps & {
  query: string;
  all: boolean;
  onQuery: (value: string) => void;
  onToggleAll: () => void;
};
function ProjectGlyphPickerView({
  query,
  all,
  loading,
  error,
  options,
  visible,
  limit,
  value,
  onQuery,
  onToggleAll,
  onMore,
  onChange,
}: IProjectGlyphPickerViewProps) {
  return (
    <div className="shell-project-glyph-picker">
      <ProjectGlyphToolbar
        query={query}
        all={all}
        onQuery={onQuery}
        onToggleAll={onToggleAll}
      />
      <ProjectGlyphResults
        loading={loading}
        error={error}
        options={options}
        visible={visible}
        limit={limit}
        value={value}
        onMore={onMore}
        onChange={onChange}
      />
    </div>
  );
}
function ProjectGlyphPicker({
  value,
  onChange,
}: {
  value: IProjectGlyph;
  onChange: (value: IProjectGlyph) => void;
}) {
  const [mode, setMode] = React.useState<IProjectGlyphMode>(() =>
    isCustomGlyph(value) ? "all" : "popular",
  );
  const [query, setQuery] = React.useState("");
  const [limit, setLimit] = React.useState(GLYPH_PAGE_SIZE);
  const wantsCatalog = mode === "all" || query.trim().length > 0;
  const { catalog, loading, error } = useProjectGlyphCatalog(wantsCatalog);
  const source = wantsCatalog ? (catalog ?? []) : PROJECT_GLYPH_OPTIONS;
  const selected = findSelectedGlyph(value, catalog);
  const filtered = source.filter(option => glyphMatches(option, query));
  const options = includeSelectedGlyph(filtered, selected, query);
  const changeQuery = (next: string) => {
    setQuery(next);
    setLimit(GLYPH_PAGE_SIZE);
  };
  const toggleAll = () => {
    setMode(current => (current === "popular" ? "all" : "popular"));
    setLimit(GLYPH_PAGE_SIZE);
  };
  return (
    <ProjectGlyphPickerView
      query={query}
      all={mode === "all"}
      loading={loading}
      error={error}
      options={options}
      visible={options.slice(0, limit)}
      limit={limit}
      value={value}
      onQuery={changeQuery}
      onToggleAll={toggleAll}
      onMore={() => setLimit(current => current + GLYPH_PAGE_SIZE)}
      onChange={onChange}
    />
  );
}

function ProjectColorPicker({
  value,
  onChange,
}: {
  value: IProjectColor;
  onChange: (value: IProjectColor) => void;
}) {
  return (
    <div className="shell-project-color-row">
      {PROJECT_COLOR_OPTIONS.map(option => {
        const selected = option.id === value;
        return (
          <Button
            key={option.id}
            type="button"
            variant="ghost"
            size="icon-sm"
            className={`rounded-full p-0 ${
              selected
                ? "ring-2 ring-ring ring-offset-2 ring-offset-background"
                : ""
            }`}
            aria-label={option.label}
            aria-pressed={selected}
            title={option.label}
            onClick={() => onChange(option.id)}
          >
            <span
              className="size-4 rounded-full"
              style={{ backgroundColor: projectColorValue(option.id) }}
            />
          </Button>
        );
      })}
    </div>
  );
}

function ProjectForm({
  form,
  label,
  placeholder,
  idleLabel,
  busyLabel,
}: {
  form: IProjectForm;
  label: string;
  placeholder: string;
  idleLabel: string;
  busyLabel: string;
}) {
  return (
    <>
      <Field data-invalid={Boolean(form.error) || undefined}>
        <FieldLabel>{label}</FieldLabel>
        <Input
          name="project-name"
          autoFocus
          value={form.name}
          onChange={event => form.setName(event.currentTarget.value)}
          placeholder={placeholder}
        />
      </Field>
      <Field>
        <FieldLabel>Icon</FieldLabel>
        <ProjectGlyphPicker value={form.glyph} onChange={form.setGlyph} />
      </Field>
      <Field>
        <FieldLabel>Color</FieldLabel>
        <ProjectColorPicker value={form.color} onChange={form.setColor} />
      </Field>
      {form.error ? (
        <p className="shell-form-error" role="alert">
          {form.error}
        </p>
      ) : null}
      <ProjectFormActions
        form={form}
        idleLabel={idleLabel}
        busyLabel={busyLabel}
      />
    </>
  );
}

function ProjectFormActions({
  form,
  idleLabel,
  busyLabel,
}: {
  form: IProjectForm;
  idleLabel: string;
  busyLabel: string;
}) {
  return (
    <div className="shell-modal-actions">
      <DialogClose>Cancel</DialogClose>
      <Button
        variant="default"
        disabled={form.busy || !form.name.trim()}
        onClick={form.submit}
      >
        {form.busy ? busyLabel : idleLabel}
      </Button>
    </div>
  );
}

export function NewProjectDialog({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: IProjectSubmit;
}) {
  const form = useProjectForm(
    { name: "", glyph: DEFAULT_PROJECT_GLYPH, color: DEFAULT_PROJECT_COLOR },
    onClose,
    onSubmit,
  );
  return (
    <ProjectDialogFrame
      title="New project"
      description="Group related threads under a project. Choose an icon and color for your sidebar."
      onClose={onClose}
    >
      <ProjectForm
        form={form}
        label="Project name"
        placeholder="e.g. Website launch"
        idleLabel="Create project"
        busyLabel="Creating…"
      />
    </ProjectDialogFrame>
  );
}

export function EditProjectDialog({
  initial,
  onClose,
  onSubmit,
}: {
  initial: IProjectDraft;
  onClose: () => void;
  onSubmit: IProjectSubmit;
}) {
  const form = useProjectForm(initial, onClose, onSubmit);
  return (
    <ProjectDialogFrame
      title="Edit project"
      description="Update the project name, icon, and color."
      onClose={onClose}
    >
      <ProjectForm
        form={form}
        label="Project name"
        placeholder="Project name"
        idleLabel="Save"
        busyLabel="Saving…"
      />
    </ProjectDialogFrame>
  );
}

export function ArchiveProjectDialog({
  name,
  onClose,
  onConfirm,
}: {
  name: string;
  onClose: () => void;
  onConfirm: () => Promise<string | null>;
}) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const confirm = () => {
    if (busy) return;
    setBusy(true);
    setError("");
    void onConfirm().then(nextError => {
      setBusy(false);
      if (nextError) setError(nextError);
      else onClose();
    });
  };
  return (
    <ProjectDialogFrame
      title={`Archive ${name}?`}
      description="The project and its threads will be hidden from active views. They will be available in the archive later."
      onClose={onClose}
    >
      {error ? (
        <p className="shell-form-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="shell-modal-actions">
        <DialogClose>Cancel</DialogClose>
        <Button disabled={busy} onClick={confirm}>
          <ArchiveIcon size={14} aria-hidden="true" />
          {busy ? "Archiving…" : "Archive project"}
        </Button>
      </div>
    </ProjectDialogFrame>
  );
}
