// Moved legacy image-search UI; split into smaller components in a follow-up.
import * as React from "react";
import type { TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import { timeoutSignal } from "../abort";
import { createLatestGate } from "../latest-gate";
import {
  insertSearchImage,
  searchDirect,
  searchIcons,
} from "./image-search-client";
import type { ImageSearchResult } from "./image-search-types";
import type { IconSurface } from "@uikit/protocol/icon-surface";
import { ImageSearchResults } from "./image-search-results";

type BoardApi = TypesOf<typeof board>["api"];

const dialogFocusables = (node: HTMLElement) => [
  ...node.querySelectorAll<HTMLElement>(
    'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
  ),
];

const trapTab = (event: KeyboardEvent, node: HTMLElement) => {
  const items = dialogFocusables(node);
  if (!items.length) return;
  const first = items[0]!;
  const last = items[items.length - 1]!;
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
};

async function fetchServerImages(value: string) {
  const response = await fetch(
    `/api/images/search?q=${encodeURIComponent(value)}`,
    { signal: timeoutSignal(10_000) },
  );
  if (!response.ok) throw new Error("Search failed");
  const data = (await response.json()) as { results?: ImageSearchResult[] };
  return data.results ?? [];
}

async function fallbackSearch(
  value: string,
  direct: ImageSearchResult[] | null,
) {
  try {
    return { results: await fetchServerImages(value), error: false };
  } catch {
    return direct !== null
      ? { results: [], error: false }
      : { results: [], error: true };
  }
}

type SearchOutcome = { results: ImageSearchResult[]; error: boolean } | null;

async function resolveSearch(
  value: string,
  iconMode: boolean,
  current: () => boolean,
): Promise<SearchOutcome> {
  const icons = await searchIcons(value, iconMode);
  if (!current()) return null;
  if (iconMode) return { results: icons, error: false };
  const direct = await searchDirect(value);
  if (!current()) return null;
  const combined = [...icons, ...(direct ?? [])];
  if (combined.length) return { results: combined, error: false };
  const fallback = await fallbackSearch(value, direct);
  return current() ? fallback : null;
}

// The legacy dialog still owns its search/insert orchestration.
// oxlint-disable-next-line max-lines-per-function complexity
export function ImageSearchDialog({
  api,
  mode = "image",
  onClose,
  uploadImage,
  returnFocus,
}: {
  api: BoardApi;
  mode?: "image" | "icon";
  onClose: () => void;
  uploadImage?: (file: Blob) => Promise<string | null>;
  returnFocus?: HTMLElement | null;
}) {
  const iconMode = mode === "icon";
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<ImageSearchResult[]>([]);
  const [selected, setSelected] = React.useState<ImageSearchResult | null>(
    null,
  );
  const [status, setStatus] = React.useState<
    "idle" | "loading" | "done" | "error"
  >("idle");
  const [inserting, setInserting] = React.useState(false);
  const insertBusy = React.useRef(false);
  const searchGate = React.useRef(createLatestGate());
  const [surface, setSurface] = React.useState<IconSurface>("transparent");
  const [error, setError] = React.useState("");
  const dialogRef = React.useRef<HTMLDivElement>(null);
  const closeRef = React.useRef(onClose);
  const alive = React.useRef(true);

  React.useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  React.useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      trapTab(event, dialogRef.current);
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      if (returnFocus?.isConnected) returnFocus.focus();
    };
  }, [returnFocus]);

  const search = async () => {
    const value = query.trim();
    if (!value) return;
    const seq = searchGate.current.start();
    setStatus("loading");
    setSelected(null);
    setError("");
    const outcome = await resolveSearch(value, iconMode, () =>
      searchGate.current.isCurrent(seq),
    );
    if (!outcome) return;
    setResults(outcome.results);
    setStatus(outcome.error ? "error" : "done");
  };

  const insert = async () => {
    if (!selected || insertBusy.current) return;
    insertBusy.current = true;
    setInserting(true);
    setError("");
    try {
      await insertSearchImage(
        api,
        selected,
        uploadImage,
        surface,
        () => alive.current,
      );
      if (!alive.current) return;
      onClose();
    } catch {
      setError(
        iconMode
          ? "Could not insert that icon."
          : "Could not insert that image.",
      );
    } finally {
      insertBusy.current = false;
      setInserting(false);
    }
  };

  return (
    <div
      className="board-image-backdrop"
      onPointerDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="board-image-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={iconMode ? "Insert icon" : "Search images"}
        aria-busy={status === "loading" || inserting}
      >
        <form
          className="board-image-searchbar"
          role="search"
          aria-label={iconMode ? "Icon search" : "Image search"}
          onSubmit={event => {
            event.preventDefault();
            void search();
          }}
        >
          <input
            autoFocus
            value={query}
            onChange={event => {
              setQuery(event.target.value);
              searchGate.current.start();
              setStatus("idle");
              setSelected(null);
              setError("");
            }}
            onKeyDown={event => {
              if (event.nativeEvent.isComposing && event.key === "Enter") {
                event.preventDefault();
              }
            }}
            placeholder={
              iconMode
                ? "Search icons (arrow, robot, check…)"
                : "Search images on the web"
            }
            aria-label={iconMode ? "Search icons" : "Search images"}
          />
          <button
            type="submit"
            disabled={!query.trim() || status === "loading"}
          >
            Search
          </button>
          <button
            type="button"
            className="board-image-close"
            aria-label="Close"
            onClick={onClose}
          >
            ×
          </button>
        </form>
        {iconMode ? (
          <div
            className="board-icon-surface"
            role="group"
            aria-label="Icon surface"
          >
            <button
              type="button"
              aria-pressed={surface === "transparent"}
              data-active={surface === "transparent" ? "" : undefined}
              onClick={() => setSurface("transparent")}
            >
              Transparent
            </button>
            <button
              type="button"
              aria-pressed={surface === "card"}
              data-active={surface === "card" ? "" : undefined}
              onClick={() => setSurface("card")}
            >
              Card
            </button>
          </div>
        ) : null}
        <div
          className="board-image-results"
          role="region"
          aria-label={iconMode ? "Icon results" : "Image results"}
          aria-live="polite"
          aria-busy={status === "loading"}
        >
          <ImageSearchResults
            status={status}
            results={results}
            selected={selected}
            kind={mode}
            onSelect={result => {
              setSelected(result);
              setError("");
            }}
            onRetry={() => void search()}
          />
        </div>
        <div className="board-image-footer">
          <span aria-live="polite">
            {error ||
              (selected
                ? selected.title
                : iconMode
                  ? "Select an icon"
                  : "Select an image")}
          </span>
          <button
            type="button"
            className="board-image-insert"
            data-ready={selected ? "" : undefined}
            disabled={!selected || inserting}
            onClick={() => void insert()}
          >
            {inserting
              ? "Inserting…"
              : iconMode
                ? "Insert icon"
                : "Insert image"}
          </button>
        </div>
      </div>
    </div>
  );
}
