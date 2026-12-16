import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";
import {
  isPrivateOrReservedIp,
  nodeDnsResolver,
  normalizeAndValidateDomain,
  type DnsResolver,
} from "./domain-verification";

export type LandingPageVerificationStatus = "passed" | "warning" | "failed";

export interface LandingPageVerificationResult {
  submittedUrl: string;
  finalUrl: string | null;
  httpStatus: number | null;
  pageTitle: string | null;
  metaDescription: string | null;
  status: LandingPageVerificationStatus;
  securityWarnings: string[];
  contentWarnings: string[];
  redirectCount: number;
  checkedAt: string;
}

export interface VerifyLandingPageOptions {
  url: string;
  creativeHeadline?: string;
  creativeBody?: string;
  timeoutMs?: number;
  maxRedirects?: number;
  maxBytes?: number;
  dnsResolver?: DnsResolver;
  fetchImpl?: typeof fetch;
}

const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_MAX_REDIRECTS = 5;
const DEFAULT_MAX_BYTES = 512 * 1024; // 512 KB

const ALLOWED_CONTENT_TYPES = ["text/html", "application/xhtml+xml", "text/plain"];

const STOP_WORDS = new Set([
  "this",
  "that",
  "with",
  "from",
  "your",
  "have",
  "more",
  "here",
  "will",
  "into",
  "about",
  "learn",
  "start",
  "explore",
  "best",
  "free",
  "online",
  "today",
]);

function decodeBasicHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTitleAndDescription(html: string): {
  title: string | null;
  description: string | null;
  textSnippet: string;
} {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch
    ? decodeBasicHtmlEntities(titleMatch[1]!.replace(/<[^>]+>/g, "")).slice(0, 255) || null
    : null;

  const metaDescMatch =
    html.match(
      /<meta[^>]+(?:name=["']description["']|property=["']og:description["'])[^>]+content=["']([\s\S]*?)["'][^>]*>/i,
    ) ??
    html.match(
      /<meta[^>]+content=["']([\s\S]*?)["'][^>]+(?:name=["']description["']|property=["']og:description["'])[^>]*>/i,
    );
  const description = metaDescMatch
    ? decodeBasicHtmlEntities(metaDescMatch[1]!).slice(0, 500) || null
    : null;

  const strippedText = decodeBasicHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  ).slice(0, 4000);

  return { title, description, textSnippet: strippedText };
}

function extractKeywords(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !STOP_WORDS.has(w)),
    ),
  );
}

async function readFetchResponseWithLimit(res: Response, maxBytes: number): Promise<string> {
  if (res.body && typeof res.body.getReader === "function") {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          try {
            await reader.cancel();
          } catch {
            // ignore cancel error
          }
          throw new Error(`RESPONSE_TOO_LARGE: Response body exceeded ${maxBytes} bytes`);
        }
        chunks.push(value);
      }
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    return new TextDecoder("utf-8", { fatal: false }).decode(merged);
  }

  const text = await res.text();
  if (Buffer.byteLength(text, "utf8") > maxBytes) {
    throw new Error(`RESPONSE_TOO_LARGE: Response body exceeded ${maxBytes} bytes`);
  }
  return text;
}

interface PinnedFetchResult {
  status: number;
  headers: Headers;
  bodyText: string;
}

/**
 * Performs an HTTP/HTTPS request pinned directly to `pinnedIp` via `node:http` / `node:https`:
 * - Uses `agent: false` (no proxy env vars, no shared connection pool).
 * - Supplies a custom `lookup` returning ONLY the pre-validated `pinnedIp`, preventing a second DNS lookup.
 * - Preserves `Host` header and TLS `servername` (SNI + cert verification).
 * - Caps both compressed wire bytes and decompressed body bytes at `maxBytes` while enforcing `signal` timeout.
 */
function pinnedSocketFetch(params: {
  url: URL;
  pinnedIp: string;
  maxBytes: number;
  signal: AbortSignal;
}): Promise<PinnedFetchResult> {
  return new Promise((resolve, reject) => {
    const isHttps = params.url.protocol === "https:";
    const transport = isHttps ? https : http;
    const family = net.isIPv6(params.pinnedIp) ? 6 : 4;
    const port = params.url.port ? Number(params.url.port) : isHttps ? 443 : 80;

    let settled = false;
    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const req = transport.request(
      {
        protocol: params.url.protocol,
        hostname: params.url.hostname,
        port,
        path: `${params.url.pathname}${params.url.search}`,
        method: "GET",
        agent: false,
        ...(isHttps ? { servername: params.url.hostname } : {}),
        lookup: (_host, _opts, cb) => {
          cb(null, params.pinnedIp, family);
        },
        headers: {
          Host: params.url.host,
          "User-Agent": "AariseAds-LandingVerifier/1.0",
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.8",
          "Accept-Encoding": "identity",
        },
      },
      (res) => {
        const headers = new Headers();
        for (const [k, v] of Object.entries(res.headers)) {
          if (Array.isArray(v)) {
            for (const item of v) headers.append(k, item);
          } else if (typeof v === "string") {
            headers.set(k, v);
          }
        }

        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.resume();
          settled = true;
          resolve({ status, headers, bodyText: "" });
          return;
        }

        const rawCt = (headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
        if (rawCt && !ALLOWED_CONTENT_TYPES.includes(rawCt)) {
          res.destroy();
          settled = true;
          resolve({ status, headers, bodyText: "" });
          return;
        }

        const encoding = (headers.get("content-encoding") ?? "").trim().toLowerCase();
        let wireBytes = 0;
        let decodedBytes = 0;
        const chunks: Buffer[] = [];

        let stream: NodeJS.ReadableStream = res;
        if (encoding === "gzip") {
          const gunzip = zlib.createGunzip();
          res.on("data", (c: Buffer) => {
            wireBytes += c.byteLength;
            if (wireBytes > params.maxBytes) {
              res.destroy();
              gunzip.destroy();
              fail(new Error(`RESPONSE_TOO_LARGE: Response exceeded ${params.maxBytes} bytes`));
            }
          });
          res.pipe(gunzip);
          stream = gunzip;
        } else if (encoding === "deflate") {
          const inflate = zlib.createInflate();
          res.on("data", (c: Buffer) => {
            wireBytes += c.byteLength;
            if (wireBytes > params.maxBytes) {
              res.destroy();
              inflate.destroy();
              fail(new Error(`RESPONSE_TOO_LARGE: Response exceeded ${params.maxBytes} bytes`));
            }
          });
          res.pipe(inflate);
          stream = inflate;
        } else if (encoding && encoding !== "identity") {
          res.destroy();
          fail(new Error(`UNSUPPORTED_CONTENT_ENCODING: ${encoding}`));
          return;
        }

        stream.on("data", (chunk: Buffer) => {
          decodedBytes += chunk.byteLength;
          if (decodedBytes > params.maxBytes) {
            res.destroy();
            if ("destroy" in stream && typeof (stream as { destroy?: () => void }).destroy === "function") {
              (stream as { destroy: () => void }).destroy();
            }
            fail(new Error(`RESPONSE_TOO_LARGE: Decoded body exceeded ${params.maxBytes} bytes`));
            return;
          }
          chunks.push(chunk);
        });

        stream.on("end", () => {
          if (settled) return;
          settled = true;
          resolve({
            status,
            headers,
            bodyText: Buffer.concat(chunks).toString("utf8"),
          });
        });

        stream.on("error", (err) => fail(err instanceof Error ? err : new Error("Stream error")));
        res.on("error", (err) => fail(err instanceof Error ? err : new Error("Response error")));
      },
    );

    const onAbort = () => {
      req.destroy();
      const abortErr = new Error("Aborted");
      abortErr.name = "AbortError";
      fail(abortErr);
    };

    if (params.signal.aborted) {
      onAbort();
      return;
    }
    params.signal.addEventListener("abort", onAbort, { once: true });

    req.on("error", (err) => fail(err instanceof Error ? err : new Error("Network request failed")));
    req.end();
  });
}

export async function verifyLandingPage(
  options: VerifyLandingPageOptions,
): Promise<LandingPageVerificationResult> {
  const checkedAt = new Date().toISOString();
  const securityWarnings: string[] = [];
  const contentWarnings: string[] = [];
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const resolver = options.dnsResolver ?? nodeDnsResolver;
  const customFetcher = options.fetchImpl;

  const seenHostIps = new Map<string, Set<string>>();

  async function validateHopUrl(rawUrl: string): Promise<{ parsed: URL; pinnedIp: string }> {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new Error("INVALID_URL: Malformed destination URL");
    }

    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("UNSUPPORTED_PROTOCOL: Only HTTP and HTTPS protocols are allowed");
    }
    if (parsed.username || parsed.password) {
      throw new Error("UNSAFE_URL_CREDENTIALS: Embedded URL credentials are not allowed");
    }
    if (parsed.port) {
      const validDefaultPort =
        (parsed.protocol === "https:" && parsed.port === "443") ||
        (parsed.protocol === "http:" && parsed.port === "80");
      if (!validDefaultPort) {
        throw new Error("DISALLOWED_PORT: Only standard HTTP (80) and HTTPS (443) ports are allowed");
      }
    }
    if (parsed.protocol === "http:") {
      const msg = "NON_HTTPS_URL: Destination uses HTTP instead of HTTPS";
      if (!securityWarnings.includes(msg)) securityWarnings.push(msg);
    }

    const hostname = normalizeAndValidateDomain(parsed.hostname);

    if (resolver.resolveCname) {
      const cnames = await resolver.resolveCname(hostname);
      for (const cname of cnames) {
        normalizeAndValidateDomain(cname);
      }
    }

    const addresses = await resolver.lookupAddresses(hostname);
    if (addresses.length === 0) {
      throw new Error("DNS_RESOLUTION_FAILED: Destination hostname could not be resolved");
    }
    for (const ip of addresses) {
      if (isPrivateOrReservedIp(ip)) {
        // Never leak resolved private IP addresses in error/warning strings
        throw new Error("SSRF_BLOCKED: Destination resolved to a prohibited network address");
      }
    }

    const currentSet = new Set(addresses);
    const prevSet = seenHostIps.get(hostname);
    if (prevSet) {
      const hasOverlap = addresses.some((ip) => prevSet.has(ip));
      if (!hasOverlap) {
        throw new Error("DNS_REBINDING_DETECTED: Destination DNS records changed during redirect");
      }
    } else {
      seenHostIps.set(hostname, currentSet);
    }

    return { parsed, pinnedIp: addresses[0]! };
  }

  let currentUrl = options.url.trim();
  let redirectCount = 0;

  try {
    let hop = await validateHopUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      while (true) {
        let status: number;
        let headers: Headers;
        let html = "";

        if (customFetcher) {
          const res = await customFetcher(hop.parsed.toString(), {
            method: "GET",
            redirect: "manual",
            signal: controller.signal,
            headers: {
              "User-Agent": "AariseAds-LandingVerifier/1.0",
              Accept: "text/html,application/xhtml+xml,text/plain;q=0.8",
            },
          });
          status = res.status;
          headers = res.headers;
          if (status < 300 || status >= 400) {
            const rawCt = (headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
            if (!rawCt || ALLOWED_CONTENT_TYPES.includes(rawCt)) {
              html = await readFetchResponseWithLimit(res, maxBytes);
            }
          }
        } else {
          const pinnedRes = await pinnedSocketFetch({
            url: hop.parsed,
            pinnedIp: hop.pinnedIp,
            maxBytes,
            signal: controller.signal,
          });
          status = pinnedRes.status;
          headers = pinnedRes.headers;
          html = pinnedRes.bodyText;
        }

        if (status >= 300 && status < 400) {
          const location = headers.get("location");
          if (!location) {
            return {
              submittedUrl: options.url,
              finalUrl: hop.parsed.toString(),
              httpStatus: status,
              pageTitle: null,
              metaDescription: null,
              status: "failed",
              securityWarnings,
              contentWarnings: ["BROKEN_REDIRECT: 3xx response missing Location header"],
              redirectCount,
              checkedAt,
            };
          }
          redirectCount += 1;
          if (redirectCount > maxRedirects) {
            securityWarnings.push(`TOO_MANY_REDIRECTS: Exceeded ${maxRedirects} redirects`);
            return {
              submittedUrl: options.url,
              finalUrl: hop.parsed.toString(),
              httpStatus: status,
              pageTitle: null,
              metaDescription: null,
              status: "failed",
              securityWarnings,
              contentWarnings,
              redirectCount,
              checkedAt,
            };
          }
          const nextUrl = new URL(location, hop.parsed).toString();
          hop = await validateHopUrl(nextUrl);
          currentUrl = hop.parsed.toString();
          continue;
        }

        const rawCt = (headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
        if (rawCt && !ALLOWED_CONTENT_TYPES.includes(rawCt)) {
          securityWarnings.push(`UNSUPPORTED_CONTENT_TYPE: ${rawCt}`);
          return {
            submittedUrl: options.url,
            finalUrl: hop.parsed.toString(),
            httpStatus: status,
            pageTitle: null,
            metaDescription: null,
            status: "failed",
            securityWarnings,
            contentWarnings,
            redirectCount,
            checkedAt,
          };
        }

        const { title, description, textSnippet } = extractTitleAndDescription(html);

        if (status >= 400) {
          contentWarnings.push(`BROKEN_PAGE: HTTP ${status}`);
          return {
            submittedUrl: options.url,
            finalUrl: hop.parsed.toString(),
            httpStatus: status,
            pageTitle: title,
            metaDescription: description,
            status: "failed",
            securityWarnings,
            contentWarnings,
            redirectCount,
            checkedAt,
          };
        }

        if (!title) {
          contentWarnings.push("MISSING_PAGE_TITLE: Landing page has no <title>");
        }

        const lowerCombined = `${title ?? ""} ${description ?? ""} ${textSnippet}`.toLowerCase();
        if (
          lowerCombined.includes("domain for sale") ||
          lowerCombined.includes("this domain is parked")
        ) {
          contentWarnings.push("PARKED_DOMAIN_DETECTED: Page appears to be a parked domain");
        }

        if (options.creativeHeadline || options.creativeBody) {
          const creativeKeywords = extractKeywords(
            `${options.creativeHeadline ?? ""} ${options.creativeBody ?? ""}`,
          );
          if (creativeKeywords.length >= 2) {
            const matched = creativeKeywords.some((kw) => lowerCombined.includes(kw));
            if (!matched) {
              contentWarnings.push(
                "CONTENT_MISMATCH_WARNING: Landing page content does not reflect creative keywords",
              );
            }
          }
        }

        if (redirectCount >= 3) {
          securityWarnings.push(`EXCESSIVE_REDIRECTS: Followed ${redirectCount} redirects`);
        }

        const finalStatus: LandingPageVerificationStatus =
          securityWarnings.length > 0 || contentWarnings.length > 0 ? "warning" : "passed";

        return {
          submittedUrl: options.url,
          finalUrl: hop.parsed.toString(),
          httpStatus: status,
          pageTitle: title,
          metaDescription: description,
          status: finalStatus,
          securityWarnings,
          contentWarnings,
          redirectCount,
          checkedAt,
        };
      }
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const message =
      err instanceof Error && err.name === "AbortError"
        ? `REQUEST_TIMEOUT: Exceeded ${timeoutMs}ms`
        : err instanceof Error
          ? err.message
          : "LANDING_PAGE_VERIFICATION_FAILED";
    securityWarnings.push(message);
    return {
      submittedUrl: options.url,
      finalUrl: currentUrl !== options.url ? currentUrl : null,
      httpStatus: null,
      pageTitle: null,
      metaDescription: null,
      status: "failed",
      securityWarnings,
      contentWarnings,
      redirectCount,
      checkedAt,
    };
  }
}
