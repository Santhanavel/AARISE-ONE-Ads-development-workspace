"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  Building2,
  CheckSquare,
  Code2,
  Eye,
  FlaskConical,
  Globe,
  Layers,
  LayoutDashboard,
  LogOut,
  Megaphone,
  PlusCircle,
  ShieldAlert,
  ShieldCheck,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export interface AppShellUser {
  id: string;
  email: string;
  fullName: string;
  mfaEnabled: boolean;
}

export interface AppShellProps {
  user: AppShellUser | null;
  staffRoles?: string[];
  portalMode?: "admin" | "advertiser" | "publisher" | "account";
  children: React.ReactNode;
}

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  section?: string;
}

export function AppShell({ user, staffRoles = [], portalMode, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const resolvedMode =
    portalMode ??
    (pathname.startsWith("/admin")
      ? "admin"
      : pathname.startsWith("/advertiser")
        ? "advertiser"
        : pathname.startsWith("/publisher")
          ? "publisher"
          : "account");

  let portalTitle = "AARISE ONE Ads";
  let navItems: NavItem[] = [];

  if (resolvedMode === "admin") {
    portalTitle = "Super Admin Control";
    navItems = [
      { section: "Overview", href: "/admin", label: "Dashboard", icon: LayoutDashboard },
      { section: "Organizations", href: "/admin/organizations", label: "All Organizations", icon: Building2 },
      { section: "Advertising", href: "/admin/advertisements", label: "Advertisements", icon: Megaphone },
      { section: "IWin Inventory", href: "/admin/publishers", label: "IWin Inventory", icon: Globe },
      { section: "Operations", href: "/admin/activities", label: "Delivery & Events", icon: Activity },
      { section: "Operations", href: "/admin/conversions", label: "Conversions & CAPI", icon: FlaskConical },
      { section: "Operations", href: "/admin/analytics", label: "Platform Analytics", icon: BarChart3 },
      { section: "Finance", href: "/admin/finance", label: "Finance & Ledger", icon: Wallet },
      { section: "Administration", href: "/admin/moderation", label: "Moderation Center", icon: CheckSquare },
      { section: "Administration", href: "/settings/security", label: "Security & MFA", icon: ShieldCheck },
    ];
  } else if (resolvedMode === "advertiser") {
    portalTitle = "Advertiser Portal";
    navItems = [
      { section: "Campaigns", href: "/advertiser", label: "Overview & Campaigns", icon: Megaphone },
      { section: "Campaigns", href: "/advertiser/campaigns/new", label: "Create Campaign", icon: PlusCircle },
      { section: "Campaigns", href: "/advertiser/creatives", label: "Creatives", icon: Layers },
      { section: "Finance & Reports", href: "/advertiser/wallet", label: "Wallet & Transactions", icon: Wallet },
      { section: "Finance & Reports", href: "/advertiser/conversions", label: "Conversions & Pixel", icon: FlaskConical },
      { section: "Finance & Reports", href: "/advertiser/analytics", label: "Analytics", icon: BarChart3 },
      { section: "Organization", href: "/advertiser/onboarding", label: "Organization Profile", icon: Building2 },
      { section: "Organization", href: "/organizations", label: "Switch Workspace", icon: LayoutDashboard },
      { section: "Organization", href: "/settings/security", label: "Security & MFA", icon: ShieldCheck },
    ];
  } else if (resolvedMode === "publisher") {
    portalTitle = "Publisher Portal";
    navItems = [
      { section: "Inventory", href: "/publisher", label: "Overview", icon: LayoutDashboard },
      { section: "Inventory", href: "/publisher/onboarding", label: "Organization Profile", icon: Building2 },
      { section: "Inventory", href: "/publisher/properties", label: "Properties", icon: Globe },
      { section: "Inventory", href: "/publisher/ad-units", label: "Ad Units & Placements", icon: Layers },
      { section: "Inventory", href: "/publisher/advertisements", label: "Published Ads Preview", icon: Eye },
      { section: "Integration", href: "/publisher/sdk-wizard", label: "SDK Integration", icon: Code2 },
      { section: "Reporting", href: "/publisher/analytics", label: "Analytics & Earnings", icon: BarChart3 },
      { section: "Account", href: "/organizations", label: "Switch Workspace", icon: Building2 },
      { section: "Account", href: "/settings/security", label: "Security & MFA", icon: ShieldCheck },
    ];
  } else {
    portalTitle = "AARISE ONE Ads";
    navItems = [
      { href: "/organizations", label: "Organizations", icon: Building2 },
      { href: "/advertiser", label: "Advertiser Portal", icon: Megaphone },
      { href: "/settings/security", label: "Security & MFA", icon: ShieldCheck },
    ];
    if (staffRoles.length > 0) {
      navItems.push({ href: "/admin", label: "Super Admin Portal", icon: ShieldAlert });
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Persistent Sandbox Banner */}
      <div className="bg-amber-950 text-amber-100 px-4 py-1.5 text-xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-medium">
          <span className="inline-block h-2 w-2 rounded-full bg-amber-400" />
          SANDBOX ENVIRONMENT — Market: IN • Currency: INR • Live Payments &amp; Payouts Disabled
        </div>
        <span className="text-amber-300">{portalTitle}</span>
      </div>

      {/* Mobile Navigation */}
      <nav className="md:hidden border-b border-slate-200 bg-white px-4 py-2 flex items-center gap-2 overflow-x-auto">
        {navItems.map((item) => {
          const active =
            item.href === "/admin" || item.href === "/advertiser" || item.href === "/publisher"
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium",
                active ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100",
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="flex flex-1">
        {/* Sidebar */}
        <aside className="hidden md:flex md:w-64 md:flex-col border-r border-slate-200 bg-white">
          <div className="px-5 py-4 border-b border-slate-100">
            <Link href="/" className="flex items-center gap-2">
              <LayoutDashboard className="h-5 w-5 text-brand-600" />
              <span className="font-bold text-slate-900 tracking-tight">{portalTitle}</span>
            </Link>
          </div>

          <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
            {navItems.map((item, idx) => {
              const Icon = item.icon;
              const prevSection = idx > 0 ? navItems[idx - 1]?.section : undefined;
              const showSection = item.section && item.section !== prevSection;
              const active =
                item.href === "/admin" ||
                item.href === "/advertiser" ||
                item.href === "/publisher"
                  ? pathname === item.href
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <React.Fragment key={item.href}>
                  {showSection && (
                    <p className="px-3 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {item.section}
                    </p>
                  )}
                  <Link
                    href={item.href}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-brand-50 text-brand-700"
                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </Link>
                </React.Fragment>
              );
            })}
          </nav>

          {resolvedMode !== "admin" && (
            <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/60">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1">
                <FlaskConical className="h-3 w-3" /> Dev Sandbox Demos
              </p>
              <div className="flex flex-col gap-1 text-xs">
                <Link href="/demo/advertisements" className="text-slate-600 hover:text-brand-600">
                  Banner &amp; Video Demo
                </Link>
                <Link href="/demo/publisher" className="text-slate-600 hover:text-brand-600">
                  External Publisher Demo
                </Link>
                <Link href="/demo/iwin" className="text-slate-600 hover:text-brand-600">
                  IWin First-Party Demo
                </Link>
              </div>
            </div>
          )}

          {user && (
            <div className="p-4 border-t border-slate-100 space-y-3">
              <div className="text-xs">
                <p className="font-semibold text-slate-900 truncate">{user.fullName}</p>
                <p className="text-slate-500 truncate">{user.email}</p>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <Badge variant={user.mfaEnabled ? "success" : "warning"}>
                    {user.mfaEnabled ? "MFA Enabled" : "MFA Off"}
                  </Badge>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={handleLogout}
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </Button>
            </div>
          )}
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-w-0">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
