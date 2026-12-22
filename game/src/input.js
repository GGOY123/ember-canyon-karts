// Keyboard and mouse input. Keys are tracked as a set; the game polls
// a plain input object each frame. Clicking uses the held item, and
// holding the mouse on the left/right half steers toward that side.

export function createInput(canvas, hooks) {
  const keys = new Set();
  const mouse = { down: false, x: 0, y: 0 };
  const down = (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) hooks.onKey?.(e.code);
    keys.add(e.code);
  };
  const up = (e) => keys.delete(e.code);
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  canvas.addEventListener('pointerdown', (e) => {
    mouse.down = true; mouse.x = e.clientX; mouse.y = e.clientY;
    hooks.onClick?.(e.clientX / window.innerWidth, e.clientY / window.innerHeight);
  });
  window.addEventListener('pointerup', () => { mouse.down = false; });
  canvas.addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });

  const held = (...codes) => codes.some((c) => keys.has(c));
  return {
    poll() {
      let steer = (held('KeyD', 'ArrowRight') ? 1 : 0) - (held('KeyA', 'ArrowLeft') ? 1 : 0);
      if (mouse.down && steer === 0) {
        const frac = mouse.x / window.innerWidth;
        if (frac < 0.38) steer = -0.85;
        else if (frac > 0.62) steer = 0.85;
      }
      return {
        throttle: held('KeyW', 'ArrowUp') ? 1 : 0,
        brake: held('KeyS', 'ArrowDown') ? 1 : 0,
        steer,
        drift: held('ShiftLeft', 'ShiftRight', 'KeyK'),
        item: held('Space', 'KeyJ'),
      };
    },
    clear() { keys.clear(); mouse.down = false; },
  };
}
