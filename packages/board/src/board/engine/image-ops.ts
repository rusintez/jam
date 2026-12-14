import type { BoardDoc, Point, Size } from "../model";
import { snapImageSize } from "./dom";
import { snap } from "./geometry";

type IImageState = {
  doc: BoardDoc;
  positions: Record<string, Point>;
};

const IMAGE_CHROME = 18;

export const imageDisplaySize = (
  width: number,
  height: number,
  icon: boolean,
) => {
  const longest = Math.max(1, width, height);
  const scale = Math.min(1, 420 / longest);
  const displayWidth = Math.max(22, Math.round(width * scale));
  const displayHeight = Math.max(22, Math.round(height * scale));
  const chrome = icon ? 0 : IMAGE_CHROME;
  return snapImageSize(displayWidth + chrome, displayHeight + chrome);
};

type IImageFit = { size: Size };

const fittedContent = (
  imageAspect: number,
  contentWidth: number,
  contentHeight: number,
) => {
  if (imageAspect < contentWidth / contentHeight) {
    return { width: contentHeight * imageAspect, height: contentHeight };
  }
  return { width: contentWidth, height: contentWidth / imageAspect };
};

const fittedImage = (
  naturalWidth: number,
  naturalHeight: number,
  size: Size,
): IImageFit | null => {
  const contentWidth = Math.max(1, size.width - IMAGE_CHROME);
  const contentHeight = Math.max(1, size.height - IMAGE_CHROME);
  const imageAspect = naturalWidth / naturalHeight;
  const contentAspect = contentWidth / contentHeight;
  if (Math.abs(imageAspect - contentAspect) < 0.003) return null;
  const content = fittedContent(imageAspect, contentWidth, contentHeight);
  const next = snapImageSize(
    Math.round(content.width) + IMAGE_CHROME,
    Math.round(content.height) + IMAGE_CHROME,
  );
  if (
    Math.abs(next.width - size.width) < 0.5 &&
    Math.abs(next.height - size.height) < 0.5
  ) {
    return null;
  }
  return { size: next };
};

export const normalizeImagePatch = (
  state: IImageState,
  id: string,
  naturalWidth: number,
  naturalHeight: number,
) => {
  if (!naturalWidth || !naturalHeight) return null;
  const object = state.doc.objects[id];
  const size = state.doc.sizes[id];
  const position = state.positions[id];
  if (object?.kind !== "image" || !size || !position) return null;
  const fit = fittedImage(naturalWidth, naturalHeight, size);
  if (!fit) return null;
  return {
    doc: {
      ...state.doc,
      sizes: { ...state.doc.sizes, [id]: fit.size },
    },
    positions: {
      ...state.positions,
      [id]: {
        x: snap(position.x + (size.width - fit.size.width) / 2),
        y: snap(position.y + (size.height - fit.size.height) / 2),
      },
    },
  };
};
