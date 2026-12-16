import crypto from "node:crypto";

export interface DeliveryTokenClaims {
  deliveryId: string;
  publisherId: string;
  propertyId: string;
  adUnitId: string;
  campaignId: string | null;
  creativeId: string;
  isTest: boolean;
  isHouseAd: boolean;
  requestNonce: string;
  iat: number; // unix seconds
  exp: number; // unix seconds
}

export interface DeliveryTokenHeader {
  alg: "HS256";
  kid: string;
}

export interface SigningKeyRing {
  activeKeyId: string;
  keys: Record<string, string>;
}

function b64urlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

function b64urlDecode(input: string): string {
  return Buffer.from(input, "base64url").toString("utf8");
}

export function signDeliveryToken(
  claims: DeliveryTokenClaims,
  keyRing: SigningKeyRing,
): string {
  const secret = keyRing.keys[keyRing.activeKeyId];
  if (!secret || secret.length < 16) {
    throw new Error(`Invalid signing key for kid=${keyRing.activeKeyId}`);
  }
  const header: DeliveryTokenHeader = { alg: "HS256", kid: keyRing.activeKeyId };
  const encodedHeader = b64urlEncode(JSON.stringify(header));
  const encodedClaims = b64urlEncode(JSON.stringify(claims));
  const signingInput = `${encodedHeader}.${encodedClaims}`;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(signingInput, "utf8")
    .digest("base64url");
  return `${signingInput}.${sig}`;
}

export function verifyDeliveryToken(
  token: string,
  keyRing: SigningKeyRing,
  expected?: {
    publisherId?: string;
    propertyId?: string;
    adUnitId?: string;
  },
  nowSeconds = Math.floor(Date.now() / 1000),
): DeliveryTokenClaims {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed delivery token");
  }
  const [encodedHeader, encodedClaims, providedSig] = parts as [string, string, string];
  const header = JSON.parse(b64urlDecode(encodedHeader)) as DeliveryTokenHeader;
  if (header.alg !== "HS256" || !header.kid) {
    throw new Error("Unsupported delivery token algorithm or missing kid");
  }
  const secret = keyRing.keys[header.kid];
  if (!secret) {
    throw new Error(`Unknown signing key id: ${header.kid}`);
  }

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(`${encodedHeader}.${encodedClaims}`, "utf8")
    .digest("base64url");

  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error("Invalid delivery token signature");
  }

  const claims = JSON.parse(b64urlDecode(encodedClaims)) as DeliveryTokenClaims;
  if (!claims.exp || claims.exp <= nowSeconds) {
    throw new Error("Delivery token expired");
  }

  if (expected?.publisherId && claims.publisherId !== expected.publisherId) {
    throw new Error("Delivery token publisherId mismatch");
  }
  if (expected?.propertyId && claims.propertyId !== expected.propertyId) {
    throw new Error("Delivery token propertyId mismatch");
  }
  if (expected?.adUnitId && claims.adUnitId !== expected.adUnitId) {
    throw new Error("Delivery token adUnitId mismatch");
  }

  return claims;
}
