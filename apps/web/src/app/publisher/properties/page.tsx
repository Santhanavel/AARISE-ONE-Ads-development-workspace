"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { STANDARD_AD_CATEGORIES } from "@aarise/contracts";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

interface PropertyRow {
  id: string;
  displayName: string;
  propertyType: string;
  domainOrPackage: string;
  audienceContext: string;
  ownershipVerificationStatus: string;
  approvalStatus: string;
}

function PropertiesInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const orgId = searchParams.get("orgId") ?? "";

  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [properties, setProperties] = React.useState<PropertyRow[]>([]);
  const [displayName, setDisplayName] = React.useState("");
  const [propertyType, setPropertyType] = React.useState<"website" | "android_app" | "ios_app">(
    "website",
  );
  const [domainOrPackage, setDomainOrPackage] = React.useState("");
  const [audienceContext, setAudienceContext] = React.useState<
    "general" | "student_portal" | "institute_portal"
  >("general");
  const [challengeInfo, setChallengeInfo] = React.useState<{
    propertyId: string;
    challengeId: string;
    expectedLocation: string;
  } | null>(null);
  const [msg, setMsg] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function loadProps() {
    if (!orgId) return;
    const res = await fetch(`/api/v1/organizations/${orgId}/properties`);
    if (res.ok) {
      const json = await res.json();
      setProperties(json.data.properties ?? []);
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
    loadProps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  async function handleCreateProperty(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    const res = await fetch(`/api/v1/organizations/${orgId}/properties`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        propertyType,
        displayName,
        domainOrPackage,
        category: STANDARD_AD_CATEGORIES[0],
        audienceContext,
        countryCodes: ["IN"],
        languages: ["en"],
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to create property");
      return;
    }
    setDisplayName("");
    setDomainOrPackage("");
    setMsg("Property registered. Generate a verification challenge to prove ownership.");
    await loadProps();
  }

  async function startChallenge(propertyId: string, method: string) {
    setError(null);
    const res = await fetch(`/api/v1/organizations/${orgId}/properties/${propertyId}/verification`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to generate challenge");
      return;
    }
    setChallengeInfo({
      propertyId,
      challengeId: json.data.challenge.id,
      expectedLocation: json.data.challenge.expectedLocation,
    });
  }

  async function runVerify() {
    if (!challengeInfo) return;
    setError(null);
    const res = await fetch(
      `/api/v1/organizations/${orgId}/properties/${challengeInfo.propertyId}/verification`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId: challengeInfo.challengeId }),
      },
    );
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Verification failed");
      return;
    }
    if (json.data.property.ownershipVerificationStatus === "verified") {
      setMsg("Domain ownership verified!");
    } else {
      setError(json.data.challenge.failureReason ?? "Ownership check did not pass");
    }
    await loadProps();
  }

  async function submitProperty(propertyId: string) {
    setError(null);
    const res = await fetch(`/api/v1/organizations/${orgId}/properties/${propertyId}/submit`, {
      method: "POST",
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Submit failed");
      return;
    }
    setMsg("Property submitted for admin review.");
    await loadProps();
  }

  return (
    <AppShell user={user}>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-slate-900">Publisher Properties &amp; Verification</h1>
        {error && <Alert variant="error">{error}</Alert>}
        {msg && <Alert variant="success">{msg}</Alert>}
        {challengeInfo && (
          <Alert variant="info">
            <p className="font-semibold">Verification Challenge Instructions:</p>
            <code className="block mt-1 text-xs break-all">{challengeInfo.expectedLocation}</code>
            <Button size="sm" className="mt-2" onClick={runVerify}>
              Verify Now
            </Button>
          </Alert>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Register Property</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateProperty} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="displayName">Display name</Label>
                <Input
                  id="displayName"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="My Learning Portal"
                />
              </div>
              <div>
                <Label htmlFor="propertyType">Property type</Label>
                <select
                  id="propertyType"
                  value={propertyType}
                  onChange={(e) =>
                    setPropertyType(e.target.value as "website" | "android_app" | "ios_app")
                  }
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="website">Website</option>
                  <option value="android_app">Android App</option>
                  <option value="ios_app">iOS App</option>
                </select>
              </div>
              <div>
                <Label htmlFor="domainOrPackage">
                  {propertyType === "website" ? "Bare Domain (e.g., example.com)" : "Package / Bundle ID"}
                </Label>
                <Input
                  id="domainOrPackage"
                  required
                  value={domainOrPackage}
                  onChange={(e) => setDomainOrPackage(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="audienceContext">Inventory Context</Label>
                <select
                  id="audienceContext"
                  value={audienceContext}
                  onChange={(e) =>
                    setAudienceContext(
                      e.target.value as "general" | "student_portal" | "institute_portal",
                    )
                  }
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="general">General</option>
                  <option value="student_portal">Student Portal</option>
                  <option value="institute_portal">Institute Portal</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <Button type="submit">Register Property</Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Properties</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100">
            {properties.map((p) => (
              <div key={p.id} className="py-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{p.displayName}</span>
                    <Badge variant="neutral">{p.domainOrPackage}</Badge>
                    <Badge
                      variant={p.ownershipVerificationStatus === "verified" ? "success" : "warning"}
                    >
                      {p.ownershipVerificationStatus}
                    </Badge>
                    <Badge variant={p.approvalStatus === "approved" ? "success" : "info"}>
                      {p.approvalStatus}
                    </Badge>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {p.propertyType === "website" && p.ownershipVerificationStatus !== "verified" && (
                    <>
                      <Button size="sm" variant="outline" onClick={() => startChallenge(p.id, "dns_txt")}>
                        DNS TXT
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => startChallenge(p.id, "html_meta")}>
                        HTML Meta
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => startChallenge(p.id, "verification_file")}
                      >
                        File Check
                      </Button>
                    </>
                  )}
                  {p.ownershipVerificationStatus === "verified" &&
                    ["draft", "changes_required", "rejected"].includes(p.approvalStatus) && (
                      <Button size="sm" onClick={() => submitProperty(p.id)}>
                        Submit for Review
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

export default function PublisherPropertiesPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}>
      <PropertiesInner />
    </React.Suspense>
  );
}
