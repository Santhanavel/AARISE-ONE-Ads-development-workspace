import { describe, expect, it } from "vitest";
import { verifyLandingPage, type DnsResolver } from "@aarise/domain";

const publicDns: DnsResolver = {
  async resolveTxt() {
    return [];
  },
  async lookupAddresses() {
    return ["93.184.216.34"];
  },
};

describe("Stage 5 SSRF-Safe Landing-Page Verification", () => {
  it("passes valid HTTPS destination URL and extracts title & meta description", async () => {
    const res = await verifyLandingPage({
      url: "https://courses.example.com/tnpsc",
      creativeHeadline: "Crack TNPSC Group 2",
      creativeBody: "Structured mock tests and notes.",
      dnsResolver: publicDns,
      fetchImpl: async () =>
        new Response(
          `<html><head><title>TNPSC Group 2 Mock Tests | Example</title><meta name="description" content="Prepare for TNPSC exams with structured notes."></head><body><h1>TNPSC Group 2</h1></body></html>`,
          { status: 200, headers: { "content-type": "text/html; charset=utf-8" } },
        ),
    });

    expect(res.status).toBe("passed");
    expect(res.httpStatus).toBe(200);
    expect(res.pageTitle).toBe("TNPSC Group 2 Mock Tests | Example");
    expect(res.metaDescription).toBe("Prepare for TNPSC exams with structured notes.");
    expect(res.securityWarnings).toEqual([]);
    expect(res.contentWarnings).toEqual([]);
  });

  it("blocks invalid URLs, unsafe protocols, and embedded credentials", async () => {
    const badProto = await verifyLandingPage({
      url: "javascript:alert(1)",
      dnsResolver: publicDns,
    });
    expect(badProto.status).toBe("failed");
    expect(badProto.securityWarnings.some((w) => w.includes("UNSUPPORTED_PROTOCOL"))).toBe(true);

    const creds = await verifyLandingPage({
      url: "https://user:pass@example.com/offer",
      dnsResolver: publicDns,
    });
    expect(creds.status).toBe("failed");
    expect(creds.securityWarnings.some((w) => w.includes("UNSAFE_URL_CREDENTIALS"))).toBe(true);
  });

  it("follows valid redirect chains and blocks redirect to private IP or cloud metadata", async () => {
    let step = 0;
    const validRedirect = await verifyLandingPage({
      url: "https://promo.example.com/go",
      dnsResolver: publicDns,
      fetchImpl: async () => {
        step += 1;
        if (step === 1) {
          return new Response(null, {
            status: 302,
            headers: { location: "https://courses.example.com/final" },
          });
        }
        return new Response("<html><head><title>Final Offer</title></head></html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      },
    });
    expect(validRedirect.status).toBe("passed");
    expect(validRedirect.redirectCount).toBe(1);
    expect(validRedirect.finalUrl).toBe("https://courses.example.com/final");

    // Redirect to private IP / cloud metadata (169.254.169.254) must be blocked
    const metadataRedirect = await verifyLandingPage({
      url: "https://promo.example.com/go",
      dnsResolver: publicDns,
      fetchImpl: async () =>
        new Response(null, {
          status: 302,
          headers: { location: "http://169.254.169.254/latest/meta-data/" },
        }),
    });
    expect(metadataRedirect.status).toBe("failed");

    // Direct cloud metadata or private IP DNS resolution blocked
    const rebindOrPrivateDns: DnsResolver = {
      async resolveTxt() {
        return [];
      },
      async lookupAddresses(host) {
        if (host === "evil-internal.example.com") return ["169.254.169.254"];
        return ["93.184.216.34"];
      },
    };
    const ssrfHost = await verifyLandingPage({
      url: "https://evil-internal.example.com/steal",
      dnsResolver: rebindOrPrivateDns,
    });
    expect(ssrfHost.status).toBe("failed");
    expect(ssrfHost.securityWarnings.some((w) => w.includes("SSRF_BLOCKED"))).toBe(true);
  });

  it("detects DNS rebinding across redirect hops", async () => {
    let lookups = 0;
    const rebindDns: DnsResolver = {
      async resolveTxt() {
        return [];
      },
      async lookupAddresses() {
        lookups += 1;
        return lookups === 1 ? ["93.184.216.34"] : ["10.0.0.5"];
      },
    };

    const res = await verifyLandingPage({
      url: "https://rebind.example.com/start",
      dnsResolver: rebindDns,
      fetchImpl: async () =>
        new Response(null, {
          status: 302,
          headers: { location: "https://rebind.example.com/step2" },
        }),
    });
    expect(res.status).toBe("failed");
    expect(res.securityWarnings.some((w) => w.includes("SSRF_BLOCKED"))).toBe(true);
  });

  it("enforces oversized response limits, timeouts, unsupported content types, broken pages, and content mismatch warnings", async () => {
    const oversized = await verifyLandingPage({
      url: "https://example.com/big",
      maxBytes: 100,
      dnsResolver: publicDns,
      fetchImpl: async () =>
        new Response("x".repeat(500), {
          status: 200,
          headers: { "content-type": "text/html" },
        }),
    });
    expect(oversized.status).toBe("failed");
    expect(oversized.securityWarnings.some((w) => w.includes("RESPONSE_TOO_LARGE"))).toBe(true);

    const timedOut = await verifyLandingPage({
      url: "https://example.com/slow",
      timeoutMs: 25,
      dnsResolver: publicDns,
      fetchImpl: (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const e = new Error("Aborted");
            e.name = "AbortError";
            reject(e);
          });
        }),
    });
    expect(timedOut.status).toBe("failed");
    expect(timedOut.securityWarnings.some((w) => w.includes("REQUEST_TIMEOUT"))).toBe(true);

    const unsupportedCt = await verifyLandingPage({
      url: "https://example.com/file.pdf",
      dnsResolver: publicDns,
      fetchImpl: async () =>
        new Response("%PDF-1.4", {
          status: 200,
          headers: { "content-type": "application/pdf" },
        }),
    });
    expect(unsupportedCt.status).toBe("failed");
    expect(
      unsupportedCt.securityWarnings.some((w) => w.includes("UNSUPPORTED_CONTENT_TYPE")),
    ).toBe(true);

    const broken = await verifyLandingPage({
      url: "https://example.com/missing",
      dnsResolver: publicDns,
      fetchImpl: async () =>
        new Response("<html><head><title>404 Not Found</title></head></html>", {
          status: 404,
          headers: { "content-type": "text/html" },
        }),
    });
    expect(broken.status).toBe("failed");
    expect(broken.contentWarnings).toContain("BROKEN_PAGE: HTTP 404");

    const mismatch = await verifyLandingPage({
      url: "https://example.com/shoes",
      creativeHeadline: "UPSC Prelims Test Series",
      creativeBody: "Comprehensive coaching for civil services.",
      dnsResolver: publicDns,
      fetchImpl: async () =>
        new Response(
          "<html><head><title>Running Shoes Clearance</title><meta name='description' content='Buy sneakers online.'></head></html>",
          { status: 200, headers: { "content-type": "text/html" } },
        ),
    });
    expect(mismatch.status).toBe("warning");
    expect(mismatch.contentWarnings.some((w) => w.includes("CONTENT_MISMATCH_WARNING"))).toBe(true);
  });

  it("blocks mixed public/private DNS, IPv4-mapped IPv6, prohibited CNAMEs, disallowed ports, redirect loops, and handles malformed HTML safely", async () => {
    // 1. Mixed public + private IP response must be rejected without leaking IP
    const mixedDns: DnsResolver = {
      async resolveTxt() {
        return [];
      },
      async lookupAddresses() {
        return ["93.184.216.34", "10.0.0.1"];
      },
    };
    const mixedRes = await verifyLandingPage({
      url: "https://mixed.example.com",
      dnsResolver: mixedDns,
    });
    expect(mixedRes.status).toBe("failed");
    expect(mixedRes.securityWarnings.some((w) => w.includes("SSRF_BLOCKED"))).toBe(true);
    expect(mixedRes.securityWarnings.join(" ")).not.toContain("10.0.0.1");

    // 2. IPv4-mapped IPv6 (::ffff:127.0.0.1)
    const ipv6MappedDns: DnsResolver = {
      async resolveTxt() {
        return [];
      },
      async lookupAddresses() {
        return ["::ffff:127.0.0.1"];
      },
    };
    const ipv6Res = await verifyLandingPage({
      url: "https://mapped.example.com",
      dnsResolver: ipv6MappedDns,
    });
    expect(ipv6Res.status).toBe("failed");
    expect(ipv6Res.securityWarnings.join(" ")).not.toContain("127.0.0.1");

    // 3. CNAME pointing to internal/local domain
    const cnameDns: DnsResolver = {
      async resolveTxt() {
        return [];
      },
      async lookupAddresses() {
        return ["93.184.216.34"];
      },
      async resolveCname() {
        return ["metadata.internal"];
      },
    };
    const cnameRes = await verifyLandingPage({
      url: "https://cname.example.com",
      dnsResolver: cnameDns,
    });
    expect(cnameRes.status).toBe("failed");

    // 4. Disallowed port (:8080)
    const badPort = await verifyLandingPage({
      url: "https://example.com:8080/admin",
      dnsResolver: publicDns,
    });
    expect(badPort.status).toBe("failed");
    expect(badPort.securityWarnings.some((w) => w.includes("DISALLOWED_PORT"))).toBe(true);

    // 5. Redirect loop / excessive redirects
    const loopRes = await verifyLandingPage({
      url: "https://loop.example.com/1",
      maxRedirects: 2,
      dnsResolver: publicDns,
      fetchImpl: async () =>
        new Response(null, {
          status: 302,
          headers: { location: "https://loop.example.com/1" },
        }),
    });
    expect(loopRes.status).toBe("failed");
    expect(loopRes.securityWarnings.some((w) => w.includes("TOO_MANY_REDIRECTS"))).toBe(true);

    // 6. Malformed HTML with script tags is safely stripped and bounded
    const malformed = await verifyLandingPage({
      url: "https://example.com/malformed",
      dnsResolver: publicDns,
      fetchImpl: async () =>
        new Response(
          `<html><head><title>Safe <b>Title</b><script>alert(1)</script></title><meta name="description" content="Desc &amp; more"></head><body><script>evil()</script></body></html>`,
          { status: 200, headers: { "content-type": "text/html" } },
        ),
    });
    expect(malformed.status).toBe("passed");
    expect(malformed.pageTitle).toBe("Safe Titlealert(1)");
    expect(malformed.metaDescription).toBe("Desc & more");
  });
});
