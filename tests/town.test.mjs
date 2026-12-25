import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ensureTown, MAX_TOWN_LEVEL, FIRST_RECIPE_XP, TOWN_ORDER_POOL, canSwapSlot, markSlotSwapped, recordRecipe,
} from '../src/core/town.js';
import { ensureBoardSlots, step, swapTownOrder } from '../src/core/sim.js';
import { createLevelState } from '../src/core/state.js';
import { LEVEL_BY_ID } from '../src/data/levels.js';
import { fxSpy, noopFx } from './helpers.mjs';

test('town save repair safely clamps large saga chapter numbers', () => {
  const profile = {
    townLevel: 1,
    story: { chapter: MAX_TOWN_LEVEL + 1, step: 0 },
  };

  assert.equal(ensureTown(profile), profile);
  assert.equal(profile.story.chapter, MAX_TOWN_LEVEL);
});

function townWithOrders(ticks = 400) {
  const level = LEVEL_BY_ID.town;
  const s = createLevelState(level);
  s.townLevel = 1;
  s.boardSlots = 3;
  for (let i = 0; i < ticks; i++) step(s, level, noopFx());
  return { level, s };
}

test('town board orders never expire, however long they wait', () => {
  const { level, s } = townWithOrders();
  const [order] = s.orders.active;
  order.remaining = 1;
  const fx = fxSpy();
  for (let i = 0; i < 50; i++) step(s, level, fx);

  assert.ok(s.orders.active.includes(order));
  assert.equal(s.counters.customerLeft, 0);
});

test('a swap replaces one slot with a different, producible product', () => {
  const { s } = townWithOrders();
  assert.deepEqual(s.orders.active.map(o => o.slot).sort(), [0, 1, 2]);

  const old = s.orders.active[1];
  const others = [s.orders.active[0], s.orders.active[2]];
  const next = swapTownOrder(s, old.uid);

  assert.equal(next.slot, old.slot);
  assert.notEqual(next.items[0].type, old.items[0].type);
  assert.ok(TOWN_ORDER_POOL.find(p => p.type === next.items[0].type).min <= s.townLevel);
  assert.deepEqual([s.orders.active[0], s.orders.active[2]], others);
  assert.equal(new Set(s.orders.active.map(o => o.uid)).size, 3);
  assert.equal(swapTownOrder(s, 'missing'), null);
});

test('orders from older saves receive unique board slots', () => {
  const { s } = townWithOrders();
  for (const order of s.orders.active) delete order.slot;
  ensureBoardSlots(s);
  assert.deepEqual(s.orders.active.map(o => o.slot).sort(), [0, 1, 2]);
});

test('each slot swaps once per local day', () => {
  const profile = {};
  const monday = new Date(2026, 0, 5, 12).getTime();
  assert.equal(markSlotSwapped(profile, 0, monday), true);
  assert.equal(markSlotSwapped(profile, 0, monday), false);
  assert.equal(canSwapSlot(profile, 1, monday), true);
  assert.equal(canSwapSlot(profile, 0, monday + 24 * 60 * 60 * 1000), true);
  assert.equal(canSwapSlot(profile, undefined, monday), false);
});

test('a recipe pays its bonus only the first time', () => {
  const profile = {};
  assert.equal(recordRecipe(profile, 'R1'), FIRST_RECIPE_XP);
  assert.equal(recordRecipe(profile, 'R1'), 0);
  assert.equal(profile.recipes.R1, 2);
});

test('malformed goals in a save are dropped so they can be regenerated', () => {
  const profile = {
    daily: { day: 'x', streak: 2, goals: [{ stat: 'fulfilled', label: 'ok', target: '<b>', base: 0 }] },
    weekly: { week: 'x', goals: 'nope' },
    recipes: { R1: 'many', R2: 3 },
  };
  ensureTown(profile);
  assert.equal(profile.daily, null);
  assert.equal(profile.weekly, null);
  assert.deepEqual(profile.recipes, { R2: 3 });
});
