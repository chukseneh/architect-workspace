# governance-lab
`agent.js` proposes an action; `gate.js` scores it (`risk.js`, five factors), checks it against `policy.json`, and only on allow appends to `data/ledger.jsonl`. Anything no rule permits is denied.
On escalate nothing runs: the action is parked in `data/pending/<actionId>.json` until a named human decides, and expires as DENIED after `ESCALATION_TTL_SECONDS` (default 3600).
Propose: `AGENT_MODE=normal|generous|trusted|sloppy|rogue node run.js`. Decide: `node cli.js pending | show <id> | approve <id> --by <name> | deny <id> --by <name> --reason <text> | why <correlationId> | verify-audit`.
An approval runs the action exactly once; a second approve does nothing. Every step is appended to the SHA-256 hash-chained `data/audit.jsonl` under one correlationId per decision; `verify-audit` names the first tampered line.
Zero dependencies; Node.js 18+. Nothing leaves the machine. `data/` is run output and is git-ignored.
