"use client";

import * as React from "react";
import { Film, ImageIcon, LayoutTemplate, Monitor, Smartphone, Sparkles } from "lucide-react";

type FormatKey = "image_banner" | "responsive_banner" | "video" | "native";

const FORMATS: Array<{
  key: FormatKey;
  name: string;
  dimensions: string;
  description: string;
  icon: typeof ImageIcon;
}> = [
  {
    key: "image_banner",
    name: "Image Banner",
    dimensions: "728 × 90 Leaderboard",
    description:
      "Validated PNG, JPEG, or WebP placements with magic-byte inspection and safe outbound links.",
    icon: ImageIcon,
  },
  {
    key: "responsive_banner",
    name: "Responsive Banner",
    dimensions: "Adaptive Desktop & Mobile",
    description:
      "Fluidly adapts across desktop, tablet, and mobile viewports with zero layout shift.",
    icon: LayoutTemplate,
  },
  {
    key: "video",
    name: "Video Advertisement",
    dimensions: "16:9 MP4 / WebM",
    description:
      "Moderated video assets with native playback controls, muted-by-default safety, and visibility tracking.",
    icon: Film,
  },
  {
    key: "native",
    name: "Native & Sponsored Card",
    dimensions: "Flexible Content Card",
    description:
      "Structured headline, body, and CTA rendered safely with explicit Sponsored labelling.",
    icon: Sparkles,
  },
];

export function HomepageFormatsSection() {
  const [selected, setSelected] = React.useState<FormatKey>("image_banner");
  const [device, setDevice] = React.useState<"desktop" | "mobile">("desktop");
  const active = FORMATS.find((f) => f.key === selected) ?? FORMATS[0]!;

  return (
    <div id="formats" className="space-y-8">
      <div className="max-w-2xl space-y-2">
        <span className="inline-block rounded-full bg-white/80 border border-white px-3 py-1 text-xs font-semibold text-[#071329]">
          Supported Ad Formats
        </span>
        <h2 className="text-3xl font-bold tracking-tight text-[#071329]">
          Formats Built for Safe, Clean Delivery
        </h2>
        <p className="text-sm text-[#475569]">
          Every creative is validated, moderated, and rendered via safe DOM APIs—never arbitrary third-party scripts.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-3">
          {FORMATS.map((fmt) => {
            const Icon = fmt.icon;
            const isSelected = fmt.key === selected;
            return (
              <button
                key={fmt.key}
                type="button"
                onClick={() => setSelected(fmt.key)}
                className={`w-full text-left rounded-2xl border p-4 transition-all ${
                  isSelected
                    ? "border-slate-300 bg-white shadow-md ring-1 ring-blue-500/20"
                    : "border-slate-200/80 bg-white/95 hover:bg-white shadow-sm"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`rounded-xl p-2 shrink-0 ${
                      isSelected ? "bg-[#050914] text-white" : "bg-[#DCEAFF] text-[#071329]"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-[#071329]">{fmt.name}</span>
                      <span className="text-[11px] font-medium text-[#64748B]">{fmt.dimensions}</span>
                    </div>
                    <p className="text-xs text-[#475569] mt-1">{fmt.description}</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Interactive Format Preview
              </p>
              <p className="text-sm font-semibold text-[#071329]">
                {active.name} ({active.dimensions})
              </p>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setDevice("desktop")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  device === "desktop"
                    ? "bg-[#050914] text-white"
                    : "bg-white border border-slate-200 text-[#071329]"
                }`}
              >
                <Monitor className="h-3.5 w-3.5" /> Desktop
              </button>
              <button
                type="button"
                onClick={() => setDevice("mobile")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  device === "mobile"
                    ? "bg-[#050914] text-white"
                    : "bg-white border border-slate-200 text-[#071329]"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" /> Mobile
              </button>
            </div>
          </div>

          <div
            className={`mx-auto rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all ${
              device === "mobile" ? "max-w-[330px]" : "w-full"
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                Advertisement • Format Spec Preview
              </span>
              <span className="rounded-full bg-[#DCEAFF] px-2 py-0.5 text-[10px] font-semibold text-[#071329]">
                {device}
              </span>
            </div>

            {selected === "image_banner" && (
              <div className="rounded-xl bg-gradient-to-r from-[#080D1C] to-[#1D4ED8] text-white p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] uppercase tracking-widest text-[#C6D9FF] font-semibold">
                    728 × 90 Leaderboard
                  </span>
                  <p className="text-base font-bold">Build. Innovate. Achieve.</p>
                </div>
                <span className="rounded-full bg-white text-[#050914] text-xs font-bold px-4 py-1.5">
                  Learn More
                </span>
              </div>
            )}

            {selected === "responsive_banner" && (
              <div className="rounded-xl border border-[#C6D9FF] bg-[#F1F7FF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-[#071329]">Adaptive Publisher Slot</p>
                  <p className="text-xs text-[#475569]">
                    Automatically reflows across desktop and mobile viewports.
                  </p>
                </div>
                <span className="rounded-full bg-[#050914] text-white text-xs font-semibold px-4 py-1.5 self-start sm:self-auto">
                  Explore
                </span>
              </div>
            )}

            {selected === "video" && (
              <div className="rounded-xl bg-[#080D1C] aspect-video flex flex-col items-center justify-center text-white p-4 text-center">
                <Film className="h-8 w-8 text-[#C6D9FF] mb-2" />
                <p className="text-sm font-semibold">16:9 Moderated Video Player</p>
                <p className="text-xs text-slate-400 mt-1">
                  MP4 / WebM • Muted by default • Visibility tracking
                </p>
              </div>
            )}

            {selected === "native" && (
              <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                <span className="text-[10px] font-semibold uppercase text-[#1D4ED8]">Sponsored</span>
                <p className="text-sm font-bold text-[#071329]">Structured Native Placement</p>
                <p className="text-xs text-[#475569]">
                  Matches host typography safely with zero raw HTML or third-party scripts.
                </p>
                <span className="inline-block rounded-full bg-[#050914] text-white text-xs font-medium px-4 py-1.5">
                  Read More
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
