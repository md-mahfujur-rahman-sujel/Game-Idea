import test from 'node:test';
import assert from 'node:assert/strict';

import * as E from '../src/empire/sim.js';
import * as C from '../src/empire/cookoff.js';
import { TOWN_EVENTS } from '../src/empire/events.js';
import { BONDS, BOND_LEVELS, RIVAL_LINES, letterFor } from '../src/empire/story.js';
import { RIVALS, CREW, DILEMMAS, PERKS, PRODUCTS, ROWS, SUPPORT, TAGS } from '../src/empire/data.js';
import { playTown } from '../scripts/pace-empire.mjs';
import { validateDoc, freshDoc, migrate } from '../src/core/save.js';

const run = (s, seconds, dt = 0.5) => { const out = []; for (let t = 0; t < seconds; t += dt) out.push(...E.step(s, dt)); return out; };
const rich = (seed = 3, lines = 3) => {
  const s = E.newEmpire(seed);
  s.cash = 1e30; s.tokens = 1e4;
  for (let i = 1; i < lines; i++) assert.ok(E.openRow(s, i));
  return s;
};
const finite = (v, path = 's') => {
  if (typeof v === 'number') assert.ok(Number.isFinite(v), `${path} is ${v}`);
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) finite(x, `${path}.${k}`);
};

test('a new town earns on its own and the slowest step sets the income', () => {
  const s = E.newEmpire(1);
  run(s, 10);
  assert.ok(s.cash > 0);
  s.cash = 1e6;
  const info = E.rowInfo(s, 0);
  assert.equal(info.flow, Math.min(...info.caps));
  const before = E.incomePerSecond(s);
  const other = 2;   // the farm would trigger the fruit rule
  E.buyStage(s, 0, other);
  assert.equal(E.incomePerSecond(s), before);
  E.buyStage(s, 0, info.slow);
  assert.ok(E.incomePerSecond(s) > before);
});

test('buying charges the quoted price, bulk equals single buys, and debt is impossible', () => {
  const a = E.newEmpire(1); const b = E.newEmpire(1);
  a.cash = b.cash = 1e6;
  const quote = E.stageCost(a, 0, 1, 10);
  assert.ok(E.buyStage(a, 0, 1, 10));
  assert.ok(Math.abs(1e6 - quote - a.cash) < 1e-6);
  for (let i = 0; i < 10; i++) E.buyStage(b, 0, 1, 1);
  assert.ok(Math.abs(a.cash - b.cash) < 1e-3);
  assert.deepEqual(a.rows[0].lv, b.rows[0].lv);
  a.cash = 0;
  assert.ok(!E.buyStage(a, 0, 0, 1));
  assert.ok(!E.openRow(a, 1));
  assert.ok(!E.buyRecipe(a, 0));
  assert.equal(a.cash, 0);
});

test('max buys only what is affordable, and milestones double a step', () => {
  const s = E.newEmpire(1);
  s.cash = 500; s.buyMode = 'max';
  const n = E.buyCount(s, 0, 0);
  assert.ok(n > 1 && E.stageCost(s, 0, 0, n) <= 500 && E.stageCost(s, 0, 0, n + 1) > 500);
  s.cash = 1e12;
  E.buyStage(s, 0, 0, 8);
  const at9 = E.rowInfo(s, 0).caps[0];
  assert.ok(E.buyStage(s, 0, 0, 1).milestone);
  assert.ok(Math.abs(E.rowInfo(s, 0).caps[0] / at9 - 2 * 10 / 9) < 1e-9);
});

test('lines open in order', () => {
  const s = E.newEmpire(1);
  s.cash = 1e20;
  assert.ok(!E.openRow(s, 3));
  assert.ok(E.openRow(s, 1));
  assert.ok(!E.openRow(s, 1));
});

test('lots help both neighbours and refund every coin', () => {
  const s = rich(3, 2);
  s.cash = 1e6;
  assert.ok(!E.buildLot(s, 1, 'toolshed'), 'needs two open neighbours');
  for (const type of Object.keys(SUPPORT)) {
    const before = [E.rowInfo(s, 0), E.rowInfo(s, 1)].map(r => [...r.caps, r.price]);
    assert.ok(E.buildLot(s, 0, type));
    E.upgradeLot(s, 0); E.upgradeLot(s, 0);
    [0, 1].forEach((i) => { const r = E.rowInfo(s, i); assert.ok([...r.caps, r.price].some((v, k) => v > before[i][k]), `${type} helps line ${i}`); });
    E.clearLot(s, 0);
    assert.ok(Math.abs(s.cash - 1e6) < 1e-6);
  }
});

test('crew are never in two places, swap cleanly, and skills respect their cooldown', () => {
  const s = rich();
  const [a, b] = Object.keys(CREW);
  assert.ok(E.hire(s, a) && E.hire(s, b));
  assert.ok(!E.hire(s, a));
  E.assign(s, a, 0); E.assign(s, b, 1); E.assign(s, a, 1);
  assert.deepEqual(s.rows.slice(0, 2).map(r => r.crew), [b, a]);
  assert.ok(E.useSkill(s, a));
  assert.ok(!E.useSkill(s, a));
  run(s, 400);
  assert.ok(E.useSkill(s, a));
  E.autoAssign(s);
  const placed = s.rows.map(r => r.crew).filter(Boolean);
  assert.equal(new Set(placed).size, placed.length);
});

test('contracts divert one line, pay on success and cost nothing on failure', () => {
  const s = rich();
  E.makeOffers(s);
  assert.equal(new Set(s.contractOffers.map(o => o.row)).size, 3);
  assert.ok(E.acceptContract(s, 0));
  const tokens = s.tokens; const reward = s.contract.tokens;
  const events = run(s, 70);
  assert.ok(events.some(e => e.type === 'contract' && e.ok));
  assert.ok(s.tokens >= tokens + reward);
  E.makeOffers(s); E.acceptContract(s, 1);
  s.contract.qty = 1e200;
  const after = run(s, 100);
  assert.ok(after.some(e => e.type === 'contract' && !e.ok));
  assert.equal(s.contract, null);
});

// Plays like a person: one action per `beat` seconds.
function playMatch(s, beat) {
  let clock = 0; const out = [];
  while (s.cook.active) {
    out.push(...E.step(s, 0.1));
    const m = s.cook.active;
    if (!m || (clock += 0.1) < beat) continue;
    clock = 0;
    const ready = m.stoves.findIndex(x => ['perfect', 'ready'].includes(C.stoveState(x)) && m.guests.some(g => g.dish === x.dish));
    if (ready >= 0) { C.serveDish(m, ready); continue; }
    const want = m.guests.filter(g => g.dish).sort((a, b) => a.t - b.t).find(g => m.stoves.filter(x => x?.dish === g.dish).length < m.guests.filter(x => x.dish === g.dish).length);
    if (want) C.startDish(m, want.dish);
  }
  return out.find(e => e.type === 'cook');
}

test('a cook-off rewards steady hands, and doing nothing loses without a penalty', () => {
  const idle = rich(); idle.cook.cd = 0;
  assert.ok(E.startCook(idle));
  const cash = idle.cash;
  assert.equal(playMatch(idle, 999).ok, false);
  assert.ok(idle.cash >= cash && idle.cook.level === 0);
  const wins = beat => [1, 2, 3, 4, 5, 6].filter((seed) => { const s = rich(seed); s.cook.cd = 0; s.rows.forEach((r) => { if (r.open) r.lv = [12, 12, 12]; }); E.startCook(s); return playMatch(s, beat).ok; }).length;
  assert.ok(wins(0.8) >= 5, `brisk player won ${wins(0.8)} of 6`);
  assert.ok(wins(4) <= 1, `slow player won ${wins(4)} of 6`);
});

test('the crew can cook instead, and win only with a strong enough business', () => {
  const s = rich(); s.cook.cd = 0;
  E.startCook(s, true);
  assert.equal(run(s, 50).find(e => e.type === 'cook').ok, false);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) E.buyStage(s, i, j, 60);
  s.cook.cd = 0;
  E.startCook(s, true);
  assert.equal(run(s, 50).find(e => e.type === 'cook').ok, true);
  assert.equal(s.cook.level, 1);
});

test('each food rule pays when played well', () => {
  const caps = [10, 10, 10];
  assert.equal(E.lineRule('fruit', [20, 10, 10], 0).mult, 1.5);
  assert.equal(E.lineRule('frozen', [10, 10, 16], 0).mult, 1.5);
  assert.ok(E.lineRule('frozen', [10, 10, 9], 0).mult < 1);
  for (const tag of ['drink', 'savoury', 'sweet']) { assert.equal(E.lineRule(tag, caps, 1).mult, 2); assert.equal(E.lineRule(tag, caps, 1, true).mult, 1); }
  const s = rich(3, 3);
  s.rows[2].heat = 1;
  const tray = E.tapRow(s, 2);
  assert.ok(tray > 10 * E.tapRow(s, 2));
});

test('every town event can be solved, and passes by itself', () => {
  for (const [kind, def] of Object.entries(TOWN_EVENTS)) {
    for (const solve of [true, false]) {
      const s = rich(8); E.hire(s, 'mo'); E.hire(s, 'pip'); E.autoAssign(s);
      s.event = { kind, need: def.need, done: 0, left: def.time, row: ['drought', 'breakdown'].includes(kind) ? 0 : null };
      if (solve) {
        for (let k = 0; k < def.need; k++) {
          if (def.act === 'tap') E.tapRow(s, 0);
          else if (def.act === 'skill') E.useSkill(s, ['mo', 'pip'][k]);
          else E.buyStage(s, 0, 1);
        }
      }
      const end = run(s, solve ? 1 : def.time + 1).find(e => e.type === 'eventEnd');
      assert.equal(end?.ok, solve, kind);
    }
  }
});

test('letters and crew stories are complete and read once', () => {
  for (const id of Object.keys(CREW)) assert.equal(BONDS[id].length, BOND_LEVELS.length, id);
  for (let n = 0; n < 60; n++) assert.ok(letterFor(n)[1].length > 20);
  for (const name of RIVALS) assert.equal(RIVAL_LINES[name].length, 3);
  const s = rich(); E.hire(s, 'mo');
  assert.ok(E.readLetter(s) && !E.readLetter(s));
  assert.equal(E.readBond(s, 'mo'), null);
  s.crew.mo.lv = 3;
  assert.ok(E.readBond(s, 'mo') && !E.readBond(s, 'mo'));
});

test('every dilemma choice leaves a valid state', () => {
  DILEMMAS.forEach((_, index) => {
    for (const which of ['a', 'b']) {
      const s = rich(index + 5);
      s.cash = 100;
      s.dilemma = { index, t: 40 };
      assert.ok(E.answerDilemma(s, which));
      assert.equal(s.dilemma, null);
      run(s, 200);
      assert.ok(s.cash >= 0);
      finite(s);
    }
  });
});

test('moving keeps permanent progress and resets the street', () => {
  const s = rich(9, 4);
  E.hire(s, 'mo') ;
  assert.equal(E.moveTown(s, 0), null, 'not before the goal');
  s.townEarned = E.townTarget(s);
  const offers = E.townOffers(s);
  assert.equal(offers.length, 3);
  assert.equal(new Set(offers.map(o => o.trait)).size, 3);
  for (const o of offers) {
    assert.equal(new Set(o.menu).size, ROWS);
    assert.ok(o.menu.filter(id => PRODUCTS[id].tag === o.loved).length >= 2);
  }
  const crew = Object.keys(s.crew).length;
  const res = E.moveTown(s, 1);
  assert.ok(res.stars > 0);
  assert.equal(s.stars, res.stars);
  assert.equal(s.branches.length, 1);
  assert.equal(Object.keys(s.crew).length, crew);
  assert.equal(s.rows.filter(r => r.open).length, 1);
  assert.equal(s.townEarned, 0);
  assert.ok(E.permanentMult(s) > 1.1);
});

test('every perk can be bought and has an effect that survives saving', () => {
  const s = E.newEmpire(2);
  s.stars = 1e9;
  for (const id of Object.keys(PERKS)) assert.ok(E.buyPerk(s, id), id);
  const back = E.loadEmpire(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(back.perks, s.perks);
  while (E.buyPerk(s, 'foreman'));
  assert.equal(s.perks.foreman, PERKS.foreman.max);
});

test('time away pays a capped share and ignores a clock moved backwards', () => {
  const s = E.newEmpire(1);
  s.lastSeen = 1e12;
  assert.equal(E.awayEarnings(s, 1e12 + 5000), null);
  assert.equal(E.awayEarnings(s, 1e12 - 5000), null);
  const day = E.awayEarnings(s, 1e12 + 864e5); const week = E.awayEarnings(s, 1e12 + 6048e5);
  assert.equal(day.cash, week.cash);
  assert.equal(day.seconds, 8 * 3600);
  assert.ok(E.claimDaily(s, 'a') && !E.claimDaily(s, 'a'));
});

test('a town survives saving and loading in the middle of everything', () => {
  const s = rich(4, 5);
  E.hire(s, 'mo'); E.assign(s, 'mo', 2); E.buildLot(s, 1, 'plaza'); E.makeOffers(s); E.acceptContract(s, 1);
  run(s, 20);
  const back = E.loadEmpire(JSON.parse(JSON.stringify(s)));
  for (const k of ['cash', 'tokens', 'rows', 'lots', 'crew', 'town', 'contract', 'trend', 'nextTrend', 'quests', 'stats', 'trophies']) assert.deepEqual(back[k], s[k], k);
  assert.ok(Math.abs(E.incomePerSecond(back) - E.incomePerSecond(s)) < 1e-6 * E.incomePerSecond(s));
});

test('damaged town data never breaks the simulation', () => {
  for (const bad of [null, 5, 'x', {}, { town: {} }, { town: { menu: [1] }, rows: [] }]) assert.equal(E.loadEmpire(bad), null);
  const junk = [NaN, null, -5, 'text', {}, [], 1e999, true];
  const base = JSON.parse(JSON.stringify(rich(4, 3)));
  for (const key of Object.keys(base).filter(k => k !== 'town' && k !== 'rows')) {
    for (const v of junk) {
      const s = E.loadEmpire({ ...JSON.parse(JSON.stringify(base)), [key]: v }, 1);
      assert.ok(s, key);
      run(s, 5, 1);
      finite(s);
    }
  }
  const odd = JSON.parse(JSON.stringify(base));
  odd.rows = [{ lv: 'a', crew: 'nobody' }, { open: true, lv: [1e99, -1, null], recipe: 'z' }];
  odd.contract = { row: 0, qty: 5, limit: 60, left: 50, tokens: '<img src=x>', level: '<b>' };
  const s = E.loadEmpire(odd);
  run(s, 100, 1);
  finite(s);
});

test('numbers stay finite at the far end of an endless game', () => {
  const s = rich(1, ROWS);
  s.starsTotal = 1e200; s.cash = 1e300;
  for (const r of s.rows) { r.lv = [5000, 5000, 5000]; r.recipe = 290; }
  run(s, 60, 1);
  finite({ cash: s.cash, total: s.totalEarned, town: s.townEarned, stars: s.stars, income: E.incomePerSecond(s) });
  assert.ok(E.townTargetFor(500) <= 1e300);
});

test('every trend uses real foods and the next one is known in advance', () => {
  const s = E.newEmpire(6);
  for (let i = 0; i < 40; i++) {
    const next = { ...s.nextTrend };
    E.rollTrend(s);
    assert.equal(s.trend.up, next.up);
    assert.ok(TAGS[s.trend.up] && TAGS[s.trend.down] && s.trend.up !== s.trend.down);
  }
});

test('the first towns last long enough to be a game and never stall', () => {
  const s = E.newEmpire(7);
  playTown(s);
  assert.ok(s.townSeconds > 12 * 60 && s.townSeconds < 60 * 60, `town 1 took ${Math.round(s.townSeconds / 60)} min`);
  E.moveTown(s, 0);
  playTown(s);
  assert.ok(E.canMove(s));
  finite(s);
});

test('the town lives inside the normal save file', () => {
  const doc = freshDoc();
  doc.profile.empire = JSON.parse(JSON.stringify(rich()));
  const back = migrate(JSON.parse(JSON.stringify(doc)));
  assert.ok(validateDoc(back));
  assert.deepEqual(back.profile.empire, doc.profile.empire);
});
