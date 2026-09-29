# Transport Decision Record — nhs-ops-status MCP server

## Answers

1. **Who calls this server, and from where?**
   Only me, from this same machine — local dev tools (Claude Code, the MCP Inspector) running on the same box as the server, invoked as a subprocess over stdio.

2. **How many people or processes call it at the same time, realistically?**
   One at a time. No concurrent callers.

3. **Does it need to run on more than one machine, now or within a year?**
   No — single machine only.

4. **Does anything about it have to survive between requests?**
   Yes, but only for the life of the running process — corrected from an initial "nothing needs to survive" after checking the code against the question. `ingest_nhs_central_data` keeps an in-memory idempotency ledger (`_INGESTION_LEDGER`) so that calling it twice with the same `idempotency_key` returns the original result instead of re-ingesting. That state does **not** need to survive a process restart.

5. **What is the worst thing that happens if it is unavailable for an hour?**
   Nothing real — a minor inconvenience. No one else is affected, nothing downstream breaks.

## Transport chosen: stdio

## State model chosen: in-memory, process-lifetime only

## Rationale

Every answer points the same direction. There's exactly one caller, on the same machine as the server, one request at a time — that's the textbook case for a transport where the client launches the server as a child process and talks to it over its stdin/stdout pipe. There's no other machine in the picture now, and no concrete plan for one within a year, so there's no reason to open a network port, handle multiple simultaneous connections, or think about auth between server and caller — stdio has no listener to secure because there's nothing to listen on. And since an hour of downtime costs nothing beyond me personally being mildly inconvenienced, there's no case for the operational overhead (process supervision, health checks, restart policy) that a networked, always-on transport would demand.

The one piece of real state — the idempotency ledger — fits an in-memory dict because it only has to survive within a single running session, not a restart. I don't need a database or a file-backed store for that; I need the ledger to stop the same ingestion call from double-counting if it's retried a few seconds later, and a plain dict does that for exactly as long as the process is alive, which is exactly as long as I need it to.

## Option rejected: streamable-HTTP (or SSE) transport

Rejected because it solves problems I don't have: remote reachability, multiple concurrent clients, and a persistent server process that outlives any one caller. All three would come with real cost — a listening port to secure, a process to keep alive and restart on crash, and connection/session management I'd have to write or configure. None of that is free, and none of it is earned by how this server is actually used today.

## Revisit condition

Revisit this the moment a second caller — another person, another machine, or an automated process not running as a local subprocess of mine — needs to reach this server; that's the exact point where stdio's single-local-caller assumption stops holding.

## Re-examined — 2026-09-11: audit-dedup change request

A change was proposed to make `record_ingestion_sync` (`audit_log.py`) deduplicate on `idempotency_key`, motivated by the fact that `_INGESTION_LEDGER` doesn't survive a restart. Two rounds of explorer/reviewer subagent review both rejected proposals aimed at giving the ledger (or the audit write) cross-restart durability:

- A `UNIQUE(idempotency_key)` + `INSERT OR IGNORE` schema change would have silently discarded real audit evidence of a legitimate post-restart replay, and had no migration path for the DB file already on disk.
- A read-before-write persistence check against the audit log introduced an unresolved check-then-act race, made a best-effort write into a correctness-load-bearing one, and couldn't faithfully reconstruct the original result on a "hit" (the audit row doesn't store the record payload).

Both failure modes trace back to the same root cause: they were trying to add exactly the property this record already declared unnecessary — survival across a restart. That both attempts produced real correctness problems, rather than clean implementations, is evidence *for* this decision rather than against it — persisting this state is more expensive and more error-prone than the decision anticipated, not less.

**Conclusion: decision stands, unchanged.** The `server.py` comment citing "STORY-011, trust spine" (lines 165-166) should be read as a note about what a *different, real, multi-caller deployment* would need, consistent with this record's revisit condition — not as a currently open gap in this server as it exists today. No code changed as a result of this review; this addendum exists so the next person who considers "fix" this doesn't have to re-run the same two review cycles to reach the same conclusion.
