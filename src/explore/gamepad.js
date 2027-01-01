export const DEFAULT_DEADZONE = 0.18;

export function applyDeadzone(value, deadzone = DEFAULT_DEADZONE) {
  const magnitude = Math.abs(value);
  if (magnitude < deadzone) return 0;
  const scaled = (magnitude - deadzone) / (1 - deadzone);
  return Math.sign(value) * Math.min(1, scaled);
}

function buttonValue(button) {
  if (!button) return 0;
  if (typeof button === 'number') return button;
  if (typeof button.value === 'number') return button.value;
  return button.pressed ? 1 : 0;
}

function buttonPressed(button) {
  if (!button) return false;
  if (typeof button === 'number') return button > 0.5;
  return Boolean(button.pressed) || buttonValue(button) > 0.5;
}

/**
 * Map a standard-mapping Gamepad snapshot onto Explore actions.
 * Left stick: move. Right stick: look. Triggers: climb / descend.
 * Buttons: RB speed, A mode switch, X layer toggle.
 */
export function mapStandardGamepad(pad, { deadzone = DEFAULT_DEADZONE } = {}) {
  const axes = pad?.axes || [];
  const buttons = pad?.buttons || [];
  const moveX = applyDeadzone(axes[0] || 0, deadzone);
  const moveY = applyDeadzone(-(axes[1] || 0), deadzone);
  const lookX = applyDeadzone(axes[2] || 0, deadzone);
  const lookY = applyDeadzone(axes[3] || 0, deadzone);
  const descend = buttonValue(buttons[6]);
  const climb = buttonValue(buttons[7]);
  return {
    moveX,
    moveY,
    lookX,
    lookY,
    climb: climb >= deadzone ? climb : 0,
    descend: descend >= deadzone ? descend : 0,
    speed: buttonPressed(buttons[5]),
    modeSwitch: buttonPressed(buttons[0]),
    layerToggle: buttonPressed(buttons[2]),
  };
}
