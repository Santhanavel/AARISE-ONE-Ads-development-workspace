import { describe, expect, it } from "vitest";
import {
  SandboxMalwareScanner,
  validateDestinationUrl,
  validateImageUpload,
} from "@aarise/domain";

function makeMinimalPng(width: number, height: number): Buffer {
  const buf = Buffer.alloc(32);
  // PNG signature
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  // IHDR chunk length & type
  buf.writeUInt32BE(13, 8);
  buf.write("IHDR", 12, "ascii");
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

describe("Creative Upload & Destination Security", () => {
  it("validates PNG magic bytes and extracts dimensions", () => {
    const png = makeMinimalPng(300, 250);
    const res = validateImageUpload(png, "image/png");
    expect(res.mimeType).toBe("image/png");
    expect(res.width).toBe(300);
    expect(res.height).toBe(250);
  });

  it("rejects spoofed HTML/JS disguised as image/png", () => {
    const fake = Buffer.from("<html><script>alert(1)</script></html>", "utf8");
    expect(() => validateImageUpload(fake, "image/png")).toThrow(/Unsupported or invalid/);
  });

  it("rejects images outside allowed dimension bounds", () => {
    const tiny = makeMinimalPng(10, 10);
    expect(() => validateImageUpload(tiny, "image/png")).toThrow(/out of allowed bounds/);
  });

  it("detects EICAR malware test signature", async () => {
    const scanner = new SandboxMalwareScanner();
    const infected = Buffer.from(
      "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*",
    );
    const res = await scanner.scanBuffer(infected);
    expect(res.clean).toBe(false);
    expect(res.status).toBe("infected");
  });

  it("blocks unsafe schemes and SSRF destination URLs", () => {
    expect(() => validateDestinationUrl("javascript:alert(1)")).toThrow(/Unsafe/);
    expect(() => validateDestinationUrl("http://127.0.0.1/admin")).toThrow(/private network/);
    expect(() => validateDestinationUrl("http://169.254.169.254/latest/meta-data")).toThrow(
      /private network/,
    );
    expect(validateDestinationUrl("https://aariseone.example.com/courses").hostname).toBe(
      "aariseone.example.com",
    );
  });
});
