'use strict';

function createAir() {
  let distance = 0,
    boost = false;
  let x = 245,
    y = 340,
    vx = 0,
    vy = 0;
  const items = [],
    sparks = [];
  function burst(px, py, n) {
    for (let i = 0; i < n; i++) {
      const angle = Math.random() * 6.28,
        speed = 80 + Math.random() * 320;
      sparks.push({
        x: px,
        y: py,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 80,
        life: 1,
        color: palette[i % 5]
      });
    }
  }
  function balloon(a, b, color) {
    ctx.save();
    ctx.translate(a, b);
    path('M0 30 Q-12 44 0 52 T0 76', null, ink, 2);
    path('M0 27 L-6 38 H6Z', color);
    oval(0, 0, 26, 32, color, cream);
    oval(-11, -13, 5, 9, '#ffffffaa', null, 0.5);
    ctx.restore();
  }
  function plane(a, b, scale, angle, trail = boost) {
    ctx.save();
    ctx.translate(a, b);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    if (trail)
      for (let i = 0; i < 5; i++) pill(-240 + 12 * Math.sin(time * 28 + i), -17 + i * 9, 168, 10, palette[i]);
    // Wheels, tail and scarf
    path('M5 10 L25 40 L44 10', null, ink, 6);
    oval(25, 40, 11, 11, ink);
    oval(25, 40, 5, 5, cream);
    path('M-80 0 Q-107 -47 -84 -44 Q-72 -44 -55 -8Z', red, ink);
    path('M-17 -27 Q-48 -57 -74 -48 L-63 -40 L-76 -36 Q-54 -38 -28 -19Z', '#ffb623', ink, 3);
    // Teddy pilot
    for (const s of [-1, 1]) oval(-8 + s * 19, -58, 9, 10, '#b76a34', ink);
    oval(-8, -44, 27, 26, '#ce8042', ink);
    oval(-4, -38, 22, 18, '#ffda99');
    path('M-34 -53 Q-2 -67 17 -54', null, ink, 7);
    for (const i of [-16, 5]) {
      oval(i, -56, 10, 8, '#67d7f0', ink);
      oval(i + 2, -59, 4, 2, cream);
      oval(i + 2, -41, 2.4, 3.8, ink);
    }
    oval(-3, -34, 5, 3, ink);
    path('M-9 -30 Q-3 -24 3 -30', null, ink, 2);
    path('M22 -13 Q26 -48 40 -16Z', '#a3eaf3', ink, 3);
    path('M-94 -11 Q-43 -4 3 -18 C90 -44 101 26 38 29 Q-39 33 -94 -11Z', red, ink);
    path('M-76 -5 Q-17 5 61 -6 L60 3 Q-17 13 -76 -5', cream);
    path('M50 -23 Q72 -22 76 -6 L74 10 Q68 22 51 26Z', gold, ink);
    path('M-10 4 Q-68 41 -40 44 Q-12 47 28 8 Q32 0 -10 4Z', '#ff6651', ink);
    oval(81, 0, 6, 43, '#ffffff88', null, Math.sin(time * 28) * 0.34);
    oval(81, 0, 8, 8, ink);
    ctx.restore();
  }
  const routes = [
    ['Star Valley', '#42baf2', '#cef8ff', '#75d6a5', '#18a99a', 6],
    ['Sunset Rings', '#9977db', '#ffbc8f', '#ca769f', '#854c93', 4],
    ['Moon Mail', '#272e70', '#8d99ef', '#7963ae', '#514080', 3]
  ];
  let stage = 0,
    progress = 0,
    trail = 0,
    trailTime = 0,
    wave = 0,
    party = 0,
    magnet = 0,
    kite = null,
    mail = false;
  function spawn() {
    const offset = Math.max(0, ...items.filter((o) => o.kind !== 'balloon').map((o) => o.x));
    if (stage === 0) {
      for (let i = 0; i < 5; i++)
        items.push({ x: offset + 510 + i * 129, y: 350 + 155 * Math.sin(wave * 2 + i * 0.78), kind: 'star' });
    } else if (stage === 1) {
      items.push({ x: offset + 540, y: 340 + 165 * Math.sin(wave * 2), kind: 'ring' });
    } else {
      const target = mail ? 'house' : 'letter';
      items.push({ x: 1280, y: 340 + 140 * Math.sin(wave * 2), kind: target });
    }
    wave++;
  }
  spawn();
  function update(dt, p) {
    if (p.b && !boost) sounds.play('whoosh', 1.15, 0.65);
    boost = p.b;
    trailTime = Math.max(0, trailTime - dt);
    if (!trailTime) trail = 0;
    const speed = boost ? 455 : 208;
    distance += dt * speed;
    vx += (p.x * 490 - vx) * dt * 9;
    vy += (p.y * 490 - vy) * dt * 9;
    x = clamp(x + vx * dt, 98, 1160);
    y = clamp(y + vy * dt, 117, 627);
    kite =
      Math.hypot(p.u, p.v) < 0.15
        ? null
        : { x: clamp(x + p.u * 235, 36, 1244), y: clamp(y + p.v * 205, 36, 684) };
    if ((p.a || p.pressA) && magnet <= 0) {
      if (p.pressA) sounds.play('whoosh', 0.85, 0.80);
      magnet = 1;
      burst(x, y, 30);
    }
    magnet = Math.max(0, magnet - dt);
    if (party > 0) {
      party = Math.max(0, party - dt);
      if (!party) {
        stage = (stage + 1) % 3;
        wave = progress = 0;
        spawn();
      }
    } else {
      for (let i = items.length - 1; i >= 0; i--) {
        const o = items[i];
        o.x -= speed * dt;
        const d = Math.hypot(x + 18 - o.x, y - o.y);
        const hit =
          d < (o.kind === 'ring' ? 100 : 80) ||
          (kite && Math.hypot(kite.x - o.x, kite.y - o.y) < 65) ||
          (magnet > 0 && d < 222);
        if (hit || o.x < -100) items.splice(i, 1);
        if (!hit) continue;
        burst(o.x, o.y, 24);
        if (o.kind === 'balloon') {
          sounds.play('pop', 1.25, 0.10);
          score += 3;
          if (++trail % 3 === 0) {
            score += 3;
            burst(o.x, o.y, 36);
            sounds.play('spring', 1.2);
          }
          trailTime = 10;
          continue;
        }
        if (o.kind === 'letter') {
          sounds.play('click', 1.2, 0.12);
          mail = true;
          score++;
          continue;
        }
        if (o.kind === 'house') mail = false;
        score += stage + 1;
        if (++progress === routes[stage][5]) {
          sounds.play('party', 1, 0.8);
          party = 2;
          items.length = 0;
          burst(640, 320, 90);
          break;
        }
        sounds.play('spark', 1 + stage * 0.1, 0.12);
      }
      if (!party) {
        if (stage === 2) {
          if (!items.some((o) => o.kind !== 'balloon')) spawn();
        } else if (!items.some((o) => o.kind !== 'balloon' && o.x > 865)) spawn();
        if (!items.some((o) => o.kind === 'balloon'))
          items.push({ kind: 'balloon', x: 1330, y: 185 + Math.random() * 350, color: palette[wave % 5] });
      }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 600 * dt;
      s.life -= dt * 1.1;
      if (s.life <= 0) sparks.splice(i, 1);
    }
  }
  function letter(a, b) {
    ctx.save();
    ctx.translate(a, b);
    path('M-34 -22H34V22H-34Z', cream, ink);
    path('M-33 -21L0 5L33 -21', null, ink);
    oval(0, 3, 8, 8, red);
    ctx.restore();
  }
  function house(a, b) {
    ctx.save();
    ctx.translate(a, b);
    oval(0, 43, 78, 23, cream);
    path('M-44 35V-21H44V35Z', '#ffca68', ink);
    path('M-58 -19L0 -66L58 -19Z', red, ink);
    oval(0, 4, 22, 22, cream, ink);
    for (const s of [-1, 1]) oval(s * 8, 0, 3, 4, ink);
    path('M-7 10Q0 17 7 10', null, ink, 3);
    ctx.restore();
  }
  function background() {
    const [, top, bottom, far, near] = routes[stage];
    const sky = ctx.createLinearGradient(0, 0, 0, 720);
    sky.addColorStop(0, top);
    sky.addColorStop(0.8, bottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1280, 720);
    if (stage === 2) for (let i = 0; i < 64; i++) oval((i * 379) % 1280, (i * 83) % 490, 2, 2, cream);
    oval(1110, 133, 91, 91, '#ffffff33');
    oval(1110, 133, 72, 72, stage === 2 ? cream : '#ffe182');
    if (stage === 2) oval(1131, 113, 60, 60, '#424986');
    for (let i = 0; i < 9; i++) {
      const a = 1480 - ((i * 437 + distance * 0.22) % 1700),
        b = 74 + ((i * 193) % 433);
      ctx.save();
      ctx.translate(a, b);
      ctx.scale(0.55 + (i % 3) * 0.25, 0.55 + (i % 3) * 0.25);
      path(
        'M-80 17 C-130 17 -120 -29 -79 -27 C-70 -73 -7 -76 3 -32 C34 -62 60 -34 59 -16 C111 -23 111 17 81 17Z',
        '#ffffffa8'
      );
      ctx.restore();
    }
    for (let i = 0; i < 12; i++) oval(i * 140 - ((distance * 0.36) % 140), 676, 125, 94, '#fffdf3');
    for (let i = 0; i < 8; i++) {
      const a = i * 240 - ((distance * 0.52) % 240);
      oval(a, 790, 231, 165 + 30 * Math.sin(i), far);
      if (stage === 1) {
        ctx.save();
        ctx.translate(a, 620);
        path('M-18 20L-9 -115H9L18 20Z', cream, ink);
        ctx.translate(0, -95);
        ctx.rotate(time);
        for (let j = 0; j < 4; j++) {
          ctx.rotate(Math.PI / 2);
          path('M0 0L-12 -62L7 -72Z', red, ink, 2);
        }
        oval(0, 0, 8, 8, gold, ink);
        ctx.restore();
      }
    }
    for (let i = 0; i < 7; i++) oval(i * 300 - ((distance * 0.75) % 300), 820, 265, 151, near);
  }
  function draw() {
    background();
    if (trail >= 2 && trailTime > 0) {
      pill(972, 18, 270, 53, ink);
      label('Balloon streak ×' + trail, 1107, 53, 24, cream, 'center');
    }
    for (const o of items) {
      if (o.kind === 'balloon') balloon(o.x, o.y, o.color);
      if (o.kind === 'star') star(o.x, o.y, 29);
      if (o.kind === 'letter') letter(o.x, o.y);
      if (o.kind === 'house') house(o.x, o.y);
      if (o.kind === 'ring') {
        for (let j = 0; j < 5; j++) oval(o.x, o.y, 46 - j * 4, 99 - j * 4, null, palette[j]);
        star(o.x, o.y, 19);
      }
    }
    if (magnet > 0) oval(x, y, 216, 216, '#ffffff28', '#fff9df88');
    const k = kite;
    if (k) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo((x + k.x) / 2, (y + k.y) / 2 + 50, k.x, k.y);
      ctx.strokeStyle = cream;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.save();
      ctx.translate(k.x, k.y);
      path('M0 -34 L26 0 L0 38 L-26 0 Z', '#ec5389', cream, 4);
      path('M0 -34 L26 0 L0 38 Z', gold);
      ctx.restore();
    }
    plane(x, y, 1, vy * 0.00053);
    for (const p of sparks) {
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, 10 * p.life, 15 * p.life);
    }
    if (mail) letter(x - 80, y + 31);
    pill(430, 18, 420, 53, ink);
    label(routes[stage][0], 459, 53, 25, cream);
    for (let j = 0; j < routes[stage][5]; j++) {
      const a = 816 - j * 30;
      if (j < progress) star(a, 44, 13);
      else oval(a, 44, 9, 9, '#496988');
    }
    if (party) {
      label('Hooray!', 640, 326, 82, red, 'center', cream);
      label(routes[(stage + 1) % 3][0] + ' ahead!', 640, 389, 39, ink, 'center', cream);
    }
  }
  function icon() {
    plane(-12, 10, 1.08, -0.13, false);
    star(93, -31, 23);
  }
  return { update, draw, icon };
}
