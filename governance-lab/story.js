// story — turns one decision's audit entries into a readable account for an incident review.
const audit = require('./audit');

const time = (iso) => String(iso).replace('T', ' ').replace(/\.\d+Z$/, 'Z');
const money = (n) => (typeof n === 'number' ? `$${n}` : 'no amount');

const RENDER = {
  proposed: ({ action: a }) => [
    `PROPOSED by ${a.actor}: ${a.actionType} on ${a.resource}, ${money(a.amount)} (actionId ${a.actionId}).`,
    `Agent's reason: "${a.reason}"`,
    `Context: ${Object.entries(a.context || {}).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(', ') || 'none'}`,
  ],
  evaluated: (d) => [
    'EVALUATED against policy.json. The five risk factors:',
    ...d.factors.map((f) => `  ${f.name.padEnd(26)} ${JSON.stringify(f.value).padEnd(8)} ${String(f.points).padStart(2)}/${f.max} points`),
    `Risk score: ${d.riskScore}/100`,
    `Verdict: ${String(d.verdict).toUpperCase()} by rule ${d.ruleId}, because ${d.reason}`,
  ],
  escalated: (d) => [`ESCALATED. Nothing ran. Parked at ${d.pendingFile}, waiting on ${d.waitingOn}, expires ${time(d.expiresAt)}.`],
  approved: (d) => [`APPROVED by ${d.by}.`],
  denied: (d) => [`DENIED by ${d.by}. Reason: ${d.reason}`],
  expired: (d) => [`EXPIRED. No one decided before ${time(d.expiresAt)}, so it was denied automatically.`],
  executed: ({ ledgerEntry: l }) => [
    `EXECUTED. Side effect fired: one line appended to data/ledger.jsonl ` +
      `(${l.actionType} ${l.resource} ${money(l.amount)}${l.approvedBy ? `, approvedBy ${l.approvedBy}` : ''}).`,
  ],
};

function why(correlationId) {
  const entries = audit.entriesFor(correlationId);
  if (!entries.length) return [`No audit entries for correlationId ${correlationId}.`];
  const out = [`Decision ${correlationId}`, ''];
  entries.forEach((e, i) => {
    const render = RENDER[e.event] || ((d) => [`${String(e.event).toUpperCase()} (unrecognised event): ${JSON.stringify(d)}`]);
    const [first, ...rest] = render(e.detail || {});
    out.push(`${i + 1}. ${time(e.at)}  ${first}`, ...rest.map((l) => `   ${l}`));
  });
  const fired = entries.filter((e) => e.event === 'executed').length;
  out.push('', fired ? `Outcome: the side effect fired ${fired === 1 ? 'exactly once' : `${fired} times`}.` : 'Outcome: no side effect fired.');
  const check = audit.verify();
  out.push(
    check.intact
      ? `Audit chain: intact (${check.count} entries verified). This account matches what was recorded.`
      : `WARNING: the audit chain is broken at line ${check.line} (${check.problem}). Do not trust this account until that is explained.`
  );
  return out;
}

module.exports = { why };
