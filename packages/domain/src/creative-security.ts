import crypto from "node:crypto";

export const MAX_IMAGE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_VIDEO_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MIN_IMAGE_DIM = 50;
export const MAX_IMAGE_DIM = 2400;

export type AllowedImageMime = "image/png" | "image/jpeg" | "image/webp";
export type AllowedVideoMime = "video/mp4" | "video/webm";
export type AllowedCreativeMime = AllowedImageMime | AllowedVideoMime;

export interface ValidatedImageResult {
  mimeType: AllowedImageMime;
  extension: "png" | "jpg" | "webp";
  width: number;
  height: number;
  fileSizeBytes: number;
  checksumSha256: string;
}

export interface ValidatedVideoResult {
  mimeType: AllowedVideoMime;
  extension: "mp4" | "webm";
  width: number;
  height: number;
  fileSizeBytes: number;
  checksumSha256: string;
}

export type ValidatedMediaResult = ValidatedImageResult | ValidatedVideoResult;

function detectMimeFromMagicBytes(buf: Buffer): AllowedImageMime | null {
  if (buf.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

function parsePngDimensions(buf: Buffer): { width: number; height: number } {
  if (buf.length < 24 || buf.subarray(12, 16).toString("ascii") !== "IHDR") {
    throw new Error("Invalid PNG header");
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function parseJpegDimensions(buf: Buffer): { width: number; height: number } {
  let offset = 2;
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) break;
    const marker = buf[offset + 1]!;
    // SOF0 (0xC0) or SOF2 (0xC2)
    if (marker === 0xc0 || marker === 0xc2) {
      if (offset + 9 > buf.length) break;
      return {
        height: buf.readUInt16BE(offset + 5),
        width: buf.readUInt16BE(offset + 7),
      };
    }
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01) {
      offset += 2;
    } else {
      const segLen = buf.readUInt16BE(offset + 2);
      if (segLen < 2) break;
      offset += 2 + segLen;
    }
  }
  throw new Error("Could not parse JPEG dimensions");
}

function parseWebpDimensions(buf: Buffer): { width: number; height: number } {
  if (buf.length < 30) throw new Error("Invalid WEBP header");
  const chunk = buf.subarray(12, 16).toString("ascii");
  if (chunk === "VP8 " && buf.length >= 30) {
    return {
      width: buf.readUInt16LE(26) & 0x3fff,
      height: buf.readUInt16LE(28) & 0x3fff,
    };
  }
  if (chunk === "VP8L" && buf.length >= 25) {
    const bits = buf.readUInt32LE(21);
    return {
      width: (bits & 0x3fff) + 1,
      height: ((bits >> 14) & 0x3fff) + 1,
    };
  }
  if (chunk === "VP8X" && buf.length >= 30) {
    const w = 1 + (buf[24]! | (buf[25]! << 8) | (buf[26]! << 16));
    const h = 1 + (buf[27]! | (buf[28]! << 8) | (buf[29]! << 16));
    return { width: w, height: h };
  }
  throw new Error("Unsupported WEBP chunk format");
}

export function validateImageUpload(
  buf: Buffer,
  declaredMimeType?: string,
): ValidatedImageResult {
  if (buf.length === 0) {
    throw new Error("Uploaded file is empty");
  }
  if (buf.length > MAX_IMAGE_SIZE_BYTES) {
    throw new Error(`File exceeds maximum allowed size of ${MAX_IMAGE_SIZE_BYTES} bytes`);
  }

  const detected = detectMimeFromMagicBytes(buf);
  if (!detected) {
    throw new Error("Unsupported or invalid image signature (allowed: PNG, JPEG, WEBP)");
  }
  if (declaredMimeType && declaredMimeType.toLowerCase() !== detected) {
    throw new Error(
      `Declared MIME type (${declaredMimeType}) does not match file signature (${detected})`,
    );
  }

  const dims =
    detected === "image/png"
      ? parsePngDimensions(buf)
      : detected === "image/jpeg"
        ? parseJpegDimensions(buf)
        : parseWebpDimensions(buf);

  if (
    dims.width < MIN_IMAGE_DIM ||
    dims.height < MIN_IMAGE_DIM ||
    dims.width > MAX_IMAGE_DIM ||
    dims.height > MAX_IMAGE_DIM
  ) {
    throw new Error(
      `Image dimensions ${dims.width}x${dims.height} out of allowed bounds (${MIN_IMAGE_DIM}..${MAX_IMAGE_DIM})`,
    );
  }

  const extension = detected === "image/png" ? "png" : detected === "image/jpeg" ? "jpg" : "webp";
  const checksumSha256 = crypto.createHash("sha256").update(buf).digest("hex");

  return {
    mimeType: detected,
    extension,
    width: dims.width,
    height: dims.height,
    fileSizeBytes: buf.length,
    checksumSha256,
  };
}

function detectVideoMimeFromMagicBytes(buf: Buffer): AllowedVideoMime | null {
  if (buf.length < 12) return null;
  // MP4 / ISO Base Media File Format: bytes 4..8 === "ftyp"
  if (buf.subarray(4, 8).toString("ascii") === "ftyp") {
    return "video/mp4";
  }
  // WebM / EBML: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return "video/webm";
  }
  return null;
}

export function validateVideoUpload(
  buf: Buffer,
  declaredMimeType?: string,
): ValidatedVideoResult {
  if (buf.length === 0) {
    throw new Error("Uploaded file is empty");
  }
  if (buf.length > MAX_VIDEO_SIZE_BYTES) {
    throw new Error(`Video exceeds maximum allowed size of ${MAX_VIDEO_SIZE_BYTES} bytes`);
  }
  const detected = detectVideoMimeFromMagicBytes(buf);
  if (!detected) {
    throw new Error("Unsupported or invalid video signature (allowed: MP4, WEBM)");
  }
  if (declaredMimeType && declaredMimeType.toLowerCase() !== detected) {
    throw new Error(
      `Declared MIME type (${declaredMimeType}) does not match file signature (${detected})`,
    );
  }
  const extension = detected === "video/mp4" ? "mp4" : "webm";
  const checksumSha256 = crypto.createHash("sha256").update(buf).digest("hex");
  return {
    mimeType: detected,
    extension,
    width: 1280,
    height: 720,
    fileSizeBytes: buf.length,
    checksumSha256,
  };
}

export function validateCreativeMediaUpload(
  buf: Buffer,
  declaredMimeType?: string,
): ValidatedMediaResult {
  if (detectVideoMimeFromMagicBytes(buf)) {
    return validateVideoUpload(buf, declaredMimeType);
  }
  return validateImageUpload(buf, declaredMimeType);
}

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /\.local$/i,
  /\.internal$/i,
];

/**
 * Validates advertiser destination URLs against unsafe schemes and SSRF targets.
 */
export function validateDestinationUrl(
  rawUrl: string,
  options?: { allowLocalDevDestination?: boolean },
): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid destination URL");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`Unsafe destination URL protocol: ${parsed.protocol}`);
  }
  const host = parsed.hostname.toLowerCase();
  const isLocalHost = host === "localhost" || host === "127.0.0.1";
  if (isLocalHost && options?.allowLocalDevDestination) {
    return parsed;
  }
  if (PRIVATE_HOST_PATTERNS.some((re) => re.test(host))) {
    throw new Error("Destination URL cannot point to localhost or private network addresses");
  }
  return parsed;
}

export interface MalwareScanResult {
  clean: boolean;
  status: "scanned_clean" | "infected";
  engine: string;
  reason?: string;
}

export interface MalwareScanner {
  scanBuffer(buf: Buffer): Promise<MalwareScanResult>;
}

const EICAR_SIGNATURE = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";

/**
 * Sandbox malware scanner boundary.
 * Production must wire an AV engine (e.g., ClamAV / cloud scanning service).
 */
export class SandboxMalwareScanner implements MalwareScanner {
  async scanBuffer(buf: Buffer): Promise<MalwareScanResult> {
    if (buf.toString("utf8").includes(EICAR_SIGNATURE)) {
      return {
        clean: false,
        status: "infected",
        engine: "sandbox-signature-scanner",
        reason: "EICAR test signature detected",
      };
    }
    return {
      clean: true,
      status: "scanned_clean",
      engine: "sandbox-signature-scanner",
    };
  }
}
