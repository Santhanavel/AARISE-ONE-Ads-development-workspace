import type { CreativeFormat, PricingModel } from "@aarise/contracts";

export interface HybridRankingWeights {
  contextual: number;
  bid: number;
  rotation: number;
}

export const DEFAULT_HYBRID_RANKING_WEIGHTS: HybridRankingWeights = {
  contextual: 0.5,
  bid: 0.3,
  rotation: 0.2,
};

export interface EligibleCandidate {
  campaignId: string;
  advertiserOrgId: string;
  advertiserDisplayName?: string;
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
  contextualCategories?: readonly string[];
  contextualTopics?: readonly string[];
  excludedTopics?: readonly string[];
  /** Persisted daily delivery count from delivery_pacing_counters (default 0). */
  deliveriesToday?: number;
  /** Optional positive selection weight for future weighted rotation (default 1). */
  weight?: number;
}

export interface SelectionContext {
  adUnitId: string;
  placementType: string;
  contextCategory?: string;
  contextTopics?: readonly string[];
  /** Persisted cohort delivery counts today (e.g. { cpc: 12, cpm: 11 }) for cross-cohort fairness. */
  cohortDeliveriesToday?: Partial<Record<PricingModel, number>>;
  weights?: HybridRankingWeights;
  /** Optional per-request seed (e.g. requestNonce) to spread concurrent ties fairly. */
  tieBreakerSeed?: string;
}

/**
 * Auction-ready selection interface.
 * MVP uses RulesBasedAdSelector (Stage B hybrid ranking with separate pricing cohorts);
 * future phases can plug in an auction module implementing this exact interface.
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

export function computeContextualRelevanceScore(
  candidate: Pick<EligibleCandidate, "contextualCategories" | "contextualTopics">,
  contextCategory?: string,
  contextTopics?: readonly string[],
): number {
  const reqCat = (contextCategory ?? "general").trim().toLowerCase();
  const reqTopics = new Set((contextTopics ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean));
  const candCats = (candidate.contextualCategories ?? [])
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean);
  const candTopics = (candidate.contextualTopics ?? [])
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  const catMatch = candCats.includes(reqCat);

  if (candTopics.length > 0) {
    let overlap = 0;
    for (const t of candTopics) {
      if (reqTopics.has(t)) overlap += 1;
    }
    const topicRatio = overlap / candTopics.length;
    const catBonus = catMatch ? 0.2 : 0;
    return Math.min(1, topicRatio + catBonus);
  }

  if (candCats.length > 0) {
    return catMatch ? (reqCat === "general" ? 0.4 : 0.75) : 0.25;
  }

  // Broad/untargeted fallback remains eligible with neutral baseline score
  return 0.25;
}

export function rankWithinCohort(
  cohort: readonly EligibleCandidate[],
  context: SelectionContext,
): EligibleCandidate[] {
  if (cohort.length <= 1) return [...cohort];

  const weights = context.weights ?? DEFAULT_HYBRID_RANKING_WEIGHTS;
  const bids = cohort.map((c) => c.unitPriceMinor);
  const minBid = Math.min(...bids);
  const maxBid = Math.max(...bids);

  const scored = cohort.map((candidate) => {
    const contextualScore = computeContextualRelevanceScore(
      candidate,
      context.contextCategory,
      context.contextTopics,
    );
    const bidScore =
      maxBid === minBid ? 1.0 : (candidate.unitPriceMinor - minBid) / (maxBid - minBid);
    const load = (candidate.deliveriesToday ?? 0) / Math.max(1, candidate.weight ?? 1);
    const rotationScore = 1 / (1 + load);
    const hybridScore =
      weights.contextual * contextualScore +
      weights.bid * bidScore +
      weights.rotation * rotationScore;
    return { candidate, hybridScore };
  });

  scored.sort((a, b) => {
    if (Math.abs(a.hybridScore - b.hybridScore) > 1e-9) {
      return b.hybridScore - a.hybridScore;
    }
    if (context.tieBreakerSeed) {
      const aHash = fnv1aHash(`${context.tieBreakerSeed}:${a.candidate.campaignId}`);
      const bHash = fnv1aHash(`${context.tieBreakerSeed}:${b.candidate.campaignId}`);
      if (aHash !== bHash) return aHash - bHash;
    }
    return a.candidate.campaignId.localeCompare(b.candidate.campaignId);
  });

  return scored.map((s) => s.candidate);
}

export class RulesBasedAdSelector implements AdSelector {
  rankCandidates(
    candidates: readonly EligibleCandidate[],
    context: SelectionContext,
  ): EligibleCandidate[] {
    if (candidates.length === 0) return [];

    // Cohort 1: Fixed-placement commitments matching this adUnitId always take priority
    const fixedCohort = candidates.filter(
      (c) => c.pricingModel === "fixed_placement" && c.fixedPlacementRef === context.adUnitId,
    );
    const cpcCohort = candidates.filter((c) => c.pricingModel === "cpc");
    const cpmCohort = candidates.filter((c) => c.pricingModel === "cpm");
    const otherFixedCohort = candidates.filter(
      (c) => c.pricingModel === "fixed_placement" && c.fixedPlacementRef !== context.adUnitId,
    );

    const rankedFixed = rankWithinCohort(fixedCohort, context);
    const rankedCpc = rankWithinCohort(cpcCohort, context);
    const rankedCpm = rankWithinCohort(cpmCohort, context);
    const rankedOtherFixed = rankWithinCohort(otherFixedCohort, context);

    // Never compare raw CPC vs CPM bids against each other.
    // Order CPC vs CPM cohorts by persisted cohort delivery count (least-delivered cohort first).
    const cpcCount = context.cohortDeliveriesToday?.cpc ?? 0;
    const cpmCount = context.cohortDeliveriesToday?.cpm ?? 0;

    let biddedOrder: EligibleCandidate[];
    if (cpcCount < cpmCount) {
      biddedOrder = [...rankedCpc, ...rankedCpm];
    } else if (cpmCount < cpcCount) {
      biddedOrder = [...rankedCpm, ...rankedCpc];
    } else if (context.tieBreakerSeed) {
      const cpcTie = fnv1aHash(`${context.tieBreakerSeed}:cpc`);
      const cpmTie = fnv1aHash(`${context.tieBreakerSeed}:cpm`);
      biddedOrder = cpcTie <= cpmTie ? [...rankedCpc, ...rankedCpm] : [...rankedCpm, ...rankedCpc];
    } else {
      biddedOrder = [...rankedCpc, ...rankedCpm];
    }

    return [...rankedFixed, ...biddedOrder, ...rankedOtherFixed];
  }

  select(
    candidates: readonly EligibleCandidate[],
    context: SelectionContext,
  ): EligibleCandidate | null {
    const ranked = this.rankCandidates(candidates, context);
    return ranked[0] ?? null;
  }
}
