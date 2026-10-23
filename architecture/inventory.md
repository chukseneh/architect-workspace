# Component inventory

Scanned 2026-10-09 from the working tree at `C:\Users\abc\Documents\AI-Project`.

Every row below cites a path that exists in this repo. Nothing here is listed because a
system "like this" usually has it — where a category turned up nothing, the section says so
and names the search that came back empty. `node_modules/`, `.venv/`, `__pycache__/`,
`backend/dist/` (compiled output of `backend/src/`) and `.git/` were excluded.

---

## A. Services and entry points

| COMPONENT | PATH | ONE-LINE PURPOSE |
|---|---|---|
| Backend HTTP server | `backend/src/index.ts` | Listens on `PORT` (default 3001), logs one JSON `server_started` event, closes cleanly on SIGTERM. |
| Express app factory | `backend/src/app.ts` | Builds the app per call (not a singleton), exposes `GET /health`, mounts the three API routers with injectable dependencies. |
| Dashboard route | `backend/src/routes/dashboardRoute.ts` | `POST /api/dashboard` — Zod-validates an array of ICB entries, returns a dashboard snapshot. |
| Decision-cycle route | `backend/src/routes/decisionCycleRoute.ts` | `POST /api/decision-cycle` — runs the multi-source decision cycle for named ICBs since a timestamp, 8s default route timeout. |
| Scenario route | `backend/src/routes/scenarioRoute.ts` | `POST /api/scenario` — scores a what-if scenario for one ICB, with a per-attempt model timeout and a 200-char cap on the interpolated ICB name. |
| Decision-cycle orchestrator | `backend/src/intelligence/decisionCycle.ts` | Ingests ambulance, community and NHS-central sources, then fans out pressure predictions under a concurrency cap (default 5) and a 1-hour budget. |
| Frontend SPA shell | `frontend/src/main.tsx`, `frontend/src/App.tsx` | React 19 entry point that mounts the dashboard and simulator pages. |
| Dashboard page | `frontend/src/pages/DashboardPage.tsx` | Renders the ICB pressure snapshot returned by the backend. |
| Simulator page | `frontend/src/pages/SimulatorPage.tsx` | Collects what-if inputs and renders the scored scenario. |
| Frontend API clients | `frontend/src/services/dashboardApi.ts`, `frontend/src/services/scenarioApi.ts` | Typed `fetch` wrappers for the two backend endpoints, with a client-side timeout. |
| Vite dev server and `/api` proxy | `frontend/vite.config.ts` | Serves the SPA in dev and proxies API calls to `http://localhost:3001`. |
| Command Center page | `command-center/index.html`, `command-center/tabs/*.js` | Static multi-tab page that fetches `.colaberry/plan.json`, `progress.json` and `manifest.json` at runtime and reports build state; shows an explicit error rather than fake numbers when the fetch fails. |
| Command Center local server | `scripts/serveCommandCenter.ps1` | Minimal PowerShell static server, because the page's `fetch()` calls cannot run from `file://`. |
| governance-lab governed agent | `governance-lab/run.js`, `agent.js`, `gate.js`, `cli.js`, `risk.js`, `pending.js` | A proposing agent whose only path to its side effect is a policy gate with risk scoring, human escalation and expiry. |
| governance-lab ungoverned control | `governance-lab/ungoverned/run.js`, `act.js`, `agent.js` | The same agent with the gate removed, writing to its own `ungoverned/data/` — the deliberate comparison case. |
| reliability-lab order desk | `reliability-lab/desk.js`, `vendor.js`, `reliability.js`, `deadLetter.js` | A stand-in outside confirmation service plus a command that calls it under timeout, retry, circuit-breaker and idempotency rules. |
| Claude API hello script | `hello_claude.py` | Smallest possible `messages.create` call; reads the key from the environment. |
| Claude API tool-use round trip | `round_trip.py` | One complete question → tool call → answer cycle against a hardcoded data source. |

## B. Model calls

| COMPONENT | PATH | ONE-LINE PURPOSE |
|---|---|---|
| Briefing LLM client | `backend/src/intelligence/anthropicDashboardClient.ts` | Calls `claude-sonnet-5` (max 600 tokens) for `draft-leadership-briefing`; maps SDK timeout/rate-limit/auth errors to typed errors. |
| Decision-engine LLM client | `backend/src/intelligence/anthropicDecisionEngineClient.ts` | Same pattern for `recommend-intervention`. |
| Pressure-prediction LLM client | `backend/src/intelligence/anthropicPressurePredictionClient.ts` | Same pattern for `predict-pressure`. |
| Scenario-simulator LLM client | `backend/src/intelligence/anthropicScenarioSimulatorClient.ts` | Same pattern for `score-scenario-impact`. |
| Deterministic LLM test doubles | `backend/src/intelligence/fakeDashboardClient.ts`, `fakeDecisionEngineClient.ts`, `fakePressurePredictionClient.ts`, `fakeScenarioSimulatorClient.ts` | Stand in for the four real clients so tests and routes never need a live API key. |
| Prompt builders | `backend/src/intelligence/draftLeadershipBriefingPrompt.ts`, `predictPressurePrompt.ts`, `recommendInterventionPrompt.ts`, `scoreScenarioImpactPrompt.ts` | Assemble the prompt text sent to the model, one builder per prompt in the library. |
| Model-output parser | `backend/src/intelligence/extractJsonObject.ts` | Pulls a JSON object out of model prose so a malformed reply fails as a parse error rather than silently. |
| Intelligence wrappers | `backend/src/intelligence/dashboardSnapshot.ts`, `predictPressure.ts`, `decisionEngine.ts`, `scenarioSimulator.ts`, `analyzeIcbPressure.ts` | Wrap each model call with its retry, timeout, validation and fallback behaviour; default to the real client, accept an injected one. |
| MCP sampling call and rule fallback | `nhs-ops-status/server.py` (`assess_trust_escalation_risk`, `_rule_based_escalation_fallback`) | Asks the connected client's own model to reason via `ctx.session.create_message`, and degrades to a deterministic rule when the client declares no sampling capability or times out. |
| Versioned prompt library | `prompts/predict-pressure/`, `recommend-intervention/`, `draft-leadership-briefing/`, `score-scenario-impact/`, `classify-metric-status/`, `flag-data-uncertainty/`, `prompts/_template/` | Each prompt kept as versioned Markdown (`v1.0.0.md`, `v1.1.0.md`) beside an `eval.jsonl` of scored example cases. |
| Anthropic SDK dependency | `backend/package.json` (`@anthropic-ai/sdk`), `.env` (`ANTHROPIC_API_KEY`) | The one paid external model provider this repo calls. |

## C. MCP servers and external integrations

| COMPONENT | PATH | ONE-LINE PURPOSE |
|---|---|---|
| nhs-ops-status MCP server | `nhs-ops-status/server.py` | Python MCP server over stdio: 5 tools (`search_trust_status`, `assess_trust_escalation_risk`, `read_trust_incident_report`, `ingest_nhs_central_data`, `query_ingestion_audit_log`), 2 resources (`nhs-central-data://latest-snapshot`, `nhs-central-data://icb/{icb_name}`) and 1 prompt (`triage_nhs_central_ingestion`). |
| nhs-ops-status package shell | `nhs-ops-status/pyproject.toml`, `nhs-ops-status/src/nhs_ops_status/__init__.py`, `nhs-ops-status/.python-version` | Declares the `mcp[cli]` dependency, Python ≥3.12 and the `nhs-ops-status` console entry point. |
| mcp-server (TypeScript) | `mcp-server/src/server.ts`, `tools/refreshSystemStatus.ts`, `tools/checkNhsTrustStatus.ts`, `resources/systemStatus.ts`, `prompts/prepareDemoDayBriefing.ts` | Second MCP server over stdio: 2 tools, the `plan://systems/{system_name}/status` resource and the `prepare_demo_day_briefing` prompt. |
| mcp-server → nhs-ops-status client | `mcp-server/src/nhsOpsStatusClient.ts` | Its one real outbound integration: a lazily opened, reused MCP client connection to the Python server. |
| Backend → nhs-ops-status client | `backend/src/services/nhsCentralData/mcpNhsCentralDataClient.ts` | Spawns the Python server over stdio and maps its snake_case wire records onto the backend's validated types. |
| MCP server registration | `.mcp.json` | Registers `nhs-ops-status` for MCP hosts as `uv run --directory <abs path> python server.py`. |
| GitHub webhook sync | `scripts/syncGithubWebhook.sh` | Creates or updates the push webhook on `chukseneh/architect-workspace` that notifies `enterprise.colaberry.ai`; needs `gh` and `COLABERRY_WEBHOOK_SECRET`. |

## D. Ingestion and normalisation pipelines

| COMPONENT | PATH | ONE-LINE PURPOSE |
|---|---|---|
| Ambulance source pipeline | `backend/src/services/ambulance/ingestAmbulanceRecords.ts`, `analyzeAmbulanceData.ts`, `generateAmbulanceInsights.ts`, `types.ts` | Ingest → analyse → insight chain for ambulance handover records. |
| Community source pipeline | `backend/src/services/community/ingestCommunityRecords.ts`, `analyzeCommunityData.ts`, `generateCommunityInsights.ts`, `types.ts` | Same chain for community discharge records. |
| GP/PMS source pipeline | `backend/src/services/gpPms/ingestGpPmsRecords.ts`, `analyzeGpPmsData.ts`, `generateInsights.ts`, `types.ts` | Same chain for GP practice-management capacity records. |
| NHS central data pipeline | `backend/src/services/nhsCentralData/ingestNhsCentralData.ts`, `analyzeNhsCentralData.ts`, `generateNhsInsights.ts`, `types.ts` | Same chain for ICB/regional NHS central data, fed by the MCP client above. |
| Simulated source clients | `backend/src/services/ambulance/mockAmbulanceClient.ts`, `community/mockCommunityClient.ts`, `gpPms/mockGpPmsClient.ts`, `nhsCentralData/fakeNhsCentralDataClient.ts` | Stand in for the three sources with no real backend in this repo, so the cycle runs end to end without inventing a live feed. |
| System-status store | `mcp-server/src/systemStatusStore.ts`, `mcp-server/src/planFile.ts` | In-memory connection status for 8 named systems, seeded and re-read from `.colaberry/plan.json`, mutated only via `touchStatus()`. |

## E. Datastores

| COMPONENT | PATH | ONE-LINE PURPOSE |
|---|---|---|
| SQLite ingestion audit log | `nhs-ops-status/audit_log.db` (+ `-wal`, `-shm`), schema and access in `nhs-ops-status/audit_log.py` | WAL-mode SQLite table `ingestion_audit_log` with a single-connection pool; queried by idempotency key. Path overridable via `NHS_OPS_AUDIT_DB_PATH`. |
| Trust log | `backend/data/trust-log.jsonl` | Append-only JSONL trust spine for the backend; git-ignored via root `.gitignore` (`backend/data/`). |
| governance-lab run data | `governance-lab/data/` (`ledger.jsonl`, `decisions.jsonl`, `audit.jsonl`, `pending/`) | The gated agent's side-effect ledger, decision log, hash chain and parked-escalation files; git-ignored by `governance-lab/.gitignore`. |
| Ungoverned ledger | `governance-lab/ungoverned/data/ledger.jsonl` | The control case's side effects, with no decision log, no pending queue and no hash chain. |
| reliability-lab state | `reliability-lab/data/` (`breaker.json`, `keys.json`, `sent.log`, `dead-letter.jsonl`) | Circuit-breaker state, idempotency keys, the observable side-effect log and the dead-letter store. |
| NHS central sample dataset | `nhs-ops-status/central_data_sample.json` | The ICB/regional records the Python server holds and serves. |
| Trust incident reports | `nhs-ops-status/reports/leeds-sitrep-2026-08-27.txt`, `manchester-sitrep-2026-08-27.txt` | Free-text sitreps read by `read_trust_incident_report` under MCP roots resolution. |
| Out-of-roots file | `nhs-ops-status/private/staff-notes.txt` | A file deliberately outside the served report set, used to exercise path refusal. |
| Command Center notes | `command-center/notes.json` | Hand-written build notes the page fetches and renders. |
| Plan and progress state | `.colaberry/plan.json`, `progress.json`, `manifest.json`, `profile.json`, `enrichment/STORY-000.json` | The platform-owned plan, the criterion-level progress record, and a manifest of SHA-256 hashes for the files the platform wrote. |
| skill-lab fixtures | `skill-lab/orders.csv`, `orders-pipeline-failure.log`, `pipeline-run-metadata.md`, `quality-contract.md` | Input dataset, failure log and run metadata used by the data-quality and ETL-triage skills. |

## F. Contracts, schemas and shared vocabulary

| COMPONENT | PATH | ONE-LINE PURPOSE |
|---|---|---|
| Backend domain types and Zod schemas | `backend/src/intelligence/types.ts`, `dashboardTypes.ts`, `decisionEngineTypes.ts`, `scenarioSimulatorTypes.ts`, `backend/src/services/*/types.ts` | The typed contract every module passes data across, including the Zod schemas the three routes validate inbound bodies against and `TrustLogEntrySchema`. |
| Frontend mirrored types | `frontend/src/services/dashboardApi.ts`, `frontend/src/services/scenarioApi.ts` | Hand-mirrored copies of the backend shapes; duplicated deliberately because no shared-types package exists. |
| Data contract spec | `docs/DATA_CONTRACT.md` | Field-by-field definition of `plan.json`, `progress.json` and `manifest.json`, plus the join on story id. |
| Command Center data model and keyword index | `command-center/tabs/dataModel.js`, `knowledgeBase.js`, `knowledgeSearch.js` | Derives the page's displayed facts from the `.colaberry/` files and answers questions over them by cited keyword match — explicitly not an LLM. |

## G. Queues

Three in-process mechanisms. No external broker, no Redis, no Bull, no SQS/Kafka/RabbitMQ
anywhere in the tree (searched `cron|node-schedule|setInterval|bull|redis|rabbit|sqs|kafka|queue`
across `backend/src`, `frontend/src`, `mcp-server/src`, `nhs-ops-status`, `scripts`,
`governance-lab`, `reliability-lab`, `command-center`, `tests`).

| COMPONENT | PATH | ONE-LINE PURPOSE |
|---|---|---|
| Trust-log write queue | `backend/src/services/trustSpine/fileTrustLogger.ts` (`writeQueue`) | Serialises concurrent appends so parallel ingestion cannot interleave writes and break the hash chain. |
| SQLite connection pool | `nhs-ops-status/audit_log.py` (`SqliteConnectionPool`, `queue.Queue(maxsize=1)`) | Hands out the single WAL connection; the chosen stdio transport is single-caller, so there is no concurrent writer to race. |
| Dead-letter store | `reliability-lab/deadLetter.js`, `reliability-lab/data/dead-letter.jsonl` | Holds work that exhausted its retries, with context, for manual triage. |

Not a queue, listed so it is not mistaken for one: `decisionCycle.ts`'s
`maxConcurrentPredictions` is a semaphore-style concurrency cap over a `Promise` fan-out.

## H. Scheduled jobs

**None found.** No cron file, no scheduler library, no `setInterval`, and no CI workflow
directory (`.github/` does not exist). The same search listed in section G returned only the
in-process matches above. Every pipeline in this repo is triggered by an HTTP request, an MCP
tool call, or a person running a command. If something is meant to run on a timer, it does not
exist in this tree yet.

## I. Policy and config that changes behaviour

| COMPONENT | PATH | ONE-LINE PURPOSE |
|---|---|---|
| Action policy | `governance-lab/policy.json` | Three data-driven rules (`refund-limit` deny, `refund-review` escalate, `refund-within-limit` allow) that decide what the gated agent may do; most restrictive verdict wins and anything unmatched is denied. |
| Hash-chained audit writer (governance-lab) | `governance-lab/audit.js` | Appends each step with `prevHash`/`hash` (SHA-256 over a canonical serialisation) and recomputes the chain to name the first altered line. |
| Decision replay | `governance-lab/story.js` | Renders one `correlationId`'s entries as an ordered account for an incident review, and warns when the chain is broken. |
| Trust spine | `backend/src/services/trustSpine/fileTrustLogger.ts`, `types.ts`, `fakeTrustLogger.ts` | Hash-chained append-only trust log with `verifyIntegrity()` reporting the index of the first mismatched entry. |
| Uncertainty flagging | `backend/src/services/uncertaintyFlagging/detectDataUncertainty.ts`, `flagForReview.ts`, `fromAmbulanceHandoverRecord.ts`, `fromCommunityDischargeRecord.ts`, `fromGpPmsRecord.ts`, `fromNhsCentralDataRecord.ts` | Detects uncertain records and routes them to human review under an idempotency key, instead of letting them flow on unmarked. |
| Claude Code hook config | `.claude/settings.json` | Registers one `PreToolUse` hook on `Bash`. |
| Commit guard hook | `.claude/hooks/commit-guard.sh` | Vetoes specific destructive Bash commands before they run. |
| Skills | `.claude/skills/` (`data-quality-gate`, `directive-audit`, `etl-failure-triage`, `executive-dashboard-brief`, `mvp-scoper`, `progress-log-entry`, `secret-scanner`, `system-architect`, `tech-stack-recommender`) | Packaged procedures that change how an agent handles those task types; `secret-scanner` ships executable scanning utilities under `utils/`. |
| Subagent definitions | `.claude/agents/data-analyst.md`, `editor.md`, `explorer.md`, `reviewer.md`, `story-verifier.md` | Declare the read-only and write-scoped roles work is delegated to, with per-agent tool allowlists. |
| Ship command | `.claude/commands/ship.md` | The repo's test → format → draft-PR sequence as an invocable command. |
| Operating contract | `CLAUDE.md`, `frontend/CLAUDE.md`, `Coliberry project/CLAUDE.md` | The governance rules, autonomy boundaries, and Definition of Done every agent session loads. |
| Secret config | `.env` (`ANTHROPIC_API_KEY`), ignored by root `.gitignore` | The single credential; read from the environment, never hardcoded. |
| Behaviour-changing env vars | `PORT` in `backend/src/index.ts`; `AGENT_MODE` in `governance-lab/agent.js`; `ESCALATION_TTL_SECONDS` in `governance-lab/pending.js`; `NHS_OPS_AUDIT_DB_PATH` in `nhs-ops-status/audit_log.py` | Switch the listening port, the proposed action, the escalation expiry window and the audit DB location without a code change. |
| Prompt library gate | `scripts/check_library.py`, `scripts/score_prompt.py`, `prompts/CONTRIBUTING.md` | Quality gate over `prompts/`: checks library structure, and scores a prompt version against its `eval.jsonl`. |
| Transport decision record | `nhs-ops-status/docs/TRANSPORT_DECISION.md` | Records the stdio single-caller choice that the server's locking and pooling assumptions depend on. |
| Build and toolchain config | `backend/tsconfig.json`, `frontend/tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `frontend/.oxlintrc.json`, `mcp-server/tsconfig.json`, `nhs-ops-status/uv.lock`, the four `package.json` files, root and per-folder `.gitignore` | Typecheck, lint, bundle and dependency pinning per package; there is no root `package.json`, so each package builds independently. |
| Test suites | `backend/src/**/*.test.ts` (node:test via `npm test`), `frontend/src/**/*.test.tsx` (vitest), `tests/commandCenter/model.test.js`, `reliability-lab/check-idempotency.js`, `backend/src/services/nhsCentralData/mcpNhsCentralDataClient.integration.test.ts` | The executable verification Definition of Done gates on; the integration test is the only one that touches a real spawned MCP server. |

## J. Runtime observability

| COMPONENT | PATH | ONE-LINE PURPOSE |
|---|---|---|
| Structured event log | `nhs-ops-status/server.py` (`_log_event`) | Emits one JSON event per step with `correlation_id`, level, outcome and `duration_ms`, over the MCP logging channel rather than stdout. |
| MCP progress and log-level handlers | `nhs-ops-status/server.py` (`_report_progress`, `_handle_set_logging_level`, `_progress_token`) | Reports progress during long sampling waits and honours the client's requested log level. |
| Request idempotency keys | `backend/src/routes/dashboardRoute.ts`, `decisionCycleRoute.ts`, `scenarioRoute.ts` | Takes the `Idempotency-Key` header or mints a `randomUUID()` per request, threads it to the trust logger and returns it to the caller as `transactionId`. Note: there is no field named `correlationId` anywhere in the backend — the only `correlation_id` in this repo is in `nhs-ops-status/server.py`, and governance-lab has its own. This key is what actually ties one API call to its trust-log entries. |

---

## Uncertain

Things I found but could not classify from the tree alone. Phrased as questions for you.

1. **Three near-identical copies of the build-docs bundle** sit at
   `ai-healthcare-operations-command-centre-build-docs-v1 (1)/`,
   `ai-healthcare-operations-command-centre-build-docs-v1 (2)/` and
   `ai-healthcare-operations-command-centre-build-docs-v1 (3)/`, each with its
   own `CLAUDE.md`, `docs/` and `.colaberry/` seed files. Are these downloaded snapshots kept for
   reference, or did one of them seed the live `.colaberry/`? Can the other two be deleted?
2. **`Coliberry project/CLAUDE.md`** is a duplicate of the root `CLAUDE.md` in a folder with
   nothing else in it (and `docs/ARCHITECTURE.md` calls it a duplicate). Is that folder a
   leftover, or does something read it?
3. **Two unreachable intelligence modules.** `backend/src/intelligence/decisionEngine.ts`
   (recommend-intervention) and `analyzeIcbPressure.ts` have no non-test importer, so no route
   or cycle can reach them. Are they staged for a route that is not built yet, or dead?
4. **The GP/PMS pipeline is not wired in.** `backend/src/services/gpPms/` is complete and
   tested, but `decisionCycle.ts` ingests only ambulance, community and NHS-central. Was GP/PMS
   dropped from the cycle deliberately?
5. **`.colaberry/connect.txt`** holds a bare 32-hex string. Is that a pairing token for the
   portal, and should it be in git at all — or is it a secret that belongs in `.env`?
6. **`scripts/mathUtils.js`** exports a two-line `add()`, and `tests/` contains only the
   Command Center test. Is `mathUtils.js` a teaching sample to keep, or can it go?
7. **Three placeholder folders** carry a README and no code: `backend/src/config/`
   ("currently empty"), `directives/`, and `src/` (completely empty). `CLAUDE.md` promises
   `/directives` is the SOP layer — should directives be written now, and what is root `src/` for?
8. **`skill-lab/` and `project-blueprint/`** are outputs of past exercises
   (`final-incident-package/`, blueprint and stack HTML sets). Live reference, or archive?
9. **The field-guide HTMLs** (`BusinessAnalysis_FieldGuide.html` and six siblings),
   `colaberry-logo-temp.png` and `logo_base64.txt` sit at the repo root. Are they deliverables
   that belong under `docs/` or `artifacts/`?
10. **`mcp-server/artifacts/week-05/` and `week-06/`** hold two `.mp4` Inspector demos. Should
    binaries that large live in git, or move to the `artifacts/` tree with the PDFs?
11. **Untracked database files.** `nhs-ops-status/audit_log.db`, `-shm` and `-wal` show as
    untracked in git status but are not covered by any `.gitignore`. Should runtime SQLite be
    ignored the way `backend/data/` already is?
12. **`CLAUDE.md` describes folders that do not exist here** — `/execution`, `/intelligence`,
    `/system`, `/nginx`, `backend/src/models/`, `backend/src/seeds/`, `backend/src/scripts/`,
    `/tests/systemV2`, plus Mandrill, Basecamp, Sequelize/Postgres and the openclaw subsystem. I
    listed none of them, since no path backs them. Is that document describing a target state, and
    should the parts this repo will never have be trimmed?
13. **`PROGRESS.md` vs `.colaberry/progress.json`** both track completion. Which one is
    authoritative when they disagree?
