"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

function OnboardingInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const orgId = searchParams.get("orgId") ?? "";

  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [status, setStatus] = React.useState<string>("draft");
  const [rejectionReason, setRejectionReason] = React.useState<string | null>(null);
  const [msg, setMsg] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const [entityType, setEntityType] = React.useState<"business" | "individual">("business");
  const [legalName, setLegalName] = React.useState("");
  const [displayName, setDisplayName] = React.useState("");
  const [websiteUrl, setWebsiteUrl] = React.useState("https://");
  const [businessCategory, setBusinessCategory] = React.useState("Education");
  const [contactName, setContactName] = React.useState("");
  const [contactEmail, setContactEmail] = React.useState("");
  const [contactPhone, setContactPhone] = React.useState("");
  const [addressLine1, setAddressLine1] = React.useState("");
  const [city, setCity] = React.useState("");
  const [state, setState] = React.useState("");
  const [postalCode, setPostalCode] = React.useState("");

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

    if (orgId) {
      fetch(`/api/v1/organizations/${orgId}/advertiser-profile`)
        .then((r) => r.json())
        .then((json) => {
          const p = json?.data?.profile;
          if (p) {
            setStatus(p.verificationStatus);
            setRejectionReason(p.rejectionReason);
            setEntityType(p.entityType);
            setLegalName(p.legalName);
            setDisplayName(p.displayName);
            setWebsiteUrl(p.websiteUrl);
            setBusinessCategory(p.businessCategory);
            setContactName(p.contactName);
            setContactEmail(p.contactEmail);
            setContactPhone(p.contactPhone);
            setAddressLine1(p.addressLine1);
            setCity(p.city);
            setState(p.state);
            setPostalCode(p.postalCode);
          }
        });
    }
  }, [orgId, router]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMsg(null);
    const res = await fetch(`/api/v1/organizations/${orgId}/advertiser-profile`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entityType,
        legalName,
        displayName,
        countryCode: "IN",
        currency: "INR",
        websiteUrl,
        businessCategory,
        contactName,
        contactEmail,
        contactPhone,
        addressLine1,
        city,
        state,
        postalCode,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to save profile");
      return;
    }
    setStatus(json.data.profile.verificationStatus);
    setMsg("Advertiser profile saved.");
  }

  async function submitForVerification() {
    setError(null);
    setMsg(null);
    const res = await fetch(`/api/v1/organizations/${orgId}/advertiser-profile/submit`, {
      method: "POST",
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Submission failed");
      return;
    }
    setStatus(json.data.profile.verificationStatus);
    setMsg("Profile submitted for admin verification.");
  }

  return (
    <AppShell user={user}>
      <div className="space-y-6 max-w-3xl">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-900">Advertiser Verification</h1>
          <Badge variant="info">Status: {status}</Badge>
        </div>

        {rejectionReason && <Alert variant="warning">Review notes: {rejectionReason}</Alert>}
        {msg && <Alert variant="success">{msg}</Alert>}
        {error && <Alert variant="error">{error}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>Business &amp; Contact Information (Sandbox: IN / INR)</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveProfile} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="entityType">Entity type</Label>
                  <select
                    id="entityType"
                    value={entityType}
                    onChange={(e) =>
                      setEntityType(e.target.value as "business" | "individual")
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="business">Business</option>
                    <option value="individual">Individual</option>
                  </select>
                </div>
                <div>
                  <Label htmlFor="businessCategory">Category</Label>
                  <Input
                    id="businessCategory"
                    required
                    value={businessCategory}
                    onChange={(e) => setBusinessCategory(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="legalName">Legal name</Label>
                  <Input
                    id="legalName"
                    required
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="displayName">Display name</Label>
                  <Input
                    id="displayName"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="websiteUrl">Website URL</Label>
                <Input
                  id="websiteUrl"
                  type="url"
                  required
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <Label htmlFor="contactName">Contact name</Label>
                  <Input
                    id="contactName"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="contactEmail">Contact email</Label>
                  <Input
                    id="contactEmail"
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="contactPhone">Contact phone</Label>
                  <Input
                    id="contactPhone"
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="addressLine1">Address</Label>
                <Input
                  id="addressLine1"
                  required
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <Label htmlFor="city">City</Label>
                  <Input id="city" required value={city} onChange={(e) => setCity(e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="state">State</Label>
                  <Input
                    id="state"
                    required
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="postalCode">Postal code</Label>
                  <Input
                    id="postalCode"
                    required
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <Button type="submit">Save Draft</Button>
                {["draft", "rejected", "resubmission_required"].includes(status) && (
                  <Button type="button" variant="outline" onClick={submitForVerification}>
                    Submit for Verification
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

export default function AdvertiserOnboardingPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}>
      <OnboardingInner />
    </React.Suspense>
  );
}
