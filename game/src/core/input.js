// Keyboard and mouse, read once a frame. Held keys steer; key presses and clicks are queued as
// one-shot actions so a quick tap between two frames is never lost.

const ACTION_KEYS = {
  KeyW: 'sailUp', ArrowUp: 'sailUp',
  KeyS: 'sailDown', ArrowDown: 'sailDown',
  KeyQ: 'firePort', KeyE: 'fireStarboard',
  Digit1: 'shotRound', Digit2: 'shotChain', Digit3: 'shotGrape',
  KeyF: 'interact', KeyM: 'chart', Tab: 'chart',
  KeyP: 'pause', Escape: 'pause', KeyH: 'help',
  Enter: 'confirm', Space: 'confirm', KeyR: 'restart', KeyC: 'camera',
};

export function createInput(target) {
  const held = new Set();
  let actions = [];
  const mouse = { x: 0, y: 0, nx: 0, ny: 0, down: false, dragX: 0, wheel: 0, moved: false };
  let rightDown = false;
  let lastX = 0;

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (!e.repeat && ACTION_KEYS[e.code]) actions.push(ACTION_KEYS[e.code]);
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());

  target.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.nx = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.ny = -(e.clientY / window.innerHeight) * 2 + 1;
    mouse.moved = true;
    if (rightDown) mouse.dragX += e.clientX - lastX;
    lastX = e.clientX;
  });
  target.addEventListener('mousedown', (e) => {
    lastX = e.clientX;
    if (e.button === 0) {
      mouse.down = true;
      actions.push('click');
    } else if (e.button === 2) rightDown = true;
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouse.down = false;
    if (e.button === 2) rightDown = false;
  });
  target.addEventListener('contextmenu', (e) => e.preventDefault());
  target.addEventListener('wheel', (e) => {
    mouse.wheel += Math.sign(e.deltaY);
    e.preventDefault();
  }, { passive: false });

  return {
    mouse,
    /** -1 (port) .. 1 (starboard) from A/D or the arrow keys. */
    helm() {
      let h = 0;
      if (held.has('KeyA') || held.has('ArrowLeft')) h -= 1;
      if (held.has('KeyD') || held.has('ArrowRight')) h += 1;
      return h;
    },
    /** The one-shot actions since the last call. */
    takeActions() {
      const list = actions;
      actions = [];
      return list;
    },
    takeCamera() {
      const out = { drag: mouse.dragX, wheel: mouse.wheel };
      mouse.dragX = 0;
      mouse.wheel = 0;
      return out;
    },
  };
}
