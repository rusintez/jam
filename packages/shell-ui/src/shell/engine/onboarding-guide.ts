import type { IThreadStyleGuideResponse } from "@uikit/shell-api/contracts";

export type IStyleGuideInputs = {
  companyName: string;
  audience: string;
  voiceTraits: string;
  avoidWords: string;
  example: string;
  primary: string;
  secondary: string;
  surface: string;
  text: string;
  font: string;
  spacing: string;
  components: string;
};

export const emptyStyleGuideInputs = (companyName = ""): IStyleGuideInputs => ({
  companyName,
  audience: "",
  voiceTraits: "",
  avoidWords: "",
  example: "",
  primary: "",
  secondary: "",
  surface: "",
  text: "",
  font: "",
  spacing: "",
  components: "",
});

export const safeColor = (value: string) =>
  /^#[0-9a-f]{6}$/i.test(value.trim()) ? value.trim() : "";

export const previewPalette = (input: IStyleGuideInputs) => ({
  primary: safeColor(input.primary) || "#6d5efc",
  secondary: safeColor(input.secondary) || "#111827",
  surface: safeColor(input.surface) || "#f8fafc",
  text: safeColor(input.text) || "#0f172a",
});

const cut = (value: string) => value.trim().slice(0, 2000);
const listLine = (label: string, value: string) =>
  cut(value) ? `- ${label}: ${cut(value)}` : null;

const voiceSection = (input: IStyleGuideInputs) => {
  const lines = [
    listLine("Audience", input.audience),
    listLine("Voice", input.voiceTraits),
    listLine("Words to use or avoid", input.avoidWords),
    listLine("Example", input.example),
  ].filter(Boolean);
  return lines.length > 0 ? ["## Brand voice", ...(lines as string[])] : [];
};

const visualSection = (input: IStyleGuideInputs) => {
  const colorLines = [
    listLine("Primary", safeColor(input.primary)),
    listLine("Secondary", safeColor(input.secondary)),
    listLine("Surface", safeColor(input.surface)),
    listLine("Text", safeColor(input.text)),
  ].filter(Boolean);
  const result: string[] = [];
  if (colorLines.length > 0) {
    result.push("## Color", ...(colorLines as string[]));
  }
  const typeLines = [listLine("Families", input.font)].filter(Boolean);
  if (typeLines.length > 0)
    result.push("## Typography", ...(typeLines as string[]));
  return result;
};

const systemSection = (input: IStyleGuideInputs) => {
  const lines = [
    listLine("Spacing scale", input.spacing),
    listLine("Components", input.components),
  ].filter(Boolean);
  return lines.length > 0 ? ["## Spacing & components", ...lines] : [];
};

export const buildStyleGuideMarkdown = (input: IStyleGuideInputs) => {
  const name = cut(input.companyName) || "Company";
  const sections = [
    `# ${name} style guide`,
    "",
    `> Voice and visual rules for work created for ${name}.`,
    "",
    ...voiceSection(input),
    ...visualSection(input),
    ...systemSection(input),
  ];
  return `${sections.join("\n").trim()}\n`;
};

export const sampleAnnouncement = (input: IStyleGuideInputs) => {
  const avoid = input.avoidWords.toLowerCase();
  const plain = /plain|direct|clear/.test(input.voiceTraits.toLowerCase());
  if (avoid.includes("leverage") || avoid.includes("unlock") || plain) {
    return "See your weekly numbers in one place.";
  }
  return "Leverage our new dashboard to unlock weekly insights.";
};

export const styleGuideSourceLabel = (
  source: IThreadStyleGuideResponse["source"],
) => {
  if (source === "project") return "Project";
  if (source === "workspace") return "Company";
  return "No guide";
};

export const styleGuideSummary = (
  response: IThreadStyleGuideResponse | null,
) => {
  if (!response || response.source === "none" || !response.guide) {
    return { source: "none" as const, label: "No guide", name: "" };
  }
  return {
    source: response.source,
    label: styleGuideSourceLabel(response.source),
    name: response.guide.name,
  };
};

export const guidePreviewInputs = (
  content: string,
  inputs: IStyleGuideInputs,
) => {
  const preview = { ...inputs };
  for (const match of content.matchAll(
    /--brand-color-(primary|secondary|surface|text):\s*(#[\da-f]{6});/gi,
  )) {
    const field = match[1]!.toLowerCase() as
      | "primary"
      | "secondary"
      | "surface"
      | "text";
    preview[field] = match[2]!;
  }
  const brand = content.match(
    /^# (.+) brand guidelines & component library$/m,
  )?.[1];
  if (brand) preview.companyName = brand;
  return preview;
};
