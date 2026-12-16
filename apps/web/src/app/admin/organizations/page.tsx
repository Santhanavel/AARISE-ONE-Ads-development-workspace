"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";

interface AdminOrgRow {
  id: string;
  displayName: string;
  legalName: string;
  countryCode: string;
  status: string;
  capabilities: string[];
  publisherOwnershipType: "first_party" | "third_party";
  ownerEmail: string | null;
  memberCount: number;
  campaignCount: number;
  propertyCount: number;
  verificationStatus: string;
  createdAt: string;
  latestActivityAt: string;
}

export default function AdminOrganizationsPage() {
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [staffRoles, setStaffRoles] = React.useState<string[]>([]);
  const [orgs, setOrgs] = React.useState<AdminOrgRow[]>([]);
  const [filter, setFilter] = React.useState<string>("all");
  const [search, setSearch] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  async function loadAll() {
    const me = await fetch("/api/v1/auth/me");
    if (me.status === 401) {
      router.push("/login");
      return;
    }
    const meJson = await me.json();
    setUser(meJson?.data?.user ?? null);
    setStaffRoles(meJson?.data?.staffRoles ?? []);

    const res = await fetch("/api/v1/admin/organizations");
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to load organizations (MFA required for staff)");
      return;
    }
    setOrgs(json.data.organizations ?? []);
  }

  React.useEffect(() => {
    void loadAll();
  }, []);

  async function toggleStatus(orgId: string, nextStatus: "active" | "suspended") {
    setError(null);
    const res = await fetch(`/api/v1/admin/organizations/${orgId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus, reason: `Admin updated status to ${nextStatus}` }),
    });
    if (!res.ok) {
      const j = await res.json();
      setError(j?.error?.message ?? "Failed to update status");
      return;
    }
    await loadAll();
  }

  const filtered = orgs.filter((o) => {
    const q = search.trim().toLowerCase();
    if (
      q &&
      !o.displayName.toLowerCase().includes(q) &&
      !o.id.toLowerCase().includes(q) &&
      !(o.ownerEmail ?? "").toLowerCase().includes(q)
    ) {
      return false;
    }
    if (filter === "advertisers") return o.capabilities.includes("advertiser");
    if (filter === "publishers") return o.capabilities.includes("publisher");
    if (filter === "first_party")
      return o.capabilities.includes("publisher") && o.publisherOwnershipType === "first_party";
    if (filter === "third_party")
      return o.capabilities.includes("publisher") && o.publisherOwnershipType === "third_party";
    if (filter === "pending") return o.verificationStatus === "submitted" || o.verificationStatus === "draft";
    if (filter === "verified") return o.verificationStatus === "approved";
    if (filter === "suspended") return o.status === "suspended";
    return true;
  });

  return (
    <AppShell user={user} staffRoles={staffRoles} portalMode="admin">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Organizations Directory</h1>
            <p className="text-sm text-slate-600">
              All registered advertiser and publisher organizations (first-party &amp; third-party).
            </p>
          </div>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, ID, or owner email..."
            className="w-72"
          />
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        <div className="flex flex-wrap gap-2">
          {[
            ["all", "All"],
            ["advertisers", "Advertisers"],
            ["publishers", "Publishers"],
            ["first_party", "First-Party (AARISE)"],
            ["third_party", "Third-Party"],
            ["pending", "Pending Verification"],
            ["verified", "Verified"],
            ["suspended", "Suspended"],
          ].map(([key, label]) => (
            <Button
              key={key}
              size="sm"
              variant={filter === key ? "primary" : "outline"}
              onClick={() => setFilter(key ?? "all")}
            >
              {label}
            </Button>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Organizations ({filtered.length})</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2 pr-3">Organization</th>
                  <th className="py-2 pr-3">Type &amp; Ownership</th>
                  <th className="py-2 pr-3">Owner</th>
                  <th className="py-2 pr-3">Verification</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Counts</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((o) => (
                  <tr key={o.id}>
                    <td className="py-2.5 pr-3">
                      <Link
                        href={`/admin/organizations/${o.id}`}
                        className="font-semibold text-brand-600 hover:underline"
                      >
                        {o.displayName}
                      </Link>
                      <p className="font-mono text-[10px] text-slate-400">{o.id}</p>
                    </td>
                    <td className="py-2.5 pr-3 space-x-1">
                      {o.capabilities.map((c) => (
                        <Badge key={c} variant="neutral">
                          {c}
                        </Badge>
                      ))}
                      {o.capabilities.includes("publisher") && (
                        <Badge
                          variant={o.publisherOwnershipType === "first_party" ? "info" : "neutral"}
                        >
                          {o.publisherOwnershipType === "first_party"
                            ? "First-Party"
                            : "Third-Party"}
                        </Badge>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">{o.ownerEmail ?? "-"}</td>
                    <td className="py-2.5 pr-3">
                      <Badge
                        variant={
                          o.verificationStatus === "approved"
                            ? "success"
                            : o.verificationStatus === "rejected"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {o.verificationStatus}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge variant={o.status === "active" ? "success" : "danger"}>
                        {o.status}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">
                      {o.memberCount} mem • {o.campaignCount} camp • {o.propertyCount} prop
                    </td>
                    <td className="py-2.5 flex gap-1.5">
                      <Button size="sm" variant="outline" asChild>
                        <Link href={`/admin/organizations/${o.id}`}>Details</Link>
                      </Button>
                      {o.status === "active" ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => toggleStatus(o.id, "suspended")}
                        >
                          Suspend
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => toggleStatus(o.id, "active")}
                        >
                          Reactivate
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
