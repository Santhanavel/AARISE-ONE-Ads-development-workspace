"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

function AdUnitsInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const orgId = searchParams.get("orgId") ?? "";

  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [properties, setProperties] = React.useState<
    Array<{ id: string; displayName: string; approvalStatus: string }>
  >([]);
  const [adUnits, setAdUnits] = React.useState<
    Array<{
      id: string;
      name: string;
      placementType: string;
      approvalStatus: string;
      testModeEnabled: boolean;
    }>
  >([]);
  const [propertyId, setPropertyId] = React.useState("");
  const [name, setName] = React.useState("");
  const [placementType, setPlacementType] = React.useState<
    "banner" | "video" | "native_card" | "text_block" | "sponsored_listing"
  >("native_card");
  const [error, setError] = React.useState<string | null>(null);

  async function loadAll() {
    if (!orgId) return;
    const [pRes, uRes] = await Promise.all([
      fetch(`/api/v1/organizations/${orgId}/properties`),
      fetch(`/api/v1/organizations/${orgId}/ad-units`),
    ]);
    if (pRes.ok) {
      const pj = await pRes.json();
      const approved = (pj.data.properties ?? []).filter(
        (p: { approvalStatus: string }) => p.approvalStatus === "approved",
      );
      setProperties(approved);
      if (!propertyId && approved[0]) setPropertyId(approved[0].id);
    }
    if (uRes.ok) {
      const uj = await uRes.json();
      setAdUnits(uj.data.adUnits ?? []);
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
      .then((json) => setUser(json?.data?.user ?? null));
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch(`/api/v1/organizations/${orgId}/ad-units`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        propertyId,
        name,
        placementType,
        supportedFormats: [
          placementType === "banner"
            ? "image_banner"
            : placementType === "video"
              ? "video"
              : placementType === "native_card"
                ? "native"
                : placementType === "text_block"
                  ? "text"
                  : "sponsored_listing",
        ],
        testModeEnabled: true,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to create ad unit");
      return;
    }
    setName("");
    await loadAll();
  }

  async function unitAction(id: string, action: "submit" | "duplicate" | "archive") {
    await fetch(`/api/v1/organizations/${orgId}/ad-units/${id}/${action}`, { method: "POST" });
    await loadAll();
  }

  return (
    <AppShell user={user}>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-slate-900">Ad Units &amp; Placements</h1>
        {error && <Alert variant="error">{error}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>Create Ad Unit</CardTitle>
          </CardHeader>
          <CardContent>
            {properties.length === 0 ? (
              <p className="text-sm text-slate-500">
                An approved property is required before creating ad units.
              </p>
            ) : (
              <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <Label htmlFor="propertyId">Approved Property</Label>
                  <select
                    id="propertyId"
                    value={propertyId}
                    onChange={(e) => setPropertyId(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.displayName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label htmlFor="name">Ad unit name</Label>
                  <Input
                    id="name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Dashboard Sidebar Card"
                  />
                </div>
                <div>
                  <Label htmlFor="placementType">Placement type</Label>
                  <select
                    id="placementType"
                    value={placementType}
                    onChange={(e) =>
                      setPlacementType(
                        e.target.value as
                          | "banner"
                          | "video"
                          | "native_card"
                          | "text_block"
                          | "sponsored_listing",
                      )
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="native_card">Native Card</option>
                    <option value="banner">Banner</option>
                    <option value="video">Video</option>
                    <option value="text_block">Text Block</option>
                    <option value="sponsored_listing">Sponsored Listing</option>
                  </select>
                </div>
                <div className="md:col-span-3">
                  <Button type="submit">Create Ad Unit</Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Ad Units ({adUnits.length})</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100">
            {adUnits.map((u) => (
              <div key={u.id} className="py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{u.name}</span>
                  <Badge variant="neutral">{u.placementType}</Badge>
                  <Badge variant={u.approvalStatus === "approved" ? "success" : "warning"}>
                    {u.approvalStatus}
                  </Badge>
                  {u.testModeEnabled && <Badge variant="info">Test Mode</Badge>}
                </div>
                <div className="flex gap-2">
                  {["draft", "rejected"].includes(u.approvalStatus) && (
                    <Button size="sm" onClick={() => unitAction(u.id, "submit")}>
                      Submit
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => unitAction(u.id, "duplicate")}>
                    Duplicate
                  </Button>
                  {u.approvalStatus !== "archived" && (
                    <Button size="sm" variant="ghost" onClick={() => unitAction(u.id, "archive")}>
                      Archive
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

export default function PublisherAdUnitsPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}>
      <AdUnitsInner />
    </React.Suspense>
  );
}
