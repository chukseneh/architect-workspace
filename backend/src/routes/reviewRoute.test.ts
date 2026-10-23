import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../app";
import { FakeNhsCentralDataClient } from "../services/nhsCentralData/fakeNhsCentralDataClient";
import { MockAmbulanceClient } from "../services/ambulance/mockAmbulanceClient";
import { MockCommunityClient } from "../services/community/mockCommunityClient";
import { FakePressurePredictionClient } from "../intelligence/fakePressurePredictionClient";
import { FakeTrustLogger } from "../services/trustSpine/fakeTrustLogger";
import { buildReviewFlags } from "../services/uncertaintyFlagging/reviewFlags";
import { TrustSpineError } from "../services/trustSpine/types";

const FLAGS = buildReviewFlags("community", "batch-9", ["stale_data"]);
const FLAG_ID = FLAGS[0]!.flagId;

async function seededLogger(): Promise<FakeTrustLogger> {
  const trustLogger = new FakeTrustLogger();
  await trustLogger.record({
    idempotencyKey: "batch-9",
    processType: "prediction",
    processName: "generateCommunityInsights",
    outcome: "success",
    context: { pendingReviewFlags: FLAGS },
  });
  return trustLogger;
}

const DECISION = { flagId: FLAG_ID, reviewer: "ops-lead", decision: "confirmed_uncertain" };

test("GET /api/reviews/pending lists raised flags", async () => {
  const app = createApp({ review: { trustLogger: await seededLogger() } });
  const response = await request(app).get("/api/reviews/pending");

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.pending.map((flag: { flagId: string }) => flag.flagId), [FLAG_ID]);
});

test("POST /api/reviews/decisions: 201 recorded, then 200 on an identical replay, and the queue empties", async () => {
  const app = createApp({ review: { trustLogger: await seededLogger() } });

  const first = await request(app).post("/api/reviews/decisions").send(DECISION);
  const replay = await request(app).post("/api/reviews/decisions").send(DECISION);
  const pending = await request(app).get("/api/reviews/pending");

  assert.equal(first.status, 201);
  assert.equal(replay.status, 200);
  assert.equal(replay.body.transactionId, first.body.transactionId);
  assert.deepEqual(pending.body.pending, []);
});

test("POST /api/reviews/decisions: 409 when a different decision already closed the flag", async () => {
  const app = createApp({ review: { trustLogger: await seededLogger() } });
  await request(app).post("/api/reviews/decisions").send(DECISION);
  const response = await request(app)
    .post("/api/reviews/decisions")
    .send({ ...DECISION, decision: "dismissed_false_positive" });

  assert.equal(response.status, 409);
  assert.equal(response.body.decision, "confirmed_uncertain");
});

test("POST /api/reviews/decisions: 404 for a flag never raised, 400 for a malformed body", async () => {
  const app = createApp({ review: { trustLogger: await seededLogger() } });

  const unknown = await request(app).post("/api/reviews/decisions").send({ ...DECISION, flagId: "nope" });
  const malformed = await request(app).post("/api/reviews/decisions").send({ flagId: FLAG_ID });
  const empty = await request(app).post("/api/reviews/decisions").send({});

  assert.equal(unknown.status, 404);
  assert.equal(malformed.status, 400);
  assert.equal(empty.status, 400);
});

test("failure path: a trust-log failure returns a generic 500 without leaking detail", async () => {
  const trustLogger = await seededLogger();
  trustLogger.failNextWrite = true;
  const app = createApp({ review: { trustLogger } });

  const response = await request(app).post("/api/reviews/decisions").send(DECISION);

  assert.equal(response.status, 500);
  assert.deepEqual(response.body, { error: "internal_error" });
});

test("failure path: an unreadable trust log returns 500 on the pending list", async () => {
  const trustLogger = new FakeTrustLogger();
  trustLogger.readEntries = async () => {
    throw new TrustSpineError("LogTamperingDetectedError", "line 3 is not a valid entry");
  };
  const app = createApp({ review: { trustLogger } });

  const response = await request(app).get("/api/reviews/pending");

  assert.equal(response.status, 500);
  assert.deepEqual(response.body, { error: "internal_error" });
});

test("end to end: a real decision cycle raises review flags that a person can then close over HTTP", async () => {
  const trustLogger = new FakeTrustLogger();
  const app = createApp({
    decisionCycle: {
      nhsClient: new FakeNhsCentralDataClient(),
      ambulanceClient: new MockAmbulanceClient(),
      communityClient: new MockCommunityClient(),
      predictionClient: new FakePressurePredictionClient(),
      trustLogger,
    },
    review: { trustLogger },
  });

  const run = await request(app)
    .post("/api/decision-cycle/run")
    .send({ icbNames: ["NHS Greater Manchester ICB"], since: "2026-01-01T00:00:00.000Z" });
  assert.equal(run.status, 200);

  // The mock feeds' fixture timestamps are in the past relative to the real clock, so the staleness checks fire.
  const before = await request(app).get("/api/reviews/pending");
  assert.ok(before.body.pending.length > 0, "the run must raise at least one flag for a person");

  const target = before.body.pending[0] as { flagId: string };
  const decided = await request(app)
    .post("/api/reviews/decisions")
    .send({ flagId: target.flagId, reviewer: "ops-lead", decision: "confirmed_uncertain" });
  const after = await request(app).get("/api/reviews/pending");

  assert.equal(decided.status, 201);
  assert.equal(after.body.pending.length, before.body.pending.length - 1);
});
