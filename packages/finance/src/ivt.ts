import { and, eq, gt } from "drizzle-orm";
import { measurementEvents, type Database } from "@aarise/database";
import type { MeasurementEvent } from "@aarise/contracts";

export interface IvtAssessment {
  ivtStatus: "clean" | "suspect" | "invalid";
  riskScore: number; // 0..100
  reasons: string[];
  deterministicReject: boolean;
}

const MAX_EVENT_AGE_MS = 24 * 60 * 60 * 1000; // 24h
const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000; // 5m

/**
 * Evaluates deterministic rejection rules separately from heuristic risk signals.
 */
export async function evaluateInvalidTraffic(
  db: Database,
  event: MeasurementEvent,
  context: {
    tokenValid: boolean;
    tokenIsTest: boolean;
    decisionExists: boolean;
    decisionCreatedAt?: Date;
  },
): Promise<IvtAssessment> {
  const reasons: string[] = [];
  let riskScore = 0;
  let deterministicReject = false;

  // Deterministic rules
  if (!context.tokenValid) {
    reasons.push("INVALID_OR_EXPIRED_DELIVERY_TOKEN");
    deterministicReject = true;
    riskScore = 100;
  }

  if (!context.decisionExists) {
    reasons.push("DELIVERY_DECISION_NOT_FOUND");
    deterministicReject = true;
    riskScore = 100;
  }

  if (event.isTest || context.tokenIsTest) {
    reasons.push("TEST_EVENT_NOT_BILLABLE");
    deterministicReject = true;
  }

  const evTimeMs = new Date(event.eventTimestamp).getTime();
  const nowMs = Date.now();
  if (Number.isNaN(evTimeMs) || evTimeMs > nowMs + MAX_FUTURE_SKEW_MS || nowMs - evTimeMs > MAX_EVENT_AGE_MS) {
    reasons.push("TIMESTAMP_OUT_OF_BOUNDS");
    deterministicReject = true;
    riskScore = Math.max(riskScore, 90);
  }

  // Click sequence plausibility: click without any preceding render/impression or impossible < 100ms speed
  if (event.eventType === "click" && context.decisionCreatedAt) {
    const deltaMs = evTimeMs - context.decisionCreatedAt.getTime();
    if (deltaMs < 100) {
      reasons.push("IMPOSSIBLE_CLICK_TIMING_LT_100MS");
      riskScore = Math.max(riskScore, 85);
      deterministicReject = true;
    }

    const priorEvents = await db
      .select({ id: measurementEvents.id })
      .from(measurementEvents)
      .where(eq(measurementEvents.deliveryId, event.deliveryId))
      .limit(1);

    if (priorEvents.length === 0) {
      reasons.push("MISSING_PRECEDING_RENDER_OR_IMPRESSION");
      riskScore = Math.max(riskScore, 60);
    }
  }

  // Heuristic velocity check (flags for review without auto-confiscating)
  const oneMinuteAgo = new Date(nowMs - 60_000);
  const recentUnitEvents = await db
    .select({ id: measurementEvents.id })
    .from(measurementEvents)
    .where(
      and(
        eq(measurementEvents.adUnitId, event.adUnitId),
        eq(measurementEvents.eventType, event.eventType),
        gt(measurementEvents.receivedAt, oneMinuteAgo),
      ),
    )
    .limit(51);

  if (recentUnitEvents.length > 50) {
    reasons.push("HIGH_AD_UNIT_VELOCITY");
    riskScore = Math.max(riskScore, 55);
  }

  const ivtStatus: IvtAssessment["ivtStatus"] = deterministicReject
    ? "invalid"
    : riskScore >= 50
      ? "suspect"
      : "clean";

  return {
    ivtStatus,
    riskScore,
    reasons,
    deterministicReject,
  };
}
