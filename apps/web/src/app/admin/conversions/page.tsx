"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";

export default function AdminConversionsPage() {
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [staffRoles, setStaffRoles] = React.useState<string[]>([]);
  const [overview, setOverview] = React.useState<any>(null);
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

    fetch("/api/v1/admin/conversions")
      .then((r) => r.json())
      .then((j) => {
        if (j?.data) setOverview(j.data);
        else setError(j?.error?.message ?? "Access denied");
      });
  }, [router]);

  const summary = overview?.summary ?? {
    totalPixels: 0,
    activeKeys: 0,
    totalEvents: 0,
    attributedEvents: 0,
    capiReconciledEvents: 0,
    duplicateActions: 0,
  };

  return (
    <AppShell user={user} staffRoles={staffRoles} portalMode="admin">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Conversion Tracking &amp; Reconciliation Monitor
            </h1>
            <p className="text-sm text-slate-600">
              Platform-wide Pixel/CAPI ingestion, deduplication, attribution, and reconciliation
              audit trail (secrets never displayed).
            </p>
          </div>
          <Badge variant="info">Super Admin • MFA Protected</Badge>
        </div>

        {overview?.migrationPending && (
          <Alert variant="info">
            Migration <code>0008_conversion_tracking.sql</code> is prepared and awaiting explicit
            approval before local DB persistence is enabled.
          </Alert>
        )}
        {error && <Alert variant="error">{error}</Alert>}

        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          {[
            { label: "Total Pixels", val: summary.totalPixels },
            { label: "Active CAPI Keys", val: summary.activeKeys },
            { label: "Total Events", val: summary.totalEvents },
            { label: "Attributed", val: summary.attributedEvents },
            { label: "CAPI Reconciled", val: summary.capiReconciledEvents },
            { label: "Duplicates Ignored", val: summary.duplicateActions },
          ].map((k) => (
            <Card key={k.label}>
              <CardContent className="pt-4">
                <p className="text-xs text-slate-500">{k.label}</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{k.val}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Reconciliation Audit Logs ({overview?.reconciliationLogs?.length ?? 0})</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 text-xs">
            {(overview?.reconciliationLogs ?? []).length === 0 ? (
              <p className="text-slate-500 py-4">No reconciliation logs recorded yet.</p>
            ) : (
              (overview?.reconciliationLogs ?? []).map((log: any) => (
                <div key={log.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-900">{log.action}</span>{" "}
                    <Badge variant="info">{log.source}</Badge>{" "}
                    <span className="text-slate-500">{log.reasonCode}</span>
                  </div>
                  <span className="text-slate-400">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
