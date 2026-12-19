import { createElement } from "react";
import type { IProjectColor, IProjectGlyph } from "@uikit/shell-api/contracts";
import {
  projectColorValue,
  projectGlyphIcon,
} from "../engine/project-appearance";

export function ProjectGlyph({
  glyph,
  color,
  className = "size-3.5 shrink-0",
}: {
  glyph: IProjectGlyph;
  color: IProjectColor;
  className?: string;
}) {
  return createElement(projectGlyphIcon(glyph), {
    className,
    style: { color: projectColorValue(color) },
    "aria-hidden": true,
  });
}
