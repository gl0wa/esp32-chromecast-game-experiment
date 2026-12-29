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
const env = vm.createContext({
  navigator: { userAgent: 'CrKey' },
  document: {
    querySelector: () => ({ getContext: () => ({createLinearGradient: () => ({addColorStop() {}})}), addEventListener() {} }),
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
run(readFileSync(new URL('../web/game.js', import.meta.url), 'utf8'));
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
