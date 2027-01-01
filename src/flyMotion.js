import { mapStandardGamepad } from './explore/gamepad.js';

export const STOP_SPEED_MPS = 0.05;

export function actionsAreIdle(actions) {
  return (
    !actions.moveX &&
    !actions.moveY &&
    !actions.lookX &&
    !actions.lookY &&
    !actions.climb &&
    !actions.descend
  );
}

export function velocityIsStopped(velocity) {
  return (
    Math.abs(velocity.vx) < STOP_SPEED_MPS &&
    Math.abs(velocity.vy) < STOP_SPEED_MPS &&
    Math.abs(velocity.vz) < STOP_SPEED_MPS
  );
}

export function shouldMoveCamera(actions, velocity) {
  return !actionsAreIdle(actions) || !velocityIsStopped(velocity);
}

export function restingGamepadActions(axes = [0.1, 0.1, 0.1, 0.1]) {
  return mapStandardGamepad({
    mapping: 'standard',
    axes,
    buttons: Array.from({ length: 8 }, () => ({ pressed: false, value: 0 })),
  });
}
