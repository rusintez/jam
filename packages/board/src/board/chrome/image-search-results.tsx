import * as React from "react";
import { imageResultMeta, type ImageSearchResult } from "./image-search-types";

export function ImageSearchTile({
  result,
  selected,
  onSelect,
}: {
  result: ImageSearchResult;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className="board-image-tile"
      aria-label={`Select ${result.title}`}
      aria-pressed={selected}
      data-selected={selected ? "" : undefined}
      data-icon={result.icon ? "" : undefined}
      onClick={onSelect}
    >
      <img src={result.thumbnail} alt="" loading="lazy" />
      <span className="board-image-tile-body">
        <strong>{result.title}</strong>
        <span>{imageResultMeta(result)}</span>
        <span>
          {result.creator ?? "Unknown creator"} · {result.license ?? "License"}
        </span>
      </span>
    </button>
  );
}

function ImageSearchStatus({
  status,
  kind,
  onRetry,
}: {
  status: "idle" | "loading" | "error";
  kind: "image" | "icon";
  onRetry: () => void;
}) {
  if (status === "loading") {
    return <div className="board-image-empty">Searching…</div>;
  }
  if (status === "error") {
    return (
      <div className="board-image-empty">
        {kind === "icon" ? "Icon" : "Image"} search unavailable.
        <button
          type="button"
          aria-label={
            kind === "icon" ? "Retry icon search" : "Retry image search"
          }
          onClick={onRetry}
        >
          Retry
        </button>
      </div>
    );
  }
  return (
    <div className="board-image-empty">
      Search for {kind === "icon" ? "an icon" : "an image"} to begin.
    </div>
  );
}

export function ImageSearchResults({
  status,
  results,
  selected,
  kind = "image",
  onSelect,
  onRetry,
}: {
  status: "idle" | "loading" | "done" | "error";
  results: ImageSearchResult[];
  selected: ImageSearchResult | null;
  kind?: "image" | "icon";
  onSelect: (result: ImageSearchResult) => void;
  onRetry: () => void;
}) {
  if (status !== "done") {
    return <ImageSearchStatus status={status} kind={kind} onRetry={onRetry} />;
  }
  if (!results.length) {
    return (
      <div className="board-image-empty">
        No {kind === "icon" ? "icons" : "images"} found.
      </div>
    );
  }
  return (
    <div className="board-image-grid">
      {results.map(result => (
        <ImageSearchTile
          key={result.id}
          result={result}
          selected={selected?.id === result.id}
          onSelect={() => onSelect(result)}
        />
      ))}
    </div>
  );
}
