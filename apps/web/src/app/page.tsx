import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Building2,
  CheckCircle2,
  Cpu,
  Film,
  Globe,
  ImageIcon,
  Layers,
  Lock,
  Megaphone,
  Search,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { HomepageHeader } from "@/components/home/homepage-header";
import { HomepageAdSlot, HomepageFloatingAd } from "@/components/home/homepage-ad-showcase";
import { HomepageFormatsSection } from "@/components/home/homepage-formats-section";

export default function HomePage() {
  return (
    <div
      className="min-h-screen w-full text-[#071329] relative overflow-x-clip"
      style={{
        backgroundColor: "#C8DCFF",
        backgroundImage: [
          "radial-gradient(ellipse 90% 55% at 15% 5%, rgba(147, 197, 253, 0.85), transparent 65%)",
          "radial-gradient(ellipse 80% 50% at 88% 12%, rgba(96, 165, 250, 0.72), transparent 60%)",
          "radial-gradient(ellipse 75% 50% at 75% 48%, rgba(59, 130, 246, 0.35), transparent 65%)",
          "radial-gradient(ellipse 80% 55% at 15% 78%, rgba(96, 165, 250, 0.45), transparent 65%)",
          "linear-gradient(180deg, #B5CEFF 0%, #D1E2FF 28%, #E6F0FF 62%, #D4E4FF 100%)",
        ].join(", "),
      }}
    >
      {/* Subtle Full-Width Glass Sandbox Bar */}
      <div className="w-full bg-[#080D1C]/85 backdrop-blur-md text-slate-200 px-4 py-1.5 text-center text-[11px] border-b border-white/30">
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400 mr-2 align-middle" />
        Local Sandbox Mode • Market: India (IN) • Currency: INR • Live Payments &amp; Payouts Disabled
      </div>

      {/* Full-Width Sticky Blue Glass Navigation */}
      <HomepageHeader />

      {/* =================================================================
          1. HERO & FLOATING GLASS TILES (FULL-SCREEN EDGE-TO-EDGE)
         ================================================================= */}
      <main className="relative w-full max-w-[1680px] mx-auto px-4 sm:px-8 lg:px-14">
        <section className="relative pt-12 sm:pt-16 pb-10">
          {/* Floating Icon Tiles */}
          <div
            aria-hidden="true"
            className="hidden lg:flex items-center justify-center absolute left-4 xl:left-10 top-10 h-14 w-14 rounded-2xl border border-slate-200/80 bg-white shadow-[0_14px_34px_rgba(30,64,175,0.12)] -rotate-6 animate-float-slow"
          >
            <ImageIcon className="h-6 w-6 text-[#1D4ED8]" />
          </div>
          <div
            aria-hidden="true"
            className="hidden lg:flex items-center justify-center absolute left-16 xl:left-28 top-52 h-14 w-14 rounded-2xl border border-slate-200/80 bg-white shadow-[0_14px_34px_rgba(30,64,175,0.12)] rotate-6 animate-float-delayed"
          >
            <BarChart3 className="h-6 w-6 text-[#071329]" />
          </div>
          <div
            aria-hidden="true"
            className="hidden lg:flex items-center justify-center absolute right-6 xl:right-12 top-12 h-14 w-14 rounded-2xl border border-slate-200/80 bg-white shadow-[0_14px_34px_rgba(30,64,175,0.12)] rotate-6 animate-float-slow"
          >
            <Globe className="h-6 w-6 text-[#1D4ED8]" />
          </div>
          <div
            aria-hidden="true"
            className="hidden lg:flex items-center justify-center absolute right-18 xl:right-32 top-52 h-14 w-14 rounded-2xl border border-slate-200/80 bg-white shadow-[0_14px_34px_rgba(30,64,175,0.12)] -rotate-6 animate-float-delayed"
          >
            <Film className="h-6 w-6 text-[#050914]" />
          </div>
          <div
            aria-hidden="true"
            className="hidden xl:flex items-center justify-center absolute right-4 top-96 h-14 w-14 rounded-2xl border border-slate-200/80 bg-white shadow-[0_14px_34px_rgba(30,64,175,0.12)] rotate-6 animate-float-slow"
          >
            <Activity className="h-6 w-6 text-[#1D4ED8]" />
          </div>

          {/* Hero Copy + Black Pill CTAs */}
          <div className="relative z-10 max-w-3xl mx-auto text-center space-y-5">
            <h1 className="text-4xl sm:text-5xl lg:text-[60px] font-bold tracking-tight text-[#071329] leading-[1.08]">
              Your advertising network.
              <br />
              One clear platform.
            </h1>
            <p className="text-sm sm:text-base lg:text-lg text-[#334155] max-w-2xl mx-auto leading-relaxed">
              Connect advertisers with quality publisher inventory through transparent,
              measurable and secure advertising technology.
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3.5">
              <Link
                href="/register"
                className="inline-flex items-center justify-center rounded-full bg-[#050914] px-7 py-3.5 text-sm font-semibold text-white shadow-[0_10px_28px_rgba(5,9,20,0.28)] transition-all hover:scale-[1.02] hover:bg-[#0B1226]"
              >
                Start Advertising
              </Link>
              <a
                href="#iwin-inventory"
                className="inline-flex items-center justify-center rounded-full border border-slate-200/90 bg-white px-6 py-3.5 text-sm font-semibold text-[#071329] shadow-sm transition-all hover:bg-slate-50"
              >
                Explore IWin Placements
              </a>
            </div>
          </div>

          {/* =================================================================
              2. LARGE DASHBOARD PREVIEW
             ================================================================= */}
          <div className="relative z-10 mt-10 w-full">
            <div className="rounded-[26px] border border-slate-200/80 bg-white shadow-[0_24px_70px_rgba(30,64,175,0.14)] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-7 py-4 border-b border-slate-100 bg-slate-50/70">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="rounded-full bg-[#050914] px-4 py-1.5 text-xs font-semibold text-white">
                    Dashboard
                  </span>
                  <span className="rounded-full bg-white border border-slate-200 px-3.5 py-1.5 text-xs font-medium text-[#334155]">
                    Ad Analytics
                  </span>
                  <span className="hidden sm:inline-block rounded-full bg-white border border-slate-200 px-3.5 py-1.5 text-xs font-medium text-[#334155]">
                    Creatives
                  </span>
                  <span className="hidden sm:inline-block rounded-full bg-white border border-slate-200 px-3.5 py-1.5 text-xs font-medium text-[#334155]">
                    Placements
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="hidden sm:flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs text-[#475569]">
                    <Search className="h-3.5 w-3.5" />
                    <span>Illustrative Sandbox Preview</span>
                  </div>
                  <span className="rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-[11px] font-semibold text-[#071329]">
                    IN • INR
                  </span>
                </div>
              </div>

              <div className="p-4 sm:p-7 space-y-5 bg-slate-50/40">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { label: "Campaign Overview", val: "CPC / CPM", sub: "Plus Fixed Placement" },
                    { label: "Impressions", val: "Visibility-Checked", sub: "50% in view • 1,000 ms" },
                    { label: "Clicks", val: "Deduplicated", sub: "Signed delivery tokens" },
                    { label: "Ledger Integrity", val: "Double-Entry", sub: "Minor-unit INR accounting" },
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm"
                    >
                      <div className="flex items-center justify-between text-xs text-[#475569]">
                        <span>{kpi.label}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </div>
                      <p className="mt-2 text-xl sm:text-2xl font-bold text-[#071329]">{kpi.val}</p>
                      <p className="mt-1 text-[11px] text-[#475569]">{kpi.sub}</p>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-[#071329]">
                        Campaign &amp; Creative Previews (Illustrative)
                      </p>
                      <span className="text-[11px] text-[#475569]">Moderation-Gated</span>
                    </div>
                    {[
                      { name: "AARISE Banner Campaign", model: "CPC • 728×90 PNG", state: "Approved & Active" },
                      { name: "AARISE Video Campaign", model: "CPM • 16:9 MP4", state: "Approved & Active" },
                      { name: "TechBlog Local Website", model: "Verified Domain • 2 Units", state: "SDK Ready" },
                    ].map((row) => (
                      <div
                        key={row.name}
                        className="flex items-center justify-between rounded-xl border border-slate-200/70 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-[#071329]">{row.name}</p>
                          <p className="text-[11px] text-[#475569]">{row.model}</p>
                        </div>
                        <span className="rounded-full bg-[#DCEAFF] border border-blue-200 px-2.5 py-0.5 text-[11px] font-semibold text-[#071329]">
                          {row.state}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-[#071329]">
                        Publisher Placements &amp; Analytics
                      </p>
                      <p className="text-xs text-[#475569] leading-relaxed">
                        First-party (IWin) and external publishers share one common @aarise/sdk-web integration, delivery pipeline, and event ledger.
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs flex items-center justify-between">
                      <span className="font-medium text-[#071329]">Sandbox Traffic Mode</span>
                      <span className="rounded-full bg-[#050914] px-3 py-0.5 text-[10px] font-semibold text-white">
                        TEST MODE • Non-Billable
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =================================================================
            3. REAL TEST MODE ADVERTISEMENT SHOWCASE
           ================================================================= */}
        <section className="py-12 border-t border-white/50 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#071329]">
                Live Sandbox Advertisement Showcase
              </h2>
              <p className="text-xs sm:text-sm text-[#334155]">
                Delivered live via the common AARISE ONE Ads API and @aarise/sdk-web in TEST MODE.
              </p>
            </div>
            <span className="rounded-full bg-[#050914] px-3.5 py-1 text-xs font-semibold text-white">
              Real SDK • Zero Billing
            </span>
          </div>

          <HomepageAdSlot
            slotType="banner"
            label="Advertisement"
            title="Top Leaderboard Placement"
            minHeightClass="min-h-[100px]"
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <HomepageAdSlot
              slotType="native"
              label="Sponsored"
              title="In-Content Placement"
              minHeightClass="min-h-[140px]"
            />
            <HomepageAdSlot
              slotType="video"
              label="Advertisement"
              title="Video Placement Showcase"
              minHeightClass="min-h-[200px]"
            />
          </div>
        </section>

        {/* =================================================================
            4–6. PLATFORM OVERVIEW, ADVERTISER & PUBLISHER BENEFITS
           ================================================================= */}
        <section id="platform" className="py-12 border-t border-white/50 space-y-8">
          <div className="max-w-2xl space-y-2">
            <span className="inline-block rounded-full bg-white/60 backdrop-blur-md border border-white/80 px-3 py-1 text-xs font-semibold text-[#071329]">
              Platform Overview
            </span>
            <h2 className="text-3xl font-bold tracking-tight text-[#071329]">
              Built for Advertisers and Publishers
            </h2>
            <p className="text-sm text-[#334155]">
              One common advertising network serving first-party AARISE ONE properties and external websites.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div
              id="advertisers"
              className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-[#050914] text-white flex items-center justify-center">
                  <Megaphone className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-lg text-[#071329]">For Advertisers</h3>
                  <p className="text-xs text-[#475569]">Transparent campaign &amp; budget control</p>
                </div>
              </div>
              <ul className="space-y-2 text-sm text-[#1E293B]">
                {[
                  "Create CPC, CPM, and Fixed Placement campaigns",
                  "Upload validated image banners and MP4/WebM videos",
                  "Timezone-aware schedules and minor-unit INR budgets",
                  "Review server-accepted impressions and clicks",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#1D4ED8] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div
              id="iwin-inventory"
              className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-[#050914] text-white flex items-center justify-center">
                  <Globe className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-lg text-[#071329]">On IWin First-Party Inventory</h3>
                  <p className="text-xs text-[#475569]">Controlled placements for TNPSC, SSC &amp; UPSC learners</p>
                </div>
              </div>
              <ul className="space-y-2 text-sm text-[#1E293B]">
                {[
                  "Serve on approved Student & Institute dashboards and resource pages",
                  "Strict zero-ad protection on Mock Tests, OMR screens & AI Tutor answers",
                  "Zero student marks, grades, or academic records used for targeting",
                  "Super Admin moderation & landing-page review before delivery",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#1D4ED8] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* =================================================================
            7. SUPPORTED ADVERTISEMENT FORMATS
           ================================================================= */}
        <section className="py-12 border-t border-white/50">
          <HomepageFormatsSection />
        </section>

        {/* =================================================================
            8–10. HOW IT WORKS, MEASUREMENT, SECURITY & FINAL CTA
           ================================================================= */}
        <section id="how-it-works" className="py-12 border-t border-white/50 space-y-10">
          <div className="space-y-6">
            <div className="max-w-2xl space-y-2">
              <span className="inline-block rounded-full bg-white/60 backdrop-blur-md border border-white/80 px-3 py-1 text-xs font-semibold text-[#071329]">
                How It Works
              </span>
              <h2 className="text-3xl font-bold tracking-tight text-[#071329]">
                Three Steps from Setup to Measurement
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  step: "01",
                  title: "Create & Submit Campaign",
                  desc: "Advertisers configure pricing, upload creatives, and submit for Super Admin moderation.",
                },
                {
                  step: "02",
                  title: "Verify & Deliver",
                  desc: "Our 12-step delivery engine checks approvals, funding, pacing, and publisher rules.",
                },
                {
                  step: "03",
                  title: "Render & Measure",
                  desc: "@aarise/sdk-web renders safely and records deduplicated impressions and clicks.",
                },
              ].map((s) => (
                <div
                  key={s.step}
                  className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-2.5"
                >
                  <span className="inline-block rounded-full bg-[#050914] px-3 py-0.5 text-[11px] font-bold text-white">
                    Step {s.step}
                  </span>
                  <h3 className="text-base font-bold text-[#071329]">{s.title}</h3>
                  <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { icon: Building2, title: "Multi-Tenant Orgs", desc: "Isolated workspaces & RBAC." },
              { icon: Cpu, title: "Rules-Based Delivery", desc: "12-step server eligibility." },
              { icon: Layers, title: "Creative Moderation", desc: "Human review before serving." },
              { icon: BarChart3, title: "Verified Analytics", desc: "Persisted DB metrics only." },
              { icon: Lock, title: "MFA & Auth", desc: "TOTP MFA & HttpOnly sessions." },
              { icon: Wallet, title: "Double-Entry Ledger", desc: "Minor-unit INR accounting." },
              { icon: ShieldCheck, title: "IVT Protection", desc: "Signed tokens & deduplication." },
              { icon: Globe, title: "Common Publisher API", desc: "Shared by IWin & external sites." },
            ].map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.title}
                  className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-1.5"
                >
                  <Icon className="h-4 w-4 text-[#1D4ED8]" />
                  <h3 className="font-semibold text-xs sm:text-sm text-[#071329]">{cap.title}</h3>
                  <p className="text-[11px] text-[#475569]">{cap.desc}</p>
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-sm">
            <div className="space-y-1.5 max-w-xl">
              <h2 className="text-2xl font-bold text-[#071329]">
                Ready to test AARISE ONE Ads locally?
              </h2>
              <p className="text-sm text-[#334155]">
                Create an advertiser or publisher organization in sandbox mode and explore the complete lifecycle.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                href="/register"
                className="inline-flex items-center justify-center rounded-full bg-[#050914] px-6 py-3 text-sm font-semibold text-white shadow-md hover:bg-[#0B1226]"
              >
                Start Advertising
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center justify-center rounded-full border border-white/80 bg-white/75 px-6 py-3 text-sm font-semibold text-[#071329] hover:bg-white"
              >
                Sign in
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Full-Width Frosted Glass Footer */}
      <footer className="border-t border-white/50 bg-white/30 backdrop-blur-xl py-10 px-5 sm:px-8 lg:px-14 text-xs text-[#334155]">
        <div className="max-w-[1680px] mx-auto grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="space-y-2">
            <p className="font-bold text-[#071329] text-sm">AARISE ONE Ads</p>
            <p>
              Independent multi-tenant advertising network connecting advertisers and approved publishers in local sandbox mode.
            </p>
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-[#071329]">Platform</p>
            <div className="flex flex-col gap-1.5">
              <a href="#platform" className="hover:text-[#1D4ED8]">Overview</a>
              <a href="#formats" className="hover:text-[#1D4ED8]">Ad Formats</a>
              <a href="#how-it-works" className="hover:text-[#1D4ED8]">How It Works</a>
              <Link href="/demo/advertisements" className="hover:text-[#1D4ED8]">Website Ad Demo (Dev)</Link>
            </div>
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-[#071329]">Accounts</p>
            <div className="flex flex-col gap-1.5">
              <Link href="/login" className="hover:text-[#1D4ED8]">Sign in</Link>
              <Link href="/register" className="hover:text-[#1D4ED8]">Get started</Link>
              <Link href="/advertiser" className="hover:text-[#1D4ED8]">Advertiser Portal</Link>
              <Link href="/demo/iwin" className="hover:text-[#1D4ED8]">IWin Integration Demo</Link>
            </div>
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-[#071329]">Governance &amp; Legal</p>
            <p>Privacy Policy (Local Sandbox — Pending Legal Publication)</p>
            <p>Terms of Service (Local Sandbox — Pending Legal Publication)</p>
            <p className="pt-2 text-[#64748B]">© {new Date().getFullYear()} AARISE ONE Ads</p>
          </div>
        </div>
      </footer>
      <HomepageFloatingAd />
    </div>
  );
}
