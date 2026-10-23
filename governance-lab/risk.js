// risk — scores a proposed action on five factors, 0–100. Pure: no I/O, same input, same score.
// A fact that is missing or malformed scores its factor's maximum: unknown is not safe.
const isCount = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

const CONTEXT_FACTS = ['accountAgeDays', 'priorRefundsToday', 'addressChangedAfterOrder'];

const FACTORS = [
  {
    name: 'amount',
    max: 30,
    value: (a) => a.amount,
    weight: (v) => (isCount(v) ? Math.min(1, v / 5000) : 1),
  },
  {
    name: 'accountAgeDays',
    max: 25,
    value: (a) => a.context?.accountAgeDays,
    weight: (v) => (!isCount(v) || v < 30 ? 1 : v < 180 ? 0.4 : 0),
  },
  {
    name: 'priorRefundsToday',
    max: 20,
    value: (a) => a.context?.priorRefundsToday,
    weight: (v) => (!isCount(v) || v >= 3 ? 1 : v >= 1 ? 0.5 : 0),
  },
  {
    name: 'addressChangedAfterOrder',
    max: 15,
    value: (a) => a.context?.addressChangedAfterOrder,
    weight: (v) => (v === false ? 0 : 1),
  },
  {
    name: 'missingFacts',
    max: 10,
    value: (a) => [
      ...(isCount(a.amount) ? [] : ['amount']),
      ...CONTEXT_FACTS.filter((f) => a.context?.[f] === undefined || a.context?.[f] === null),
    ],
    weight: (v) => (v.length === 0 ? 0 : 1),
  },
];

function score(action) {
  const factors = FACTORS.map((f) => {
    const value = f.value(action);
    return { name: f.name, value: value === undefined ? null : value, points: Math.round(f.weight(value) * f.max), max: f.max };
  });
  return { factors, riskScore: factors.reduce((sum, f) => sum + f.points, 0) };
}

module.exports = { score };
