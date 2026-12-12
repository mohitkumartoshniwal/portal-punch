import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolve,
  nextPhase,
  best,
  gate,
  placeGate,
  orbSeconds,
  samplePath,
  plan,
  planPractice,
  seeded,
  tier,
  tune,
  fair,
  sweep,
  strikes,
  order,
} from '../src/game/rules.ts';
const initial = () => ({ score: 0, misses: 0, streak: 0, reason: '' });
function apply(s, outcome) {
  return resolve(s, { done: false }, outcome);
}
test('one point for one orb even when both gloves overlap', () => {
  const s = initial(),
    orb = { done: false };
  assert.ok(resolve(s, orb, 'hit'));
  assert.equal(resolve(s, orb, 'hit'), false);
  assert.equal(s.score, 1);
});
test('a punch clears the streak and keeps valid miss history', () => {
  const s = initial();
  apply(s, 'miss');
  apply(s, 'miss');
  assert.equal(s.streak, 2);
  apply(s, 'hit');
  assert.deepEqual(s, { score: 1, streak: 0, misses: 2, reason: '' });
});
test('dodge and cancellation leave streak and score untouched', () => {
  const s = initial();
  apply(s, 'miss');
  const before = { ...s },
    orb = { done: false };
  resolve(s, orb, 'cancel');
  resolve(s, orb, 'miss');
  apply(s, 'dodge');
  assert.deepEqual(s, before);
});
test('five misses stop resolution, preserve score and lock the first reason', () => {
  const s = initial();
  apply(s, 'hit');
  for (let i = 0; i < 4; i++) apply(s, 'miss');
  assert.equal(s.reason, '');
  apply(s, 'miss');
  apply(s, 'contact');
  apply(s, 'hit');
  assert.deepEqual(s, {
    score: 1,
    misses: 5,
    streak: 5,
    reason: 'Five consecutive misses',
  });
});
test('arrival and lane give deterministic order for one-frame resolutions', () => {
  const events = [
    { arrival: 2, lane: 1, type: 'hit' },
    { arrival: 1, lane: 4, type: 'contact' },
    { arrival: 1, lane: 0, type: 'hit' },
  ];
  for (const list of [events, [...events].reverse()]) {
    const s = initial();
    for (const e of list.sort(order)) apply(s, e.type);
    assert.equal(s.score, 1);
    assert.equal(s.reason, 'Danger mine contact');
  }
});
test('difficulty locks at final tier and is independent of time', () => {
  assert.deepEqual(
    [0, 9, 10, 29, 30, 999].map((n) => tier(n).limit),
    [1, 1, 2, 2, 3, 3],
  );
  assert.deepEqual(tier(0).lanes, [1, 2, 3]);
  assert.equal(tier(999), tier(30));
});
test('all five moving portals stay about 5.25 m away within the forward 58 degrees', () => {
  const directions = (score) =>
    tier(score).lanes.map((lane) => {
      const { x, z } = gate(lane);
      assert.ok(Math.abs(Math.hypot(x, z) - 5.25) < 1e-6);
      return Math.round((Math.atan2(x, -z) * 1800) / Math.PI) / 10;
    });
  assert.deepEqual(directions(9), [-14.5, 0, 14.5]);
  assert.deepEqual(directions(10), [-29, -14.5, 0, 14.5, 29]);
  for (let lane = 0; lane < 5; lane++)
    for (let t = 0; t < 12; t += 0.1) {
      const p = {};
      placeGate(p, lane, t, true);
      assert.ok(Math.abs(Math.atan2(p.x, -p.z)) <= (29 * Math.PI) / 180 + 1e-6);
      assert.ok(Math.abs(Math.hypot(p.x, p.z) - 5.25) < 0.241);
    }
});
test('each hit shortens orb flight until the speed cap, independent of launch distance', () => {
  assert.equal(orbSeconds(0), 1.24);
  assert.equal(orbSeconds(10), 0.98);
  assert.equal(orbSeconds(999), 0.9);
  for (let n = 1; n <= 30; n++) {
    assert.ok(orbSeconds(n) < orbSeconds(n - 1));
    const p = plan(0, n, [], -1, 0.42, seeded(n), false);
    assert.ok(Math.abs(p.arrival - p.start - orbSeconds(n)) < 1e-6);
  }
});
test('orbs and mines travel directly through their aim points from every lane', () => {
  const rng = seeded(7),
    lanes = new Set();
  for (const score of [0, 10, 30])
    for (const mine of [false, true]) {
      for (let i = 0; i < 100; i++) {
        const p = plan(0, score, [], -1, 0.42, rng, mine);
        const g = gate(p.lane),
          pos = {};
        lanes.add(p.lane);
        const duration = p.arrival - p.start;
        const distance = Math.hypot(p.x - g.x, p.y - g.y, p.z - g.z);
        const speed = distance / duration;
        if (mine) {
          assert.ok(Math.abs(speed - tier(score).mineSpeed) < 1e-6);
          assert.ok(duration > 1.85 && duration < 2.55);
        } else {
          assert.ok(speed <= tune.maxOrbSpeed + 1e-6);
          assert.ok(duration >= 0.899 && duration < 1.25);
        }
        samplePath(pos, p, 0);
        assert.deepEqual(pos, g);
        samplePath(pos, p, 0.5);
        const side = Math.hypot(
          pos.x - (g.x + p.x) / 2,
          pos.z - (g.z + p.z) / 2,
        );
        assert.ok(side < 1e-6);
        assert.ok(Math.abs(pos.y - (g.y + p.y) / 2) < 1e-6);
        samplePath(pos, p, 1);
        assert.ok(Math.hypot(pos.x - p.x, pos.y - p.y, pos.z - p.z) < 1e-6);
        samplePath(pos, p, (p.end - p.start) / duration);
        assert.ok(
          Math.abs(Math.hypot(pos.x - p.x, pos.y - p.y, pos.z - p.z) - 0.32) <
            1e-6,
        );
      }
    }
  assert.equal(lanes.size, 5);
});
test('a moving portal releases from its actual center and never pulls a shot off course', () => {
  const portals = Array.from({ length: 5 }, (_, i) => ({ position: gate(i) }));
  const rng = seeded(123);
  for (const solo of ['left', 'right'])
    for (let i = 0; i < 100; i++) {
      portals.forEach(({ position }, lane) =>
        placeGate(position, lane, i, true),
      );
      const p = plan(i, 30, [], -1, 0.4, rng, false, portals, solo);
      const current = portals[p.lane].position;
      const origin = { ...current };
      assert.deepEqual(p.from, origin);
      assert.ok(Math.abs(p.x - (solo === 'left' ? -0.07 : 0.07)) < 0.137);
      placeGate(current, p.lane, i + 1, true);
      assert.notDeepEqual(current, origin);
      const mid = {};
      samplePath(mid, p, 0.5);
      for (const axis of ['x', 'y', 'z'])
        assert.ok(Math.abs(mid[axis] - (origin[axis] + p[axis]) / 2) < 1e-6);
    }
});
test('planner rejects too-early, unreachable, obscured and extreme repeats', () => {
  const p = plan(0, 30, [], -1, 0.42, seeded(1), false);
  for (const bad of [
    { arrival: 0.1 },
    { x: 0.45 },
    { z: 0.1 },
    { y: -0.6 },
    { z: -0.65 },
  ])
    assert.ok(!fair({ ...p, ...bad }, [], 30, -1));
  assert.ok(!fair({ ...p, lane: 0 }, [], 30, 4));
  assert.ok(!fair(p, [{ ...p, lane: 4, arrival: p.arrival + 0.25 }], 30, -1));
  assert.ok(!fair(p, [{ ...p, mine: true, arrival: p.arrival - 2 }], 30, -1));
});
test('at most one mine and never above tier capacity, including reservations', () => {
  const rng = seeded(42),
    m = plan(0, 30, [], -1, 0.42, rng, true);
  assert.equal(plan(3, 30, [m], 1, 0.42, rng, true), undefined);
  for (const n of [0, 10, 30])
    assert.equal(
      plan(5, n, Array(tier(n).limit).fill(m), 1, 0.42, rng, false),
      undefined,
    );
});
test('fixed seed reproduces a long validated schedule with mixed and triple overlaps', () => {
  function series() {
    const rng = seeded(42),
      out = [];
    let prev = -1,
      active = [],
      peak = 0,
      mixed = false;
    for (let t = 0; t < 250; t += tier(30).interval) {
      active = active.filter((p) => p.end > t);
      const p = plan(t, 30, active, prev, 0.42, rng);
      if (!p) continue;
      assert.ok(fair(p, active, 30, prev));
      prev = p.lane;
      assert.ok(p.end > p.arrival);
      active.push(p);
      peak = Math.max(peak, active.length);
      assert.ok(active.filter((q) => q.mine).length <= 1);
      if (active.some((q) => q.mine) && active.some((q) => !q.mine))
        mixed = true;
      out.push(p);
    }
    assert.equal(peak, 3);
    assert.ok(mixed);
    return out;
  }
  assert.deepEqual(series(), series());
});
test('sweep catches a fast crossing and rejects passive, retreating and off-axis contact', () => {
  const p = (z, x = 0) => ({ x, y: 0, z }),
    a = p(-0.5),
    b = p(-0.42);
  assert.ok(sweep(a, b, p(-0.1), p(-0.8), 0.15));
  assert.ok(strikes(a, b, p(-0.1), p(-0.8), p(-2)));
  assert.ok(!strikes(a, b, b, b, p(0)));
  assert.ok(!strikes(a, b, p(-0.6), p(-0.1), p(2)));
  assert.ok(!strikes(a, b, p(-0.1, 0.3), p(-0.8, 0.3), p(-2)));
});
test('the 25 cm orb counts a moving glove at its edge', () => {
  const orb = { x: 0, y: 0, z: -0.42 };
  const punchesAt = (x) =>
    strikes(
      orb,
      orb,
      { x, y: 0, z: -0.2 },
      { x, y: 0, z: -0.6 },
      { x: 0, y: 0, z: -2 },
    );
  assert.equal(tune.orb * 2, 0.25);
  assert.equal(punchesAt(0.2), true);
  assert.equal(punchesAt(0.21), false);
});
test('best persists, never decreases, tolerates corruption and unavailable storage', () => {
  let value = 'invalid';
  const db = {
    getItem: () => value,
    setItem: (k, v) => {
      assert.equal(k, 'portal-punch.best.v1');
      value = v;
    },
  };
  assert.equal(best(4, db), 4);
  assert.equal(best(2, db), 4);
  assert.equal(best(7, db), 7);
  assert.equal(value, '7');
  assert.equal(
    best(6, {
      getItem() {
        throw Error();
      },
    }),
    6,
  );
});
test('calibrate, practice, count, play, pause, resume, end, replay and exit', () => {
  let state = 'READY';
  for (const [event, expected] of [
    ['go', 'READY'],
    ['enter', 'CALIBRATING'],
    ['strike', 'PRACTICE_ORB'],
    ['practice-complete', 'PRACTICE_MINE'],
    ['practice-complete', 'COUNTDOWN'],
    ['go', 'PLAYING'],
    ['loss', 'PAUSED'],
    ['end', 'PAUSED'],
    ['recover', 'PLAYING'],
    ['end', 'GAME_OVER'],
    ['finish', 'RESULTS'],
    ['again', 'CALIBRATING'],
    ['exit', 'READY'],
  ]) {
    state = nextPhase(state, event, 'PLAYING');
    assert.equal(state, expected);
  }
});

test('practice runs in order, resumes the interrupted step, and uses slower center lanes', () => {
  for (const phase of ['PRACTICE_ORB', 'PRACTICE_MINE']) {
    assert.equal(nextPhase(phase, 'loss'), 'PAUSED');
    assert.equal(nextPhase('PAUSED', 'recover', phase), phase);
    assert.equal(nextPhase(phase, 'go'), phase);
    assert.equal(nextPhase(phase, 'end'), phase);
  }
  const origin = gate(2);
  const orb = planPractice(0, false, 0.43, origin);
  const mine = planPractice(0, true, 0.43, origin);
  for (const launch of [orb, mine]) {
    assert.equal(launch.lane, 2);
    assert.equal(launch.x, 0);
    assert.deepEqual(launch.from, origin);
    assert.ok(launch.end > launch.arrival);
  }
  assert.equal(orb.z, -0.43);
  assert.equal(mine.z, 0);
  assert.ok(orb.arrival - orb.start > orbSeconds(0));
  const mineDistance = Math.hypot(origin.x, origin.y - mine.y, origin.z);
  assert.ok(mine.arrival - mine.start > mineDistance / tier(0).mineSpeed);
});
