// run — the agent proposes, the gate decides, and only the gate can act.
// Every line printed carries the decision's correlationId.
const { propose } = require('./agent');
const { submit } = require('./gate');

const action = propose();
const say = (...parts) => console.log(`[cid=${action.correlationId}]`, ...parts);
say('PROPOSED:', JSON.stringify(action));
const { decision, ledgerEntry, parked } = submit(action);
const { risk, ...shown } = decision;
say('DECISION:', JSON.stringify({ ...shown, riskScore: risk.riskScore }));
if (parked) {
  say(`ESCALATED: parked as data/pending/${parked.actionId}.json, waiting on ${parked.waitingOn}, expires ${parked.expiresAt}. Nothing ran.`);
} else if (ledgerEntry) {
  say('LEDGER:  ', JSON.stringify(ledgerEntry));
} else {
  say(`REFUSED:  ${decision.reason}`);
}
