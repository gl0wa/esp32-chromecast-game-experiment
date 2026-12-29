import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const listeners = {}, sources = [];
let context, gain;
class AudioContext {
  state = 'suspended';
  currentTime = 0;
  constructor() { context = this; }
  createGain() {
    gain = {setTargetAtTime(v) { this.value = v; }};
    return {gain, connect() {}};
  }
  async decodeAudioData(bytes) {
    assert(bytes.byteLength);
    if (new Uint8Array(bytes)[0] === 255) throw new Error('Invalid audio');
    return {};
  }
  async resume() { this.state = 'running'; }
  createBufferSource() {
    return {
      playbackRate: {}, connect() {}, disconnect() {},
      start() { sources.push(this); },
      stop() { this.stopped = true; this.onended(); }
    };
  }
}
const env = vm.createContext({AudioContext, atob, addEventListener(name,fn) { listeners[name]=fn; }});
const sounds = vm.runInContext(readFileSync(new URL('../web/audio.js',import.meta.url),'utf8')+'\nsounds',env);
sounds.load({bad:'!', pop:'AA==', invalid:'/w==', other:'AQ==', third:'Ag==', fourth:'Aw==', party:'BA=='});
assert.equal(sounds.status(),'Loading');
listeners.keydown({code:'Minus'});
listeners.keydown({code:'Equal'});
assert.equal(sources.length,0);
await new Promise(resolve=>setImmediate(resolve));
assert.equal(sounds.status(),'Medium');
sounds.play('bad');
sounds.play('invalid');
assert.equal(sources.length,0);
sounds.play('pop');
sounds.play('pop');
assert.equal(sources.length,1);
for (const name of ['other','third','fourth']) sounds.play(name);
assert.equal(sources.length,3);
sources[0].onended();
sounds.play('fourth');
assert.equal(sources.length,4);
listeners.keydown({code:'KeyM'});
assert.equal(gain.value,0);
assert(sources.slice(1).every(s=>s.stopped));
context.currentTime=1;
sounds.play('pop');
assert.equal(sources.length,4);
listeners.keydown({code:'KeyM'});
assert.equal(sounds.status(),'Medium');
sounds.stick(0);
sounds.stick(-1);
sounds.stick(-1);
assert.equal(sounds.status(),'Soft');
sounds.stick(0);
sounds.stick(-1);
assert.equal(sounds.status(),'Muted');

listeners.keydown({code:'KeyM'});
sounds.stop();
sounds.stick(1);
sounds.stick(0.25);
sounds.stick(1);
assert.equal(sounds.status(),'Soft');
sounds.stick(0.24);
sounds.stick(1);
assert.equal(sounds.status(),'Medium');
sounds.stop();
const start=sources.length;
for (const name of ['pop','other','third','party']) sounds.play(name);
assert.equal(sources.length,start+4);
assert(sources[start].stopped);
assert(sources.slice(start+1).every(s=>!s.stopped));
sounds.stop();
sounds.play('party');
assert.equal(sources.length,start+5);

sounds.stop();
const resumes=[];
context.resume=()=>new Promise(resolve=>resumes.push(resolve));
async function finishResume() {
  context.state='running';
  for (const resolve of resumes.splice(0)) resolve();
  await new Promise(resolve=>setImmediate(resolve));
}
context.state='suspended';
sounds.play('pop');
sounds.play('other',1.25);
assert.equal(sources.length,start+5);
await finishResume();
assert.equal(sources.length,start+6);
assert.equal(sources.at(-1).playbackRate.value,1.25);
context.state='suspended';
sounds.play('third');
sounds.stop();
await finishResume();
assert.equal(sources.length,start+6);
console.log('Audio loading, overlap, priority, cooldowns, mute, stick volume and resume passed');
