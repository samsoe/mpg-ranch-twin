import test from 'node:test';
import assert from 'node:assert/strict';
import { mapStandardGamepad } from '../src/explore/gamepad.js';
import {
  actionsAreIdle,
  restingGamepadActions,
  shouldMoveCamera,
  velocityIsStopped,
} from '../src/flyMotion.js';

const stopped = { vx: 0, vy: 0, vz: 0 };

function pad(axes) {
  return {
    mapping: 'standard',
    axes,
    buttons: Array.from({ length: 8 }, () => ({ pressed: false, value: 0 })),
  };
}

test('no input and no leftover speed means the camera stays still', () => {
  const actions = {
    moveX: 0,
    moveY: 0,
    lookX: 0,
    lookY: 0,
    climb: 0,
    descend: 0,
  };
  assert.equal(actionsAreIdle(actions), true);
  assert.equal(velocityIsStopped(stopped), true);
  assert.equal(shouldMoveCamera(actions, stopped), false);
});

test('a gamepad resting at 0.05 to 0.12 on both sticks does not move the camera', () => {
  for (const value of [0.05, 0.08, 0.1, 0.12]) {
    const mapped = mapStandardGamepad(pad([value, -value, value, -value]));
    assert.equal(mapped.moveX, 0);
    assert.equal(mapped.moveY, 0);
    assert.equal(mapped.lookX, 0);
    assert.equal(mapped.lookY, 0);
    assert.equal(shouldMoveCamera(mapped, stopped), false);
  }
  const resting = restingGamepadActions([0.1, 0.1, -0.1, 0.12]);
  assert.equal(shouldMoveCamera(resting, stopped), false);
});

test('a held stick past the deadzone does move the camera', () => {
  const mapped = mapStandardGamepad(pad([0, -0.8, 0, 0]));
  assert.ok(mapped.moveY > 0.5);
  assert.equal(shouldMoveCamera(mapped, stopped), true);
});
