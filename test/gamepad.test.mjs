import test from 'node:test';
import assert from 'node:assert/strict';
import { applyDeadzone, mapStandardGamepad } from '../src/explore/gamepad.js';

function pad({ axes = [0, 0, 0, 0], buttons = [] } = {}) {
  const filled = Array.from({ length: 8 }, (_, i) => buttons[i] || { pressed: false, value: 0 });
  return { mapping: 'standard', axes, buttons: filled };
}

test('deadzone zeros small stick noise and rescales past the threshold', () => {
  assert.equal(applyDeadzone(0.1, 0.18), 0);
  assert.ok(applyDeadzone(0.59, 0.18) > 0.4);
  assert.equal(applyDeadzone(-1, 0.18), -1);
});

test('standard mapping axes and buttons past the deadzone produce actions', () => {
  const mapped = mapStandardGamepad(
    pad({
      axes: [0.8, -0.7, -0.6, 0.5],
      buttons: [
        { pressed: true, value: 1 },
        { pressed: false, value: 0 },
        { pressed: true, value: 1 },
        { pressed: false, value: 0 },
        { pressed: false, value: 0 },
        { pressed: true, value: 1 },
        { pressed: false, value: 0.9 },
        { pressed: false, value: 0.85 },
      ],
    })
  );

  assert.ok(mapped.moveX > 0.5);
  assert.ok(mapped.moveY > 0.5);
  assert.ok(mapped.lookX < -0.4);
  assert.ok(mapped.lookY > 0.3);
  assert.ok(mapped.descend > 0.8);
  assert.ok(mapped.climb > 0.8);
  assert.equal(mapped.speed, true);
  assert.equal(mapped.modeSwitch, true);
  assert.equal(mapped.layerToggle, true);
});

test('axes and triggers inside the deadzone stay idle', () => {
  const mapped = mapStandardGamepad(
    pad({
      axes: [0.05, -0.04, 0.02, 0.01],
      buttons: [
        { pressed: false, value: 0 },
        { pressed: false, value: 0 },
        { pressed: false, value: 0 },
        { pressed: false, value: 0 },
        { pressed: false, value: 0 },
        { pressed: false, value: 0 },
        { pressed: false, value: 0.05 },
        { pressed: false, value: 0.04 },
      ],
    })
  );
  assert.equal(mapped.moveX, 0);
  assert.equal(mapped.moveY, 0);
  assert.equal(mapped.lookX, 0);
  assert.equal(mapped.lookY, 0);
  assert.equal(mapped.climb, 0);
  assert.equal(mapped.descend, 0);
  assert.equal(mapped.speed, false);
  assert.equal(mapped.modeSwitch, false);
  assert.equal(mapped.layerToggle, false);
});
