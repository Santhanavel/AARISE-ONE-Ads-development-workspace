"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { ORG_ROLES, type OrgRole } from "@aarise/contracts";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

interface MemberRow {
  membershipId: string;
  userId: string;
  email: string;
  fullName: string;
  roleKey: string;
  membershipStatus: string;
}

interface AuditRow {
  id: string;
  action: string;
  targetType: string;
  requestId: string;
  createdAt: string;
}

export default function OrganizationTeamPage() {
  const params = useParams<{ orgId: string }>();
  const router = useRouter();
  const orgId = params.orgId;

  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [members, setMembers] = React.useState<MemberRow[]>([]);
  const [auditLogs, setAuditLogs] = React.useState<AuditRow[]>([]);
  const [inviteEmail, setInviteEmail] = React.useState("");
  const [inviteRole, setInviteRole] = React.useState<OrgRole>("analyst");
  const [createdToken, setCreatedToken] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function loadData() {
    const meRes = await fetch("/api/v1/auth/me");
    if (meRes.status === 401) {
      router.push("/login");
      return;
    }
    const meJson = await meRes.json();
    setUser(meJson?.data?.user ?? null);

    const [memRes, auditRes] = await Promise.all([
      fetch(`/api/v1/organizations/${orgId}/members`),
      fetch(`/api/v1/organizations/${orgId}/audit-logs`),
    ]);
    if (memRes.ok) {
      const m = await memRes.json();
      setMembers(m.data.members ?? []);
    } else {
      const err = await memRes.json();
      setError(err?.error?.message ?? "Access denied");
    }
    if (auditRes.ok) {
      const a = await auditRes.json();
      setAuditLogs(a.data.auditLogs ?? []);
    }
  }

  React.useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCreatedToken(null);
    const res = await fetch(`/api/v1/organizations/${orgId}/members/invitations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to invite member");
      return;
    }
    setInviteEmail("");
    setCreatedToken(json.data.invitationToken);
    await loadData();
  }

  return (
    <AppShell user={user}>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-slate-900">Team &amp; Audit Trail</h1>

        {error && <Alert variant="error">{error}</Alert>}
        {createdToken && (
          <Alert variant="success">
            Invitation created. Sandbox token: <code className="font-mono">{createdToken}</code>
          </Alert>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Members</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100">
              {members.map((m) => (
                <div key={m.membershipId} className="py-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{m.fullName}</p>
                    <p className="text-xs text-slate-500">{m.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="info">{m.roleKey}</Badge>
                    <Badge variant={m.membershipStatus === "active" ? "success" : "warning"}>
                      {m.membershipStatus}
                    </Badge>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Invite Member</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleInvite} className="space-y-4">
                <div>
                  <Label htmlFor="inviteEmail">Member email</Label>
                  <Input
                    id="inviteEmail"
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="inviteRole">Role</Label>
                  <select
                    id="inviteRole"
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as OrgRole)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {ORG_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <Button type="submit">Send Invitation</Button>
              </form>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Organization Audit Log</CardTitle>
          </CardHeader>
          <CardContent>
            {auditLogs.length === 0 ? (
              <p className="text-sm text-slate-500">No audit events recorded.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-4">Action</th>
                      <th className="py-2 pr-4">Target</th>
                      <th className="py-2 pr-4">Request ID</th>
                      <th className="py-2">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2 pr-4 font-mono text-slate-800">{log.action}</td>
                        <td className="py-2 pr-4 text-slate-600">{log.targetType}</td>
                        <td className="py-2 pr-4 font-mono text-slate-500">{log.requestId}</td>
                        <td className="py-2 text-slate-500">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
