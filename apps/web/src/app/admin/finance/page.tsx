"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";

export default function AdminFinancePage() {
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [staffRoles, setStaffRoles] = React.useState<string[]>([]);
  const [data, setData] = React.useState<any>(null);
  const [reconMsg, setReconMsg] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function loadAll() {
    const me = await fetch("/api/v1/auth/me");
    if (me.status === 401) {
      router.push("/login");
      return;
    }
    const meJ = await me.json();
    setUser(meJ?.data?.user ?? null);
    setStaffRoles(meJ?.data?.staffRoles ?? []);

    const res = await fetch("/api/v1/admin/finance/overview");
    const j = await res.json();
    if (!res.ok) {
      setError(j?.error?.message ?? "Failed to load finance console");
      return;
    }
    setData(j.data);
  }

  React.useEffect(() => {
    void loadAll();
  }, []);

  async function runReconcile() {
    setReconMsg(null);
    const res = await fetch("/api/v1/admin/finance/reconcile", { method: "POST" });
    const j = await res.json();
    if (res.ok) {
      setReconMsg(
        `Reconciliation complete: ${j.data.findings?.length ?? 0} findings (reconciled=${j.data.reconciled})`,
      );
      await loadAll();
    } else {
      setError(j?.error?.message ?? "Reconciliation failed");
    }
  }

  return (
    <AppShell user={user} staffRoles={staffRoles} portalMode="admin">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Finance &amp; Ledger Console</h1>
            <p className="text-sm text-slate-600">
              Immutable double-entry ledger, sandbox wallets, publisher earnings, and reconciliation.
            </p>
          </div>
          <Button onClick={runReconcile}>Run Financial Reconciliation</Button>
        </div>

        {error && <Alert variant="error">{error}</Alert>}
        {reconMsg && <Alert variant="success">{reconMsg}</Alert>}

        {data && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Wallets</p>
                  <p className="mt-1 text-2xl font-bold">{data.wallets?.length ?? 0}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Ledger Transactions</p>
                  <p className="mt-1 text-2xl font-bold">{data.recentTransactions?.length ?? 0}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Refunds</p>
                  <p className="mt-1 text-2xl font-bold">{data.refunds?.length ?? 0}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-5">
                  <p className="text-xs text-slate-500 uppercase">Payout Requests</p>
                  <p className="mt-1 text-2xl font-bold">{data.payoutRequests?.length ?? 0}</p>
                  <Badge variant="info">Live Payouts Disabled</Badge>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Advertiser Sandbox Wallets ({data.wallets?.length ?? 0})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {(data.wallets ?? []).map((w: any) => (
                  <div key={w.id} className="flex items-center justify-between py-1.5 border-b border-slate-100">
                    <span className="font-mono">{w.organizationId}</span>
                    <span>
                      Avail: INR {(w.availableMinor / 100).toFixed(2)} • Reserved: INR{" "}
                      {(w.reservedMinor / 100).toFixed(2)} • Spent: INR{" "}
                      {(w.spentMinor / 100).toFixed(2)}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </AppShell>
  );
}
