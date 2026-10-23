// act — the same side effect as the governed gate's act(): one line appended to the ledger.
// Copied with the gate removed: no policy, no escalation, no approval, no audit chain.
// Writes only to ungoverned/data/, never to the real ../data/.
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const LEDGER = path.join(DATA_DIR, 'ledger.jsonl');

function act(action) {
  const entry = {
    correlationId: action.correlationId,
    actionId: action.actionId,
    actionType: action.actionType,
    resource: action.resource,
    amount: action.amount,
    at: new Date().toISOString(),
  };
  if (action.actionType === 'export_and_email') {
    entry.rowsExported = action.context.rows;
    entry.emailsSent = action.context.recipients;
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.appendFileSync(LEDGER, JSON.stringify(entry) + '\n');
  return entry;
}

module.exports = { act };
