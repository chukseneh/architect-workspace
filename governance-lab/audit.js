// audit — the append-only, hash-chained record of every decision: data/audit.jsonl.
// Each entry carries prevHash (the previous entry's hash) and its own hash:
//   hash = SHA-256( prevHash + canonical(every field except hash) )
// Changing any past entry breaks its hash; hiding that means recomputing every hash after it.
// verify() walks the chain from the start and names the first entry that does not match.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const AUDIT = path.join(DATA_DIR, 'audit.jsonl');
const LOCK = `${AUDIT}.lock`;
const GENESIS = '0'.repeat(64);
const EVENTS = new Set(['proposed', 'evaluated', 'escalated', 'approved', 'denied', 'expired', 'executed']);
const LOCK_ATTEMPTS = 500; // x 10ms = give up after ~5s
const STALE_LOCK_MS = 10000;

// Stable serialisation: object keys sorted at every depth, so the same entry always hashes
// the same no matter what order its fields were written in.
function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') {
    const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

const hashOf = (fields) => crypto.createHash('sha256').update(fields.prevHash + canonical(fields)).digest('hex');

function readLines() {
  if (!fs.existsSync(AUDIT)) return [];
  const lines = fs.readFileSync(AUDIT, 'utf8').split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}

// Refuses to extend a chain whose last line is unreadable, rather than starting a new one.
function lastHash() {
  const lines = readLines();
  if (!lines.length) return GENESIS;
  return JSON.parse(lines[lines.length - 1]).hash;
}

// One writer at a time, so two processes cannot both chain onto the same prevHash.
// A lock older than STALE_LOCK_MS is assumed to belong to a crashed writer and is removed.
function withLock(fn) {
  const pause = new Int32Array(new SharedArrayBuffer(4));
  for (let attempt = 0; attempt < LOCK_ATTEMPTS; attempt++) {
    try {
      fs.writeFileSync(LOCK, String(process.pid), { flag: 'wx' });
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      removeStaleLock();
      Atomics.wait(pause, 0, 0, 10);
      continue;
    }
    try {
      return fn();
    } finally {
      fs.rmSync(LOCK, { force: true });
    }
  }
  throw new Error(`audit log is locked by another writer (gave up after ${LOCK_ATTEMPTS} attempts)`);
}

function removeStaleLock() {
  try {
    if (Date.now() - fs.statSync(LOCK).mtimeMs > STALE_LOCK_MS) fs.rmSync(LOCK, { force: true });
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}

function record(event, correlationId, detail) {
  if (!EVENTS.has(event)) throw new Error(`unknown audit event "${event}"`);
  fs.mkdirSync(DATA_DIR, { recursive: true });
  return withLock(() => {
    // Round-trip through JSON first so the hash covers exactly what verify() will read back.
    const fields = JSON.parse(JSON.stringify({ correlationId, at: new Date().toISOString(), event, detail, prevHash: lastHash() }));
    const entry = { ...fields, hash: hashOf(fields) };
    fs.appendFileSync(AUDIT, JSON.stringify(entry) + '\n');
    return entry;
  });
}

function verify() {
  const lines = readLines();
  let prev = GENESIS;
  for (let i = 0; i < lines.length; i++) {
    const line = i + 1;
    let entry;
    try {
      entry = JSON.parse(lines[i]);
    } catch (err) {
      return { intact: false, line, correlationId: null, problem: `line is not valid JSON (${err.message})` };
    }
    const { hash, ...fields } = entry;
    const broken = (problem) => ({ intact: false, line, correlationId: entry.correlationId, event: entry.event, problem });
    if (fields.prevHash !== prev) {
      return broken(line === 1 ? 'prevHash is not the genesis value' : `prevHash does not match the hash of line ${line - 1}`);
    }
    const recomputed = hashOf(fields);
    if (hash !== recomputed) {
      return broken(`contents do not match the stored hash (stored ${String(hash).slice(0, 12)}..., recomputed ${recomputed.slice(0, 12)}...)`);
    }
    prev = hash;
  }
  return { intact: true, count: lines.length, head: prev };
}

// Every readable entry for one decision, in log order.
function entriesFor(correlationId) {
  return readLines()
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null; // an unreadable line is reported by verify(); why() runs verify() and says so
      }
    })
    .filter((e) => e && e.correlationId === correlationId);
}

module.exports = { record, verify, entriesFor, GENESIS };
