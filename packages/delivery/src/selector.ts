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
  /** Persisted daily delivery count from delivery_pacing_counters (default 0). */
  deliveriesToday?: number;
  /** Optional positive selection weight for future weighted rotation (default 1). */
  weight?: number;
}

export interface SelectionContext {
  adUnitId: string;
  placementType: string;
  /** Optional per-request seed (e.g. requestNonce) to spread concurrent ties fairly. */
  tieBreakerSeed?: string;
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
  rankCandidates?(
    candidates: readonly EligibleCandidate[],
    context: SelectionContext,
  ): EligibleCandidate[];
}

function fnv1aHash(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export class RulesBasedAdSelector implements AdSelector {
  rankCandidates(
    candidates: readonly EligibleCandidate[],
    context: SelectionContext,
  ): EligibleCandidate[] {
    if (candidates.length === 0) return [];

    // Fair deterministic rules-based ordering:
    // 1. Fixed-placement commitments matching this adUnitId always have priority.
    // 2. Non-fixed (and tied fixed) campaigns are ordered by least normalized
    //    daily deliveries (deliveriesToday / weight) using persisted DB counters,
    //    preventing starvation across 10+ simultaneously eligible campaigns.
    // 3. Ties are broken deterministically via tieBreakerSeed (when provided) or campaignId.
    return [...candidates].sort((a, b) => {
      const aFixed =
        a.pricingModel === "fixed_placement" && a.fixedPlacementRef === context.adUnitId
          ? 1
          : 0;
      const bFixed =
        b.pricingModel === "fixed_placement" && b.fixedPlacementRef === context.adUnitId
          ? 1
          : 0;
      if (aFixed !== bFixed) return bFixed - aFixed;

      const aLoad = (a.deliveriesToday ?? 0) / Math.max(1, a.weight ?? 1);
      const bLoad = (b.deliveriesToday ?? 0) / Math.max(1, b.weight ?? 1);
      if (Math.abs(aLoad - bLoad) > 1e-9) {
        return aLoad - bLoad;
      }

      if (context.tieBreakerSeed) {
        const aHash = fnv1aHash(`${context.tieBreakerSeed}:${a.campaignId}`);
        const bHash = fnv1aHash(`${context.tieBreakerSeed}:${b.campaignId}`);
        if (aHash !== bHash) return aHash - bHash;
      }

      return a.campaignId.localeCompare(b.campaignId);
    });
  }

  select(
    candidates: readonly EligibleCandidate[],
    context: SelectionContext,
  ): EligibleCandidate | null {
    const ranked = this.rankCandidates(candidates, context);
    return ranked[0] ?? null;
  }
}
