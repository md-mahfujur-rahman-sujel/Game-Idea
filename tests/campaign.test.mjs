// Plays every campaign mission from its starting coins with the real placement
// rules and simulation. A level, recipe or price change that makes a mission
// impossible to finish (or to finish with every badge) fails here.

import test from 'node:test';
import assert from 'node:assert/strict';

import { buyCream, createLevelState, placeBelt, placeObject } from '../src/core/state.js';
import { discardCounterItem, findOrderFor, step } from '../src/core/sim.js';
import { LEVELS, LEVEL_BY_ID } from '../src/data/levels.js';
import { noopFx } from './helpers.mjs';

const [E, S, W, N] = [0, 1, 2, 3];

// ['type', x, y, rot] places a building; ['belt', x, y, dir, length] lays a straight run.
const SOLUTIONS = {
  tutorial: [
    ['orchard', 3, 6], ['washer', 5, 8],
    ['belt', 3, 8, E, 2], ['belt', 6, 8, E],
  ],
  level1: [
    ['washer', 4, 6], ['press', 6, 6],
    ['belt', 3, 6, E], ['belt', 5, 6, E], ['belt', 7, 6, E, 8], ['belt', 15, 6, S, 2],
  ],
  level2: [
    ['teaPatch', 10, 10], ['waterPump', 11, 14, N], ['brewer', 11, 12],
    ['belt', 10, 12, E], ['belt', 11, 13, N], ['belt', 12, 12, E, 3], ['belt', 15, 12, N, 3],
  ],
  level3: [
    ['mixer', 10, 6], ['dairyCrate', 10, 8, N], ['freezer', 12, 6],
    ['belt', 9, 6, E], ['belt', 10, 7, N], ['belt', 11, 6, E], ['belt', 14, 6, E], ['belt', 15, 6, S, 2],
  ],
  level4: [
    ['splitter', 4, 6], ['washer', 6, 6], ['washer', 5, 8],
    ['belt', 3, 6, E], ['belt', 5, 6, E], ['belt', 7, 6, E, 8], ['belt', 15, 6, S, 2],
    ['belt', 4, 7, S], ['belt', 4, 8, E], ['belt', 6, 8, E, 9],
  ],
  level5: [
    ['washer', 6, 4], ['washer', 4, 6], ['merger', 10, 8],
    ['belt', 5, 4, E], ['belt', 7, 4, E], ['belt', 8, 4, S, 4], ['belt', 8, 8, E, 2],
    ['belt', 3, 6, E], ['belt', 5, 6, S, 4], ['belt', 5, 10, E, 5], ['belt', 10, 10, N, 2],
    ['belt', 11, 8, E, 4],
  ],
  level6: [
    ['wheatField', 8, 3], ['flourMill', 11, 3], ['bakery', 13, 8],
    ['belt', 3, 6, S, 2], ['belt', 3, 8, E, 3], ['belt', 7, 8, E, 2],
    ['belt', 10, 8, S], ['belt', 10, 9, E, 3], ['belt', 13, 9, N],
    ['belt', 10, 3, E], ['belt', 12, 3, S, 5], ['belt', 12, 8, E], ['belt', 14, 8, E],
  ],
};

// Level 1 makes more puree than the queue wants, so keeping its line unblocked means
// throwing out what nobody ordered. The player does that from the counter panel.
const KEEPS_COUNTER_CLEAR = new Set(['level1']);

const STEP = { [E]: [1, 0], [S]: [0, 1], [W]: [-1, 0], [N]: [0, -1] };

function build(s, level, plan) {
  for (const [type, x, y, dir = 0, length = 1] of plan) {
    assert.ok(level.available.includes(type), `${level.id} does not offer ${type}`);
    for (let i = 0; i < length; i++) {
      const tx = x + STEP[dir][0] * i;
      const ty = y + STEP[dir][1] * i;
      const res = type === 'belt' ? placeBelt(s, level, tx, ty, dir) : placeObject(s, level, type, x, y, dir);
      assert.ok(res.ok, `${level.id}: ${type} at ${tx},${ty}: ${res.reason}`);
    }
  }
}

test('every campaign mission has a solution on record', () => {
  assert.deepEqual(Object.keys(SOLUTIONS), LEVELS.filter(l => !l.town).map(l => l.id));
});

for (const [id, plan] of Object.entries(SOLUTIONS)) {
  test(`${id} can be finished with every badge from its starting coins`, () => {
    const level = LEVEL_BY_ID[id];
    const s = createLevelState(level);
    build(s, level, plan);
    const crate = s.objects.find(o => o.type === 'dairyCrate');
    const limit = 15 * 60 * 10;
    while (!s.trackers.completed && s.trackers.elapsedTicks < limit) {
      if (crate && !crate.lanes[0].buf.length) buyCream(s, level, crate.id);
      if (KEEPS_COUNTER_CLEAR.has(id)) {
        const counter = s.objects.find(o => o.type === 'counter');
        const surplus = counter.inputs[0].buf.findIndex(it => !findOrderFor(s, it.type));
        if (surplus >= 0) discardCounterItem(s, counter.id, surplus);
      }
      step(s, level, noopFx());
    }
    assert.equal(s.trackers.completed, true, `unfinished: ${JSON.stringify(s.counters)}`);
    assert.deepEqual(s.trackers.optionalEarned, (level.optional || []).map(o => o.id), `badges after ${s.trackers.elapsedTicks / 10}s`);
  });
}
