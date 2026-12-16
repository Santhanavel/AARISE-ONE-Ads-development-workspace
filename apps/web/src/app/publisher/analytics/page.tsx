"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function PublisherAnalyticsPage() {
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [orgs, setOrgs] = React.useState<
    Array<{ organizationId: string; displayName: string; publisherOwnershipType?: string }>
  >([]);
  const [orgId, setOrgId] = React.useState("");
  const [data, setData] = React.useState<any>(null);

  React.useEffect(() => {
    fetch("/api/v1/auth/me")
      .then((r) => {
        if (r.status === 401) {
          router.push("/login");
          return null;
        }
        return r.json();
      })
      .then((j) => {
        setUser(j?.data?.user ?? null);
        const pub = (j?.data?.organizations ?? []).filter((o: any) =>
          o.capabilities.includes("publisher"),
        );
        setOrgs(pub);
        if (pub[0]) setOrgId(pub[0].organizationId);
      });
  }, [router]);

  React.useEffect(() => {
    if (!orgId) return;
    fetch(`/api/v1/organizations/${orgId}/analytics?scope=publisher`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setData(j?.data ?? null));
  }, [orgId]);

  const currentOrg = orgs.find((o) => o.organizationId === orgId);

  return (
    <AppShell user={user} portalMode="publisher">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-slate-900">Publisher Analytics &amp; Earnings</h1>
              {currentOrg && (
                <Badge
                  variant={currentOrg.publisherOwnershipType === "first_party" ? "info" : "neutral"}
                >
                  {currentOrg.publisherOwnershipType === "first_party"
                    ? "AARISE ONE First-Party Publisher"
                    : "Third-Party Publisher"}
                </Badge>
              )}
            </div>
            <p className="text-sm text-slate-600">
              Server-persisted delivery, impression, click, and sandbox earnings metrics (TZ: UTC).
            </p>
          </div>
          {orgs.length > 0 && (
            <select
              value={orgId}
              onChange={(e) => setOrgId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {orgs.map((o) => (
                <option key={o.organizationId} value={o.organizationId}>
                  {o.displayName}
                </option>
              ))}
            </select>
          )}
        </div>

        {data && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Deliveries</p>
                  <p className="mt-1 text-2xl font-bold">{data.totals?.totalDeliveries ?? 0}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Impressions</p>
                  <p className="mt-1 text-2xl font-bold">{data.totals?.totalImpressions ?? 0}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Clicks</p>
                  <p className="mt-1 text-2xl font-bold">{data.totals?.totalClicks ?? 0}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Payable Earnings</p>
                  <p className="mt-1 text-2xl font-bold">
                    INR {((data.totalEarningsMinor ?? 0) / 100).toFixed(2)}
                  </p>
                  <Badge variant="info">Test Events: {data.totals?.testModeEvents ?? 0}</Badge>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>By Ad Unit</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {(data.byAdUnit ?? []).map((u: any) => (
                  <div key={u.adUnitId} className="flex items-center justify-between py-2 border-b border-slate-100">
                    <span className="font-semibold">{u.adUnitName} ({u.placementType})</span>
                    <span>
                      {u.deliveries} deliv • {u.impressions} impr • <strong>{u.clicks} clicks</strong>
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </AppShell>
  );
}
