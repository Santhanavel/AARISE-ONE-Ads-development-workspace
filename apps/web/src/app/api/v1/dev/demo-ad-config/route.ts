import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { loadConfig } from "@aarise/config";
import { adUnits, organizations, publisherProperties } from "@aarise/database";
import { getDb } from "@/lib/server";

export async function GET() {
  const config = loadConfig();
  if (config.APP_ENV !== "development" || !config.SANDBOX_MODE) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Not available" } }, { status: 404 });
  }

  const db = await getDb(config);
  const props = await db
    .select()
    .from(publisherProperties)
    .where(
      and(
        eq(publisherProperties.approvalStatus, "approved"),
        eq(publisherProperties.ownershipVerificationStatus, "verified"),
      ),
    )
    .orderBy(desc(publisherProperties.createdAt));

  for (const p of props) {
    const [org] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.id, p.organizationId))
      .limit(1);
    const units = await db
      .select()
      .from(adUnits)
      .where(and(eq(adUnits.propertyId, p.id), eq(adUnits.approvalStatus, "approved")));

    const bannerUnit = units.find((u) => u.placementType === "banner");
    const videoUnit = units.find((u) => u.placementType === "video");
    const nativeUnit = units.find((u) => u.placementType === "native_card");
    if (bannerUnit || videoUnit || nativeUnit) {
      return NextResponse.json({
        data: {
          publisherId: p.organizationId,
          publisherName: org?.displayName ?? "Publisher",
          propertyId: p.id,
          propertyName: p.displayName,
          bannerAdUnitId: bannerUnit?.id ?? "",
          videoAdUnitId: videoUnit?.id ?? "",
          nativeAdUnitId: nativeUnit?.id ?? "",
        },
      });
    }
  }

  return NextResponse.json({ data: null });
}
