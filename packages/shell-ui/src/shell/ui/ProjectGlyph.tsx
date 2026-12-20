import * as React from "react";
import { createElement } from "react";
import type { IProjectColor, IProjectGlyph } from "@uikit/shell-api/contracts";
import type { LucideIcon } from "lucide-react";
import { FolderIcon } from "lucide-react";
import { loadLucideIcon } from "../engine/lucide-catalog";
import {
  findProjectGlyphIcon,
  projectColorValue,
} from "../engine/project-appearance";

const glyphProps = (color: IProjectColor, className: string) => ({
  className,
  style: { color: projectColorValue(color) },
  "aria-hidden": true,
});

function LazyProjectGlyph({
  glyph,
  color,
  className,
}: {
  glyph: IProjectGlyph;
  color: IProjectColor;
  className: string;
}) {
  const [loaded, setLoaded] = React.useState<{
    glyph: IProjectGlyph;
    icon: LucideIcon;
  } | null>(null);
  React.useEffect(() => {
    let alive = true;
    void loadLucideIcon(glyph)
      .then(icon => {
        if (alive) setLoaded({ glyph, icon: icon ?? FolderIcon });
      })
      .catch(() => {
        if (alive) setLoaded({ glyph, icon: FolderIcon });
      });
    return () => {
      alive = false;
    };
  }, [glyph]);
  const Icon = loaded?.glyph === glyph ? loaded.icon : FolderIcon;
  return createElement(Icon, glyphProps(color, className));
}

export function ProjectGlyph({
  glyph,
  color,
  className = "size-4 shrink-0",
}: {
  glyph: IProjectGlyph;
  color: IProjectColor;
  className?: string;
}) {
  const Icon = findProjectGlyphIcon(glyph);
  if (Icon) return createElement(Icon, glyphProps(color, className));
  return <LazyProjectGlyph glyph={glyph} color={color} className={className} />;
}
