import Link from "next/link";
import { loadConfig } from "@aarise/config";
import { getDb, getOptionalAuth } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function PublisherDeferredLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const config = loadConfig();
  const db = await getDb(config);
  const auth = await getOptionalAuth(db);

  // Allow authorized internal staff (e.g. Super Admin) for internal IWin diagnostics
  if (auth && auth.staffRoles.length > 0) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
      <div className="max-w-lg w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-4 text-center">
        <span className="inline-block rounded-full bg-amber-100 text-amber-900 px-3 py-1 text-xs font-semibold">
          Phase Deferred • IWin-Only Active Scope
        </span>
        <h1 className="text-xl font-bold text-slate-900">
          Third-Party Publisher Portal Is Deferred
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          AARISE ONE Ads is currently operating exclusively for advertisers promoting on{" "}
          <strong>IWin</strong> first-party inventory. Public publisher onboarding and portals are
          deferred to a future phase, while IWin inventory is managed internally by Super Admin.
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/advertiser"
            className="rounded-full bg-[#050914] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B1226]"
          >
            Go to Advertiser Portal
          </Link>
          <Link
            href="/organizations"
            className="rounded-full border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Organizations
          </Link>
        </div>
      </div>
    </div>
  );
}
