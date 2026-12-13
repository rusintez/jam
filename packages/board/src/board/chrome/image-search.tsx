// Moved legacy image-search UI; split into smaller components in a follow-up.
/* oxlint-disable complexity, max-lines-per-function */
import * as React from "react";
import type { TypesOf } from "@ui-sdk/core";
import { wrapIconSvg, type IconSurface } from "@uikit/protocol/icon-surface";
import { board } from "../board";
import { timeoutSignal } from "../abort";
import { createLatestGate } from "../latest-gate";
import { iconifyIconUrl } from "../iconify";

type BoardApi = TypesOf<typeof board>["api"];

type ImageSearchResult = {
  id: string;
  title: string;
  thumbnail: string;
  width: number | null;
  height: number | null;
  format: string;
  creator: string | null;
  license: string | null;
  licenseUrl: string | null;
  landingUrl: string | null;
  provider: string | null;
  icon?: boolean;
};

const imageResultMeta = (result: ImageSearchResult) => {
  const size =
    result.width && result.height
      ? `${result.width}×${result.height}`
      : "Unknown size";
  return `${size} · ${result.format}`;
};

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(String(reader.result)));
    reader.addEventListener("error", () => reject(reader.error));
    reader.readAsDataURL(blob);
  });

const svgToPng = async (blob: Blob) => {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    context.drawImage(image, 0, 0, 512, 512);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
};

const insertSearchImage = async (
  api: BoardApi,
  result: ImageSearchResult,
  uploadImage?: (file: Blob) => Promise<string | null>,
  surface: IconSurface = "transparent",
  isAlive?: () => boolean,
) => {
  const response = await fetch(result.thumbnail, {
    signal: timeoutSignal(15_000),
  });
  if (!response.ok) throw new Error("Could not download image");
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > 10 * 1024 * 1024) throw new Error("Image is too large");
  const blob = await response.blob();
  if (!blob.type.startsWith("image/")) throw new Error("Not an image");
  if (blob.size > 10 * 1024 * 1024) throw new Error("Image is too large");
  const card = result.icon && surface === "card";
  const file = card
    ? new Blob([wrapIconSvg(await blob.text(), "card")], {
        type: "image/svg+xml",
      })
    : blob;
  if (isAlive && !isAlive()) return;
  const uploaded = uploadImage
    ? await uploadImage(file).catch(() => null)
    : null;
  const data =
    uploaded?.trim() ||
    (card
      ? await blobToDataUrl(file)
      : result.icon
        ? await svgToPng(blob)
        : await blobToDataUrl(blob));
  if (isAlive && !isAlive()) return;
  const size = result.icon ? 96 : undefined;
  api.addImage(
    data,
    size ?? result.width ?? 640,
    size ?? result.height ?? 480,
    undefined,
    result.title,
    Boolean(result.icon),
  );
};

type DirectOpenverseImage = {
  id: string;
  title?: string | null;
  url?: string | null;
  width?: number | null;
  height?: number | null;
  filetype?: string | null;
  creator?: string | null;
  license?: string | null;
  license_url?: string | null;
  foreign_landing_url?: string | null;
  provider?: string | null;
  thumbnail?: string | null;
};

const directFormat = (image: DirectOpenverseImage) => {
  const extension = image.url?.split("?")[0]?.split(".").pop();
  const value = image.filetype ?? extension ?? "image";
  return value.toUpperCase() === "JPG" ? "JPEG" : value.toUpperCase();
};

const directImage = (image: DirectOpenverseImage): ImageSearchResult => ({
  id: image.id,
  title: image.title?.trim() || "Untitled image",
  thumbnail: image.thumbnail ?? `/api/images/openverse/${image.id}`,
  width: image.width ?? null,
  height: image.height ?? null,
  format: directFormat(image),
  creator: image.creator ?? null,
  license: image.license ?? null,
  licenseUrl: image.license_url ?? null,
  landingUrl: image.foreign_landing_url ?? null,
  provider: image.provider ?? null,
});

type IconifyCollection = {
  name?: string;
  license?: { title?: string; url?: string };
};

const iconQuery = (query: string) =>
  /\b(icon|icons|logo|logos)\b/i.test(query)
    ? query
        .replace(/\b(icon|icons|logo|logos)\b/gi, "")
        .replace(/\s+/g, " ")
        .trim()
    : "";

const searchIcons = async (
  query: string,
  force = false,
): Promise<ImageSearchResult[]> => {
  const cleaned = query
    .replace(/\b(icon|icons|logo|logos)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const iconTerm = force ? cleaned || query.trim() : iconQuery(query);
  if (!iconTerm) return [];
  try {
    const response = await fetch(
      `https://api.iconify.design/search?query=${encodeURIComponent(iconTerm)}&limit=12`,
      { signal: timeoutSignal(10_000) },
    );
    if (!response.ok) return [];
    const data = (await response.json()) as {
      icons?: string[];
      collections?: Record<string, IconifyCollection>;
    };
    return (data.icons ?? []).flatMap(name => {
      const [prefix, icon] = name.split(":");
      if (!prefix || !icon) return [];
      const collection = data.collections?.[prefix];
      const dark =
        document.querySelector(".board-root")?.getAttribute("data-theme") ===
        "dark";
      const thumbnail = iconifyIconUrl(
        prefix,
        icon,
        dark ? "#f0ece2" : undefined,
      );
      if (!thumbnail) return [];
      return [
        {
          id: `icon-${name}`,
          title: icon.replace(/-/g, " "),
          thumbnail,
          width: 256,
          height: 256,
          format: "SVG",
          creator: collection?.name ?? "Iconify",
          license: collection?.license?.title ?? "Icon set license",
          licenseUrl: collection?.license?.url ?? null,
          landingUrl: `https://icon-sets.iconify.design/${prefix}/?icon=${icon}`,
          provider: "iconify",
          icon: true,
        },
      ];
    });
  } catch {
    return [];
  }
};

const searchDirect = async (query: string) => {
  const relaxed = query
    .replace(
      /\b(icon|icons|logo|logos|image|images|picture|pictures|photo|photos)\b/gi,
      "",
    )
    .replace(/\s+/g, " ")
    .trim();
  const variants = relaxed && relaxed !== query ? [query, relaxed] : [query];
  for (const candidate of variants) {
    try {
      const url = new URL("https://api.openverse.org/v1/images/");
      url.searchParams.set("q", candidate);
      url.searchParams.set("page_size", "20");
      url.searchParams.set("mature", "false");
      const response = await fetch(url, {
        signal: timeoutSignal(10_000),
      });
      if (!response.ok) return null;
      const data = (await response.json()) as {
        results?: DirectOpenverseImage[];
      };
      const results = (data.results ?? [])
        .map(directImage)
        .filter(image => image.width && image.height);
      if (results.length) return results;
    } catch {
      return null;
    }
  }
  return [];
};

function ImageSearchTile({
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

function ImageSearchResults({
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
  if (status === "idle") {
    return (
      <div className="board-image-empty">
        Search for {kind === "icon" ? "an icon" : "an image"} to begin.
      </div>
    );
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

// The legacy dialog is moved intact; split its sections in a follow-up.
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
      const focusable = [
        ...dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ];
      if (!focusable.length) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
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
    const icons = await searchIcons(value, iconMode);
    if (!searchGate.current.isCurrent(seq)) return;
    if (iconMode) {
      setResults(icons);
      setStatus("done");
      return;
    }
    const direct = await searchDirect(value);
    if (!searchGate.current.isCurrent(seq)) return;
    if (icons.length || direct?.length) {
      setResults([...icons, ...(direct ?? [])]);
      setStatus("done");
      return;
    }
    try {
      const response = await fetch(
        `/api/images/search?q=${encodeURIComponent(value)}`,
        { signal: timeoutSignal(10_000) },
      );
      if (!response.ok) throw new Error("Search failed");
      const data = (await response.json()) as {
        results?: ImageSearchResult[];
      };
      if (!searchGate.current.isCurrent(seq)) return;
      setResults(data.results ?? []);
      setStatus("done");
    } catch {
      if (!searchGate.current.isCurrent(seq)) return;
      if (direct !== null) {
        setResults([]);
        setStatus("done");
      } else {
        setStatus("error");
      }
    }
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
