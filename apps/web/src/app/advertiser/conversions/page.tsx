"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

function AdvertiserConversionsInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const orgIdParam = searchParams.get("orgId") ?? "";

  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [orgId, setOrgId] = React.useState(orgIdParam);
  const [data, setData] = React.useState<any>(null);
  const [pixelName, setPixelName] = React.useState("IWin Campaign Pixel");
  const [allowedOrigin, setAllowedOrigin] = React.useState("https://example.com");
  const [revealedSecret, setRevealedSecret] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const loadConversions = React.useCallback(async (targetOrgId: string) => {
    if (!targetOrgId) return;
    const res = await fetch(`/api/v1/organizations/${targetOrgId}/conversions`);
    const json = await res.json();
    if (res.ok) setData(json.data);
    else setError(json?.error?.message ?? "Failed to load conversion data");
  }, []);

  React.useEffect(() => {
    fetch("/api/v1/auth/me")
      .then((r) => {
        if (r.status === 401) {
          router.push("/login");
          return null;
        }
        return r.json();
      })
      .then((json) => {
        if (!json?.data) return;
        setUser(json.data.user);
        const resolvedOrg =
          orgIdParam ||
          json.data.organizations?.find((o: any) => o.capabilities?.includes("advertiser"))
            ?.organizationId ||
          "";
        setOrgId(resolvedOrg);
        if (resolvedOrg) void loadConversions(resolvedOrg);
      });
  }, [loadConversions, orgIdParam, router]);

  async function handleCreatePixel(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch(`/api/v1/organizations/${orgId}/conversions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: pixelName,
        allowedOrigins: allowedOrigin ? [allowedOrigin] : [],
        clickAttributionDays: 7,
        allowedCapiBases: ["opt_in"],
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to create pixel");
      return;
    }
    await loadConversions(orgId);
  }

  async function handleKeyAction(payload: Record<string, unknown>) {
    setError(null);
    setRevealedSecret(null);
    const res = await fetch(`/api/v1/organizations/${orgId}/conversions/keys`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Credential action failed");
      return;
    }
    if (json.data?.rawSecret) setRevealedSecret(json.data.rawSecret);
    await loadConversions(orgId);
  }

  const metrics = data?.metrics ?? {
    totalReceived: 0,
    validated: 0,
    attributed: 0,
    unattributed: 0,
    capiReconciled: 0,
    rejected: 0,
  };

  return (
    <AppShell user={user} portalMode="advertiser">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Click-Through Conversion Tracking
            </h1>
            <p className="text-sm text-slate-600">
              Browser Pixel, Server-to-Server CAPI, consent-enforced attribution, and reconciliation
              (Analytics only — zero ledger charges).
            </p>
          </div>
          <Badge variant="info">TEST MODE • Click-Through Only</Badge>
        </div>

        {data?.migrationPending && (
          <Alert variant="info">
            Migration <code>0008_conversion_tracking.sql</code> is prepared and awaiting explicit
            approval before local DB persistence is enabled.
          </Alert>
        )}
        {error && <Alert variant="error">{error}</Alert>}
        {revealedSecret && (
          <Alert variant="success">
            <strong>Copy CAPI Secret Now (shown once):</strong>{" "}
            <code className="select-all font-mono">{revealedSecret}</code>
          </Alert>
        )}

        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          {[
            { label: "Total Received", val: metrics.totalReceived },
            { label: "Validated", val: metrics.validated },
            { label: "Attributed", val: metrics.attributed },
            { label: "Unattributed", val: metrics.unattributed },
            { label: "CAPI Reconciled", val: metrics.capiReconciled },
            { label: "Rejected", val: metrics.rejected },
          ].map((k) => (
            <Card key={k.label}>
              <CardContent className="pt-4">
                <p className="text-xs text-slate-500">{k.label}</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{k.val}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Browser Pixels ({data?.pixels?.length ?? 0})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleCreatePixel} className="space-y-3">
                <div>
                  <Label htmlFor="pixelName">Pixel name</Label>
                  <Input
                    id="pixelName"
                    value={pixelName}
                    onChange={(e) => setPixelName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="allowedOrigin">Allowed origin</Label>
                  <Input
                    id="allowedOrigin"
                    type="url"
                    value={allowedOrigin}
                    onChange={(e) => setAllowedOrigin(e.target.value)}
                  />
                </div>
                <Button type="submit" disabled={!orgId || data?.migrationPending}>
                  Create Conversion Pixel
                </Button>
              </form>

              <div className="divide-y divide-slate-100 text-xs">
                {(data?.pixels ?? []).map((px: any) => (
                  <div key={px.id} className="py-3 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">{px.name}</p>
                      <p className="font-mono text-slate-500">Pixel ID: {px.id}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleKeyAction({ action: "create", pixelId: px.id })}
                    >
                      Generate CAPI Key
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>CAPI Credentials &amp; Installation (TEST MODE)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="divide-y divide-slate-100">
                {(data?.apiKeys ?? []).map((k: any) => (
                  <div key={k.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-semibold">{k.keyPrefix}...</span>{" "}
                      <Badge variant={k.status === "active" ? "success" : "neutral"}>
                        {k.status}
                      </Badge>
                    </div>
                    {k.status === "active" && (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleKeyAction({ action: "rotate", keyId: k.id })}
                        >
                          Rotate
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => handleKeyAction({ action: "revoke", keyId: k.id })}
                        >
                          Revoke
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="rounded-lg bg-slate-950 text-slate-100 p-3 font-mono text-[11px] overflow-x-auto">
                {`// Browser Pixel (requires verifiable consentToken)
const pixel = new AariseConversionPixel({
  apiBaseUrl: "http://localhost:3000",
  pixelId: "YOUR_PIXEL_ID",
  testMode: true,
});
pixel.consent("granted", VERIFIED_CONSENT_TOKEN);
await pixel.track({ eventId: crypto.randomUUID(), eventName: "signup_completed" });`}
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Recent Conversion Events ({data?.events?.length ?? 0})</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 text-xs">
            {(data?.events ?? []).length === 0 ? (
              <p className="text-slate-500 py-4">No conversion events recorded yet.</p>
            ) : (
              (data?.events ?? []).map((ev: any) => (
                <div key={ev.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-900">{ev.eventName}</span>{" "}
                    <Badge variant="info">{ev.initialSource}</Badge>{" "}
                    {ev.verifiedByCapi && <Badge variant="success">CAPI Reconciled</Badge>}
                    <p className="text-slate-500">
                      Value: {ev.currency} {(Number(ev.valueMinor ?? 0) / 100).toFixed(2)} •{" "}
                      {new Date(ev.ingestedAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <Badge variant={ev.attributionStatus === "attributed" ? "success" : "neutral"}>
                      {ev.attributionStatus}
                    </Badge>
                    <Badge variant="neutral">{ev.validationStatus}</Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

export default function AdvertiserConversionsPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}>
      <AdvertiserConversionsInner />
    </React.Suspense>
  );
}
