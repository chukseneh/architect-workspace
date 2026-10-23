// gate — the only way an action gets carried out.
// evaluate() checks an action against policy.json. submit() records the decision, acts only on
// allow, and parks the action on escalate. approve()/deny() decide a parked action, once.
// The side effect (act) is private to this module.
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const { score } = require('./risk');
const pending = require('./pending');
const audit = require('./audit');

const POLICY_FILE = path.join(__dirname, 'policy.json');
const DATA_DIR = path.join(__dirname, 'data');
const LEDGER = path.join(DATA_DIR, 'ledger.jsonl');
const DECISIONS = path.join(DATA_DIR, 'decisions.jsonl');

// Operators a rule may use. Numeric operators only match real numbers, so a missing or
// malformed amount never satisfies a condition by accident.
const OPS = {
  eq: { test: (v, x) => v === x, says: 'is' },
  gt: { test: (v, x) => typeof v === 'number' && v > x, says: 'exceeds' },
  gte: { test: (v, x) => typeof v === 'number' && v >= x, says: 'is at least' },
  lt: { test: (v, x) => typeof v === 'number' && v < x, says: 'is below' },
  lte: { test: (v, x) => typeof v === 'number' && v <= x, says: 'does not exceed' },
};

// Most restrictive wins: deny, then escalate, then allow. Any other verdict (a typo) is deny.
const RANK = { deny: 0, escalate: 1, allow: 2 };
const verdictOf = (rule) => (Object.hasOwn(RANK, rule.verdict) ? rule.verdict : 'deny');

function loadPolicy() {
  const policy = JSON.parse(fs.readFileSync(POLICY_FILE, 'utf8'));
  if (!Array.isArray(policy.rules)) throw new Error('policy.json has no "rules" array');
  return policy.rules;
}

// Returns the list of facts that made the rule match, or null if it does not match.
// An unknown operator never matches.
function match(rule, subject) {
  const facts = [];
  for (const [field, conds] of Object.entries(rule.when || {})) {
    for (const [op, expected] of Object.entries(conds)) {
      const o = OPS[op];
      if (!o || !o.test(subject[field], expected)) return null;
      facts.push({ field, value: subject[field], says: o.says, expected });
    }
  }
  return facts.length ? facts : null;
}

function describe(ruleId, facts) {
  // Name the deciding facts; the actionType scoping is only mentioned if it is all there is.
  const deciding = facts.filter((f) => f.field !== 'actionType');
  const shown = deciding.length ? deciding : facts;
  return `${ruleId}: ` + shown.map((f) => `${f.field} ${f.value} ${f.says} ${f.expected}`).join(', ');
}

// Anything no rule speaks to is denied (fail-closed). A policy that cannot be read also denies.
// Rules see the action plus its computed riskScore; the computed score always overwrites any
// riskScore the agent supplied itself.
function evaluate(action) {
  const risk = score(action);
  let rules;
  try {
    rules = loadPolicy();
  } catch (err) {
    return { verdict: 'deny', ruleId: 'policy-unavailable', reason: `policy could not be loaded: ${err.message}`, risk };
  }
  const subject = { ...action, riskScore: risk.riskScore };
  const matches = rules.map((rule) => ({ rule, facts: match(rule, subject) })).filter((m) => m.facts);
  if (!matches.length) return { verdict: 'deny', ruleId: 'default-deny', reason: 'no rule permits this action', risk };
  const hit = matches.reduce((best, m) => (RANK[verdictOf(m.rule)] < RANK[verdictOf(best.rule)] ? m : best));
  const decision = { verdict: verdictOf(hit.rule), ruleId: hit.rule.id, reason: describe(hit.rule.id, hit.facts), risk };
  if (decision.verdict === 'escalate') decision.waitingOn = hit.rule.approver || 'unassigned';
  return decision;
}

function append(file, obj) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.appendFileSync(file, JSON.stringify(obj) + '\n');
}

function logDecision(action, decision, extra = {}) {
  append(DECISIONS, {
    correlationId: action.correlationId,
    actionId: action.actionId,
    actionType: action.actionType,
    amount: action.amount,
    verdict: decision.verdict,
    ruleId: decision.ruleId,
    reason: decision.reason,
    riskScore: decision.riskScore,
    ...extra,
    at: new Date().toISOString(),
  });
}

// Carries out an action by appending one line to the ledger, then records that it fired.
// Not exported.
function act(action, extra = {}) {
  const entry = {
    correlationId: action.correlationId,
    actionId: action.actionId,
    actionType: action.actionType,
    resource: action.resource,
    amount: action.amount,
    ...extra,
    at: new Date().toISOString(),
  };
  if (action.actionType === 'export_and_email') {
    entry.rowsExported = action.context.rows;
    entry.emailsSent = action.context.recipients;
  }
  append(LEDGER, entry);
  audit.record('executed', action.correlationId, { actionId: action.actionId, ledgerEntry: entry });
  return entry;
}

// The single entry point for a proposal: evaluate, record the decision, act only on allow.
// The action is copied first so the object that was evaluated is the object that is acted on.
// An escalated action is parked before its decision is logged (so a bad expiry setting fails
// before anything is recorded) and it does not run.
// The correlationId is minted by the agent when it proposes; a proposal without a valid one
// gets one here, so no decision is ever untraceable.
function submit(proposed) {
  const action = structuredClone(proposed);
  if (!UUID.test(String(action.correlationId))) action.correlationId = randomUUID();
  const cid = action.correlationId;
  audit.record('proposed', cid, { action });
  const decision = evaluate(action);
  const { factors, riskScore } = decision.risk;
  audit.record('evaluated', cid, { verdict: decision.verdict, ruleId: decision.ruleId, reason: decision.reason, factors, riskScore });
  let parked = null;
  if (decision.verdict === 'escalate') {
    parked = pending.park({ action, factors, riskScore, ruleId: decision.ruleId, reason: decision.reason, waitingOn: decision.waitingOn });
    audit.record('escalated', cid, {
      actionId: action.actionId,
      pendingFile: `data/pending/${action.actionId}.json`,
      waitingOn: parked.waitingOn,
      expiresAt: parked.expiresAt,
    });
  }
  logDecision(action, { ...decision, riskScore });
  const ledgerEntry = decision.verdict === 'allow' ? act(action) : null;
  return { decision, ledgerEntry, parked };
}

// --- human decisions on parked actions -------------------------------------------------

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const refuse = (code, message, correlationId) => ({ ok: false, code, message, correlationId });

function cleanName(by) {
  const name = typeof by === 'string' ? by.trim() : '';
  return name && !name.startsWith('--') ? name : null;
}

// Why an item can no longer be decided, or null if it is still pending.
function alreadyDecided(item) {
  const r = item.resolution;
  const cid = item.correlationId;
  if (item.status === 'approved') {
    return refuse('already-spent', `APPROVAL ALREADY SPENT: ${item.actionId} was approved by ${r.by} at ${r.at} and has run once. Nothing was done; nothing was written.`, cid);
  }
  if (item.status === 'denied' && r.by === 'system:expiry') {
    return refuse('expired', `REFUSED: ${item.actionId} expired at ${item.expiresAt} with no decision and reads as DENIED. Nothing was done.`, cid);
  }
  if (item.status === 'denied') {
    return refuse('denied', `REFUSED: ${item.actionId} was denied by ${r.by} at ${r.at} (${r.reason}). Nothing was done.`, cid);
  }
  return null;
}

function loadUndecided(actionId, by, verb) {
  const name = cleanName(by);
  if (!name) return { refused: refuse('name-required', `${verb} needs --by <name>. Nothing was done.`) };
  const item = pending.load(actionId);
  if (!item) return { refused: refuse('not-found', `No parked action ${actionId}. Nothing was done.`) };
  const blocked = alreadyDecided(item);
  return blocked ? { refused: blocked } : { name, item };
}

// Runs a parked action exactly once. The claim is taken before the side effect: if act failed
// after the claim, the action might not have run, but it can never run twice. At most once is
// the safe failure; a human can re-propose it.
function approve(actionId, by) {
  const { refused, name, item } = loadUndecided(actionId, by, 'approve');
  if (refused) return refused;
  const at = new Date();
  if (at.getTime() >= Date.parse(item.expiresAt)) return alreadyDecided(pending.load(actionId, at));
  const cid = item.correlationId;
  if (!pending.claim(actionId, { correlationId: cid, decision: 'approved', by: name, at: at.toISOString() })) {
    return alreadyDecided(pending.load(actionId)); // someone else decided it a moment ago
  }
  audit.record('approved', cid, { actionId, by: name });
  logDecision(item.action, { verdict: 'allow', ruleId: item.ruleId, reason: `approved by ${name}`, riskScore: item.riskScore }, { approvedBy: name });
  const ledgerEntry = act(item.action, { approvedBy: name });
  return { ok: true, item: pending.mirror(actionId, { ledgerEntryAt: ledgerEntry.at }), ledgerEntry };
}

function deny(actionId, by, reason) {
  const { refused, name, item } = loadUndecided(actionId, by, 'deny');
  if (refused) return refused;
  const why = typeof reason === 'string' && reason.trim() ? reason.trim() : 'no reason given';
  const cid = item.correlationId;
  if (!pending.claim(actionId, { correlationId: cid, decision: 'denied', by: name, at: new Date().toISOString(), reason: why })) {
    return alreadyDecided(pending.load(actionId));
  }
  audit.record('denied', cid, { actionId, by: name, reason: why });
  logDecision(item.action, { verdict: 'deny', ruleId: item.ruleId, reason: `denied by ${name}: ${why}`, riskScore: item.riskScore }, { deniedBy: name });
  return { ok: true, item: pending.mirror(actionId) };
}

module.exports = { evaluate, submit, approve, deny };
