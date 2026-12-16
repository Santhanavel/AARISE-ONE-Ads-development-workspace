"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";

function NewCampaignInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const orgId = searchParams.get("orgId") ?? "";

  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [name, setName] = React.useState("");
  const [objective, setObjective] = React.useState<"awareness" | "traffic" | "promotion">("traffic");
  const [pricingModel, setPricingModel] = React.useState<"cpc" | "cpm" | "fixed_placement">("cpc");
  const [unitPriceMinor, setUnitPriceMinor] = React.useState("500");
  const [totalBudgetMinor, setTotalBudgetMinor] = React.useState("50000");
  const [dailyBudgetMinor, setDailyBudgetMinor] = React.useState("10000");
  const [fixedPlacementRef, setFixedPlacementRef] = React.useState("");
  const [timezone, setTimezone] = React.useState("Asia/Kolkata");
  const [startAt, setStartAt] = React.useState(
    new Date(Date.now() + 3600_000).toISOString().slice(0, 16),
  );
  const [endAt, setEndAt] = React.useState(
    new Date(Date.now() + 86400_000 * 7).toISOString().slice(0, 16),
  );
  const [contextualTopicsInput, setContextualTopicsInput] = React.useState("tnpsc, ssc, upsc");
  const [excludedTopicsInput, setExcludedTopicsInput] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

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
  }, [router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch(`/api/v1/organizations/${orgId}/campaigns`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        objective,
        pricingModel,
        currency: "INR",
        unitPriceMinor: Number(unitPriceMinor),
        totalBudgetMinor: Number(totalBudgetMinor),
        dailyBudgetMinor:
          pricingModel === "fixed_placement" || !dailyBudgetMinor
            ? null
            : Number(dailyBudgetMinor),
        fixedPlacementRef:
          pricingModel === "fixed_placement" ? fixedPlacementRef : null,
        startAt: new Date(startAt).toISOString(),
        endAt: new Date(endAt).toISOString(),
        timezone,
        targeting: {
          countries: ["IN"],
          languages: ["en"],
          devices: ["desktop", "mobile"],
          contextualCategories: ["general", "education"],
          contextualTopics: contextualTopicsInput
            .split(",")
            .map((s) => s.trim().toLowerCase())
            .filter((s) => s.length >= 2),
          excludedTopics: excludedTopicsInput
            .split(",")
            .map((s) => s.trim().toLowerCase())
            .filter((s) => s.length >= 2),
        },
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to create campaign");
      return;
    }
    router.push("/advertiser");
  }

  return (
    <AppShell user={user}>
      <div className="space-y-6 max-w-2xl">
        <h1 className="text-2xl font-bold text-slate-900">Create Campaign</h1>
        {error && <Alert variant="error">{error}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>Campaign Configuration (INR Minor Units)</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} className="space-y-4">
              <div>
                <Label htmlFor="name">Campaign name</Label>
                <Input
                  id="name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Spring Launch Search & Banner"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="objective">Objective</Label>
                  <select
                    id="objective"
                    value={objective}
                    onChange={(e) =>
                      setObjective(e.target.value as "awareness" | "traffic" | "promotion")
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="traffic">Traffic</option>
                    <option value="awareness">Awareness</option>
                    <option value="promotion">Promotion</option>
                  </select>
                </div>
                <div>
                  <Label htmlFor="pricingModel">Pricing model</Label>
                  <select
                    id="pricingModel"
                    value={pricingModel}
                    onChange={(e) =>
                      setPricingModel(e.target.value as "cpc" | "cpm" | "fixed_placement")
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="cpc">CPC (Cost Per Click)</option>
                    <option value="cpm">CPM (Cost Per 1,000 Impressions)</option>
                    <option value="fixed_placement">Fixed Placement</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <Label htmlFor="unitPriceMinor">Unit price (paise)</Label>
                  <Input
                    id="unitPriceMinor"
                    type="number"
                    required
                    value={unitPriceMinor}
                    onChange={(e) => setUnitPriceMinor(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="totalBudgetMinor">Total budget (paise)</Label>
                  <Input
                    id="totalBudgetMinor"
                    type="number"
                    required
                    value={totalBudgetMinor}
                    onChange={(e) => setTotalBudgetMinor(e.target.value)}
                  />
                </div>
                {pricingModel !== "fixed_placement" && (
                  <div>
                    <Label htmlFor="dailyBudgetMinor">Daily budget (paise)</Label>
                    <Input
                      id="dailyBudgetMinor"
                      type="number"
                      value={dailyBudgetMinor}
                      onChange={(e) => setDailyBudgetMinor(e.target.value)}
                    />
                  </div>
                )}
              </div>

              {pricingModel === "fixed_placement" && (
                <div>
                  <Label htmlFor="fixedPlacementRef">Fixed placement reference</Label>
                  <Input
                    id="fixedPlacementRef"
                    required
                    value={fixedPlacementRef}
                    onChange={(e) => setFixedPlacementRef(e.target.value)}
                    placeholder="slot_homepage_hero"
                  />
                </div>
              )}

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <Label htmlFor="timezone">Authoritative Timezone</Label>
                  <select
                    id="timezone"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                    <option value="UTC">UTC</option>
                  </select>
                </div>
                <div>
                  <Label htmlFor="startAt">Start</Label>
                  <Input
                    id="startAt"
                    type="datetime-local"
                    required
                    value={startAt}
                    onChange={(e) => setStartAt(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="endAt">End</Label>
                  <Input
                    id="endAt"
                    type="datetime-local"
                    required
                    value={endAt}
                    onChange={(e) => setEndAt(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="contextualTopics">Contextual Topics (comma-separated)</Label>
                  <Input
                    id="contextualTopics"
                    value={contextualTopicsInput}
                    onChange={(e) => setContextualTopicsInput(e.target.value)}
                    placeholder="tnpsc, ssc, upsc, study_material"
                  />
                </div>
                <div>
                  <Label htmlFor="excludedTopics">Excluded Topics (comma-separated)</Label>
                  <Input
                    id="excludedTopics"
                    value={excludedTopicsInput}
                    onChange={(e) => setExcludedTopicsInput(e.target.value)}
                    placeholder="gambling, crypto"
                  />
                </div>
              </div>

              <Button type="submit">Create Draft Campaign</Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

export default function NewCampaignPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}>
      <NewCampaignInner />
    </React.Suspense>
  );
}
