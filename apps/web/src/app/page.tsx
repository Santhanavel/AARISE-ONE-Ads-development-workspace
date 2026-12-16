import Link from "next/link";
import { ShieldCheck, Building2, Megaphone, Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <div className="bg-amber-950 text-amber-100 px-4 py-1.5 text-xs text-center font-medium">
        SANDBOX ENVIRONMENT — Market: India (IN) • Currency: INR • Live Payments & Payouts Disabled
      </div>

      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-lg bg-brand-600 text-white font-bold flex items-center justify-center text-sm">
              A1
            </span>
            <span className="font-bold text-slate-900 text-lg tracking-tight">
              AARISE ONE Ads
            </span>
            <Badge variant="info">Local Sandbox</Badge>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="outline" asChild>
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild>
              <Link href="/register">Create account</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto px-6 py-14 space-y-12">
        <section className="max-w-3xl space-y-4">
          <h1 className="text-4xl font-bold tracking-tight text-slate-900">
            Independent Advertising Network for Advertisers &amp; Publishers
          </h1>
          <p className="text-lg text-slate-600">
            AARISE ONE Ads connects verified advertisers with approved first-party and external
            publishers through multi-tenant workspaces, rules-based ad delivery, and an
            auditable financial ledger.
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            <Button size="lg" asChild>
              <Link href="/organizations">Open Workspaces</Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/login">Sign in to existing account</Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/demo/publisher">External Publisher Demo</Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/demo/iwin">IWin Portal Demo</Link>
            </Button>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-brand-600" />
                Multi-Tenant Organizations
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600">
              One identity can belong to multiple advertiser and publisher organizations with
              strictly scoped RBAC permissions and append-only audit trails.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Megaphone className="h-5 w-5 text-brand-600" />
                Advertiser &amp; Publisher Portals
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600">
              Separate workspaces for campaign management and publisher inventory monetization.
              First-party publishers (including IWin) use the same public contracts.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-brand-600" />
                Security &amp; Ledger Readiness
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600">
              TOTP MFA support, market enablement controls (IN / INR sandbox), and integer
              minor-unit accounting primitives.
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}
