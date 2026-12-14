import * as React from "react";
import type { TypesOf } from "@ui-sdk/core";
import { board } from "../board";
import { ImageSearchResults } from "./image-search-results";
import { useImageSearch } from "./use-image-search";

type BoardApi = TypesOf<typeof board>["api"];
type Search = ReturnType<typeof useImageSearch>;

const focusables = (node: HTMLElement) => [
  ...node.querySelectorAll<HTMLElement>(
    'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
  ),
];

const trapTab = (event: KeyboardEvent, node: HTMLElement) => {
  const items = focusables(node);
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

function useDialogKeys(
  ref: React.RefObject<HTMLDivElement | null>,
  onClose: () => void,
  returnFocus?: HTMLElement | null,
) {
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if (event.key === "Tab" && ref.current) {
        trapTab(event, ref.current);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      if (returnFocus?.isConnected) returnFocus.focus();
    };
  }, [onClose, ref, returnFocus]);
}

function SearchForm({
  search,
  onClose,
}: {
  search: Search;
  onClose: () => void;
}) {
  return (
    <form
      className="board-image-searchbar"
      role="search"
      aria-label={search.iconMode ? "Icon search" : "Image search"}
      onSubmit={event => {
        event.preventDefault();
        void search.search();
      }}
    >
      <input
        autoFocus
        value={search.query}
        onChange={event => search.changeQuery(event.target.value)}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing && event.key === "Enter") {
            event.preventDefault();
          }
        }}
        placeholder={
          search.iconMode
            ? "Search icons (arrow, robot, check…)"
            : "Search images on the web"
        }
        aria-label={search.iconMode ? "Search icons" : "Search images"}
      />
      <button
        type="submit"
        disabled={!search.query.trim() || search.status === "loading"}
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
  );
}

function SurfaceToggle({ search }: { search: Search }) {
  if (!search.iconMode) return null;
  return (
    <div className="board-icon-surface" role="group" aria-label="Icon surface">
      {(["transparent", "card"] as const).map(surface => (
        <button
          key={surface}
          type="button"
          aria-pressed={search.surface === surface}
          data-active={search.surface === surface ? "" : undefined}
          onClick={() => search.setSurface(surface)}
        >
          {surface === "transparent" ? "Transparent" : "Card"}
        </button>
      ))}
    </div>
  );
}

function Footer({ search }: { search: Search }) {
  return (
    <div className="board-image-footer">
      <span aria-live="polite">
        {search.error ||
          (search.selected
            ? search.selected.title
            : search.iconMode
              ? "Select an icon"
              : "Select an image")}
      </span>
      <button
        type="button"
        className="board-image-insert"
        data-ready={search.selected ? "" : undefined}
        disabled={!search.selected || search.inserting}
        onClick={() => void search.insert()}
      >
        {search.inserting
          ? "Inserting…"
          : search.iconMode
            ? "Insert icon"
            : "Insert image"}
      </button>
    </div>
  );
}

function SearchBody({ search }: { search: Search }) {
  return (
    <div
      className="board-image-results"
      role="region"
      aria-label={search.iconMode ? "Icon results" : "Image results"}
      aria-live="polite"
      aria-busy={search.status === "loading"}
    >
      <ImageSearchResults
        status={search.status}
        results={search.results}
        selected={search.selected}
        kind={search.iconMode ? "icon" : "image"}
        onSelect={result => {
          search.setSelected(result);
          search.setError("");
        }}
        onRetry={() => void search.search()}
      />
    </div>
  );
}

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
  const dialogRef = React.useRef<HTMLDivElement>(null);
  const search = useImageSearch(api, mode, onClose, uploadImage);
  useDialogKeys(dialogRef, onClose, returnFocus);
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
        aria-label={search.iconMode ? "Insert icon" : "Search images"}
        aria-busy={search.status === "loading" || search.inserting}
      >
        <SearchForm search={search} onClose={onClose} />
        <SurfaceToggle search={search} />
        <SearchBody search={search} />
        <Footer search={search} />
      </div>
    </div>
  );
}
