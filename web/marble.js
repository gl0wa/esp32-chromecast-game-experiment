'use strict';

function createMarble() {
  const { sin, cos, abs, max, min, floor, hypot, PI } = Math;
  const TAU = PI * 2;
  const NEAR = 1.2;
  const HALF_W = 5.4;
  const RADIUS = 0.96;
  const STEP = 6.2;
  const SEGS = 17;
  const GOAL = 10;

  const rainbow = ['#ff4d6d', '#ff9f1c', gold, '#2ee59d', '#33c9ff', '#9b72ff', '#ff75c3'];
  const courses = [
    {
      name: 'Toybox Track',
      skyA: '#2aaeff', skyB: '#fff2bf',
      laneA: '#fff3cf', laneB: '#f6c873', seam: '#ff6f61',
      railIn: '#2cd4a7', railTop: '#ff6f61', post: '#ffe066', pillar: '#7bb5e8',
      bumpA: '#ff5d6c', bumpB: gold, decal: '#2cd4a7', orb: '#ffdf6b',
      curveA: 9.2, curveB: 4.1, hillA: 3.1, hillB: 1.5, speed: 24
    },
    {
      name: 'Candy Cascade',
      skyA: '#ff85b3', skyB: '#ffe9cc',
      laneA: '#fff5f8', laneB: '#ffb5d1', seam: '#27d7cc',
      railIn: '#26d6c9', railTop: '#ffd94a', post: '#ff699e', pillar: '#c48de6',
      bumpA: '#24d6cb', bumpB: '#ff5d9e', decal: '#ff85b3', orb: '#fff7e0',
      curveA: 10.6, curveB: 4.8, hillA: 3.7, hillB: 1.8, speed: 26
    },
    {
      name: 'Aurora Spiral',
      skyA: '#171c56', skyB: '#4e2f8f',
      laneA: '#dfd2ff', laneB: '#9aa8ff', seam: '#36f1e4',
      railIn: '#32ebe0', railTop: gold, post: '#ff70cc', pillar: '#312b73',
      bumpA: '#ff6ad5', bumpB: '#32ebe0', decal: '#ffcf48', orb: '#e9fbff',
      curveA: 11.8, curveB: 5.5, hillA: 4.2, hillB: 2.1, speed: 28
    }
  ];

  let stage = 0, progress = 0, party = 0, streak = 0, comboTimer = 0;
  let dist = 0, spawnS = 26, wave = 0;
  let lat = 0, latV = 0, jumpH = 0, jumpV = 0, grounded = true;
  let boostHeld = false, upHeld = false, turbo = 0, padBoost = 0;
  let roll = 0, squash = 0, bumpFlash = 0, camRoll = 0, camShake = 0;
  let aimX = 0, aimY = 0, paintIdx = 4, paintTimer = 0, paintGlow = 0;
  let course = courses[0];

  const props = [];
  const sparks = [];
  const trail = [];

  // Smooth, continuous 3D ribbon centerline for the active course.
  function trackX(s) {
    return course.curveA * sin(s * 0.025 + stage * 0.9) +
           course.curveB * sin(s * 0.059 + 1.3 + stage);
  }
  function trackY(s) {
    return course.hillA * sin(s * 0.033 + 0.4) +
           course.hillB * cos(s * 0.071 + stage * 1.1);
  }
  function slopeX(s) {
    return course.curveA * 0.025 * cos(s * 0.025 + stage * 0.9) +
           course.curveB * 0.059 * cos(s * 0.059 + 1.3 + stage);
  }
  function slopeY(s) {
    return course.hillA * 0.033 * cos(s * 0.033 + 0.4) -
           course.hillB * 0.071 * sin(s * 0.071 + stage * 1.1);
  }
  function bankAt(s) {
    return clamp(-slopeX(s) * 0.46, -0.27, 0.27);
  }

  function burst(sx, sy, n, big, paletteArr) {
    const colors = paletteArr || rainbow;
    for (let i = 0; i < n; i++) {
      const a = (i * 2.399) + Math.random() * 0.4;
      const spd = (big ? 240 + Math.random() * 680 : 110 + Math.random() * 270);
      sparks.push({
        x: sx, y: sy,
        dx: cos(a) * spd,
        dy: sin(a) * spd - (big ? 290 : 160),
        life: big ? 1.1 + Math.random() * 0.7 : 0.35 + Math.random() * 0.3,
        max: big ? 1.8 : 0.65,
        sz: big ? 8 + (i % 3) * 3 : 6 + (i % 2) * 3,
        color: colors[i % colors.length]
      });
    }
    if (sparks.length > 160) sparks.splice(0, sparks.length - 160);
  }

  function populate() {
    while (spawnS < dist + 145) {
      const s = spawnS;
      const lane = sin(wave * 1.47 + stage * 1.1) * 3.1;
      const pattern = wave % 6;

      if (pattern === 0) {
        // Line of 3 golden stars curving along the track.
        for (let k = 0; k < 3; k++) {
          props.push({
            kind: 'star', s: s + k * 6.5,
            lat: clamp(lane + sin(k * 0.9) * 1.4, -3.5, 3.5),
            h: k === 1 ? 1.9 : 1.15
          });
        }
        spawnS += 24;
      } else if (pattern === 1) {
        // Speed chevron pad leading toward a playful star.
        props.push({ kind: 'pad', s, lat: clamp(lane * 0.6, -2.5, 2.5), h: 0.05 });
        props.push({ kind: 'star', s: s + 11, lat: clamp(lane * 0.6, -2.5, 2.5), h: 1.25 });
        spawnS += 22;
      } else if (pattern === 2) {
        // Launch ramp + elevated golden star arc!
        const rl = clamp(lane * 0.45, -1.8, 1.8);
        props.push({ kind: 'ramp', s, lat: rl, h: 0.06, used: false });
        props.push({ kind: 'star', s: s + 9, lat: rl, h: 3.4 });
        props.push({ kind: 'star', s: s + 15.5, lat: rl, h: 4.5 });
        props.push({ kind: 'star', s: s + 22, lat: rl, h: 3.2 });
        spawnS += 31;
      } else if (pattern === 3) {
        // Cheerful bouncy pinball bumper duo + bonus star in the gap.
        const side = wave % 12 < 6 ? 1 : -1;
        props.push({ kind: 'bumper', s, lat: -2.4 * side, h: 0, hit: 0 });
        props.push({ kind: 'bumper', s: s + 9, lat: 2.3 * side, h: 0, hit: 0 });
        props.push({ kind: 'star', s: s + 4.5, lat: 0.2 * side, h: 1.3 });
        spawnS += 23;
      } else if (pattern === 4) {
        // Rainbow bonus gate spanning the track!
        props.push({ kind: 'gate', s: s + 4, lat: 0, h: 0 });
        props.push({ kind: 'pad', s: s - 4, lat: 0, h: 0.05 });
        spawnS += 23;
      } else {
        // Bumper + high star for optional hop joy.
        props.push({ kind: 'bumper', s, lat: clamp(lane * 0.6, -2.6, 2.6), h: 0, hit: 0 });
        props.push({ kind: 'star', s: s + 4, lat: clamp(-lane * 0.7, -3.2, 3.2), h: 2.7 });
        props.push({ kind: 'star', s: s + 11, lat: clamp(-lane * 0.4, -2.8, 2.8), h: 1.2 });
        spawnS += 22;
      }
      wave++;
    }
  }

  function advanceObjective(pts, isGate) {
    score += pts;
    streak++;
    comboTimer = 3.2;
    if (isGate) {
      sounds.play('spring', 1.18, 0.2);
      sounds.play('spark', 1.25, 0.1);
      padBoost = max(padBoost, 0.85);
    } else {
      sounds.play('spark', 1 + min(streak, 10) * 0.055, 0.09);
    }
    if (++progress >= GOAL) {
      progress = GOAL;
      sounds.play('party', 1, 0.8);
      party = 1.85;
      score += 5 + stage * 2;
      burst(0, -40, 88, true);
      props.length = 0;
    }
  }

  populate();

  function update(dt, p) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    course = courses[stage];

    const px = Number.isFinite(p.x) ? p.x : 0;
    const py = Number.isFinite(p.y) ? p.y : 0;
    const pu = Number.isFinite(p.u) ? p.u : 0;
    const pv = Number.isFinite(p.v) ? p.v : 0;

    // Turbo boost (right shoulder / Space)
    if (p.b && !boostHeld) sounds.play('whoosh', 1.15, 0.65);
    boostHeld = !!p.b;
    padBoost = max(0, padBoost - dt);
    const boostTarget = (boostHeld || padBoost > 0) ? 1 : 0;
    turbo += (boostTarget - turbo) * min(1, dt * 7);

    // Right stick: playful floating magnet/color-paint cursor + gentle camera peek
    const rMag = hypot(pu, pv);
    aimX += (pu - aimX) * min(1, dt * 7);
    aimY += (pv - aimY) * min(1, dt * 7);
    if (rMag > 0.25) {
      paintGlow = min(1, paintGlow + dt * 4);
      paintTimer += dt * (1.8 + rMag * 2.4);
      if (paintTimer >= 1) {
        paintTimer -= 1;
        paintIdx = (paintIdx + 1) % rainbow.length;
      }
    } else {
      paintGlow = max(0, paintGlow - dt * 2.5);
    }

    // Forward speed with gentle left-stick Y throttle/brake feel
    const throttle = -py * 7.5;
    const fwdSpeed = max(14, course.speed + throttle + turbo * 17.5);
    dist += fwdSpeed * dt;
    roll += (fwdSpeed * dt) / RADIUS;

    // Lateral steering + gentle centrifugal curve feel
    const curvePush = -slopeX(dist) * fwdSpeed * 0.17;
    const targetLatV = px * 15.5 + curvePush;
    latV += (targetLatV - latV) * min(1, dt * 8.5);
    if (abs(px) < 0.08) latV *= max(0, 1 - dt * 1.4);
    lat += latV * dt;

    // Curved guardrail bounce (never fall off, never lose!)
    const wall = HALF_W - RADIUS * 0.88;
    if (abs(lat) > wall) {
      const side = lat > 0 ? 1 : -1;
      lat = side * wall;
      if (abs(latV) > 2.2) {
        sounds.play('thunk', 0.92 + Math.random() * 0.18, 0.16);
        burst(side * 125, 118, 8, false, [course.railTop, '#fff9df', rainbow[paintIdx]]);
        camShake = max(camShake, 0.28);
      }
      latV = -side * max(4.2, abs(latV) * 0.58);
      squash = max(squash, 0.18);
    }

    // Marble Hop (left shoulder / pressA / pressing up hard on rising edge)
    const upHard = py < -0.78;
    const wantJump = p.pressA || (upHard && !upHeld);
    upHeld = upHard;
    if (grounded && wantJump && party <= 0) {
      jumpV = 12.6;
      grounded = false;
      squash = -0.22;
      sounds.play('spring', 1.15, 0.25);
      burst(0, 152, 8, false, [cream, rainbow[paintIdx]]);
    }
    if (!grounded) {
      jumpV -= 28.5 * dt;
      jumpH += jumpV * dt;
      if (jumpH <= 0) {
        if (jumpV < -5.2) {
          sounds.play('thunk', 0.82, 0.22);
          squash = max(squash, min(0.32, -jumpV * 0.022));
          camShake = max(camShake, min(0.35, -jumpV * 0.022));
          burst(0, 158, 7, false, [cream, course.laneB]);
        }
        jumpH = 0;
        jumpV = 0;
        grounded = true;
      }
    }

    // Decay feedback timers
    squash *= max(0, 1 - dt * 10);
    bumpFlash = max(0, bumpFlash - dt * 3.5);
    camShake = max(0, camShake - dt * 2.2);
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) streak = 0;
    }
    const targetRoll = bankAt(dist) * 0.72 - latV * 0.008;
    camRoll += (targetRoll - camRoll) * min(1, dt * 6);

    // Record ribbon trail history
    trail.unshift({ s: dist, lat, h: RADIUS + jumpH, c: turbo > 0.2 ? floor(time * 16) % 7 : paintIdx });
    if (trail.length > 14) trail.pop();

    // Update particles (screen-space relative to marble hub)
    for (let i = sparks.length - 1; i >= 0; i--) {
      const f = sparks[i];
      f.x += f.dx * dt;
      f.y += f.dy * dt;
      f.dy += 620 * dt;
      if ((f.life -= dt) <= 0) sparks.splice(i, 1);
    }

    // Celebration pause before advancing to next course
    if (party > 0) {
      party -= dt;
      if (party <= 0) {
        stage = (stage + 1) % courses.length;
        course = courses[stage];
        progress = 0;
        wave = 0;
        streak = 0;
        spawnS = dist + 28;
        props.length = 0;
        populate();
      }
      return;
    }

    populate();

    // Magnetic aim target in track coordinates when player tilts right stick
    const magOn = rMag > 0.2;
    const magLat = clamp(lat + aimX * 3.9, -HALF_W + 0.5, HALF_W - 0.5);
    const magH = max(0.8, 1.3 + jumpH - aimY * 2.4);

    for (let i = props.length - 1; i >= 0; i--) {
      const o = props[i];
      const ds = o.s - dist;
      if (ds < -10) {
        props.splice(i, 1);
        continue;
      }
      if (o.kind === 'bumper' && o.hit > 0) o.hit = max(0, o.hit - dt * 4);

      if (o.kind === 'star') {
        if (magOn && ds > -1.5 && ds < 26 && abs(o.lat - magLat) < 3.6 && abs(o.h - magH) < 3.6) {
          const pull = min(1, dt * 6.5);
          o.lat += (lat - o.lat) * pull;
          o.h += (RADIUS + jumpH - o.h) * pull;
        }
        if (abs(ds) < 2.1 && abs(o.lat - lat) < 2.15 && abs(o.h - (RADIUS + jumpH)) < 2.25) {
          props.splice(i, 1);
          burst((o.lat - lat) * 35, 110 - (o.h - jumpH) * 28, 12, false, [gold, cream, rainbow[paintIdx]]);
          advanceObjective(1 + (streak >= 3 ? 1 : 0), false);
          if (party > 0) break;
        }
      } else if (o.kind === 'gate') {
        if (abs(ds) < 2.0) {
          props.splice(i, 1);
          burst(0, 65, 22, false);
          advanceObjective(2, true);
          if (party > 0) break;
        }
      } else if (o.kind === 'pad') {
        if (abs(ds) < 2.4 && abs(o.lat - lat) < 2.3 && jumpH < 1.1) {
          props.splice(i, 1);
          padBoost = 1.25;
          score += 1;
          sounds.play('whoosh', 1.28, 0.45);
          burst(0, 140, 12, false, [course.decal, cream, gold]);
        }
      } else if (o.kind === 'ramp') {
        if (!o.used && abs(ds) < 2.2 && abs(o.lat - lat) < 2.45 && jumpH < 1.3) {
          o.used = true;
          jumpV = 17.8;
          grounded = false;
          squash = -0.26;
          score += 1;
          sounds.play('spring', 1.05, 0.25);
          burst(0, 130, 14, false, [gold, cream, rainbow[paintIdx]]);
        }
      } else if (o.kind === 'bumper') {
        if (o.hit <= 0.1 && abs(ds) < 1.9 && abs(o.lat - lat) < 1.95 && jumpH < 2.1) {
          o.hit = 1;
          const push = lat >= o.lat ? 1 : -1;
          latV = push * 13.5;
          lat = clamp(lat + push * 0.55, -wall, wall);
          if (grounded) {
            jumpV = 7.4;
            grounded = false;
          } else {
            jumpV = max(jumpV, 6.2);
          }
          bumpFlash = 1;
          camShake = 0.42;
          squash = 0.26;
          streak++;
          comboTimer = 3.0;
          score += 2;
          sounds.play('pop', 1.18 + min(streak, 8) * 0.04, 0.09);
          sounds.play('spring', 1.32, 0.24);
          burst((o.lat - lat) * 42, 118, 14, false, [course.bumpA, course.bumpB, cream]);
        }
      }
    }
  }

  // ---- Fast pooled 3D projection with clean near-plane clipping ----
  const vPool = [];
  let vUsed = 0;
  let eyeX = 0, eyeY = 0, eyeS = 0, yawX = 0, yawY = 0, lens = 700;

  function project(wx, wy, wz) {
    const p = vPool[vUsed] || (vPool[vUsed] = { x: 0, y: 0, z: 0, s: 0, t: 0 });
    vUsed++;
    const dz = wz - eyeS;
    p.x = (wx - eyeX) - yawX * dz;
    p.y = (eyeY - wy) + yawY * dz;
    p.z = dz;
    const inv = lens / max(NEAR, dz);
    p.s = p.x * inv;
    p.t = p.y * inv;
    return p;
  }

  function trackPt(s, l, h) {
    const cx = trackX(s), cy = trackY(s);
    const b = bankAt(s), cb = cos(b), sb = sin(b);
    return project(cx + l * cb - h * sb, cy + l * sb + h * cb, s);
  }

  function edge(a, b, started) {
    const az = a.z, bz = b.z;
    if (az < NEAR && bz < NEAR) return started;
    if ((az < NEAR) !== (bz < NEAR)) {
      const k = (NEAR - az) / (bz - az);
      const x = lens * (a.x + k * (b.x - a.x)) / NEAR;
      const y = lens * (a.y + k * (b.y - a.y)) / NEAR;
      if (started) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      started = true;
    }
    if (bz >= NEAR) {
      if (started) ctx.lineTo(b.s, b.t); else ctx.moveTo(b.s, b.t);
      started = true;
    }
    return started;
  }

  function quad(color, a, b, c, d, stroke, width = 1) {
    if (a.z < NEAR && b.z < NEAR && c.z < NEAR && d.z < NEAR) return;
    if (a.z >= NEAR && b.z >= NEAR && c.z >= NEAR && d.z >= NEAR) {
      if (min(a.s, b.s, c.s, d.s) > 760 || max(a.s, b.s, c.s, d.s) < -760) return;
      if (min(a.t, b.t, c.t, d.t) > 540 || max(a.t, b.t, c.t, d.t) < -420) return;
    }
    ctx.beginPath();
    let st = edge(d, a, false);
    st = edge(a, b, st);
    st = edge(b, c, st);
    edge(c, d, st);
    ctx.closePath();
    shape(color, stroke || color, stroke ? width : 0.7);
  }

  function drawBackdrop() {
    const sky = ctx.createLinearGradient(0, 0, 0, 440);
    sky.addColorStop(0, course.skyA);
    sky.addColorStop(1, course.skyB);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1280, 720);

    // Subtle distant celestial body / glowing sun
    if (stage === 2) {
      // Twinkling starfield + glowing aurora ribbons
      for (let i = 0; i < 24; i++) {
        const sx = (i * 197 + 40) % 1280;
        const sy = (i * 89 + 22) % 290;
        const sr = 1.5 + 1.1 * sin(time * 2.5 + i);
        oval(sx, sy, sr, sr, cream);
      }
      for (let r = 0; r < 2; r++) {
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) {
          const x = i * 160;
          const y = 115 + r * 52 + sin(i * 0.85 + time * 0.6 + r * 2) * 34;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        shape(null, r ? '#36f1e444' : '#ff70cc3d', 30);
      }
      oval(980, 118, 44, 44, '#fff6c9');
      oval(994, 110, 38, 38, '#282369');
    } else {
      const sunX = stage === 0 ? 1010 : 280;
      const sunY = stage === 0 ? 115 : 150;
      oval(sunX, sunY, 84, 84, '#ffffff38');
      oval(sunX, sunY, 54, 54, stage === 0 ? '#ffeb78' : '#fff5de');
      // Soft floating clouds
      for (let i = 0; i < 4; i++) {
        const cx = ((i * 360 - dist * 0.5) % 1520 + 1520) % 1520 - 120;
        const cy = 95 + (i % 2) * 62;
        oval(cx, cy, 62, 24, stage === 0 ? '#ffffffd8' : '#fff0f5d8');
        oval(cx - 24, cy - 10, 34, 24, stage === 0 ? '#ffffffd8' : '#fff0f5d8');
        oval(cx + 22, cy - 8, 30, 22, stage === 0 ? '#ffffffd8' : '#fff0f5d8');
      }
    }

    // Floating scenic silhouettes far below the elevated track
    const gap = 34;
    const baseIdx = floor((dist - 10) / gap);
    for (let j = 3; j >= 0; j--) {
      const idx = baseIdx + j;
      const wz = idx * gap;
      if (wz - eyeS < 18) continue;
      const side = idx % 2 ? 1 : -1;
      const wx = trackX(wz) + side * (21 + (idx * 7 % 10));
      const wy = trackY(wz) - 10 + sin(time * 0.8 + idx) * 1.4;
      const a = clamp((132 - (wz - eyeS)) / 50, 0, 0.9);
      ctx.globalAlpha = a;
      const p = project(wx, wy, wz);
      const r = lens * 3.8 / max(NEAR, p.z);
      if (stage === 0) {
        // Colorful toybox blocks
        const c1 = rainbow[abs(idx) % rainbow.length];
        ctx.beginPath();
        ctx.rect(p.s - r, p.t - r, r * 2, r * 2);
        shape(c1, ink, max(1.2, r * 0.08));
        ctx.beginPath();
        ctx.rect(p.s - r * 0.55, p.t - r * 0.55, r * 1.1, r * 1.1);
        shape('#ffffff44');
      } else if (stage === 1) {
        // Pastel candy spheres / lollipops
        oval(p.s, p.t, r, r, rainbow[(abs(idx) + 2) % rainbow.length], cream, max(1, r * 0.1));
        oval(p.s - r * 0.3, p.t - r * 0.3, r * 0.25, r * 0.18, '#ffffff99');
      } else {
        // Glowing floating crystal diamonds
        ctx.beginPath();
        ctx.moveTo(p.s, p.t - r * 1.45);
        ctx.lineTo(p.s + r * 0.9, p.t);
        ctx.lineTo(p.s, p.t + r * 1.45);
        ctx.lineTo(p.s - r * 0.9, p.t);
        ctx.closePath();
        shape(idx % 3 ? '#6c5ce7bb' : '#32ebe0aa', '#e9fbff', 1.4);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawProp(o) {
    const z = o.s - eyeS;
    if (z < NEAR + 0.3 || z > 112) return;
    const alpha = clamp((112 - z) / 28, 0, 1);
    ctx.globalAlpha = alpha;
    const rScale = lens / max(NEAR, z);

    if (o.kind === 'pad') {
      // Glowing embedded speed chevron pad on track deck
      const s0 = o.s - 2.1, s1 = o.s + 2.1;
      for (let k = 0; k < 2; k++) {
        const ks = s0 + k * 2.1;
        const pL = trackPt(ks, o.lat - 1.5, 0.08);
        const pM = trackPt(ks + 1.55, o.lat, 0.08);
        const pR = trackPt(ks, o.lat + 1.5, 0.08);
        const pI = trackPt(ks + 0.72, o.lat, 0.08);
        const glow = (floor(time * 8) % 2 === k) ? gold : course.decal;
        quad(glow, pL, pM, pR, pI, cream, max(0.8, rScale * 0.04));
      }
    } else if (o.kind === 'ramp') {
      // Sculpted 3D launch ramp wedge
      const l0 = o.lat - 1.85, l1 = o.lat + 1.85;
      const a = trackPt(o.s - 2.4, l0, 0.05);
      const b = trackPt(o.s - 2.4, l1, 0.05);
      const c = trackPt(o.s + 2.2, l1, 1.55);
      const d = trackPt(o.s + 2.2, l0, 1.55);
      const f = trackPt(o.s + 2.2, l0, 0.05);
      const g = trackPt(o.s + 2.2, l1, 0.05);
      quad(gold, a, b, c, d, ink, max(1.2, rScale * 0.08));
      quad('#ff7a59', d, c, g, f, ink, max(1, rScale * 0.06));
      quad(cream, trackPt(o.s - 0.8, o.lat - 0.7, 0.56), trackPt(o.s - 0.8, o.lat + 0.7, 0.56),
                  trackPt(o.s + 1.4, o.lat, 1.29), trackPt(o.s + 1.4, o.lat, 1.29));
    } else if (o.kind === 'bumper') {
      // Bouncy pinball bumper dome
      const base = trackPt(o.s, o.lat, 0.12);
      const top = trackPt(o.s, o.lat, 1.2 + o.hit * 0.25);
      const br = rScale * (1.28 + o.hit * 0.28);
      oval(base.s, base.t, br * 1.15, br * 0.48, '#163d6044');
      oval(top.s, top.t, br, br * 0.85, o.hit > 0.25 ? '#ffffff' : course.bumpA, ink, max(1.2, rScale * 0.09));
      oval(top.s, top.t - br * 0.08, br * 0.62, br * 0.5, course.bumpB, cream, max(1, rScale * 0.06));
      oval(top.s - br * 0.22, top.t - br * 0.25, br * 0.2, br * 0.13, '#ffffffcc');
    } else if (o.kind === 'star') {
      // Spinning golden star with soft grounded shadow
      const sh = trackPt(o.s, o.lat, 0.06);
      const shR = rScale * clamp(0.85 - o.h * 0.09, 0.28, 0.8);
      oval(sh.s, sh.t, shR, shR * 0.34, '#18295a38');
      const bob = o.h + sin(time * 4 + o.s * 0.4) * 0.22;
      const p = trackPt(o.s, o.lat, bob);
      const sr = rScale * 1.15;
      const spinX = max(0.32, abs(cos(time * 3.1 + o.s * 0.25)));
      ctx.save();
      ctx.translate(p.s, p.t);
      ctx.scale(spinX, 1);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = i * PI / 5;
        const rad = sr * (i % 2 ? 0.5 : 1);
        ctx.lineTo(sin(ang) * rad, -cos(ang) * rad);
      }
      ctx.closePath();
      shape(gold, '#e68617', max(1.2, sr * 0.13));
      oval(-sr * 0.2, -sr * 0.1, sr * 0.16, sr * 0.1, cream);
      ctx.restore();
    } else if (o.kind === 'gate') {
      // Wide rainbow bonus arch spanning across the track!
      const cPt = trackPt(o.s, 0, 0.2);
      const archW = rScale * HALF_W * 0.96;
      const archH = rScale * 6.2;
      ctx.beginPath();
      ctx.ellipse(cPt.s, cPt.t, archW, archH, bankAt(o.s) * 0.5, PI, TAU);
      shape(null, ink, max(4, rScale * 1.18));
      for (let k = 0; k < 7; k++) {
        ctx.beginPath();
        ctx.ellipse(cPt.s, cPt.t, archW, archH, bankAt(o.s) * 0.5,
                    PI + k * PI / 7, PI + (k + 1) * PI / 7);
        shape(null, rainbow[(k + floor(time * 5)) % 7], max(2.2, rScale * 0.72));
      }
      const pL = trackPt(o.s, -HALF_W + 0.15, 0.15);
      const pR = trackPt(o.s, HALF_W - 0.15, 0.15);
      const pr = rScale * 0.62;
      oval(pL.s, pL.t, pr, pr, gold, ink, max(1, rScale * 0.08));
      oval(pR.s, pR.t, pr, pr, gold, ink, max(1, rScale * 0.08));
    }
    ctx.globalAlpha = 1;
  }

  function drawMarble() {
    // Grounded drop shadow directly beneath the marble on the track
    const sh = trackPt(dist, lat, 0.06);
    const shScale = clamp(1 - jumpH * 0.12, 0.3, 1);
    const shR = lens * RADIUS * 1.18 * shScale / max(NEAR, sh.z);
    ctx.globalAlpha = 0.36 * shScale;
    oval(sh.s, sh.t, shR, shR * 0.38, '#132145');
    ctx.globalAlpha = 1;

    // Rainbow ribbon trail behind marble
    if (trail.length > 2) {
      for (let i = trail.length - 1; i >= 1; i--) {
        const tp = trail[i];
        const p = trackPt(tp.s - i * 0.25, tp.lat, tp.h);
        if (p.z < NEAR) continue;
        const frac = 1 - i / trail.length;
        const r = lens * RADIUS * (0.28 + 0.6 * frac) / p.z;
        ctx.globalAlpha = frac * (turbo > 0.15 ? 0.85 : 0.42 + paintGlow * 0.3);
        oval(p.s, p.t, r, r, rainbow[tp.c % rainbow.length]);
      }
      ctx.globalAlpha = 1;
    }

    // Glossy rolling 3D marble
    const m = trackPt(dist, lat, RADIUS + jumpH);
    if (m.z < NEAR) return;
    const mr = lens * RADIUS / m.z;
    const sx = 1 + squash * 0.55;
    const sy = 1 - squash * 0.5;
    const colMain = bumpFlash > 0.2 ? '#ffffff' : rainbow[paintIdx];
    const colAlt = rainbow[(paintIdx + 2) % rainbow.length];

    ctx.save();
    ctx.translate(m.s, m.t);
    ctx.scale(sx, sy);

    // Clip to sphere for rolling stripe bands
    ctx.beginPath();
    ctx.arc(0, 0, mr, 0, TAU);
    shape(colMain, null);
    ctx.save();
    ctx.clip();

    // Rolling equatorial band + crossing spin stripe
    const phase = roll % TAU;
    const spinShift = sin(phase) * mr * 0.78;
    const bandTilt = clamp(latV * 0.04, -0.5, 0.5);
    ctx.rotate(bandTilt);
    ctx.beginPath();
    ctx.ellipse(0, spinShift, mr * 1.15, mr * 0.34, 0, 0, TAU);
    shape(cream);
    ctx.beginPath();
    ctx.ellipse(0, -sin(phase + PI * 0.5) * mr * 0.78, mr * 1.15, mr * 0.28, 0, 0, TAU);
    shape(colAlt);
    // Crossing meridian swirl
    oval(cos(phase) * mr * 0.42, 0, mr * 0.22, mr * 1.15, '#ffffff55');

    // Bottom soft shadow crescent
    ctx.beginPath();
    ctx.arc(mr * 0.12, mr * 0.22, mr * 1.02, 0, TAU);
    shape(null, '#0f224738', mr * 0.36);

    ctx.restore();

    // Specular glossy highlight + bold ink outline
    oval(-mr * 0.34, -mr * 0.34, mr * 0.27, mr * 0.17, '#ffffffdf', null, -0.65);
    oval(mr * 0.22, -mr * 0.44, mr * 0.1, mr * 0.07, '#ffffffaa');
    ctx.beginPath();
    ctx.arc(0, 0, mr, 0, TAU);
    shape(null, ink, max(3, mr * 0.1));
    ctx.restore();

    // Right-stick floating magnet / color-paint cursor ahead on track
    if (paintGlow > 0.06 || abs(aimX) + abs(aimY) > 0.14) {
      const cLat = clamp(lat + aimX * 3.9, -HALF_W + 0.5, HALF_W - 0.5);
      const cH = max(0.8, 1.3 + jumpH - aimY * 2.4);
      const cp = trackPt(dist + 9, cLat, cH);
      const cr = lens * 1.1 / max(NEAR, cp.z);
      ctx.globalAlpha = 0.45 + paintGlow * 0.5;
      oval(cp.s, cp.t, cr, cr, null, rainbow[paintIdx], 5);
      oval(cp.s, cp.t, cr * 0.35, cr * 0.35, cream, ink, 2);
      ctx.globalAlpha = 1;
    }

    // Sparks / celebratory confetti
    for (let i = 0; i < sparks.length; i++) {
      const f = sparks[i];
      ctx.globalAlpha = clamp(f.life / f.max, 0, 1);
      ctx.fillStyle = f.color;
      ctx.fillRect(m.s + f.x, m.t - 115 + f.y, f.sz, f.sz * 1.35);
    }
    ctx.globalAlpha = 1;
  }

  function drawTrack() {
    const startIdx = floor((dist - 10) / STEP);
    const guardH = 1.42;
    const flare = 0.62;

    // Cache far row & near row points as we step back-to-front
    let prev = null;
    for (let j = SEGS; j >= 0; j--) {
      const idx = startIdx + j;
      const s = idx * STEP;
      const z = s - eyeS;
      const row = {
        s, idx, z,
        lOut: trackPt(s, -HALF_W - flare, guardH),
        lIn: trackPt(s, -HALF_W, 0),
        mid: trackPt(s, 0, 0),
        rIn: trackPt(s, HALF_W, 0),
        rOut: trackPt(s, HALF_W + flare, guardH)
      };

      if (prev && max(row.z, prev.z) >= NEAR) {
        const fade = clamp((114 - row.z) / 30, 0, 1);
        ctx.globalAlpha = fade;

        // Support pillars every 4th segment (drawn behind deck)
        if (idx % 4 === 0 && prev.z > 6) {
          const baseY = trackY(s) - 36;
          const cx = trackX(s), cy = trackY(s) - 0.35;
          const pl = project(cx - 1.3, cy, s);
          const pr = project(cx + 1.3, cy, s);
          const bl = project(cx - 1.3, baseY, s);
          const br = project(cx + 1.3, baseY, s);
          quad(course.pillar, pl, pr, br, bl);
        }

        // Checker / striped lane deck (2 quads per segment for crisp perspective speed!)
        const alt = abs(idx) % 2 === 0;
        const cL = alt ? course.laneA : course.laneB;
        const cR = alt ? course.laneB : course.laneA;
        quad(cL, row.lIn, row.mid, prev.mid, prev.lIn);
        quad(cR, row.mid, row.rIn, prev.rIn, prev.mid);

        // Bright center seam stripe every other segment
        if (alt) {
          const sl0 = trackPt(row.s + 1.0, -0.24, 0.03);
          const sr0 = trackPt(row.s + 1.0, 0.24, 0.03);
          const sl1 = trackPt(prev.s - 1.0, -0.24, 0.03);
          const sr1 = trackPt(prev.s - 1.0, 0.24, 0.03);
          quad(course.seam, sl0, sr0, sr1, sl1);
        }

        // Banked toy-chute guardrails (inner sloped walls + bold top rim stroke)
        const railCol = alt ? course.railIn : course.railTop;
        const rimCol = alt ? course.railTop : course.railIn;
        quad(railCol, row.lOut, row.lIn, prev.lIn, prev.lOut, rimCol, 1.4);
        quad(railCol, row.rIn, row.rOut, prev.rOut, prev.rIn, rimCol, 1.4);

        // Glowing side post caps every 2nd segment
        if (alt && row.z > 3.5 && row.z < 92) {
          const pr = clamp(lens * 0.42 / row.z, 2, 18);
          oval(row.lOut.s, row.lOut.t, pr, pr, course.post, ink, max(1, pr * 0.16));
          oval(row.rOut.s, row.rOut.t, pr, pr, course.post, ink, max(1, pr * 0.16));
        }
      }
      prev = row;
    }
    ctx.globalAlpha = 1;
  }

  function draw() {
    vUsed = 0;
    course = courses[stage];

    // Camera follows behind & above marble, subtly peeking & pulling back on turbo/jumps
    eyeS = dist - 10.6 - turbo * 1.9 - clamp(jumpH * 0.45, 0, 2.2);
    const lookS = dist + 17;
    const tx = trackX(dist), ty = trackY(dist);
    eyeX = tx + lat * 0.62 + aimX * 1.9 + (camShake > 0 ? sin(time * 55) * camShake * 0.4 : 0);
    eyeY = ty + 5.0 + jumpH * 0.56 - aimY * 0.9 + (camShake > 0 ? cos(time * 48) * camShake * 0.35 : 0);
    yawX = (trackX(lookS) - tx) / 17 * 0.52;
    yawY = (trackY(lookS) - ty) / 17 * 0.36;
    lens = 710 - turbo * 78;

    drawBackdrop();

    ctx.save();
    ctx.translate(640 + aimX * 26, 256 - aimY * 18);
    ctx.rotate(camRoll);

    drawTrack();

    // Sort & draw props from far to near, drawing marble at its exact depth slice
    let drewMarble = false;
    props.sort((a, b) => b.s - a.s);
    for (let i = 0; i < props.length; i++) {
      const o = props[i];
      if (!drewMarble && o.s < dist) {
        drawMarble();
        drewMarble = true;
      }
      drawProp(o);
    }
    if (!drewMarble) drawMarble();

    // Turbo speed lines (single batched path)
    if (turbo > 0.06) {
      ctx.beginPath();
      for (let i = 0; i < 20; i++) {
        const a = i * 2.399;
        const r = 0.62 + ((time * 2.8 + i * 0.31) % 0.62);
        ctx.moveTo(680 * cos(a) * r, 410 * sin(a) * r);
        ctx.lineTo(680 * cos(a) * (r + 0.16), 410 * sin(a) * (r + 0.16));
      }
      shape(null, '#ffffffa8', 4 * turbo);
    }

    ctx.restore();

    // Clean top-center HUD pill (global score pill is drawn by game.js)
    pill(335, 18, 610, 53, ink);
    label(course.name, 488, 53, 24, cream, 'center');
    for (let j = 0; j < GOAL; j++) {
      if (j < progress) star(648 + j * 29, 44, 13);
      else oval(648 + j * 29, 44, 9, 9, '#496988');
    }
  }

  function icon() {
    // Sweeping yellow & coral 3D curved marble chute
    path('M-134 52Q-60 -36 126 -30L128 8Q-44 6 -100 66Z', '#ff715b', ink, 6);
    path('M-126 39Q-54 -28 118 -23L118 -4Q-42 -10 -106 54Z', gold, ink, 4);
    path('M-112 44Q-48 -14 112 -12', null, cream, 5);
    path('M-108 58Q-42 -2 120 0', null, '#2cd4a7', 5);
    // Speed lines trailing behind marble
    path('M-118 28L-72 16', null, cream, 5);
    path('M-110 44L-62 34', null, '#ffe066', 4);
    // Grounded marble shadow
    oval(-16, 22, 34, 10, '#163d6044');
    // Bold glossy rainbow marble zooming along chute
    ctx.save();
    ctx.translate(-18, -8);
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, TAU);
    shape('#33c9ff', null);
    ctx.save();
    ctx.clip();
    ctx.rotate(-0.42);
    ctx.beginPath(); ctx.ellipse(0, -13, 42, 11, 0, 0, TAU); shape('#ff4d6d');
    ctx.beginPath(); ctx.ellipse(0, 0, 42, 10, 0, 0, TAU); shape(gold);
    ctx.beginPath(); ctx.ellipse(0, 14, 42, 11, 0, 0, TAU); shape('#2ee59d');
    ctx.restore();
    oval(-12, -13, 10, 6.5, '#ffffffec', null, -0.6);
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, TAU);
    shape(null, ink, 6);
    ctx.restore();
    // Golden star waiting ahead on the chute + tiny sparkle
    star(84, -36, 22);
    star(36, -50, 9);
  }

  return { update, draw, icon };
}
