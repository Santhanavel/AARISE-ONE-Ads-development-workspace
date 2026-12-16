"use client";

import * as React from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";

const NAV_LINKS = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#advertisers", label: "Advertisers" },
  { href: "#iwin-inventory", label: "IWin Inventory" },
  { href: "#formats", label: "Ad formats" },
];

export function HomepageHeader() {
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/45 bg-[#BED4FF]/55 backdrop-blur-2xl shadow-[0_4px_24px_rgba(30,64,175,0.06)]">
      <div className="max-w-[1680px] mx-auto px-5 sm:px-8 lg:px-14 py-3.5 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <span className="h-9 w-9 rounded-xl bg-[#050914] text-white font-bold flex items-center justify-center text-sm shadow-md">
            A1
          </span>
          <span className="font-bold text-[#071329] text-base sm:text-lg tracking-tight">
            AARISE ONE Ads
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-8" aria-label="Primary navigation">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-[#0F172A] hover:text-[#1D4ED8] transition-colors"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-4 shrink-0">
          <Link
            href="/login"
            className="text-sm font-medium text-[#0F172A] hover:text-[#1D4ED8] transition-colors"
          >
            Sign in
          </Link>
          <Link
            href="/register"
            className="inline-flex items-center justify-center rounded-full bg-[#050914] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_22px_rgba(5,9,20,0.28)] transition-all hover:scale-[1.02] hover:bg-[#0B1226]"
          >
            Get started
          </Link>
        </div>

        <button
          type="button"
          className="md:hidden p-2 rounded-full bg-white/50 backdrop-blur-md border border-white/70 text-[#071329]"
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-white/50 bg-[#D7E6FF]/85 backdrop-blur-2xl px-5 py-4 space-y-3">
          <nav className="flex flex-col space-y-1.5" aria-label="Mobile navigation">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3 py-2 text-sm font-medium text-[#071329] hover:bg-white/60"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="pt-2 border-t border-white/50 flex flex-col gap-2">
            <Link
              href="/login"
              className="rounded-full border border-white/80 bg-white/60 px-4 py-2 text-center text-sm font-medium text-[#071329]"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="rounded-full bg-[#050914] px-4 py-2.5 text-center text-sm font-semibold text-white"
            >
              Get started
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
