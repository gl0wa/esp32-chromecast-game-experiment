// Node 22+. Run only while the TV is disconnected. This occupies the controller slot.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const host=process.argv[2];
assert(host,'pass the Atom IP');
const expectSecond=process.argv.includes('--two-player');
const url='http://'+host;
for(const file of ['receiver.html','game.js','audio.js','clips.js','air.js','reef.js','garden.js','build.js','moon.js','cake.js','sky3d.js','marble.js','style.css']){
  const r=await fetch(url+'/'+file+'?cast=1');
  assert.equal(r.status,200);
  assert.deepEqual(Buffer.from(await r.arrayBuffer()),await readFile(new URL('../web/'+file,import.meta.url)));
}
const ws=new WebSocket('ws://'+host+'/controller');
const timer=setTimeout(()=>{throw Error('controller timeout')},12000);
let frames=0,echo=false,start,secondFrames=0;
function assertPad(pad) {
  assert.equal(pad.length,7);
  assert(pad.slice(0,4).every(n=>Number.isInteger(n)&&Math.abs(n)<=1000));
}
ws.onopen=()=>{
  start=performance.now();
  ws.send('ping:123');
  ws.send('score:42');
};
ws.onmessage=async({data})=>{
  if(data==='ping:123'){echo=true;return;}
  const message=JSON.parse(data);
  const pad=Array.isArray(message)?message:message.pad;
  assertPad(pad);
  if(message.pad2){
    assertPad(message.pad2);
    assert.equal(message.pad2[6],1);
    secondFrames++;
  }
  if(++frames===250){
    const hz=frames*1000/(performance.now()-start);
    const debug=await (await fetch(url+'/debug')).json();
    assert.equal(debug.stars,42);
    assert(echo);
    if(expectSecond) assert.equal(secondFrames,frames,'Player 2 must stay connected throughout the test');
    console.log({hz,debug,pad,secondFrames});
    ws.send('score:0');
    ws.close();
    clearTimeout(timer);
  }
};
