"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Eye, Film, ImageIcon, Monitor, Smartphone } from "lucide-react";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CreativePreview } from "@/components/ui/creative-preview";
import { EmptyState } from "@/components/ui/empty-state";
import { PreviewModal } from "@/components/ui/modal";
import { SkeletonGrid } from "@/components/ui/skeleton";

interface EligibleAdItem {
  creativeId: string;
  creativeName: string;
  format: string;
  creativeApprovalStatus: string;
  headline: string;
  body: string;
  ctaText: string;
  destinationUrl: string;
  assetUrl: string | null;
  campaignName: string;
  campaignActivationStatus: string;
  pricingModel: string;
  advertiserName: string;
  eligible: boolean;
  ineligibleReasons: string[];
  matchingPlacements: Array<{
    propertyId: string;
    propertyName: string;
    adUnitId: string;
    adUnitName: string;
    placementType: string;
    width: number;
    height: number;
  }>;
}

export default function PublisherAdvertisementsPage() {
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [orgs, setOrgs] = React.useState<Array<{ organizationId: string; displayName: string }>>([]);
  const [orgId, setOrgId] = React.useState("");
  const [ads, setAds] = React.useState<EligibleAdItem[]>([]);
  const [filter, setFilter] = React.useState<"all" | "image_banner" | "video" | "eligible" | "ineligible">("all");
  const [loading, setLoading] = React.useState(true);
  const [previewAd, setPreviewAd] = React.useState<EligibleAdItem | null>(null);
  const [previewDevice, setPreviewDevice] = React.useState<"desktop" | "mobile">("desktop");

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
        const pub = (j?.data?.organizations ?? []).filter((o: any) =>
          o.capabilities.includes("publisher"),
        );
        setOrgs(pub);
        if (pub[0]) setOrgId(pub[0].organizationId);
        else setLoading(false);
      });
  }, [router]);

  React.useEffect(() => {
    if (!orgId) return;
    setLoading(true);
    fetch(`/api/v1/organizations/${orgId}/eligible-advertisements`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        setAds(j?.data?.advertisements ?? []);
        setLoading(false);
      });
  }, [orgId]);

  const filtered = ads.filter((a) => {
    if (filter === "image_banner") return a.format === "image_banner";
    if (filter === "video") return a.format === "video";
    if (filter === "eligible") return a.eligible;
    if (filter === "ineligible") return !a.eligible;
    return true;
  });

  return (
    <AppShell user={user} portalMode="publisher">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Published Advertisements Preview</h1>
            <p className="text-sm text-slate-600">
              Server-evaluated eligibility across your approved properties and ad units (zero billable events).
            </p>
          </div>
          {orgs.length > 0 && (
            <select
              value={orgId}
              onChange={(e) => setOrgId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {orgs.map((o) => (
                <option key={o.organizationId} value={o.organizationId}>
                  {o.displayName}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            ["all", `All (${ads.length})`],
            ["eligible", `Eligible (${ads.filter((a) => a.eligible).length})`],
            ["image_banner", "Image Banners"],
            ["video", "Video Ads"],
            ["ineligible", "Not Currently Eligible"],
          ].map(([k, label]) => (
            <Button
              key={k}
              size="sm"
              variant={filter === k ? "primary" : "outline"}
              onClick={() => setFilter((k as typeof filter) ?? "all")}
            >
              {label}
            </Button>
          ))}
        </div>

        {loading ? (
          <SkeletonGrid count={3} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Eye}
            title="No advertisements match this filter"
            description="Approved campaigns matching your verified properties and ad units will appear here."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((ad) => (
              <Card key={ad.creativeId} className="flex flex-col justify-between">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="text-sm truncate">{ad.campaignName}</CardTitle>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {ad.advertiserName} • {ad.creativeName}
                      </p>
                    </div>
                    <Badge variant={ad.eligible ? "success" : "warning"}>
                      {ad.eligible ? "Eligible" : "Not Eligible"}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <CreativePreview
                    format={ad.format}
                    assetUrl={ad.assetUrl}
                    headline={ad.headline}
                    body={ad.body}
                    ctaText={ad.ctaText}
                    compact
                  />

                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="neutral">
                      {ad.format === "video" ? (
                        <span className="flex items-center gap-1">
                          <Film className="h-3 w-3" /> Video
                        </span>
                      ) : (
                        <span className="flex items-center gap-1">
                          <ImageIcon className="h-3 w-3" /> {ad.format}
                        </span>
                      )}
                    </Badge>
                    <Badge variant={ad.creativeApprovalStatus === "approved" ? "success" : "warning"}>
                      Creative: {ad.creativeApprovalStatus}
                    </Badge>
                    <Badge variant={ad.campaignActivationStatus === "active" ? "info" : "neutral"}>
                      {ad.campaignActivationStatus}
                    </Badge>
                  </div>

                  {ad.matchingPlacements.length > 0 ? (
                    <p className="text-[11px] text-slate-600 truncate">
                      Placements: {ad.matchingPlacements.map((m) => m.adUnitName).join(", ")}
                    </p>
                  ) : (
                    <p className="text-[11px] text-amber-700">
                      {ad.ineligibleReasons[0] ?? "Not eligible for current inventory"}
                    </p>
                  )}

                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full"
                    onClick={() => setPreviewAd(ad)}
                  >
                    <Eye className="h-3.5 w-3.5" /> Preview Creative
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <PreviewModal
          open={Boolean(previewAd)}
          onClose={() => setPreviewAd(null)}
          title={previewAd?.campaignName ?? "Creative Preview"}
          subtitle={`${previewAd?.advertiserName ?? ""} • ${previewAd?.format ?? ""} • Preview Mode (Zero Billing)`}
        >
          {previewAd && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Badge variant={previewAd.eligible ? "success" : "warning"}>
                  {previewAd.eligible ? "Eligible for Delivery" : "Not Currently Eligible"}
                </Badge>
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant={previewDevice === "desktop" ? "primary" : "outline"}
                    onClick={() => setPreviewDevice("desktop")}
                  >
                    <Monitor className="h-3.5 w-3.5" /> Desktop
                  </Button>
                  <Button
                    size="sm"
                    variant={previewDevice === "mobile" ? "primary" : "outline"}
                    onClick={() => setPreviewDevice("mobile")}
                  >
                    <Smartphone className="h-3.5 w-3.5" /> Mobile
                  </Button>
                </div>
              </div>

              <div
                className={
                  previewDevice === "mobile"
                    ? "max-w-[360px] mx-auto rounded-xl border border-slate-200 p-4 bg-slate-50 space-y-3"
                    : "w-full rounded-xl border border-slate-200 p-4 bg-slate-50 space-y-3"
                }
              >
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Sponsored (Preview)
                </span>
                <CreativePreview
                  format={previewAd.format}
                  assetUrl={previewAd.assetUrl}
                  headline={previewAd.headline}
                  body={previewAd.body}
                  ctaText={previewAd.ctaText}
                  controls
                />
                <div>
                  <p className="text-sm font-semibold text-slate-900">{previewAd.headline}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{previewAd.body}</p>
                  <p className="text-[11px] text-slate-400 mt-2 truncate">
                    Destination: {previewAd.destinationUrl}
                  </p>
                </div>
              </div>

              {!previewAd.eligible && previewAd.ineligibleReasons.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 space-y-1">
                  <p className="font-semibold">Ineligibility Reasons:</p>
                  <ul className="list-disc pl-4">
                    {previewAd.ineligibleReasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </PreviewModal>
      </div>
    </AppShell>
  );
}
