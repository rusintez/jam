export type ImageGenErrorCode =
  | "not_configured"
  | "invalid_input"
  | "safety_blocked"
  | "rate_limited"
  | "provider_error"
  | "provider_unavailable"
  | "timeout"
  | "response_too_large"
  | "image_too_large"
  | "no_image"
  | "invalid_image"
  | "invalid_reference"
  | "storage_failed";

export class ImageGenError extends Error {
  readonly code: ImageGenErrorCode;
  readonly status: number;
  readonly retryable: boolean;

  constructor(
    code: ImageGenErrorCode,
    message: string,
    status = 500,
    retryable = false,
  ) {
    super(message);
    this.name = "ImageGenError";
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}
