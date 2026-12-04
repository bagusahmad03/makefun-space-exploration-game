// Keyboard and mouse for Deepfield Surveyor: A/D or arrows turn the ship,
// W thrusts, S brakes, E or Space scans; holding the mouse flies toward the
// pointer. Enter confirms, P or Escape pauses. The loop reads one control
// object per step, so input never reaches into the world directly.
import { VIEW } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const TURN_LEFT = ['ArrowLeft', 'KeyA'];
const TURN_RIGHT = ['ArrowRight', 'KeyD'];
const THRUST_KEYS = ['ArrowUp', 'KeyW'];
const BRAKE_KEYS = ['ArrowDown', 'KeyS'];
const SCAN_KEYS = ['KeyE', 'Space'];

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let pointerDown = false;
  let pointerX = VIEW.width / 2;
  let pointerY = VIEW.height / 2;
  let pointerPressed = false;

  function anyHeld(codes) {
    return codes.some((code) => held.has(code));
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'Enter' || event.code === 'Space') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => {
    held.clear();
    pointerDown = false;
  });

  function setPointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointerX = ((event.clientX - rect.left) / rect.width) * VIEW.width;
    pointerY = ((event.clientY - rect.top) / rect.height) * VIEW.height;
  }
  canvas.addEventListener('pointerdown', (event) => {
    setPointer(event);
    pointerDown = true;
    pointerPressed = true;
    actions |= ACTION_CONFIRM;
  });
  canvas.addEventListener('pointermove', setPointer);
  canvas.addEventListener('pointerup', () => {
    pointerDown = false;
  });
  canvas.addEventListener('pointerleave', () => {
    pointerDown = false;
  });

  return {
    /** The ship controls for one simulation step. */
    control() {
      return {
        turn: (anyHeld(TURN_RIGHT) ? 1 : 0) - (anyHeld(TURN_LEFT) ? 1 : 0),
        thrust: anyHeld(THRUST_KEYS),
        brake: anyHeld(BRAKE_KEYS),
        scan: anyHeld(SCAN_KEYS),
        pointerDown,
        pointerX,
        pointerY,
      };
    },
    /** One-shot actions (confirm / pause) since the last call. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** True once per fresh pointer press; used for click-to-scan. */
    takePointerPress() {
      const pressed = pointerPressed;
      pointerPressed = false;
      return pressed;
    },
  };
}
