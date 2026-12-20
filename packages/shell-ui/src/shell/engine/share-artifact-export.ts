import type {
  IArtifactDetail,
  IArtifactVersion,
} from "@uikit/shell-api/contracts";
import type { ArtifactExportFormat } from "./share-artifact";
import {
  artifactEntryIsMarkdown,
  artifactExportFilename,
  artifactHtmlToMarkdown,
  artifactRawUrl,
  artifactWordHtml,
  extractDeckSlides,
  extractDocumentSections,
  type IArtifactTextSection,
} from "./share-artifact";
import { artifactExportPdf } from "./share-pdf";
import { downloadBlob } from "./share-export";

const fetchArtifactText = async (url: string, label: string) => {
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error(`Could not load artifact ${label}`);
  }
  if (!response.ok) {
    throw new Error(`Could not load artifact ${label} (${response.status})`);
  }
  return response.text();
};

const arrayBufferOf = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;

const buildWordExport = async (
  title: string,
  htmlUrl: string,
  previewUrl: string,
): Promise<Blob> => {
  const html = await fetchArtifactText(htmlUrl, "source").catch(() =>
    fetchArtifactText(previewUrl, "rendered source"),
  );
  return new Blob([artifactWordHtml(title, html)], {
    type: "application/msword;charset=utf-8",
  });
};

const buildPdfExport = async (
  kind: IArtifactDetail["artifact"]["kind"],
  title: string,
  htmlUrl: string,
): Promise<Blob> => {
  const html = await fetchArtifactText(htmlUrl, "rendered source");
  const sections =
    kind === "deck" ? extractDeckSlides(html) : extractDocumentSections(html);
  return new Blob([arrayBufferOf(artifactExportPdf(title, sections))], {
    type: "application/pdf",
  });
};

const slideTextRuns = (lines: readonly string[]) =>
  lines.map(text => ({ text, options: { bullet: true } }));

const buildPptxExport = async (
  title: string,
  slides: readonly IArtifactTextSection[],
): Promise<Blob> => {
  // PowerPoint export is large and only loaded when a deck is downloaded.
  const { default: PptxGenJS } = await import("pptxgenjs");
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.title = title;
  for (const slide of slides) {
    const page = pptx.addSlide();
    if (slide.heading) {
      page.addText(slide.heading, {
        x: 0.6,
        y: 0.4,
        w: 12.1,
        h: 0.9,
        fontSize: 30,
        bold: true,
        color: "1F2937",
      });
    }
    if (slide.lines.length > 0) {
      page.addText(slideTextRuns(slide.lines), {
        x: 0.8,
        y: 1.5,
        w: 11.7,
        h: 5.4,
        fontSize: 18,
        color: "374151",
        valign: "top",
        breakLine: true,
      });
    }
  }
  const data = await pptx.write({ outputType: "arraybuffer" });
  if (!(data instanceof ArrayBuffer)) {
    throw new Error("Could not create PowerPoint export");
  }
  return new Blob([data], {
    type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  });
};

export const buildArtifactExport = async (input: {
  detail: IArtifactDetail;
  version: IArtifactVersion;
  format: ArtifactExportFormat;
}): Promise<{ blob: Blob; fileName: string }> => {
  const { detail, version, format } = input;
  const title = detail.artifact.title;
  const rawUrl = artifactRawUrl(version.previewUrl);
  const htmlUrl = artifactEntryIsMarkdown(version.entryPath)
    ? version.previewUrl
    : rawUrl;
  let blob: Blob;
  if (format === "html") {
    blob = new Blob([await fetchArtifactText(rawUrl, "source")], {
      type: "text/html;charset=utf-8",
    });
  } else if (format === "markdown") {
    const markdown = artifactEntryIsMarkdown(version.entryPath)
      ? await fetchArtifactText(rawUrl, "source")
      : artifactHtmlToMarkdown(
          await fetchArtifactText(version.previewUrl, "rendered source"),
        );
    blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  } else if (format === "word") {
    blob = await buildWordExport(title, htmlUrl, version.previewUrl);
  } else if (format === "pdf") {
    blob = await buildPdfExport(detail.artifact.kind, title, htmlUrl);
  } else {
    const html = await fetchArtifactText(htmlUrl, "source");
    blob = await buildPptxExport(title, extractDeckSlides(html));
  }
  return { blob, fileName: artifactExportFilename(title, format) };
};

export const downloadArtifactExport = async (input: {
  detail: IArtifactDetail;
  version: IArtifactVersion | null;
  format: ArtifactExportFormat;
}) => {
  if (!input.version)
    throw new Error("No artifact version available to export");
  const { blob, fileName } = await buildArtifactExport({
    detail: input.detail,
    version: input.version,
    format: input.format,
  });
  downloadBlob(fileName, blob);
};
