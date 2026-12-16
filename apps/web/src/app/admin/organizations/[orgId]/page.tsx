"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";

export default function AdminOrganizationDetailPage() {
  const params = useParams<{ orgId: string }>();
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [staffRoles, setStaffRoles] = React.useState<string[]>([]);
  const [detail, setDetail] = React.useState<any>(null);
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

    if (params.orgId) {
      fetch(`/api/v1/admin/organizations/${params.orgId}`)
        .then((r) => r.json())
        .then((j) => {
          if (j?.data) setDetail(j.data);
          else setError(j?.error?.message ?? "Unable to load organization details");
        });
    }
  }, [params.orgId, router]);

  return (
    <AppShell user={user} staffRoles={staffRoles} portalMode="admin">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <Link href="/admin/organizations" className="text-xs text-brand-600 hover:underline">
              &larr; Back to Organizations
            </Link>
            <h1 className="text-2xl font-bold text-slate-900 mt-1">
              {detail?.organization?.displayName ?? "Organization Detail"}
            </h1>
            {detail?.organization && (
              <p className="text-xs font-mono text-slate-500">{detail.organization.id}</p>
            )}
          </div>
          {detail?.organization && (
            <div className="flex gap-2">
              <Badge variant={detail.organization.status === "active" ? "success" : "danger"}>
                {detail.organization.status}
              </Badge>
              {detail.organization.capabilities.includes("publisher") && (
                <Badge
                  variant={
                    detail.organization.publisherOwnershipType === "first_party" ? "info" : "neutral"
                  }
                >
                  {detail.organization.publisherOwnershipType === "first_party"
                    ? "AARISE ONE First-Party Publisher"
                    : "Third-Party Publisher"}
                </Badge>
              )}
            </div>
          )}
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        {detail && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Members ({detail.members.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {detail.members.map((m: any) => (
                  <div key={m.id} className="flex items-center justify-between py-1 border-b border-slate-100">
                    <span>
                      <strong>{m.fullName}</strong> ({m.email})
                    </span>
                    <Badge variant="neutral">{m.roleKey}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Sandbox Finance</CardTitle>
              </CardHeader>
              <CardContent className="text-xs space-y-1.5">
                <p>
                  Wallet Available: INR {((detail.wallet?.availableMinor ?? 0) / 100).toFixed(2)}
                </p>
                <p>
                  Wallet Reserved: INR {((detail.wallet?.reservedMinor ?? 0) / 100).toFixed(2)}
                </p>
                <p>
                  Publisher Earnings: INR {(detail.earningsTotalMinor / 100).toFixed(2)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Campaigns ({detail.campaigns.length}) &amp; Creatives ({detail.creatives.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {detail.campaigns.length === 0 ? (
                  <p className="text-slate-500">No campaigns.</p>
                ) : (
                  detail.campaigns.map((c: any) => (
                    <div key={c.id} className="flex items-center justify-between py-1 border-b border-slate-100">
                      <span className="font-medium">{c.name} ({c.pricingModel})</span>
                      <div className="flex gap-1">
                        <Badge variant={c.approvalStatus === "approved" ? "success" : "warning"}>
                          {c.approvalStatus}
                        </Badge>
                        <Badge variant="neutral">{c.fundingStatus}</Badge>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Properties ({detail.properties.length}) &amp; Ad Units ({detail.adUnits.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {detail.properties.length === 0 ? (
                  <p className="text-slate-500">No properties.</p>
                ) : (
                  detail.properties.map((p: any) => (
                    <div key={p.id} className="flex items-center justify-between py-1 border-b border-slate-100">
                      <span>
                        <strong>{p.displayName}</strong> ({p.domainOrPackage})
                      </span>
                      <div className="flex gap-1">
                        <Badge variant={p.ownershipVerificationStatus === "verified" ? "success" : "warning"}>
                          {p.ownershipVerificationStatus}
                        </Badge>
                        <Badge variant={p.approvalStatus === "approved" ? "success" : "warning"}>
                          {p.approvalStatus}
                        </Badge>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Recent Audit History</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                {detail.auditLogs.length === 0 ? (
                  <p className="text-slate-500">No audit entries recorded.</p>
                ) : (
                  detail.auditLogs.map((a: any) => (
                    <div key={a.id} className="flex items-center justify-between py-1 border-b border-slate-100">
                      <span className="font-mono">{a.action}</span>
                      <span className="text-slate-500">{new Date(a.createdAt).toISOString()}</span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </AppShell>
  );
}
