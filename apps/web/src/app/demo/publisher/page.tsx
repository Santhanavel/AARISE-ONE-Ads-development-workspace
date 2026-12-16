"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { createAariseClient } from "@aarise/sdk-web";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

function ExternalDemoInner() {
  const searchParams = useSearchParams();
  const [publisherId, setPublisherId] = React.useState(
    searchParams.get("publisherId") ?? "",
  );
  const [propertyId, setPropertyId] = React.useState(
    searchParams.get("propertyId") ?? "",
  );
  const [adUnitId, setAdUnitId] = React.useState(
    searchParams.get("adUnitId") ?? "",
  );
  const [status, setStatus] = React.useState("Idle");
  const [logs, setLogs] = React.useState<string[]>([]);
  const slotRef = React.useRef<HTMLDivElement>(null);
  const cleanupRef = React.useRef<(() => void) | null>(null);

  function addLog(msg: string) {
    setLogs((prev) => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev]);
  }

  function mountAd() {
    cleanupRef.current?.();
    if (!slotRef.current || !publisherId || !propertyId || !adUnitId) {
      setStatus("Provide publisherId, propertyId, and adUnitId");
      return;
    }

    setStatus("Requesting ad in testMode...");
    addLog("Mounting slot via @aarise/sdk-web...");

    const client = createAariseClient({
      apiBaseUrl: window.location.origin,
      publisherId,
      propertyId,
      testMode: true,
    });

    cleanupRef.current = client.mountSlot({
      adUnitId,
      container: slotRef.current,
      supportedFormats: ["native", "text", "image_banner"],
      contextCategory: "education",
      onRendered: (deliveryId) => {
        setStatus(`Rendered (deliveryId: ${deliveryId})`);
        addLog(`Rendered creative; render_attempt sent. Scroll/keep visible 1s for impression.`);
      },
      onNoFill: (reason) => {
        setStatus(`No-fill (${reason ?? "NONE"})`);
        addLog(`No-fill returned: ${reason ?? "NONE"}`);
      },
      onError: (err) => {
        setStatus(`Error: ${err.message}`);
        addLog(`SDK Error: ${err.message}`);
      },
    });
  }

  React.useEffect(() => {
    if (publisherId && propertyId && adUnitId) {
      mountAd();
    }
    return () => cleanupRef.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen bg-slate-100 py-8 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              External Publisher Demo Website
            </h1>
            <p className="text-sm text-slate-600">
              Simulates a third-party publisher site integrating AARISE ONE Ads in Test Mode.
            </p>
          </div>
          <Badge variant="warning">Test Mode (Zero Billing)</Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Publisher Placement Configuration</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <Label>Publisher Org ID</Label>
              <Input value={publisherId} onChange={(e) => setPublisherId(e.target.value)} />
            </div>
            <div>
              <Label>Property ID</Label>
              <Input value={propertyId} onChange={(e) => setPropertyId(e.target.value)} />
            </div>
            <div>
              <Label>Ad Unit ID</Label>
              <Input value={adUnitId} onChange={(e) => setAdUnitId(e.target.value)} />
            </div>
            <div className="md:col-span-3 flex items-center gap-3">
              <Button onClick={mountAd}>Load / Refresh Advertisement</Button>
              <span className="text-xs text-slate-600">Status: {status}</span>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card className="md:col-span-2">
            <CardHeader>
              <CardTitle>Sample Publisher Article</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-700 space-y-3">
              <p>
                Welcome to TechBlog Media. This simulated external publisher article demonstrates
                how AARISE ONE Ads renders safely without blocking page layout or executing
                untrusted advertiser scripts.
              </p>
              <p>
                When the ad slot on the right remains at least 50% visible for 1,000 ms, the SDK
                emits an impression event. Clicking the CTA emits a deduplicated click event.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Ad Slot Container</CardTitle>
            </CardHeader>
            <CardContent>
              <div ref={slotRef} className="min-h-[120px]" />
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>SDK Event &amp; Diagnostic Log</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="text-xs bg-slate-900 text-slate-100 rounded-lg p-3 max-h-48 overflow-y-auto">
              {logs.length ? logs.join("\n") : "No events yet."}
            </pre>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function ExternalPublisherDemoPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}>
      <ExternalDemoInner />
    </React.Suspense>
  );
}
