import Link from "next/link";
import { redirect } from "next/navigation";
import { getSuperAdminOverview } from "@aarise/admin";
import { AppShell } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDb, getOptionalAuth } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function AdminPortalPage() {
  const db = await getDb();
  const auth = await getOptionalAuth(db);
  if (!auth) redirect("/login");

  const hasStaffRole = auth.staffRoles.length > 0;
  const mfaVerified = Boolean(auth.session.mfaVerifiedAt);

  let overview = null;
  if (hasStaffRole && mfaVerified) {
    try {
      overview = await getSuperAdminOverview(db, auth.staffRoles, mfaVerified);
    } catch {
      overview = null;
    }
  }

  return (
    <AppShell user={auth.user} staffRoles={auth.staffRoles}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Super Admin Operations</h1>
            <p className="text-sm text-slate-600">
              Network health, moderation, fraud, finance reconciliation, and kill switches (TZ: UTC).
            </p>
          </div>
          {overview && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" asChild>
                <Link href="/admin/moderation">Moderation Queue</Link>
              </Button>
            </div>
          )}
        </div>

        {!hasStaffRole ? (
          <Alert variant="error">
            Access denied: Your account does not hold any network staff role.
          </Alert>
        ) : !mfaVerified ? (
          <Alert variant="warning">
            MFA verification required: Staff actions require an MFA-verified session. Enable
            MFA under Security &amp; MFA and sign in with your TOTP code.
          </Alert>
        ) : overview ? (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Advertisers / Publishers</p>
                  <p className="mt-1 text-2xl font-bold">
                    {overview.totals.advertisers} / {overview.totals.publishers}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Properties / Ad Units</p>
                  <p className="mt-1 text-2xl font-bold">
                    {overview.totals.properties} / {overview.totals.adUnits}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Valid Impr / Clicks</p>
                  <p className="mt-1 text-2xl font-bold">
                    {overview.totals.validImpressions} / {overview.totals.validClicks}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Reconciliation Status</p>
                  <div className="mt-2">
                    <Badge variant={overview.finance.reconciled ? "success" : "danger"}>
                      {overview.finance.reconciled
                        ? "Reconciled (0 findings)"
                        : `${overview.finance.reconciliationFindingsCount} findings`}
                    </Badge>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Sandbox Finance Summary ({overview.finance.currency})</CardTitle>
                </CardHeader>
                <CardContent className="text-sm space-y-1 text-slate-700">
                  <p>
                    Advertiser Available: INR{" "}
                    {(overview.finance.advertiserAvailableMinor / 100).toFixed(2)}
                  </p>
                  <p>
                    Advertiser Reserved: INR{" "}
                    {(overview.finance.advertiserReservedMinor / 100).toFixed(2)}
                  </p>
                  <p>
                    Publisher Earnings: INR{" "}
                    {(overview.finance.publisherEarningsMinor / 100).toFixed(2)}
                  </p>
                  <p>
                    Platform Revenue: INR{" "}
                    {(overview.finance.platformRevenueMinor / 100).toFixed(2)}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Markets &amp; Emergency Controls</CardTitle>
                </CardHeader>
                <CardContent className="text-sm space-y-2">
                  <div className="flex flex-wrap gap-2">
                    {overview.markets.map((m) => (
                      <Badge key={m.countryCode} variant={m.isEnabled ? "success" : "neutral"}>
                        {m.countryCode}: {m.isEnabled ? m.defaultCurrency : "Disabled"}
                      </Badge>
                    ))}
                  </div>
                  <p className="text-xs text-slate-500">
                    Open Support Tickets: {overview.totals.openSupportTickets} • IVT Cases:{" "}
                    {overview.totals.ivtCases}
                  </p>
                </CardContent>
              </Card>
            </div>
          </>
        ) : (
          <Alert variant="error">Unable to load Super Admin overview.</Alert>
        )}
      </div>
    </AppShell>
  );
}
