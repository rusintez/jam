import { readLimitedBody } from "../image-body";
import {
  IMAGE_GEN_ENDPOINT,
  MAX_RESPONSE_BYTES,
  REQUEST_TIMEOUT_MS,
  RETRY_DELAY_MS,
} from "./config";
import { ImageGenError } from "./errors";

export type IImageGenRequestOptions = {
  fetch?: typeof fetch;
  timeoutMs?: number;
  maxResponseBytes?: number;
};

const decoder = new TextDecoder();

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const messageOfError = (value: unknown) => {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object" || !("message" in value)) {
    return null;
  }
  const message = value.message;
  return typeof message === "string" && message.trim() ? message.trim() : null;
};

const providerMessage = (text: string) => {
  const json = parseJson(text);
  const error =
    json && typeof json === "object" && "error" in json
      ? json.error
      : undefined;
  return (
    messageOfError(error) ??
    (text.trim().slice(0, 300) || "Unknown provider error")
  );
};

const providerFailure = (status: number, text: string) => {
  const message = providerMessage(text);
  if (status === 401 || status === 403) {
    return new ImageGenError(
      "not_configured",
      "Image generation is not configured (Gemini key was rejected).",
      503,
    );
  }
  if (status === 429) {
    return new ImageGenError(
      "rate_limited",
      "Image generation is rate limited. Try again shortly.",
      429,
      true,
    );
  }
  if (status >= 500) {
    return new ImageGenError(
      "provider_unavailable",
      "Image generation is temporarily unavailable.",
      502,
      true,
    );
  }
  const safety = /safety|prohibited|blocked|recitation|policy|content filter/i;
  return safety.test(message)
    ? new ImageGenError(
        "safety_blocked",
        `The image request was blocked: ${message.slice(0, 300)}`,
        400,
      )
    : new ImageGenError(
        "invalid_input",
        `Image generation rejected the request: ${message.slice(0, 300)}`,
        status === 400 ? 400 : 502,
      );
};

const readJson = async (response: Response, limit: number) => {
  const body = await readLimitedBody(response, limit);
  if (!body) {
    throw new ImageGenError(
      "response_too_large",
      "Generated image response is too large. Use a smaller size or JPEG.",
      413,
    );
  }
  const parsed = parseJson(decoder.decode(body));
  if (parsed === null) {
    throw new ImageGenError(
      "provider_error",
      "Image generation returned an invalid response.",
      502,
    );
  }
  return parsed;
};

const isTimeout = (error: unknown) => {
  const name = error instanceof Error ? error.name : "";
  return name === "TimeoutError" || name === "AbortError";
};

type IAttemptResult =
  | { json: unknown; error?: undefined }
  | { json?: undefined; error: ImageGenError };

const transportFailure = (error: unknown) =>
  isTimeout(error)
    ? new ImageGenError(
        "timeout",
        "Image generation timed out. Try again or use a smaller size.",
        504,
      )
    : new ImageGenError(
        "provider_unavailable",
        "Could not reach image generation.",
        502,
        true,
      );

const handleResponse = async (
  response: Response,
  maxBytes: number,
): Promise<IAttemptResult> => {
  if (response.ok) return { json: await readJson(response, maxBytes) };
  const errorBody = await readLimitedBody(response, 64 * 1024);
  const text = errorBody ? decoder.decode(errorBody) : "";
  return { error: providerFailure(response.status, text) };
};

const requestOnce = async (
  apiKey: string,
  body: unknown,
  options: IImageGenRequestOptions,
): Promise<IAttemptResult> => {
  const fetcher = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const maxBytes = options.maxResponseBytes ?? MAX_RESPONSE_BYTES;
  try {
    const response = await fetcher(IMAGE_GEN_ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    return await handleResponse(response, maxBytes);
  } catch (error) {
    if (error instanceof ImageGenError) throw error;
    return { error: transportFailure(error) };
  }
};

const delay = (ms: number) =>
  new Promise<void>(resolve => {
    setTimeout(resolve, ms);
  });

export const requestInteraction = async (
  apiKey: string,
  body: unknown,
  options: IImageGenRequestOptions = {},
) => {
  const first = await requestOnce(apiKey, body, options);
  if (!first.error) return first.json;
  if (!first.error.retryable) throw first.error;
  await delay(RETRY_DELAY_MS);
  const second = await requestOnce(apiKey, body, options);
  if (second.error) throw second.error;
  return second.json;
};
