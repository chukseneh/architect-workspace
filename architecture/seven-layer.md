# Seven-layer binding

Every component in [inventory.md](inventory.md) is bound to exactly one layer below. The
appendix table at the bottom lists all 80 bindings individually, so the one-layer-each rule is
checkable rather than asserted.

No layer came out empty, so no row reads N/A. Layer 3 is the thinnest and the reason is stated
in its own row rather than left to be inferred.

---

| LAYER | COMPONENT(S) | WHAT IT DOES AT THIS LAYER |
|---|---|---|
| **1 Storage** | SQLite ingestion audit log (`nhs-ops-status/audit_log.db`, `audit_log.py`); trust log (`backend/data/trust-log.jsonl`); governance-lab run data (`governance-lab/data/`); ungoverned ledger (`governance-lab/ungoverned/data/ledger.jsonl`); reliability-lab state (`reliability-lab/data/`); NHS central sample dataset (`nhs-ops-status/central_data_sample.json`); trust incident reports (`nhs-ops-status/reports/`); out-of-roots file (`nhs-ops-status/private/staff-notes.txt`); Command Center notes (`command-center/notes.json`); plan and progress state (`.colaberry/*.json`); skill-lab fixtures (`skill-lab/`); system-status store (`mcp-server/src/systemStatusStore.ts`, `planFile.ts`); SQLite connection pool (`audit_log.py`) | Holds the bytes that outlive a process. One relational store (WAL SQLite, one table, one pooled connection), everything else flat files: append-only JSONL for anything that must be replayable, plain JSON for state that is read whole, `.txt` for the free-text sitreps. One store is in-memory only (`systemStatusStore`) and re-reads `plan.json` on every call, so it can drift between refreshes but never stays stale. Nothing here is a managed database, nothing replicates, and the only durability guarantee is the filesystem's. |
| **2 Data Fabric** | nhs-ops-status MCP server (`nhs-ops-status/server.py`) and its package shell (`pyproject.toml`, `src/nhs_ops_status/__init__.py`); mcp-server (`mcp-server/src/server.ts` + its tools, resource and prompt); mcp-server → nhs-ops-status client (`nhsOpsStatusClient.ts`); backend → nhs-ops-status client (`mcpNhsCentralDataClient.ts`); GitHub webhook sync (`scripts/syncGithubWebhook.sh`); the four source pipelines (`backend/src/services/ambulance/`, `community/`, `gpPms/`, `nhsCentralData/`); simulated source clients (`mock*Client.ts`, `fakeNhsCentralDataClient.ts`) | Moves records across a boundary and normalises them on the way through. Two MCP servers publish data over stdio; two MCP clients consume it, mapping snake_case wire records onto validated types so a shape change upstream fails at the edge instead of downstream. Each source has the same ingest → analyse → insight shape, which is what makes a fifth source a copy rather than a redesign. Three of the four sources are simulated, honestly labelled as such; only NHS-central has a real reachable backend in this repo. The webhook script is the one outbound push, telling the portal to re-read what the repo now holds. |
| **3 Semantic** | Backend domain types and Zod schemas (`backend/src/intelligence/types.ts`, `dashboardTypes.ts`, `decisionEngineTypes.ts`, `scenarioSimulatorTypes.ts`, `backend/src/services/*/types.ts`); frontend mirrored types (`frontend/src/services/dashboardApi.ts`, `scenarioApi.ts`); data contract spec (`docs/DATA_CONTRACT.md`); Command Center data model and keyword index (`command-center/tabs/dataModel.js`, `knowledgeBase.js`, `knowledgeSearch.js`) | Defines what a field means and refuses input that does not mean it. Meaning lives in two places that are enforced differently: TypeScript types, checked at build; and Zod schemas, checked at runtime on every inbound request body. `docs/DATA_CONTRACT.md` is the only field-by-field prose definition, and it covers the three `.colaberry/` files alone. This is the thinnest layer in your system: there is no embedding model, no vector store, no ontology and no metric registry anywhere in the tree (searched `embedding\|vector\|pinecone\|faiss\|chroma\|cosine similarity\|rag` across every source folder — zero hits), and the one thing that looks like semantic search, `knowledgeSearch.js`, is a deliberate keyword index with stopwords and a common-term cutoff that cites its source instead of inferring. The frontend duplicates the backend's shapes by hand, so "shared vocabulary" is currently a convention held by two files agreeing, not a shared artefact. |
| **4 Intelligence** | Four Anthropic clients (`anthropicDashboardClient.ts`, `anthropicDecisionEngineClient.ts`, `anthropicPressurePredictionClient.ts`, `anthropicScenarioSimulatorClient.ts`); deterministic test doubles (`fake*Client.ts`); prompt builders (`draftLeadershipBriefingPrompt.ts`, `predictPressurePrompt.ts`, `recommendInterventionPrompt.ts`, `scoreScenarioImpactPrompt.ts`); model-output parser (`extractJsonObject.ts`); intelligence wrappers (`dashboardSnapshot.ts`, `predictPressure.ts`, `decisionEngine.ts`, `scenarioSimulator.ts`, `analyzeIcbPressure.ts`); MCP sampling call and rule fallback (`nhs-ops-status/server.py`); versioned prompt library (`prompts/`); Anthropic SDK dependency (`backend/package.json`, `.env`); `hello_claude.py`; `round_trip.py` | Turns records into a judgement. Every model call is on `claude-sonnet-5` at 600 max tokens, behind an injectable interface whose default is the real client and whose test double is deterministic — which is why no test needs an API key. Each prompt is a versioned file with its own eval set, and each client's comment names the prompt version it was scored against, so a prompt change and a code change stay traceable to each other. Model output is never trusted as structured: `extractJsonObject` parses it and the wrappers validate it. The Python server's reasoning step is the one call that does not use the SDK — it borrows the connected client's model via MCP sampling, and falls back to a deterministic rule when the client has no sampling capability, so losing the model degrades the answer instead of failing the tool. |
| **5 Governance** | governance-lab governed agent (`run.js`, `agent.js`, `gate.js`, `cli.js`, `risk.js`, `pending.js`) and its ungoverned control (`ungoverned/`); action policy (`governance-lab/policy.json`); uncertainty flagging (`backend/src/services/uncertaintyFlagging/`); Claude Code hook config (`.claude/settings.json`); commit guard (`.claude/hooks/commit-guard.sh`); skills (`.claude/skills/`); operating contract (`CLAUDE.md`, `frontend/CLAUDE.md`, `Coliberry project/CLAUDE.md`); secret config (`.env`); behaviour-changing env vars (`PORT`, `AGENT_MODE`, `ESCALATION_TTL_SECONDS`, `NHS_OPS_AUDIT_DB_PATH`); prompt library gate (`scripts/check_library.py`, `score_prompt.py`, `prompts/CONTRIBUTING.md`); test suites; transport decision record (`nhs-ops-status/docs/TRANSPORT_DECISION.md`) | Decides what is allowed to happen, and refuses by default. The pattern is the same at runtime and at build time: a side effect has exactly one path to reach the world, and that path checks a rule first. In governance-lab the rules are data in `policy.json`, the most restrictive verdict wins, anything no rule permits is denied, an escalation parks until a named human decides, and silence expires as a denial. `ungoverned/` is kept deliberately as the control: the same agent with that path removed. On the agent-session side the same shape appears as a `PreToolUse` hook that vetoes destructive commands and a `CLAUDE.md` that sets the autonomy boundaries. Uncertainty flagging is the data-side version — a record it cannot vouch for goes to a human rather than onward. Tests sit here because Definition of Done gates on them: they are the rule that a change must pass before it ships. |
| **6 Observability** | Trust spine (`backend/src/services/trustSpine/fileTrustLogger.ts`, `types.ts`, `fakeTrustLogger.ts`) and its write queue; hash-chained audit writer (`governance-lab/audit.js`); decision replay (`governance-lab/story.js`); structured event log (`nhs-ops-status/server.py` `_log_event`); MCP progress and log-level handlers (`_report_progress`, `_handle_set_logging_level`); request correlation IDs (the three route files); Command Center page (`command-center/index.html`, `tabs/*.js`) and its local server (`scripts/serveCommandCenter.ps1`) | Makes what happened legible afterwards, and provable. Two independent hash chains exist — `fileTrustLogger`'s `verifyIntegrity()` returns the index of the first mismatched entry, and `governance-lab/audit.js` names the first altered line — so the record can be checked instead of trusted. Both serialise their writes (an in-process queue, a lock file) because a concurrent append is what broke the chain once already. Tracing ids differ by subsystem, which is worth knowing before you grep for one: governance-lab mints a true `correlationId` at propose time and carries it through every line a decision touches, which is what lets `story.js` reconstruct one decision end to end; `nhs-ops-status/server.py` uses `correlation_id`; the backend routes have neither and thread an **idempotency key** instead, surfaced to callers as `transactionId`. Logs are JSON events with outcome and duration, sent over the MCP logging channel, never to stdout, which on a stdio transport would corrupt the protocol. Honest gap: there are no rolling success/failure rates, no latency percentiles and no alerting — this layer can reconstruct any single past decision but cannot yet tell you that a class of them is getting worse. |
| **7 Orchestration** | Backend HTTP server (`backend/src/index.ts`) and app factory (`app.ts`); the three routes (`dashboardRoute.ts`, `decisionCycleRoute.ts`, `scenarioRoute.ts`); decision-cycle orchestrator (`decisionCycle.ts`); frontend SPA shell, dashboard page, simulator page, API clients and Vite proxy (`frontend/`); reliability-lab order desk (`desk.js`, `vendor.js`, `reliability.js`, `deadLetter.js`) and the dead-letter store; MCP server registration (`.mcp.json`); subagent definitions (`.claude/agents/`); ship command (`.claude/commands/ship.md`); build and toolchain config | Decides what runs, in what order, with what budget, and what happens when a step fails. `decisionCycle.ts` is the real orchestrator: it sequences three ingests, then fans out predictions under a concurrency cap of 5 and a one-hour budget traced to REQ-014, chosen so that 42 ICBs cannot trip rate limits. Timeouts are layered deliberately rather than uniformly — per-attempt model, per-route, per-client — each set from a measured number. reliability-lab holds the failure vocabulary this layer needs in isolated form: timeout, capped retry, circuit breaker, idempotency key, dead letter. The app is built by a factory per call rather than as a singleton, which is what lets tests run isolated instances without a listener. Build/release/run separation is real: four packages build independently with no root `package.json`. The agent-session side of orchestration lives here too — `.claude/agents/` declares who work is delegated to and with which tools. |

---

## Appendix — every component, one layer each

| # | COMPONENT | LAYER |
|---|---|---|
| 1 | Backend HTTP server | 7 Orchestration |
| 2 | Express app factory | 7 Orchestration |
| 3 | Dashboard route | 7 Orchestration |
| 4 | Decision-cycle route | 7 Orchestration |
| 5 | Scenario route | 7 Orchestration |
| 6 | Decision-cycle orchestrator | 7 Orchestration |
| 7 | Frontend SPA shell | 7 Orchestration |
| 8 | Dashboard page | 7 Orchestration |
| 9 | Simulator page | 7 Orchestration |
| 10 | Frontend API clients | 7 Orchestration |
| 11 | Vite dev server and `/api` proxy | 7 Orchestration |
| 12 | Command Center page | 6 Observability |
| 13 | Command Center local server | 6 Observability |
| 14 | governance-lab governed agent | 5 Governance |
| 15 | governance-lab ungoverned control | 5 Governance |
| 16 | reliability-lab order desk | 7 Orchestration |
| 17 | `hello_claude.py` | 4 Intelligence |
| 18 | `round_trip.py` | 4 Intelligence |
| 19 | Briefing LLM client | 4 Intelligence |
| 20 | Decision-engine LLM client | 4 Intelligence |
| 21 | Pressure-prediction LLM client | 4 Intelligence |
| 22 | Scenario-simulator LLM client | 4 Intelligence |
| 23 | Deterministic LLM test doubles | 4 Intelligence |
| 24 | Prompt builders | 4 Intelligence |
| 25 | Model-output parser | 4 Intelligence |
| 26 | Intelligence wrappers | 4 Intelligence |
| 27 | MCP sampling call and rule fallback | 4 Intelligence |
| 28 | Versioned prompt library | 4 Intelligence |
| 29 | Anthropic SDK dependency | 4 Intelligence |
| 30 | nhs-ops-status MCP server | 2 Data Fabric |
| 31 | nhs-ops-status package shell | 2 Data Fabric |
| 32 | mcp-server (TypeScript) | 2 Data Fabric |
| 33 | mcp-server → nhs-ops-status client | 2 Data Fabric |
| 34 | Backend → nhs-ops-status client | 2 Data Fabric |
| 35 | MCP server registration (`.mcp.json`) | 7 Orchestration |
| 36 | GitHub webhook sync | 2 Data Fabric |
| 37 | Ambulance source pipeline | 2 Data Fabric |
| 38 | Community source pipeline | 2 Data Fabric |
| 39 | GP/PMS source pipeline | 2 Data Fabric |
| 40 | NHS central data pipeline | 2 Data Fabric |
| 41 | Simulated source clients | 2 Data Fabric |
| 42 | System-status store | 1 Storage |
| 43 | SQLite ingestion audit log | 1 Storage |
| 44 | Trust log file | 1 Storage |
| 45 | governance-lab run data | 1 Storage |
| 46 | Ungoverned ledger | 1 Storage |
| 47 | reliability-lab state | 1 Storage |
| 48 | NHS central sample dataset | 1 Storage |
| 49 | Trust incident reports | 1 Storage |
| 50 | Out-of-roots file | 1 Storage |
| 51 | Command Center notes | 1 Storage |
| 52 | Plan and progress state | 1 Storage |
| 53 | skill-lab fixtures | 1 Storage |
| 54 | Backend domain types and Zod schemas | 3 Semantic |
| 55 | Frontend mirrored types | 3 Semantic |
| 56 | Data contract spec | 3 Semantic |
| 57 | Command Center data model and keyword index | 3 Semantic |
| 58 | Trust-log write queue | 6 Observability |
| 59 | SQLite connection pool | 1 Storage |
| 60 | Dead-letter store | 7 Orchestration |
| 61 | Action policy (`policy.json`) | 5 Governance |
| 62 | Hash-chained audit writer (governance-lab) | 6 Observability |
| 63 | Decision replay (`story.js`) | 6 Observability |
| 64 | Trust spine | 6 Observability |
| 65 | Uncertainty flagging | 5 Governance |
| 66 | Claude Code hook config | 5 Governance |
| 67 | Commit guard hook | 5 Governance |
| 68 | Skills | 5 Governance |
| 69 | Subagent definitions | 7 Orchestration |
| 70 | Ship command | 7 Orchestration |
| 71 | Operating contract (`CLAUDE.md`) | 5 Governance |
| 72 | Secret config (`.env`) | 5 Governance |
| 73 | Behaviour-changing env vars | 5 Governance |
| 74 | Prompt library gate | 5 Governance |
| 75 | Transport decision record | 5 Governance |
| 76 | Build and toolchain config | 7 Orchestration |
| 77 | Test suites | 5 Governance |
| 78 | Structured event log | 6 Observability |
| 79 | MCP progress and log-level handlers | 6 Observability |
| 80 | Request idempotency keys | 6 Observability |

Count per layer (80 total): Storage 13 · Data Fabric 11 · Semantic 4 · Intelligence 13 ·
Governance 13 · Observability 9 · Orchestration 17.
