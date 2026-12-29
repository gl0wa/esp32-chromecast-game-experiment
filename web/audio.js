'use strict';

// Clips are decoded by the TV. No audio, API calls or credentials travel with pad updates.
const sounds = (() => {
  const levels = [0, 0.18, 0.34, 0.52];
  let level = 2, previousLevel = level, latched = false;
  let context, output, pending = 0, failed = 0, cue;
  const clips = new Map(), playing = new Set(), last = new Map();

  function unlock() {
    if (context?.state !== 'suspended') return;
    context.resume().then(() => {
      const next = cue;
      cue = null;
      if (next && level && context.state === 'running' && Date.now() - next.time < 1000)
        play(next.name, next.speed, next.cooldown);
    }).catch(() => {});
  }

  function load(bank) {
    if (typeof AudioContext === 'undefined') return;
    try {
      context = new AudioContext();
      output = context.createGain();
      output.gain.value = levels[level];
      output.connect(context.destination);
      for (const [name, encoded] of Object.entries(bank)) {
        pending++;
        try {
          const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
          context.decodeAudioData(bytes.buffer).then(buffer => {
            clips.set(name, buffer);
          }).catch(() => { failed++; }).finally(() => { pending--; });
        } catch {
          failed++;
          pending--;
        }
      }
      unlock();
    } catch { failed++; }
  }

  function play(name, speed = 1, cooldown = 0.16) {
    const buffer = clips.get(name);
    if (!level || !buffer) return;
    if (context.state === 'suspended') {
      cue = { name, speed, cooldown, time: Date.now() };
      unlock();
      return;
    }
    if (context.state !== 'running') return;
    const now = context.currentTime;
    if (now - (last.get(name) ?? -Infinity) < cooldown) return;
    if (playing.size >= 3) {
      if (name !== 'party') return;
      const oldest = [...playing].find(voice => voice.name !== 'party');
      if (!oldest) return;
      playing.delete(oldest);
      oldest.source.stop();
    }
    last.set(name, now);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = speed;
    source.connect(output);
    const voice = { name, source };
    playing.add(voice);
    source.onended = () => {
      source.disconnect();
      playing.delete(voice);
    };
    source.start();
  }

  function stop() {
    for (const { source } of playing) source.stop();
    playing.clear();
    last.clear();
    cue = null;
    latched = true;
  }

  function volume(value) {
    level = Math.max(0, Math.min(value, levels.length - 1));
    if (level) previousLevel = level;
    if (output) output.gain.setTargetAtTime(levels[level], context.currentTime, 0.012);
    if (!level) stop();
    else if (clips.has('pop')) play('pop');
  }

  function stick(x) {
    if (Math.abs(x) < 0.25) latched = false;
    if (latched || Math.abs(x) < 0.65) return;
    latched = true;
    volume(level + Math.sign(x));
  }

  function status() {
    if (!level) return 'Muted';
    if (!context || (failed && !pending && !clips.size)) return 'No audio';
    if (context.state !== 'running') return 'Paused';
    if (pending) return 'Loading';
    return ['Muted', 'Soft', 'Medium', 'Loud'][level];
  }

  addEventListener('keydown', e => {
    unlock();
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'KeyM') volume(level ? 0 : previousLevel);
    if (e.code === 'Minus') volume(level - 1);
    if (e.code === 'Equal') volume(level + 1);
  });
  addEventListener('pointerdown', unlock, true);
  addEventListener('pagehide', stop);
  return { load, play, status, stick, stop, unlock };
})();
