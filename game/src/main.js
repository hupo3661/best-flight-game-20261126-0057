// Sky Rings: boot and the main loop. Owns the screens (title, play, paused,
// level clear, game over), the fixed-step loop, the best score, and the
// ?shot= scenes the screenshots are taken from. The world does the flying;
// this file only drives it and hands it to the renderer.
(function main() {
  const BEST_KEY = 'sky-rings-best';
  const params = new URLSearchParams(window.location.search);
  const shotName = params.get('shot');
  const seed = parseInt(params.get('seed') || '1', 10) || 1;

  const canvas = document.getElementById('game');
  const statusEl = document.getElementById('status');
  const ctx = canvas.getContext('2d');
  canvas.width = SKY.VIEW_W;
  canvas.height = SKY.VIEW_H;

  const sfx = makeSfx();
  const input = makeInput(canvas);
  const renderer = makeRenderer();
  let world = makeWorld(seed, 1);
  let screen = 'title';
  let time = 0;
  let last = 0;
  let demoWorld = null;

  function loadBest() {
    try {
      return parseInt(window.localStorage.getItem(BEST_KEY) || '0', 10) || 0;
    } catch (err) {
      return 0;
    }
  }
  function saveBest(score) {
    try {
      window.localStorage.setItem(BEST_KEY, String(score));
    } catch (err) { /* private mode or no storage: the score just is not kept */ }
  }
  world.best = loadBest();

  function announce(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function startLevel(level) {
    world = makeWorld(seed, level);
    world.best = loadBest();
    screen = 'play';
    announce('Level ' + level + '. Fly through every ring.');
  }

  function startGame() {
    sfx.unlock();
    startLevel(1);
  }

  function drainEvents() {
    for (let i = 0; i < world.events.length; i++) {
      const e = world.events[i];
      renderer.onEvent(e, world);
      if (e.type === EVENT_RING) sfx.ring();
      else if (e.type === EVENT_NEAR_MISS) sfx.nearMiss();
      else if (e.type === EVENT_CRASH || e.type === EVENT_TIMEOUT) sfx.crash();
      else if (e.type === EVENT_LEVEL_CLEAR) sfx.levelClear();
      else if (e.type === EVENT_WARNING) sfx.warning();
    }
    world.events.length = 0;
  }

  // A screenshot scene renders once, synchronously, so a headless capture
  // always sees the same frame for the same seed.
  if (shotName !== null) {
    const staged = stageShot(shotName, seed, 1);
    world = staged.world;
    world.best = loadBest();
    drainEvents();
    renderer.draw(ctx, world, staged.screen, 1 / 30, 26);
    return;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    time += dt;
    input.update();
    const ev = input.takeEvents();
    if (ev.mute) {
      const muted = sfx.toggleMute();
      announce(muted ? 'Sound off' : 'Sound on');
    }
    if (screen === 'title') {
      if (demoWorld === null) {
        demoWorld = makeWorld(seed, 1);
        demoWorld.demo = true;
        demoWorld.best = loadBest();
      }
      demoWorld.step(dt, autopilot(demoWorld, 1));
      if (demoWorld.status !== 'flying') {
        demoWorld = makeWorld(seed, 1);
        demoWorld.demo = true;
        demoWorld.best = loadBest();
      }
      if (ev.start) {
        startGame();
        demoWorld = null;
        renderer.draw(ctx, world, 'play', dt, time);
        return;
      }
      renderer.draw(ctx, demoWorld, 'title', dt, time);
      return;
    }
    if (ev.restart) {
      startLevel(screen === 'level' ? world.level : 1);
      return;
    }
    if (screen === 'play') {
      if (ev.pause) {
        screen = 'paused';
        announce('Paused');
      } else {
        world.step(dt, input.state);
        drainEvents();
        sfx.engine(clamp((world.player.speed - FLIGHT.MIN_SPEED) / (FLIGHT.MAX_SPEED - FLIGHT.MIN_SPEED), 0, 1), world.player.speed > FLIGHT.MAX_SPEED + 4);
        if (world.status === 'levelClear') {
          screen = 'level';
          announce('Level ' + world.level + ' clear. Score ' + world.score + '.');
        } else if (world.status === 'over') {
          screen = 'over';
          if (world.score > loadBest()) saveBest(world.score);
          world.best = loadBest();
          announce('Flight over. Final score ' + world.score + '.');
        }
      }
      renderer.draw(ctx, world, screen, dt, time);
      return;
    }
    if (screen === 'paused') {
      if (ev.pause || ev.start) screen = 'play';
      renderer.draw(ctx, world, 'paused', dt, time);
      return;
    }
    if (screen === 'level') {
      if (ev.start) startLevel(world.level + 1);
      renderer.draw(ctx, world, 'level', dt, time);
      return;
    }
    if (screen === 'over') {
      if (ev.start) startGame();
      renderer.draw(ctx, world, 'over', dt, time);
    }
  }

  announce('Sky Rings. Press Enter or click to fly.');
  requestAnimationFrame(frame);
})();
