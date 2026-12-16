import { describe, expect, it } from "vitest";
import {
  SandboxAppOwnershipVerifier,
  createSafeHttpFetcher,
  isPrivateOrReservedIp,
  normalizeAndValidateDomain,
  verifyDomainOwnership,
  type DnsResolver,
} from "@aarise/domain";

describe("Domain & App Verification + SSRF Protections", () => {
  it("normalizes valid domains and rejects protocols, IPs, and internal hostnames", () => {
    expect(normalizeAndValidateDomain("Example.COM.")).toBe("example.com");
    expect(() => normalizeAndValidateDomain("https://example.com")).toThrow();
    expect(() => normalizeAndValidateDomain("127.0.0.1")).toThrow();
    expect(() => normalizeAndValidateDomain("localhost")).toThrow();
    expect(() => normalizeAndValidateDomain("internal.local")).toThrow();
  });

  it("detects private, loopback, link-local, and IPv4-mapped IPv6 addresses", () => {
    expect(isPrivateOrReservedIp("127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("10.0.0.5")).toBe(true);
    expect(isPrivateOrReservedIp("172.16.5.1")).toBe(true);
    expect(isPrivateOrReservedIp("192.168.1.1")).toBe(true);
    expect(isPrivateOrReservedIp("169.254.169.254")).toBe(true);
    expect(isPrivateOrReservedIp("::1")).toBe(true);
    expect(isPrivateOrReservedIp("::ffff:127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("93.184.216.34")).toBe(false);
  });

  it("blocks SSRF when DNS resolves to a private or link-local IP", async () => {
    const evilResolver: DnsResolver = {
      async resolveTxt() {
        return [];
      },
      async lookupAddresses() {
        return ["169.254.169.254"];
      },
    };
    const fetcher = createSafeHttpFetcher(evilResolver);
    await expect(fetcher("https://rebind.example.com/")).rejects.toThrow(/Blocked SSRF/);
  });

  it("verifies DNS TXT, HTML meta-tag, and verification file methods", async () => {
    const token = "tok_secure_123456";
    const dnsResolver: DnsResolver = {
      async resolveTxt() {
        return [[`aarise-ads-verification=${token}`]];
      },
      async lookupAddresses() {
        return ["93.184.216.34"];
      },
    };

    const dnsRes = await verifyDomainOwnership({
      method: "dns_txt",
      domain: "publisher.example.com",
      expectedToken: token,
      dnsResolver,
    });
    expect(dnsRes.verified).toBe(true);

    const metaRes = await verifyDomainOwnership({
      method: "html_meta",
      domain: "publisher.example.com",
      expectedToken: token,
      dnsResolver,
      httpFetcher: async () => ({
        status: 200,
        bodyText: `<html><head><meta name="aarise-ads-verification" content="${token}"></head></html>`,
        headers: {},
      }),
    });
    expect(metaRes.verified).toBe(true);

    const fileRes = await verifyDomainOwnership({
      method: "verification_file",
      domain: "publisher.example.com",
      expectedToken: token,
      dnsResolver,
      httpFetcher: async () => ({
        status: 200,
        bodyText: `${token}\n`,
        headers: {},
      }),
    });
    expect(fileRes.verified).toBe(true);
  });

  it("verifies app ownership via adapter interface", async () => {
    const verifier = new SandboxAppOwnershipVerifier();
    const fail = await verifier.verify({
      propertyType: "android_app",
      packageId: "com.iwin.student",
      expectedToken: "tok123",
    });
    expect(fail.verified).toBe(false);

    const ok = await verifier.verify({
      propertyType: "android_app",
      packageId: "com.iwin.student",
      expectedToken: "tok123",
      evidenceToken: "aarise-app-verify:tok123",
    });
    expect(ok.verified).toBe(true);
  });
});
