import type {
  AspectRatio,
  ImageMimeType,
  ImageSize,
  RequestMimeType,
  ThinkingLevel,
} from "./config";

export type IReferenceImage = {
  id: string;
  mimeType: ImageMimeType;
  data: string;
};

export type IInteractionInput = {
  prompt: string;
  aspectRatio: AspectRatio;
  imageSize: ImageSize;
  transparent?: boolean;
  mimeType?: RequestMimeType;
  thinkingLevel?: ThinkingLevel;
  references?: IReferenceImage[];
};

export type IGeneratedImage = {
  bytes: Uint8Array;
  mimeType: ImageMimeType;
  width: number;
  height: number;
};

export type IInteractionResponse = {
  images: IGeneratedImage[];
  text: string;
  interactionId?: string;
};

export type IStoredImage = IGeneratedImage & {
  assetId: string;
  key: string;
  url: string;
};

export type IImageGenResult = {
  model: string;
  interactionId?: string;
  text: string;
  images: IStoredImage[];
};
