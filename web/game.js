'use strict';

const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const ink = '#163d60',
  cream = '#fff9df',
  red = '#ee4940',
  gold = '#ffcb36';
const palette = [red, gold, '#22c3ad', '#ac83ec', '#ff84ae'];
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const keys = new Set();
let socket,
  retry,
  lastActivity,
  running = false,
  backoff = 500,
  lastPacket = -Infinity;
let pad = [0, 0, 0, 0, 0, 0, 0],
  secondPad = null,
  secondEdges = 0,
  previous = 0,
  diagnostics = false;
let frames = 0,
  packets = 0,
  fps = 0,
  hz = 0,
  rtt = null,
  ping;
let score = 0,
  time = 0,
  edges = 0;
const freshInput = () => performance.now() - lastPacket < 1500;
const connected = () => pad[6] && freshInput();
const secondConnected = () => secondPad !== null && freshInput();
const ns = 'urn:x-cast:org.atomcast.controller';
const onTV =
  /CrKey|Chromecast|Android TV/i.test(navigator.userAgent) ||
  new URLSearchParams(location.search).has('cast');
let useWS = !onTV,
  receiver,
  sender,
  maxGap = 0,
  measuredAt = performance.now();
function send(message) {
  if (useWS) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(message);
  } else if (receiver && sender) {
    receiver.sendCustomMessage(ns, sender, { msg: message });
  }
}
function selectWS(value) {
  if (useWS === value) return;
  useWS = value;
  clearTimeout(retry);
  const old = socket;
  socket = null;
  if (old) old.close();
  clearInput();
  ping = undefined;
  rtt = null;
  packets = frames = maxGap = 0;
  measuredAt = performance.now();
  if (useWS) connect();
  else send('score:' + score);
}
function clearInput() {
  lastPacket = -Infinity;
  secondPad = null;
  previous = edges = secondEdges = 0;
}
function validPad(value) {
  return Array.isArray(value) && value.length === 7 &&
    value.slice(0, 6).every(Number.isFinite) &&
    [0, 1, true, false].includes(value[6]);
}
function input(a, p2) {
  if (!validPad(a)) return;
  const prior = secondConnected() ? secondPad : null;
  if (!freshInput()) previous = edges = secondEdges = 0;
  secondPad = validPad(p2) && p2[6] ? p2 : null;
  if (secondPad && prior) secondEdges |= secondPad[4] & ~prior[4] & 12;
  else secondEdges = 0;
  const now = performance.now();
  if (Number.isFinite(lastPacket)) maxGap = Math.max(maxGap, now - lastPacket);
  lastPacket = now;
  backoff = 500;
  packets++;
  pad = a;
  const buttons = a[6] ? a[4] : 0;
  const pressed = buttons & ~previous;
  previous = buttons;
  if ((buttons & 3) === 3) {
    edges = 0;
    return;
  }
  if (pressed & 2) diagnostics = !diagnostics;
  edges |= pressed & 13;
}
function echo(data) {
  if (!ping || data !== ping) return false;
  rtt = Math.round(performance.now() - Number(ping.slice(5)));
  ping = undefined;
  return true;
}
function castMessage(event) {
  if (!running) return;
  let m = event.data;
  if (typeof m === 'string') {
    try {
      m = JSON.parse(m);
    } catch {
      return;
    }
  }
  if (!m || typeof m !== 'object') return;
  if (m.ws === true) {
    selectWS(true);
    return;
  }
  if (m.pad) {
    const first = !sender;
    sender = event.senderId;
    selectWS(false);
    if (first) send('score:' + score);
    input(m.pad, m.pad2);
  } else if (!useWS && event.senderId === sender) echo(m.msg);
}
function connect() {
  lastActivity = performance.now();
  const ws = (socket = new WebSocket(
    (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/controller'
  ));
  ws.onopen = () => {
    if (socket === ws) send('score:' + score);
  };
  ws.onmessage = ({ data }) => {
    if (socket !== ws) return;
    lastActivity = performance.now();
    if (echo(data)) return;
    try {
      const message = JSON.parse(data);
      if (Array.isArray(message)) input(message);
      else if (message) input(message.pad, message.pad2);
    } catch {}
  };
  ws.onclose = () => {
    if (socket !== ws) return;
    clearInput();
    rtt = null;
    retry = setTimeout(connect, backoff);
    backoff = Math.min(8000, backoff * 2);
  };
}
function stop() {
  sounds.stop();
  running = false;
  clearTimeout(retry);
  const old = socket;
  socket = null;
  if (old) old.close();
  clearInput();
  keys.clear();
}
function run() {
  if (onTV) canvas.focus({ preventScroll: true });
  if (running) return;
  running = true;
  if (useWS && location.host) connect();
}
addEventListener('pagehide', stop);
addEventListener('pageshow', run);
run();
if (onTV) {
  const script = document.createElement('script');
  script.onload = () => {
    receiver = cast.framework.CastReceiverContext.getInstance();
    const options = new cast.framework.CastReceiverOptions();
    options.disableIdleTimeout = true;
    receiver.addEventListener(cast.framework.system.EventType.SHUTDOWN, stop);
    receiver.addCustomMessageListener(ns, castMessage);
    receiver.start(options);
  };
  script.src = 'https://www.gstatic.com/cast/sdk/libs/caf_receiver/v3/cast_receiver_framework.js';
  document.head.appendChild(script);
}
setInterval(() => {
  const now = performance.now(),
    ms = Math.max(1, Math.round(now - measuredAt));
  measuredAt = now;
  if (ping) rtt = null;
  reportView(true); // Re-sync after reconnects and transport changes.
  send('stats:' + [ms, packets, frames, Math.round(maxGap), rtt ?? -1].join(','));
  fps = Math.round((frames * 1000) / ms);
  hz = Math.round((packets * 1000) / ms);
  frames = packets = maxGap = 0;
  ping = 'ping:' + Math.floor(performance.now());
  send(ping);
  if (socket && performance.now() - lastActivity > 6000) {
    // A half-open socket may take minutes to emit close after Wi-Fi drops.
    const old = socket;
    socket = null;
    old.close();
    clearInput();
    rtt = null;
    retry = setTimeout(connect, backoff);
    backoff = Math.min(8000, backoff * 2);
  }
}, 1000);

function stickAxis(raw) {
  const value = raw / 1000;
  return Math.sign(value) * clamp((Math.abs(value) - 0.12) / 0.88, 0, 1);
}
function axis(i) {
  return connected() ? stickAxis(pad[i]) : 0;
}
// Draw at a fixed TV resolution so the same shapes work at every display size.
function shape(color, stroke, width = 4) {
  if (color) {
    ctx.fillStyle = color;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}
function oval(a, b, w, h, color, stroke, angle = 0) {
  ctx.beginPath();
  ctx.ellipse(a, b, w, h, angle, 0, Math.PI * 2);
  shape(color, stroke);
}
function path(d, color, stroke, width = 4) {
  const p = new Path2D(d);
  if (color) {
    ctx.fillStyle = color;
    ctx.fill(p);
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke(p);
  }
}
function label(str, a, b, size, color = ink, align = 'left', outline) {
  ctx.font = '900 ' + size + 'px "Arial Rounded MT Bold", "Trebuchet MS", sans-serif';
  ctx.textAlign = align;
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = 13;
    ctx.strokeText(str, a, b);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, a, b);
}
function pill(a, b, w, h, color) {
  ctx.beginPath();
  ctx.moveTo(a + h / 2, b);
  ctx.arc(a + w - h / 2, b + h / 2, h / 2, -Math.PI / 2, Math.PI / 2);
  ctx.arc(a + h / 2, b + h / 2, h / 2, Math.PI / 2, Math.PI * 1.5);
  shape(color);
}
function star(a, b, r) {
  ctx.save();
  ctx.translate(a, b);
  ctx.rotate(0.14 * Math.sin(time * 3 + a));
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const t = (i * Math.PI) / 5,
      s = r * (i % 2 ? 0.54 : 1);
    ctx.lineTo(Math.sin(t) * s, -Math.cos(t) * s);
  }
  ctx.closePath();
  shape(gold, '#e68d1d', r * 0.13);
  oval(-r * 0.21, -r * 0.09, r * 0.12, r * 0.07, cream, null, -0.85);
  ctx.restore();
}
function panel() {
  const live = connected();
  pill(65, 548, 1150, 117, cream);
  oval(107, 588, 9, 9, live ? '#18ae88' : '#ed9844');
  label(live ? 'Pad connected' : 'Waiting for pad', 128, 596, 24);
  label(live ? location.hostname : 'Keyboard ready', 100, 632, 21);
  for (let i = 0; i < 2; i++) {
    const a = 380 + i * 148;
    oval(a, 605, 37, 37, '#d0e7e9');
    oval(a + axis(2 * i) * 20, 605 + axis(2 * i + 1) * 20, 17, 17, ink);
    label(i ? 'R' : 'L', a + 45, 614, 23);
  }
  ['L3', 'R3', 'L', 'R'].forEach((name, i) => {
    const a = 642 + i * 56;
    oval(a, 605, 23, 23, live && pad[4] & (1 << i) ? gold : '#d0e7e9');
    label(name, a, 612, 18, ink, 'center');
  });
  label('Hold L3 for games', 867, 596, 23);
  label('R3  /  I    Diagnostics', 867, 632, 21);
}

// Keep detailed but stationary scenery off the per-frame draw path.
function cacheScenery(draw, setContext) {
  const layer = document.createElement('canvas');
  layer.width = canvas.width;
  layer.height = canvas.height;
  const cached = layer.getContext?.('2d');
  if (!cached) return null;
  setContext(cached);
  try {
    cached.lineCap = cached.lineJoin = 'round';
    draw();
  } finally {
    setContext(null);
  }
  return layer;
}

// Only the selected game advances. Returning to the shelf pauses its world.
const games = [
  ['Little Airplane', '#87dcff', createAir, 'Confetti magnet', 'Boost'],
  ['Reef Rescue', '#50dbd2', createReef, 'Boost', 'Sonar', true],
  ['Magic Garden', '#b6e880', createGarden, 'Rain', 'Sun'],
  ['Tiny Builders', '#ffbc68', createBuild, 'Magnet', 'Guide'],
  ['Moon Buggy', '#b2a1ff', createMoon, 'Jump', 'Boost'],
  ['Cake Shop', '#ffafc4', createCake, 'Decorate', 'Hint'],
  ['Sky Valley 3D', '#79d8f8', createSky3D, 'Magnet', 'Boost'],
  ['Marble Run', '#73e6bc', createMarble, 'Hop', 'Boost']
].map(([name, color, create, left, right, coop = false]) => ({
  name, color, world: create(), left, right, coop, points: 0
}));
let selected = 0,
  playing = false,
  latched = false,
  hold = 0,
  armed = false,
  hint = 0;
let sentScore = 0,
  pulse = 0;
const cardX = (i) => 193 + (i % 4) * 298;
const cardY = (i) => (i < 4 ? 228 : 468);
// The Atom shows the highlighted game (0–7) or active game (8–15).
let lastView = -1;
function reportView(force = false) {
  const view = selected + (playing ? games.length : 0);
  if (!force && view === lastView) return;
  send('view:' + view);
  lastView = view;
}
function enter() {
  sounds.unlock();
  sounds.play('spark', 1, 0.20);
  playing = true;
  armed = false;
  hold = edges = 0;
  hint = 4;
  score = games[selected].points;
}
function leave() {
  sounds.stop();
  games[selected].points = score;
  playing = false;
  latched = true;
  hold = edges = 0;
}
const directions = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1]
};
// Remotes can supply key without a keyboard scancode. Older receivers can
// also send Android D-pad codes instead of the usual DOM virtual key codes.
const remoteKeys = new Map([
  ['ArrowLeft', 'ArrowLeft'], ['Left', 'ArrowLeft'],
  ['ArrowRight', 'ArrowRight'], ['Right', 'ArrowRight'],
  ['ArrowUp', 'ArrowUp'], ['Up', 'ArrowUp'],
  ['ArrowDown', 'ArrowDown'], ['Down', 'ArrowDown'],
  ['Enter', 'Enter'], ['NumpadEnter', 'Enter'], ['Select', 'Enter'], ['OK', 'Enter'],
  ['Escape', 'Escape'], ['Backspace', 'Escape'], ['BrowserBack', 'Escape'],
  ['GoBack', 'Escape'], ['Back', 'Escape']
]);
const remoteCodes = {
  4: 'Escape', 8: 'Escape', 13: 'Enter', 19: 'ArrowUp', 20: 'ArrowDown',
  21: 'ArrowLeft', 22: 'ArrowRight', 23: 'Enter', 27: 'Escape',
  37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 166: 'Escape'
};
function keyCode(e) {
  if (!onTV) return e.code;
  return remoteKeys.get(e.key) ?? remoteKeys.get(e.code) ??
    (e.code && e.code !== 'Unidentified' ? e.code :
      (!e.key || e.key === 'Unidentified' ? remoteCodes[e.keyCode] : undefined));
}
function moveSelection(dx, dy) {
  sounds.play('pop', 1.15, 0.10);
  if (Math.abs(dx) > Math.abs(dy)) {
    const start = selected < 4 ? 0 : 4;
    selected = start + ((selected - start + Math.sign(dx) + 4) % 4);
  } else {
    selected = (selected + 4) % 8;
  }
}
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const code = keyCode(e);
  if (code === 'KeyI') {
    if (!e.repeat) diagnostics = !diagnostics;
    return;
  }
  if (code === 'Escape') {
    if (playing) {
      e.preventDefault();
      if (!e.repeat) {
        keys.clear();
        leave();
      }
    }
    return;
  }
  if (!/^(Arrow(Right|Left|Up|Down)|Key[WASDCJKLU]|Enter|Space)$/.test(code)) return;
  e.preventDefault();
  if (e.repeat) return;
  if (!playing && directions[code]) {
    moveSelection(...directions[code]);
    return;
  }
  if (onTV && code === 'Enter' && playing) {
    // Some Cast hosts handle Back themselves. OK can also return to the shelf.
    keys.clear();
    leave();
    return;
  }
  keys.add(code);
  if (!playing && ['Enter', 'Space', 'KeyC'].includes(code)) enter();
  else if (code === 'Space') edges |= 8;
  else if (code === 'KeyC') edges |= 4;
}, {capture: onTV});
addEventListener('keyup', (e) => keys.delete(keyCode(e)));
addEventListener('blur', () => keys.clear());
canvas.addEventListener('pointerdown', (e) => {
  const box = canvas.getBoundingClientRect();
  const px = ((e.clientX - box.left) * 1280) / box.width,
    py = ((e.clientY - box.top) * 720) / box.height;
  if (playing) {
    if (px < 210 && py < 75) leave();
    return;
  }
  const i = games.findIndex((g, i) => Math.abs(px - cardX(i)) < 142 && Math.abs(py - cardY(i)) < 100);
  if (i >= 0) {
    selected = i;
    enter();
  }
});

function update(dt) {
  time += dt;
  const held = (...codes) => Number(codes.some((code) => keys.has(code)));
  const buttons = connected() ? pad[4] : 0;
  const p = {
    x: clamp(axis(0) + held('ArrowRight', 'KeyD') - held('ArrowLeft', 'KeyA'), -1, 1),
    y: clamp(axis(1) + held('ArrowDown', 'KeyS') - held('ArrowUp', 'KeyW'), -1, 1),
    u: clamp(axis(2) + held('KeyL') - held('KeyJ'), -1, 1),
    v: clamp(axis(3) + held('KeyK') - held('KeyU'), -1, 1),
    a: !!(buttons & 4 || held('KeyC')),
    b: !!(buttons & 8 || held('Space')),
    pressA: !!(edges & 4),
    pressB: !!(edges & 8),
    p2: null
  };
  if (playing && games[selected].coop && secondConnected()) {
    p.p2 = {
      x: stickAxis(secondPad[0]),
      y: stickAxis(secondPad[1]),
      u: stickAxis(secondPad[2]),
      v: stickAxis(secondPad[3]),
      a: !!(secondPad[4] & 4),
      b: !!(secondPad[4] & 8),
      pressA: !!(secondEdges & 4),
      pressB: !!(secondEdges & 8)
    };
  }
  secondEdges = 0;
  const choose = edges;
  edges = 0;
  if (!playing) {
    sounds.stick(p.u);
    const strength = Math.max(Math.abs(p.x), Math.abs(p.y));
    if (strength < 0.25) latched = false;
    if (!latched && strength > 0.49) {
      latched = true;
      moveSelection(p.x, p.y);
    }
    if (choose) enter();
  } else {
    // Require release after entering. Both sticks together switch transport.
    if (!(buttons & 1)) armed = true;
    if ((buttons & 3) === 3) armed = false;
    hold = armed && buttons & 1 ? hold + dt : 0;
    hint -= dt;
    pulse = Math.max(0, pulse - dt);
    if (hold >= 1) leave();
    else if (!onTV || connected() || p.p2) games[selected].world.update(dt, p);
  }
  reportView();
  if (score !== sentScore) {
    pulse = 0.25;
    sentScore = score;
    send('score:' + score);
  }
}

function tile(w, h, r, color) {
  const x = w / 2,
    y = h / 2;
  ctx.beginPath();
  ctx.moveTo(0, -y);
  ctx.arcTo(x, -y, x, y, r);
  ctx.arcTo(x, y, -x, y, r);
  ctx.arcTo(-x, y, -x, -y, r);
  ctx.arcTo(-x, -y, x, -y, r);
  ctx.closePath();
  shape(color);
}
const night = ctx.createLinearGradient(0, 0, 0, 720);
night.addColorStop(0, '#142d58');
night.addColorStop(1, '#245274');
function shelf() {
  ctx.fillStyle = night;
  ctx.fillRect(0, 0, 1280, 720);
  for (let i = 0; i < 100; i++) {
    const r = 1.6 + Math.sin(time * 1.6 + i);
    oval((i * 479) % 1280, (i * 151) % 720, r, r, '#ffffff68');
  }
  label('AtomCast', 624, 77, 59, cream, 'right');
  label('Playroom', 645, 77, 59, gold);
  star(314, 55, 18);
  star(970, 55, 18);
  games.forEach((g, i) => {
    const active = i === selected;
    ctx.save();
    ctx.translate(cardX(i), cardY(i));
    if (active) ctx.scale(1.035, 1.035);
    ctx.save();
    ctx.translate(0, 8);
    tile(278, 196, 26, '#102847');
    ctx.restore();
    if (active) tile(294, 212, 33, gold);
    tile(278, 196, 26, cream);
    ctx.save();
    ctx.clip();
    ctx.fillStyle = g.color;
    ctx.fillRect(-139, -98, 278, 142);
    for (let n = 0; n < 3; n++) oval(0, -30, 62 + n * 32, 62 + n * 32, '#ffffff20');
    ctx.translate(0, -28 + (active ? 3.5 * Math.sin(time * 3) : 0));
    ctx.scale(0.8, 0.8);
    g.world.icon();
    ctx.restore();
    label(g.name, 0, 79, 26, ink, 'center');
    if (g.coop) {
      pill(78, -2, 48, 30, secondConnected() ? '#76e4aa' : ink);
      label('2P', 102, 20, 17, secondConnected() ? ink : cream, 'center');
    }
    if (g.points) {
      pill(-130, -90, 82, 32, ink);
      star(-112, -74, 11);
      label(g.points, -76, -67, 18, cream, 'center');
    }
    if (active) {
      oval(116, -74, 21, 21, gold, cream);
      path('M111 -84 L126 -74 L111 -64Z', ink);
    }
    ctx.restore();
  });
  const live = connected();
  if (!diagnostics && (live || !onTV))
    label((live ? 'R stick' : 'M / +/-') + '  ' + sounds.status(), 1154, 66, 20, cream, 'center');
  pill(168, 630, 944, 58, '#112d51');
  oval(204, 659, 8, 8, live ? '#76e4aa' : '#ffb961');
  label(
    onTV
      ? 'Remote D-pad / OK     •     Gamepad left stick / click'
      : live
        ? 'Left stick to choose     •     Click to play     •     Hold to return'
        : 'Arrows to choose     •     Enter to play     •     Esc to return',
    649,
    668,
    26,
    cream,
    'center'
  );
}
function draw() {
  ctx.lineJoin = ctx.lineCap = 'round';
  if (!playing) shelf();
  else {
    const g = games[selected];
    ctx.save();
    g.world.draw();
    ctx.restore();
    pill(22, 16, 168, 48, cream);
    star(51, 40, 18 + pulse * 24);
    label(score, 81, 51, 30);
    if (hold > 0.1) {
      pill(480, 308, 320, 84, ink);
      label('Playroom', 640, 351, 29, cream, 'center');
      pill(510, 365, 260 * hold, 10, gold);
    } else if (onTV && !connected() && !(g.coop && secondConnected())) {
      pill(340, 638, 600, 54, ink);
      label('Waiting for controller   •   Remote OK for games', 640, 674, 23, cream, 'center');
    } else if (hint > 0 && !diagnostics) {
      const help = connected()
        ? 'L  ' + g.left + '      R  ' + g.right + '      ' + (onTV ? 'Hold L3 or remote OK for games' : 'Hold L3 for games')
        : 'C  ' + g.left + '      Space  ' + g.right + '      Esc for games';
      pill(218, 646, 844, 52, ink);
      label(help, 640, 680, 23, cream, 'center');
    }
  }
  if (diagnostics) {
    panel();
    pill(690, 32, 535, 92, ink);
    label(
      fps +
        ' FPS   ' +
        hz +
        ' Hz   RTT ' +
        (rtt === null ? '—' : rtt + ' ms') +
        '   ' +
        (connected() ? (useWS ? 'WS' : 'V2') : 'Offline'),
      955,
      69,
      22,
      cream,
      'center'
    );
    if (Number.isFinite(lastPacket))
      label(
        'Last packet ' + Math.round(performance.now() - lastPacket) + ' ms ago',
        955,
        101,
        20,
        cream,
        'center'
      );
  }
}
let last = performance.now();
function frame(now) {
  frames++;
  update(clamp((now - last) / 1000, 0, 0.05));
  last = now;
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
