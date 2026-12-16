"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye } from "lucide-react";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { CreativePreview } from "@/components/ui/creative-preview";
import { PreviewModal } from "@/components/ui/modal";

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
  const [creativesList, setCreativesList] = React.useState<any[]>([]);
  const [previewCampaign, setPreviewCampaign] = React.useState<{ campaign: CampaignRow; creative: any } | null>(null);
  const [wallet, setWallet] = React.useState<{
    availableMinor: number;
    reservedMinor: number;
    spentMinor: number;
    currency: string;
  } | null>(null);
  const [analytics, setAnalytics] = React.useState<{
    totals: {
      totalDeliveries: number;
      validImpressions: number;
      validClicks: number;
      testModeEvents: number;
      billableEvents: number;
      latestEventAt: string | null;
    };
    campaigns: Array<{
      campaignId: string;
      campaignName: string;
      pricingModel: string;
      deliveries: number;
      validImpressions: number;
      validClicks: number;
      testModeEvents: number;
      spendMinor: number;
      ctrPercent: number;
    }>;
    creatives: Array<{
      creativeId: string;
      creativeName: string;
      campaignName: string;
      format: string;
      validImpressions: number;
      validClicks: number;
      testModeEvents: number;
    }>;
  } | null>(null);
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
    const [profRes, campRes, walletRes, anRes, crRes] = await Promise.all([
      fetch(`/api/v1/organizations/${orgId}/advertiser-profile`),
      fetch(`/api/v1/organizations/${orgId}/campaigns`),
      fetch(`/api/v1/organizations/${orgId}/finance/wallet`),
      fetch(`/api/v1/organizations/${orgId}/analytics?scope=advertiser`),
      fetch(`/api/v1/organizations/${orgId}/creatives`),
    ]);
    if (profRes.ok) {
      const p = await profRes.json();
      setProfile(p.data.profile ?? null);
    }
    if (walletRes.ok) {
      const w = await walletRes.json();
      setWallet(w.data.wallet ?? null);
    }
    if (anRes.ok) {
      const a = await anRes.json();
      setAnalytics(a.data ?? null);
    }
    if (crRes.ok) {
      const crj = await crRes.json();
      setCreativesList(crj.data.creatives ?? []);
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

  async function handleSandboxDeposit() {
    if (!selectedOrgId) return;
    await fetch(`/api/v1/organizations/${selectedOrgId}/finance/sandbox-deposit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amountMinor: 100_000,
        idempotencyKey: `ui-deposit-${Date.now()}`,
      }),
    });
    await loadOrgData(selectedOrgId);
  }

  async function handleReserveBudget(campaignId: string, amountMinor: number) {
    if (!selectedOrgId) return;
    const res = await fetch(
      `/api/v1/organizations/${selectedOrgId}/campaigns/${campaignId}/reserve-budget`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountMinor,
          idempotencyKey: `ui-reserve-${campaignId}-${Date.now()}`,
        }),
      },
    );
    if (!res.ok) {
      const e = await res.json();
      setError(e?.error?.message ?? "Failed to reserve sandbox budget");
    }
    await loadOrgData(selectedOrgId);
  }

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

        {loading ? (
          <p className="text-sm text-slate-500">Loading advertiser workspace...</p>
        ) : orgs.length === 0 ? (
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
                  <p className="text-xs text-slate-500 uppercase">Sandbox Wallet (INR)</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    Avail: {formatInrMinor(wallet?.availableMinor ?? 0, "INR")}
                  </p>
                  <p className="text-xs text-slate-500">
                    Reserved: {formatInrMinor(wallet?.reservedMinor ?? 0, "INR")}
                  </p>
                  <Button size="sm" variant="outline" className="mt-2" onClick={handleSandboxDeposit}>
                    + INR 1,000 Sandbox
                  </Button>
                </CardContent>
              </Card>
            </div>

            {analytics && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      <span>Campaign Performance (UTC)</span>
                      <Badge variant={analytics.totals.testModeEvents > 0 ? "info" : "neutral"}>
                        Test Events: {analytics.totals.testModeEvents} (Non-Billable)
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    <p className="text-slate-600">
                      Total: <strong>{analytics.totals.totalDeliveries}</strong> deliveries •{" "}
                      <strong>{analytics.totals.validImpressions}</strong> qualified impressions •{" "}
                      <strong>{analytics.totals.validClicks}</strong> accepted clicks • Billable:{" "}
                      {analytics.totals.billableEvents}
                    </p>
                    <p className="text-slate-500">
                      Latest Event:{" "}
                      {analytics.totals.latestEventAt
                        ? new Date(analytics.totals.latestEventAt).toISOString()
                        : "None yet"}
                    </p>
                    <div className="pt-2 border-t border-slate-100 space-y-1.5">
                      {analytics.campaigns.map((c) => (
                        <div key={c.campaignId} className="flex items-center justify-between py-1">
                          <span className="font-medium text-slate-900">
                            {c.campaignName} ({c.pricingModel.toUpperCase()})
                          </span>
                          <span className="text-slate-600">
                            {c.deliveries} deliv • {c.validImpressions} impr •{" "}
                            <strong>{c.validClicks} clicks</strong> • Spend:{" "}
                            {formatInrMinor(c.spendMinor, "INR")}
                          </span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Creative Performance</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    {analytics.creatives.length === 0 ? (
                      <p className="text-slate-500">No creatives created yet.</p>
                    ) : (
                      analytics.creatives.map((cr) => (
                        <div
                          key={cr.creativeId}
                          className="flex items-center justify-between py-1.5 border-b border-slate-100"
                        >
                          <div>
                            <p className="font-semibold text-slate-900">{cr.creativeName}</p>
                            <p className="text-slate-500">
                              {cr.campaignName} • {cr.format}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-semibold text-slate-900">
                              {cr.validClicks} clicks / {cr.validImpressions} impr
                            </p>
                            <p className="text-slate-500">Test events: {cr.testModeEvents}</p>
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </div>
            )}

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
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {campaigns.map((c) => {
                      const cr = creativesList.find((x) => x.campaignId === c.id);
                      const assetUrl =
                        cr?.approvalStatus === "approved" && cr?.latestVersion?.assetId
                          ? `/api/v1/public/assets/${cr.latestVersion.assetId}`
                          : cr?.latestVersion?.assetId && selectedOrgId
                            ? `/api/v1/organizations/${selectedOrgId}/assets/${cr.latestVersion.assetId}`
                            : null;
                      const campAnalytics = analytics?.campaigns.find((x) => x.campaignId === c.id);
                      const spendPct =
                        c.totalBudgetMinor > 0
                          ? Math.min(100, Math.round(((campAnalytics?.spendMinor ?? 0) / c.totalBudgetMinor) * 100))
                          : 0;
                      return (
                        <div
                          key={c.id}
                          className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-3 bg-white"
                        >
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <span className="font-semibold text-slate-900 block truncate">{c.name}</span>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  {c.pricingModel.toUpperCase()} • {formatInrMinor(c.totalBudgetMinor, c.currency)} •{" "}
                                  {c.timezone}
                                </p>
                              </div>
                              <Badge
                                variant={
                                  c.approvalStatus === "approved"
                                    ? "success"
                                    : c.approvalStatus === "rejected"
                                      ? "danger"
                                      : "warning"
                                }
                              >
                                {c.approvalStatus}
                              </Badge>
                            </div>

                            {cr && (
                              <CreativePreview
                                format={cr.format}
                                assetUrl={assetUrl}
                                headline={cr.latestVersion?.headline ?? cr.name}
                                compact
                              />
                            )}

                            <div className="space-y-1">
                              <div className="flex justify-between text-[11px] text-slate-500">
                                <span>Budget Utilization</span>
                                <span>{spendPct}% ({formatInrMinor(campAnalytics?.spendMinor ?? 0, c.currency)})</span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                <div className="h-full bg-brand-600 rounded-full" style={{ width: `${spendPct}%` }} />
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 flex-wrap">
                              <Badge variant="neutral">Funding: {c.fundingStatus}</Badge>
                              <Badge variant="neutral">Active: {c.activationStatus}</Badge>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-slate-100">
                            {cr && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setPreviewCampaign({ campaign: c, creative: { ...cr, assetUrl } })}
                              >
                                <Eye className="h-3.5 w-3.5" /> Preview
                              </Button>
                            )}
                            {["draft", "changes_required", "rejected"].includes(c.approvalStatus) && (
                              <Button size="sm" onClick={() => handleCampaignAction(c.id, "submit")}>
                                Submit
                              </Button>
                            )}
                            {c.approvalStatus === "approved" &&
                              c.fundingStatus !== "funded" &&
                              c.fundingStatus !== "sandbox_funded" && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => handleReserveBudget(c.id, c.totalBudgetMinor)}
                                >
                                  Fund (Sandbox)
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
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
        <PreviewModal
          open={Boolean(previewCampaign)}
          onClose={() => setPreviewCampaign(null)}
          title={previewCampaign?.campaign.name ?? "Campaign Creative Preview"}
          subtitle={`${previewCampaign?.creative?.format ?? ""} • ${previewCampaign?.campaign.pricingModel.toUpperCase() ?? ""}`}
        >
          {previewCampaign && (
            <CreativePreview
              format={previewCampaign.creative.format}
              assetUrl={previewCampaign.creative.assetUrl}
              headline={previewCampaign.creative.latestVersion?.headline ?? previewCampaign.creative.name}
              body={previewCampaign.creative.latestVersion?.body}
              ctaText={previewCampaign.creative.latestVersion?.ctaText}
              controls
            />
          )}
        </PreviewModal>
      </div>
    </AppShell>
  );
}
