'use strict';

function createSky3D() {
  const { sin, cos, abs, floor, PI } = Math;
  // Sky, haze, turf, slope, summit, water and balloon.
  const worlds = [
    ['Sunny Meadow Valley', '#279ef6', '#fff8c9', 0x9ceb57, 0x2ccc84, 0x18a879, '#18d5de', '#ff5265'],
    ['Sunset Canyon', '#f68489', '#ffe8af', 0xffb454, 0xf47248, 0xc95145, '#ffce36', '#14c5b6'],
    ['Starlight Clouds', '#262079', '#ffb9df', 0x9fe5fa, 0xc79afa, 0x956ce1, '#81aaff', '#ff87cb']
  ];
  const rainbow = ['#ff486a', '#ff9337', gold, '#53e599', '#42ccff', '#a079ff', '#ff85d0'];
  let stage = 0, progress = 0, party = 0, wave = 0, next = 29;
  let distance = 0, x = 0, y = 6, vx = 0, vy = 0, u = 0, v = 0;
  let boost = false, turbo = 0, magnet = 0, rings = 0;
  const items = [], sparks = [];
  function burst(n) {
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, speed = (n > 20 ? 880 : 310) * Math.random();
      sparks.push({ x: 0, y: 0, dx: cos(a) * speed, dy: sin(a) * speed - 260,
        life: n > 20 ? 1.65 : 0.6, color: rainbow[i % 7] });
    }
  }
  function populate() {
    while (next < distance + 140) {
      const ring = stage === 2 ? wave % 2 === 0 : wave % 4 === 2;
      items.push({ kind: ring ? 1 : 0, x: 5 * sin(wave * 1.22), y: 6 + 2 * sin(wave * 0.85), z: next });
      if (wave % 3 === 1)
        items.push({ kind: 2, x: 7 * sin(wave * 2), y: 7, z: next + 9 });
      wave++;
      next += 19;
    }
  }
  populate();
  function byDepth(a, b) { return a.z - b.z; }
  function bank(z) {
    return 5 * sin(z * 0.039);
  }
  function ground(a, z) {
    return Math.max(0, abs(a - bank(z)) - 4.5) * 0.24;
  }
  function update(dt, p) {
    if (p.pressA) sounds.play('whoosh', 0.85, 0.80);
    if (p.b && !boost) sounds.play('whoosh', 1.2, 0.65);
    boost = p.b;
    turbo += (+boost - turbo) * dt * 6;
    magnet = p.a || p.pressA ? 0.7 : Math.max(0, magnet - dt);
    distance += dt * (17 + 20 * turbo);
    u += (p.u - u) * dt * 6;
    v += (p.v - v) * dt * 6;
    vx += (p.x * 11 - vx - x * 0.28 * (1 - abs(p.x))) * dt * 6;
    vy += (-p.y * 8 - vy + (6 - y) * 0.55 * (1 - abs(p.y))) * dt * 6;
    x += vx * dt;
    y += vy * dt;
    const low = ground(x, distance) + 1.4;
    if (abs(x) > 10) {
      x = clamp(x, -10, 10);
      vx *= -0.5;
    }
    if (y < low || y > 13) {
      y = clamp(y, low, 13);
      vy *= -0.55;
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.dx * dt;
      s.y += s.dy * dt;
      s.dy += 620 * dt;
      if ((s.life -= dt) <= 0) sparks.splice(i, 1);
    }
    if (party > 0) {
      party -= dt;
      if (party > 0) return;
      stage = (stage + 1) % 3;
      wave = progress = rings = 0;
      next = distance + 28;
    }
    populate();
    for (let i = items.length - 1; i >= 0; i--) {
      const o = items[i];
      if (o.kind === 2 && !o.pulled) o.y = 7 + sin(time * 2 + o.z);
      if (magnet && o.kind !== 1 && o.z >= distance - 1.8 && Math.hypot(o.x - x, o.y - y, o.z - distance) < 20) {
        o.pulled = true;
        const k = dt * 5;
        o.x += (x - o.x) * k;
        o.y += (y - o.y) * k;
        o.z += (distance - o.z) * k;
      }
      const dz = o.z - distance;
      if (dz < -8) items.splice(i, 1);
      else if (abs(dz) < 1.8 && Math.hypot(o.x - x, o.y - y) < (o.kind === 1 ? 4.4 : 2.6)) {
        items.splice(i, 1);
        burst(14);
        if (o.kind === 2) {
          score += 3;
          sounds.play('pop', 1.25, 0.10);
          continue;
        }
        score += stage + 1;
        if (o.kind) {
          rings++;
          score += rings % 3 === 0 ? 4 : 1;
          burst(rings % 3 === 0 ? 36 : 20);
          sounds.play('spring', 1.1 + (rings % 3) * .1, 0.25);
        }
        else sounds.play('spark', 1 + progress / 36, 0.12);
        if (++progress === 10) {
          sounds.play('party', 1, 0.8);
          party = 1.8;
          items.length = 0;
          burst(100);
          break;
        }
      }
    }
    if (magnet) items.sort(byDepth);
  }

  // Reuse vertices within a model. Positive Z points forward, Y up.
  const pool = [];
  let used, eyeX, eyeY, lens, world;
  function point(a, b, z) {
    const p = pool[used] || (pool[used] = {});
    used++;
    p.x = a - eyeX;
    p.y = eyeY - b;
    p.z = z;
    p.s = lens * p.x / Math.max(1, z);
    p.t = lens * p.y / Math.max(1, z);
    return p;
  }
  function edge(a, b) {
    if ((a.z < 1) !== (b.z < 1)) {
      const k = (1 - a.z) / (b.z - a.z);
      ctx.lineTo(lens * (a.x + k * (b.x - a.x)), lens * (a.y + k * (b.y - a.y)));
    }
    if (b.z >= 1) ctx.lineTo(b.s, b.t);
  }
  function face(color, a, b, c, d = c, line = color, width = 0.8) {
    ctx.beginPath();
    edge(d, a);
    edge(a, b);
    edge(b, c);
    if (d !== c) edge(c, d);
    ctx.closePath();
    shape(color, line, width);
  }
  const offsets = [-170, -50, -27, -16, -5, -4.5, 4.5, 5, 16, 27, 50, 170];
  const rows = [[], []];
  function terrain() {
    const step = 14, start = floor((distance - 10) / step);
    for (let j = 11; j >= 0; j--) {
      const z = (start + j) * step, depth = z - distance + 10;
      const row = rows[j % 2], far = rows[1 - j % 2];
      for (let i = 0; i < offsets.length; i++) {
        const a = offsets[i], r = abs(a);
        const ridge = 12 + 6 * sin(z * 0.077 + Math.sign(a) * 2) + 4 * cos(z * 0.13);
        const h = r <= 16 ? ground(a + bank(z), z) :
          stage === 1 ? ridge + 4 : r === 27 ? ridge : 6 + 0.3 * ridge;
        row[i] = point(a + bank(z), h, depth);
      }
      if (j === 11) continue;
      ctx.globalAlpha = clamp((145 - depth) / 72, 0, 1);
      for (let i = 0; i < 11; i++) {
        const a = row[i], b = row[i + 1], c = far[i + 1], d = far[i];
        if (Math.min(a.s, b.s, c.s, d.s) > 750 || Math.max(a.s, b.s, c.s, d.s) < -750) continue;
        if (Math.min(a.t, b.t, c.t, d.t) > 655) continue;
        const side = abs(i - 5);
        let color = side ? cream : world[6];
        if (side > 1) {
          // Dot the upward terrain normal with sunlight from the left.
          const nx = (b.y - a.y) / (b.x - a.x), nz = (d.y - a.y - nx * (d.x - a.x)) / step;
          const light = 0.58 + 0.45 * Math.max(0, (0.8 - 0.55 * nx - 0.23 * nz) / Math.sqrt(1 + nx * nx + nz * nz));
          const rgb = world[Math.min(side + 1, 5)];
          color = 'rgb(' + floor((rgb >> 16) * light) + ',' + floor(((rgb >> 8) & 255) * light) + ',' + floor((rgb & 255) * light) + ')';
        }
        face(color, a, b, c, d);
        if (!side) {
          const m = bank(z + 6) + 2 * sin(z);
          face('#ffffff55', point(m - 1.6, 0, depth + 6), point(m, 0, depth + 6.6), point(m + 2, 0, depth + 6));
        }
      }
    }
    ctx.globalAlpha = 1;
  }
  function clouds() {
    for (let j = 0; j < 7; j++) {
      const i = (j + 7 - floor(distance / 23) % 7) % 7;
      const z = 155 - distance % 23 - j * 23;
      if (z < 8) continue;
      const a = (i % 2 ? 1 : -1) * (18 + i * 4), h = 21 + i % 3 * 4;
      if (abs(a - eyeX) > z * 1.2 + 13) continue;
      ctx.globalAlpha = clamp((155 - z) / 26, 0, 1);
      if (stage === 2) {
        const left = point(a - 10, h - 5, z), right = point(a + 10, h - 5, z);
        const tip = point(a, h - 15, z), mid = point(a - 3, h - 6, z - 6);
        face('#9360c9', left, mid, tip);
        face('#7545aa', right, mid, tip);
        face('#85ffe5', left, point(a, h - 4, z + 4), right, mid);
      }
      for (let k = -1; k <= 1; k++) {
        const cx = a + k * 6, r = k ? 4 : 6, cy = h - abs(k) * 2;
        const l = point(cx - r, cy, z), b = point(cx, cy - r, z), t = point(cx, cy + r, z);
        const f = point(cx, cy - 1, z - r), right = point(cx + r, cy, z);
        const tl = point(cx - r * 0.72, cy + r * 0.72, z);
        const tr = point(cx + r * 0.72, cy + r * 0.72, z);
        face('#ffffff', l, tl, t, f);
        face('#fffdf3', t, tr, right, f);
        face(stage === 2 ? '#f5cbff' : '#daedff', l, f, right, b);
      }
    }
    ctx.globalAlpha = 1;
  }
  function treasure(o, z) {
    const a = o.x, b = o.y, r = lens / z;
    const center = point(a, b, z);
    if (o.kind === 1) {
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.arc(center.s, center.t, r * 4, 0, PI * 2);
        shape(null, i ? cream : '#fff9bd66', r * (i ? 0.58 : 1.15));
      }
      for (let i = 0; i < 14; i++) {
        ctx.beginPath();
        ctx.arc(center.s, center.t, r * 4, i * PI / 7, (i + 1) * PI / 7);
        shape(null, rainbow[i % 7], r * 0.38);
      }
    } else if (o.kind === 2) {
      const l = point(a - 1.2, b, z), t = point(a, b + 1.6, z), right = point(a + 1.2, b, z);
      const f = point(a, b, z - 0.9), bottom = point(a, b - 1.6, z);
      face(ink, bottom, point(a + 0.25, b - 3, z), point(a + 0.1, b - 1.6, z));
      face(world[7], l, point(a - 0.9, b + 1.2, z), t, f);
      face(world[7], t, point(a + 0.9, b + 1.2, z), right, f);
      face(world[7], l, f, right, bottom);
      face('#72225444', f, right, bottom);
      oval(center.s - r * 0.5, center.t - r * 0.7, r * 0.19, r * 0.32, cream, null, 0.5);
    } else {
      const angle = time * 2.6 + o.z, dx = cos(angle), dz = sin(angle);
      const side = dx * z - dz * center.x > 0 ? 1 : -1;
      const peak = point(a + side * dz * 0.46, b, z - side * dx * 0.46);
      // At a distance the facets are subpixel. Keep the rotating silhouette.
      const far = z > 55;
      if (far) ctx.beginPath();
      let prev;
      for (let i = 0; i <= 10; i++) {
        const t = i * PI / 5, size = i % 2 ? 0.78 : 1.58, w = size * sin(t);
        const p = point(a + dx * w, b + size * cos(t), z + dz * w);
        if (far) ctx.lineTo(p.s, p.t);
        else if (prev) face(i % 2 ? gold : '#ffed75', prev, p, peak, peak, '#f39816', r * 0.035);
        prev = p;
      }
      if (far) {
        ctx.closePath();
        shape(gold, '#f39816', 1.4);
      }
    }
  }
  function glider() {
    function wing(a, h, z) {
      return point(x + a, y + h - vx * a * 0.045 + vy * z * 0.023, 10 + z);
    }
    const nose = wing(0, 0.45, 3.5), keel = wing(0, -0.5, -1.6), spine = wing(0, 0.4, -1.4);
    for (let s = -1; s <= 1; s += 2) {
      const tip = wing(s * 2.45, 0.65, -1.3), fold = wing(s * 0.48, 0, -1);
      const stripe = wing(s * 1.8, 0.44, -1.2);
      face(red, nose, tip, fold, fold, ink, 4);
      face(cream, nose, stripe, fold);
      face('#ffbf27', nose, fold, keel, keel, ink, 3);
      face(s < 0 ? '#ff795d' : red, nose, spine, keel, keel, ink, 3);
    }
    const tail = wing(0, 0, -1.5);
    oval(tail.s, tail.t, 16, 16, gold, ink);
    oval(tail.s, tail.t, 7, 7, red);
    const p = point(x, y, 10);
    if (magnet || abs(u) + abs(v) > 0.1) {
      for (let i = 0; i < 14; i++) {
        const a = i * PI / 7 + time * 3;
        if (magnet) {
          ctx.beginPath();
          ctx.ellipse(p.s, p.t, 230, 99, 0, a, a + 0.38);
          shape(null, rainbow[i % 7], 6);
        }
        star(p.s + 218 * cos(a), p.t + 86 * sin(a), 8 + 4 * sin(a * 3));
      }
    }
    for (const s of sparks) {
      ctx.fillStyle = s.color;
      ctx.fillRect(p.s + s.x, p.t + s.y, 9, 14);
    }
  }
  function shadow(a, b, z) {
    const p = point(a, ground(a, b), z);
    oval(p.s, p.t, lens * 1.45 / z, lens * 0.42 / z, '#18295a38');
  }
  function draw() {
    used = 0;
    world = worlds[stage];
    eyeX = x - vx * 0.09 + u * 2;
    eyeY = y + 3.7 - v * 0.8;
    lens = 750 - turbo * 86;
    const sky = ctx.createLinearGradient(0, 0, 0, 320);
    sky.addColorStop(0, world[1]);
    sky.addColorStop(1, world[2]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1280, 720);
    ctx.save();
    ctx.translate(640 + u * 58, 232 - v * 65);
    ctx.rotate(-vx * 0.009);
    if (stage === 2)
      for (let i = 0; i < 48; i++) oval(i * 293 % 1480 - 740, -i * 43 % 340, 2, 2, cream);
    oval(412, -108, 88, 88, '#ffffff36');
    ctx.beginPath();
    for (let i = 0; i < 12; i++) ctx.lineTo(412 + 66 * cos(i * PI / 6), -108 + 66 * sin(i * PI / 6));
    shape(stage === 2 ? cream : '#ffeb75');
    clouds();
    terrain();
    shadow(x, distance, 10);
    for (const o of items) shadow(o.x, o.z, o.z - distance + 10);
    // Paint from the horizon towards the camera, including missed pickups.
    let flown = false;
    for (let i = items.length - 1; i >= 0; i--) {
      const o = items[i], z = o.z - distance + 10;
      if (!flown && z < 10) {
        glider();
        flown = true;
      }
      ctx.globalAlpha = clamp(Math.min((z - 2) / 5, (149 - z) / 28), 0, 1);
      treasure(o, z);
      ctx.globalAlpha = 1;
    }
    if (!flown) glider();
    if (turbo > 0.05) {
      ctx.beginPath();
      for (let i = 0; i < 28; i++) {
        const a = i * 2.4, r = 0.58 + (time * 2.4 + i * 0.37) % 0.7;
        ctx.moveTo(690 * cos(a) * r, 425 * sin(a) * r);
        ctx.lineTo(690 * cos(a) * (r + 0.17), 425 * sin(a) * (r + 0.17));
      }
      shape(null, '#ffffff96', 4 * turbo);
    }
    ctx.restore();
    pill(335, 18, 610, 53, ink);
    label(world[0], 493, 53, 24, cream, 'center');
    if (rings) {
      pill(966, 18, 250, 53, ink);
      label('Rainbow gates ×' + rings, 1091, 53, 23, cream, 'center');
    }
    for (let j = 0; j < 10; j++) {
      if (j < progress) star(656 + j * 29, 44, 13);
      else oval(656 + j * 29, 44, 9, 9, '#496988');
    }
  }
  function icon() {
    path('M-132 40Q-92 -32 -51 39L-89 65Z', '#3dcc85', ink);
    path('M55 43Q98 -55 133 36L92 63Z', '#8ee451', ink);
    ctx.beginPath();
    ctx.ellipse(-7, 0, 49, 56, 0.34, 0, 2 * PI);
    shape(null, ink, 21);
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.ellipse(-7, 0, 49, 56, 0.34, i * 2 * PI / 7, (i + 1) * 2 * PI / 7);
      shape(null, rainbow[i], 15);
    }
    oval(-7, 0, 42, 49, null, gold, 0.34);
    path('M-103 -45L99 19L-31 45L-20 11Z', red, ink, 6);
    path('M-103 -45L99 19L-20 11Z', cream, ink);
    path('M-20 11L99 19L-31 45Z', gold, ink);
    path('M-31 45L99 19L-79 29L-43 13Z', '#ff654b', ink);
    oval(49, 13, 4, 6, ink);
    path('M60 16Q65 23 71 17', null, ink, 3);
    star(87, -32, 18);
    star(-116, -6, 12);
  }
  return { update, draw, icon };
}
