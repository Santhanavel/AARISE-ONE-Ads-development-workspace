"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AppShell, type AppShellUser } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

export default function SecuritySettingsPage() {
  const router = useRouter();
  const [user, setUser] = React.useState<AppShellUser | null>(null);
  const [staffRoles, setStaffRoles] = React.useState<string[]>([]);
  const [secret, setSecret] = React.useState<string | null>(null);
  const [otpauthUri, setOtpauthUri] = React.useState<string | null>(null);
  const [totpCode, setTotpCode] = React.useState("");
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);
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
      .then((json) => {
        if (json?.data) {
          setUser(json.data.user);
          setStaffRoles(json.data.staffRoles ?? []);
        }
      });
  }, [router]);

  async function startMfaSetup() {
    setError(null);
    setStatusMsg(null);
    const res = await fetch("/api/v1/auth/mfa/setup", { method: "POST" });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to initialize MFA");
      return;
    }
    setSecret(json.data.secret);
    setOtpauthUri(json.data.otpauthUri);
  }

  async function verifyMfa(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    const res = await fetch("/api/v1/auth/mfa/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ totpCode }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Verification failed");
      return;
    }
    setStatusMsg("Multi-factor authentication is now enabled.");
    setSecret(null);
    setOtpauthUri(null);
    setTotpCode("");
    setUser((prev) => (prev ? { ...prev, mfaEnabled: true } : prev));
  }

  return (
    <AppShell user={user} staffRoles={staffRoles}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Security &amp; MFA</h1>
          <p className="text-sm text-slate-600">
            Protect your account with TOTP multi-factor authentication. MFA is mandatory for all
            network staff operations.
          </p>
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Two-Factor Authentication (TOTP)</CardTitle>
            {user && (
              <Badge variant={user.mfaEnabled ? "success" : "warning"}>
                {user.mfaEnabled ? "Enabled" : "Not Enabled"}
              </Badge>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            {statusMsg && <Alert variant="success">{statusMsg}</Alert>}
            {error && <Alert variant="error">{error}</Alert>}

            {!secret ? (
              <Button onClick={startMfaSetup} variant={user?.mfaEnabled ? "outline" : "primary"}>
                {user?.mfaEnabled ? "Rotate MFA Secret" : "Set up TOTP MFA"}
              </Button>
            ) : (
              <form onSubmit={verifyMfa} className="space-y-4 max-w-md">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs space-y-2">
                  <p className="font-semibold text-slate-800">
                    Add this secret to your authenticator app:
                  </p>
                  <code className="block bg-white p-2 rounded border border-slate-200 select-all">
                    {secret}
                  </code>
                  {otpauthUri && (
                    <p className="text-slate-500 break-all">URI: {otpauthUri}</p>
                  )}
                </div>

                <div>
                  <Label htmlFor="totpCode">Enter 6-digit verification code</Label>
                  <Input
                    id="totpCode"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="123456"
                  />
                </div>
                <Button type="submit">Verify &amp; Enable MFA</Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
