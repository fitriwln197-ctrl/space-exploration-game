// One input manager for keyboard, mouse and touch. Raw events become game
// actions (thrust, turn, brake, scan, confirm, pause, mute) plus the pointer
// position for steering, and the on-canvas buttons (SCAN, MUTE) for tap/click.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;
export const ACTION_MUTE = 8;

/**
 * `buttons` is a list of { id, x, y, w, h } rectangles in logical coordinates;
 * a pointer press inside one fires its action instead of steering.
 */
export function createInput(canvas, buttons) {
  const keys = new Set();
  let actions = 0;
  let pointer = { x: 0, y: 0, down: false, active: false };
  let queuedScan = false;

  function pressButton(x, y) {
    for (const button of buttons) {
      if (x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h) {
        if (button.id === 'scan') queuedScan = true;
        else if (button.id === 'mute') actions |= ACTION_MUTE;
        return true;
      }
    }
    return false;
  }

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  function onKeyDown(event) {
    const code = event.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(code);
    if (code === 'Space' || code === 'Enter') actions |= ACTION_CONFIRM;
    if (code === 'KeyE' || code === 'Space') queuedScan = true;
    if (code === 'KeyP' || code === 'Escape') actions |= ACTION_PAUSE;
    if (code === 'KeyM') actions |= ACTION_MUTE;
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onPointerDown(event) {
    const point = toLogical(event);
    pointer = { ...point, down: true, active: true };
    pressButton(point.x, point.y);
    event.preventDefault();
  }

  function onPointerMove(event) {
    const point = toLogical(event);
    pointer = { ...point, down: pointer.down, active: true };
  }

  function onPointerUp() {
    pointer.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** -1 left, 0 none, 1 right, from keys or from the pointer side. */
    turn() {
      let turn = 0;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) turn -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) turn += 1;
      return turn;
    },
    thrustKey() {
      return keys.has('ArrowUp') || keys.has('KeyW');
    },
    brakeKey() {
      return keys.has('ArrowDown') || keys.has('KeyS');
    },
    /** The pointer's logical position, or null when it never moved. */
    pointer() {
      return pointer.active ? pointer : null;
    },
    pointerDown() {
      return pointer.down;
    },
    takeActions() {
      const taken = actions | (queuedScan ? ACTION_SCAN : 0);
      actions = 0;
      queuedScan = false;
      return taken;
    },
  };
}
