"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

interface QueuePayload {
  advertiserProfiles: Array<{ id: string; displayName: string; countryCode: string }>;
  campaigns: Array<{ id: string; name: string; pricingModel: string; totalBudgetMinor: number; currency: string }>;
  creatives: Array<{ id: string; name: string; format: string; currentVersion: number }>;
}

export default function AdminModerationPage() {
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [staffRoles, setStaffRoles] = React.useState<string[]>([]);
  const [queue, setQueue] = React.useState<QueuePayload | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [msg, setMsg] = React.useState<string | null>(null);

  async function loadQueue() {
    setError(null);
    const res = await fetch("/api/v1/admin/moderation/queue");
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Access denied");
      return;
    }
    setQueue(json.data);
  }

  React.useEffect(() => {
    fetch("/api/v1/auth/me")
      .then((r) => {
        if (r.status === 401) {
          router.push("/login");
          return null;
        }
        return r.json();
      })
      .then((json) => {
        if (json?.data) {
          setUser(json.data.user);
          setStaffRoles(json.data.staffRoles ?? []);
          loadQueue();
        }
      });
  }, [router]);

  async function decide(
    kind: "advertisers" | "campaigns" | "creatives",
    id: string,
    decision: "approve" | "reject",
  ) {
    setError(null);
    setMsg(null);
    const res = await fetch(`/api/v1/admin/moderation/${kind}/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision,
        reasonCode: decision === "approve" ? "POLICY_COMPLIANT" : "POLICY_VIOLATION",
        notes:
          decision === "approve"
            ? "Approved after moderation review."
            : "Rejected during moderation review.",
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Moderation action failed");
      return;
    }
    setMsg(`Decision (${decision}) recorded.`);
    await loadQueue();
  }

  return (
    <AppShell user={user} staffRoles={staffRoles}>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-slate-900">Moderation Queue</h1>
        {error && <Alert variant="error">{error}</Alert>}
        {msg && <Alert variant="success">{msg}</Alert>}

        {queue && (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Pending Advertiser Profiles ({queue.advertiserProfiles.length})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100">
                {queue.advertiserProfiles.map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between">
                    <div>
                      <span className="font-medium">{p.displayName}</span>{" "}
                      <Badge variant="info">{p.countryCode}</Badge>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => decide("advertisers", p.id, "approve")}>
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => decide("advertisers", p.id, "reject")}
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Pending Campaigns ({queue.campaigns.length})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100">
                {queue.campaigns.map((c) => (
                  <div key={c.id} className="py-3 flex items-center justify-between">
                    <div>
                      <span className="font-medium">{c.name}</span>{" "}
                      <Badge variant="info">{c.pricingModel.toUpperCase()}</Badge>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => decide("campaigns", c.id, "approve")}>
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => decide("campaigns", c.id, "reject")}
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Pending Creatives ({queue.creatives.length})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100">
                {queue.creatives.map((cr) => (
                  <div key={cr.id} className="py-3 flex items-center justify-between">
                    <div>
                      <span className="font-medium">{cr.name}</span>{" "}
                      <Badge variant="info">
                        {cr.format} v{cr.currentVersion}
                      </Badge>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => decide("creatives", cr.id, "approve")}>
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => decide("creatives", cr.id, "reject")}
                      >
                        Reject
                      </Button>
                    </div>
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
