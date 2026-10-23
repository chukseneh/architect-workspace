import test from "node:test";
import assert from "node:assert/strict";
import { listPendingReviews, recordReviewDecision } from "./reviewDecisions";
import { buildReviewFlags } from "./reviewFlags";
import { FakeTrustLogger } from "../trustSpine/fakeTrustLogger";

const FLAGS = buildReviewFlags("ambulance", "batch-1", ["stale_data", "most_recent_handover_uncertain:stale_data"]);
const [STALE, HANDOVER] = FLAGS;

/** Simulates an insight generator having raised FLAGS in its trust-log entry. */
async function loggerWithRaisedFlags(): Promise<FakeTrustLogger> {
  const trustLogger = new FakeTrustLogger();
  await trustLogger.record({
    idempotencyKey: "batch-1",
    processType: "prediction",
    processName: "generateAmbulanceInsights",
    outcome: "success",
    context: { pendingReviewFlags: FLAGS },
  });
  return trustLogger;
}

test("listPendingReviews: every raised flag is pending until a person decides", async () => {
  const pending = await listPendingReviews(await loggerWithRaisedFlags());
  assert.deepEqual(pending.map((flag) => flag.flagId), [STALE!.flagId, HANDOVER!.flagId]);
});

test("listPendingReviews: an empty log has an empty queue (boundary)", async () => {
  assert.deepEqual(await listPendingReviews(new FakeTrustLogger()), []);
});

test("recordReviewDecision: a decision is trust-logged with who decided, and closes the flag", async () => {
  const trustLogger = await loggerWithRaisedFlags();
  const result = await recordReviewDecision(
    { flagId: STALE!.flagId, reviewer: "ops-lead", decision: "confirmed_uncertain", note: "Feed was down overnight." },
    trustLogger,
  );

  assert.equal(result.outcome, "recorded");
  const entry = trustLogger.records.at(-1);
  assert.equal(entry?.processType, "review");
  assert.deepEqual(entry?.context, {
    flagId: STALE!.flagId,
    reviewer: "ops-lead",
    decision: "confirmed_uncertain",
    note: "Feed was down overnight.",
  });
  assert.deepEqual((await listPendingReviews(trustLogger)).map((flag) => flag.flagId), [HANDOVER!.flagId]);
});

test("recordReviewDecision: a false positive can be dismissed, which also closes the flag", async () => {
  const trustLogger = await loggerWithRaisedFlags();
  const result = await recordReviewDecision(
    { flagId: HANDOVER!.flagId, reviewer: "ops-lead", decision: "dismissed_false_positive" },
    trustLogger,
  );

  assert.equal(result.outcome, "recorded");
  assert.ok(!(await listPendingReviews(trustLogger)).some((flag) => flag.flagId === HANDOVER!.flagId));
});

test("idempotency: re-sending the same decision is a replay and writes nothing new", async () => {
  const trustLogger = await loggerWithRaisedFlags();
  const input = { flagId: STALE!.flagId, reviewer: "ops-lead", decision: "confirmed_uncertain" };
  const first = await recordReviewDecision(input, trustLogger);
  const countAfterFirst = trustLogger.records.length;
  const second = await recordReviewDecision(input, trustLogger);

  assert.equal(first.outcome, "recorded");
  assert.equal(second.outcome, "replayed");
  if (first.outcome === "recorded" && second.outcome === "replayed") {
    assert.equal(second.transactionId, first.transactionId);
  }
  assert.equal(trustLogger.records.length, countAfterFirst);
});

test("a different decision on an already-closed flag is refused; the first decision stands", async () => {
  const trustLogger = await loggerWithRaisedFlags();
  await recordReviewDecision({ flagId: STALE!.flagId, reviewer: "ops-lead", decision: "confirmed_uncertain" }, trustLogger);
  const second = await recordReviewDecision(
    { flagId: STALE!.flagId, reviewer: "someone-else", decision: "dismissed_false_positive" },
    trustLogger,
  );

  assert.equal(second.outcome, "already_decided");
  if (second.outcome === "already_decided") {
    assert.equal(second.decision, "confirmed_uncertain");
    assert.equal(second.reviewer, "ops-lead");
  }
});

test("concurrency: two simultaneous decisions on one flag produce exactly one decision entry", async () => {
  const trustLogger = await loggerWithRaisedFlags();
  const results = await Promise.all([
    recordReviewDecision({ flagId: STALE!.flagId, reviewer: "a", decision: "confirmed_uncertain" }, trustLogger),
    recordReviewDecision({ flagId: STALE!.flagId, reviewer: "b", decision: "dismissed_false_positive" }, trustLogger),
  ]);

  assert.equal(trustLogger.records.filter((record) => record.processType === "review").length, 1);
  assert.equal(results.filter((result) => result.outcome === "recorded").length, 1);
});

test("a flag ID that was never raised is rejected and nothing is written", async () => {
  const trustLogger = await loggerWithRaisedFlags();
  const before = trustLogger.records.length;
  const result = await recordReviewDecision(
    { flagId: "ambulance:batch-1:invented", reviewer: "ops-lead", decision: "confirmed_uncertain" },
    trustLogger,
  );

  assert.equal(result.outcome, "unknown_flag");
  assert.equal(trustLogger.records.length, before);
});

test("malformed input is rejected before anything is read or written", async () => {
  const trustLogger = await loggerWithRaisedFlags();
  const before = trustLogger.records.length;
  const bad = [
    {},
    { flagId: STALE!.flagId, decision: "confirmed_uncertain" },
    { flagId: STALE!.flagId, reviewer: "   ", decision: "confirmed_uncertain" },
    { flagId: STALE!.flagId, reviewer: "ops-lead", decision: "approve" },
    { flagId: STALE!.flagId, reviewer: "ops-lead", decision: "confirmed_uncertain", note: "x".repeat(1001) },
    { flagId: STALE!.flagId, reviewer: "r".repeat(201), decision: "confirmed_uncertain" },
  ];
  for (const input of bad) {
    assert.equal((await recordReviewDecision(input, trustLogger)).outcome, "invalid_input");
  }
  assert.equal(trustLogger.records.length, before);
});

test("boundary: a 1000-character note and a 200-character reviewer name are accepted", async () => {
  const result = await recordReviewDecision(
    { flagId: STALE!.flagId, reviewer: "r".repeat(200), decision: "confirmed_uncertain", note: "x".repeat(1000) },
    await loggerWithRaisedFlags(),
  );
  assert.equal(result.outcome, "recorded");
});

test("re-processing the same batch does not duplicate pending items", async () => {
  const trustLogger = await loggerWithRaisedFlags();
  await trustLogger.record({
    idempotencyKey: "batch-1-reprocessed",
    processType: "prediction",
    processName: "generateAmbulanceInsights",
    outcome: "success",
    context: { pendingReviewFlags: FLAGS },
  });

  assert.equal((await listPendingReviews(trustLogger)).length, FLAGS.length);
});

test("a malformed pendingReviewFlags item is skipped without hiding the valid ones", async () => {
  const trustLogger = await loggerWithRaisedFlags();
  await trustLogger.record({
    idempotencyKey: "corrupt-entry",
    processType: "prediction",
    processName: "generateCommunityInsights",
    outcome: "success",
    context: { pendingReviewFlags: [{ flagId: "missing-everything-else" }] },
  });

  assert.equal((await listPendingReviews(trustLogger)).length, FLAGS.length);
});

test("failure path: a trust-log write failure propagates (fail loud), so the route can return 500", async () => {
  const trustLogger = await loggerWithRaisedFlags();
  trustLogger.failNextWrite = true;
  await assert.rejects(
    recordReviewDecision({ flagId: STALE!.flagId, reviewer: "ops-lead", decision: "confirmed_uncertain" }, trustLogger),
    { name: "TrustSpineError" },
  );
});
