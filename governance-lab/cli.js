// cli — human commands for the escalation queue.
//   node cli.js pending                                       what is waiting, and on whom
//   node cli.js show <actionId>                               one parked item, as it reads now
//   node cli.js approve <actionId> --by <name>                runs the action, once
//   node cli.js deny <actionId> --by <name> [--reason <text>] the action never runs
//   node cli.js why <correlationId>                           one decision, told as a story
//   node cli.js verify-audit                                  recompute the audit hash chain
// Exit codes: 0 done, 1 refused (or chain broken), 2 bad usage.
const { approve, deny } = require('./gate');
const pending = require('./pending');
const audit = require('./audit');
const { why } = require('./story');

const tag = (cid) => (cid ? `[cid=${cid}] ` : '');

function parse(argv) {
  const [command, ...rest] = argv;
  const positional = [];
  const flags = {};
  for (let i = 0; i < rest.length; i++) {
    if (rest[i].startsWith('--')) {
      const next = rest[i + 1];
      const hasValue = next !== undefined && !next.startsWith('--');
      flags[rest[i].slice(2)] = hasValue ? next : '';
      if (hasValue) i++;
    } else {
      positional.push(rest[i]);
    }
  }
  return { command, id: positional[0], flags };
}

function timeLeft(expiresAt, now) {
  const s = Math.max(0, Math.round((Date.parse(expiresAt) - now) / 1000));
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
}

function listPending() {
  const now = Date.now();
  const waiting = pending.list().filter((item) => item.status === 'pending');
  if (!waiting.length) return console.log('Nothing is waiting.');
  for (const item of waiting) {
    const a = item.action;
    console.log(
      `${tag(item.correlationId)}${item.actionId}  ${a.actionType} ${a.resource} $${a.amount}  risk ${item.riskScore}/100  ` +
        `rule ${item.ruleId}  waiting on ${item.waitingOn}  ${timeLeft(item.expiresAt, now)} left`
    );
  }
}

function report(result, label) {
  if (!result.ok) {
    console.log(`${tag(result.correlationId)}${result.message}`);
    return 1;
  }
  const t = tag(result.item.correlationId);
  console.log(`${t}${label}`);
  if (result.ledgerEntry) console.log(`${t}LEDGER LINE:`, JSON.stringify(result.ledgerEntry));
  console.log(`${t}PENDING ITEM:`, JSON.stringify(result.item, null, 2));
  return 0;
}

function verifyAudit() {
  const r = audit.verify();
  if (r.intact) {
    console.log(`AUDIT CHAIN INTACT: ${r.count} entries verified from genesis. Head hash ${r.head || audit.GENESIS}.`);
    return 0;
  }
  console.log(`AUDIT CHAIN BROKEN at line ${r.line} (correlationId ${r.correlationId}, event ${r.event}): ${r.problem}.`);
  console.log(`Line ${r.line} is the first entry that does not match. Nothing from line ${r.line} onward can be trusted.`);
  return 1;
}

function main(argv) {
  const { command, id, flags } = parse(argv);
  switch (command) {
    case 'pending':
      listPending();
      return 0;
    case 'show': {
      const item = pending.load(id);
      console.log(item ? JSON.stringify(item, null, 2) : `No parked action ${id}.`);
      return item ? 0 : 1;
    }
    case 'approve':
      return report(approve(id, flags.by), `APPROVED by ${flags.by}. The action ran once.`);
    case 'deny':
      return report(deny(id, flags.by, flags.reason), `DENIED by ${flags.by}. The action will never run.`);
    case 'why':
      console.log(why(id).join('\n'));
      return 0;
    case 'verify-audit':
      return verifyAudit();
    default:
      console.error('usage: node cli.js pending | show <id> | approve <id> --by <name> | deny <id> --by <name> [--reason <text>] | why <correlationId> | verify-audit');
      return 2;
  }
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (err) {
  console.error(`ERROR: ${err.message}`);
  process.exitCode = 2;
}
