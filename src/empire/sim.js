// Endless tycoon simulation. Pure state in, state out: no DOM, no clock reads except where a
// timestamp is passed in, so the whole economy can be played by tests and by the pacing script.
import {
  PRODUCTS, FIRST_MENU, ROWS, BAL, SUPPORT, CREW, SKILLS, PERKS, BIOMES, TRAITS, TOWN_NAMES,
  DILEMMAS, RIVALS, TROPHIES, TAGS, TOWN_GOALS, TOWN_GOAL_STEP,
} from './data.js';
import { MATCH, newMatch, stepMatch } from './cookoff.js';
import { TOWN_EVENTS } from './events.js';
import { BONDS, BOND_LEVELS } from './story.js';

const TAG_IDS = Object.keys(TAGS);
const clampMoney = v => (Number.isFinite(v) ? Math.min(BAL.max, Math.max(0, v)) : v > 0 ? BAL.max : 0);

export function rand(s) {
  s.seed = (s.seed + 0x6D2B79F5) >>> 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (s, list) => list[Math.floor(rand(s) * list.length)];

// ---------------------------------------------------------------- creation

export function newEmpire(seed = 1) {
  const s = {
    v: 1, seed: seed >>> 0, cash: 0, tokens: 0, stars: 0, starsTotal: 0, totalEarned: 0,
    crew: {}, perks: {}, trophies: {}, branches: [], foreman: true, buyMode: 1,
    stats: { units: 0, levels: 0, contracts: 0, cookoffs: 0, golden: 0, training: 0, towns: 0, taps: 0, skills: 0, seconds: 0 },
    quests: [], questStep: 0, daily: '', lastSeen: 0, offers: null, letters: 0, bonds: {},
  };
  enterTown(s, { name: 'Mosslight', biome: 'meadow', trait: 'plain', loved: 'fruit', menu: [...FIRST_MENU] });
  return s;
}

function enterTown(s, town) {
  const n = s.branches.length;
  s.town = { ...town, n };
  s.townEarned = 0;
  s.townSeconds = 0;
  s.ads = 0;
  s.cash = startingCash(s);
  s.rows = Array.from({ length: ROWS }, (_, i) => ({
    open: i === 0, lv: i === 0 ? [1, 1, 1] : [0, 0, 0], recipe: perk(s, 'cookbook'), crew: null, made: 0, heat: 0,
  }));
  s.lots = Array.from({ length: ROWS - 1 }, () => null);
  s.buffs = [];
  s.later = [];
  s.contract = null;
  s.contractOffers = [];
  s.contractTimer = 90;
  s.cook = { level: 0, cd: 120, active: null };
  s.dilemma = null;
  s.dilemmaTimer = 240;
  s.golden = null;
  s.goldenTimer = 70;
  s.event = null;
  s.eventTimer = 170;
  s.trend = null;
  s.nextTrend = null;
  rollTrend(s);
  rollTrend(s);
  s.offers = null;
  for (const c of Object.values(s.crew)) { c.active = 0; c.cd = 0; }
  s.quests = [];
  fillQuests(s);
}

const startingCash = s => (perk(s, 'headstart') ? 60 * 12 ** (perk(s, 'headstart') - 1) : 0);

// ---------------------------------------------------------------- numbers

export const perk = (s, id) => s.perks[id] || 0;
export const costScale = i => BAL.costScale ** i;
export const basePrice = i => BAL.priceScale ** i;

export const MILESTONES = [10, 25, 50, 75, 100];
export function milestonesAt(level) {
  if (level < 100) return MILESTONES.filter(m => level >= m).length;
  return MILESTONES.length + Math.floor((level - 100) / 50);
}
export function nextMilestone(level) {
  for (const m of MILESTONES) if (level < m) return m;
  return 100 + (Math.floor((level - 100) / 50) + 1) * 50;
}
export function prevMilestone(level) {
  if (level >= 100) return 100 + Math.floor((level - 100) / 50) * 50;
  return [...MILESTONES].reverse().find(m => level >= m) || 0;
}

export function lotBonus(s, row, stage) {
  let bonus = 1;
  for (const lot of [s.lots[row - 1], s.lots[row]]) {
    if (lot && SUPPORT[lot.type].stage === stage) bonus += supportStrength(s, lot);
  }
  return bonus;
}
export function supportStrength(s, lot) {
  return SUPPORT[lot.type].base * lot.lv * (s.town.trait === 'lots' ? 1.5 : 1);
}

export function trendMult(s) {
  return BAL.trendMult + perk(s, 'trend') * 0.5 + (s.town.trait === 'trendy' ? 1 : 0);
}
export function tagMult(s, tag, steady = false) {
  let m = (s.town.loved === tag ? 1.5 : 1) * (BIOMES[s.town.biome].likes.includes(tag) ? 1.3 : 1);
  if (!steady && s.trend) {
    if (s.trend.up === tag) m *= trendMult(s);
    else if (s.trend.down === tag) m *= BAL.outMult;
  }
  return m;
}

export const starMult = s => 1 + s.starsTotal * 0.02;
export const branchMult = s => 1 + s.branches.length * 0.1;
export const trophyCount = s => Object.values(s.trophies).reduce((a, b) => a + b, 0);
export const trophyMult = s => 1 + trophyCount(s) * 0.02;
export const cookMult = s => 1 + s.cook.level * 0.1;
export const fameMult = s => 1.35 ** perk(s, 'fame');
export function permanentMult(s) { return starMult(s) * branchMult(s) * trophyMult(s) * fameMult(s); }
export function buffMult(s) { return s.buffs.reduce((m, b) => m * b.mult, 1); }
export function globalMult(s, steady = false) {
  return permanentMult(s) * cookMult(s) * BAL.adMult ** s.ads * (steady ? 1 : buffMult(s) * cheerMult(s) * (s.event?.kind === 'stall' ? 0.75 : 1));
}
function cheerMult(s) {
  return Object.entries(s.crew).some(([id, c]) => c.active > 0 && CREW[id].skill === 'cheer') ? 2 : 1;
}

export function crewStrength(s, id, tag) {
  const c = s.crew[id];
  if (!c) return 1;
  return (1.4 + c.lv * 0.1) * (CREW[id].tag === tag ? 1.5 : 1);
}

// Every kind of food is run differently. Returns the price multiplier and whether the rule is paying.
export function lineRule(tag, caps, heat, steady) {
  if (tag === 'fruit') { const on = caps[0] >= 2 * Math.min(caps[1], caps[2]); return { mult: on ? 1.5 : 1, on }; }
  if (tag === 'frozen') {
    const other = Math.min(caps[0], caps[1]);
    return caps[2] < other ? { mult: 0.8, on: false, bad: true } : caps[2] >= 1.6 * other ? { mult: 1.5, on: true } : { mult: 1, on: false };
  }
  if (steady) return { mult: 1, on: false };
  if (tag === 'drink' || tag === 'savoury') return { mult: 1 + heat, on: heat > 0.02 };
  if (tag === 'sweet') return { mult: heat > 0 ? 2 : 1, on: heat > 0 };
  return { mult: 1, on: heat >= 1 };   // baked: a full tray waits to be collected
}
function tickRule(row, tag, dt) {
  if (tag === 'drink') row.heat = Math.max(0, row.heat - dt / 45);
  else if (tag === 'savoury') row.heat = Math.min(1, row.heat + dt / 240);
  else if (tag === 'sweet') row.heat = Math.max(0, row.heat - dt / 15);
  else if (tag === 'bake') row.heat = Math.min(1, row.heat + dt / 45);
}

// Everything about one line. `steady` leaves out short-lived effects, for away earnings.
export function rowInfo(s, i, steady = false) {
  const row = s.rows[i];
  const product = PRODUCTS[s.town.menu[i]];
  const crew = row.crew && s.crew[row.crew];
  let speed = crew ? crewStrength(s, row.crew, product.tag) : 1;
  if (!steady && crew && crew.active > 0 && CREW[row.crew].skill === 'rush') speed *= 5;
  const trait = { farms: 0, kitchens: 1, shops: 2 }[s.town.trait];
  const caps = row.lv.map((lv, j) => BAL.stageBase[j] * lv * 2 ** milestonesAt(lv)
    * lotBonus(s, i, j) * (trait === j ? 1.6 : 1) * speed
    * (!steady && s.event?.row === i && s.event.kind === ['drought', 'breakdown'][j] ? 0.35 : 1));
  const flow = row.open ? Math.min(...caps) : 0;
  const slow = caps.indexOf(Math.min(...caps));
  const rule = lineRule(product.tag, caps, row.heat, steady);
  const price = rule.mult * basePrice(i) * BAL.recipeMult ** row.recipe * lotBonus(s, i, -1)
    * tagMult(s, product.tag, steady) * globalMult(s, steady);
  return { product, caps, flow, slow, price, rule, income: clampMoney(flow * price) };
}

export function incomePerSecond(s, steady = false) {
  let total = 0;
  for (let i = 0; i < ROWS; i++) {
    if (!s.rows[i].open || (!steady && s.contract?.row === i)) continue;
    total += rowInfo(s, i, steady).income;
  }
  return clampMoney(total);
}

// ---------------------------------------------------------------- costs and buying

export function costMult(s, i) {
  const crew = s.rows[i].crew;
  const sale = crew && s.crew[crew]?.active > 0 && CREW[crew].skill === 'sale' ? 0.5 : 1;
  return (1 - perk(s, 'thrift') * 0.04) * (s.town.trait === 'cheap' ? 0.75 : 1) * sale;
}
export function stageCost(s, i, j, count = 1) {
  const g = BAL.stageGrowth[j];
  const first = BAL.stageCost[j] * costScale(i) * g ** Math.max(0, s.rows[i].lv[j] - 1) * costMult(s, i);
  return first * (g ** count - 1) / (g - 1);
}
export function affordable(s, i, j) {
  const g = BAL.stageGrowth[j];
  const first = stageCost(s, i, j, 1);
  if (!(first <= s.cash)) return 0;
  return Math.max(1, Math.floor(Math.log(s.cash * (g - 1) / first + 1) / Math.log(g) + 1e-9));
}
// mode: 1, 10, 'next' (to the next milestone) or 'max'.
export function buyCount(s, i, j, mode = s.buyMode) {
  if (mode === 'max') return Math.max(1, affordable(s, i, j));
  if (mode === 'next') return nextMilestone(s.rows[i].lv[j]) - s.rows[i].lv[j];
  return mode;
}
function pay(s, cost) {
  if (!Number.isFinite(cost) || cost > s.cash) return false;
  s.cash = clampMoney(s.cash - cost);
  return true;
}
export function buyStage(s, i, j, count = 1) {
  const res = buyStageQuietly(s, i, j, count);
  if (!res) return res;
  const tag = PRODUCTS[s.town.menu[i]].tag;
  if (tag === 'sweet') s.rows[i].heat = 1;
  if (tag === 'savoury' && j === 1) s.rows[i].heat = 0;
  noteEvent(s, 'buy', i, count);
  if (j === 1) noteEvent(s, 'make', i, count);
  return res;
}
// The foreman uses this one, so he never stirs a simmering pot or answers events for the player.
function buyStageQuietly(s, i, j, count = 1) {
  const row = s.rows[i];
  if (!row?.open || !(count >= 1) || !pay(s, stageCost(s, i, j, count))) return null;
  const before = milestonesAt(row.lv[j]);
  row.lv[j] += count;
  s.stats.levels += count;
  return { milestone: milestonesAt(row.lv[j]) > before };
}

export const openCost = (s, i) => BAL.openFactor * costScale(i) * (s.town.trait === 'cheap' ? 0.75 : 1);
export const nextRow = s => s.rows.findIndex(r => !r.open);
export function openRow(s, i) {
  if (i !== nextRow(s) || i < 0 || !pay(s, openCost(s, i))) return false;
  s.rows[i].open = true;
  s.rows[i].lv = [1, 1, 1];
  return true;
}
export const recipeCost = (s, i) => BAL.recipeBase * costScale(i) * BAL.recipeGrowth ** Math.max(0, s.rows[i].recipe - perk(s, 'cookbook') + perk(s, 'cookbook') * 0.5);
export function buyRecipe(s, i) {
  if (!s.rows[i]?.open || !pay(s, recipeCost(s, i))) return false;
  s.rows[i].recipe++;
  return true;
}
export const adCost = s => BAL.adBase * BAL.adGrowth ** s.ads;
export function buyAd(s) {
  if (!pay(s, adCost(s))) return false;
  s.ads++;
  return true;
}

export const lotOpen = (s, k) => !!(s.rows[k]?.open && s.rows[k + 1]?.open);
export const lotCost = (s, k) => BAL.lotBase * costScale(k) * BAL.lotGrowth ** (s.lots[k]?.lv || 0);
export function buildLot(s, k, type) {
  if (!lotOpen(s, k) || s.lots[k] || !SUPPORT[type] || !pay(s, lotCost(s, k))) return false;
  s.lots[k] = { type, lv: 1, spent: lotCostAt(k, 0) };
  return true;
}
const lotCostAt = (k, lv) => BAL.lotBase * costScale(k) * BAL.lotGrowth ** lv;
export function upgradeLot(s, k) {
  const lot = s.lots[k];
  if (!lot || !pay(s, lotCost(s, k))) return false;
  lot.spent += lotCostAt(k, lot.lv);
  lot.lv++;
  return true;
}
// Changing your mind is free, so experimenting with the layout is never punished.
export function clearLot(s, k) {
  const lot = s.lots[k];
  if (!lot) return 0;
  s.lots[k] = null;
  s.cash = clampMoney(s.cash + lot.spent);
  return lot.spent;
}

// ---------------------------------------------------------------- crew

export const hireCost = s => 6 + Object.keys(s.crew).length * 6;
export function hire(s, id) {
  if (!CREW[id] || s.crew[id] || s.tokens < hireCost(s)) return false;
  s.tokens -= hireCost(s);
  s.crew[id] = { lv: 1, cd: 0, active: 0 };
  const best = s.rows.findIndex((r, i) => r.open && !r.crew && PRODUCTS[s.town.menu[i]].tag === CREW[id].tag);
  const free = best >= 0 ? best : s.rows.map((r, i) => (r.open && !r.crew ? i : -1)).filter(i => i >= 0).pop();
  if (free != null && free >= 0) s.rows[free].crew = id;
  return true;
}
export const trainCost = (s, id) => Math.floor(3 + 1.6 * (s.crew[id]?.lv || 0) ** 1.35);
export function train(s, id) {
  if (!s.crew[id] || s.tokens < trainCost(s, id)) return false;
  s.tokens -= trainCost(s, id);
  s.crew[id].lv++;
  s.stats.training++;
  return true;
}
export function assign(s, id, rowIndex) {
  if (id && !s.crew[id]) return false;
  const from = id ? s.rows.findIndex(r => r.crew === id) : -1;
  const row = s.rows[rowIndex];
  if (rowIndex != null && rowIndex >= 0) {
    if (!row?.open) return false;
    const old = row.crew;
    row.crew = id || null;
    if (from >= 0 && from !== rowIndex) s.rows[from].crew = old || null;   // swap places
  } else if (from >= 0) s.rows[from].crew = null;
  return true;
}
// Puts the strongest pairings on the highest-earning lines.
export function autoAssign(s) {
  const open = s.rows.map((r, i) => i).filter(i => s.rows[i].open);
  for (const r of s.rows) r.crew = null;
  const value = Object.fromEntries(open.map(i => [i, rowInfo(s, i).income]));
  const pairs = [];
  for (const id of Object.keys(s.crew)) for (const i of open) {
    pairs.push([value[i] * (crewStrength(s, id, PRODUCTS[s.town.menu[i]].tag) - 1), id, i]);
  }
  pairs.sort((a, b) => b[0] - a[0]);
  const used = new Set();
  for (const [, id, i] of pairs) {
    if (used.has(id) || s.rows[i].crew) continue;
    s.rows[i].crew = id;
    used.add(id);
  }
}
export function skillCooldown(s, id) { return SKILLS[CREW[id].skill].cd * (1 - perk(s, 'skill') * 0.06); }
export function useSkill(s, id) {
  const c = s.crew[id];
  const i = s.rows.findIndex(r => r.crew === id);
  if (!c || i < 0 || c.cd > 0 || c.active > 0) return null;
  const skill = SKILLS[CREW[id].skill];
  c.cd = skillCooldown(s, id) + skill.dur;
  c.active = skill.dur;
  s.stats.skills++;
  noteEvent(s, 'skill', i, 1);
  if (CREW[id].skill !== 'cash') return { skill: CREW[id].skill, row: i };
  const cash = rowInfo(s, i).income * 60;
  earn(s, cash);
  return { skill: 'cash', row: i, cash };
}

// ---------------------------------------------------------------- earning

export function earn(s, amount) {
  const v = clampMoney(amount);
  s.cash = clampMoney(s.cash + v);
  s.townEarned = clampMoney(s.townEarned + v);
  s.totalEarned = clampMoney(s.totalEarned + v);
}

// Helping by hand: worth more early, and it works the drink and bakery rules.
export function tapRow(s, i) {
  if (!s.rows[i]?.open) return 0;
  const tag = PRODUCTS[s.town.menu[i]].tag;
  const tray = tag === 'bake' && s.rows[i].heat >= 1;
  if (tag === 'drink') s.rows[i].heat = Math.min(1, s.rows[i].heat + 0.08);
  if (tray) s.rows[i].heat = 0;
  noteEvent(s, 'tap', i, 1);
  const info = rowInfo(s, i);
  const portions = Math.max(1, info.flow * 0.25) * 2 ** perk(s, 'hands') + (tray ? info.flow * 20 : 0);
  s.stats.taps++;
  s.stats.units += portions;
  s.rows[i].made += portions;
  if (s.contract?.row === i) { s.contract.done += portions; return 0; }
  const cash = clampMoney(portions * info.price);
  earn(s, cash);
  return cash;
}

export function step(s, dt) {
  const events = [];
  s.stats.seconds += dt;
  s.townSeconds += dt;
  for (let i = 0; i < ROWS; i++) {
    if (!s.rows[i].open) continue;
    const info = rowInfo(s, i);
    tickRule(s.rows[i], info.product.tag, dt);
    const made = info.flow * dt;
    s.rows[i].made += made;
    s.stats.units = Math.min(BAL.max, s.stats.units + made);
    if (s.contract?.row === i) s.contract.done += made;
    else earn(s, info.income * dt);
  }
  tickCrew(s, dt);
  tickBuffs(s, dt);
  tickTrend(s, dt, events);
  tickContract(s, dt, events);
  tickCook(s, dt, events);
  tickGolden(s, dt, events);
  tickDilemma(s, dt, events);
  tickEvent(s, dt, events);
  if (s.foreman && perk(s, 'foreman')) runForeman(s, dt);
  checkQuests(s, events);
  checkTrophies(s, events);
  return events;
}

function tickCrew(s, dt) {
  for (const c of Object.values(s.crew)) {
    if (c.active > 0) c.active = Math.max(0, c.active - dt);
    if (c.cd > 0) c.cd = Math.max(0, c.cd - dt);
  }
}
function tickBuffs(s, dt) {
  for (const b of s.buffs) b.t -= dt;
  s.buffs = s.buffs.filter(b => b.t > 0);
  for (const l of s.later) l.wait -= dt;
  for (const l of s.later.filter(x => x.wait <= 0)) addBuff(s, l.mult, l.t);
  s.later = s.later.filter(l => l.wait > 0);
}
export function addBuff(s, mult, seconds) { s.buffs.push({ mult, t: seconds, dur: seconds }); }

function runForeman(s, dt) {
  s.foremanClock = (s.foremanClock || 0) + dt;
  if (s.foremanClock < 0.5) return;
  s.foremanClock = 0;
  for (let i = ROWS - 1; i >= 0; i--) {
    if (!s.rows[i].open) continue;
    const { slow } = rowInfo(s, i);
    if (stageCost(s, i, slow) <= s.cash * 0.04) buyStageQuietly(s, i, slow);
  }
}

// ---------------------------------------------------------------- trends

// The next trend is always known, so moving crew ahead of it is a plan, not a guess.
export function rollTrend(s) {
  const tags = [...new Set(s.town.menu.map(id => PRODUCTS[id].tag))];
  const avoid = s.nextTrend?.up;
  const up = pick(s, tags.filter(t => t !== avoid));
  const down = pick(s, tags.filter(t => t !== up));
  s.trend = s.nextTrend;
  s.nextTrend = { up, down };
  s.trendTimer = BAL.trendSeconds / (s.town.trait === 'trendy' ? 2 : 1);
}
function tickTrend(s, dt, events) {
  s.trendTimer -= dt;
  if (s.trendTimer > 0) return;
  rollTrend(s);
  events.push({ type: 'trend', ...s.trend });
}

// ---------------------------------------------------------------- contracts

export function makeOffers(s) {
  const open = s.rows.map((r, i) => i).filter(i => s.rows[i].open);
  // The easy job is for the newest line; the others spread out while there are lines to choose from.
  const pool = open.slice(0, -1);
  s.contractOffers = [0, 1, 2].map(k => {
    const row = k === 0 ? open[open.length - 1] : pool.length ? pool.splice(Math.floor(rand(s) * pool.length), 1)[0] : pick(s, open);
    const seconds = [60, 90, 150][k];
    const flow = rowInfo(s, row, true).flow;
    const bonus = 1 + perk(s, 'haggle') * 0.2;
    return {
      row, qty: Math.max(5, Math.ceil(flow * seconds * [0.8, 1.15, 1.6][k])), limit: seconds,
      tokens: Math.round([2, 4, 8][k] * bonus), level: ['Easy', 'Tricky', 'Hard'][k],
    };
  });
}
export function acceptContract(s, k) {
  const offer = s.contractOffers[k];
  if (s.contract || !offer || s.cook.active) return false;
  s.contract = { ...offer, done: 0, left: offer.limit };
  s.contractOffers = [];
  s.contractTimer = 45;
  return true;
}
export function dropContract(s) { s.contract = null; }
function tickContract(s, dt, events) {
  const c = s.contract;
  if (c) {
    if (c.done >= c.qty) {
      s.tokens += c.tokens;
      s.stats.contracts++;
      s.contract = null;
      events.push({ type: 'contract', ok: true, tokens: c.tokens });
    } else if ((c.left -= dt) <= 0) {
      s.contract = null;
      events.push({ type: 'contract', ok: false });
    }
    return;
  }
  if (s.contractOffers.length) return;
  s.contractTimer -= dt;
  if (s.contractTimer <= 0) { makeOffers(s); events.push({ type: 'offers' }); }
}

// ---------------------------------------------------------------- cook-offs

export const COOK_SECONDS = MATCH.seconds;
export const cookRival = s => RIVALS[(s.town.n + s.cook.level) % RIVALS.length];
export const cookTarget = s => clampMoney(COOK_SECONDS * 30 * 5 ** s.cook.level * Math.max(1, permanentMult(s)) ** 0.8);
export const cookReward = s => Math.round((3 + Math.min(12, s.cook.level)) * (1 + perk(s, 'haggle') * 0.2));
export const cookRatio = s => incomePerSecond(s) * COOK_SECONDS / cookTarget(s);
// A stronger business gives each plate more points, but good hands can beat a bigger rival.
export const cookStrength = s => Math.max(0.5, Math.min(1.6, 1 + 0.35 * Math.log10(Math.max(1e-9, cookRatio(s)))));
export function startCook(s, auto = false) {
  if (s.cook.cd > 0 || s.cook.active || s.contract) return false;
  const pool = s.town.menu.filter((_, i) => s.rows[i].open);
  for (const id of s.town.menu) if (pool.length < 3 && !pool.includes(id)) pool.push(id);
  while (pool.length > 4) pool.splice(Math.floor(rand(s) * pool.length), 1);
  s.cook.active = newMatch({
    dishes: pool, target: 150 + 20 * Math.min(14, s.cook.level), strength: cookStrength(s), level: s.cook.level, rival: cookRival(s), auto, ratio: cookRatio(s),
  });
  return true;
}
export function quitCook(s) { s.cook.active = null; s.cook.cd = 20; }
function tickCook(s, dt, events) {
  if (s.cook.cd > 0) s.cook.cd = Math.max(0, s.cook.cd - dt);
  const a = s.cook.active;
  if (!a) return;
  stepMatch(a, dt, () => rand(s));
  if (a.left > 0) return;
  const ok = a.score >= a.target;
  const star = ok && !a.auto && a.score >= a.target * 1.5;
  const result = { type: 'cook', ok, star, rival: a.rival, score: Math.round(a.score), target: a.target, auto: a.auto, best: a.best, perfects: a.perfects, served: a.served };
  s.cook.active = null;
  s.cook.cd = ok ? 150 : 45;
  if (ok) {
    result.tokens = cookReward(s) + (star ? 3 : 0);
    s.tokens += result.tokens;
    s.cook.level++;
    s.stats.cookoffs++;
  }
  events.push(result);
}

// ---------------------------------------------------------------- town events

function tickEvent(s, dt, events) {
  const e = s.event;
  if (e) {
    e.left -= dt;
    const ok = e.done >= e.need;
    if (!ok && e.left > 0) return;
    s.event = null;
    s.eventTimer = 150 + rand(s) * 100;
    let tokens = 0;
    if (ok) {
      tokens = { drought: 2, breakdown: 2, stall: 3, parade: 1, market: 4 }[e.kind];
      s.tokens += tokens;
      if (e.kind === 'parade') addBuff(s, 3, 40);
      else if (!TOWN_EVENTS[e.kind].good) addBuff(s, 1.8, 40);
    }
    events.push({ type: 'eventEnd', kind: e.kind, ok, tokens });
    return;
  }
  if (s.cook.active) return;
  s.eventTimer -= dt;
  if (s.eventTimer > 0) return;
  const open = s.rows.map((r, i) => i).filter(i => s.rows[i].open);
  const kinds = Object.keys(TOWN_EVENTS).filter(k => k !== s.lastEvent && (k !== 'stall' || open.filter(i => s.rows[i].crew).length >= 2));
  const kind = pick(s, kinds);
  const def = TOWN_EVENTS[kind];
  s.lastEvent = kind;
  s.event = { kind, need: def.need, done: 0, left: def.time, row: kind === 'drought' || kind === 'breakdown' ? pick(s, open) : null };
  events.push({ type: 'event', kind });
}
function noteEvent(s, act, row, count) {
  const e = s.event;
  if (e && TOWN_EVENTS[e.kind].act === act && (e.row == null || e.row === row)) e.done = Math.min(e.need, e.done + count);
}

// ---------------------------------------------------------------- stories

export const letterWaiting = s => s.letters <= s.town.n;
export function readLetter(s) { if (!letterWaiting(s)) return false; s.letters = s.town.n + 1; return true; }
export function bondWaiting(s, id) {
  const seen = s.bonds[id] || 0;
  return !!s.crew[id] && seen < BOND_LEVELS.length && s.crew[id].lv >= BOND_LEVELS[seen];
}
export function readBond(s, id) {
  if (!bondWaiting(s, id)) return null;
  const text = BONDS[id][s.bonds[id] || 0];
  s.bonds[id] = (s.bonds[id] || 0) + 1;
  s.tokens += 3;
  return text;
}

// ---------------------------------------------------------------- golden guests and choices

function goldenGap(s) {
  return (75 + rand(s) * 75) / (1 + perk(s, 'charm') * 0.15) / (s.town.trait === 'festival' ? 2 : 1);
}
function tickGolden(s, dt, events) {
  if (s.golden) {
    s.golden.t -= dt;
    if (s.golden.t <= 0) { s.golden = null; s.goldenTimer = goldenGap(s); }
    return;
  }
  s.goldenTimer -= dt;
  if (s.goldenTimer <= 0) { s.golden = { t: 16 }; events.push({ type: 'golden' }); }
}
export function greetGolden(s) {
  if (!s.golden) return null;
  s.golden = null;
  s.goldenTimer = goldenGap(s);
  s.stats.golden++;
  const roll = rand(s);
  if (roll < 0.15) { s.tokens += 2; return { tokens: 2 }; }
  if (roll < 0.5) { addBuff(s, 3, 20); return { buff: 3, t: 20 }; }
  const cash = incomePerSecond(s, true) * 45 + 10;
  earn(s, cash);
  return { cash };
}

function tickDilemma(s, dt, events) {
  if (s.dilemma) {
    s.dilemma.t -= dt;
    if (s.dilemma.t <= 0) { s.dilemma = null; s.dilemmaTimer = 200 + rand(s) * 160; }
    return;
  }
  s.dilemmaTimer -= dt;
  if (s.dilemmaTimer > 0) return;
  let index = Math.floor(rand(s) * DILEMMAS.length);
  if (index === s.lastDilemma) index = (index + 1) % DILEMMAS.length;
  s.lastDilemma = index;
  s.dilemma = { index, t: 75 };
  events.push({ type: 'dilemma' });
}
export function answerDilemma(s, which) {
  if (!s.dilemma) return null;
  const choice = DILEMMAS[s.dilemma.index][which];
  if (!choice) return null;
  s.dilemma = null;
  s.dilemmaTimer = 200 + rand(s) * 160;
  const out = [];
  const second = incomePerSecond(s, true);
  for (const [kind, x, y, z, w] of choice.fx) {
    if (kind === 'cash') {
      const v = second * x;
      if (v >= 0) earn(s, v); else s.cash = clampMoney(s.cash + v);
      out.push({ cash: v });
    } else if (kind === 'tokens') { s.tokens += x; out.push({ tokens: x }); }
    else if (kind === 'buff') { addBuff(s, x, y); out.push({ buff: x, t: y }); }
    else if (kind === 'later') { s.later.push({ mult: y, t: z, wait: w }); }
    else if (kind === 'cooldowns') { for (const c of Object.values(s.crew)) c.cd = c.active; out.push({ skills: true }); }
    else if (kind === 'trend') { rollTrend(s); out.push({ trend: s.trend.up }); }
    else if (kind === 'gamble') {
      const won = rand(s) < z;
      s.cash = clampMoney(s.cash - second * x);
      if (won) earn(s, second * y);
      out.push({ gamble: won, cash: won ? second * y : -second * x });
    }
  }
  return out;
}

// ---------------------------------------------------------------- quests

const STARTER_QUESTS = [
  { kind: 'taps', need: 8, text: 'Tap your Peach Cups line to serve by hand', tokens: 1 },
  { kind: 'level', row: 0, stage: 1, need: 5, tokens: 1 },
  { kind: 'level', row: 0, stage: 0, need: 5, tokens: 1 },
  { kind: 'level', row: 0, stage: 2, need: 5, tokens: 1 },
  { kind: 'open', need: 2, tokens: 3 },
  { kind: 'crew', need: 1, tokens: 1 },
  { kind: 'level', row: 0, stage: 1, need: 10, tokens: 2 },
  { kind: 'skills', need: 1, tokens: 2 },
  { kind: 'open', need: 3, tokens: 2 },
  { kind: 'lots', need: 1, tokens: 3 },
  { kind: 'contracts', need: 1, tokens: 3 },
  { kind: 'cookoffs', need: 1, tokens: 3 },
];

function questValue(s, q) {
  switch (q.kind) {
    case 'level': return s.rows[q.row]?.lv[q.stage] || 0;
    case 'open': return s.rows.filter(r => r.open).length;
    case 'crew': return Object.keys(s.crew).length;
    case 'lots': return s.lots.filter(Boolean).length;
    case 'recipe': return s.rows[q.row]?.recipe || 0;
    case 'made': return s.rows[q.row]?.made || 0;
    default: return s.stats[q.kind] || 0;
  }
}
function fillQuests(s) {
  while (s.quests.length < 3) {
    let q;
    if (s.questStep < STARTER_QUESTS.length) q = { ...STARTER_QUESTS[s.questStep] };
    else q = generateQuest(s);
    s.questStep++;
    const counted = ['taps', 'skills', 'contracts', 'cookoffs', 'golden', 'made'];
    q.from = counted.includes(q.kind) ? questValue(s, q) : 0;
    q.id = s.questStep;
    s.quests.push(q);
  }
}
function generateQuest(s) {
  const open = s.rows.map((r, i) => i).filter(i => s.rows[i].open);
  const taken = new Set(s.quests.map(q => `${q.kind}${q.row ?? ''}`));
  const options = [];
  const next = nextRow(s);
  if (next > 0) options.push({ kind: 'open', need: next + 1, tokens: 2 });
  const row = pick(s, open);
  const stage = Math.floor(rand(s) * 3);
  options.push({ kind: 'level', row, stage, need: nextMilestone(s.rows[row].lv[stage]), tokens: 2 });
  options.push({ kind: 'recipe', row, need: s.rows[row].recipe + 1, tokens: 2 });
  options.push({ kind: 'made', row, need: Math.ceil(rowInfo(s, row, true).flow * 240) + 20, tokens: 1 });
  options.push({ kind: 'contracts', need: 2, tokens: 3 });
  options.push({ kind: 'cookoffs', need: 1, tokens: 3 });
  options.push({ kind: 'golden', need: 2, tokens: 2 });
  if (Object.keys(s.crew).length) options.push({ kind: 'skills', need: 4, tokens: 2 });
  const free = options.filter(o => !taken.has(`${o.kind}${o.row ?? ''}`));
  return pick(s, free.length ? free : options);
}
export function questProgress(s, q) {
  return { have: Math.min(q.need, Math.max(0, questValue(s, q) - q.from)), need: q.need };
}
function checkQuests(s, events) {
  const done = s.quests.filter(q => { const p = questProgress(s, q); return p.have >= p.need; });
  if (!done.length) return;
  for (const q of done) {
    s.tokens += q.tokens;
    const cash = incomePerSecond(s, true) * 20;
    earn(s, cash);
    events.push({ type: 'quest', quest: q, tokens: q.tokens, cash });
  }
  s.quests = s.quests.filter(q => !done.includes(q));
  fillQuests(s);
}

// ---------------------------------------------------------------- trophies

export const trophyValue = (s, id) => (id === 'earned' ? s.totalEarned : s.stats[id] || 0);
export const trophyNeed = (s, id) => TROPHIES[id].base * TROPHIES[id].growth ** (s.trophies[id] || 0);
function checkTrophies(s, events) {
  for (const id of Object.keys(TROPHIES)) {
    if (trophyValue(s, id) < Math.ceil(trophyNeed(s, id)) || trophyNeed(s, id) >= BAL.max) continue;
    s.trophies[id] = (s.trophies[id] || 0) + 1;
    s.tokens += 2;
    events.push({ type: 'trophy', id, tier: s.trophies[id] });
  }
}

// ---------------------------------------------------------------- moving on

// Goals come from a measured table, then continue along its final slope.
export function townTargetFor(n) {
  const last = TOWN_GOALS.length - 1;
  const at = Math.min(n, last * TOWN_GOAL_STEP) / TOWN_GOAL_STEP;
  const k = Math.min(last - 1, Math.floor(at));
  const slope = (TOWN_GOALS[last] - TOWN_GOALS[last - 4]) / (4 * TOWN_GOAL_STEP);
  const log = TOWN_GOALS[k] + (TOWN_GOALS[k + 1] - TOWN_GOALS[k]) * (at - k) + Math.max(0, n - last * TOWN_GOAL_STEP) * slope;
  return clampMoney(10 ** Math.min(300, log));
}
export const townTarget = s => townTargetFor(s.town.n);
export const canMove = s => s.townEarned >= townTarget(s);
// Staying longer is worth something, but with strongly diminishing returns.
export function starsFor(s) {
  if (!canMove(s)) return 0;
  return Math.floor(starsBase(s) * (s.townEarned / townTarget(s)) ** 0.2);
}
export const starsAtGoal = s => Math.floor(starsBase(s));
const starsBase = s => clampMoney(BAL.starBase * BAL.starGrowth ** s.town.n);
export function townOffers(s) {
  if (s.offers) return s.offers;
  const traits = Object.keys(TRAITS).filter(t => t !== 'plain' && t !== s.town.trait);
  const biomes = Object.keys(BIOMES).filter(b => b !== s.town.biome);
  s.offers = [0, 1, 2].map(() => {
    const trait = traits.splice(Math.floor(rand(s) * traits.length), 1)[0];
    const biome = biomes.splice(Math.floor(rand(s) * biomes.length), 1)[0];
    const loved = pick(s, TAG_IDS);
    const ids = Object.keys(PRODUCTS);
    const menu = [];
    // Two loved products are guaranteed, so the town's taste always matters.
    const lovedIds = ids.filter(id => PRODUCTS[id].tag === loved);
    while (menu.length < 2) menu.push(lovedIds.splice(Math.floor(rand(s) * lovedIds.length), 1)[0]);
    const rest = ids.filter(id => !menu.includes(id));
    while (menu.length < ROWS) menu.push(rest.splice(Math.floor(rand(s) * rest.length), 1)[0]);
    for (let i = menu.length - 1; i > 0; i--) {
      const k = Math.floor(rand(s) * (i + 1));
      [menu[i], menu[k]] = [menu[k], menu[i]];
    }
    return { name: pick(s, TOWN_NAMES[0]) + pick(s, TOWN_NAMES[1]), biome, trait, loved, menu };
  });
  return s.offers;
}
export function moveTown(s, k, calibrating = false) {
  const offer = townOffers(s)[k];
  if (!offer || !(calibrating || canMove(s))) return null;
  const stars = calibrating ? Math.floor(starsBase(s)) : starsFor(s);
  s.stars += stars;
  s.starsTotal += stars;
  s.stats.towns++;
  s.branches.push({ name: s.town.name, biome: s.town.biome, trait: s.town.trait, earned: s.townEarned, seconds: Math.round(s.townSeconds) });
  enterTown(s, offer);
  return { stars, town: s.town };
}
export const perkCost = (s, id) => Math.ceil(PERKS[id].cost * PERKS[id].growth ** perk(s, id));
export function buyPerk(s, id) {
  if (!PERKS[id] || perk(s, id) >= PERKS[id].max || s.stars < perkCost(s, id)) return false;
  s.stars -= perkCost(s, id);
  const before = startingCash(s);
  s.perks[id] = perk(s, id) + 1;
  // Arrival perks also help the town the player is standing in, so none feels wasted.
  if (id === 'headstart') s.cash = clampMoney(s.cash + startingCash(s) - before);
  if (id === 'cookbook') for (const row of s.rows) row.recipe++;
  return true;
}

// ---------------------------------------------------------------- time away and daily gift

export function awayEarnings(s, now) {
  if (!s.lastSeen || !(now > s.lastSeen)) return null;
  const seconds = Math.min((now - s.lastSeen) / 1000, (BAL.offlineHours + perk(s, 'larder') * 2) * 3600);
  if (seconds < 60) return null;
  const rate = (BAL.offlineRate + perk(s, 'night') * 0.1) * (s.town.trait === 'sleepy' ? 2 : 1);
  return { seconds, cash: clampMoney(incomePerSecond(s, true) * seconds * rate) };
}
export function claimDaily(s, day) {
  if (s.daily === day) return 0;
  s.daily = day;
  s.tokens += 5;
  return 5;
}

// ---------------------------------------------------------------- loading

const num = (v, fallback = 0, max = BAL.max) => (Number.isFinite(v) && v >= 0 ? Math.min(max, v) : fallback);

// Rebuilds a safe state from saved data. Unknown or damaged parts fall back to defaults.
export function loadEmpire(raw, seed = 1) {
  if (!raw || typeof raw !== 'object' || !raw.town || !Array.isArray(raw.rows)) return null;
  const t = raw.town;
  if (!Array.isArray(t.menu) || t.menu.length !== ROWS || !t.menu.every(id => PRODUCTS[id])) return null;
  const s = newEmpire(num(raw.seed, seed, 4294967295));
  const src = JSON.parse(JSON.stringify(raw));
  for (const k of ['cash', 'tokens', 'stars', 'starsTotal', 'totalEarned', 'townEarned', 'townSeconds', 'lastSeen']) s[k] = num(src[k]);
  s.branches = (Array.isArray(src.branches) ? src.branches : []).filter(b => b && typeof b.name === 'string')
    .map(b => ({ name: b.name, biome: BIOMES[b.biome] ? b.biome : 'meadow', trait: TRAITS[b.trait] ? b.trait : 'plain', earned: num(b.earned), seconds: num(b.seconds) }));
  s.town = {
    name: typeof t.name === 'string' ? t.name : 'Mosslight', biome: BIOMES[t.biome] ? t.biome : 'meadow',
    trait: TRAITS[t.trait] ? t.trait : 'plain', loved: TAGS[t.loved] ? t.loved : 'fruit', menu: t.menu, n: s.branches.length,
  };
  s.ads = Math.floor(num(src.ads, 0, 200));
  for (const id of Object.keys(s.stats)) s.stats[id] = num(src.stats?.[id]);
  for (const id of Object.keys(PERKS)) {
    const lv = Math.floor(num(src.perks?.[id], 0, Math.min(PERKS[id].max, 500)));
    if (lv) s.perks[id] = lv;
  }
  for (const id of Object.keys(TROPHIES)) {
    const tier = Math.floor(num(src.trophies?.[id], 0, 1000));
    if (tier) s.trophies[id] = tier;
  }
  for (const id of Object.keys(CREW)) {
    const c = src.crew?.[id];
    if (c) s.crew[id] = { lv: Math.max(1, Math.floor(num(c.lv, 1, 1e6))), cd: num(c.cd, 0, 600), active: num(c.active, 0, 60) };
  }
  const seen = new Set();
  s.rows = s.rows.map((_, i) => {
    const r = src.rows[i] || {};
    const open = i === 0 || !!r.open;
    const crew = open && s.crew[r.crew] && !seen.has(r.crew) ? r.crew : null;
    if (crew) seen.add(crew);
    return {
      open, crew, made: num(r.made), recipe: Math.floor(num(r.recipe, 0, 300)), heat: num(r.heat, 0, 1),
      lv: [0, 1, 2].map(j => (open ? Math.max(1, Math.floor(num(r.lv?.[j], 1, 1e5))) : 0)),
    };
  });
  s.lots = s.lots.map((_, k) => {
    const lot = src.lots?.[k];
    return lot && SUPPORT[lot.type] ? { type: lot.type, lv: Math.max(1, Math.floor(num(lot.lv, 1, 300))), spent: num(lot.spent) } : null;
  });
  const goodTrend = x => x && TAGS[x.up] && TAGS[x.down];
  if (goodTrend(src.trend) && goodTrend(src.nextTrend)) {
    s.trend = src.trend; s.nextTrend = src.nextTrend; s.trendTimer = num(src.trendTimer, BAL.trendSeconds, BAL.trendSeconds);
  }
  s.buffs = (Array.isArray(src.buffs) ? src.buffs : []).filter(b => b && b.mult > 0 && b.mult <= 10 && b.t > 0 && b.t <= 600).slice(0, 12);
  s.later = (Array.isArray(src.later) ? src.later : []).filter(b => b && b.mult > 0 && b.mult <= 10 && b.t > 0 && b.wait > 0).slice(0, 12);
  const okRow = c => c && s.rows[c.row]?.open && num(c.qty) > 0 && num(c.limit) > 0;
  const levels = ['Easy', 'Tricky', 'Hard'];
  const job = c => ({ row: c.row, qty: num(c.qty), limit: num(c.limit), tokens: Math.floor(num(c.tokens, 1, 100)), level: levels.includes(c.level) ? c.level : 'Easy' });
  s.contract = okRow(src.contract) && num(src.contract.left) > 0 ? { ...job(src.contract), done: num(src.contract.done), left: num(src.contract.left) } : null;
  s.contractOffers = (Array.isArray(src.contractOffers) ? src.contractOffers : []).filter(okRow).slice(0, 3).map(job);
  s.contractTimer = num(src.contractTimer, 45, 90);
  s.cook = { level: Math.floor(num(src.cook?.level, 0, 300)), cd: num(src.cook?.cd, 0, 300), active: null };
  s.eventTimer = num(src.eventTimer, 170, 400);
  s.letters = Math.floor(num(src.letters));
  for (const id of Object.keys(s.crew)) { const seen = Math.floor(num(src.bonds?.[id], 0, BOND_LEVELS.length)); if (seen) s.bonds[id] = seen; }
  s.dilemmaTimer = num(src.dilemmaTimer, 200, 400);
  s.goldenTimer = num(src.goldenTimer, 60, 200);
  const kinds = ['level', 'open', 'crew', 'lots', 'recipe', 'made', 'taps', 'skills', 'contracts', 'cookoffs', 'golden'];
  s.questStep = Math.floor(num(src.questStep));
  s.quests = (Array.isArray(src.quests) ? src.quests : [])
    .filter(q => q && kinds.includes(q.kind) && num(q.need) > 0 && (['level', 'recipe', 'made'].includes(q.kind) ? !!s.rows[q.row] : q.row == null || !!s.rows[q.row])).slice(0, 3)
    .map(q => ({ ...q, from: num(q.from), tokens: num(q.tokens, 1, 20) }));
  fillQuests(s);
  s.foreman = src.foreman !== false;
  s.buyMode = [1, 10, 'next', 'max'].includes(src.buyMode) ? src.buyMode : 1;
  s.daily = typeof src.daily === 'string' ? src.daily : '';
  return s;
}
