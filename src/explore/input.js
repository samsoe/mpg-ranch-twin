import { applyDeadzone, mapStandardGamepad } from './gamepad.js';

const KEY_MOVE = {
  KeyW: [0, 1],
  KeyS: [0, -1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

function emptyActions() {
  return {
    moveX: 0,
    moveY: 0,
    lookX: 0,
    lookY: 0,
    climb: 0,
    descend: 0,
    speed: false,
    modeSwitch: false,
    layerToggle: false,
  };
}

function clampStick(x, y) {
  const mag = Math.hypot(x, y);
  if (mag <= 1) return { x, y };
  return { x: x / mag, y: y / mag };
}

export function createInputLayer(target, { lookSensitivity = 0.0022 } = {}) {
  const keys = new Set();
  const mouse = { dx: 0, dy: 0, looking: false };
  const touch = {
    moveX: 0,
    moveY: 0,
    lookX: 0,
    lookY: 0,
    stickId: null,
    lookId: null,
    stickOrigin: { x: 0, y: 0 },
    lookLast: { x: 0, y: 0 },
  };
  let prevMode = false;
  let prevLayer = false;
  const actions = emptyActions();

  function onKeyDown(event) {
    keys.add(event.code);
    if (['Space', 'Tab'].includes(event.code)) event.preventDefault();
  }
  function onKeyUp(event) {
    keys.delete(event.code);
  }
  function onMouseMove(event) {
    const locked = document.pointerLockElement === target;
    const dragging = mouse.looking && (event.buttons & 1) === 1;
    if (!locked && !dragging) return;
    mouse.dx += event.movementX || 0;
    mouse.dy += event.movementY || 0;
  }
  function onMouseDown(event) {
    if (event.button !== 0) return;
    mouse.looking = true;
    if (target.requestPointerLock) target.requestPointerLock();
  }
  function onMouseUp() {
    mouse.looking = false;
    mouse.dx = 0;
    mouse.dy = 0;
  }
  function onBlur() {
    keys.clear();
    mouse.looking = false;
    mouse.dx = 0;
    mouse.dy = 0;
  }
  function onTouchStart(event) {
    for (const t of event.changedTouches) {
      const left = t.clientX < window.innerWidth * 0.45;
      if (left && touch.stickId === null) {
        touch.stickId = t.identifier;
        touch.stickOrigin = { x: t.clientX, y: t.clientY };
        touch.moveX = 0;
        touch.moveY = 0;
      } else if (touch.lookId === null) {
        touch.lookId = t.identifier;
        touch.lookLast = { x: t.clientX, y: t.clientY };
      }
    }
  }
  function onTouchMove(event) {
    for (const t of event.changedTouches) {
      if (t.identifier === touch.stickId) {
        const dx = (t.clientX - touch.stickOrigin.x) / 56;
        const dy = (t.clientY - touch.stickOrigin.y) / 56;
        const stick = clampStick(dx, dy);
        touch.moveX = applyDeadzone(stick.x, 0.12);
        touch.moveY = applyDeadzone(-stick.y, 0.12);
      } else if (t.identifier === touch.lookId) {
        touch.lookX += t.clientX - touch.lookLast.x;
        touch.lookY += t.clientY - touch.lookLast.y;
        touch.lookLast = { x: t.clientX, y: t.clientY };
      }
    }
    event.preventDefault();
  }
  function onTouchEnd(event) {
    for (const t of event.changedTouches) {
      if (t.identifier === touch.stickId) {
        touch.stickId = null;
        touch.moveX = 0;
        touch.moveY = 0;
      }
      if (t.identifier === touch.lookId) {
        touch.lookId = null;
      }
    }
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  target.addEventListener('mousemove', onMouseMove);
  target.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('blur', onBlur);
  target.addEventListener('touchstart', onTouchStart, { passive: true });
  target.addEventListener('touchmove', onTouchMove, { passive: false });
  target.addEventListener('touchend', onTouchEnd);
  target.addEventListener('touchcancel', onTouchEnd);

  function readGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const pad of pads) {
      if (pad && (pad.mapping === 'standard' || pad.mapping === '')) {
        return mapStandardGamepad(pad);
      }
    }
    return null;
  }

  return {
    sample() {
      const next = emptyActions();
      for (const code of keys) {
        const move = KEY_MOVE[code];
        if (move) {
          next.moveX += move[0];
          next.moveY += move[1];
        }
      }
      if (keys.has('Space') || keys.has('KeyE')) next.climb = 1;
      if (keys.has('ControlLeft') || keys.has('KeyQ') || keys.has('KeyC')) next.descend = 1;
      next.speed = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const modeHeld = keys.has('KeyF') || keys.has('Tab');
      const layerHeld = keys.has('KeyL');
      next.modeSwitch = modeHeld && !prevMode;
      next.layerToggle = layerHeld && !prevLayer;
      prevMode = modeHeld;
      prevLayer = layerHeld;

      next.lookX += mouse.dx * lookSensitivity * 60;
      next.lookY += mouse.dy * lookSensitivity * 60;
      mouse.dx = 0;
      mouse.dy = 0;

      next.moveX += touch.moveX;
      next.moveY += touch.moveY;
      next.lookX += touch.lookX * lookSensitivity * 40;
      next.lookY += touch.lookY * lookSensitivity * 40;
      touch.lookX = 0;
      touch.lookY = 0;

      const pad = readGamepad();
      if (pad) {
        next.moveX += pad.moveX;
        next.moveY += pad.moveY;
        next.lookX += pad.lookX;
        next.lookY += pad.lookY;
        next.climb = Math.max(next.climb, pad.climb);
        next.descend = Math.max(next.descend, pad.descend);
        next.speed = next.speed || pad.speed;
        if (pad.modeSwitch && !prevMode) next.modeSwitch = true;
        if (pad.layerToggle && !prevLayer) next.layerToggle = true;
        prevMode = prevMode || pad.modeSwitch;
        prevLayer = prevLayer || pad.layerToggle;
      }

      const move = clampStick(next.moveX, next.moveY);
      next.moveX = move.x;
      next.moveY = move.y;
      Object.assign(actions, next);
      return actions;
    },
    reset() {
      keys.clear();
      mouse.looking = false;
      mouse.dx = 0;
      mouse.dy = 0;
      touch.stickId = null;
      touch.lookId = null;
      touch.moveX = 0;
      touch.moveY = 0;
      touch.lookX = 0;
      touch.lookY = 0;
    },
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      target.removeEventListener('mousemove', onMouseMove);
      target.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      target.removeEventListener('touchstart', onTouchStart);
      target.removeEventListener('touchmove', onTouchMove);
      target.removeEventListener('touchend', onTouchEnd);
      target.removeEventListener('touchcancel', onTouchEnd);
    },
  };
}

export function smoothTowards(current, target, dt, rate = 8) {
  const t = 1 - Math.exp(-rate * dt);
  return current + (target - current) * t;
}
