import { z } from "zod";
import { TrustLogReadEntry, TrustLogger } from "../trustSpine/types";
import { ReviewFlag, ReviewFlagSchema } from "./reviewFlags";

export const ReviewDecisionInputSchema = z.object({
  flagId: z.string().min(1).max(500),
  reviewer: z.string().trim().min(1).max(200),
  decision: z.enum(["confirmed_uncertain", "dismissed_false_positive"]),
  note: z.string().max(1000).optional(),
});

export type ReviewDecisionInput = z.infer<typeof ReviewDecisionInputSchema>;

const REVIEW_PROCESS_NAME = "recordReviewDecision";

export type RecordReviewDecisionResult =
  | { outcome: "invalid_input"; errorMessage: string }
  | { outcome: "unknown_flag" }
  /** The same reviewer re-sent the same decision: safe replay, nothing new written. */
  | { outcome: "replayed"; transactionId: string }
  /** A different decision already closed this flag; the first one stands. */
  | { outcome: "already_decided"; transactionId: string; decision: string; reviewer: string }
  | { outcome: "recorded"; transactionId: string };

/**
 * REQ-013's "ensures human review" half: a person's decision on a pending
 * data-uncertainty flag, written to the same tamper-evident trust log that
 * raised the flag. One decision closes a flag. The idempotency key is the
 * flag ID, so a double-submit or retry can never write two decisions, and
 * "dismissed_false_positive" gives the story's false-positive failure path
 * a recorded way out instead of the flag sitting there forever.
 *
 * Failure modes: malformed input → invalid_input (nothing written); a flag
 * ID never raised → unknown_flag (nothing written); a trust-log read/write
 * failure throws TrustSpineError, the same fail-loud policy as every other
 * trust-spine caller — the HTTP route turns it into a generic 500.
 */
export async function recordReviewDecision(
  rawInput: unknown,
  trustLogger: TrustLogger,
): Promise<RecordReviewDecisionResult> {
  const parsed = ReviewDecisionInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { outcome: "invalid_input", errorMessage: parsed.error.message };
  }
  const input = parsed.data;

  const entries = await trustLogger.readEntries();
  const existing = findDecision(entries, input.flagId);
  if (existing) return describeExisting(existing, input);

  if (!collectRaisedFlags(entries).has(input.flagId)) {
    return { outcome: "unknown_flag" };
  }

  const { transactionId, replayed } = await trustLogger.record({
    idempotencyKey: decisionKey(input.flagId),
    processType: "review",
    processName: REVIEW_PROCESS_NAME,
    outcome: "success",
    context: {
      flagId: input.flagId,
      reviewer: input.reviewer,
      decision: input.decision,
      ...(input.note ? { note: input.note } : {}),
    },
  });

  if (replayed) {
    // Lost a race with a concurrent decision on the same flag: report what actually landed.
    const winner = findDecision(await trustLogger.readEntries(), input.flagId);
    if (winner) return describeExisting(winner, input);
  }
  return { outcome: "recorded", transactionId };
}

/**
 * The review queue: every flag any run has raised, minus those with a
 * logged decision. Newest raise wins when the same flag ID appears twice
 * (a re-processed batch), which keeps the queue free of duplicates.
 * A malformed pendingReviewFlags item is skipped with a structured warning
 * rather than failing the whole queue, so one bad entry cannot hide the rest.
 */
export async function listPendingReviews(trustLogger: TrustLogger): Promise<ReviewFlag[]> {
  const entries = await trustLogger.readEntries();
  const raised = collectRaisedFlags(entries);
  return Array.from(raised.values()).filter((flag) => !findDecision(entries, flag.flagId));
}

function collectRaisedFlags(entries: readonly TrustLogReadEntry[]): Map<string, ReviewFlag> {
  const raised = new Map<string, ReviewFlag>();
  for (const entry of entries) {
    const items = entry.context["pendingReviewFlags"];
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      const flag = ReviewFlagSchema.safeParse(item);
      if (flag.success) {
        raised.set(flag.data.flagId, flag.data);
      } else {
        console.warn(
          JSON.stringify({
            timestamp: new Date().toISOString(),
            level: "warn",
            service: "backend",
            event: "review_flag_unreadable",
            error_class: "ContractViolation",
            outcome: "partial",
            context: { transactionId: entry.transactionId, validationError: flag.error.message },
          }),
        );
      }
    }
  }
  return raised;
}

function findDecision(entries: readonly TrustLogReadEntry[], flagId: string): TrustLogReadEntry | undefined {
  return entries.find((entry) => entry.processType === "review" && entry.idempotencyKey === decisionKey(flagId));
}

function describeExisting(existing: TrustLogReadEntry, input: ReviewDecisionInput): RecordReviewDecisionResult {
  const decision = String(existing.context["decision"]);
  const reviewer = String(existing.context["reviewer"]);
  if (decision === input.decision && reviewer === input.reviewer) {
    return { outcome: "replayed", transactionId: existing.transactionId };
  }
  return { outcome: "already_decided", transactionId: existing.transactionId, decision, reviewer };
}

function decisionKey(flagId: string): string {
  return `review-decision:${flagId}`;
}
