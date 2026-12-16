"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

interface OrgSummary {
  organizationId: string;
  legalName: string;
  displayName: string;
  entityType: string;
  countryCode: string;
  status: string;
  capabilities: string[];
  roleKey: string;
}

export default function OrganizationsPage() {
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [staffRoles, setStaffRoles] = React.useState<string[]>([]);
  const [orgs, setOrgs] = React.useState<OrgSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Create org form
  const [legalName, setLegalName] = React.useState("");
  const [displayName, setDisplayName] = React.useState("");
  const [entityType, setEntityType] = React.useState<"business" | "individual">("business");
  const [countryCode, setCountryCode] = React.useState("IN");
  const [isAdvertiser, setIsAdvertiser] = React.useState(true);
  const [isPublisher, setIsPublisher] = React.useState(false);

  // Accept invite
  const [inviteToken, setInviteToken] = React.useState("");
  const [inviteMsg, setInviteMsg] = React.useState<string | null>(null);

  async function loadMe() {
    const res = await fetch("/api/v1/auth/me");
    if (res.status === 401) {
      router.push("/login");
      return;
    }
    const json = await res.json();
    if (json?.data) {
      setUser(json.data.user);
      setStaffRoles(json.data.staffRoles ?? []);
      setOrgs(json.data.organizations ?? []);
    }
    setLoading(false);
  }

  React.useEffect(() => {
    loadMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const capabilities: ("advertiser" | "publisher")[] = [];
    if (isAdvertiser) capabilities.push("advertiser");
    if (isPublisher) capabilities.push("publisher");

    const res = await fetch("/api/v1/organizations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        legalName,
        displayName,
        entityType,
        countryCode: countryCode.toUpperCase(),
        capabilities,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to create organization");
      return;
    }
    setLegalName("");
    setDisplayName("");
    await loadMe();
  }

  async function handleAcceptInvite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInviteMsg(null);
    const res = await fetch("/api/v1/organizations/invitations/accept", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: inviteToken.trim() }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to accept invitation");
      return;
    }
    setInviteToken("");
    setInviteMsg("Joined organization successfully.");
    await loadMe();
  }

  return (
    <AppShell user={user} staffRoles={staffRoles}>
      <div className="space-y-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Organizations</h1>
          <p className="text-sm text-slate-600">
            Manage your advertiser and publisher organizations. Each organization maintains
            isolated workspaces, permissions, and financial ledgers.
          </p>
        </div>

        {error && <Alert variant="error">{error}</Alert>}
        {inviteMsg && <Alert variant="success">{inviteMsg}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>Your Organizations</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-slate-500">Loading organizations...</p>
            ) : orgs.length === 0 ? (
              <p className="text-sm text-slate-500">
                You do not belong to any organization yet. Create one below or accept an
                invitation.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {orgs.map((org) => (
                  <div
                    key={org.organizationId}
                    className="py-4 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">{org.displayName}</span>
                        <Badge variant="info">{org.countryCode}</Badge>
                        <Badge variant="neutral">{org.roleKey}</Badge>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {org.legalName} • Capabilities: {org.capabilities.join(", ")}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" asChild>
                        <Link href={`/organizations/${org.organizationId}/team`}>
                          Team &amp; Audit
                        </Link>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Create Organization</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateOrg} className="space-y-4">
                <div>
                  <Label htmlFor="displayName">Display name</Label>
                  <Input
                    id="displayName"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Acme Learning"
                  />
                </div>
                <div>
                  <Label htmlFor="legalName">Legal entity name</Label>
                  <Input
                    id="legalName"
                    required
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    placeholder="Acme Learning Pvt. Ltd."
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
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
                    <Label htmlFor="countryCode">Country (Sandbox: IN)</Label>
                    <Input
                      id="countryCode"
                      maxLength={2}
                      required
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Capabilities</Label>
                  <div className="flex gap-4 text-sm">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={isAdvertiser}
                        onChange={(e) => setIsAdvertiser(e.target.checked)}
                      />
                      Advertiser
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={isPublisher}
                        onChange={(e) => setIsPublisher(e.target.checked)}
                      />
                      Publisher
                    </label>
                  </div>
                </div>
                <Button type="submit">Create Organization</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Accept Organization Invitation</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAcceptInvite} className="space-y-4">
                <div>
                  <Label htmlFor="inviteToken">Invitation token</Label>
                  <Input
                    id="inviteToken"
                    required
                    value={inviteToken}
                    onChange={(e) => setInviteToken(e.target.value)}
                    placeholder="Paste invitation token"
                  />
                </div>
                <Button type="submit" variant="outline">
                  Join Organization
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
