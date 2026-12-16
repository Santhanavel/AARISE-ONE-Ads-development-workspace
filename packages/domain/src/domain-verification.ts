import dns from "node:dns/promises";
import net from "node:net";

const MAX_RESPONSE_BYTES = 64 * 1024; // 64 KB
const MAX_REDIRECTS = 2;
const FETCH_TIMEOUT_MS = 5000;

export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase();
  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  const ipv4Match = clean.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  const target = ipv4Match ? ipv4Match[1]! : clean;

  if (net.isIPv4(target)) {
    const parts = target.split(".").map(Number);
    const [a, b] = parts as [number, number, number, number];
    if (a === 127) return true; // Loopback 127.0.0.0/8
    if (a === 10) return true; // Private 10.0.0.0/8
    if (a === 0) return true; // Unspecified 0.0.0.0/8
    if (a === 169 && b === 254) return true; // Link-local 169.254.0.0/16
    if (a === 172 && b >= 16 && b <= 31) return true; // Private 172.16.0.0/12
    if (a === 192 && b === 168) return true; // Private 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }

  if (net.isIPv6(target)) {
    if (target === "::1" || target === "::") return true;
    if (target.startsWith("fc") || target.startsWith("fd")) return true; // Unique local fc00::/7
    if (target.startsWith("fe80")) return true; // Link-local fe80::/10
    if (target.startsWith("ff")) return true; // Multicast
    return false;
  }

  return true; // Unknown IP format -> block fail-closed
}

export function normalizeAndValidateDomain(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.includes("://") || trimmed.includes("/") || trimmed.includes("?") || trimmed.includes(":")) {
    throw new Error("Domain must be a bare hostname without protocol, port, or path");
  }
  const withoutTrailingDot = trimmed.replace(/\.$/, "");
  if (net.isIP(withoutTrailingDot) !== 0) {
    throw new Error("IP addresses cannot be registered as website domains");
  }
  if (
    withoutTrailingDot === "localhost" ||
    withoutTrailingDot.endsWith(".local") ||
    withoutTrailingDot.endsWith(".internal")
  ) {
    throw new Error("Local or internal hostnames are not allowed");
  }
  if (
    withoutTrailingDot.length < 4 ||
    withoutTrailingDot.length > 253 ||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(withoutTrailingDot)
  ) {
    throw new Error(`Invalid domain name: ${raw}`);
  }
  return withoutTrailingDot;
}

export interface DnsResolver {
  resolveTxt(hostname: string): Promise<string[][]>;
  lookupAddresses(hostname: string): Promise<string[]>;
  resolveCname?(hostname: string): Promise<string[]>;
}

export const nodeDnsResolver: DnsResolver = {
  async resolveTxt(hostname: string): Promise<string[][]> {
    return dns.resolveTxt(hostname);
  },
  async lookupAddresses(hostname: string): Promise<string[]> {
    const records = await dns.lookup(hostname, { all: true });
    return records.map((r) => r.address);
  },
  async resolveCname(hostname: string): Promise<string[]> {
    try {
      return await dns.resolveCname(hostname);
    } catch {
      return [];
    }
  },
};

export interface HttpFetchResponse {
  status: number;
  bodyText: string;
  headers: Record<string, string>;
}

export type HttpFetcher = (url: string) => Promise<HttpFetchResponse>;

async function assertHostResolvesPublicly(hostname: string, resolver: DnsResolver): Promise<void> {
  normalizeAndValidateDomain(hostname);
  const addresses = await resolver.lookupAddresses(hostname);
  if (addresses.length === 0) {
    throw new Error(`DNS resolution returned no addresses for ${hostname}`);
  }
  for (const addr of addresses) {
    if (isPrivateOrReservedIp(addr)) {
      throw new Error(`Blocked SSRF: ${hostname} resolved to private/reserved IP ${addr}`);
    }
  }
}

export function createSafeHttpFetcher(resolver: DnsResolver = nodeDnsResolver): HttpFetcher {
  return async (initialUrl: string): Promise<HttpFetchResponse> => {
    let currentUrl = new URL(initialUrl);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (currentUrl.protocol !== "https:") {
        throw new Error("Verification HTTP requests must use HTTPS");
      }
      await assertHostResolvesPublicly(currentUrl.hostname, resolver);

      const res = await fetch(currentUrl.toString(), {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: { "User-Agent": "AARISE-ONE-Ads-DomainVerifier/1.0" },
      });

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc) throw new Error("Redirect missing Location header");
        currentUrl = new URL(loc, currentUrl);
        continue;
      }

      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > MAX_RESPONSE_BYTES) {
        throw new Error(`Verification response exceeded ${MAX_RESPONSE_BYTES} byte limit`);
      }

      const headers: Record<string, string> = {};
      res.headers.forEach((v, k) => {
        headers[k.toLowerCase()] = v;
      });
      return {
        status: res.status,
        bodyText: buf.toString("utf8"),
        headers,
      };
    }
    throw new Error(`Exceeded maximum redirect limit (${MAX_REDIRECTS})`);
  };
}

export interface DomainVerificationOutcome {
  verified: boolean;
  failureReason?: string;
}

export async function verifyDomainOwnership(params: {
  method: "dns_txt" | "html_meta" | "verification_file";
  domain: string;
  expectedToken: string;
  dnsResolver?: DnsResolver;
  httpFetcher?: HttpFetcher;
}): Promise<DomainVerificationOutcome> {
  const resolver = params.dnsResolver ?? nodeDnsResolver;
  const fetcher = params.httpFetcher ?? createSafeHttpFetcher(resolver);

  try {
    const cleanDomain = normalizeAndValidateDomain(params.domain);

    if (params.method === "dns_txt") {
      const records = await resolver.resolveTxt(cleanDomain);
      const expectedValue = `aarise-ads-verification=${params.expectedToken}`;
      const flat = records.map((chunks) => chunks.join(""));
      if (flat.some((val) => val.trim() === expectedValue)) {
        return { verified: true };
      }
      return {
        verified: false,
        failureReason: `DNS TXT record '${expectedValue}' not found on ${cleanDomain}`,
      };
    }

    if (params.method === "html_meta") {
      const res = await fetcher(`https://${cleanDomain}/`);
      if (res.status !== 200) {
        return { verified: false, failureReason: `Homepage returned HTTP ${res.status}` };
      }
      const metaRegex =
        /<meta[^>]+name=["']aarise-ads-verification["'][^>]+content=["']([^"']+)["'][^>]*>/i;
      const altRegex =
        /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']aarise-ads-verification["'][^>]*>/i;
      const match = res.bodyText.match(metaRegex) ?? res.bodyText.match(altRegex);
      if (match && match[1]?.trim() === params.expectedToken) {
        return { verified: true };
      }
      return {
        verified: false,
        failureReason: `Meta tag 'aarise-ads-verification' with expected token not found on https://${cleanDomain}/`,
      };
    }

    // verification_file
    const fileUrl = `https://${cleanDomain}/.well-known/aarise-ads-verification.txt`;
    const res = await fetcher(fileUrl);
    if (res.status !== 200) {
      return { verified: false, failureReason: `Verification file returned HTTP ${res.status}` };
    }
    if (res.bodyText.trim() === params.expectedToken) {
      return { verified: true };
    }
    return {
      verified: false,
      failureReason: `Verification file content at ${fileUrl} did not match expected token`,
    };
  } catch (err) {
    return {
      verified: false,
      failureReason: err instanceof Error ? err.message : "Domain verification failed",
    };
  }
}

export interface AppOwnershipVerifier {
  verify(params: {
    propertyType: "android_app" | "ios_app";
    packageId: string;
    expectedToken: string;
    evidenceToken?: string;
  }): Promise<DomainVerificationOutcome>;
}

/**
 * Sandbox app ownership verifier.
 * Production requires Google Play Developer API / Apple App Store Connect verification.
 */
export class SandboxAppOwnershipVerifier implements AppOwnershipVerifier {
  async verify(params: {
    propertyType: "android_app" | "ios_app";
    packageId: string;
    expectedToken: string;
    evidenceToken?: string;
  }): Promise<DomainVerificationOutcome> {
    if (!params.evidenceToken) {
      return {
        verified: false,
        failureReason: "Developer store evidence token is required for app verification",
      };
    }
    if (params.evidenceToken.trim() === `aarise-app-verify:${params.expectedToken}`) {
      return { verified: true };
    }
    return {
      verified: false,
      failureReason: "App ownership evidence token did not match expected challenge",
    };
  }
}
