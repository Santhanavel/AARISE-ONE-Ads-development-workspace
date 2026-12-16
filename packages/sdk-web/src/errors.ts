export type AariseSdkErrorCode =
  | "INITIALIZATION_ERROR"
  | "INVALID_CONFIGURATION"
  | "INVALID_AD_UNIT"
  | "UNAUTHORIZED_PUBLISHER"
  | "DELIVERY_UNAVAILABLE"
  | "NO_FILL"
  | "UNSUPPORTED_FORMAT"
  | "CREATIVE_RENDERING_FAILURE"
  | "ASSET_LOADING_FAILURE"
  | "TRACKING_FAILURE"
  | "DESTROYED_SLOT";

export class AariseSdkError extends Error {
  readonly code: AariseSdkErrorCode;
  readonly details?: Record<string, unknown>;

  constructor(
    code: AariseSdkErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AariseSdkError";
    this.code = code;
    this.details = details;
  }
}
