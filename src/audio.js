export function createAudioSystem() {
  let ctx = null;
  let master = null;
  let muted = false;
  let isRacing = false;
  let speedFactor = 0; // 0..1
  let inFireZone = false;
  let stepIndex = 0;
  let nextNoteTime = 0;
  let loopTimer = null;

  const BPM = 142;
  const SIXTEENTH = 60 / BPM / 4;
  const BASS_PATTERN = [55, 0, 55, 65.41, 0, 73.42, 65.41, 0, 55, 0, 82.41, 0, 73.42, 65.41, 61.74, 0];
  const LEAD_PATTERN = [220, 0, 261.63, 293.66, 329.63, 0, 293.66, 261.63, 440, 0, 392, 329.63, 293.66, 329.63, 261.63, 0];

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.28;
    master.connect(ctx.destination);
    return true;
  }

  function unlock() {
    ensureContext();
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (master && ctx) {
      master.gain.setTargetAtTime(muted ? 0 : 0.28, ctx.currentTime, 0.03);
    }
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  function playTone(freq, dur, type = 'sawtooth', gainVal = 0.18, endFreq = null, delay = 0) {
    if (!ensureContext() || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainVal, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function scheduleKick(time) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);
    g.gain.setValueAtTime(0.45, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
    osc.connect(g);
    g.connect(master);
    osc.start(time);
    osc.stop(time + 0.17);
  }

  function scheduleHat(time, amp = 0.12) {
    const bufferSize = Math.floor(ctx.sampleRate * 0.045);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(amp, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(time);
  }

  function scheduleBass(time, freq) {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(480 + speedFactor * 900, time);
    g.gain.setValueAtTime(0.22, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + SIXTEENTH * 1.4);
    osc.connect(filter);
    filter.connect(g);
    g.connect(master);
    osc.start(time);
    osc.stop(time + SIXTEENTH * 1.5);
  }

  function scheduleLead(time, freq) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = inFireZone ? 'square' : 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    g.gain.setValueAtTime(0.08 + speedFactor * 0.08, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + SIXTEENTH * 1.6);
    osc.connect(g);
    g.connect(master);
    osc.start(time);
    osc.stop(time + SIXTEENTH * 1.7);
  }

  function tickMusic() {
    if (!isRacing || !ctx || ctx.state !== 'running') return;
    while (nextNoteTime < ctx.currentTime + 0.14) {
      const s = stepIndex % 16;
      // Layer 1: Hip-Hop Kick + Snare-ish Hat
      if (s === 0 || s === 6 || s === 8 || (speedFactor > 0.45 && s === 14)) {
        scheduleKick(nextNoteTime);
      }
      if (s % 4 === 2 || speedFactor > 0.35) {
        scheduleHat(nextNoteTime, s % 4 === 2 ? 0.15 : 0.06);
      }
      // Layer 2: Funky Bassline
      const bassNote = BASS_PATTERN[s];
      if (bassNote > 0) {
        scheduleBass(nextNoteTime, bassNote);
      }
      // Layer 3 & 4: High-speed Electro-Rock Lead + FIRE octave boost
      if (speedFactor > 0.48 || inFireZone) {
        const leadNote = LEAD_PATTERN[s];
        if (leadNote > 0) {
          scheduleLead(nextNoteTime, inFireZone ? leadNote * 2 : leadNote);
        }
      }
      nextNoteTime += SIXTEENTH;
      stepIndex++;
    }
  }

  function startMusic() {
    if (!ensureContext()) return;
    isRacing = true;
    nextNoteTime = ctx.currentTime + 0.05;
    if (!loopTimer) {
      loopTimer = setInterval(tickMusic, 40);
    }
  }

  function stopMusic() {
    isRacing = false;
    if (loopTimer) {
      clearInterval(loopTimer);
      loopTimer = null;
    }
  }

  function updateMusicIntensity(normSpeed, fire) {
    speedFactor = Math.max(0, Math.min(1, normSpeed));
    inFireZone = Boolean(fire);
  }

  function playSfx(kind) {
    if (muted || !ensureContext()) return;
    switch (kind) {
      case 'jump':
        playTone(220, 0.16, 'triangle', 0.22, 540);
        break;
      case 'trick':
        playTone(440, 0.12, 'square', 0.14, 720);
        playTone(660, 0.14, 'triangle', 0.14, 980, 0.05);
        break;
      case 'perfect_land':
        playTone(523.25, 0.12, 'triangle', 0.22);
        playTone(659.25, 0.14, 'triangle', 0.22, null, 0.06);
        playTone(1046.5, 0.24, 'sawtooth', 0.18, null, 0.12);
        break;
      case 'hard_land':
        playTone(140, 0.22, 'sawtooth', 0.25, 45);
        break;
      case 'glass_break':
        playTone(1400, 0.08, 'square', 0.18, 420);
        playTone(2100, 0.12, 'triangle', 0.14, 650, 0.03);
        break;
      case 'ultimate':
        playTone(280, 0.35, 'sawtooth', 0.24, 880);
        playTone(560, 0.4, 'square', 0.16, 1120, 0.08);
        break;
      case 'wind_tunnel':
        playTone(320, 0.28, 'sine', 0.2, 920);
        break;
      case 'countdown':
        playTone(440, 0.14, 'square', 0.2);
        break;
      case 'go':
        playTone(880, 0.38, 'sawtooth', 0.26, 1320);
        break;
      case 'finish':
        playTone(523.25, 0.18, 'triangle', 0.25);
        playTone(659.25, 0.18, 'triangle', 0.25, null, 0.1);
        playTone(783.99, 0.2, 'triangle', 0.25, null, 0.2);
        playTone(1046.5, 0.45, 'sawtooth', 0.24, null, 0.32);
        break;
    }
  }

  return {
    unlock,
    toggleMute,
    isMuted,
    startMusic,
    stopMusic,
    updateMusicIntensity,
    playSfx
  };
}
