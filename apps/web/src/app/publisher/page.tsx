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

export default function PublisherDashboardPage() {
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [staffRoles, setStaffRoles] = React.useState<string[]>([]);
  const [orgs, setOrgs] = React.useState<OrgSummary[]>([]);
  const [selectedOrgId, setSelectedOrgId] = React.useState("");
  const [verificationStatus, setVerificationStatus] = React.useState<string>("not_started");
  const [properties, setProperties] = React.useState<PropertyRow[]>([]);
  const [adUnits, setAdUnits] = React.useState<AdUnitRow[]>([]);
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
    ]).then(async ([pRes, propRes, unitRes]) => {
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
            </div>
          )}
        </div>

        {!loading && orgs.length === 0 ? (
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
                  <div className="mt-2">
                    <Badge variant={verificationStatus === "approved" ? "success" : "warning"}>
                      {verificationStatus}
                    </Badge>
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
                  <p className="text-xs text-slate-500 uppercase">Earnings &amp; Fill Rate</p>
                  <p className="mt-1 text-sm font-medium text-slate-700">Not Yet Available</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Delivery, impressions &amp; earnings activate in Phases 4–6.
                  </p>
                </CardContent>
              </Card>
            </div>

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
