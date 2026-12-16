// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { IwinAdsAdapter, assertNoAcademicData, isIwinZoneAllowed } from "@aarise/iwin-adapter";

describe("Phase 5 @aarise/iwin-adapter Privacy, No-Ad Zones & Context Separation", () => {
  it("enforces separate Student and Institute portal zones and blocks prohibited zones", () => {
    expect(isIwinZoneAllowed("student_portal", "student_dashboard")).toBe(true);
    expect(isIwinZoneAllowed("student_portal", "institute_dashboard")).toBe(false);
    expect(isIwinZoneAllowed("institute_portal", "institute_dashboard")).toBe(true);

    for (const prohibited of [
      "mock_test",
      "omr_screen",
      "ai_tutor_answer",
      "ai_tutor_explanation",
    ]) {
      expect(isIwinZoneAllowed("student_portal", prohibited)).toBe(false);
      expect(isIwinZoneAllowed("institute_portal", prohibited)).toBe(false);
    }
  });

  it("rejects academic and student data fields at the integration boundary", () => {
    expect(() => assertNoAcademicData({ context: "dashboard" })).not.toThrow();
    expect(() => assertNoAcademicData({ marks: 98 })).toThrow(/privacy violation/);
    expect(() => assertNoAcademicData({ nested: { readinessRank: 12 } })).toThrow(
      /privacy violation/,
    );
    expect(() => assertNoAcademicData({ syllabusProgress: 0.75 })).toThrow(/privacy violation/);
  });

  it("never calls fetch for prohibited zones or kill-switched ad units", async () => {
    const fetchSpy = vi.fn(
      async () =>
        new Response(JSON.stringify({ data: { decision: "no_fill", deliveryId: "1" } }), {
          status: 200,
        }),
    );

    const adapter = new IwinAdsAdapter({
      apiBaseUrl: "https://ads.example.com",
      publisherId: "33333333-3333-4333-8333-333333333333",
      portal: "student_portal",
      propertyId: "44444444-4444-4444-8444-444444444444",
      testMode: true,
      disabledAdUnitIds: ["unit-killed"],
      fetchImpl: fetchSpy,
    });

    const container = document.createElement("div");
    const blockedSpy = vi.fn();

    adapter.mountPlacement({
      zone: "mock_test",
      adUnitId: "unit-1",
      container,
      onBlocked: blockedSpy,
    });
    expect(blockedSpy).toHaveBeenCalledWith("PROHIBITED_IWIN_ZONE:mock_test");
    expect(fetchSpy).not.toHaveBeenCalled();

    adapter.mountPlacement({
      zone: "student_dashboard",
      adUnitId: "unit-killed",
      container,
      onBlocked: blockedSpy,
    });
    expect(blockedSpy).toHaveBeenCalledWith("KILL_SWITCH_DISABLED");
    expect(fetchSpy).not.toHaveBeenCalled();

    // Allowed zone proceeds to delivery API
    adapter.mountPlacement({
      zone: "student_dashboard",
      adUnitId: "55555555-5555-4555-8555-555555555555",
      container,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
