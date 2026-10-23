import test from "node:test";
import assert from "node:assert/strict";
import { buildReviewFlags, runUncertaintyCheck } from "./reviewFlags";
import { DataRecord } from "./types";

const FRESH: DataRecord = {
  system: "gpPms",
  metric: "capacityUtilization",
  value: 0.8,
  recordedAt: "2026-08-22T08:00:00.000Z",
  lastUpdatedMinutesAgo: 60,
  expectedUpdateFrequencyMinutes: 480,
};

test("runUncertaintyCheck: a clean record is not flagged, and the check is still summarised for the trust log", () => {
  const check = runUncertaintyCheck(FRESH, { source: "gpPms", subject: "capacity" });

  assert.equal(check.result.uncertain, false);
  assert.equal(check.mechanismFailure, false);
  assert.deepEqual(check.summary, {
    subject: "capacity",
    metric: "capacityUtilization",
    uncertain: false,
    category: "none",
    confidenceScore: check.result.confidenceScore,
    mechanismFailure: false,
  });
});

test("runUncertaintyCheck: a stale record is flagged with the detector's category", () => {
  const check = runUncertaintyCheck({ ...FRESH, lastUpdatedMinutesAgo: 5000 }, { source: "gpPms", subject: "capacity" });

  assert.equal(check.result.uncertain, true);
  assert.equal(check.result.category, "stale_data");
  assert.equal(check.summary.uncertain, true);
});

test("runUncertaintyCheck: a throwing detector fails safe to flagged, with mechanismFailure and an error class", () => {
  const check = runUncertaintyCheck(FRESH, {
    source: "gpPms",
    subject: "capacity",
    detector: () => {
      throw new Error("detector exploded");
    },
  });

  assert.equal(check.result.uncertain, true);
  assert.equal(check.mechanismFailure, true);
  assert.equal(check.summary.mechanismFailure, true);
  assert.equal(check.summary.errorClass, "FlagEvaluationError");
});

test("buildReviewFlags: every code becomes a pending flag with a deterministic ID", () => {
  const flags = buildReviewFlags("ambulance", "batch-1", ["stale_data", "most_recent_handover_uncertain:stale_data"], {
    "most_recent_handover_uncertain:stale_data": "Detector reason.",
  });

  assert.equal(flags.length, 2);
  assert.deepEqual(
    flags.map((flag) => flag.flagId),
    ["ambulance:batch-1:stale_data", "ambulance:batch-1:most_recent_handover_uncertain:stale_data"],
  );
  assert.ok(flags.every((flag) => flag.reviewStatus === "pending_review"));
  assert.equal(flags[0]?.reason, "The most recent record is older than the staleness threshold.");
  assert.equal(flags[1]?.reason, "Detector reason.");
});

test("buildReviewFlags: idempotent — same inputs give identical flags, and a repeated code is not duplicated", () => {
  const first = buildReviewFlags("gpPms", "batch-2", ["no_records_ingested", "no_records_ingested"]);
  const second = buildReviewFlags("gpPms", "batch-2", ["no_records_ingested"]);

  assert.equal(first.length, 1);
  assert.deepEqual(first, second);
});

test("buildReviewFlags: no codes means no flags (boundary)", () => {
  assert.deepEqual(buildReviewFlags("community", "batch-3", []), []);
});
