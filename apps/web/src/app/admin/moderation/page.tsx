"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

interface AdvQueuePayload {
  advertiserProfiles: Array<{ id: string; displayName: string; countryCode: string }>;
  campaigns: Array<{ id: string; name: string; pricingModel: string; totalBudgetMinor: number; currency: string }>;
  creatives: Array<{ id: string; name: string; format: string; currentVersion: number }>;
}

interface PubQueuePayload {
  publisherProfiles: Array<{ id: string; displayName: string; countryCode: string }>;
  properties: Array<{ id: string; displayName: string; domainOrPackage: string; audienceContext: string }>;
  adUnits: Array<{ id: string; name: string; placementType: string }>;
}

export default function AdminModerationPage() {
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [staffRoles, setStaffRoles] = React.useState<string[]>([]);
  const [advQueue, setAdvQueue] = React.useState<AdvQueuePayload | null>(null);
  const [pubQueue, setPubQueue] = React.useState<PubQueuePayload | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [msg, setMsg] = React.useState<string | null>(null);

  async function loadQueue() {
    setError(null);
    const [aRes, pRes] = await Promise.all([
      fetch("/api/v1/admin/moderation/queue"),
      fetch("/api/v1/admin/moderation/publishers/queue"),
    ]);
    if (aRes.ok) {
      const aj = await aRes.json();
      setAdvQueue(aj.data);
    } else {
      const err = await aRes.json();
      setError(err?.error?.message ?? "Access denied");
    }
    if (pRes.ok) {
      const pj = await pRes.json();
      setPubQueue(pj.data);
    }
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

  async function decide(endpoint: string, decision: "approve" | "reject") {
    setError(null);
    setMsg(null);
    const res = await fetch(endpoint, {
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
        <h1 className="text-2xl font-bold text-slate-900">Unified Moderation Queue</h1>
        {error && <Alert variant="error">{error}</Alert>}
        {msg && <Alert variant="success">{msg}</Alert>}

        {advQueue && (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Pending Advertiser Profiles ({advQueue.advertiserProfiles.length})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100">
                {advQueue.advertiserProfiles.map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between">
                    <div>
                      <span className="font-medium">{p.displayName}</span>{" "}
                      <Badge variant="info">{p.countryCode}</Badge>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() =>
                          decide(`/api/v1/admin/moderation/advertisers/${p.id}`, "approve")
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          decide(`/api/v1/admin/moderation/advertisers/${p.id}`, "reject")
                        }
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
                <CardTitle>Pending Campaigns ({advQueue.campaigns.length})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100">
                {advQueue.campaigns.map((c) => (
                  <div key={c.id} className="py-3 flex items-center justify-between">
                    <div>
                      <span className="font-medium">{c.name}</span>{" "}
                      <Badge variant="info">{c.pricingModel.toUpperCase()}</Badge>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() =>
                          decide(`/api/v1/admin/moderation/campaigns/${c.id}`, "approve")
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          decide(`/api/v1/admin/moderation/campaigns/${c.id}`, "reject")
                        }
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
                <CardTitle>Pending Creatives ({advQueue.creatives.length})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100">
                {advQueue.creatives.map((cr) => (
                  <div key={cr.id} className="py-3 flex items-center justify-between">
                    <div>
                      <span className="font-medium">{cr.name}</span>{" "}
                      <Badge variant="info">
                        {cr.format} v{cr.currentVersion}
                      </Badge>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() =>
                          decide(`/api/v1/admin/moderation/creatives/${cr.id}`, "approve")
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          decide(`/api/v1/admin/moderation/creatives/${cr.id}`, "reject")
                        }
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

        {pubQueue && (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Pending Publisher Profiles ({pubQueue.publisherProfiles.length})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100">
                {pubQueue.publisherProfiles.map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between">
                    <div>
                      <span className="font-medium">{p.displayName}</span>{" "}
                      <Badge variant="info">{p.countryCode}</Badge>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() =>
                          decide(
                            `/api/v1/admin/moderation/publishers/profiles/${p.id}`,
                            "approve",
                          )
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          decide(
                            `/api/v1/admin/moderation/publishers/profiles/${p.id}`,
                            "reject",
                          )
                        }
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
                <CardTitle>Pending Publisher Properties ({pubQueue.properties.length})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100">
                {pubQueue.properties.map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between">
                    <div>
                      <span className="font-medium">{p.displayName}</span>{" "}
                      <Badge variant="neutral">{p.domainOrPackage}</Badge>{" "}
                      <Badge variant="info">{p.audienceContext}</Badge>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() =>
                          decide(
                            `/api/v1/admin/moderation/publishers/properties/${p.id}`,
                            "approve",
                          )
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          decide(
                            `/api/v1/admin/moderation/publishers/properties/${p.id}`,
                            "reject",
                          )
                        }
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
                <CardTitle>Pending Ad Units ({pubQueue.adUnits.length})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100">
                {pubQueue.adUnits.map((u) => (
                  <div key={u.id} className="py-3 flex items-center justify-between">
                    <div>
                      <span className="font-medium">{u.name}</span>{" "}
                      <Badge variant="neutral">{u.placementType}</Badge>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() =>
                          decide(
                            `/api/v1/admin/moderation/publishers/ad-units/${u.id}`,
                            "approve",
                          )
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          decide(
                            `/api/v1/admin/moderation/publishers/ad-units/${u.id}`,
                            "reject",
                          )
                        }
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
