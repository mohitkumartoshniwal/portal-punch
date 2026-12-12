import {
  call as callRuntime,
  wait,
  shot as screenshot,
  close,
} from './mcp.mjs';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const results = [];
const findEntityIndex = async (name) =>
  (await callRuntime('ecs_find_entities', { namePattern: name })).entities.find(
    (e) => e.name === name,
  ).entityIndex;
try {
  const session = () => callRuntime('xr_get_session_status');
  const initial = await session();
  assert.equal(initial.runtimeKind, 'emulated');
  if (initial.sessionActive) {
    await callRuntime('xr_end_session');
    await wait(700);
  }
  const startTime = Date.now();
  const root = await findEntityIndex('Portal Punch'),
    panel = await findEntityIndex('board');
  const device = 'controller-right';
  const moveDevice = (x, y, z, d = 0, dev = device, extra = {}) =>
    callRuntime(d ? 'xr_animate_to' : 'xr_set_transform', {
      device: dev,
      position: { x, y, z },
      ...(d ? { duration: d } : {}),
      ...extra,
    });
  const set = (field, value, componentId = 'PunchDebug') =>
    callRuntime('ecs_set_component', {
      entityIndex: root,
      componentId,
      field,
      value,
    });
  const setDebugCommand = (value) => set('command', value);
  const readRun = async () =>
    (
      await callRuntime('ecs_query_entity', { entityIndex: root })
    ).components.find((q) => q.componentId === 'Run').values;

  const element = async (id) =>
    (
      await callRuntime('ui_inspect', {
        entityIndex: panel,
        selector: '#' + id,
      })
    ).elements[0];
  // Screenshot encoding can take longer than a beat on software-rendered hosts.
  async function captureFrame(label, verify) {
    await callRuntime('ecs_pause');
    try {
      if (verify) await verify();
      await screenshot(label);
    } finally {
      await callRuntime('ecs_resume');
    }
  }
  const targets = (
    await callRuntime('ecs_find_entities', { namePattern: 'Flight' })
  ).entities;
  const readTarget = async (id) => {
    const r = (await callRuntime('ecs_query_entity', { entityIndex: id }))
      .components;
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
      await wait(35);
    }
    throw Error('Timeout ' + cond.toString());
  }
  const waitForFlight = async (mine, z, knownTarget) => {
    const target =
      knownTarget ??
      (await until(async () => {
        for (const e of targets) {
          const t = await readTarget(e.entityIndex);
          if (t.mine === mine && t.stage !== 'idle') return e.entityIndex;
        }
      }));
    const q = await until(async () => {
      const t = await readTarget(target);
      return t.stage === 'flying' && t.p[2] > z ? t : null;
    });
    results.push({ flight: q });
    return target;
  };
  async function restart(seed = 1000) {
    await set('seed', seed);
    await setDebugCommand('restart');
    await until(async () => {
      const t = await readRun();
      return t.phase === 'PLAYING' && !t.active;
    });
  }

  const waitForPhase = async (name, limit = 8000) =>
    until(async () => (await readRun()).phase === name, limit);
  const recordState = async (label) => {
    const state = await readRun();
    console.log(label, state.phase, state.score, state.streak);
    results.push({ label, ...state });
    return state;
  };
  const clickMenu = async (id, x, y = 1.373, dev = device) => {
    await callRuntime('xr_look_at', {
      device: dev,
      target: { x, y, z: -1.13 },
    });
    await until(async () => (await element(id)).state.hovered, 2500);
    await callRuntime('xr_select', { device: dev, duration: 0.2 });
    await wait(220);
  };
  await set('seed', 1000);
  await callRuntime('xr_accept_session');
  await waitForPhase('CALIBRATING');
  assert.equal((await session()).sessionMode, 'immersive-vr');
  await callRuntime('xr_set_input_mode', { mode: 'controller' });
  await moveDevice(-0.245, 1.39, -0.4, 0, 'controller-left');
  await moveDevice(0.245, 1.39, -0.4);
  await wait(250);
  assert.match((await element('title')).text, /Punch the orb to begin/);
  await recordState('Controller calibration');
  await screenshot('calibration');
  await moveDevice(0.04, 1.4, -0.16);
  await wait(250);
  await moveDevice(0, 1.4, -0.55, 0.17);
  assert.equal((await recordState('Calibration strike')).phase, 'PRACTICE_ORB');
  await moveDevice(0.04, 1.4, -0.155);
  await captureFrame('practice-orb', async () => {
    assert.equal((await element('title')).text, 'Practice 1 of 2');
  });
  await waitForPhase('PRACTICE_MINE');
  assert.equal((await readRun()).misses, 0);
  await captureFrame('practice-mine', async () => {
    assert.equal((await element('title')).text, 'Practice 2 of 2');
  });
  await moveDevice(0.35, 1.6, 0, 0.18, 'headset');
  await until(async () => (await readRun()).practiceOutcome === 'dodge');
  await waitForPhase('COUNTDOWN');
  await moveDevice(0, 1.6, 0, 0.18, 'headset');
  await captureFrame('countdown', async () => {
    const state = await recordState('Countdown after practice');
    assert.equal(state.phase, 'COUNTDOWN');
    assert.equal(state.score, 0);
    assert.equal(state.misses, 0);
    assert.equal(state.reason, '');
    const digit = await element('countdown');
    assert.equal(digit.state.displayed, true);
    assert.match(digit.text, /^[321]$/);
    assert.equal((await element('box')).state.displayed, false);
  });
  await moveDevice(0.04, 1.4, -0.155);
  await waitForPhase('PLAYING');
  assert.equal((await element('countdown')).state.displayed, false);
  assert.equal((await element('box')).state.displayed, true);
  const green = await waitForFlight(false, -1.7);
  await captureFrame('green');
  await waitForFlight(false, -1.04, green);
  await moveDevice(0.04, 1.4, -0.59, 0.16);
  await until(async () => (await readRun()).score === 1, 1500);
  const hit = await recordState('Controller hit');
  assert.equal(hit.streak, 0);
  await captureFrame('hit');
  await moveDevice(0.24, 1.38, -0.4);
  await until(async () => (await readRun()).streak === 1);
  await recordState('First valid miss');
  await waitForPhase('RESULTS', 23000);
  const five = await recordState('Five misses');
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
  await screenshot('results');
  await moveDevice(0.63, 1.6, 0, 0, 'headset');
  await clickMenu('center', 0);
  const origin = async () =>
    (
      await callRuntime('ecs_query_entity', { entityIndex: root })
    ).components.find((q) => q.componentId === 'Transform').values.position;
  assert.ok(Math.abs((await origin())[0] - 0.63) < 0.002);
  await recordState('Recenter');
  await moveDevice(0.08, 1.6, 0, 0.18, 'headset');
  await clickMenu('again', 0.63 - 0.18);
  await waitForPhase('CALIBRATING');
  assert.ok(Math.abs((await origin())[0] - 0.08) < 0.002);
  assert.equal((await recordState('Replay')).score, 0);
  await callRuntime('xr_set_input_mode', { mode: 'hand' });
  await wait(1750);
  await waitForPhase('CALIBRATING');
  const wrist = {
    orientation: { fingers: 'forward', thumb: 'up' },
    anchor: 'wrist',
  };
  await moveDevice(-0.18, 1.4, -0.34, 0, 'hand-left', wrist);
  await moveDevice(0.32, 1.4, -0.34, 0, 'hand-right', wrist);
  await wait(300);
  await screenshot('hands');
  await moveDevice(0.11, 1.4, -0.12, 0, 'hand-right', wrist);
  await wait(300);
  await moveDevice(0.08, 1.4, -0.46, 0.16, 'hand-right', wrist);
  await waitForPhase('PRACTICE_ORB');
  await recordState('Open hand strike');
  await screenshot('hand-punch');
  await waitForPhase('PLAYING', 14000);
  await until(async () => (await readRun()).active === 1);
  await callRuntime('xr_set_connected', {
    device: 'hand-left',
    connected: false,
  });
  await waitForPhase('PAUSED');
  assert.equal((await recordState('Lost hand')).active, 0);
  await callRuntime('xr_set_connected', {
    device: 'hand-left',
    connected: true,
  });
  await waitForPhase('PLAYING');
  assert.equal((await recordState('Recovered')).misses, 0);
  await callRuntime('xr_set_input_mode', { mode: 'controller' });
  await wait(1650);
  await waitForPhase('PLAYING');
  await setDebugCommand('interrupt');
  await waitForPhase('PAUSED');
  await waitForPhase('PLAYING');
  assert.equal((await recordState('Interrupt and resume')).streak, 0);
  await restart(42);
  await setDebugCommand('mine');
  await set('streak', 2, 'Run');
  const id = await waitForFlight(true, -2.1);
  await captureFrame('danger');
  await moveDevice(0.35, 1.6, 0, 0.17, 'headset');
  await until(
    async () =>
      !(await readTarget(id)).mine || (await readTarget(id)).stage === 'idle',
  );
  const dodge = await recordState('Dodge');
  assert.equal(dodge.phase, 'PLAYING');
  assert.equal(dodge.streak, 2);
  assert.equal(dodge.score, 0);
  await moveDevice(0.08, 1.6, 0, 0.22, 'headset');
  await restart(1000);
  await set('score', 30, 'Run');
  await setDebugCommand('green');
  // Trigger the second launch as soon as the first clears its portal.
  await waitForFlight(false, -4.4);
  await setDebugCommand('mine');
  await until(async () => (await readRun()).active >= 2);
  await recordState('High tier, score set to 30');
  await waitForFlight(true, -4.4);
  await captureFrame('mixed', async () => {
    const flights = await Promise.all(
      targets.map((e) => readTarget(e.entityIndex)),
    );
    assert.ok(flights.some((q) => !q.mine && q.stage === 'flying'));
    assert.equal(
      flights.filter((q) => q.mine && q.stage === 'flying').length,
      1,
    );
    results.push({ mixed: flights });
  });
  await waitForPhase('RESULTS');
  const end = await recordState('Mine contact');
  assert.equal(end.reason, 'Danger mine contact');
  assert.ok(end.best >= end.score);
  await screenshot('mine-results');
  await clickMenu('exit', 0.34);
  await waitForPhase('READY');
  assert.equal((await session()).sessionActive, false);
  await recordState('Exit VR');
  await callRuntime('xr_accept_session');
  await waitForPhase('CALIBRATING');
  assert.equal((await recordState('Reentered')).score, 0);
  assert.equal(
    (await callRuntime('ecs_find_entities', { namePattern: 'Flight' })).total,
    3,
  );
  await callRuntime('xr_end_session');
  await waitForPhase('READY');
  const logs = await callRuntime('browser_get_console_logs', { count: 60 });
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
