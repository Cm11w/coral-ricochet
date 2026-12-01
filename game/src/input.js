// Keyboard and mouse state, read once per simulation step. Movement answers
// in the same frame the key lands: main.js polls this object every step and
// never waits for a render tick to apply it.

export function createInput(canvas, fieldWidth, fieldHeight) {
  const keys = new Set();
  const pressed = new Set();
  const input = {
    moveX: 0,
    moveY: 0,
    aimX: fieldWidth / 2,
    aimY: fieldHeight / 2 - 120,
    firing: false,
    dashQueued: false,
    overdriveQueued: false,
    pauseQueued: false,
    muteQueued: false,
    restartQueued: false,
    confirmQueued: false,
    choiceQueued: 0,
    typedChars: [],
    clickedAt: null,
  };

  function toField(event) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * fieldWidth;
    const y = ((event.clientY - rect.top) / rect.height) * fieldHeight;
    return { x, y };
  }

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (!keys.has(key)) pressed.add(key);
    keys.add(key);
    if (/^[a-z0-9]$/.test(key)) input.typedChars.push(key.toUpperCase());
    if (key === 'backspace') input.typedChars.push('\b');
    if (key === 'enter') input.confirmQueued = true;
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.key.toLowerCase());
  });
  window.addEventListener('blur', () => {
    keys.clear();
    input.firing = false;
  });
  canvas.addEventListener('mousemove', (event) => {
    const point = toField(event);
    input.aimX = point.x;
    input.aimY = point.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const point = toField(event);
    input.aimX = point.x;
    input.aimY = point.y;
    input.clickedAt = point;
    if (event.button === 0) input.firing = true;
    if (event.button === 2) input.dashQueued = true;
    if (event.button === 1) input.overdriveQueued = true;
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) input.firing = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  input.poll = function poll() {
    const left = keys.has('a') || keys.has('arrowleft');
    const right = keys.has('d') || keys.has('arrowright');
    const up = keys.has('w') || keys.has('arrowup');
    const down = keys.has('s') || keys.has('arrowdown');
    input.moveX = (right ? 1 : 0) - (left ? 1 : 0);
    input.moveY = (down ? 1 : 0) - (up ? 1 : 0);
    if (keys.has('j')) input.firing = true;
    if (pressed.has(' ') || pressed.has('shift')) input.dashQueued = true;
    if (pressed.has('e') || pressed.has('q')) input.overdriveQueued = true;
    if (pressed.has('p') || pressed.has('escape')) input.pauseQueued = true;
    if (pressed.has('m')) input.muteQueued = true;
    if (pressed.has('r')) input.restartQueued = true;
    if (pressed.has('1')) input.choiceQueued = 1;
    if (pressed.has('2')) input.choiceQueued = 2;
    if (pressed.has('3')) input.choiceQueued = 3;
    pressed.clear();
  };

  input.consumeQueues = function consumeQueues() {
    input.dashQueued = false;
    input.overdriveQueued = false;
    input.pauseQueued = false;
    input.muteQueued = false;
    input.restartQueued = false;
    input.confirmQueued = false;
    input.choiceQueued = 0;
    input.clickedAt = null;
    input.typedChars.length = 0;
  };

  return input;
}
