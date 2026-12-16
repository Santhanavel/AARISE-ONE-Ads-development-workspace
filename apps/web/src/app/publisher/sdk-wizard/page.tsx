"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

interface PropertyRow {
  id: string;
  displayName: string;
  domainOrPackage: string;
  approvalStatus: string;
  audienceContext: string;
}

interface AdUnitRow {
  id: string;
  propertyId: string;
  name: string;
  placementType: string;
  supportedFormats: string[];
  approvalStatus: string;
}

type Framework = "html" | "react" | "nextjs" | "vue";

function SdkWizardInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const orgId = searchParams.get("orgId") ?? "";

  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [properties, setProperties] = React.useState<PropertyRow[]>([]);
  const [adUnits, setAdUnits] = React.useState<AdUnitRow[]>([]);
  const [selectedPropId, setSelectedPropId] = React.useState("");
  const [selectedUnitId, setSelectedUnitId] = React.useState("");
  const [framework, setFramework] = React.useState<Framework>("html");
  const [copied, setCopied] = React.useState(false);
  const [healthResult, setHealthResult] = React.useState<string | null>(null);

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

    if (!orgId) return;
    Promise.all([
      fetch(`/api/v1/organizations/${orgId}/properties`),
      fetch(`/api/v1/organizations/${orgId}/ad-units`),
    ]).then(async ([pRes, uRes]) => {
      if (pRes.ok) {
        const pj = await pRes.json();
        const list = (pj.data.properties ?? []) as PropertyRow[];
        setProperties(list);
        const firstApproved = list.find((p) => p.approvalStatus === "approved") ?? list[0];
        if (firstApproved) setSelectedPropId(firstApproved.id);
      }
      if (uRes.ok) {
        const uj = await uRes.json();
        setAdUnits(uj.data.adUnits ?? []);
      }
    });
  }, [orgId, router]);

  const matchingUnits = adUnits.filter((u) => u.propertyId === selectedPropId);
  React.useEffect(() => {
    const first = matchingUnits.find((u) => u.approvalStatus === "approved") ?? matchingUnits[0];
    setSelectedUnitId(first?.id ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPropId, adUnits.length]);

  const selectedProp = properties.find((p) => p.id === selectedPropId);
  const selectedUnit = matchingUnits.find((u) => u.id === selectedUnitId);
  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

  function buildSnippet(): string {
    if (!orgId || !selectedPropId || !selectedUnitId) {
      return "// Select an approved property and ad unit to generate integration code.";
    }
    if (framework === "html") {
      return `<div id="aarise-ad-slot"></div>
<script>
  window.AariseAds = window.AariseAds || [];
  window.AariseAds.push({
    action: "init",
    config: {
      apiBaseUrl: "${origin}",
      publisherId: "${orgId}",
      propertyId: "${selectedPropId}",
      testMode: true
    }
  });
  window.AariseAds.push({
    action: "render",
    slot: {
      adUnitId: "${selectedUnitId}",
      container: "#aarise-ad-slot",
      supportedFormats: ${JSON.stringify(selectedUnit?.supportedFormats ?? ["native"])},
      contextCategory: "education"
    }
  });
</script>
<script src="${origin}/sdk/v1/aarise.js" async></script>`;
    }
    if (framework === "react" || framework === "nextjs") {
      return `"use client";
import { useEffect, useRef } from "react";
import { createAariseClient } from "@aarise/sdk-web";

export function AariseAdSlot() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const client = createAariseClient({
      apiBaseUrl: "${origin}",
      publisherId: "${orgId}",
      propertyId: "${selectedPropId}",
      testMode: true,
    });
    return client.mountSlot({
      adUnitId: "${selectedUnitId}",
      container: ref.current,
      supportedFormats: ${JSON.stringify(selectedUnit?.supportedFormats ?? ["native"])},
      contextCategory: "education",
    });
  }, []);

  return <div ref={ref} />;
}`;
    }
    return `<template>
  <div ref="adContainer" />
</template>
<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { createAariseClient } from "@aarise/sdk-web";

const adContainer = ref<HTMLElement | null>(null);
let cleanup: (() => void) | null = null;

onMounted(() => {
  if (!adContainer.value) return;
  const client = createAariseClient({
    apiBaseUrl: "${origin}",
    publisherId: "${orgId}",
    propertyId: "${selectedPropId}",
    testMode: true,
  });
  cleanup = client.mountSlot({
    adUnitId: "${selectedUnitId}",
    container: adContainer.value,
    supportedFormats: ${JSON.stringify(selectedUnit?.supportedFormats ?? ["native"])},
    contextCategory: "education",
  });
});

onUnmounted(() => cleanup?.());
</script>`;
  }

  async function runHealthCheck() {
    setHealthResult("Testing delivery endpoint...");
    const res = await fetch("/api/v1/delivery/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        publisherId: orgId,
        propertyId: selectedPropId,
        adUnitId: selectedUnitId,
        sdkVersion: "1.0.0",
        supportedFormats: selectedUnit?.supportedFormats ?? ["native"],
        contextCategory: "education",
        countryCode: "IN",
        deviceClass: "desktop",
        placementContext: "general",
        testMode: true,
        requestNonce: `wizard-${Date.now()}`,
        requestTimestamp: new Date().toISOString(),
      }),
    });
    const json = await res.json();
    setHealthResult(JSON.stringify(json, null, 2));
  }

  return (
    <AppShell user={user}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Publisher SDK Integration Wizard</h1>
          <p className="text-sm text-slate-600">
            Generate working integration code from your registered properties and ad units.
          </p>
        </div>

        {orgId && properties.length === 0 && (
          <Alert variant="info">
            No properties found for this publisher organization.{" "}
            <Link href={`/publisher/properties?orgId=${orgId}`} className="font-semibold underline">
              Register, verify, and submit a property first
            </Link>
            .
          </Alert>
        )}

        {orgId && properties.length > 0 && adUnits.length === 0 && (
          <Alert variant="info">
            No ad units found for the selected property.{" "}
            <Link href={`/publisher/ad-units?orgId=${orgId}`} className="font-semibold underline">
              Create and submit an ad unit
            </Link>{" "}
            to generate SDK integration code.
          </Alert>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Steps 1–3: Select Property, Ad Unit &amp; Framework</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700">1. Property</label>
              <select
                value={selectedPropId}
                onChange={(e) => setSelectedPropId(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.displayName} ({p.approvalStatus})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">2. Ad Unit</label>
              <select
                value={selectedUnitId}
                onChange={(e) => setSelectedUnitId(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {matchingUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.approvalStatus})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">3. Framework</label>
              <select
                value={framework}
                onChange={(e) => setFramework(e.target.value as Framework)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="html">Plain HTML / JS (aarise.js)</option>
                <option value="react">React</option>
                <option value="nextjs">Next.js</option>
                <option value="vue">Vue 3</option>
              </select>
            </div>
          </CardContent>
        </Card>

        {selectedProp && selectedProp.approvalStatus !== "approved" && (
          <Alert variant="warning">
            Property status is <strong>{selectedProp.approvalStatus}</strong>. Production and
            test delivery require the property and ad unit to be approved by Super Admin.
          </Alert>
        )}

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Steps 4–6: Generated Integration Code (Test Mode)</CardTitle>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  navigator.clipboard.writeText(buildSnippet());
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                {copied ? "Copied!" : "Copy Code"}
              </Button>
              {selectedPropId && selectedUnitId && (
                <Button size="sm" asChild>
                  <Link
                    href={`/demo/publisher?publisherId=${orgId}&propertyId=${selectedPropId}&adUnitId=${selectedUnitId}`}
                  >
                    Open Live Demo Page
                  </Link>
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <pre className="rounded-lg bg-slate-900 text-slate-100 p-4 text-xs overflow-x-auto">
              {buildSnippet()}
            </pre>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Steps 7–8: Integration Health &amp; Diagnostics</CardTitle>
            <Button
              size="sm"
              disabled={!selectedPropId || !selectedUnitId}
              onClick={runHealthCheck}
            >
              Run Delivery Check
            </Button>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-slate-600">
            <div className="flex flex-wrap gap-2">
              <Badge variant="info">SDK: aarise.js v1.0.0</Badge>
              <Badge variant="neutral">Safe DOM: textContent only</Badge>
              <Badge variant="neutral">Impression: &ge;50% for 1,000ms</Badge>
            </div>
            {healthResult && (
              <pre className="rounded-lg bg-slate-100 p-3 text-xs overflow-x-auto">
                {healthResult}
              </pre>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

export default function SdkWizardPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}>
      <SdkWizardInner />
    </React.Suspense>
  );
}
