import type { CreativeFormat, PricingModel } from "@aarise/contracts";

export interface EligibleCandidate {
  campaignId: string;
  advertiserOrgId: string;
  pricingModel: PricingModel;
  fixedPlacementRef: string | null;
  unitPriceMinor: number;
  totalBudgetMinor: number;
  dailyBudgetMinor: number | null;
  creativeId: string;
  creativeVersion: number;
  format: CreativeFormat;
  headline: string;
  body: string;
  ctaText: string;
  destinationUrl: string;
  assetId: string | null;
}

export interface SelectionContext {
  adUnitId: string;
  placementType: string;
}

/**
 * Auction-ready selection interface.
 * MVP uses RulesBasedAdSelector; future phases can plug in an auction module
 * implementing this exact interface without changing the delivery pipeline.
 */
export interface AdSelector {
  select(
    candidates: readonly EligibleCandidate[],
    context: SelectionContext,
  ): EligibleCandidate | null;
}

export class RulesBasedAdSelector implements AdSelector {
  select(
    candidates: readonly EligibleCandidate[],
    context: SelectionContext,
  ): EligibleCandidate | null {
    if (candidates.length === 0) return null;

    // Deterministic rules-based ordering:
    // 1. Fixed placement matching this adUnitId / placementType
    // 2. Active direct campaigns ordered deterministically by campaignId
    // Note: Never ranks by fabricated performance metrics or raw CPC vs CPM bid values.
    const sorted = [...candidates].sort((a, b) => {
      const aFixed =
        a.pricingModel === "fixed_placement" && a.fixedPlacementRef === context.adUnitId
          ? 1
          : 0;
      const bFixed =
        b.pricingModel === "fixed_placement" && b.fixedPlacementRef === context.adUnitId
          ? 1
          : 0;
      if (aFixed !== bFixed) return bFixed - aFixed;
      return a.campaignId.localeCompare(b.campaignId);
    });

    return sorted[0] ?? null;
  }
}
