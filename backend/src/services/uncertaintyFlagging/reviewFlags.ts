import { z } from "zod";
import { detectDataUncertainty } from "./detectDataUncertainty";
import { DataRecord, UncertaintyCategory, UncertaintyFlagResult } from "./types";

/**
 * The insight generators' detector seam. Synchronous on purpose: the real
 * detectDataUncertainty is a pure function, and the generators already run
 * it inline. Tests inject a throwing one to exercise the fail-safe branch.
 */
export type SyncDataUncertaintyDetector = (record: DataRecord) => UncertaintyFlagResult;

/** One detector run, clean or not, exactly as written to the trust log (REQ-013: log all flagging activity). */
export interface UncertaintyCheck {
  subject: string;
  metric: string;
  uncertain: boolean;
  category: UncertaintyCategory;
  confidenceScore: number;
  mechanismFailure: boolean;
  errorClass?: "FlagEvaluationError";
}

export interface UncertaintyCheckOutcome {
  result: UncertaintyFlagResult;
  mechanismFailure: boolean;
  summary: UncertaintyCheck;
}

/**
 * Runs the detector on one record, fail-safe: if the detector throws, the
 * record is flagged for review rather than passed through (same policy as
 * flagForReview), the failure is logged as a structured event, and the
 * returned summary carries `mechanismFailure: true` so the caller's single
 * trust-log entry records it too. Replaces the four identical try/catch
 * blocks the insight generators used to carry.
 */
export function runUncertaintyCheck(
  record: DataRecord,
  options: { source: string; subject: string; detector?: SyncDataUncertaintyDetector },
): UncertaintyCheckOutcome {
  const detector = options.detector ?? detectDataUncertainty;
  let result: UncertaintyFlagResult;
  let mechanismFailure = false;
  try {
    result = detector(record);
  } catch (error) {
    mechanismFailure = true;
    console.error(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: "error",
        service: "backend",
        event: "uncertainty_check_failed",
        error_class: "FlagEvaluationError",
        outcome: "failure",
        context: {
          source: options.source,
          subject: options.subject,
          metric: record.metric,
          errorMessage: error instanceof Error ? error.message : String(error),
        },
      }),
    );
    result = {
      uncertain: true,
      category: "malformed_input",
      confidenceScore: 0,
      reason: "The uncertainty check failed unexpectedly, so this record is flagged for review rather than assumed safe.",
    };
  }

  return {
    result,
    mechanismFailure,
    summary: {
      subject: options.subject,
      metric: record.metric,
      uncertain: result.uncertain,
      category: result.category,
      confidenceScore: result.confidenceScore,
      mechanismFailure,
      ...(mechanismFailure ? { errorClass: "FlagEvaluationError" as const } : {}),
    },
  };
}

/**
 * A data uncertainty waiting for a person. Written into the generating
 * run's trust-log entry as `pendingReviewFlags`; it stays pending until a
 * matching review decision is logged (see reviewDecisions.ts), so the
 * review queue is derived from the tamper-evident log itself rather than a
 * second store that could drift from it.
 */
export const ReviewFlagSchema = z.object({
  /** Deterministic: the same batch re-processed yields the same ID, so a re-run never duplicates a pending item. */
  flagId: z.string().min(1),
  source: z.string().min(1),
  /** The idempotency key of the run that raised it (the ingested batch). */
  batchKey: z.string().min(1),
  /** The same string as in the insights' dataUncertainties list. */
  code: z.string().min(1),
  reason: z.string().min(1),
  reviewStatus: z.literal("pending_review"),
});

export type ReviewFlag = z.infer<typeof ReviewFlagSchema>;

/**
 * Turns every dataUncertainties code from one run into a pending review
 * flag, so nothing the generator noticed is left as a bare label. Detector
 * findings carry the detector's own reason; the generators' batch-level
 * codes get a fixed plain-English one.
 */
export function buildReviewFlags(
  source: string,
  batchKey: string,
  codes: readonly string[],
  reasonsByCode: Readonly<Record<string, string>> = {},
): ReviewFlag[] {
  const unique = Array.from(new Set(codes));
  return unique.map((code) => ({
    flagId: `${source}:${batchKey}:${code}`,
    source,
    batchKey,
    code,
    reason: reasonsByCode[code] ?? describeCode(code),
    reviewStatus: "pending_review" as const,
  }));
}

function describeCode(code: string): string {
  if (code === "no_records_ingested") return "No records were ingested for this run.";
  if (code === "stale_data") return "The most recent record is older than the staleness threshold.";
  if (code.startsWith("missing_record_type:")) return `No ${code.split(":")[1]} records were ingested for this run.`;
  if (code.endsWith("_payload_malformed")) return "A record's payload did not have the expected shape.";
  return "Flagged by an automatic data check; a person should confirm it before it is relied on.";
}
