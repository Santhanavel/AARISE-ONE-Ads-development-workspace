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

interface PropertyRow {
  id: string;
  displayName: string;
  propertyType: string;
  domainOrPackage: string;
  audienceContext: string;
  ownershipVerificationStatus: string;
  approvalStatus: string;
}

interface AdUnitRow {
  id: string;
  name: string;
  placementType: string;
  approvalStatus: string;
  testModeEnabled: boolean;
}

interface PublisherAnalyticsData {
  totalEarningsMinor: number;
  totals: {
    totalDeliveries: number;
    totalImpressions: number;
    totalClicks: number;
    testModeEvents: number;
    billableEvents: number;
    latestEventAt: string | null;
  };
  byAdUnit: Array<{
    adUnitId: string;
    adUnitName: string;
    placementType: string;
    deliveries: number;
    impressions: number;
    clicks: number;
    testModeEvents: number;
    latestEventAt: string | null;
  }>;
  byFormat: {
    banner: { deliveries: number; impressions: number; clicks: number };
    video: { deliveries: number; impressions: number; clicks: number };
  };
  byCreative: Array<{
    creativeId: string;
    creativeName: string;
    campaignId: string | null;
    campaignName: string;
    format: string;
    impressions: number;
    clicks: number;
    testModeEvents: number;
    latestEventAt: string | null;
  }>;
}

export default function PublisherDashboardPage() {
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [staffRoles, setStaffRoles] = React.useState<string[]>([]);
  const [orgs, setOrgs] = React.useState<OrgSummary[]>([]);
  const [selectedOrgId, setSelectedOrgId] = React.useState("");
  const [verificationStatus, setVerificationStatus] = React.useState<string>("not_started");
  const [properties, setProperties] = React.useState<PropertyRow[]>([]);
  const [adUnits, setAdUnits] = React.useState<AdUnitRow[]>([]);
  const [analytics, setAnalytics] = React.useState<PublisherAnalyticsData | null>(null);
  const [loading, setLoading] = React.useState(true);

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
          const pubOrgs = (json.data.organizations ?? []).filter((o: OrgSummary) =>
            o.capabilities.includes("publisher"),
          );
          setOrgs(pubOrgs);
          if (pubOrgs[0]) setSelectedOrgId(pubOrgs[0].organizationId);
        }
        setLoading(false);
      });
  }, [router]);

  React.useEffect(() => {
    if (!selectedOrgId) return;
    Promise.all([
      fetch(`/api/v1/organizations/${selectedOrgId}/publisher-profile`),
      fetch(`/api/v1/organizations/${selectedOrgId}/properties`),
      fetch(`/api/v1/organizations/${selectedOrgId}/ad-units`),
      fetch(`/api/v1/organizations/${selectedOrgId}/analytics?scope=publisher`),
    ]).then(async ([pRes, propRes, unitRes, anRes]) => {
      if (pRes.ok) {
        const pj = await pRes.json();
        setVerificationStatus(pj.data.profile?.verificationStatus ?? "not_started");
      }
      if (propRes.ok) {
        const prj = await propRes.json();
        setProperties(prj.data.properties ?? []);
      }
      if (unitRes.ok) {
        const uj = await unitRes.json();
        setAdUnits(uj.data.adUnits ?? []);
      }
      if (anRes.ok) {
        const aj = await anRes.json();
        setAnalytics(aj.data ?? null);
      }
    });
  }, [selectedOrgId]);

  const pendingUnits = adUnits.filter((u) => u.approvalStatus === "submitted").length;
  const rejectedCount =
    properties.filter((p) => p.approvalStatus === "rejected").length +
    adUnits.filter((u) => u.approvalStatus === "rejected").length;

  return (
    <AppShell user={user} staffRoles={staffRoles}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Publisher Dashboard</h1>
            <p className="text-sm text-slate-600">
              Manage properties, domain verification, ad units, and blocking rules.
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
                <Link href={`/publisher/properties?orgId=${selectedOrgId}`}>Properties</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href={`/publisher/ad-units?orgId=${selectedOrgId}`}>Ad Units</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/publisher/advertisements">Published Ads</Link>
              </Button>
              <Button variant="secondary" asChild>
                <Link href={`/publisher/sdk-wizard?orgId=${selectedOrgId}`}>SDK Wizard</Link>
              </Button>
            </div>
          )}
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Loading publisher workspace...</p>
        ) : orgs.length === 0 ? (
          <Alert variant="info">
            No organization with Publisher capability found.{" "}
            <Link href="/organizations" className="font-semibold underline">
              Create a Publisher organization
            </Link>{" "}
            to register properties and ad units.
          </Alert>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Publisher Verification</p>
                  <div className="mt-2 flex items-center justify-between">
                    <Badge variant={verificationStatus === "approved" ? "success" : "warning"}>
                      {verificationStatus}
                    </Badge>
                    <Link
                      href={`/publisher/onboarding?orgId=${selectedOrgId}`}
                      className="text-xs text-brand-600 hover:underline"
                    >
                      Manage
                    </Link>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Properties</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{properties.length}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {properties.filter((p) => p.approvalStatus === "approved").length} approved
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Ad Units</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{adUnits.length}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {pendingUnits} pending • {rejectedCount} rejected
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Delivery &amp; Engagement</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">
                    {analytics?.totals.totalClicks ?? 0} clicks
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {analytics?.totals.totalDeliveries ?? 0} deliveries •{" "}
                    {analytics?.totals.totalImpressions ?? 0} impr •{" "}
                    INR {((analytics?.totalEarningsMinor ?? 0) / 100).toFixed(2)} payable
                  </p>
                </CardContent>
              </Card>
            </div>

            {analytics && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      <span>Analytics Overview (UTC)</span>
                      <Badge variant={analytics.totals.testModeEvents > 0 ? "info" : "neutral"}>
                        Test-Mode Events: {analytics.totals.testModeEvents} (Non-Billable)
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-lg border border-slate-200 p-3">
                        <p className="text-xs text-slate-500 uppercase">Banner Performance</p>
                        <p className="mt-1 font-semibold text-slate-900">
                          {analytics.byFormat.banner.deliveries} deliv •{" "}
                          {analytics.byFormat.banner.impressions} impr •{" "}
                          {analytics.byFormat.banner.clicks} clicks
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-200 p-3">
                        <p className="text-xs text-slate-500 uppercase">Video Performance</p>
                        <p className="mt-1 font-semibold text-slate-900">
                          {analytics.byFormat.video.deliveries} deliv •{" "}
                          {analytics.byFormat.video.impressions} impr •{" "}
                          {analytics.byFormat.video.clicks} clicks
                        </p>
                      </div>
                    </div>
                    <p className="text-xs text-slate-500">
                      Billable Events: {analytics.totals.billableEvents} • Latest Event:{" "}
                      {analytics.totals.latestEventAt
                        ? new Date(analytics.totals.latestEventAt).toISOString()
                        : "None yet"}
                    </p>

                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <p className="text-xs font-semibold text-slate-500 uppercase">By Ad Unit</p>
                      {analytics.byAdUnit.length === 0 ? (
                        <p className="text-xs text-slate-500">No ad units configured.</p>
                      ) : (
                        analytics.byAdUnit.map((u) => (
                          <div
                            key={u.adUnitId}
                            className="flex items-center justify-between text-xs py-1 border-b border-slate-50"
                          >
                            <span className="font-medium text-slate-800">
                              {u.adUnitName} ({u.placementType})
                            </span>
                            <span className="text-slate-600">
                              {u.deliveries} deliv • {u.impressions} impr •{" "}
                              <strong>{u.clicks} clicks</strong>
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Clicks &amp; Impressions by Creative / Campaign</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    {analytics.byCreative.length === 0 ? (
                      <p className="text-sm text-slate-500">No creative events recorded yet.</p>
                    ) : (
                      analytics.byCreative.map((cr) => (
                        <div
                          key={cr.creativeId}
                          className="flex items-center justify-between py-2 border-b border-slate-100 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-slate-900">{cr.creativeName}</p>
                            <p className="text-slate-500">
                              {cr.campaignName} • {cr.format}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-semibold text-slate-900">
                              {cr.clicks} clicks / {cr.impressions} impr
                            </p>
                            <p className="text-slate-500">
                              Test events: {cr.testModeEvents}
                            </p>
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
                <CardTitle>Registered Properties</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100">
                {properties.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No properties registered yet. Add a website or app to verify ownership.
                  </p>
                ) : (
                  properties.map((p) => (
                    <div key={p.id} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">{p.displayName}</span>
                          <Badge variant="neutral">{p.propertyType}</Badge>
                          <Badge variant="info">{p.audienceContext}</Badge>
                        </div>
                        <p className="text-xs text-slate-500">{p.domainOrPackage}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            p.ownershipVerificationStatus === "verified" ? "success" : "warning"
                          }
                        >
                          Ownership: {p.ownershipVerificationStatus}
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
          </>
        )}
      </div>
    </AppShell>
  );
}
