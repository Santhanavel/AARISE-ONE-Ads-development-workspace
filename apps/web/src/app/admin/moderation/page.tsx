"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { CreativePreview } from "@/components/ui/creative-preview";

interface LandingPageCheckItem {
  id?: string;
  creativeVersion?: number;
  submittedUrl: string;
  finalUrl: string | null;
  httpStatus: number | null;
  pageTitle: string | null;
  metaDescription: string | null;
  status: "passed" | "warning" | "failed";
  securityWarnings: string[];
  contentWarnings: string[];
  checkedAt: string;
}

interface AdvQueuePayload {
  advertiserProfiles: Array<{ id: string; displayName: string; countryCode: string }>;
  campaigns: Array<{ id: string; name: string; pricingModel: string; totalBudgetMinor: number; currency: string }>;
  creatives: Array<{
    id: string;
    name: string;
    format: string;
    currentVersion: number;
    advertiserDisplayName?: string | null;
    latestVersion?: {
      headline: string;
      body: string;
      ctaText: string;
      destinationUrl: string;
      assetId: string | null;
    } | null;
    latestLandingPageCheck?: LandingPageCheckItem | null;
    landingPageChecks?: LandingPageCheckItem[];
  }>;
}

interface PubQueuePayload {
  publisherProfiles: Array<{ id: string; displayName: string; countryCode: string }>;
  properties: Array<{ id: string; displayName: string; domainOrPackage: string; audienceContext: string }>;
  adUnits: Array<{ id: string; name: string; placementType: string }>;
}

export default function AdminModerationPage() {
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [staffRoles, setStaffRoles] = React.useState<string[]>([]);
  const [advQueue, setAdvQueue] = React.useState<AdvQueuePayload | null>(null);
  const [pubQueue, setPubQueue] = React.useState<PubQueuePayload | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [msg, setMsg] = React.useState<string | null>(null);
  const [checkingCreativeId, setCheckingCreativeId] = React.useState<string | null>(null);

  async function loadQueue() {
    setError(null);
    const [aRes, pRes] = await Promise.all([
      fetch("/api/v1/admin/moderation/queue"),
      fetch("/api/v1/admin/moderation/publishers/queue"),
    ]);
    if (aRes.ok) {
      const aj = await aRes.json();
      setAdvQueue(aj.data);
    } else {
      const err = await aRes.json();
      setError(err?.error?.message ?? "Access denied");
    }
    if (pRes.ok) {
      const pj = await pRes.json();
      setPubQueue(pj.data);
    }
  }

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
          loadQueue();
        }
      });
  }, [router]);

  async function decide(endpoint: string, decision: "approve" | "reject") {
    setError(null);
    setMsg(null);
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision,
        reasonCode: decision === "approve" ? "POLICY_COMPLIANT" : "POLICY_VIOLATION",
        notes:
          decision === "approve"
            ? "Approved after moderation review."
            : "Rejected during moderation review.",
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Moderation action failed");
      return;
    }
    setMsg(`Decision (${decision}) recorded.`);
    await loadQueue();
  }

  async function runLandingPageCheck(creativeId: string) {
    setCheckingCreativeId(creativeId);
    setError(null);
    setMsg(null);
    try {
      const res = await fetch(
        `/api/v1/admin/moderation/creatives/${creativeId}/landing-page-check`,
        { method: "POST" },
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Landing-page verification failed");
        return;
      }
      setMsg(`Landing-page check completed (${json.data.result.status}).`);
      await loadQueue();
    } catch {
      setError("Network error while verifying landing page");
    } finally {
      setCheckingCreativeId(null);
    }
  }

  return (
    <AppShell user={user} staffRoles={staffRoles}>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-slate-900">Unified Moderation Queue</h1>
        {error && <Alert variant="error">{error}</Alert>}
        {msg && <Alert variant="success">{msg}</Alert>}

        {advQueue && (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Pending Advertiser Profiles ({advQueue.advertiserProfiles.length})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100">
                {advQueue.advertiserProfiles.map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between">
                    <div>
                      <span className="font-medium">{p.displayName}</span>{" "}
                      <Badge variant="info">{p.countryCode}</Badge>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() =>
                          decide(`/api/v1/admin/moderation/advertisers/${p.id}`, "approve")
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          decide(`/api/v1/admin/moderation/advertisers/${p.id}`, "reject")
                        }
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Pending Campaigns ({advQueue.campaigns.length})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100">
                {advQueue.campaigns.map((c) => (
                  <div key={c.id} className="py-3 flex items-center justify-between">
                    <div>
                      <span className="font-medium">{c.name}</span>{" "}
                      <Badge variant="info">{c.pricingModel.toUpperCase()}</Badge>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() =>
                          decide(`/api/v1/admin/moderation/campaigns/${c.id}`, "approve")
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          decide(`/api/v1/admin/moderation/campaigns/${c.id}`, "reject")
                        }
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Pending Creatives ({advQueue.creatives.length})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100">
                {advQueue.creatives.map((cr) => (
                  <div key={cr.id} className="py-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{cr.name}</span>
                          <Badge variant="info">
                            {cr.format} v{cr.currentVersion}
                          </Badge>
                          {cr.advertiserDisplayName && (
                            <Badge variant="neutral">Advertiser: {cr.advertiserDisplayName}</Badge>
                          )}
                        </div>
                        {cr.latestVersion?.destinationUrl && (
                          <p className="text-xs text-slate-500">
                            Destination:{" "}
                            <span className="font-mono text-slate-700">
                              {cr.latestVersion.destinationUrl}
                            </span>
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={checkingCreativeId === cr.id}
                          onClick={() => runLandingPageCheck(cr.id)}
                        >
                          {checkingCreativeId === cr.id ? "Checking..." : "Verify Landing Page"}
                        </Button>
                        <Button
                          size="sm"
                          onClick={() =>
                            decide(`/api/v1/admin/moderation/creatives/${cr.id}`, "approve")
                          }
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            decide(`/api/v1/admin/moderation/creatives/${cr.id}`, "reject")
                          }
                        >
                          Reject
                        </Button>
                      </div>
                    </div>
                    {cr.latestLandingPageCheck && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            Landing-Page Check (v{cr.currentVersion})
                          </span>
                          <div className="flex items-center gap-2">
                            <Badge
                              variant={
                                cr.latestLandingPageCheck.status === "passed"
                                  ? "success"
                                  : cr.latestLandingPageCheck.status === "warning"
                                    ? "warning"
                                    : "danger"
                              }
                            >
                              {cr.latestLandingPageCheck.status.toUpperCase()}
                            </Badge>
                            <span className="text-slate-500">
                              HTTP {cr.latestLandingPageCheck.httpStatus ?? "N/A"} •{" "}
                              {new Date(cr.latestLandingPageCheck.checkedAt).toLocaleString()}
                            </span>
                          </div>
                        </div>
                        <p className="text-slate-600">
                          Submitted: <code>{cr.latestLandingPageCheck.submittedUrl}</code> → Final:{" "}
                          <code>{cr.latestLandingPageCheck.finalUrl ?? "N/A"}</code>
                        </p>
                        <p className="text-slate-700">
                          Title: <strong>{cr.latestLandingPageCheck.pageTitle ?? "None"}</strong> •
                          Description: {cr.latestLandingPageCheck.metaDescription ?? "None"}
                        </p>
                        {cr.latestLandingPageCheck.securityWarnings.length > 0 && (
                          <p className="text-rose-700">
                            Security Warnings: {cr.latestLandingPageCheck.securityWarnings.join("; ")}
                          </p>
                        )}
                        {cr.latestLandingPageCheck.contentWarnings.length > 0 && (
                          <p className="text-amber-700">
                            Content Warnings: {cr.latestLandingPageCheck.contentWarnings.join("; ")}
                          </p>
                        )}
                        {cr.landingPageChecks && cr.landingPageChecks.length > 1 && (
                          <p className="text-slate-500">
                            Historical checks recorded: {cr.landingPageChecks.length}
                          </p>
                        )}
                      </div>
                    )}
                    {cr.latestVersion && (
                      <div className="max-w-md">
                        <CreativePreview
                          format={cr.format}
                          headline={cr.latestVersion.headline}
                          body={cr.latestVersion.body}
                          ctaText={cr.latestVersion.ctaText}
                          destinationUrl={cr.latestVersion.destinationUrl}
                          advertiserDisplayName={cr.advertiserDisplayName ?? undefined}
                          assetUrl={
                            cr.latestVersion.assetId
                              ? `/api/v1/public/assets/${cr.latestVersion.assetId}`
                              : undefined
                          }
                          controls
                        />
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        )}

        {pubQueue && (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Pending Publisher Profiles ({pubQueue.publisherProfiles.length})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100">
                {pubQueue.publisherProfiles.map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between">
                    <div>
                      <span className="font-medium">{p.displayName}</span>{" "}
                      <Badge variant="info">{p.countryCode}</Badge>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() =>
                          decide(
                            `/api/v1/admin/moderation/publishers/profiles/${p.id}`,
                            "approve",
                          )
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          decide(
                            `/api/v1/admin/moderation/publishers/profiles/${p.id}`,
                            "reject",
                          )
                        }
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Pending Publisher Properties ({pubQueue.properties.length})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100">
                {pubQueue.properties.map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between">
                    <div>
                      <span className="font-medium">{p.displayName}</span>{" "}
                      <Badge variant="neutral">{p.domainOrPackage}</Badge>{" "}
                      <Badge variant="info">{p.audienceContext}</Badge>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() =>
                          decide(
                            `/api/v1/admin/moderation/publishers/properties/${p.id}`,
                            "approve",
                          )
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          decide(
                            `/api/v1/admin/moderation/publishers/properties/${p.id}`,
                            "reject",
                          )
                        }
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Pending Ad Units ({pubQueue.adUnits.length})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100">
                {pubQueue.adUnits.map((u) => (
                  <div key={u.id} className="py-3 flex items-center justify-between">
                    <div>
                      <span className="font-medium">{u.name}</span>{" "}
                      <Badge variant="neutral">{u.placementType}</Badge>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() =>
                          decide(
                            `/api/v1/admin/moderation/publishers/ad-units/${u.id}`,
                            "approve",
                          )
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          decide(
                            `/api/v1/admin/moderation/publishers/ad-units/${u.id}`,
                            "reject",
                          )
                        }
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </AppShell>
  );
}
