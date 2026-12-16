"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CREATIVE_COPY_GUIDELINES, CTA_PRESETS } from "@aarise/contracts";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { CreativePreview } from "@/components/ui/creative-preview";

interface CreativeItem {
  id: string;
  name: string;
  format: string;
  approvalStatus: string;
  currentVersion: number;
  latestVersion: {
    headline: string;
    body: string;
    ctaText: string;
    destinationUrl: string;
    assetId: string | null;
    rejectionReason: string | null;
  } | null;
}

function CreativesInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const orgId = searchParams.get("orgId") ?? "";

  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [creatives, setCreatives] = React.useState<CreativeItem[]>([]);
  const [campaigns, setCampaigns] = React.useState<{ id: string; name: string }[]>([]);
  const [campaignId, setCampaignId] = React.useState("");
  const [name, setName] = React.useState("");
  const [format, setFormat] = React.useState<
    "native" | "product_card" | "image_banner" | "video" | "text" | "sponsored_listing"
  >("native");
  const [headline, setHeadline] = React.useState("");
  const [body, setBody] = React.useState("");
  const [ctaText, setCtaText] = React.useState<string>(CTA_PRESETS[0]);
  const [destinationUrl, setDestinationUrl] = React.useState("https://example.com");
  const [assetId, setAssetId] = React.useState<string | null>(null);
  const [badgeText, setBadgeText] = React.useState("");
  const [categoryLabel, setCategoryLabel] = React.useState("");
  const [priceInr, setPriceInr] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [msg, setMsg] = React.useState<string | null>(null);

  async function loadAll() {
    const [cRes, crRes] = await Promise.all([
      fetch(`/api/v1/organizations/${orgId}/campaigns`),
      fetch(`/api/v1/organizations/${orgId}/creatives`),
    ]);
    if (cRes.ok) {
      const cj = await cRes.json();
      setCampaigns(cj.data.campaigns ?? []);
      if (!campaignId && cj.data.campaigns?.[0]) setCampaignId(cj.data.campaigns[0].id);
    }
    if (crRes.ok) {
      const crj = await crRes.json();
      setCreatives(crj.data.creatives ?? []);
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
      .then((json) => setUser(json?.data?.user ?? null));

    if (orgId) loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  async function handleAssetUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`/api/v1/organizations/${orgId}/assets`, {
      method: "POST",
      body: fd,
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Asset upload failed");
      return;
    }
    setAssetId(json.data.asset.id);
    setMsg(`Uploaded ${json.data.asset.width}x${json.data.asset.height} image.`);
  }

  async function handleCreateCreative(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    const res = await fetch(`/api/v1/organizations/${orgId}/creatives`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        campaignId,
        name,
        format,
        headline,
        body,
        ctaText,
        destinationUrl,
        assetId,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to create creative");
      return;
    }
    setName("");
    setHeadline("");
    setBody("");
    setMsg("Creative created.");
    await loadAll();
  }

  async function submitCreative(id: string) {
    const res = await fetch(`/api/v1/organizations/${orgId}/creatives/${id}/submit`, {
      method: "POST",
    });
    if (res.ok) await loadAll();
  }

  return (
    <AppShell user={user}>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-slate-900">Creatives &amp; Preview</h1>
        {error && <Alert variant="error">{error}</Alert>}
        {msg && <Alert variant="success">{msg}</Alert>}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Create Creative</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateCreative} className="space-y-4">
                <div>
                  <Label htmlFor="campaignId">Campaign</Label>
                  <select
                    id="campaignId"
                    value={campaignId}
                    onChange={(e) => setCampaignId(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {campaigns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="name">Creative name</Label>
                    <Input
                      id="name"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="format">Format</Label>
                    <select
                      id="format"
                      value={format}
                      onChange={(e) =>
                        setFormat(
                          e.target.value as
                            | "native"
                            | "product_card"
                            | "image_banner"
                            | "video"
                            | "text"
                            | "sponsored_listing",
                        )
                      }
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="native">Native Sponsored Card (Primary)</option>
                      <option value="product_card">Product / Service Card</option>
                      <option value="image_banner">Image Banner</option>
                      <option value="video">Video</option>
                      <option value="text">Text Ad</option>
                      <option value="sponsored_listing">Sponsored Listing</option>
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <Label htmlFor="headline">Headline</Label>
                    <span className="text-[11px] text-slate-500">
                      {headline.length}/{CREATIVE_COPY_GUIDELINES.headlineMax} (rec:{" "}
                      {CREATIVE_COPY_GUIDELINES.headlineRecommendedMin}–
                      {CREATIVE_COPY_GUIDELINES.headlineRecommendedMax})
                    </span>
                  </div>
                  <Input
                    id="headline"
                    required
                    maxLength={
                      format === "native" || format === "product_card"
                        ? CREATIVE_COPY_GUIDELINES.headlineMax
                        : 90
                    }
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="Crack TNPSC Group 2 Faster"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <Label htmlFor="body">Description</Label>
                    <span className="text-[11px] text-slate-500">
                      {body.length}/{CREATIVE_COPY_GUIDELINES.bodyMax} (rec:{" "}
                      {CREATIVE_COPY_GUIDELINES.bodyRecommendedMin}–
                      {CREATIVE_COPY_GUIDELINES.bodyRecommendedMax})
                    </span>
                  </div>
                  <Input
                    id="body"
                    required
                    maxLength={
                      format === "native" || format === "product_card"
                        ? CREATIVE_COPY_GUIDELINES.bodyMax
                        : 240
                    }
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Daily mock tests and curated notes for aspirants."
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="ctaText">CTA preset</Label>
                    <select
                      id="ctaText"
                      value={ctaText}
                      onChange={(e) => setCtaText(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {CTA_PRESETS.map((preset) => (
                        <option key={preset} value={preset}>
                          {preset}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label htmlFor="destinationUrl">Destination URL</Label>
                    <Input
                      id="destinationUrl"
                      type="url"
                      required
                      value={destinationUrl}
                      onChange={(e) => setDestinationUrl(e.target.value)}
                    />
                  </div>
                </div>

                {format === "product_card" && (
                  <div className="grid grid-cols-3 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div>
                      <Label htmlFor="badgeText">Badge (opt)</Label>
                      <Input
                        id="badgeText"
                        maxLength={24}
                        value={badgeText}
                        onChange={(e) => setBadgeText(e.target.value)}
                        placeholder="Popular"
                      />
                    </div>
                    <div>
                      <Label htmlFor="categoryLabel">Category (opt)</Label>
                      <Input
                        id="categoryLabel"
                        maxLength={40}
                        value={categoryLabel}
                        onChange={(e) => setCategoryLabel(e.target.value)}
                        placeholder="Test Series"
                      />
                    </div>
                    <div>
                      <Label htmlFor="priceInr">Price INR (opt)</Label>
                      <Input
                        id="priceInr"
                        type="number"
                        min={0}
                        value={priceInr}
                        onChange={(e) => setPriceInr(e.target.value)}
                        placeholder="499"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <Label htmlFor="assetFile">
                    Media asset ({format === "video" ? "MP4/WebM, max 10MB" : "PNG/JPEG/WEBP, max 2MB"})
                  </Label>
                  <Input
                    id="assetFile"
                    type="file"
                    accept={
                      format === "video"
                        ? "video/mp4,video/webm"
                        : "image/png,image/jpeg,image/webp"
                    }
                    onChange={handleAssetUpload}
                  />
                </div>

                <Button type="submit" disabled={!campaignId}>
                  Save Creative Draft
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Live IWin Preview (Shared SDK Renderer)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <CreativePreview
                format={format}
                headline={headline}
                body={body}
                ctaText={ctaText}
                destinationUrl={destinationUrl}
                advertiserDisplayName="Your Verified Brand"
                productMetadata={
                  format === "product_card"
                    ? {
                        ...(badgeText ? { badgeText } : {}),
                        ...(categoryLabel ? { categoryLabel } : {}),
                        ...(priceInr ? { priceMinor: Math.round(Number(priceInr) * 100), currency: "INR" } : {}),
                      }
                    : undefined
                }
                controls
              />
              <p className="text-[11px] text-slate-500">
                Rendered with the exact @aarise/sdk-web contract used on IWin. Note: custom logo
                asset &amp; product card metadata persistence require Migration 0007 approval.
              </p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Existing Creatives</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100">
            {creatives.map((cr) => (
              <div key={cr.id} className="py-4 flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{cr.name}</span>
                    <Badge variant="info">v{cr.currentVersion}</Badge>
                    <Badge variant={cr.approvalStatus === "approved" ? "success" : "warning"}>
                      {cr.approvalStatus}
                    </Badge>
                  </div>
                  {cr.latestVersion && (
                    <p className="text-xs text-slate-500 mt-1">
                      {cr.latestVersion.headline} → {cr.latestVersion.destinationUrl}
                    </p>
                  )}
                </div>
                {["draft", "changes_required", "rejected"].includes(cr.approvalStatus) && (
                  <Button size="sm" onClick={() => submitCreative(cr.id)}>
                    Submit for Review
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

export default function CreativesPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}>
      <CreativesInner />
    </React.Suspense>
  );
}
