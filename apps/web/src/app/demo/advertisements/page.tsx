"use client";

import * as React from "react";
import Link from "next/link";
import { Monitor, RefreshCw, SlidersHorizontal, Smartphone } from "lucide-react";
import { AariseAdsClient } from "@aarise/sdk-web";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function DemoAdvertisementsPage() {
  const [publisherId, setPublisherId] = React.useState("");
  const [propertyId, setPropertyId] = React.useState("");
  const [bannerAdUnitId, setBannerAdUnitId] = React.useState("");
  const [videoAdUnitId, setVideoAdUnitId] = React.useState("");
  const [publisherName, setPublisherName] = React.useState("TechBlog Daily");
  const [device, setDevice] = React.useState<"desktop" | "mobile">("desktop");
  const [showInspector, setShowInspector] = React.useState(false);
  const [logs, setLogs] = React.useState<string[]>([]);

  const leaderboardRef = React.useRef<HTMLDivElement>(null);
  const inContentRef = React.useRef<HTMLDivElement>(null);
  const sidebarRef = React.useRef<HTMLDivElement>(null);
  const videoRef = React.useRef<HTMLDivElement>(null);

  const appendLog = React.useCallback((msg: string) => {
    setLogs((prev) => [`[${new Date().toISOString()}] ${msg}`, ...prev].slice(0, 40));
  }, []);

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const qPub = params.get("publisherId");
    const qProp = params.get("propertyId");
    const qBanner = params.get("bannerAdUnitId");
    const qVideo = params.get("videoAdUnitId");

    if (qPub && qProp) {
      setPublisherId(qPub);
      setPropertyId(qProp);
      if (qBanner) setBannerAdUnitId(qBanner);
      if (qVideo) setVideoAdUnitId(qVideo);
      return;
    }

    fetch("/api/v1/dev/demo-ad-config")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.data) {
          setPublisherId(json.data.publisherId);
          setPropertyId(json.data.propertyId);
          setBannerAdUnitId(json.data.bannerAdUnitId);
          setVideoAdUnitId(json.data.videoAdUnitId);
          if (json.data.publisherName) setPublisherName(json.data.publisherName);
        }
      })
      .catch(() => {});
  }, []);

  const loadSlots = React.useCallback(() => {
    if (!publisherId || !propertyId) return;

    const trackedFetch: typeof fetch = async (input, init) => {
      const res = await fetch(input, init);
      const urlStr = typeof input === "string" ? input : input.toString();
      if (urlStr.includes("/delivery/requests")) {
        const clone = res.clone();
        const j = await clone.json().catch(() => null);
        appendLog(
          `DELIVERY -> HTTP ${res.status} (${j?.data?.decision ?? "err"}, format=${j?.data?.ad?.format ?? "none"}, deliveryId=${j?.data?.deliveryId ?? "-"})`,
        );
      } else if (urlStr.includes("/events/batch")) {
        const clone = res.clone();
        const j = await clone.json().catch(() => null);
        const first = j?.data?.results?.[0];
        let reqType = "?";
        try {
          const reqBody = init?.body ? JSON.parse(String(init.body)) : null;
          reqType = reqBody?.events?.[0]?.eventType ?? "?";
        } catch {}
        appendLog(
          `EVENT -> HTTP ${res.status} (type=${reqType}, accepted=${first?.accepted ?? "?"}, dedup=${first?.deduplicated ?? false})`,
        );
      }
      return res;
    };

    const sdk = new AariseAdsClient({
      apiBaseUrl: window.location.origin,
      publisherId,
      propertyId,
      testMode: true,
      debug: true,
      fetchImpl: trackedFetch,
    });

    const cleanups: Array<() => void> = [];

    if (bannerAdUnitId) {
      for (const [label, el] of [
        ["Leaderboard", leaderboardRef.current],
        ["In-Content", inContentRef.current],
        ["Sidebar", sidebarRef.current],
      ] as const) {
        if (el) {
          cleanups.push(
            sdk.mountSlot({
              adUnitId: bannerAdUnitId,
              container: el,
              supportedFormats: ["image_banner"],
              deviceClass: device,
              onRendered: (id) => appendLog(`${label} Banner rendered (deliveryId=${id})`),
              onNoFill: (r) => appendLog(`${label} Banner no_fill (${r ?? "none"})`),
            }),
          );
        }
      }
    }

    if (videoAdUnitId && videoRef.current) {
      cleanups.push(
        sdk.mountSlot({
          adUnitId: videoAdUnitId,
          container: videoRef.current,
          supportedFormats: ["video"],
          deviceClass: device,
          onRendered: (id) => appendLog(`Video rendered (deliveryId=${id})`),
          onNoFill: (r) => appendLog(`Video no_fill (${r ?? "none"})`),
        }),
      );
    }

    return () => {
      for (const c of cleanups) c();
    };
  }, [publisherId, propertyId, bannerAdUnitId, videoAdUnitId, device, appendLog]);

  React.useEffect(() => {
    return loadSlots();
  }, [loadSlots]);

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Persistent Sandbox Test Mode Bar */}
      <div className="bg-amber-950 text-amber-100 px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-medium">
          <Badge variant="warning">TEST MODE</Badge>
          <span>
            Live Website Demo ({publisherName}) • Powered by AARISE ONE Ads SDK • Zero Real Charges or Earnings
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={device === "desktop" ? "secondary" : "ghost"}
            className="h-7 text-xs text-white"
            onClick={() => setDevice("desktop")}
          >
            <Monitor className="h-3.5 w-3.5" /> Desktop
          </Button>
          <Button
            size="sm"
            variant={device === "mobile" ? "secondary" : "ghost"}
            className="h-7 text-xs text-white"
            onClick={() => setDevice("mobile")}
          >
            <Smartphone className="h-3.5 w-3.5" /> Mobile
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs text-amber-100"
            onClick={() => loadSlots()}
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh Ads
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs text-amber-100"
            onClick={() => setShowInspector((s) => !s)}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" /> {showInspector ? "Hide" : "Show"} Event Inspector
          </Button>
        </div>
      </div>

      {/* Realistic Publisher Website Frame */}
      <div
        className={
          device === "mobile"
            ? "mx-auto w-full max-w-[410px] my-6 rounded-2xl border-4 border-slate-800 bg-white shadow-xl overflow-hidden flex-1 flex flex-col"
            : "flex-1 flex flex-col bg-white"
        }
      >
        {/* Publisher Website Header */}
        <header className="border-b border-slate-200 bg-white">
          <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="h-8 w-8 rounded-lg bg-slate-900 text-white font-bold flex items-center justify-center text-sm">
                TB
              </span>
              <span className="font-bold text-slate-900 text-lg tracking-tight">
                TechBlog Daily
              </span>
            </div>
            <nav className="hidden sm:flex items-center gap-6 text-sm text-slate-600 font-medium">
              <span>AI &amp; Engineering</span>
              <span>EdTech</span>
              <span>Cloud</span>
              <Link href="/publisher" className="text-brand-600 hover:underline">
                Publisher Portal
              </Link>
              <Link href="/advertiser" className="text-brand-600 hover:underline">
                Advertiser Portal
              </Link>
            </nav>
          </div>
        </header>

        {/* Top Leaderboard Banner Placement */}
        <div className="bg-slate-50 border-b border-slate-200 py-4 px-4">
          <div className="max-w-4xl mx-auto">
            <div ref={leaderboardRef} data-testid="banner-ad-slot" className="min-h-[90px]" />
          </div>
        </div>

        {/* Main Content + Sidebar */}
        <main className="flex-1 max-w-6xl mx-auto w-full px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
          <article className="lg:col-span-2 space-y-6">
            <div className="space-y-2">
              <Badge variant="info">Featured Engineering Story</Badge>
              <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
                Building Resilient Multi-Tenant Cloud Platforms for Modern Education
              </h1>
              <p className="text-xs text-slate-500">
                Published by Editorial Desk • 5 min read • Bengaluru, India
              </p>
            </div>

            <p className="text-slate-700 leading-relaxed text-sm">
              Modern digital learning platforms serve millions of concurrent learners across mobile
              and desktop devices. Designing clean, privacy-preserving infrastructure ensures fast
              content delivery while maintaining strict tenant isolation and compliance.
            </p>

            {/* In-Content Banner Placement */}
            <div className="py-2">
              <div ref={inContentRef} className="min-h-[90px]" />
            </div>

            {/* Video Advertisement Placement */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Featured Video Spotlight
              </p>
              <div ref={videoRef} data-testid="video-ad-slot" className="min-h-[200px]" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Zero-Trust API Boundaries</CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-slate-600">
                  Every tenant operation enforces server-side RBAC and organization ownership checks.
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Double-Entry Financial Ledgers</CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-slate-600">
                  Immutable minor-unit accounting guarantees zero rounding drift across settlements.
                </CardContent>
              </Card>
            </div>
          </article>

          <aside className="space-y-6">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Partner Spotlight
              </p>
              <div ref={sidebarRef} className="min-h-[120px]" />
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Trending Topics</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-600 space-y-2">
                <p className="border-b border-slate-100 pb-2">1. Privacy-First Ad Tech Architecture</p>
                <p className="border-b border-slate-100 pb-2">2. TypeScript Monorepos at Scale</p>
                <p>3. Safe DOM Rendering in Browser SDKs</p>
              </CardContent>
            </Card>
          </aside>
        </main>

        {/* Publisher Website Footer */}
        <footer className="border-t border-slate-200 bg-slate-50 py-6 px-6 text-xs text-slate-500">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <span>© {new Date().getFullYear()} TechBlog Daily — Local AARISE ONE Ads Demo Site</span>
            <span>All ads delivered via @aarise/sdk-web in Test Mode</span>
          </div>
        </footer>
      </div>

      {/* Collapsible Test Event Inspector */}
      {showInspector && (
        <div className="border-t border-slate-300 bg-slate-900 text-slate-100 p-4">
          <div className="max-w-6xl mx-auto space-y-2">
            <div className="flex flex-wrap items-center justify-between text-xs">
              <span className="font-semibold text-amber-300">
                Live SDK Delivery &amp; Event Inspector (publisher={publisherId || "-"}, property={propertyId || "-"})
              </span>
              <span className="text-slate-400">Events logged below are non-billable test events</span>
            </div>
            <ul className="max-h-40 overflow-y-auto space-y-1 font-mono text-[11px] text-slate-300">
              {logs.length === 0 ? (
                <li>Waiting for delivery &amp; event requests...</li>
              ) : (
                logs.map((l, idx) => <li key={idx}>{l}</li>)
              )}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
