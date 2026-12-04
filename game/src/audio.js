// Procedural sound effects, all synthesized with the Web Audio API — no audio
// files, no network. The AudioContext is created on the first user gesture
// (browsers block audio before that) and every effect is a short envelope over
// an oscillator or a filtered noise buffer.

export function createAudio() {
  let ctx = null;
  let master = null;
  let thrustNodes = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return false;
    ctx = new AudioContextClass();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    return true;
  }

  function noiseBuffer(seconds) {
    const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * seconds)), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function blip({ type = 'sine', from = 440, to = 440, duration = 0.15, volume = 0.3, delay = 0 }) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + duration);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  function noiseBurst({ duration = 0.4, volume = 0.4, filterFreq = 1200, delay = 0 }) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(duration + 0.1);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, filterFreq * 0.15), t0 + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
    source.stop(t0 + duration + 0.05);
  }

  return {
    /** Call from any click / keypress so the context is allowed to start. */
    unlock() {
      ensure();
    },
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    click() {
      if (!ensure()) return;
      blip({ type: 'triangle', from: 660, to: 520, duration: 0.07, volume: 0.18 });
    },
    /** Two rising notes: a salvage pickup. Pitch climbs with the combo. */
    pickup(combo) {
      if (!ensure()) return;
      const lift = 1 + (combo - 1) * 0.09;
      blip({ type: 'sine', from: 740 * lift, to: 740 * lift, duration: 0.09, volume: 0.28 });
      blip({ type: 'sine', from: 1108 * lift, to: 1108 * lift, duration: 0.14, volume: 0.24, delay: 0.07 });
    },
    /** A sonar ping that answers the scan: sweep down, then a soft echo. */
    scan() {
      if (!ensure()) return;
      blip({ type: 'sine', from: 1180, to: 320, duration: 0.5, volume: 0.3 });
      blip({ type: 'sine', from: 880, to: 440, duration: 0.35, volume: 0.14, delay: 0.16 });
    },
    /** A warm chord when a discovery lands in the log. */
    discovery() {
      if (!ensure()) return;
      blip({ type: 'triangle', from: 523, to: 523, duration: 0.22, volume: 0.22 });
      blip({ type: 'triangle', from: 659, to: 659, duration: 0.22, volume: 0.22, delay: 0.08 });
      blip({ type: 'triangle', from: 784, to: 784, duration: 0.34, volume: 0.24, delay: 0.16 });
    },
    /** Hull hit: a dull thud plus a short noise crack. */
    hit() {
      if (!ensure()) return;
      blip({ type: 'square', from: 180, to: 60, duration: 0.18, volume: 0.3 });
      noiseBurst({ duration: 0.16, volume: 0.28, filterFreq: 900 });
    },
    /** A big explosion: noise wash plus a low sine thump. */
    explosion() {
      if (!ensure()) return;
      noiseBurst({ duration: 0.7, volume: 0.45, filterFreq: 2400 });
      blip({ type: 'sine', from: 120, to: 32, duration: 0.55, volume: 0.5 });
    },
    /** Short descending phrase for game over. */
    gameOver() {
      if (!ensure()) return;
      const notes = [392, 330, 262, 196];
      notes.forEach((note, i) => blip({ type: 'triangle', from: note, to: note, duration: 0.3, volume: 0.22, delay: i * 0.17 }));
    },
    /** A soft refuel shimmer while docked at a depot. */
    refuel() {
      if (!ensure()) return;
      blip({ type: 'sine', from: 520, to: 780, duration: 0.25, volume: 0.12 });
    },
    /** Continuous thrust rumble; call every frame with true/false. */
    setThrust(on) {
      if (!ensure()) return;
      if (on && !thrustNodes) {
        const source = ctx.createBufferSource();
        source.buffer = noiseBuffer(1);
        source.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(muted ? 0 : 0.16, ctx.currentTime + 0.08);
        source.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        source.start();
        thrustNodes = { source, gain };
      } else if (!on && thrustNodes) {
        const { source, gain } = thrustNodes;
        thrustNodes = null;
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.12);
        source.stop(ctx.currentTime + 0.15);
      } else if (thrustNodes) {
        thrustNodes.gain.gain.value = muted ? 0 : 0.16;
      }
    },
  };
}
