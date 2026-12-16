"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  LayoutDashboard,
  Megaphone,
  Globe,
  ShieldCheck,
  ShieldAlert,
  LogOut,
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
  children: React.ReactNode;
}

export function AppShell({ user, staffRoles = [], children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const navItems = [
    { href: "/organizations", label: "Organizations", icon: Building2 },
    { href: "/advertiser", label: "Advertiser Workspace", icon: Megaphone },
    { href: "/publisher", label: "Publisher Workspace", icon: Globe },
    { href: "/settings/security", label: "Security & MFA", icon: ShieldCheck },
  ];

  if (staffRoles.length > 0) {
    navItems.push({ href: "/admin", label: "Network Admin", icon: ShieldAlert });
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Persistent Sandbox Banner */}
      <div className="bg-amber-950 text-amber-100 px-4 py-1.5 text-xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-medium">
          <span className="inline-block h-2 w-2 rounded-full bg-amber-400" />
          SANDBOX ENVIRONMENT — Market: IN • Currency: INR • Live Payments & Payouts Disabled
        </div>
        <span className="text-amber-300">Phase 1 Core Foundation</span>
      </div>

      <div className="flex flex-1">
        {/* Sidebar */}
        <aside className="hidden md:flex md:w-64 md:flex-col border-r border-slate-200 bg-white">
          <div className="px-5 py-4 border-b border-slate-100">
            <Link href="/" className="flex items-center gap-2">
              <LayoutDashboard className="h-5 w-5 text-brand-600" />
              <span className="font-bold text-slate-900 tracking-tight">AARISE ONE Ads</span>
            </Link>
          </div>

          <nav className="flex-1 p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-brand-50 text-brand-700"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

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
