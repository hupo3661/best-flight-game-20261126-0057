// Sky Rings: keyboard, mouse and touch input. One object the world reads each
// frame: steer -1..1, pitch -1..1, throttle up/down, boost held, and edge
// events (start, pause, restart, mute) the main loop picks up.
function makeInput(canvas) {
  const keys = new Set();
  const state = {
    steer: 0, // -1 left, 1 right
    pitch: 0, // -1 dive, 1 climb
    throttleUp: false,
    throttleDown: false,
    boost: false,
    pressedStart: false,
    pressedPause: false,
    pressedRestart: false,
    pressedMute: false,
    pointerSteer: 0,
    pointerPitch: 0,
    pointerActive: false,
  };

  function keyDown(e) {
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Enter' || e.code === 'Space') state.pressedStart = true;
    if (e.code === 'KeyP' || e.code === 'Escape') state.pressedPause = true;
    if (e.code === 'KeyR') state.pressedRestart = true;
    if (e.code === 'KeyM') state.pressedMute = true;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  }
  function keyUp(e) {
    keys.delete(e.code);
  }

  function recompute() {
    const left = keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0;
    const right = keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0;
    const up = keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0;
    const down = keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0;
    state.steer = state.pointerActive ? state.pointerSteer : right - left;
    state.pitch = state.pointerActive ? state.pointerPitch : up - down;
    state.throttleUp = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Equal');
    state.throttleDown = keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('Minus');
    state.boost = keys.has('Space');
  }

  // Mouse / touch: drag steers and pitches, the way a stick would.
  let dragId = null;
  let dragX = 0;
  let dragY = 0;
  function pointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height };
  }
  function pointerDown(e) {
    dragId = e.pointerId;
    const p = pointerPos(e);
    dragX = p.x;
    dragY = p.y;
    state.pointerActive = true;
    state.pressedStart = true;
    canvas.setPointerCapture(e.pointerId);
  }
  function pointerMove(e) {
    if (e.pointerId !== dragId) return;
    const p = pointerPos(e);
    state.pointerSteer = clamp((p.x - dragX) * 4, -1, 1);
    state.pointerPitch = clamp((dragY - p.y) * 4, -1, 1);
  }
  function pointerUp(e) {
    if (e.pointerId !== dragId) return;
    dragId = null;
    state.pointerActive = false;
    state.pointerSteer = 0;
    state.pointerPitch = 0;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerUp);

  return {
    state,
    /** Read the keys into steer/pitch/throttle for this frame. */
    update() {
      recompute();
    },
    /** Take and clear the edge events the main loop handles once. */
    takeEvents() {
      const out = {
        start: state.pressedStart,
        pause: state.pressedPause,
        restart: state.pressedRestart,
        mute: state.pressedMute,
      };
      state.pressedStart = false;
      state.pressedPause = false;
      state.pressedRestart = false;
      state.pressedMute = false;
      return out;
    },
  };
}
