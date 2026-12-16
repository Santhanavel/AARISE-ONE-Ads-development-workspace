"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function AdvertiserAnalyticsPage() {
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [orgs, setOrgs] = React.useState<Array<{ organizationId: string; displayName: string }>>([]);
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
        const adv = (j?.data?.organizations ?? []).filter((o: any) =>
          o.capabilities.includes("advertiser"),
        );
        setOrgs(adv);
        if (adv[0]) setOrgId(adv[0].organizationId);
      });
  }, [router]);

  React.useEffect(() => {
    if (!orgId) return;
    fetch(`/api/v1/organizations/${orgId}/analytics?scope=advertiser`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setData(j?.data ?? null));
  }, [orgId]);

  return (
    <AppShell user={user} portalMode="advertiser">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Advertiser Analytics</h1>
            <p className="text-sm text-slate-600">
              Database-backed campaign and creative performance (TZ: UTC).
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
                  <p className="mt-1 text-2xl font-bold">{data.totals?.validImpressions ?? 0}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Accepted Clicks</p>
                  <p className="mt-1 text-2xl font-bold">{data.totals?.validClicks ?? 0}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Event Mode</p>
                  <Badge variant="info" className="mt-2">
                    Test: {data.totals?.testModeEvents ?? 0} (Non-Billable)
                  </Badge>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Campaign Breakdown</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {(data.campaigns ?? []).map((c: any) => (
                  <div key={c.campaignId} className="flex items-center justify-between py-2 border-b border-slate-100">
                    <span className="font-semibold">{c.campaignName} ({c.pricingModel})</span>
                    <span>
                      {c.deliveries} deliv • {c.validImpressions} impr • {c.validClicks} clicks • Spend: INR{" "}
                      {(c.spendMinor / 100).toFixed(2)}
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
