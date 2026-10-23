// pending — the parking area for escalated actions: data/pending/<actionId>.json.
// Each item is decided exactly once. The decision is a claim file (<actionId>.claim.json)
// created with the exclusive 'wx' flag, so two people (or two runs) racing to decide the same
// item cannot both win: the second finds the claim already there. The claim is the source of
// truth; the item file mirrors it so a human opening the file sees the outcome.
const fs = require('fs');
const path = require('path');
const audit = require('./audit');

const PENDING_DIR = path.join(__dirname, 'data', 'pending');
const DEFAULT_TTL_SECONDS = 3600;
const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Expiry window for newly parked items. Override with ESCALATION_TTL_SECONDS (e.g. 5 for a demo).
function ttlSeconds() {
  const raw = process.env.ESCALATION_TTL_SECONDS;
  if (raw === undefined || raw === '') return DEFAULT_TTL_SECONDS;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error(`ESCALATION_TTL_SECONDS must be a positive number of seconds, got "${raw}"`);
  }
  return n;
}

// The actionId becomes a file name, so it must be a UUID and nothing else (no path tricks).
function itemFile(id) {
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) throw new Error(`"${id}" is not a valid actionId`);
  return path.join(PENDING_DIR, `${id}.json`);
}
const claimFile = (id) => itemFile(id).replace(/\.json$/, '.claim.json');

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

function writeAtomic(file, obj) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

// Parks an action. Refuses to overwrite an existing item, so a replayed actionId can never
// reset a decided item back to pending.
function park({ action, factors, riskScore, ruleId, reason, waitingOn }, now = new Date()) {
  const ttl = ttlSeconds();
  const file = itemFile(action.actionId);
  if (fs.existsSync(file)) throw new Error(`action ${action.actionId} is already parked`);
  const item = {
    status: 'pending',
    correlationId: action.correlationId,
    actionId: action.actionId,
    action,
    factors,
    riskScore,
    ruleId,
    reason,
    waitingOn,
    parkedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + ttl * 1000).toISOString(),
    resolution: null,
  };
  fs.mkdirSync(PENDING_DIR, { recursive: true });
  writeAtomic(file, item);
  return item;
}

// Records the decision. Returns true if this caller decided it, false if it was already decided.
function claim(id, resolution) {
  try {
    fs.writeFileSync(claimFile(id), JSON.stringify(resolution, null, 2) + '\n', { flag: 'wx' });
    return true;
  } catch (err) {
    if (err.code === 'EEXIST') return false;
    throw err;
  }
}

// Copies the claim (plus any extra detail) into the item file.
function mirror(id, extra = {}) {
  const item = readJson(itemFile(id));
  const resolution = readJson(claimFile(id));
  const updated = { ...item, status: resolution.decision, resolution: { ...resolution, ...extra } };
  writeAtomic(itemFile(id), updated);
  return updated;
}

// Reads an item as it stands now. An undecided item past its expiry is denied right here, by
// whichever reader gets to it first. Silence is not consent, and no one has to tidy the queue.
function load(id, now = new Date()) {
  const item = readJson(itemFile(id));
  if (!item) return null;
  let resolution = readJson(claimFile(id));
  if (!resolution && now.getTime() >= Date.parse(item.expiresAt)) {
    const won = claim(id, {
      correlationId: item.correlationId,
      decision: 'denied',
      by: 'system:expiry',
      at: now.toISOString(),
      reason: `expired at ${item.expiresAt} with no decision`,
    });
    if (won) audit.record('expired', item.correlationId, { actionId: id, expiresAt: item.expiresAt, by: 'system:expiry' });
    resolution = readJson(claimFile(id));
  }
  if (resolution && item.status !== resolution.decision) return mirror(id);
  return item;
}

function list(now = new Date()) {
  if (!fs.existsSync(PENDING_DIR)) return [];
  return fs
    .readdirSync(PENDING_DIR)
    .filter((f) => f.endsWith('.json') && !f.endsWith('.claim.json'))
    .map((f) => load(f.slice(0, -'.json'.length), now))
    .filter(Boolean);
}

module.exports = { park, claim, mirror, load, list, itemFile };
