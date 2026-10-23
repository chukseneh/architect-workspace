import test from "node:test";
import assert from "node:assert/strict";
import { generateNhsInsights } from "./generateNhsInsights";
import { NhsCentralDataRecord } from "./types";
import { FakeTrustLogger } from "../trustSpine/fakeTrustLogger";
import { TrustSpineError } from "../trustSpine/types";

const FIXED_NOW = new Date("2026-08-27T09:00:00.000Z");

const MANCHESTER: NhsCentralDataRecord = {
  icbName: "NHS Greater Manchester ICB",
  region: "North West",
  opelLevel: 3,
  ambulanceHandoverOver60MinPct: 18.4,
  dischargeDelayBeddays: 142,
  criticalCareOccupancyPct: 91,
  lastUpdated: "2026-08-27T06:00:00.000Z",
};
const SOUTH_EAST_LONDON: NhsCentralDataRecord = {
  icbName: "NHS South East London ICB",
  region: "London",
  opelLevel: 4,
  ambulanceHandoverOver60MinPct: 27.1,
  dischargeDelayBeddays: 210,
  criticalCareOccupancyPct: 97,
  lastUpdated: "2026-08-27T07:00:00.000Z",
};
const WEST_YORKSHIRE: NhsCentralDataRecord = {
  icbName: "NHS West Yorkshire ICB",
  region: "Yorkshire",
  opelLevel: 2,
  ambulanceHandoverOver60MinPct: 9.8,
  dischargeDelayBeddays: 76,
  criticalCareOccupancyPct: 82,
  lastUpdated: "2026-08-27T05:30:00.000Z",
};

test("happy path: aggregates across all records, no uncertainty flags when fresh", async () => {
  const { insights } = await generateNhsInsights([MANCHESTER, SOUTH_EAST_LONDON, WEST_YORKSHIRE], {
    now: FIXED_NOW,
    idempotencyKey: "nhs-insights-test-1",
    trustLogger: new FakeTrustLogger(),
  });

  assert.equal(insights.recordCount, 3);
  assert.equal(insights.averageOpelLevel, (3 + 4 + 2) / 3);
  assert.equal(insights.maxOpelLevel, 4);
  assert.deepEqual(insights.icbsAtOpelLevel4, ["NHS South East London ICB"]);
  assert.equal(insights.averageAmbulanceHandoverOver60MinPct, (18.4 + 27.1 + 9.8) / 3);
  assert.equal(insights.mostRecentUpdateAt, "2026-08-27T07:00:00.000Z");
  assert.deepEqual(insights.dataUncertainties, []);
});

test("trust spine: a completed prediction process is logged exactly once with its transaction ID", async () => {
  const trustLogger = new FakeTrustLogger();
  const { transactionId } = await generateNhsInsights([MANCHESTER, SOUTH_EAST_LONDON, WEST_YORKSHIRE], {
    now: FIXED_NOW,
    idempotencyKey: "nhs-insights-test-trust",
    trustLogger,
  });

  assert.equal(trustLogger.records.length, 1);
  assert.equal(trustLogger.records[0]?.processType, "prediction");
  assert.equal(typeof transactionId, "string");
});

test("trust spine: replaying the same idempotencyKey reuses the same transaction ID", async () => {
  const trustLogger = new FakeTrustLogger();
  const first = await generateNhsInsights([MANCHESTER, SOUTH_EAST_LONDON, WEST_YORKSHIRE], {
    now: FIXED_NOW,
    idempotencyKey: "nhs-insights-test-replay",
    trustLogger,
  });
  const second = await generateNhsInsights([MANCHESTER, SOUTH_EAST_LONDON, WEST_YORKSHIRE], {
    now: FIXED_NOW,
    idempotencyKey: "nhs-insights-test-replay",
    trustLogger,
  });

  assert.equal(trustLogger.records.length, 1, "the second run must not create a second trust-log entry");
  assert.equal(second.transactionId, first.transactionId);
});

test("failure path: a trust-log write failure fails prediction loudly instead of returning unlogged insights", async () => {
  const trustLogger = new FakeTrustLogger();
  trustLogger.failNextWrite = true;

  await assert.rejects(
    () =>
      generateNhsInsights([MANCHESTER, SOUTH_EAST_LONDON, WEST_YORKSHIRE], {
        now: FIXED_NOW,
        idempotencyKey: "nhs-insights-test-log-failure",
        trustLogger,
      }),
    (error: unknown) => error instanceof TrustSpineError && error.errorClass === "LogWriteError",
  );
});

test("uncertainty: empty input flags no_records_ingested and yields no aggregates", async () => {
  const { insights } = await generateNhsInsights([], {
    now: FIXED_NOW,
    idempotencyKey: "nhs-insights-test-empty",
    trustLogger: new FakeTrustLogger(),
  });

  assert.equal(insights.recordCount, 0);
  assert.equal(insights.averageOpelLevel, null);
  assert.equal(insights.maxOpelLevel, null);
  assert.deepEqual(insights.icbsAtOpelLevel4, []);
  assert.equal(insights.mostRecentUpdateAt, null);
  assert.deepEqual(insights.dataUncertainties, ["no_records_ingested"]);
});

test("uncertainty: no ICB at OPEL 4 yields an empty list, not an error", async () => {
  const { insights } = await generateNhsInsights([MANCHESTER, WEST_YORKSHIRE], {
    now: FIXED_NOW,
    idempotencyKey: "nhs-insights-test-no-opel4",
    trustLogger: new FakeTrustLogger(),
  });

  assert.deepEqual(insights.icbsAtOpelLevel4, []);
  assert.equal(insights.maxOpelLevel, 3);
});

test("uncertainty: data older than the staleness threshold is flagged", async () => {
  const farFuture = new Date("2026-08-30T09:00:00.000Z"); // 3 days after the most recent record
  const { insights } = await generateNhsInsights([MANCHESTER, SOUTH_EAST_LONDON, WEST_YORKSHIRE], {
    now: farFuture,
    idempotencyKey: "nhs-insights-test-stale",
    trustLogger: new FakeTrustLogger(),
  });

  assert.ok(insights.dataUncertainties.includes("stale_data"));
});

test("STORY-009 integration: a genuinely stale ICB record is flagged per-ICB via the general uncertainty-flagging mechanism", async () => {
  const farFuture = new Date("2026-08-30T09:00:00.000Z"); // well past all 3 records' 8h-frequency/3x threshold
  const { insights } = await generateNhsInsights([MANCHESTER, SOUTH_EAST_LONDON, WEST_YORKSHIRE], {
    now: farFuture,
    idempotencyKey: "nhs-insights-test-capacity-uncertainty-stale",
    trustLogger: new FakeTrustLogger(),
  });

  assert.ok(insights.dataUncertainties.includes(`icb_metric_uncertain:${MANCHESTER.icbName}:stale_data`));
  assert.ok(insights.dataUncertainties.includes(`icb_metric_uncertain:${SOUTH_EAST_LONDON.icbName}:stale_data`));
  assert.ok(insights.dataUncertainties.includes(`icb_metric_uncertain:${WEST_YORKSHIRE.icbName}:stale_data`));
});

test("STORY-009 integration: fresh ICB records are not flagged by the general uncertainty-flagging mechanism", async () => {
  const { insights } = await generateNhsInsights([MANCHESTER, SOUTH_EAST_LONDON, WEST_YORKSHIRE], {
    now: FIXED_NOW,
    idempotencyKey: "nhs-insights-test-capacity-uncertainty-fresh",
    trustLogger: new FakeTrustLogger(),
  });

  assert.ok(
    !insights.dataUncertainties.some((flag) => flag.startsWith("icb_metric_uncertain:")),
    "fresh, plausible ICB metrics must not be flagged",
  );
});

test("STORY-009 trust: every uncertainty check, clean or flagged, is in the single trust-log entry with the pending review flags", async () => {
  const trustLogger = new FakeTrustLogger();
  const { insights } = await generateNhsInsights([MANCHESTER, SOUTH_EAST_LONDON, WEST_YORKSHIRE], {
    now: FIXED_NOW,
    idempotencyKey: "nhs-insights-review-logging",
    trustLogger,
  });

  assert.equal(trustLogger.records.length, 1, "still logged exactly once");
  const context = trustLogger.records[0]?.context ?? {};
  const checks = context["uncertaintyChecks"] as Array<{ uncertain: boolean; mechanismFailure: boolean }>;
  assert.ok(Array.isArray(checks) && checks.length > 0, "each detector run is logged, including clean ones");
  assert.ok(checks.every((check) => check.mechanismFailure === false));
  assert.deepEqual(context["pendingReviewFlags"], insights.reviewFlags);
  assert.deepEqual(
    insights.reviewFlags.map((flag) => flag.code),
    insights.dataUncertainties,
    "every dataUncertainties code becomes a pending review flag",
  );
  assert.ok(insights.reviewFlags.every((flag) => flag.reviewStatus === "pending_review"));
});

test("STORY-009 failure path: a throwing detector flags the record for review and records the failure in the trust log", async () => {
  const trustLogger = new FakeTrustLogger();
  const { insights } = await generateNhsInsights([MANCHESTER, SOUTH_EAST_LONDON, WEST_YORKSHIRE], {
    now: FIXED_NOW,
    idempotencyKey: "nhs-insights-detector-failure",
    trustLogger,
    uncertaintyDetector: () => {
      throw new Error("detector exploded");
    },
  });

  assert.ok(insights.dataUncertainties.some((code) => code.startsWith("icb_metric_check_failed:")));
  assert.ok(insights.reviewFlags.some((flag) => flag.code.startsWith("icb_metric_check_failed:")));
  assert.equal(trustLogger.records.length, 1);
  const checks = trustLogger.records[0]?.context?.["uncertaintyChecks"] as Array<{ mechanismFailure: boolean; errorClass?: string }>;
  assert.ok(checks.length > 0 && checks.every((check) => check.mechanismFailure && check.errorClass === "FlagEvaluationError"));
});
