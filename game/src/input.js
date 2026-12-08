// Meadowlight Cup — keyboard and mouse input.
// One job: turn keys and clicks into one small controls object per frame,
// with edge-triggered actions (shoot, pass, switch) reported once.
const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  let click = null;

  const onKeyDown = (e) => {
    if (e.code === 'Tab') e.preventDefault();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    held.add(e.code);
  };
  const onKeyUp = (e) => held.delete(e.code);
  const onBlur = () => { held.clear(); pressed.clear(); };
  const onClick = (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    click = { x, y };
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('click', onClick);

  // Read this frame's controls, then clear the edge-triggered presses.
  function read() {
    let mx = 0;
    let my = 0;
    for (const code of held) {
      const dir = MOVE_KEYS[code];
      if (dir) { mx += dir[0]; my += dir[1]; }
    }
    const controls = {
      mx,
      my,
      sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
      shoot: pressed.has('Space'),
      pass: pressed.has('KeyX'),
      switch: pressed.has('Tab'),
      enter: pressed.has('Enter'),
      pause: pressed.has('KeyP'),
      restart: pressed.has('KeyR'),
      mute: pressed.has('KeyM'),
      click,
    };
    pressed.clear();
    click = null;
    return controls;
  }

  return { read };
}
