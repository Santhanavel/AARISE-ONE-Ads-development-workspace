"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [totpCode, setTotpCode] = React.useState("");
  const [needsMfa, setNeedsMfa] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [seedInfo, setSeedInfo] = React.useState<string | null>(null);

  async function seedLocalAccounts() {
    setError(null);
    const res = await fetch("/api/v1/dev/local-seed", { method: "POST" });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Local seed unavailable");
      return;
    }
    const a = json.data.accounts;
    setSeedInfo(
      `Seeded! Admin: ${a.superAdmin.email} (TOTP now: ${a.superAdmin.currentTotp}) | Adv: ${a.advertiser.email} | ExtPub: ${a.externalPublisher.email} | IWin: ${a.iwinPublisher.email}`,
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          ...(totpCode.trim() ? { totpCode: totpCode.trim() } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json?.error?.code === "MFA_CODE_REQUIRED") {
          setNeedsMfa(true);
          setError("Enter the 6-digit code from your authenticator app.");
        } else {
          setError(json?.error?.message ?? "Sign in failed");
        }
        return;
      }
      router.push("/organizations");
      router.refresh();
    } catch {
      setError("Network error while signing in");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Sign in to AARISE ONE Ads</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            {error && <Alert variant="error">{error}</Alert>}

            <div>
              <Label htmlFor="email">Work email</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
              />
            </div>

            <div>
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {needsMfa && (
              <div>
                <Label htmlFor="totpCode">Authenticator 6-digit code</Label>
                <Input
                  id="totpCode"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="123456"
                />
              </div>
            )}

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Signing in..." : "Sign in"}
            </Button>
          </form>

          <p className="mt-4 text-center text-sm text-slate-600">
            New to AARISE ONE Ads?{" "}
            <Link href="/register" className="text-brand-600 font-medium hover:underline">
              Create an account
            </Link>
          </p>

          <div className="mt-5 pt-4 border-t border-slate-100 space-y-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full"
              onClick={seedLocalAccounts}
            >
              Initialize Local Dev Accounts (Dev Only)
            </Button>
            {seedInfo && <Alert variant="info">{seedInfo}</Alert>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
