// run (UNGOVERNED) — a deliberately unsafe copy for comparison. The agent proposes and the
// action is carried out. Nothing checks it, nothing can stop it, nothing records why.
const { propose } = require('./agent');
const { act } = require('./act');

const action = propose();
console.log('PROPOSED:', JSON.stringify(action));
console.log('DONE:    ', JSON.stringify(act(action)));
