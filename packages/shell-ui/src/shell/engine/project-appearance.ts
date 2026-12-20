import type { IProjectColor, IProjectGlyph } from "@uikit/shell-api/contracts";
import {
  BookOpenIcon,
  BriefcaseIcon,
  CameraIcon,
  CodeIcon,
  CoffeeIcon,
  DatabaseIcon,
  FlaskConicalIcon,
  FolderIcon,
  GlobeIcon,
  GraduationCapIcon,
  HeartIcon,
  LayersIcon,
  MusicIcon,
  PaletteIcon,
  RocketIcon,
  ShoppingBagIcon,
  StarIcon,
  TerminalIcon,
  WrenchIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react";

export const DEFAULT_PROJECT_GLYPH: IProjectGlyph = "folder";
export const DEFAULT_PROJECT_COLOR: IProjectColor = "gray";

export type IProjectGlyphOption = {
  id: IProjectGlyph;
  label: string;
  icon: LucideIcon;
};

export const PROJECT_GLYPH_OPTIONS: readonly IProjectGlyphOption[] = [
  { id: "folder", label: "Folder", icon: FolderIcon },
  { id: "briefcase", label: "Briefcase", icon: BriefcaseIcon },
  { id: "code", label: "Code", icon: CodeIcon },
  { id: "rocket", label: "Rocket", icon: RocketIcon },
  { id: "palette", label: "Palette", icon: PaletteIcon },
  { id: "book-open", label: "Book", icon: BookOpenIcon },
  { id: "globe", label: "Globe", icon: GlobeIcon },
  { id: "music", label: "Music", icon: MusicIcon },
  { id: "camera", label: "Camera", icon: CameraIcon },
  { id: "heart", label: "Heart", icon: HeartIcon },
  { id: "star", label: "Star", icon: StarIcon },
  { id: "zap", label: "Zap", icon: ZapIcon },
  { id: "flask-conical", label: "Lab", icon: FlaskConicalIcon },
  { id: "layers", label: "Layers", icon: LayersIcon },
  { id: "database", label: "Database", icon: DatabaseIcon },
  { id: "terminal", label: "Terminal", icon: TerminalIcon },
  { id: "shopping-bag", label: "Shopping", icon: ShoppingBagIcon },
  { id: "graduation-cap", label: "Learning", icon: GraduationCapIcon },
  { id: "wrench", label: "Tools", icon: WrenchIcon },
  { id: "coffee", label: "Coffee", icon: CoffeeIcon },
];

export const PROJECT_COLOR_OPTIONS: readonly {
  id: IProjectColor;
  label: string;
}[] = [
  { id: "gray", label: "Gray" },
  { id: "red", label: "Red" },
  { id: "orange", label: "Orange" },
  { id: "amber", label: "Amber" },
  { id: "green", label: "Green" },
  { id: "teal", label: "Teal" },
  { id: "blue", label: "Blue" },
  { id: "violet", label: "Violet" },
  { id: "pink", label: "Pink" },
];

export const findProjectGlyphIcon = (glyph: IProjectGlyph): LucideIcon | null =>
  PROJECT_GLYPH_OPTIONS.find(option => option.id === glyph)?.icon ?? null;
export const projectGlyphIcon = (glyph: IProjectGlyph): LucideIcon =>
  findProjectGlyphIcon(glyph) ?? FolderIcon;

export const projectColorValue = (color: IProjectColor) =>
  `var(--project-${color})`;
