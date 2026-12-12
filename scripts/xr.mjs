import { call as c, wait as w, shot as s, close } from './mcp.mjs';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const results = [];
const index = async (name) =>
  (await c('ecs_find_entities', { namePattern: name })).entities.find(
    (e) => e.name === name,
  ).entityIndex;
try {
  const session = () => c('xr_get_session_status');
  const initial = await session();
  assert.equal(initial.runtimeKind, 'emulated');
  if (initial.sessionActive) {
    await c('xr_end_session');
    await w(700);
  }
  const startTime = Date.now();
  const root = await index('Portal Punch'),
    panel = await index('board');
  const device = 'controller-right';
  const move = (x, y, z, d = 0, dev = device, extra = {}) =>
    c(d ? 'xr_animate_to' : 'xr_set_transform', {
      device: dev,
      position: { x, y, z },
      ...(d ? { duration: d } : {}),
      ...extra,
    });
  const set = (field, value, componentId = 'PunchDebug') =>
    c('ecs_set_component', { entityIndex: root, componentId, field, value });
  const cmd = (value) => set('command', value);
  const run = async () =>
    (await c('ecs_query_entity', { entityIndex: root })).components.find(
      (q) => q.componentId === 'Run',
    ).values;

  const element = async (id) =>
    (await c('ui_inspect', { entityIndex: panel, selector: '#' + id }))
      .elements[0];
  // Screenshot encoding can take longer than a beat on software-rendered hosts.
  async function captureFrame(label, verify) {
    await c('ecs_pause');
    try {
      if (verify) await verify();
      await s(label);
    } finally {
      await c('ecs_resume');
    }
  }
  const targets = (await c('ecs_find_entities', { namePattern: 'Flight' }))
    .entities;
  const sample = async (id) => {
    const r = (await c('ecs_query_entity', { entityIndex: id })).components;
    return {
      ...r.find((q) => q.componentId === 'Target').values,
      p: r[0].values.position,
    };
  };
  async function until(cond, limit = 8000) {
    let start = Date.now();
    while (Date.now() - start < limit) {
      const x = await cond();
      if (x) return x;
      await w(35);
    }
    throw Error('Timeout ' + cond.toString());
  }
  const moving = async (mine, z, knownTarget) => {
    const target =
      knownTarget ??
      (await until(async () => {
        for (const e of targets) {
          const t = await sample(e.entityIndex);
          if (t.mine === mine && t.stage !== 'idle') return e.entityIndex;
        }
      }));
    const q = await until(async () => {
      const t = await sample(target);
      return t.stage === 'flying' && t.p[2] > z ? t : null;
    });
    results.push({ flight: q });
    return target;
  };
  async function restart(seed = 1000) {
    await set('seed', seed);
    await cmd('restart');
    await until(async () => {
      const t = await run();
      return t.phase === 'PLAYING' && !t.active;
    });
  }

  const phase = async (name, limit = 8000) =>
    until(async () => (await run()).phase === name, limit);
  const record = async (label) => {
    const state = await run();
    console.log(label, state.phase, state.score, state.streak);
    results.push({ label, ...state });
    return state;
  };
  const click = async (id, x, y = 1.373, dev = device) => {
    await c('xr_look_at', { device: dev, target: { x, y, z: -1.13 } });
    await until(async () => (await element(id)).state.hovered, 2500);
    await c('xr_select', { device: dev, duration: 0.2 });
    await w(220);
  };
  await set('seed', 1000);
  await c('xr_accept_session');
  await phase('CALIBRATING');
  assert.equal((await session()).sessionMode, 'immersive-vr');
  await c('xr_set_input_mode', { mode: 'controller' });
  await move(-0.245, 1.39, -0.4, 0, 'controller-left');
  await move(0.245, 1.39, -0.4);
  await w(250);
  assert.match((await element('title')).text, /Punch the orb to begin/);
  await record('Controller calibration');
  await s('calibration');
  await move(0.04, 1.4, -0.16);
  await w(250);
  await move(0, 1.4, -0.55, 0.17);
  assert.equal((await record('Calibration strike')).phase, 'PRACTICE_ORB');
  await move(0.04, 1.4, -0.155);
  await captureFrame('practice-orb', async () => {
    assert.equal((await element('title')).text, 'Practice 1 of 2');
  });
  await phase('PRACTICE_MINE');
  assert.equal((await run()).misses, 0);
  await captureFrame('practice-mine', async () => {
    assert.equal((await element('title')).text, 'Practice 2 of 2');
  });
  await move(0.35, 1.6, 0, 0.18, 'headset');
  await until(async () => (await run()).practiceOutcome === 'dodge');
  await phase('COUNTDOWN');
  await move(0, 1.6, 0, 0.18, 'headset');
  await captureFrame('countdown', async () => {
    const state = await record('Countdown after practice');
    assert.equal(state.phase, 'COUNTDOWN');
    assert.equal(state.score, 0);
    assert.equal(state.misses, 0);
    assert.equal(state.reason, '');
    const digit = await element('countdown');
    assert.equal(digit.state.displayed, true);
    assert.match(digit.text, /^[321]$/);
    assert.equal((await element('box')).state.displayed, false);
  });
  await move(0.04, 1.4, -0.155);
  await phase('PLAYING');
  assert.equal((await element('countdown')).state.displayed, false);
  assert.equal((await element('box')).state.displayed, true);
  const green = await moving(false, -1.7);
  await captureFrame('green');
  await moving(false, -1.04, green);
  await move(0.04, 1.4, -0.59, 0.16);
  await until(async () => (await run()).score === 1, 1500);
  const hit = await record('Controller hit');
  assert.equal(hit.streak, 0);
  await captureFrame('hit');
  await move(0.24, 1.38, -0.4);
  await until(async () => (await run()).streak === 1);
  await record('First valid miss');
  await phase('RESULTS', 23000);
  const five = await record('Five misses');
  assert.equal(five.reason, 'Five consecutive misses');
  // A hit clears only the streak. Earlier misses remain in the results.
  assert.equal(five.streak, 5);
  assert.equal(five.misses, hit.misses + 5);
  assert.equal(five.active, 0);
  assert.ok(five.best >= 1);
  assert.equal(
    (await element('stats')).text,
    `Punches 1 / Valid misses ${five.misses}`,
  );
  await s('results');
  await move(0.08, 1.6, 0, 0, 'headset');
  await click('center', 0);
  const origin = async () =>
    (await c('ecs_query_entity', { entityIndex: root })).components.find(
      (q) => q.componentId === 'Transform',
    ).values.position;
  assert.ok(Math.abs((await origin())[0] - 0.08) < 0.002);
  await record('Recenter');
  await click('again', -0.18);
  await phase('CALIBRATING');
  assert.equal((await record('Replay')).score, 0);
  await c('xr_set_input_mode', { mode: 'hand' });
  await w(1750);
  await phase('CALIBRATING');
  const wrist = {
    orientation: { fingers: 'forward', thumb: 'up' },
    anchor: 'wrist',
  };
  await move(-0.18, 1.4, -0.34, 0, 'hand-left', wrist);
  await move(0.32, 1.4, -0.34, 0, 'hand-right', wrist);
  await w(300);
  await s('hands');
  await move(0.11, 1.4, -0.12, 0, 'hand-right', wrist);
  await w(300);
  await move(0.08, 1.4, -0.46, 0.16, 'hand-right', wrist);
  await phase('PRACTICE_ORB');
  await record('Open hand strike');
  await s('hand-punch');
  await phase('PLAYING', 14000);
  await until(async () => (await run()).active === 1);
  await c('xr_set_connected', { device: 'hand-left', connected: false });
  await phase('PAUSED');
  assert.equal((await record('Lost hand')).active, 0);
  await c('xr_set_connected', { device: 'hand-left', connected: true });
  await phase('PLAYING');
  assert.equal((await record('Recovered')).misses, 0);
  await c('xr_set_input_mode', { mode: 'controller' });
  await w(1650);
  await phase('PLAYING');
  await cmd('interrupt');
  await phase('PAUSED');
  await phase('PLAYING');
  assert.equal((await record('Interrupt and resume')).streak, 0);
  await restart(42);
  await cmd('mine');
  await set('streak', 2, 'Run');
  const id = await moving(true, -2.1);
  await captureFrame('danger');
  await move(0.35, 1.6, 0, 0.17, 'headset');
  await until(
    async () => !(await sample(id)).mine || (await sample(id)).stage === 'idle',
  );
  const dodge = await record('Dodge');
  assert.equal(dodge.phase, 'PLAYING');
  assert.equal(dodge.streak, 2);
  assert.equal(dodge.score, 0);
  await move(0.08, 1.6, 0, 0.22, 'headset');
  await restart(1000);
  await set('score', 30, 'Run');
  await cmd('green');
  // Trigger the second launch as soon as the first clears its portal.
  await moving(false, -4.4);
  await cmd('mine');
  await until(async () => (await run()).active >= 2);
  await record('High tier, score set to 30');
  await moving(true, -4.4);
  await captureFrame('mixed', async () => {
    const flights = await Promise.all(
      targets.map((e) => sample(e.entityIndex)),
    );
    assert.ok(flights.some((q) => !q.mine && q.stage === 'flying'));
    assert.equal(
      flights.filter((q) => q.mine && q.stage === 'flying').length,
      1,
    );
    results.push({ mixed: flights });
  });
  await phase('RESULTS');
  const end = await record('Mine contact');
  assert.equal(end.reason, 'Danger mine contact');
  assert.ok(end.best >= end.score);
  await s('mine-results');
  await click('exit', 0.34);
  await phase('READY');
  assert.equal((await session()).sessionActive, false);
  await record('Exit VR');
  await c('xr_accept_session');
  await phase('CALIBRATING');
  assert.equal((await record('Reentered')).score, 0);
  assert.equal(
    (await c('ecs_find_entities', { namePattern: 'Flight' })).total,
    3,
  );
  await c('xr_end_session');
  await phase('READY');
  const logs = await c('browser_get_console_logs', { count: 60 });
  const errors = (Array.isArray(logs) ? logs : logs.logs).filter(
    (msg) => msg.timestamp >= startTime && msg.level === 'error',
  );
  results.push({ errors });
  assert.deepEqual(errors, []);
  console.log('XR scenarios passed');
  writeFileSync('evidence/xr.json', JSON.stringify(results, null, 2));
} finally {
  close();
}
