"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default function AdvertiserWalletPage() {
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [orgs, setOrgs] = React.useState<Array<{ organizationId: string; displayName: string }>>([]);
  const [orgId, setOrgId] = React.useState("");
  const [wallet, setWallet] = React.useState<any>(null);
  const [transactions, setTransactions] = React.useState<any[]>([]);

  React.useEffect(() => {
    fetch("/api/v1/auth/me")
      .then((r) => {
        if (r.status === 401) {
          router.push("/login");
          return null;
        }
        return r.json();
      })
      .then((j) => {
        setUser(j?.data?.user ?? null);
        const adv = (j?.data?.organizations ?? []).filter((o: any) =>
          o.capabilities.includes("advertiser"),
        );
        setOrgs(adv);
        if (adv[0]) setOrgId(adv[0].organizationId);
      });
  }, [router]);

  const loadWallet = React.useCallback(async (id: string) => {
    if (!id) return;
    const [wRes, tRes] = await Promise.all([
      fetch(`/api/v1/organizations/${id}/finance/wallet`),
      fetch(`/api/v1/organizations/${id}/finance/transactions`),
    ]);
    if (wRes.ok) setWallet((await wRes.json()).data.wallet);
    if (tRes.ok) setTransactions((await tRes.json()).data.transactions ?? []);
  }, []);

  React.useEffect(() => {
    void loadWallet(orgId);
  }, [orgId, loadWallet]);

  async function depositSandbox() {
    if (!orgId) return;
    await fetch(`/api/v1/organizations/${orgId}/finance/sandbox-deposit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amountMinor: 100_000, idempotencyKey: `wallet-dep-${Date.now()}` }),
    });
    await loadWallet(orgId);
  }

  return (
    <AppShell user={user} portalMode="advertiser">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Advertiser Sandbox Wallet</h1>
            <p className="text-sm text-slate-600">
              Non-withdrawable sandbox balance and ledger transaction history (INR).
            </p>
          </div>
          {orgs.length > 0 && (
            <select
              value={orgId}
              onChange={(e) => setOrgId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {orgs.map((o) => (
                <option key={o.organizationId} value={o.organizationId}>
                  {o.displayName}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs text-slate-500 uppercase">Available Balance</p>
              <p className="mt-1 text-2xl font-bold">
                INR {((wallet?.availableMinor ?? 0) / 100).toFixed(2)}
              </p>
              <Button size="sm" variant="outline" className="mt-2" onClick={depositSandbox}>
                + INR 1,000 Sandbox
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs text-slate-500 uppercase">Reserved Balance</p>
              <p className="mt-1 text-2xl font-bold">
                INR {((wallet?.reservedMinor ?? 0) / 100).toFixed(2)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs text-slate-500 uppercase">Spent Balance</p>
              <p className="mt-1 text-2xl font-bold">
                INR {((wallet?.spentMinor ?? 0) / 100).toFixed(2)}
              </p>
              <Badge variant="info">Sandbox Mode</Badge>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Transaction History ({transactions.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {transactions.length === 0 ? (
              <p className="text-slate-500">No financial transactions yet.</p>
            ) : (
              transactions.map((t) => (
                <div key={t.id} className="flex items-center justify-between py-1.5 border-b border-slate-100">
                  <span>
                    <strong>{t.transactionType}</strong> • {t.referenceType}
                  </span>
                  <span>
                    INR {((t.amountMinor ?? 0) / 100).toFixed(2)} •{" "}
                    {new Date(t.createdAt).toISOString()}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
