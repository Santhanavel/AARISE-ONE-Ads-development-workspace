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

  let primaryData: {
    publisherId: string;
    publisherName: string;
    propertyId: string;
    propertyName: string;
    bannerAdUnitId: string;
    videoAdUnitId: string;
    nativeAdUnitId: string;
  } | null = null;

  let iwinData: {
    publisherId: string;
    publisherName: string;
    propertyId: string;
    propertyName: string;
    nativeAdUnitId: string;
    bannerAdUnitId: string;
  } | null = null;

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
    const nativeUnit = units.find(
      (u) =>
        u.placementType === "native_card" ||
        u.supportedFormats.includes("native") ||
        u.supportedFormats.includes("product_card"),
    );

    if (!iwinData && org?.publisherOwnershipType === "first_party" && (nativeUnit || bannerUnit)) {
      iwinData = {
        publisherId: p.organizationId,
        publisherName: org.displayName,
        propertyId: p.id,
        propertyName: p.displayName,
        nativeAdUnitId: nativeUnit?.id ?? bannerUnit?.id ?? "",
        bannerAdUnitId: bannerUnit?.id ?? "",
      };
    }

    if (!primaryData && (bannerUnit || videoUnit || nativeUnit)) {
      primaryData = {
        publisherId: p.organizationId,
        publisherName: org?.displayName ?? "Publisher",
        propertyId: p.id,
        propertyName: p.displayName,
        bannerAdUnitId: bannerUnit?.id ?? "",
        videoAdUnitId: videoUnit?.id ?? "",
        nativeAdUnitId: nativeUnit?.id ?? "",
      };
    }
  }

  if (primaryData && !primaryData.nativeAdUnitId && iwinData?.nativeAdUnitId) {
    primaryData.nativeAdUnitId = iwinData.nativeAdUnitId;
  }

  if (!primaryData && iwinData) {
    primaryData = {
      publisherId: iwinData.publisherId,
      publisherName: iwinData.publisherName,
      propertyId: iwinData.propertyId,
      propertyName: iwinData.propertyName,
      bannerAdUnitId: iwinData.bannerAdUnitId,
      videoAdUnitId: "",
      nativeAdUnitId: iwinData.nativeAdUnitId,
    };
  }

  if (primaryData) {
    return NextResponse.json({
      data: {
        ...primaryData,
        iwin: iwinData,
      },
    });
  }

  return NextResponse.json({ data: null });
}
