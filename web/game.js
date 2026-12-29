'use strict';

const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const ink = '#163d60', cream = '#fff9df', red = '#ee4940', gold = '#ffcb36';
const palette = [red, gold, '#22c3ad', '#ac83ec', '#ff84ae'];
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const keys = new Set();
let socket, retry, lastActivity, running = false, backoff = 500, lastPacket = -Infinity;
let pad = [0,0,0,0,0,0,0], previous = 0, diagnostics = false;
let frames = 0, packets = 0, fps = 0, hz = 0, rtt = null, ping;
let playing = false, score = 0, time = 0, distance = 0, boost = false;
let x = 245, y = 340, vx = 0, vy = 0, flash = 0;
const items = [], sparks = [];
const connected = () => pad[6] && performance.now() - lastPacket < 1500;
const ns = 'urn:x-cast:org.atomcast.controller';
const onTV = /CrKey|Chromecast|Android TV/i.test(navigator.userAgent) ||
  new URLSearchParams(location.search).has('cast');
let useWS = !onTV, receiver, sender, maxGap = 0, measuredAt = performance.now();
function send(message) {
  if (useWS) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(message);
  } else if (receiver && sender) {
    receiver.sendCustomMessage(ns, sender, {msg:message});
  }
}
function selectWS(value) {
  if (useWS === value) return;
  useWS = value;
  clearTimeout(retry);
  const old = socket;
  socket = null;
  if (old) old.close();
  lastPacket = -Infinity;
  ping = undefined;
  rtt = null;
  packets = frames = maxGap = 0;
  measuredAt = performance.now();
  if (useWS) connect();
  else send('score:' + score);
}
function input(a) {
  if (!Array.isArray(a) || a.length !== 7 || !a.slice(0,6).every(Number.isFinite)
      || ![0,1,true,false].includes(a[6])) return;
  const now = performance.now();
  if (Number.isFinite(lastPacket)) maxGap = Math.max(maxGap, now - lastPacket);
  lastPacket = now;
  backoff = 500;
  packets++;
  pad = a;
  const buttons = a[6] ? a[4] : 0;
  const pressed = buttons & ~previous;
  previous = buttons;
  if ((buttons & 3) === 3) return;
  if (pressed & 2) diagnostics = !diagnostics;
  if (pressed & 13) start();
  if (pressed & 4) burst(x,y,36);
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
    try { m = JSON.parse(m); } catch { return; }
  }
  if (!m || typeof m !== 'object') return;
  if (m.ws === true) { selectWS(true); return; }
  if (m.pad) {
    const first = !sender;
    sender = event.senderId;
    selectWS(false);
    if (first) send('score:' + score);
    input(m.pad);
  } else if (!useWS && event.senderId === sender) echo(m.msg);
}
function connect() {
  lastActivity = performance.now();
  const ws = socket = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/controller');
  ws.onopen = () => {
    if (socket === ws) send('score:' + score);
  };
  ws.onmessage = ({data}) => {
    if (socket !== ws) return;
    lastActivity = performance.now();
    if (echo(data)) return;
    try { input(JSON.parse(data)); } catch {}
  };
  ws.onclose = () => {
    if (socket !== ws) return;
    previous = 0;
    pad[6] = 0;
    rtt = null;
    retry = setTimeout(connect, backoff);
    backoff = Math.min(8000, backoff * 2);
  };
}
function stop() {
  running = false;
  clearTimeout(retry);
  const old = socket;
  socket = null;
  if (old) old.close();
  pad[6] = previous = 0;
  keys.clear();
}
function run() {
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
  const now = performance.now(), ms = Math.max(1, Math.round(now - measuredAt));
  measuredAt = now;
  if (ping) rtt = null;
  send('stats:' + [ms,packets,frames,Math.round(maxGap),rtt ?? -1].join(','));
  fps = Math.round(frames*1000/ms);
  hz = Math.round(packets*1000/ms);
  frames = packets = maxGap = 0;
  ping = 'ping:' + Math.floor(performance.now());
  send(ping);
  if (socket && performance.now() - lastActivity > 6000) {
    // A half-open socket may take minutes to emit close after Wi-Fi drops.
    socket.close();
    socket = null;
    pad[6] = previous = 0;
    rtt = null;
    retry = setTimeout(connect, backoff);
    backoff = Math.min(8000, backoff * 2);
  }
}, 1000);

function start() {
  if (playing) return;
  playing = true;
  for (let i=0; i<6; i++) items.push({x:520+i*235, y:340+160*Math.sin(i*1.6), balloon:i%3===2, color:palette[i%5]});
}
addEventListener('keydown', e => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'KeyI') { diagnostics = !diagnostics; return; }
  if (!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD','Space','Enter','KeyC'].includes(e.code)) return;
  e.preventDefault();
  keys.add(e.code);
  start();
  if (e.code === 'KeyC') burst(x,y,36);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
canvas.addEventListener('pointerdown', start);
function burst(px,py,n) {
  for (let i=0; i<n; i++) {
    const angle = Math.random()*6.28, speed = 80+Math.random()*320;
    sparks.push({x:px,y:py,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-80,life:1,color:palette[i%5]});
  }
}
function axis(i) {
  const value = connected() ? pad[i]/1000 : 0;
  return Math.sign(value)*clamp((Math.abs(value)-.12)/.88,0,1);
}
// The right stick flies a second, star-catching kite around the plane.
function kite() {
  const dx=axis(2), dy=axis(3);
  if (Math.hypot(dx,dy)<.15) return null;
  return {x:clamp(x+dx*235,36,1244),y:clamp(y+dy*205,36,684)};
}
function update(dt) {
  time += dt;
  const held = (a,b) => Number(keys.has(a) || keys.has(b));
  const dx = axis(0)+held('ArrowRight','KeyD')-held('ArrowLeft','KeyA');
  const dy = axis(1)+held('ArrowDown','KeyS')-held('ArrowUp','KeyW');
  if (Math.hypot(dx,dy) > .3 || kite()) start();
  boost = keys.has('Space') || (connected() && (pad[4]&8));
  distance += dt*(playing ? boost ? 475 : 205 : 32);
  if (!playing) return;
  vx += (clamp(dx,-1,1)*490-vx)*dt*9;
  vy += (clamp(dy,-1,1)*490-vy)*dt*9;
  x = clamp(x+vx*dt,98,1160);
  y = clamp(y+vy*dt,117,627);
  flash = Math.max(0,flash-dt);
  const k=kite();
  for (const item of items) {
    item.x -= dt*(boost ? 475 : 205);
    const hit = Math.hypot(x+18-item.x,y-item.y)<76 || (k && Math.hypot(k.x-item.x,k.y-item.y)<58);
    if (hit) {
      score += item.balloon ? 3 : 1;
      send('score:'+score);
      burst(item.x,item.y,item.balloon ? 30 : 14);
      flash = .3;
    }
    if (hit || item.x < -50) {
      item.x = Math.max(1300,...items.map(o=>o.x))+235;
      item.y = 135+Math.random()*455;
      item.balloon = Math.random()<.28;
      item.color = palette[Math.floor(Math.random()*5)];
    }
  }
  for (let i=sparks.length-1;i>=0;i--) {
    const p = sparks[i];
    p.x+=p.vx*dt; p.y+=p.vy*dt; p.vy+=600*dt; p.life-=dt*1.4;
    if (p.life<=0) sparks.splice(i,1);
  }
}

// Draw at a fixed TV resolution so the same shapes work at every display size.
function shape(color,stroke,width=4) {
  if (color) { ctx.fillStyle=color; ctx.fill(); }
  if (stroke) { ctx.strokeStyle=stroke; ctx.lineWidth=width; ctx.stroke(); }
}
function oval(a,b,w,h,color,stroke,angle=0) {
  ctx.beginPath(); ctx.ellipse(a,b,w,h,angle,0,Math.PI*2); shape(color,stroke);
}
function path(d,color,stroke,width=4) {
  const p = new Path2D(d);
  if (color) { ctx.fillStyle=color; ctx.fill(p); }
  if (stroke) { ctx.strokeStyle=stroke; ctx.lineWidth=width; ctx.stroke(p); }
}
function label(str,a,b,size,color=ink,align='left',outline) {
  ctx.font='900 '+size+'px "Arial Rounded MT Bold", "Trebuchet MS", sans-serif';
  ctx.textAlign=align;
  if (outline) { ctx.strokeStyle=outline; ctx.lineWidth=13; ctx.strokeText(str,a,b); }
  ctx.fillStyle=color; ctx.fillText(str,a,b);
}
function pill(a,b,w,h,color) {
  ctx.beginPath();
  ctx.moveTo(a+h/2,b); ctx.arc(a+w-h/2,b+h/2,h/2,-Math.PI/2,Math.PI/2);
  ctx.arc(a+h/2,b+h/2,h/2,Math.PI/2,Math.PI*1.5); shape(color);
}
function star(a,b,r) {
  ctx.save(); ctx.translate(a,b); ctx.rotate(.14*Math.sin(time*3+a));
  ctx.beginPath();
  for(let i=0;i<10;i++) {
    const t=i*Math.PI/5, s=r*(i%2 ? .54 : 1);
    ctx.lineTo(Math.sin(t)*s,-Math.cos(t)*s);
  }
  ctx.closePath(); shape(gold,'#e68d1d',r*.13);
  oval(-r*.21,-r*.09,r*.12,r*.07,cream,null,-.85);
  ctx.restore();
}
function balloon(a,b,color) {
  ctx.save(); ctx.translate(a,b);
  path('M0 30 Q-12 44 0 52 T0 76',null,ink,2);
  path('M0 27 L-6 38 H6Z',color);
  oval(0,0,26,32,color,cream);
  oval(-11,-13,5,9,'#ffffffaa',null,.5);
  ctx.restore();
}
function plane(a,b,scale,angle) {
  ctx.save(); ctx.translate(a,b); ctx.rotate(angle); ctx.scale(scale,scale);
  if (boost) for(let i=0;i<5;i++) pill(-240+12*Math.sin(time*28+i),-17+i*9,168,10,palette[i]);
  // Wheels, tail and scarf
  path('M5 10 L25 40 L44 10',null,ink,6);
  oval(25,40,11,11,ink); oval(25,40,5,5,cream);
  path('M-80 0 Q-107 -47 -84 -44 Q-72 -44 -55 -8Z',red,ink);
  path('M-17 -27 Q-48 -57 -74 -48 L-63 -40 L-76 -36 Q-54 -38 -28 -19Z','#ffb623',ink,3);
  // Teddy pilot
  for(const s of [-1,1]) oval(-8+s*19,-58,9,10,'#b76a34',ink);
  oval(-8,-44,27,26,'#ce8042',ink);
  oval(-4,-38,22,18,'#ffda99');
  path('M-34 -53 Q-2 -67 17 -54',null,ink,7);
  for(const i of [-16,5]) {
    oval(i,-56,10,8,'#67d7f0',ink);
    oval(i+2,-59,4,2,cream);
    oval(i+2,-41,2.4,3.8,ink);
  }
  oval(-3,-34,5,3,ink);
  path('M-9 -30 Q-3 -24 3 -30',null,ink,2);
  path('M22 -13 Q26 -48 40 -16Z','#a3eaf3',ink,3);
  path('M-94 -11 Q-43 -4 3 -18 C90 -44 101 26 38 29 Q-39 33 -94 -11Z',red,ink);
  path('M-76 -5 Q-17 5 61 -6 L60 3 Q-17 13 -76 -5',cream);
  path('M50 -23 Q72 -22 76 -6 L74 10 Q68 22 51 26Z',gold,ink);
  path('M-10 4 Q-68 41 -40 44 Q-12 47 28 8 Q32 0 -10 4Z','#ff6651',ink);
  oval(81,0,6,43,'#ffffff88',null,Math.sin(time*28)*.34);
  oval(81,0,8,8,ink);
  ctx.restore();
}
const sky = ctx.createLinearGradient(0,0,0,720);
sky.addColorStop(0,'#52beed'); sky.addColorStop(.8,'#c3f3ff');
function background() {
  ctx.fillStyle=sky; ctx.fillRect(0,0,1280,720);
  oval(1110,133,91,91,'#ffffff33'); oval(1110,133,72,72,'#ffe182');
  for(let i=0;i<9;i++) {
    const a=1480-((i*437+distance*.22)%1700), b=74+(i*193)%433;
    ctx.save(); ctx.translate(a,b); ctx.scale(.55+i%3*.25,.55+i%3*.25);
    path('M-80 17 C-130 17 -120 -29 -79 -27 C-70 -73 -7 -76 3 -32 C34 -62 60 -34 59 -16 C111 -23 111 17 81 17Z','#ffffffa8');
    ctx.restore();
  }
  for(let i=0;i<12;i++) oval(i*140-(distance*.36)%140,676,125,94,'#fffdf3');
  for(let i=0;i<8;i++) oval(i*240-(distance*.52)%240,790,231,165,'#80d3ad');
  for(let i=0;i<7;i++) oval(i*300-(distance*.75)%300,820,265,151,'#39b9a2');
}
function panel() {
  const live=connected();
  pill(65,548,1150,117,cream);
  oval(107,588,9,9,live?'#18ae88':'#ed9844');
  label(live?'Pad connected':'Waiting for pad',128,596,24);
  label(live ? location.hostname : 'Keyboard ready',100,632,21);
  for(let i=0;i<2;i++) {
    const a=380+i*148;
    oval(a,605,37,37,'#d0e7e9');
    oval(a+axis(2*i)*20,605+axis(2*i+1)*20,17,17,ink);
    label(i?'R':'L',a+45,614,23);
  }
  ['L3','R3','L','R'].forEach((name,i)=>{
    const a=642+i*56;
    oval(a,605,23,23,live && pad[4]&(1<<i)?gold:'#d0e7e9');
    label(name,a,612,18,ink,'center');
  });
  label('R  Boost     L  Confetti',867,596,23);
  label('R3  /  I    Flight stats',867,632,21);
}
function draw() {
  ctx.lineJoin=ctx.lineCap='round';
  background();
  if (!playing) {
    ctx.setLineDash([11,16]);
    path('M-20 518 Q220 465 565 491 C934 520 788 288 690 404 S895 526 982 294',null,'#ffffffcc',6);
    ctx.setLineDash([]);
    balloon(697,127+8*Math.sin(time),'#fb7290');
    star(597,207,33); star(1090,440,28); star(750,330,20);
    plane(956,269+12*Math.sin(time*2),2.02,-.12);
    label('Little',104,190,103,ink,'left',cream);
    label('Airplane',93,311,125,red,'left',cream);
    label('Catch stars and pop balloons!',104,367,32);
    pill(102,401,455,74,ink);
    label('Left flies · Right catches',329,448,27,cream,'center');
  } else {
    for(const o of items) {
      if(o.balloon) balloon(o.x,o.y,o.color);
      else star(o.x,o.y,29);
    }
    const k=kite();
    if(k) {
      ctx.beginPath(); ctx.moveTo(x,y); ctx.quadraticCurveTo((x+k.x)/2,(y+k.y)/2+50,k.x,k.y);
      ctx.strokeStyle=cream; ctx.lineWidth=4; ctx.stroke();
      ctx.save(); ctx.translate(k.x,k.y);
      path('M0 -34 L26 0 L0 38 L-26 0 Z','#ec5389',cream,4);
      path('M0 -34 L26 0 L0 38 Z',gold);
      ctx.restore();
    }
    plane(x,y,1,vy*.00053);
    for(const p of sparks) {
      ctx.fillStyle=p.color;
      ctx.fillRect(p.x,p.y,10*p.life,15*p.life);
    }
    pill(52,36,173,62,cream); star(91,67,22+flash*18);
    label(score,127,80,35);
    if(!connected() && !diagnostics) label('Arrows / WASD     Space boost     C confetti     I stats',640,669,21,ink,'center');
  }
  if (!playing) panel();
  else if (diagnostics) {
    ctx.save();
    ctx.translate(160,183);
    ctx.scale(.75,.75);
    panel();
    ctx.restore();
  }
  if (!playing || diagnostics) {
    pill(715,32,510,54,ink);
    label(fps+' FPS   '+hz+' Hz   RTT '+(rtt===null?'—':rtt+' ms')+'   '+(performance.now()-lastPacket<1500?(useWS?'WS':'V2'):'Offline'),970,67,22,cream,'center');
    if(diagnostics && Number.isFinite(lastPacket)) {
      label('Last packet '+Math.round(performance.now()-lastPacket)+' ms ago',970,114,20,ink,'center');
    }
  }

}
let last = performance.now();
function frame(now) {
  frames++;
  update(clamp((now-last)/1000,0,.05));
  last = now;
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
