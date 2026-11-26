// Sky Rings: the screenshot scenes behind ?shot=start|play|end. Each one plays
// the real rules forward from a fresh world for a fixed number of steps,
// steered by a simple autopilot (aim at the next ring, climb or dive toward
// it, keep the throttle up, dodge a peak only when it is straight ahead), so
// the frame is what a short game really looks like and the same seed always
// gives the same frame.
const SHOT_STEP = 1 / 30;

/**
 * Steer toward the next ring like a pilot would: aim the nose at it, so the
 * heading settles instead of swinging past. `skill` 1 dodges peaks and
 * balloons; 0 chases rings and never dodges.
 */
function autopilot(world, skill) {
  const p = world.player;
  const next = world.nextRing();
  const input = { steer: 0, pitch: 0, throttleUp: true, throttleDown: false, boost: false };
  if (next === null) {
    input.pitch = p.y > 300 ? -0.4 : 0.2;
    return input;
  }
  const dz = Math.max(1, next.z - p.z);
  const wantHeading = Math.atan2(next.x - p.x, dz);
  let err = wantHeading - p.heading;
  while (err > Math.PI) err -= Math.PI * 2;
  while (err < -Math.PI) err += Math.PI * 2;
  input.steer = clamp(err * 2.4, -1, 1);
  const dy = next.y - p.y;
  input.pitch = clamp(dy / 120, -1, 1);
  // Slow down to line a ring up when close and far above or below it; never
  // for being sideways of it — a slow jet turns onto a ring even worse.
  const aligned = Math.abs(next.x - p.x) < 35 && Math.abs(dy) < 35;
  input.throttleUp = dz > 420 || aligned || Math.abs(dy) <= 60;
  input.throttleDown = dz <= 420 && !aligned && Math.abs(dy) > 60;
  input.boost = dz > 500 && Math.abs(err) < 0.08 && Math.abs(dy) < 60;
  if (skill > 0) {
    // Rising ground ahead: climb before it, not after it.
    if (world.terrainHeight(p.x, p.z + 200) > p.y - 50) input.pitch = 1;
    // Dodge only a hazard the jet is actually flying into: where the jet
    // will be when it reaches the hazard's distance, and whether that point
    // is inside the hazard's height and width. Anything else is sky to fly
    // through, and swerving for it only loses the ring.
    const tTo = (hz) => hz / Math.max(20, p.speed);
    for (let i = 0; i < world.peaks.length; i++) {
      const pk = world.peaks[i];
      const hz = pk.z - p.z;
      if (hz < 40 || hz > 380) continue;
      const pxAt = p.x + Math.sin(p.heading) * p.speed * tTo(hz);
      const pyAt = p.y + input.pitch * FLIGHT.CLIMB_RATE * tTo(hz);
      if (pyAt > pk.height + 20) continue;
      if (Math.abs(pk.x - pxAt) > pk.radius + 20) continue;
      input.steer = pk.x > pxAt ? -1 : 1;
      input.pitch = 1;
    }
    for (let i = 0; i < world.balloons.length; i++) {
      const b = world.balloons[i];
      const hz = b.z - p.z;
      if (hz < 40 || hz > 380) continue;
      const pxAt = p.x + Math.sin(p.heading) * p.speed * tTo(hz);
      const pyAt = p.y + input.pitch * FLIGHT.CLIMB_RATE * tTo(hz);
      if (Math.abs(b.x - pxAt) > 60) continue;
      if (Math.abs(b.y - pyAt) > 70) continue;
      input.steer = b.x > pxAt ? -1 : 1;
      input.pitch = b.y > pyAt ? -0.7 : 0.7;
    }
  }
  return input;
}

/**
 * Play the named scene (start, play or end; any other name is start) from a
 * fresh world and return the world and the screen to draw over it.
 */
function stageShot(name, seed, level) {
  let world = makeWorld(seed, level);
  if (name !== 'play' && name !== 'end') {
    // Title scene: a few seconds of demo flight behind the title card.
    for (let i = 0; i < 5 / SHOT_STEP; i++) {
      world.step(SHOT_STEP, autopilot(world, 1));
      if (world.status !== 'flying') world = makeWorld(seed, level);
    }
    return { world, screen: 'title' };
  }
  if (name === 'play') {
    for (let i = 0; i < 26 / SHOT_STEP; i++) {
      world.step(SHOT_STEP, autopilot(world, 1));
      if (world.status === 'levelClear' || world.status === 'over') break;
      if (world.status === 'crashed') {
        for (let j = 0; j < 2 / SHOT_STEP; j++) world.step(SHOT_STEP, autopilot(world, 1));
      }
    }
    return { world, screen: world.status === 'over' ? 'over' : 'play' };
  }
  // End scene: a hurried pilot who chases rings and never dodges, until the
  // flight is over. If carelessness alone has not ended it, the pilot holds
  // a dive into the terrain — a bad player's ending, by the same rules.
  for (let i = 0; i < 600 / SHOT_STEP; i++) {
    world.step(SHOT_STEP, autopilot(world, 0));
    if (world.status === 'over') break;
    if (world.status === 'levelClear') world = makeWorld(seed, world.level + 1);
    if (world.status === 'crashed') {
      for (let j = 0; j < 2 / SHOT_STEP; j++) world.step(SHOT_STEP, autopilot(world, 0));
    }
  }
  for (let i = 0; i < 600 / SHOT_STEP && world.status !== 'over'; i++) {
    world.step(SHOT_STEP, { steer: 0, pitch: -0.7, throttleUp: false, throttleDown: true, boost: false });
    if (world.status === 'crashed') {
      for (let j = 0; j < 2 / SHOT_STEP; j++) world.step(SHOT_STEP, { steer: 0, pitch: -0.7, throttleUp: false, throttleDown: true, boost: false });
    }
  }
  return { world, screen: world.status === 'over' ? 'over' : 'play' };
}
