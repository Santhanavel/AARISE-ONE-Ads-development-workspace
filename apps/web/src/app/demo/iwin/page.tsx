"use client";

import * as React from "react";
import { IwinAdsAdapter, type IwinPortalType, type IwinZone } from "@aarise/iwin-adapter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";

export default function IwinDemoPage() {
  const [publisherId, setPublisherId] = React.useState("");
  const [propertyId, setPropertyId] = React.useState("");
  const [adUnitId, setAdUnitId] = React.useState("");
  const [portal, setPortal] = React.useState<IwinPortalType>("student_portal");
  const [zone, setZone] = React.useState<IwinZone>("student_dashboard");
  const [resultMsg, setResultMsg] = React.useState<string | null>(null);
  const [privacyMsg, setPrivacyMsg] = React.useState<string | null>(null);
  const slotRef = React.useRef<HTMLDivElement>(null);
  const cleanupRef = React.useRef<(() => void) | null>(null);

  React.useEffect(() => {
    fetch("/api/v1/dev/demo-ad-config")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        const iwin = json?.data?.iwin ?? json?.data;
        if (!iwin) return;
        setPublisherId((prev) => prev || iwin.publisherId || "");
        setPropertyId((prev) => prev || iwin.propertyId || "");
        setAdUnitId((prev) => prev || iwin.nativeAdUnitId || iwin.bannerAdUnitId || "");
      })
      .catch(() => {});
  }, []);

  function mountIwinZone() {
    cleanupRef.current?.();
    setResultMsg(null);
    if (!slotRef.current || !publisherId || !propertyId || !adUnitId) {
      setResultMsg("Enter IWin Publisher Org ID, Property ID, and Ad Unit ID.");
      return;
    }

    const adapter = new IwinAdsAdapter({
      apiBaseUrl: window.location.origin,
      publisherId,
      portal,
      propertyId,
      testMode: true,
    });

    cleanupRef.current = adapter.mountPlacement({
      zone,
      adUnitId,
      container: slotRef.current,
      onBlocked: (reason) => {
        setResultMsg(`BLOCKED BY IWIN ADAPTER (No Ad Rendered): ${reason}`);
      },
      onNoFill: (reason) => {
        setResultMsg(`Server returned no-fill: ${reason ?? "NONE"}`);
      },
      onError: (err) => {
        setResultMsg(`Error: ${err.message}`);
      },
    });
  }

  async function testAcademicPrivacyRejection() {
    setPrivacyMsg(null);
    try {
      const adapter = new IwinAdsAdapter({
        apiBaseUrl: window.location.origin,
        publisherId: publisherId || "33333333-3333-4333-8333-333333333333",
        portal,
        propertyId: propertyId || "44444444-4444-4444-8444-444444444444",
        testMode: true,
      });
      adapter.mountPlacement({
        zone: "student_dashboard",
        adUnitId: adUnitId || "55555555-5555-4555-8555-555555555555",
        container: slotRef.current!,
        extraMetadata: { marks: 98, readinessRank: 1 },
      });
    } catch (err) {
      setPrivacyMsg(
        `Adapter blocked academic data: ${err instanceof Error ? err.message : "Rejected"}`,
      );
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 py-8 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              IWin First-Party Publisher Demo
            </h1>
            <p className="text-sm text-slate-600">
              Demonstrates @aarise/iwin-adapter with Student/Institute portals, prohibited zones,
              and academic privacy enforcement.
            </p>
          </div>
          <Badge variant="info">IWin Adapter v1.0.0</Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>IWin Context &amp; Placement Selector</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <Label>IWin Publisher Org ID</Label>
              <Input value={publisherId} onChange={(e) => setPublisherId(e.target.value)} />
            </div>
            <div>
              <Label>Portal Property ID</Label>
              <Input value={propertyId} onChange={(e) => setPropertyId(e.target.value)} />
            </div>
            <div>
              <Label>Ad Unit ID</Label>
              <Input value={adUnitId} onChange={(e) => setAdUnitId(e.target.value)} />
            </div>
            <div>
              <Label>Portal</Label>
              <select
                value={portal}
                onChange={(e) => setPortal(e.target.value as IwinPortalType)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="student_portal">Student Portal</option>
                <option value="institute_portal">Institute Portal</option>
              </select>
            </div>
            <div>
              <Label>Zone</Label>
              <select
                value={zone}
                onChange={(e) => setZone(e.target.value as IwinZone)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="student_dashboard">Allowed: student_dashboard</option>
                <option value="student_resources">Allowed: student_resources</option>
                <option value="institute_dashboard">Allowed: institute_dashboard</option>
                <option value="institute_resources">Allowed: institute_resources</option>
                <option value="mock_test">Prohibited: mock_test</option>
                <option value="omr_screen">Prohibited: omr_screen</option>
                <option value="ai_tutor_answer">Prohibited: ai_tutor_answer</option>
                <option value="ai_tutor_explanation">Prohibited: ai_tutor_explanation</option>
              </select>
            </div>
            <div className="flex items-end gap-2">
              <Button onClick={mountIwinZone}>Test Placement</Button>
              <Button variant="outline" onClick={testAcademicPrivacyRejection}>
                Test Academic Reject
              </Button>
            </div>
          </CardContent>
        </Card>

        {resultMsg && <Alert variant="info">{resultMsg}</Alert>}
        {privacyMsg && <Alert variant="success">{privacyMsg}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>IWin Zone Render Container ({zone})</CardTitle>
          </CardHeader>
          <CardContent>
            <div ref={slotRef} className="min-h-[120px]" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
