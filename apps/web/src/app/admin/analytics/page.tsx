"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";

export default function AdminAnalyticsPage() {
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [staffRoles, setStaffRoles] = React.useState<string[]>([]);
  const [data, setData] = React.useState<any>(null);
  const [error, setError] = React.useState<string | null>(null);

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
        setStaffRoles(j?.data?.staffRoles ?? []);
      });

    fetch("/api/v1/admin/analytics")
      .then((r) => r.json())
      .then((j) => {
        if (j?.data) setData(j.data);
        else setError(j?.error?.message ?? "Failed to load platform analytics");
      });
  }, [router]);

  return (
    <AppShell user={user} staffRoles={staffRoles} portalMode="admin">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Platform Analytics</h1>
          <p className="text-sm text-slate-600">
            Database-backed network delivery, engagement, and revenue metrics (TZ: UTC).
          </p>
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        {data && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Network Scale</CardTitle>
              </CardHeader>
              <CardContent className="text-sm space-y-1">
                <p>Organizations: {data.organizations?.total ?? 0}</p>
                <p>Campaigns: {data.campaigns?.total ?? 0}</p>
                <p>Ad Decisions: {data.delivery?.totalRequests ?? 0}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Events &amp; IVT</CardTitle>
              </CardHeader>
              <CardContent className="text-sm space-y-1">
                <p>Valid Impressions: {data.events?.validImpressions ?? 0}</p>
                <p>Valid Clicks: {data.events?.validClicks ?? 0}</p>
                <p>IVT / Rejected: {data.events?.rejectedOrSuspect ?? 0}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Sandbox Finance</CardTitle>
              </CardHeader>
              <CardContent className="text-sm space-y-1">
                <Badge variant="info">Sandbox Data: {String(data.sandboxData ?? true)}</Badge>
                <p className="pt-1">
                  Platform Revenue: INR {((data.finance?.platformRevenueMinor ?? 0) / 100).toFixed(2)}
                </p>
                <p>
                  Publisher Earnings: INR {((data.finance?.publisherEarningsMinor ?? 0) / 100).toFixed(2)}
                </p>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </AppShell>
  );
}
