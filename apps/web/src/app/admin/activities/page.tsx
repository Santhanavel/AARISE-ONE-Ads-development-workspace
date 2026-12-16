"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";

export default function AdminActivitiesPage() {
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [staffRoles, setStaffRoles] = React.useState<string[]>([]);
  const [data, setData] = React.useState<{ decisions: any[]; events: any[] } | null>(null);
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

    fetch("/api/v1/admin/activities")
      .then((r) => r.json())
      .then((j) => {
        if (j?.data) setData(j.data);
        else setError(j?.error?.message ?? "Failed to load activity monitor");
      });
  }, [router]);

  return (
    <AppShell user={user} staffRoles={staffRoles} portalMode="admin">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Delivery &amp; Event Activity Monitor</h1>
          <p className="text-sm text-slate-600">
            Real-time database-backed delivery decisions and measurement events (UTC).
          </p>
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        {data && (
          <div className="grid grid-cols-1 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Recent Delivery Decisions ({data.decisions.length})</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 uppercase">
                      <th className="py-2 pr-3">Time (UTC)</th>
                      <th className="py-2 pr-3">Decision</th>
                      <th className="py-2 pr-3">Publisher / Property / Unit</th>
                      <th className="py-2 pr-3">Campaign / Creative</th>
                      <th className="py-2">Mode</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.decisions.map((d) => (
                      <tr key={d.deliveryId}>
                        <td className="py-2 pr-3 text-slate-500">
                          {new Date(d.createdAt).toISOString()}
                        </td>
                        <td className="py-2 pr-3">
                          <Badge variant={d.decision === "filled" ? "success" : "warning"}>
                            {d.decision} ({d.reasonCode})
                          </Badge>
                        </td>
                        <td className="py-2 pr-3">
                          {d.publisherName} / {d.propertyName} / {d.adUnitName}
                        </td>
                        <td className="py-2 pr-3">
                          {d.campaignName ?? "-"} {d.creativeName ? `(${d.creativeName})` : ""}
                        </td>
                        <td className="py-2">
                          <Badge variant={d.isTest ? "info" : "neutral"}>
                            {d.isTest ? "Test" : "Prod"}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Recent Measurement Events ({data.events.length})</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 uppercase">
                      <th className="py-2 pr-3">Received (UTC)</th>
                      <th className="py-2 pr-3">Event Type</th>
                      <th className="py-2 pr-3">Publisher / Unit</th>
                      <th className="py-2 pr-3">Campaign / Creative</th>
                      <th className="py-2">State / Mode</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.events.map((e) => (
                      <tr key={e.id}>
                        <td className="py-2 pr-3 text-slate-500">
                          {new Date(e.receivedAt).toISOString()}
                        </td>
                        <td className="py-2 pr-3 font-semibold">{e.eventType}</td>
                        <td className="py-2 pr-3">
                          {e.publisherName} / {e.adUnitName}
                        </td>
                        <td className="py-2 pr-3">
                          {e.campaignName ?? "-"} {e.creativeName ? `(${e.creativeName})` : ""}
                        </td>
                        <td className="py-2 space-x-1">
                          <Badge variant={e.ivtStatus === "clean" ? "success" : "warning"}>
                            {e.processingState} / {e.ivtStatus}
                          </Badge>
                          <Badge variant={e.isTest ? "info" : "neutral"}>
                            {e.isTest ? "Test (Non-Billable)" : "Billable"}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </AppShell>
  );
}
