import { Router, Request, Response } from "express";
import { listPendingReviews, recordReviewDecision } from "../services/uncertaintyFlagging/reviewDecisions";
import { DEFAULT_TRUST_LOG_PATH, FileTrustLogger } from "../services/trustSpine/fileTrustLogger";
import { TrustLogger } from "../services/trustSpine/types";

export interface ReviewRouteDeps {
  /** Defaults to a FileTrustLogger at DEFAULT_TRUST_LOG_PATH — the same log the insight generators write flags to. */
  trustLogger?: TrustLogger;
}

/**
 * STORY-009's human-review surface:
 *   GET  /api/reviews/pending    → { pending: ReviewFlag[] }
 *   POST /api/reviews/decisions  → record one person's decision on a flag
 *
 * POST status codes: 201 recorded, 200 safe replay of the same decision,
 * 400 malformed body, 404 flag never raised, 409 a different decision
 * already closed the flag, 500 trust-log failure (detail logged here only,
 * never returned — same trust-boundary policy as dashboardRoute.ts).
 * One logger instance per router so concurrent requests share its write queue.
 */
export function createReviewRouter(deps: ReviewRouteDeps = {}): Router {
  const router = Router();
  const trustLogger = deps.trustLogger ?? new FileTrustLogger(DEFAULT_TRUST_LOG_PATH);

  router.get("/pending", async (_req: Request, res: Response) => {
    try {
      res.status(200).json({ pending: await listPendingReviews(trustLogger) });
    } catch (error) {
      logRouteError("review_pending_failed", error);
      res.status(500).json({ error: "internal_error" });
    }
  });

  router.post("/decisions", async (req: Request, res: Response) => {
    try {
      const result = await recordReviewDecision(req.body, trustLogger);
      switch (result.outcome) {
        case "invalid_input":
          res.status(400).json({ error: "invalid_request", message: result.errorMessage });
          return;
        case "unknown_flag":
          res.status(404).json({ error: "unknown_flag" });
          return;
        case "already_decided":
          res.status(409).json(result);
          return;
        case "replayed":
          res.status(200).json(result);
          return;
        case "recorded":
          res.status(201).json(result);
          return;
      }
    } catch (error) {
      logRouteError("review_decision_failed", error);
      res.status(500).json({ error: "internal_error" });
    }
  });

  return router;
}

function logRouteError(event: string, error: unknown): void {
  console.error(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: "error",
      service: "backend",
      event,
      outcome: "failure",
      error_class: (error as { errorClass?: string }).errorClass ?? "UnexpectedError",
      context: { errorMessage: error instanceof Error ? error.message : String(error) },
    }),
  );
}
