"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PROHIBITED_PLACEMENT_CONTEXTS } from "@aarise/contracts";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";

export default function AdminIwinInventoryPage() {
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [staffRoles, setStaffRoles] = React.useState<string[]>([]);
  const [publishers, setPublishers] = React.useState<any[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);
  const [busyUnitId, setBusyUnitId] = React.useState<string | null>(null);

  const loadInventory = React.useCallback(async () => {
    const r = await fetch("/api/v1/admin/publishers");
    const j = await r.json();
    if (j?.data) {
      setPublishers(j.data.publishers ?? []);
      setError(null);
    } else {
      setError(j?.error?.message ?? "Failed to load IWin inventory");
    }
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
      .then((j) => {
        setUser(j?.data?.user ?? null);
        setStaffRoles(j?.data?.staffRoles ?? []);
      });

    void loadInventory();
  }, [loadInventory, router]);

  async function toggleUnitActive(unitId: string, nextActive: boolean) {
    setBusyUnitId(unitId);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/v1/admin/inventory/ad-units/${unitId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: nextActive }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Failed to update placement status");
        return;
      }
      setStatusMsg(`Placement ${nextActive ? "activated" : "paused"} successfully.`);
      await loadInventory();
    } catch {
      setError("Network error while updating placement");
    } finally {
      setBusyUnitId(null);
    }
  }

  const firstPartyInventory = publishers.filter(
    (item) => item.organization?.publisherOwnershipType === "first_party",
  );
  const legacyThirdPartyCount = publishers.length - firstPartyInventory.length;

  return (
    <AppShell user={user} staffRoles={staffRoles} portalMode="admin">
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              IWin First-Party Inventory Management
            </h1>
            <p className="text-sm text-slate-600">
              Internal Super Admin console for IWin placements, supported formats, allowed contexts,
              and active status. Third-party publisher onboarding is deferred.
            </p>
          </div>
          <Badge variant="info">IWin First-Party Only</Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">IWin Context &amp; Safety Guardrails</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 space-y-1">
              <p className="font-semibold text-emerald-900">Permitted IWin Contexts</p>
              <p className="text-emerald-800">
                <code>student_dashboard</code>, <code>student_resources</code>,{" "}
                <code>institute_dashboard</code>, <code>institute_resources</code>,{" "}
                <code>general</code>
              </p>
            </div>
            <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-3 space-y-1">
              <p className="font-semibold text-rose-900">Prohibited IWin Zones (Server-Blocked)</p>
              <p className="text-rose-800">
                {PROHIBITED_PLACEMENT_CONTEXTS.map((z) => (
                  <code key={z} className="mr-2">
                    {z}
                  </code>
                ))}
              </p>
            </div>
          </CardContent>
        </Card>

        {error && <Alert variant="error">{error}</Alert>}
        {statusMsg && <Alert variant="success">{statusMsg}</Alert>}

        {firstPartyInventory.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-slate-500">
              No IWin first-party inventory records found yet. Seed local IWin inventory or provision
              a first-party IWin organization internally.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {firstPartyInventory.map((item) => {
              const org = item.organization;
              return (
                <Card key={org.id}>
                  <CardHeader>
                    <CardTitle className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/admin/organizations/${org.id}`}
                          className="text-brand-600 hover:underline"
                        >
                          {org.displayName}
                        </Link>
                        <Badge variant="info">AARISE ONE First-Party Inventory</Badge>
                      </div>
                      <span className="text-xs font-normal text-slate-500">
                        {item.totalAdUnits} placements • {item.totalDeliveries} deliv •{" "}
                        {item.totalImpressions} impr • {item.totalClicks} clicks
                      </span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4 text-xs">
                    {item.properties.length === 0 ? (
                      <p className="text-slate-500">No IWin properties configured yet.</p>
                    ) : (
                      item.properties.map((p: any) => (
                        <div
                          key={p.id}
                          className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/50"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-semibold text-sm text-slate-900">
                                {p.displayName}
                              </span>{" "}
                              <span className="text-slate-500">
                                ({p.propertyType} • {p.domainOrPackage} • context: {p.audienceContext})
                              </span>
                              <p className="text-slate-500 mt-0.5">
                                Approved Placements: {p.approvedAdUnitCount}/{p.adUnitCount} •{" "}
                                {p.deliveries} deliv • {p.impressions} impr • {p.clicks} clicks
                              </p>
                            </div>
                            <div className="flex gap-1.5">
                              <Badge
                                variant={
                                  p.ownershipVerificationStatus === "verified" ? "success" : "warning"
                                }
                              >
                                Verify: {p.ownershipVerificationStatus}
                              </Badge>
                              <Badge variant={p.approvalStatus === "approved" ? "success" : "warning"}>
                                Approval: {p.approvalStatus}
                              </Badge>
                            </div>
                          </div>

                          {Array.isArray(p.adUnits) && p.adUnits.length > 0 && (
                            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                              {p.adUnits.map((u: any) => (
                                <div
                                  key={u.id}
                                  className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-3"
                                >
                                  <div>
                                    <p className="font-semibold text-slate-900">
                                      {u.name}{" "}
                                      <span className="font-normal text-slate-500">
                                        ({u.placementType} •{" "}
                                        {u.isResponsive ? "Responsive" : `${u.width}×${u.height}`})
                                      </span>
                                    </p>
                                    <p className="text-slate-500">
                                      Formats: {(u.supportedFormats ?? []).join(", ")} • Label:{" "}
                                      {u.label} • Test Mode:{" "}
                                      {u.testModeEnabled ? "Enabled" : "Disabled"}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <Badge variant={u.approvalStatus === "approved" ? "success" : "warning"}>
                                      {u.approvalStatus}
                                    </Badge>
                                    <Badge variant={u.isActive ? "success" : "neutral"}>
                                      {u.isActive ? "Active" : "Inactive"}
                                    </Badge>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      disabled={busyUnitId === u.id}
                                      onClick={() => toggleUnitActive(u.id, !u.isActive)}
                                    >
                                      {u.isActive ? "Deactivate" : "Activate"}
                                    </Button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {legacyThirdPartyCount > 0 && (
          <p className="text-xs text-slate-500">
            Note: {legacyThirdPartyCount} historical/local test third-party record(s) exist in the
            database and remain preserved in read-only storage while third-party publisher onboarding
            is deferred.
          </p>
        )}
      </div>
    </AppShell>
  );
}
