"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Eye } from "lucide-react";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { CreativePreview } from "@/components/ui/creative-preview";
import { PreviewModal } from "@/components/ui/modal";

export default function AdminAdvertisementsPage() {
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [staffRoles, setStaffRoles] = React.useState<string[]>([]);
  const [ads, setAds] = React.useState<any[]>([]);
  const [tab, setTab] = React.useState<string>("all");
  const [modelFilter, setModelFilter] = React.useState<string>("all");
  const [previewItem, setPreviewItem] = React.useState<{ campaign: any; creative: any } | null>(null);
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

    fetch("/api/v1/admin/advertisements")
      .then((r) => r.json())
      .then((j) => {
        if (j?.data) setAds(j.data.advertisements ?? []);
        else setError(j?.error?.message ?? "Failed to load advertisements");
      });
  }, [router]);

  const filtered = ads.filter((a) => {
    if (modelFilter !== "all" && a.pricingModel !== modelFilter) return false;
    if (tab === "live") {
      return (
        a.approvalStatus === "approved" &&
        a.activationStatus === "active" &&
        a.emergencyPauseStatus === "none" &&
        (a.fundingStatus === "funded" || a.fundingStatus === "sandbox_funded")
      );
    }
    if (tab === "pending") return ["submitted", "under_review"].includes(a.approvalStatus);
    if (tab === "rejected") return a.approvalStatus === "rejected";
    if (tab === "paused") return a.activationStatus === "paused" || a.emergencyPauseStatus !== "none";
    if (tab === "archived") return a.activationStatus === "archived";
    return true;
  });

  return (
    <AppShell user={user} staffRoles={staffRoles} portalMode="admin">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Advertisement Management</h1>
          <p className="text-sm text-slate-600">
            Independent dimensions: Campaign Approval, Creative Approval, Funding, Activation &amp; Pause.
          </p>
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {[
              ["all", "All Ads"],
              ["live", "Live"],
              ["pending", "Under Approval"],
              ["rejected", "Rejected"],
              ["paused", "Paused"],
              ["archived", "Archived"],
            ].map(([k, label]) => (
              <Button
                key={k}
                size="sm"
                variant={tab === k ? "primary" : "outline"}
                onClick={() => setTab(k ?? "all")}
              >
                {label}
              </Button>
            ))}
          </div>
          <select
            value={modelFilter}
            onChange={(e) => setModelFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          >
            <option value="all">All Pricing Models</option>
            <option value="cpc">CPC</option>
            <option value="cpm">CPM</option>
            <option value="fixed_placement">Fixed Placement</option>
          </select>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.length === 0 ? (
            <Card className="lg:col-span-2">
              <CardContent className="py-8 text-center text-sm text-slate-500">
                No advertisements match the selected filters.
              </CardContent>
            </Card>
          ) : (
            filtered.map((c) => {
              const primaryCr = c.creatives?.[0] ?? null;
              const assetUrl =
                primaryCr?.approvalStatus === "approved" && primaryCr?.assetId
                  ? `/api/v1/public/assets/${primaryCr.assetId}`
                  : null;
              return (
                <Card key={c.id}>
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <CardTitle className="text-base truncate">{c.name}</CardTitle>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {c.advertiserName} • {c.pricingModel.toUpperCase()} • INR{" "}
                          {(c.totalBudgetMinor / 100).toFixed(2)}
                        </p>
                      </div>
                      <Badge variant={c.approvalStatus === "approved" ? "success" : "warning"}>
                        {c.approvalStatus}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {primaryCr && (
                      <CreativePreview
                        format={primaryCr.format}
                        assetUrl={assetUrl}
                        headline={primaryCr.headline}
                        compact
                      />
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant={c.fundingStatus.includes("funded") ? "success" : "neutral"}>
                        Funding: {c.fundingStatus}
                      </Badge>
                      <Badge variant={c.activationStatus === "active" ? "info" : "neutral"}>
                        Active: {c.activationStatus}
                      </Badge>
                      {primaryCr && (
                        <Badge
                          variant={primaryCr.approvalStatus === "approved" ? "success" : "warning"}
                        >
                          Creative: {primaryCr.approvalStatus}
                        </Badge>
                      )}
                      {c.emergencyPauseStatus !== "none" && (
                        <Badge variant="danger">Paused</Badge>
                      )}
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-600">
                      <span>
                        {c.deliveries} deliv • {c.impressions} impr • {c.clicks} clicks
                      </span>
                      {primaryCr && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setPreviewItem({ campaign: c, creative: primaryCr })}
                        >
                          <Eye className="h-3.5 w-3.5" /> Preview
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>

        <PreviewModal
          open={Boolean(previewItem)}
          onClose={() => setPreviewItem(null)}
          title={previewItem?.campaign?.name ?? "Advertisement Preview"}
          subtitle={`${previewItem?.campaign?.advertiserName ?? ""} • ${previewItem?.creative?.format ?? ""}`}
        >
          {previewItem && (
            <CreativePreview
              format={previewItem.creative.format}
              assetUrl={
                previewItem.creative.approvalStatus === "approved" && previewItem.creative.assetId
                  ? `/api/v1/public/assets/${previewItem.creative.assetId}`
                  : null
              }
              headline={previewItem.creative.headline}
              controls
            />
          )}
        </PreviewModal>
      </div>
    </AppShell>
  );
}
