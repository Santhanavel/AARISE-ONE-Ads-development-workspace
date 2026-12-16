import { createAariseClient, type AariseAdsClient } from "@aarise/sdk-web";

export type IwinPortalType = "student_portal" | "institute_portal";

export type IwinAllowedZone =
  | "student_dashboard"
  | "student_resources"
  | "institute_dashboard"
  | "institute_resources";

export type IwinProhibitedZone =
  | "mock_test"
  | "omr_screen"
  | "ai_tutor_answer"
  | "ai_tutor_explanation";

export type IwinZone = IwinAllowedZone | IwinProhibitedZone;

const ALLOWED_ZONES_BY_PORTAL: Record<IwinPortalType, readonly IwinAllowedZone[]> = {
  student_portal: ["student_dashboard", "student_resources"],
  institute_portal: ["institute_dashboard", "institute_resources"],
};

const FORBIDDEN_ACADEMIC_KEYS = new Set([
  "marks",
  "score",
  "scores",
  "examanswers",
  "exam_answers",
  "readinessrank",
  "readiness_rank",
  "syllabusprogress",
  "syllabus_progress",
  "studentid",
  "student_id",
  "rollnumber",
  "roll_number",
  "academicrecord",
  "academic_record",
  "grade",
]);

export function assertNoAcademicData(payload: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(payload)) {
    if (FORBIDDEN_ACADEMIC_KEYS.has(key.toLowerCase())) {
      throw new Error(
        `IWin privacy violation: academic/student field '${key}' must never be sent to AARISE ONE Ads`,
      );
    }
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      assertNoAcademicData(value as Record<string, unknown>);
    }
  }
}

export function isIwinZoneAllowed(portal: IwinPortalType, zone: string): zone is IwinAllowedZone {
  return (ALLOWED_ZONES_BY_PORTAL[portal] as readonly string[]).includes(zone);
}

export interface IwinAdapterConfig {
  apiBaseUrl: string;
  publisherId: string;
  portal: IwinPortalType;
  propertyId: string;
  testMode?: boolean;
  disabledAdUnitIds?: readonly string[];
  fetchImpl?: typeof fetch;
}

export interface IwinMountOptions {
  zone: IwinZone;
  adUnitId: string;
  container: HTMLElement | string;
  deviceClass?: "desktop" | "mobile" | "tablet";
  contextTopics?: string[];
  extraMetadata?: Record<string, unknown>;
  onBlocked?: (reason: string) => void;
  onNoFill?: (reasonCategory?: string) => void;
  onError?: (err: Error) => void;
}

export class IwinAdsAdapter {
  private readonly client: AariseAdsClient;
  private readonly disabledUnits: Set<string>;

  constructor(private readonly config: IwinAdapterConfig) {
    this.disabledUnits = new Set(config.disabledAdUnitIds ?? []);
    this.client = createAariseClient({
      apiBaseUrl: config.apiBaseUrl,
      publisherId: config.publisherId,
      propertyId: config.propertyId,
      testMode: config.testMode,
      consentSignals: { contextualOnly: true, personalizationAllowed: false },
      fetchImpl: config.fetchImpl,
    });
  }

  mountPlacement(options: IwinMountOptions): () => void {
    if (options.extraMetadata) {
      assertNoAcademicData(options.extraMetadata);
    }

    if (this.disabledUnits.has(options.adUnitId)) {
      options.onBlocked?.("KILL_SWITCH_DISABLED");
      return () => {};
    }

    if (!isIwinZoneAllowed(this.config.portal, options.zone)) {
      options.onBlocked?.(`PROHIBITED_IWIN_ZONE:${options.zone}`);
      return () => {};
    }

    return this.client.mountSlot({
      adUnitId: options.adUnitId,
      container: options.container,
      supportedFormats: ["native", "text", "sponsored_listing"],
      contextCategory: "education",
      ...(options.contextTopics ? { contextTopics: options.contextTopics } : {}),
      placementContext: options.zone,
      deviceClass: options.deviceClass ?? "desktop",
      onNoFill: options.onNoFill,
      onError: options.onError,
    });
  }

  destroyAll(): void {
    this.client.destroyAll();
  }
}
