"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";

export default function AdminPublishersPage() {
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [staffRoles, setStaffRoles] = React.useState<string[]>([]);
  const [publishers, setPublishers] = React.useState<any[]>([]);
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

    fetch("/api/v1/admin/publishers")
      .then((r) => r.json())
      .then((j) => {
        if (j?.data) setPublishers(j.data.publishers ?? []);
        else setError(j?.error?.message ?? "Failed to load publishers");
      });
  }, [router]);

  return (
    <AppShell user={user} staffRoles={staffRoles} portalMode="admin">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Publisher Network &amp; Properties</h1>
          <p className="text-sm text-slate-600">
            Unified directory of first-party (AARISE ONE) and third-party publisher organizations.
          </p>
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        <div className="space-y-4">
          {publishers.map((item) => {
            const org = item.organization;
            const isFirstParty = org.publisherOwnershipType === "first_party";
            return (
              <Card key={org.id}>
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Link href={`/admin/organizations/${org.id}`} className="text-brand-600 hover:underline">
                        {org.displayName}
                      </Link>
                      <Badge variant={isFirstParty ? "info" : "neutral"}>
                        {isFirstParty ? "AARISE ONE First-Party Publisher" : "Third-Party Publisher"}
                      </Badge>
                    </div>
                    <span className="text-xs font-normal text-slate-500">
                      {item.totalAdUnits} ad units • {item.totalDeliveries} deliv •{" "}
                      {item.totalImpressions} impr • {item.totalClicks} clicks
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  {item.properties.length === 0 ? (
                    <p className="text-slate-500">No properties registered yet.</p>
                  ) : (
                    item.properties.map((p: any) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2 border-b border-slate-100"
                      >
                        <div>
                          <span className="font-semibold text-slate-900">{p.displayName}</span>{" "}
                          <span className="text-slate-500">
                            ({p.propertyType} • {p.domainOrPackage} • {p.audienceContext})
                          </span>
                          <p className="text-slate-500">
                            Ad Units: {p.approvedAdUnitCount}/{p.adUnitCount} approved •{" "}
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
                    ))
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
