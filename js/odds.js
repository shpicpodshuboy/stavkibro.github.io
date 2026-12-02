function binom(n, k) {
  let r = 1;
  for (let i = 1; i <= k; i++) r = r * (n - k + i) / i;
  return r;
}

function roundProb(m) {
  return (m.score[0] + m.prior * m.rating) / (m.score[0] + m.score[1] + m.prior);
}

function matchProb(m, team) {
  if (m.finished) return m.winner === team ? 1 : 0;
  const need = m.target - m.score[team];
  const limit = m.target - m.score[1 - team];
  const p = team === 0 ? roundProb(m) : 1 - roundProb(m);
  let sum = 0;
  for (let k = 0; k < limit; k++) sum += binom(need - 1 + k, k) * Math.pow(p, need) * Math.pow(1 - p, k);
  return sum;
}

function matchPrice(m, team) {
  const p = matchProb(m, team);
  const k = p <= 0.0001 ? m.maxMatch : Math.round(m.margin / p * 100) / 100;
  return Math.max(1.01, Math.min(m.maxMatch, k));
}

function roundPrice(m, team) {
  const p = team === 0 ? roundProb(m) : 1 - roundProb(m);
  const k = p <= 0.0001 ? 99 : Math.round(m.margin / p * 100) / 100;
  return Math.max(1.01, Math.min(99, k));
}

function kOf(m, team, type) {
  return type === "match" ? matchPrice(m, team) : roundPrice(m, team);
}

function isLocked(m, team, type) {
  return type === "match" && kOf(m, team, type) >= m.maxMatch - 0.005;
}