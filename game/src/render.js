// Sky Rings: everything the eye sees. A chase view over a dusk valley: the
// sky, the sun and the ridges, patchwork fields and a river below, the runway
// the flight starts from, the glowing rings ahead, and the jet itself, with a
// full instrument HUD and the title, pause, level-clear and game-over screens.
function hexShade(hex, f) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const mix = (c) => Math.round(clamp(c * f + 247 * (1 - f) * 0.12, 0, 255));
  return 'rgb(' + mix(r) + ',' + mix(g) + ',' + mix(b) + ')';
}

function hashCell(cx, cz) {
  let h = (cx * 374761393 + cz * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  h = (h ^ (h >> 16)) >>> 0;
  return h / 4294967296;
}

function riverX(z) {
  return 420 * Math.sin(z * 0.0011 + 2.0) + 120 * Math.sin(z * 0.0029 + 0.6);
}

function makeRenderer() {
  const clouds = [];
  const cloudRand = makeRandom(99);
  for (let i = 0; i < 12; i++) {
    clouds.push({
      x: cloudRand.range(-1100, 1100),
      y: cloudRand.range(620, 880),
      z: cloudRand.range(150, 1500),
      s: cloudRand.range(40, 110),
      drift: cloudRand.range(2, 7),
    });
  }
  const particles = [];

  function spawnBurst(sx, sy, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 160;
      particles.push({ x: sx, y: sy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 0.7 + Math.random() * 0.5, color, r: 2 + Math.random() * 3 });
    }
  }

  function horizonY(world) {
    const p = world.player;
    return SKY.VIEW_H * 0.44 - p.pitch * 34 - clamp((p.y - 260) * 0.02, -14, 26);
  }

  // Camera projection: world (x, y, z) to screen, or null when behind the jet.
  function project(world, x, y, z) {
    const p = world.player;
    const dx = x - p.x;
    const dz = z - p.z;
    const cos = Math.cos(p.heading);
    const sin = Math.sin(p.heading);
    const rx = dx * cos - dz * sin;
    const rz = dx * sin + dz * cos;
    if (rz < 8) return null;
    const scale = SKY.FOCAL / rz;
    return {
      sx: SKY.VIEW_W / 2 + rx * scale,
      sy: horizonY(world) + (p.y - y) * scale,
      scale,
      rz,
    };
  }

  function fieldColor(world, wx, wz) {
    const rw = world.runway;
    if (wz >= rw.z0 && wz <= rw.z1 && Math.abs(wx - rw.x) < rw.halfWidth) {
      if (Math.abs(wx - rw.x) < 3 && Math.floor(wz / 55) % 2 === 0) return PALETTE.RUNWAY_LINE;
      return PALETTE.RUNWAY;
    }
    if (Math.abs(wx - riverX(wz)) < 26) return PALETTE.RIVER;
    if (wz > -260 && wz < 1100 && Math.abs(wx - rw.x) < 300) {
      if (hashCell(Math.floor(wx / 90), Math.floor(wz / 90)) < 0.4) return PALETTE.TOWN;
    }
    const pick = hashCell(Math.floor(wx / 190), Math.floor(wz / 190));
    if (pick < 0.3) return PALETTE.FIELD_A;
    if (pick < 0.55) return PALETTE.FIELD_B;
    if (pick < 0.8) return PALETTE.FIELD_C;
    return PALETTE.FIELD_D;
  }

  function drawSky(ctx, world, time) {
    const hy = horizonY(world);
    const grad = ctx.createLinearGradient(0, 0, 0, SKY.VIEW_H);
    grad.addColorStop(0, PALETTE.SKY_TOP);
    grad.addColorStop(hy / SKY.VIEW_H, PALETTE.SKY_MID);
    grad.addColorStop(Math.min(1, hy / SKY.VIEW_H + 0.08), PALETTE.SKY_HORIZON);
    grad.addColorStop(1, '#2c3a2e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, SKY.VIEW_W, SKY.VIEW_H);
    // Sun, low and warm, with a soft glow.
    const sunX = SKY.VIEW_W * 0.76;
    const sunY = hy - 118;
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
    glow.addColorStop(0, PALETTE.SUN_GLOW);
    glow.addColorStop(1, 'rgba(255, 190, 90, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 130, sunY - 130, 260, 260);
    ctx.fillStyle = PALETTE.SUN_CORE;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
    ctx.fill();
    // Clouds drift slowly across the sky, wrapped around the jet.
    const p = world.player;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      const cz = ((c.z - p.z) % 1500 + 1500) % 1500 + 150;
      const pr = project(world, p.x + c.x + time * c.drift * 0.4, c.y, p.z + cz);
      if (pr === null || pr.sy > hy - 6) continue;
      const s = c.s * pr.scale * 1.4;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.ellipse(pr.sx, pr.sy, s, s * 0.36, 0, 0, Math.PI * 2);
      ctx.ellipse(pr.sx - s * 0.55, pr.sy + s * 0.08, s * 0.6, s * 0.28, 0, 0, Math.PI * 2);
      ctx.ellipse(pr.sx + s * 0.55, pr.sy + s * 0.08, s * 0.6, s * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawRidge(ctx, world, base, amp, color, parallax) {
    const hy = horizonY(world);
    const p = world.player;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-4, hy + 2);
    for (let sx = -4; sx <= SKY.VIEW_W + 4; sx += 12) {
      const wx = (sx - SKY.VIEW_W / 2) * parallax + p.x * parallax + p.heading * 900 * parallax;
      const ridge = Math.pow(Math.abs(Math.sin(wx * 0.006 + parallax * 9)), 1.3);
      const swell = 0.55 + 0.45 * Math.sin(wx * 0.0016 + parallax * 3);
      ctx.lineTo(sx, hy - base - amp * ridge * swell);
    }
    ctx.lineTo(SKY.VIEW_W + 4, hy + 2);
    ctx.closePath();
    ctx.fill();
  }

  function drawGround(ctx, world) {
    const p = world.player;
    const hy = horizonY(world);
    // Hazy distant ground fills the strip down to the farthest band, so no
    // sky shows through between the horizon and the terrain.
    ctx.fillStyle = hexShade(PALETTE.FIELD_B, 0.55);
    ctx.fillRect(0, hy, SKY.VIEW_W, SKY.VIEW_H - hy);
    const cos = Math.cos(p.heading);
    const sin = Math.sin(p.heading);
    const cells = 7;
    const halfSpan = 760;
    for (let b = SKY.GROUND_BANDS - 1; b >= 0; b--) {
      const dFar = 34 * Math.pow(SKY.VIEW_DIST / 34, (b + 1) / SKY.GROUND_BANDS);
      const dNear = 34 * Math.pow(SKY.VIEW_DIST / 34, b / SKY.GROUND_BANDS);
      const sFar = SKY.FOCAL / dFar;
      const sNear = SKY.FOCAL / dNear;
      const zMid = p.z + (dFar + dNear) / 2;
      for (let c = 0; c < cells; c++) {
        const rx0 = -halfSpan + (2 * halfSpan * c) / cells;
        const rx1 = -halfSpan + (2 * halfSpan * (c + 1)) / cells;
        const rxMid = (rx0 + rx1) / 2;
        const wx = p.x + rxMid * cos + ((dFar + dNear) / 2) * sin;
        const wz = zMid;
        const h = world.terrainHeight(wx, wz);
        const yFar = hy + (p.y - h) * sFar;
        const yNear = hy + (p.y - h) * sNear;
        if (yFar < hy - 2 && yNear < hy - 2) continue;
        const shade = clamp(1 - 0.5 * ((dFar + dNear) / 2 / SKY.VIEW_DIST), 0.5, 1);
        ctx.fillStyle = hexShade(fieldColor(world, wx, wz), shade);
        ctx.beginPath();
        ctx.moveTo(SKY.VIEW_W / 2 + rx0 * sFar, Math.max(yFar, hy - 1));
        ctx.lineTo(SKY.VIEW_W / 2 + rx1 * sFar, Math.max(yFar, hy - 1));
        ctx.lineTo(SKY.VIEW_W / 2 + rx1 * sNear, yNear);
        ctx.lineTo(SKY.VIEW_W / 2 + rx0 * sNear, yNear);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawRing(ctx, world, ring, isNext) {
    const pr = project(world, ring.x, ring.y, ring.z);
    if (pr === null) return;
    const r = COURSE.RING_RADIUS * pr.scale;
    if (r < 2) return;
    const color = ring.state === 'missed' ? PALETTE.RING_MISSED : isNext ? PALETTE.RING_NEXT : PALETTE.RING;
    ctx.save();
    ctx.globalAlpha = ring.state === 'missed' ? 0.4 : 0.95;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, r * 0.16);
    ctx.shadowColor = color;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.ellipse(pr.sx, pr.sy, r, r * 0.94, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.globalAlpha *= 0.7;
    ctx.beginPath();
    ctx.ellipse(pr.sx, pr.sy, r * 0.8, r * 0.75, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (isNext) {
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = color;
      ctx.font = '700 ' + Math.max(11, Math.round(r * 0.34)) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(Math.round(pr.rz) + ' m', pr.sx, pr.sy + r + Math.max(14, r * 0.4));
    }
    ctx.restore();
  }

  function drawBalloon(ctx, world, b, time) {
    const bob = Math.sin(time * 0.5 + b.phase) * 8;
    const pr = project(world, b.x, b.y + bob, b.z);
    if (pr === null) return;
    const r = b.radius * pr.scale;
    if (r < 3) return;
    ctx.save();
    ctx.translate(pr.sx, pr.sy);
    const grad = ctx.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, '#ff7b54');
    grad.addColorStop(0.5, '#ffd166');
    grad.addColorStop(1, '#e63946');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 30, 20, 0.6)';
    ctx.lineWidth = Math.max(1, r * 0.06);
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.15);
    ctx.lineTo(0, r * 1.15);
    ctx.moveTo(-r * 0.7, -r * 0.8);
    ctx.lineTo(-r * 0.4, r * 1.05);
    ctx.moveTo(r * 0.7, -r * 0.8);
    ctx.lineTo(r * 0.4, r * 1.05);
    ctx.stroke();
    ctx.fillStyle = '#5b4636';
    ctx.fillRect(-r * 0.32, r * 1.15, r * 0.64, r * 0.5);
    ctx.restore();
  }

  function drawPeak(ctx, world, peak) {
    const base = project(world, peak.x, world.terrainHeight(peak.x, peak.z), peak.z);
    const apex = project(world, peak.x, peak.height, peak.z);
    if (base === null || apex === null) return;
    const halfW = peak.radius * base.scale;
    if (halfW < 4) return;
    ctx.save();
    ctx.fillStyle = '#4a5a7d';
    ctx.beginPath();
    ctx.moveTo(base.sx - halfW, base.sy);
    ctx.lineTo(apex.sx, apex.sy);
    ctx.lineTo(base.sx + halfW, base.sy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7d8aa8';
    ctx.beginPath();
    ctx.moveTo(base.sx - halfW * 0.55, base.sy - (base.sy - apex.sy) * 0.45);
    ctx.lineTo(apex.sx, apex.sy);
    ctx.lineTo(base.sx + halfW * 0.55, base.sy - (base.sy - apex.sy) * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f4f7fb';
    ctx.beginPath();
    ctx.moveTo(apex.sx - halfW * 0.22, apex.sy + (base.sy - apex.sy) * 0.22);
    ctx.lineTo(apex.sx, apex.sy);
    ctx.lineTo(apex.sx + halfW * 0.22, apex.sy + (base.sy - apex.sy) * 0.22);
    ctx.lineTo(apex.sx + halfW * 0.1, apex.sy + (base.sy - apex.sy) * 0.3);
    ctx.lineTo(apex.sx - halfW * 0.1, apex.sy + (base.sy - apex.sy) * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawPlaneShadow(ctx, world) {
    const p = world.player;
    const ground = world.terrainHeight(p.x, p.z + 60);
    const pr = project(world, p.x, ground + 2, p.z + 60);
    if (pr === null) return;
    const h = clamp(p.y - ground, 0, 600);
    ctx.save();
    ctx.globalAlpha = clamp(0.4 - h / 1400, 0.06, 0.4);
    ctx.fillStyle = '#0a0f1e';
    ctx.beginPath();
    ctx.ellipse(pr.sx, pr.sy, 46 * pr.scale + 8, 12 * pr.scale + 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPlane(ctx, world, time) {
    const p = world.player;
    const cx = SKY.VIEW_W / 2;
    const cy = SKY.VIEW_H * 0.66 + Math.sin(time * 1.7) * 2;
    const boosting = p.speed > FLIGHT.MAX_SPEED + 4;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(p.bank * 0.9);
    const s = 0.85 + clamp((p.speed - FLIGHT.CRUISE_SPEED) / 220, -0.06, 0.1);
    ctx.scale(s, s);
    // Engine glow and speed streaks when boosting.
    if (boosting) {
      ctx.strokeStyle = 'rgba(120, 200, 255, 0.7)';
      ctx.lineWidth = 2;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 46, -40 - Math.random() * 30);
        ctx.lineTo(i * 46, -90 - Math.random() * 60);
        ctx.stroke();
      }
    }
    // Wings: swept, with red tips and nav lights.
    ctx.fillStyle = PALETTE.PLANE_BELLY;
    ctx.beginPath();
    ctx.moveTo(-14, 6);
    ctx.lineTo(-118, 34);
    ctx.lineTo(-108, 48);
    ctx.lineTo(-10, 26);
    ctx.closePath();
    ctx.moveTo(14, 6);
    ctx.lineTo(118, 34);
    ctx.lineTo(108, 48);
    ctx.lineTo(10, 26);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.PLANE_ACCENT;
    ctx.fillRect(-118, 34, 14, 7);
    ctx.fillRect(104, 34, 14, 7);
    // Fuselage: sleek body, canopy, tail fins.
    ctx.fillStyle = PALETTE.PLANE_BODY;
    ctx.beginPath();
    ctx.moveTo(0, -78);
    ctx.quadraticCurveTo(13, -40, 15, 6);
    ctx.lineTo(12, 44);
    ctx.lineTo(-12, 44);
    ctx.lineTo(-15, 6);
    ctx.quadraticCurveTo(-13, -40, 0, -78);
    ctx.fill();
    ctx.fillStyle = PALETTE.PLANE_BELLY;
    ctx.beginPath();
    ctx.moveTo(-12, 44);
    ctx.lineTo(12, 44);
    ctx.lineTo(7, 58);
    ctx.lineTo(-7, 58);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.PLANE_CANOPY;
    ctx.beginPath();
    ctx.ellipse(0, -34, 8, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.beginPath();
    ctx.ellipse(-2, -42, 3, 8, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.PLANE_ACCENT;
    ctx.beginPath();
    ctx.moveTo(-13, 30);
    ctx.lineTo(-26, 62);
    ctx.lineTo(-14, 58);
    ctx.closePath();
    ctx.moveTo(13, 30);
    ctx.lineTo(26, 62);
    ctx.lineTo(14, 58);
    ctx.closePath();
    ctx.fill();
    // Engine flames.
    const flick = 10 + Math.random() * 8 + clamp((p.speed - 60) / 8, 0, 10);
    const flame = ctx.createLinearGradient(0, 44, 0, 44 + flick + 14);
    flame.addColorStop(0, 'rgba(255, 240, 170, 0.95)');
    flame.addColorStop(0.5, 'rgba(255, 140, 60, 0.8)');
    flame.addColorStop(1, 'rgba(255, 80, 40, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-8, 44);
    ctx.lineTo(0, 44 + flick + 14);
    ctx.lineTo(8, 44);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawParticles(ctx, dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.t += dt;
      if (pt.t >= pt.life) {
        particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 60 * dt;
      ctx.save();
      ctx.globalAlpha = 1 - pt.t / pt.life;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function panel(ctx, x, y, w, h) {
    ctx.fillStyle = PALETTE.HUD_PANEL;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
  }

  function drawHud(ctx, world, screen) {
    const p = world.player;
    const W = SKY.VIEW_W;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    // Score, level, best.
    panel(ctx, 12, 10, 196, 66);
    ctx.fillStyle = PALETTE.HUD_TEXT;
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText('SCORE ' + world.score, 24, 36);
    ctx.font = '500 13px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.HUD_DIM;
    ctx.fillText('LEVEL ' + world.level + '   RINGS ' + world.ringsPassed + '/' + world.rings.length + '   BEST ' + (world.best || 0), 24, 58);
    // Compass tape: heading across the top centre.
    const hdg = Math.round(((p.heading * 180 / Math.PI) % 360 + 360) % 360);
    panel(ctx, W / 2 - 150, 10, 300, 40);
    ctx.save();
    ctx.beginPath();
    ctx.rect(W / 2 - 150, 10, 300, 40);
    ctx.clip();
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let d = -60; d <= 60; d += 15) {
      const a = hdg + d;
      const x = W / 2 + d * 2.2;
      if (d !== 0) {
        const label = a % 90 === 0 ? ['N', 'E', 'S', 'W'][Math.floor((((a % 360) + 360) % 360) / 90)] : String(((a % 360) + 360) % 360);
        ctx.fillStyle = PALETTE.HUD_DIM;
        ctx.fillText(label, x, 34);
      }
      ctx.fillStyle = PALETTE.HUD_DIM;
      ctx.fillRect(x - 0.5, 14, 1, d % 45 === 0 ? 8 : 5);
    }
    ctx.restore();
    ctx.fillStyle = PALETTE.HUD_GOOD;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 6, 10);
    ctx.lineTo(W / 2 + 6, 10);
    ctx.lineTo(W / 2, 20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.HUD_TEXT;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(hdg).padStart(3, '0') + '°', W / 2, 46);
    // Time and lives, top right.
    panel(ctx, W - 208, 10, 196, 66);
    const mins = Math.floor(world.timeLeft / 60);
    const secs = Math.floor(world.timeLeft % 60);
    ctx.fillStyle = world.timeLeft < 20 ? PALETTE.HUD_WARN : PALETTE.HUD_TEXT;
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(mins + ':' + String(secs).padStart(2, '0'), W - 24, 36);
    ctx.fillStyle = PALETTE.HUD_DIM;
    ctx.font = '500 13px system-ui, sans-serif';
    ctx.fillText('TIME LEFT', W - 24, 58);
    ctx.textAlign = 'left';
    for (let i = 0; i < COURSE.LIVES; i++) {
      ctx.fillStyle = i < world.lives ? PALETTE.HUD_GOOD : 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.moveTo(W - 196 + i * 26, 66);
      ctx.lineTo(W - 184 + i * 26, 66);
      ctx.lineTo(W - 190 + i * 26, 56);
      ctx.closePath();
      ctx.fill();
    }
    // Altitude and speed tapes, left and right edges.
    const altFt = Math.round(p.y * 3.281);
    const spdKt = Math.round(p.speed * 1.944);
    panel(ctx, 12, 150, 74, 120);
    ctx.fillStyle = PALETTE.HUD_DIM;
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText('ALT FT', 22, 168);
    ctx.fillStyle = PALETTE.HUD_TEXT;
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText(String(altFt), 22, 194);
    ctx.fillStyle = PALETTE.HUD_DIM;
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText('SPD KT', 22, 224);
    ctx.fillStyle = PALETTE.HUD_TEXT;
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText(String(spdKt), 22, 250);
    // Throttle and boost, bottom centre.
    panel(ctx, W / 2 - 130, SKY.VIEW_H - 44, 260, 32);
    ctx.fillStyle = PALETTE.HUD_DIM;
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText('THR', W / 2 - 118, SKY.VIEW_H - 22);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(W / 2 - 82, SKY.VIEW_H - 32, 96, 10);
    ctx.fillStyle = PALETTE.HUD_GOOD;
    ctx.fillRect(W / 2 - 82, SKY.VIEW_H - 32, 96 * p.throttle, 10);
    ctx.fillStyle = PALETTE.HUD_DIM;
    ctx.fillText('BOOST', W / 2 + 24, SKY.VIEW_H - 22);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(W / 2 + 68, SKY.VIEW_H - 32, 50, 10);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(W / 2 + 68, SKY.VIEW_H - 32, 50 * (p.boost / COURSE.BOOST_MAX), 10);
    // Combo badge.
    if (world.combo > 1) {
      ctx.fillStyle = PALETTE.HUD_GOOD;
      ctx.font = '700 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('COMBO x' + world.combo, W / 2, 96);
    }
    // Flash messages, centre — only while flying; a finished screen has its
    // own words and should not have a stale warning across it.
    if (screen === 'play') {
      ctx.textAlign = 'center';
      let fy = 128;
      for (let i = 0; i < world.flashes.length; i++) {
        const f = world.flashes[i];
        const a = clamp(1.6 - f.t / 1.5, 0, 1);
        ctx.globalAlpha = a;
        ctx.font = '700 22px system-ui, sans-serif';
        ctx.fillStyle = f.kind === 'bad' ? PALETTE.HUD_WARN : f.kind === 'good' ? PALETTE.HUD_GOOD : PALETTE.HUD_TEXT;
        ctx.fillText(f.text, W / 2, fy);
        fy += 30;
      }
      ctx.globalAlpha = 1;
    }
    // Next-ring edge arrow when the next ring is off screen.
    const next = world.nextRing();
    if (next !== null) {
      const pr = project(world, next.x, next.y, next.z);
      if (pr !== null && (pr.sx < 40 || pr.sx > W - 40 || pr.sy < 60 || pr.sy > SKY.VIEW_H - 60)) {
        const ax = clamp(pr.sx, 60, W - 60);
        const ay = clamp(pr.sy, 80, SKY.VIEW_H - 80);
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(Math.atan2(pr.sy - SKY.VIEW_H / 2, pr.sx - W / 2));
        ctx.fillStyle = PALETTE.RING_NEXT;
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(-8, -9);
        ctx.lineTo(-8, 9);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }

  function overlayPanel(ctx, title, lines, accent) {
    const W = SKY.VIEW_W;
    const H = SKY.VIEW_H;
    ctx.fillStyle = 'rgba(6, 10, 24, 0.62)';
    ctx.fillRect(0, 0, W, H);
    panel(ctx, W / 2 - 250, 84, 500, 372);
    ctx.textAlign = 'center';
    ctx.fillStyle = accent || PALETTE.HUD_TEXT;
    ctx.font = '800 40px system-ui, sans-serif';
    ctx.fillText(title, W / 2, 142);
    ctx.fillStyle = PALETTE.HUD_TEXT;
    ctx.font = '500 16px system-ui, sans-serif';
    let y = 182;
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], W / 2, y);
      y += 26;
    }
  }

  function drawTitle(ctx, world) {
    overlayPanel(ctx, 'SKY RINGS', [
      'Fly the jet through every glowing ring.',
      'Dodge the mountains and the balloons — three crashes ends the flight.',
      '',
      'STEER  ← →  or  A / D        CLIMB / DIVE  ↑ ↓  or  W / S',
      'THROTTLE  Shift up / Ctrl down        BOOST  Space (hold)',
      'MOUSE / TOUCH  drag to steer        P pause     R restart     M mute',
      '',
      'Rings pay 100 × your combo. Near misses pay 25.',
      'Finish the course before the clock runs out.',
    ], PALETTE.HUD_GOOD);
    ctx.fillStyle = PALETTE.HUD_GOOD;
    ctx.font = '700 19px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PRESS ENTER OR CLICK TO FLY', SKY.VIEW_W / 2, 424);
    if (world.best > 0) {
      ctx.fillStyle = PALETTE.HUD_DIM;
      ctx.font = '500 15px system-ui, sans-serif';
      ctx.fillText('BEST SCORE  ' + world.best, SKY.VIEW_W / 2, 452);
    }
  }

  function drawPaused(ctx) {
    overlayPanel(ctx, 'PAUSED', [
      'Take a breath. The sky will wait.',
      '',
      'P or Esc — keep flying',
      'R — restart this level',
    ], PALETTE.HUD_TEXT);
  }

  function drawLevelClear(ctx, world) {
    overlayPanel(ctx, 'LEVEL ' + world.level + ' CLEAR!', [
      'Course complete — ' + world.ringsPassed + ' rings through, ' + world.ringsMissed + ' missed.',
      'Best combo x' + world.bestCombo + '  ·  Score ' + world.score,
      '',
      'Next level flies faster, winds harder,',
      'and hides more peaks and balloons.',
      '',
      'PRESS ENTER FOR LEVEL ' + (world.level + 1),
    ], PALETTE.HUD_GOOD);
  }

  function drawGameOver(ctx, world) {
    const isBest = world.score >= (world.best || 0) && world.score > 0;
    overlayPanel(ctx, 'FLIGHT OVER', [
      'Final score  ' + world.score + (isBest ? '  —  NEW BEST!' : '  ·  Best ' + (world.best || 0)),
      'Level ' + world.level + '  ·  ' + world.ringsPassed + ' rings through  ·  ' + Math.round(world.distance) + ' m flown',
      '',
      'The sky keeps the rings. Come back and take them.',
      '',
      'PRESS ENTER OR R TO FLY AGAIN',
    ], PALETTE.HUD_WARN);
  }

  /** React to a world event with particles or a shake. */
  function onEvent(e, world) {
    if (e.type === EVENT_RING) {
      const next = world.nextRing();
      const target = next !== null ? next : world.rings[world.rings.length - 1];
      if (target !== undefined) {
        const pr = project(world, target.x, target.y, target.z);
        if (pr !== null) spawnBurst(pr.sx, pr.sy, PALETTE.RING, 26);
        else spawnBurst(SKY.VIEW_W / 2, SKY.VIEW_H * 0.4, PALETTE.RING, 26);
      }
    }
    if (e.type === EVENT_CRASH) {
      spawnBurst(SKY.VIEW_W / 2, SKY.VIEW_H * 0.62, '#ff7b54', 60);
      spawnBurst(SKY.VIEW_W / 2, SKY.VIEW_H * 0.62, '#5b4636', 30);
    }
  }

  /** Draw one frame. `screen` is title | play | paused | level | over. */
  function draw(ctx, world, screen, dt, time) {
    ctx.save();
    ctx.clearRect(0, 0, SKY.VIEW_W, SKY.VIEW_H);
    drawSky(ctx, world, time);
    drawRidge(ctx, world, 30, 78, PALETTE.FAR_RIDGE, 0.25);
    drawRidge(ctx, world, 12, 52, PALETTE.NEAR_RIDGE, 0.5);
    drawGround(ctx, world);
    // Hazards and rings, farthest first so near things overlap them.
    const next = world.nextRing();
    const items = [];
    for (let i = 0; i < world.peaks.length; i++) items.push({ rz: world.peaks[i].z - world.player.z, kind: 'peak', ref: world.peaks[i] });
    for (let i = 0; i < world.balloons.length; i++) items.push({ rz: world.balloons[i].z - world.player.z, kind: 'balloon', ref: world.balloons[i] });
    for (let i = 0; i < world.rings.length; i++) {
      if (world.rings[i].state === 'passed') continue;
      items.push({ rz: world.rings[i].z - world.player.z, kind: 'ring', ref: world.rings[i] });
    }
    items.sort((a, b) => b.rz - a.rz);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.rz < 0 || it.rz > SKY.VIEW_DIST) continue;
      if (it.kind === 'peak') drawPeak(ctx, world, it.ref);
      else if (it.kind === 'balloon') drawBalloon(ctx, world, it.ref, time);
      else drawRing(ctx, world, it.ref, it.ref === next);
    }
    drawPlaneShadow(ctx, world);
    if (screen !== 'over') drawPlane(ctx, world, time);
    drawParticles(ctx, dt);
    // Vignette: darken the frame's edges a little.
    const vig = ctx.createRadialGradient(SKY.VIEW_W / 2, SKY.VIEW_H / 2, SKY.VIEW_H * 0.45, SKY.VIEW_W / 2, SKY.VIEW_H / 2, SKY.VIEW_H * 0.95);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(4, 8, 20, 0.35)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, SKY.VIEW_W, SKY.VIEW_H);
    ctx.restore();

    if (screen === 'play' || screen === 'paused' || screen === 'level' || screen === 'over') drawHud(ctx, world, screen);
    if (screen === 'title') drawTitle(ctx, world);
    else if (screen === 'paused') drawPaused(ctx);
    else if (screen === 'level') drawLevelClear(ctx, world);
    else if (screen === 'over') drawGameOver(ctx, world);
    if (screen === 'play') {
      ctx.fillStyle = PALETTE.HUD_DIM;
      ctx.font = '500 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Arrows steer · Shift throttle · Space boost · P pause', 12, SKY.VIEW_H - 12);
    }
  }

  return { draw, onEvent, project, spawnBurst };
}
