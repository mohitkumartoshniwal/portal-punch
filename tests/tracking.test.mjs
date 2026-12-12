import test from 'node:test';
import assert from 'node:assert/strict';
import { canPlay, LiveInput } from '../src/game/tracking.ts';

test('either controller can start or resume, but hand tracking needs both wrists', () => {
  const grip = { gripSpace: {} },
    hand = { hand: {} };
  assert.equal(canPlay(grip, undefined), true);
  assert.equal(canPlay(undefined, grip), true);
  assert.equal(canPlay(grip, grip), true);
  assert.equal(canPlay(undefined, undefined), false);
  assert.equal(canPlay(hand, undefined), false);
  assert.equal(canPlay(undefined, hand), false);
  assert.equal(canPlay(hand, hand), true);
});

test('a live controller grip works with a missing or stale primary and an estimated position', () => {
  const input = new LiveInput();
  const controller = { handedness: 'right', gripSpace: {} };
  const hand = { handedness: 'right', hand: new Map([['wrist', {}]]) };
  const pose = { emulatedPosition: true };
  const frame = {
    session: { inputSources: [hand, controller] },
    getJointPose: () => null,
    getPose: () => pose,
  };
  for (const preferred of [undefined, hand, controller]) {
    input.read(frame, {}, 'right', preferred);
    assert.equal(input.pose, pose);
    assert.equal(input.source, controller);
    assert.equal(input.mode, 'controller');
  }
  input.read(frame, {}, 'left', controller);
  assert.equal(input.source, undefined);
  frame.getPose = () => null;
  input.read(frame, {}, 'right', controller);
  assert.equal(input.pose, undefined);
  frame.getJointPose = () => ({ emulatedPosition: false });
  input.read(frame, {}, 'right', controller);
  assert.equal(input.source, hand);
  frame.session.inputSources = [];
  input.read(frame, {}, 'right', hand);
  assert.equal(input.pose, undefined);
  assert.equal(input.source, undefined);
});
