// Plays the endless mode with a simple, imperfect player and prints how long each town takes.
// Usage: node scripts/pace-empire.mjs [towns]
import * as E from '../src/empire/sim.js';
import { ROWS, PERKS, SUPPORT, CREW, SKILLS, BAL } from '../src/empire/data.js';
import { fmt } from '../src/empire/format.js';

// One round of decisions. Compares options by payback time, as an attentive player would.
export function playTurn(s, { active = true } = {}) {
  if (active) {
    for (const id of Object.keys(s.crew)) if (CREW[id].skill !== 'sale') E.useSkill(s, id);
    if (s.golden) E.greetGolden(s);
    if (s.dilemma) E.answerDilemma(s, 'a');
    if (!s.contract && s.contractOffers.length && !s.cook.active) E.acceptContract(s, 0);
    if (!s.cook.active && s.cook.cd <= 0 && E.cookRatio(s) >= 1) E.startCook(s, true);
    for (let k = 0; k < 2; k++) E.tapRow(s, Math.max(0, E.nextRow(s) < 0 ? ROWS - 1 : E.nextRow(s) - 1));
  }
  const ids = Object.keys(CREW);
  const hireId = ids.find(id => !s.crew[id]);
  if (hireId && Object.keys(s.crew).length < s.rows.filter(r => r.open).length) { if (E.hire(s, hireId)) E.autoAssign(s); }
  else { const id = Object.keys(s.crew).sort((a, b) => s.crew[a].lv - s.crew[b].lv)[0]; if (id) E.train(s, id); }
  for (let guard = 0; guard < 60; guard++) {
    const best = bestBuy(s);
    if (!best || best.cost > s.cash) break;
    best.go();
  }
}
function bestBuy(s) {
  const options = [];
  const n = E.nextRow(s);
  if (n > 0) {
    const gain = E.rowInfo(s, n - 1, true).price * BAL.priceScale * 3;
    options.push({ cost: E.openCost(s, n), gain, go: () => E.openRow(s, n) });
  }
  for (let i = 0; i < ROWS; i++) {
    if (!s.rows[i].open) continue;
    const info = E.rowInfo(s, i, true);
    const j = info.slow;
    const count = Math.max(1, Math.min(5, E.nextMilestone(s.rows[i].lv[j]) - s.rows[i].lv[j]));
    options.push({ cost: E.stageCost(s, i, j, count), gain: info.income * count / s.rows[i].lv[j] * 0.6, go: () => E.buyStage(s, i, j, count) });
    options.push({ cost: E.recipeCost(s, i), gain: info.income * (BAL.recipeMult - 1), go: () => E.buyRecipe(s, i) });
  }
  const total = E.incomePerSecond(s, true);
  options.push({ cost: E.adCost(s), gain: total * (BAL.adMult - 1), go: () => E.buyAd(s) });
  for (let k = 0; k < ROWS - 1; k++) {
    if (!E.lotOpen(s, k)) continue;
    const near = E.rowInfo(s, k, true).income + E.rowInfo(s, k + 1, true).income;
    const lot = s.lots[k];
    options.push({ cost: E.lotCost(s, k), gain: near * (lot ? 0.3 / (1 + 0.3 * lot.lv) : 0.3), go: () => (lot ? E.upgradeLot(s, k) : E.buildLot(s, k, 'billboard')) });
  }
  return options.sort((a, b) => a.cost / a.gain - b.cost / b.gain)[0];
}
export function spendStars(s) {
  const order = ['fame', 'headstart', 'foreman', 'thrift', 'cookbook', 'trend', 'skill', 'haggle', 'charm', 'hands', 'night', 'larder'];
  for (let g = 0; g < 200; g++) {
    const id = order.filter(p => (s.perks[p] || 0) < PERKS[p].max)
      .sort((a, b) => E.perkCost(s, a) / (a === 'fame' ? 2 : 1) - E.perkCost(s, b) / (b === 'fame' ? 2 : 1))[0];
    if (!id || !E.buyPerk(s, id)) break;
  }
}
export function playTown(s, { limit = 200 * 3600, every = 3, active = true, log = null } = {}) {
  let t = 0;
  while (!E.canMove(s) && t < limit) {
    for (let k = 0; k < every; k++) E.step(s, 1);
    t += every;
    playTurn(s, { active });
    if (log) log(s, t);
  }
  return t;
}

// Minutes of keen, near-perfect play each town is meant to take. People take roughly twice as long.
const intended = n => 24 + 36 * (1 - Math.exp(-n / 7));

function calibrate(towns = 81, seeds = 6) {
  const sums = Array(towns).fill(0);
  for (let seed = 1; seed <= seeds; seed++) {
    const s = E.newEmpire(seed * 101);
    for (let n = 0; n < towns; n++) {
      for (let t = 0; t < intended(n) * 60; t += 3) {
        for (let k = 0; k < 3; k++) E.step(s, 1);
        playTurn(s);
      }
      sums[n] += Math.log10(s.townEarned);
      E.townOffers(s);
      E.moveTown(s, 0, true);
      spendStars(s);
    }
  }
  const avg = sums.map(v => v / seeds);
  const smooth = avg.map((v, i) => (i && i < towns - 1 ? (avg[i - 1] + v + avg[i + 1]) / 3 : v));
  console.log(smooth.filter((_, i) => i % 2 === 0).map(v => (v - 1).toFixed(2)).join(', '));
}

if (process.argv[1]?.endsWith('pace-empire.mjs') && process.argv[2] === 'calibrate') calibrate();
else if (process.argv[1]?.endsWith('pace-empire.mjs')) {
  const towns = Number(process.argv[2]) || 12;
  const s = E.newEmpire(Number(process.argv[3]) || 7);
  let total = 0;
  const opened = {};
  for (let n = 0; n < towns; n++) {
    const t = playTown(s, {
      log: n ? null : (st, at) => { const o = st.rows.filter(r => r.open).length; if (!opened[o]) { opened[o] = at; console.log(`  line ${o} open at ${(at / 60).toFixed(1)} min, income ${fmt(E.incomePerSecond(st, true))}/s, crew ${Object.keys(st.crew).length}`); } },
    });
    total += t;
    const stars = E.starsFor(s);
    console.log(`town ${n + 1} ${s.town.name.padEnd(14)} ${s.town.trait.padEnd(9)} ${(t / 60).toFixed(0).padStart(5)} min | total ${(total / 3600).toFixed(1)} h | target ${fmt(E.townTarget(s))} income ${fmt(E.incomePerSecond(s, true))}/s | +${stars} stars, perm x${fmt(E.permanentMult(s))} cook ${s.cook.level} tokens ${s.tokens} crew ${Object.keys(s.crew).length} lv ${s.rows.map(r => r.lv[1]).join('/')}`);
    if (!E.canMove(s)) { console.log('stuck'); break; }
    E.townOffers(s);
    E.moveTown(s, 0);
    spendStars(s);
    // The starter fund is granted on arrival; perks bought afterwards count from the next town.
  }
}
