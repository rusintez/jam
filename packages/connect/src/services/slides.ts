import { z } from "zod";
import {
  googleJson,
  googleUrl,
  withGoogleToken,
  type IGoogleApiOptions,
} from "../http";
import { defineGoogleTool, type IGoogleToolDefinition } from "../types";

const SLIDES_ORIGIN = "https://slides.googleapis.com";

type ISlidesElement = {
  textRun?: { content?: string };
};

type ISlidePageElement = {
  objectId?: string;
  title?: string;
  shape?: {
    text?: { textElements?: ISlidesElement[] };
  };
};

type ISlide = {
  objectId?: string;
  pageElements?: ISlidePageElement[];
  slideProperties?: { layoutObjectId?: string };
};

type IPresentation = {
  presentationId?: string;
  title?: string;
  slides?: ISlide[];
};

const presentationUrl = (presentationId: string) =>
  `https://docs.google.com/presentation/d/${encodeURIComponent(presentationId)}/edit`;

const shapeText = (element: ISlidePageElement) =>
  (element.shape?.text?.textElements ?? [])
    .map(item => item.textRun?.content ?? "")
    .join("");

const slideView = (slide: ISlide, index: number) => {
  const texts = (slide.pageElements ?? [])
    .map(shapeText)
    .map(text => text.trim())
    .filter(Boolean);
  return {
    index,
    slideId: slide.objectId ?? "",
    texts,
    text: texts.join("\n"),
  };
};

export const readGoogleSlides = async (
  options: IGoogleApiOptions,
  presentationId: string,
) => {
  const data = await googleJson<IPresentation>(
    options,
    "GET",
    googleUrl(
      SLIDES_ORIGIN,
      `/v1/presentations/${encodeURIComponent(presentationId)}`,
    ),
  );
  const slides = (data?.slides ?? []).map(slideView);
  return {
    presentationId: data?.presentationId ?? presentationId,
    title: data?.title ?? "",
    slideCount: slides.length,
    slides,
    url: presentationUrl(presentationId),
  };
};

export const createGoogleSlides = async (
  options: IGoogleApiOptions,
  title: string,
) => {
  const data = await googleJson<IPresentation>(
    options,
    "POST",
    googleUrl(SLIDES_ORIGIN, "/v1/presentations"),
    { title },
  );
  const presentationId = data?.presentationId;
  if (!presentationId) {
    throw new Error("Google Slides did not return a presentation id");
  }
  return {
    presentationId,
    title: data?.title ?? title,
    slideCount: data?.slides?.length ?? 0,
    url: presentationUrl(presentationId),
  };
};

export const batchUpdateGoogleSlides = async (
  options: IGoogleApiOptions,
  input: { presentationId: string; requests: Record<string, unknown>[] },
) => {
  const data = await googleJson<{ replies?: unknown[] }>(
    options,
    "POST",
    googleUrl(
      SLIDES_ORIGIN,
      `/v1/presentations/${encodeURIComponent(input.presentationId)}:batchUpdate`,
    ),
    { requests: input.requests },
  );
  return {
    presentationId: input.presentationId,
    replies: data?.replies ?? [],
    url: presentationUrl(input.presentationId),
  };
};

const requestList = z.array(z.record(z.string(), z.unknown())).min(1).max(100);

export const slidesTools: IGoogleToolDefinition[] = [
  defineGoogleTool({
    name: "google_slides_read",
    title: "Read Google Slides",
    description:
      "Read an app-accessible Google Slides presentation (drive.file) with slide ids and extracted text per slide.",
    replay: "safe",
    service: "slides",
    inputSchema: z.object({ presentationId: z.string().trim().min(1) }),
    execute: (ctx, input) =>
      withGoogleToken(ctx, options =>
        readGoogleSlides(options, input.presentationId),
      ),
  }),
  defineGoogleTool({
    name: "google_slides_create",
    title: "Create Google Slides",
    description:
      "Create a Google Slides presentation owned by this app (drive.file). Use google_slides_batch_update to add slides and content.",
    replay: "unsafe",
    service: "slides",
    inputSchema: z.object({ title: z.string().trim().min(1).max(300) }),
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => createGoogleSlides(options, input.title)),
  }),
  defineGoogleTool({
    name: "google_slides_batch_update",
    title: "Batch update Google Slides",
    description:
      "Send raw Google Slides API batchUpdate requests (createSlide, insertText, etc.) to an app-accessible presentation.",
    replay: "unsafe",
    service: "slides",
    inputSchema: z.object({
      presentationId: z.string().trim().min(1),
      requests: requestList,
    }),
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => batchUpdateGoogleSlides(options, input)),
  }),
];
