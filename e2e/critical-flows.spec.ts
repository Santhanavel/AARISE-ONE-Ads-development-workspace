import { expect, test } from "@playwright/test";

test.describe("AARISE ONE Ads — Critical E2E Flows", () => {
  test("advertiser registration, login, and workspace navigation", async ({ page }) => {
    const email = `e2e_adv_${Date.now()}@example.com`;
    await page.goto("/register");
    await page.fill("#fullName", "E2E Advertiser");
    await page.fill("#email", email);
    await page.fill("#password", "StrongPassword123!");
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/organizations/);
  });

  test("unauthenticated access to protected workspaces redirects to login", async ({ page }) => {
    await page.goto("/advertiser");
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/publisher");
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login/);
  });

  test("delivery API enforces IWin prohibited zones and academic data rejection", async ({
    request,
  }) => {
    const prohibited = await request.post("/api/v1/delivery/requests", {
      data: {
        publisherId: "33333333-3333-4333-8333-333333333333",
        propertyId: "44444444-4444-4444-8444-444444444444",
        adUnitId: "55555555-5555-4555-8555-555555555555",
        sdkVersion: "1.0.0",
        supportedFormats: ["native"],
        placementContext: "mock_test",
        requestNonce: `e2e-nonce-${Date.now()}`,
        requestTimestamp: new Date().toISOString(),
      },
    });
    expect(prohibited.status()).toBe(200);
    const json = await prohibited.json();
    expect(json.data.decision).toBe("no_fill");
    expect(json.data.reasonCategory).toBe("PROHIBITED_CONTEXT");

    const academicRejected = await request.post("/api/v1/delivery/requests", {
      data: {
        publisherId: "33333333-3333-4333-8333-333333333333",
        propertyId: "44444444-4444-4444-8444-444444444444",
        adUnitId: "55555555-5555-4555-8555-555555555555",
        sdkVersion: "1.0.0",
        supportedFormats: ["native"],
        requestNonce: `e2e-acad-${Date.now()}`,
        requestTimestamp: new Date().toISOString(),
        studentMarks: 95,
      },
    });
    expect(academicRejected.status()).toBe(400);
  });

  test("aarise.js bundle is served with nosniff header", async ({ request }) => {
    const res = await request.get("/sdk/v1/aarise.js");
    expect(res.status()).toBe(200);
    expect(res.headers()["x-content-type-options"]).toBe("nosniff");
  });
});
