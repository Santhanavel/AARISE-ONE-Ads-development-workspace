"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";

interface OrgSummary {
  organizationId: string;
  displayName: string;
  capabilities: string[];
  countryCode: string;
}

interface AdvertiserProfile {
  id: string;
  displayName: string;
  verificationStatus: string;
  rejectionReason: string | null;
}

interface CampaignRow {
  id: string;
  name: string;
  objective: string;
  pricingModel: string;
  currency: string;
  unitPriceMinor: number;
  totalBudgetMinor: number;
  startAt: string;
  endAt: string;
  timezone: string;
  approvalStatus: string;
  fundingStatus: string;
  activationStatus: string;
  emergencyPauseStatus: string;
}

function formatInrMinor(minor: number, currency: string): string {
  return `${currency} ${(minor / 100).toFixed(2)}`;
}

export default function AdvertiserDashboardPage() {
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [staffRoles, setStaffRoles] = React.useState<string[]>([]);
  const [orgs, setOrgs] = React.useState<OrgSummary[]>([]);
  const [selectedOrgId, setSelectedOrgId] = React.useState<string>("");
  const [profile, setProfile] = React.useState<AdvertiserProfile | null>(null);
  const [campaigns, setCampaigns] = React.useState<CampaignRow[]>([]);
  const [loading, setLoading] = React.useState(true);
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
      .then((json) => {
        if (json?.data) {
          setUser(json.data.user);
          setStaffRoles(json.data.staffRoles ?? []);
          const advOrgs = (json.data.organizations ?? []).filter((o: OrgSummary) =>
            o.capabilities.includes("advertiser"),
          );
          setOrgs(advOrgs);
          if (advOrgs[0]) setSelectedOrgId(advOrgs[0].organizationId);
        }
        setLoading(false);
      });
  }, [router]);

  async function loadOrgData(orgId: string) {
    if (!orgId) return;
    setError(null);
    const [profRes, campRes] = await Promise.all([
      fetch(`/api/v1/organizations/${orgId}/advertiser-profile`),
      fetch(`/api/v1/organizations/${orgId}/campaigns`),
    ]);
    if (profRes.ok) {
      const p = await profRes.json();
      setProfile(p.data.profile ?? null);
    }
    if (campRes.ok) {
      const c = await campRes.json();
      setCampaigns(c.data.campaigns ?? []);
    } else {
      const e = await campRes.json();
      setError(e?.error?.message ?? "Failed to load campaigns");
    }
  }

  React.useEffect(() => {
    if (selectedOrgId) {
      loadOrgData(selectedOrgId);
    }
  }, [selectedOrgId]);

  async function handleCampaignAction(campaignId: string, action: "submit" | "duplicate" | "archive" | "pause") {
    const res = await fetch(
      `/api/v1/organizations/${selectedOrgId}/campaigns/${campaignId}/${action}`,
      { method: "POST" },
    );
    if (res.ok) {
      await loadOrgData(selectedOrgId);
    }
  }

  const pendingCount = campaigns.filter((c) =>
    ["submitted", "under_review"].includes(c.approvalStatus),
  ).length;
  const rejectedCount = campaigns.filter((c) =>
    ["rejected", "changes_required"].includes(c.approvalStatus),
  ).length;
  const totalConfiguredBudget = campaigns.reduce((acc, c) => acc + c.totalBudgetMinor, 0);

  return (
    <AppShell user={user} staffRoles={staffRoles}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Advertiser Dashboard</h1>
            <p className="text-sm text-slate-600">
              Manage verification, campaigns, budgets, and creatives.
            </p>
          </div>
          {orgs.length > 0 && (
            <div className="flex items-center gap-3">
              <select
                value={selectedOrgId}
                onChange={(e) => setSelectedOrgId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {orgs.map((o) => (
                  <option key={o.organizationId} value={o.organizationId}>
                    {o.displayName} ({o.countryCode})
                  </option>
                ))}
              </select>
              <Button asChild>
                <Link href={`/advertiser/campaigns/new?orgId=${selectedOrgId}`}>
                  New Campaign
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href={`/advertiser/creatives?orgId=${selectedOrgId}`}>Creatives</Link>
              </Button>
            </div>
          )}
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        {!loading && orgs.length === 0 ? (
          <Alert variant="info">
            No organization with Advertiser capability found.{" "}
            <Link href="/organizations" className="font-semibold underline">
              Create an Advertiser organization
            </Link>{" "}
            to get started.
          </Alert>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Verification Status</p>
                  <div className="mt-2 flex items-center justify-between">
                    <Badge
                      variant={
                        profile?.verificationStatus === "approved"
                          ? "success"
                          : profile?.verificationStatus === "rejected"
                            ? "danger"
                            : "warning"
                      }
                    >
                      {profile ? profile.verificationStatus : "not_started"}
                    </Badge>
                    <Link
                      href={`/advertiser/onboarding?orgId=${selectedOrgId}`}
                      className="text-xs text-brand-600 hover:underline"
                    >
                      Manage
                    </Link>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Total Campaigns</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{campaigns.length}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {pendingCount} pending • {rejectedCount} action needed
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Configured Budgets</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">
                    {formatInrMinor(totalConfiguredBudget, "INR")}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">No live charges in Phase 2</p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Delivery &amp; Spend</p>
                  <p className="mt-1 text-sm font-medium text-slate-700">Not Yet Available</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Impressions, clicks &amp; spend activate in Phases 4 &amp; 6.
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Campaigns</CardTitle>
              </CardHeader>
              <CardContent>
                {campaigns.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No campaigns configured yet. Create your first CPC, CPM, or Fixed Placement
                    campaign.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {campaigns.map((c) => (
                      <div
                        key={c.id}
                        className="py-4 flex flex-wrap items-center justify-between gap-4"
                      >
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-slate-900">{c.name}</span>
                            <Badge variant="info">{c.pricingModel.toUpperCase()}</Badge>
                            <Badge
                              variant={
                                c.approvalStatus === "approved"
                                  ? "success"
                                  : c.approvalStatus === "rejected"
                                    ? "danger"
                                    : "warning"
                              }
                            >
                              Approval: {c.approvalStatus}
                            </Badge>
                            <Badge variant="neutral">Funding: {c.fundingStatus}</Badge>
                            <Badge variant="neutral">Activation: {c.activationStatus}</Badge>
                          </div>
                          <p className="text-xs text-slate-500 mt-1">
                            Budget: {formatInrMinor(c.totalBudgetMinor, c.currency)} • Rate:{" "}
                            {formatInrMinor(c.unitPriceMinor, c.currency)} • TZ: {c.timezone}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {["draft", "changes_required", "rejected"].includes(
                            c.approvalStatus,
                          ) && (
                            <Button
                              size="sm"
                              onClick={() => handleCampaignAction(c.id, "submit")}
                            >
                              Submit for Review
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleCampaignAction(c.id, "duplicate")}
                          >
                            Duplicate
                          </Button>
                          {c.activationStatus !== "archived" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleCampaignAction(c.id, "archive")}
                            >
                              Archive
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}
