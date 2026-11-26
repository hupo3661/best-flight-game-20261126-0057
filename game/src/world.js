// Sky Rings: the world. One level is a winding course of glowing rings over
// rolling terrain, with mountain peaks and hot-air balloons in the way. The
// world steps the flight model, scores the rings, and reports what happened
// as events the main loop turns into flashes, sounds and screens.
const EVENT_RING = 'ring';
const EVENT_MISS = 'miss';
const EVENT_NEAR_MISS = 'nearMiss';
const EVENT_CRASH = 'crash';
const EVENT_TIMEOUT = 'timeout';
const EVENT_LEVEL_CLEAR = 'levelClear';
const EVENT_GAME_OVER = 'gameOver';
const EVENT_WARNING = 'warning';

function makeWorld(seed, level) {
  const spec = levelSpec(level);
  const rng = makeRandom(seed * 1000 + level * 77 + 13);
  const courseRand = makeRandom(seed * 31 + level * 7 + 5);

  // The course bends: its centre line wanders sideways as distance grows,
  // slowly enough that the next ring is always reachable from the last.
  function centreX(z) {
    return 160 * spec.wind * courseRand.wander(z, 0.25);
  }

  // Rings: one every RING_SPACING metres, at a wandering height that starts
  // low (the jet is still climbing out) and never leaves the flyable band.
  const rings = [];
  for (let i = 0; i < spec.rings; i++) {
    const z = COURSE.FIRST_RING_Z + i * COURSE.RING_SPACING;
    rings.push({
      z,
      x: centreX(z) + rng.range(-45, 45),
      y: 260 + 120 * Math.sin(i * 0.9 + level * 0.7) + rng.range(-40, 40),
      state: 'open', // open | passed | missed
      passedAt: 0,
    });
    rings[i].y = clamp(rings[i].y, 130, 520);
  }

  // Mountain peaks: gaussian bumps in the terrain, kept off the ring line so
  // the direct line between rings is always flyable — they punish a pilot
  // who drifts wide or flies low beside the course, not one who flies it.
  const peaks = [];
  for (let i = 0; i < spec.peaks; i++) {
    const z = rng.range(500, COURSE.FIRST_RING_Z + spec.rings * COURSE.RING_SPACING);
    const side = rng.next() < 0.5 ? -1 : 1;
    peaks.push({
      z,
      x: centreX(z) + side * rng.range(300, 560),
      height: rng.range(220, 520),
      radius: rng.range(70, 130),
    });
  }

  // Hot-air balloons: slow hazards floating across the course.
  const balloons = [];
  for (let i = 0; i < spec.balloons; i++) {
    const z = rng.range(600, COURSE.FIRST_RING_Z + spec.rings * COURSE.RING_SPACING);
    balloons.push({
      z,
      x: centreX(z) + rng.range(-260, 260),
      y: rng.range(160, 560),
      radius: 24,
      phase: rng.range(0, Math.PI * 2),
      nearMissed: false,
    });
  }

  // The runway the flight starts from, flat ground at the course origin.
  const runway = { z0: -120, z1: 380, x: centreX(0), halfWidth: 34 };

  // Terrain height at (x, z): rolling hills plus every peak's bump.
  // The runway sits on flattened ground, fading back to hills past its edge.
  function terrainHeight(x, z) {
    let h = 34 + 26 * Math.sin(x * 0.004 + z * 0.0016) + 18 * Math.sin(x * 0.011 - z * 0.003);
    for (let i = 0; i < peaks.length; i++) {
      const p = peaks[i];
      const dx = (x - p.x) / p.radius;
      const dz = (z - p.z) / p.radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < 9) h += p.height * Math.exp(-d2 * 0.9);
    }
    h = Math.max(0, h);
    const outside = Math.max(Math.abs(x - runway.x) - 120, z - 480, -160 - z, 0);
    const flat = clamp(1 - outside / 100, 0, 1);
    return h * (1 - flat);
  }

  function onRunway(x, z) {
    return z >= runway.z0 && z <= runway.z1 && Math.abs(x - runway.x) < runway.halfWidth;
  }

  const world = {
    seed,
    level,
    spec,
    rings,
    peaks,
    balloons,
    runway,
    centreX,
    terrainHeight,
    onRunway,
    player: {
      x: runway.x, y: 2, z: 0, heading: 0, speed: 0,
      throttle: 0.35, bank: 0, pitch: 0, boost: COURSE.BOOST_MAX,
    },
    score: 0,
    combo: 0,
    bestCombo: 0,
    lives: COURSE.LIVES,
    timeLeft: spec.time,
    ringsPassed: 0,
    ringsMissed: 0,
    distance: 0,
    status: 'flying', // flying | crashed | levelClear | over
    crashTimer: 0,
    respawnAt: null,
    events: [],
    flashes: [],
    sfx: [],
    elapsed: 0,
    warnCooldown: 0,
    demo: false,
  };

  function flash(text, kind) {
    world.flashes.push({ text, kind: kind || 'info', t: 0 });
    if (world.flashes.length > 4) world.flashes.shift();
  }

  function emit(type, data) {
    world.events.push(Object.assign({ type }, data || {}));
  }

  function respawnPoint() {
    let last = null;
    for (let i = 0; i < rings.length; i++) {
      if (rings[i].state === 'passed') last = rings[i];
    }
    if (last === null) return { x: runway.x, y: 160, z: 60 };
    return { x: last.x, y: last.y, z: last.z - 80 };
  }

  function crash(reason) {
    if (world.status !== 'flying') return;
    world.status = 'crashed';
    world.crashTimer = 1.7;
    world.lives -= 1;
    world.combo = 0;
    world.sfx.push('crash');
    flash(reason === 'terrain' ? 'TERRAIN! You hit the ground' : reason === 'peak' ? 'MOUNTAIN! You hit a peak' : 'BALLOON! Mid-air collision', 'bad');
    emit(EVENT_CRASH, { reason });
  }

  function finishLevel() {
    world.status = 'levelClear';
    const timeBonus = Math.round(world.timeLeft) * COURSE.TIME_BONUS_PER_SEC;
    world.score += COURSE.LEVEL_BONUS + timeBonus;
    world.sfx.push('levelClear');
    flash('LEVEL ' + level + ' CLEAR!  +' + (COURSE.LEVEL_BONUS + timeBonus), 'good');
    emit(EVENT_LEVEL_CLEAR, { score: world.score, timeBonus });
  }

  function gameOver() {
    world.status = 'over';
    emit(EVENT_GAME_OVER, { score: world.score });
  }

  /** One physics step. `input` is { steer, pitch, throttleUp, throttleDown, boost }. */
  function step(dt, input) {
    world.elapsed += dt;
    for (let i = 0; i < world.flashes.length; i++) world.flashes[i].t += dt;
    world.flashes = world.flashes.filter((f) => f.t < 2.4);
    world.warnCooldown = Math.max(0, world.warnCooldown - dt);

    if (world.status === 'crashed') {
      world.crashTimer -= dt;
      world.player.speed = Math.max(0, world.player.speed - 60 * dt);
      world.player.y = Math.max(2, world.player.y - 30 * dt);
      if (world.crashTimer <= 0) {
        if (world.lives <= 0) {
          gameOver();
        } else {
          const at = respawnPoint();
          const p = world.player;
          p.x = at.x; p.y = at.y; p.z = at.z; p.heading = 0; p.bank = 0;
          p.speed = FLIGHT.CRUISE_SPEED; p.throttle = 0.55; p.boost = COURSE.BOOST_MAX;
          world.timeLeft = Math.max(world.timeLeft, COURSE.RESPAWN_TIME);
          world.status = 'flying';
          flash('Back in the air — ' + world.lives + (world.lives === 1 ? ' life' : ' lives') + ' left', 'info');
        }
      }
      return;
    }
    if (world.status !== 'flying') return;

    const p = world.player;
    if (input.throttleUp) p.throttle = clamp(p.throttle + FLIGHT.THROTTLE_RATE * dt, 0, 1);
    if (input.throttleDown) p.throttle = clamp(p.throttle - FLIGHT.THROTTLE_RATE * dt, 0, 1);
    const wantBoost = input.boost && p.boost > 0 && p.throttle > 0.5;
    if (wantBoost) p.boost = Math.max(0, p.boost - COURSE.BOOST_DRAIN * dt);
    else p.boost = Math.min(COURSE.BOOST_MAX, p.boost + COURSE.BOOST_REGEN * dt);
    const targetSpeed = wantBoost
      ? FLIGHT.BOOST_SPEED
      : FLIGHT.MIN_SPEED + p.throttle * (FLIGHT.MAX_SPEED - FLIGHT.MIN_SPEED);
    p.speed += clamp(targetSpeed - p.speed, -90 * dt, 55 * dt);

    const speed01 = clamp((p.speed - FLIGHT.MIN_SPEED) / (FLIGHT.MAX_SPEED - FLIGHT.MIN_SPEED), 0, 1);
    p.heading += input.steer * FLIGHT.TURN_RATE * (0.7 + FLIGHT.TURN_SPEED_GAIN * speed01) * dt;
    p.bank += (input.steer * FLIGHT.BANK_MAX - p.bank) * Math.min(1, 6 * dt);
    p.pitch = input.pitch;

    const prevZ = p.z;
    p.x += Math.sin(p.heading) * p.speed * dt;
    p.z += Math.cos(p.heading) * p.speed * dt;
    world.distance += p.speed * dt;
    p.y += input.pitch * FLIGHT.CLIMB_RATE * dt;
    if (p.speed < FLIGHT.MIN_SPEED + 6 && input.pitch > 0) {
      p.y -= FLIGHT.SINK_RATE * dt; // stalled: climbing bleeds altitude
      if (world.warnCooldown <= 0) {
        world.sfx.push('warning');
        flash('STALL! Push the throttle up', 'warn');
        world.warnCooldown = 2;
      }
    }
    p.y = clamp(p.y, 0, FLIGHT.CEILING);

    world.timeLeft -= dt;
    if (world.timeLeft <= 0) {
      world.timeLeft = 0;
      world.lives -= 1;
      world.combo = 0;
      world.sfx.push('crash');
      flash("OUT OF TIME! A life is lost", 'bad');
      emit(EVENT_TIMEOUT, {});
      if (world.lives <= 0) {
        gameOver();
        return;
      }
      const at = respawnPoint();
      p.x = at.x; p.y = at.y; p.z = at.z; p.heading = 0; p.bank = 0;
      p.speed = FLIGHT.CRUISE_SPEED;
      world.timeLeft = COURSE.RESPAWN_TIME;
      return;
    }

    // Rings: crossing a ring's plane scores it or misses it.
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      if (r.state !== 'open') continue;
      if (prevZ < r.z && p.z >= r.z) {
        const t = (r.z - prevZ) / Math.max(1, p.z - prevZ);
        const cx = p.x - Math.sin(p.heading) * p.speed * dt * (1 - t);
        const dx = cx - r.x;
        const dy = p.y - r.y;
        if (Math.sqrt(dx * dx + dy * dy) < COURSE.RING_RADIUS) {
          r.state = 'passed';
          r.passedAt = world.elapsed;
          world.ringsPassed += 1;
          world.combo = Math.min(world.combo + 1, COURSE.COMBO_MAX);
          world.bestCombo = Math.max(world.bestCombo, world.combo);
          const pts = COURSE.RING_SCORE * world.combo;
          world.score += pts;
          world.timeLeft += COURSE.TIME_PER_RING;
          p.boost = Math.min(COURSE.BOOST_MAX, p.boost + COURSE.RING_BOOST_REFILL);
          world.sfx.push('ring');
          flash('RING! +' + pts + (world.combo > 1 ? '  x' + world.combo + ' combo' : ''), 'good');
          emit(EVENT_RING, { points: pts, combo: world.combo });
        } else {
          r.state = 'missed';
          world.ringsMissed += 1;
          world.combo = 0;
          flash('Ring missed', 'warn');
          emit(EVENT_MISS, {});
        }
      } else if (p.z > r.z + COURSE.RING_PASS_TOLERANCE) {
        r.state = 'missed';
        world.ringsMissed += 1;
        world.combo = 0;
        flash('Ring missed', 'warn');
        emit(EVENT_MISS, {});
      }
    }

    // Balloons: a hit ends the flight; a close pass pays a little.
    for (let i = 0; i < balloons.length; i++) {
      const b = balloons[i];
      const dz = p.z - b.z;
      if (Math.abs(dz) > 120) continue;
      const dx = p.x - b.x;
      const dy = p.y - (b.y + Math.sin(world.elapsed * 0.5 + b.phase) * 8);
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < b.radius + 6) {
        crash('balloon');
        return;
      }
      if (!b.nearMissed && dz > 0 && dz < 60 && d < 70) {
        b.nearMissed = true;
        world.score += COURSE.NEAR_MISS_SCORE;
        world.sfx.push('nearMiss');
        flash('Near miss! +' + COURSE.NEAR_MISS_SCORE, 'good');
        emit(EVENT_NEAR_MISS, { points: COURSE.NEAR_MISS_SCORE });
      }
    }

    // Terrain and peaks: the ground is always there, even when you forget it.
    // Over the flat runway strip there is nothing to hit: the jet rolls, then
    // rotates off it. Anywhere else, the ground ends flights.
    const ground = terrainHeight(p.x, p.z);
    const onStrip = onRunway(p.x, p.z);
    if (onStrip) {
      if (p.y <= 2 && p.speed < FLIGHT.MIN_SPEED + 20) p.y = 2; // rolling
    } else if (p.y <= ground + FLIGHT.GROUND_CLEARANCE) {
      const nearPeak = peaks.some((pk) => Math.abs(p.z - pk.z) < pk.radius && Math.hypot(p.x - pk.x, p.z - pk.z) < pk.radius);
      crash(nearPeak ? 'peak' : 'terrain');
      return;
    } else if (p.y < ground + 55 && world.warnCooldown <= 0) {
      world.sfx.push('warning');
      flash('PULL UP! Terrain ahead', 'warn');
      world.warnCooldown = 2.5;
    }

    // All rings resolved: the level is done.
    if (world.ringsPassed + world.ringsMissed >= rings.length) {
      finishLevel();
    }
  }

  /** The next ring still open, or null when the course is done. */
  function nextRing() {
    for (let i = 0; i < rings.length; i++) {
      if (rings[i].state === 'open') return rings[i];
    }
    return null;
  }

  world.step = step;
  world.nextRing = nextRing;
  world.emit = emit;
  world.flash = flash;
  return world;
}
