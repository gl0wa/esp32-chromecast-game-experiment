import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ns = 'urn:x-cast:org.atomcast.controller';
let deliver, tick, now = 0;
const sockets = [], replies = [];
class WS {
  static OPEN = 1;
  readyState = WS.OPEN;
  sent = [];
  constructor() { sockets.push(this); }
  close() { this.readyState = 3; this.onclose(); }
  send(data) { this.sent.push(data); }
}
const receiver = {
  addCustomMessageListener(name, callback) { assert.equal(name, ns); deliver = callback; },
  sendCustomMessage(name, sender, payload) {
    assert.equal(name, ns);
    assert.equal(sender, 'sender-0');
    replies.push(payload.msg);
  },
  addEventListener() {},
  start() { assert(deliver); },
};
const labels = new Set();
const canvas = new Proxy({
  createLinearGradient: () => ({addColorStop() {}}),
  fillText: text => labels.add(text),
}, {get: (obj, key) => obj[key] ?? (() => {})});
const env = vm.createContext({
  Path2D: class {},
  navigator: { userAgent: 'CrKey' },
  document: {
    querySelector: () => ({ getContext: () => canvas, addEventListener() {} }),
    createElement: () => ({}), head: { appendChild: script => script.onload() },
  },
  performance: { now: () => now }, location: { host: 'atom.test' },
  requestAnimationFrame() {}, setInterval(fn) { tick = fn; },
  clearTimeout, addEventListener() {}, WebSocket: WS,
  cast: { framework: {
    CastReceiverContext: { getInstance: () => receiver }, CastReceiverOptions: class {},
    system: { EventType: { SHUTDOWN: 'shutdown' } },
  } },
});
const run = code => vm.runInContext(code, env);
const web = file => readFileSync(new URL('../web/' + file, import.meta.url), 'utf8');
for (const [,file] of web('receiver.html').matchAll(/<script defer src="([^"]+)"/g)) run(web(file));
const send = data => deliver({ senderId: 'sender-0', data });
const pad = [200,0,0,0,0,3800,1];
send({ pad });
send(JSON.stringify({ pad }));
assert.equal(sockets.length, 0);
now = 1000;
tick();
assert(replies.includes('stats:1000,2,0,0,-1'));
now += 17;
send({msg:'ping:1000'});
assert.equal(run('rtt'),17);
send({ws:true});
send({ws:true});
assert.equal(sockets.length,1);
const [ws] = sockets;
ws.onopen();
ws.onmessage({data:JSON.stringify(pad)});
assert.deepEqual(ws.sent,['score:0']);
run('score=12');
send({pad});
assert.equal(ws.readyState,3);
assert.equal(replies.at(-1),'score:12');
ws.onmessage({data:JSON.stringify([999,...pad.slice(1)])});
assert.equal(run('pad[0]'),200);

// Navigate through the same Cast message handler used by the physical pad.
const step = run('update'), draw = run('draw');
function move(x=0,y=0,buttons=0,count=1) {
  for(let i=0;i<count;i++) {
    now+=1000/30;
    send({pad:[x,y,0,0,buttons,3800,1]});
    step(1/30);
    if(i%30===0) draw();
  }
}
move();
assert.equal(run('games.length'),8);
assert.equal(run('playing'),false);
for (const [i,x,y] of [[0,0,0],[1,1000,0],[2,1000,0],[3,1000,0],[7,0,1000],[6,-1000,0],[5,-1000,0],[4,-1000,0]]) {
  move(x,y,0,40);
  assert.equal(run('selected'),i,'one move per stick tilt');
  assert.equal(replies.findLast(msg=>msg.startsWith('view:')),'view:'+i);
  move();
  move(0,0,1,40);
  assert(run('playing'),'holding the entry press must not leave the game');
  assert(replies.includes('view:'+(8+i)));
  move();
  move(0,0,3,40);
  assert(run('playing'),'transport chord must not leave the game');
  move();
  if (i===0) {
    move(0,0,12,30*52);
    for(const title of ['Star Valley','Sunset Rings','Moon Mail','Hooray!']) assert(labels.has(title),title);
  } else if (i===7) {
    move(0,0,0,30*90);
    for(const title of ['Toybox Track','Candy Cascade','Aurora Spiral']) assert(labels.has(title),title);
  } else {
    move(1000,0,12,180);
  }
  assert(run('score')>0, 'score in '+run('games[selected].name'));
  const points=run('score');
  assert(replies.includes('score:'+points));
  move(0,0,1,36);
  assert(!run('playing'));
  assert.equal(replies.findLast(msg=>msg.startsWith('view:')),'view:'+i);
  assert.equal(run('games[selected].points'),run('score'));
  move();
}
move(0,-1000);
move();
move(0,0,1);
assert.equal(run('score'),run('games[0].points'));
console.log('Playroom navigation, scoring, pause and flight stages passed');
