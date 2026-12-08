/* =========================================================
   APEX VELOCITY 3D — Web Audio API Sound & Music Engine
   ========================================================= */
window.APEX = window.APEX || {};

APEX.Audio = (function () {
  let ctx = null;
  let masterGain = null;
  let sfxGain = null;
  let musicGain = null;

  // Engine nodes
  let engOsc1 = null;
  let engOsc2 = null;
  let engFilter = null;
  let engGain = null;

  // Drift screech nodes
  let screechSource = null;
  let screechFilter = null;
  let screechGain = null;

  // Music scheduler
  let musicTimer = null;
  let musicStep = 0;
  let noiseBuffer = null;

  function init() {
    if (ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.7;
    masterGain.connect(ctx.destination);

    sfxGain = ctx.createGain();
    sfxGain.gain.value = 0.8;
    sfxGain.connect(masterGain);

    musicGain = ctx.createGain();
    musicGain.gain.value = 0.28;
    musicGain.connect(masterGain);

    // Pre-build 2-second white noise buffer
    const bufLen = ctx.sampleRate * 2;
    noiseBuffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    setupEngine();
    setupScreech();
    syncMute();
  }

  function unlock() {
    init();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume();
    }
    const st = APEX.Storage.getState();
    if (st.audioEnabled && st.musicEnabled && !musicTimer) {
      startMusic();
    }
  }

  function setupEngine() {
    engOsc1 = ctx.createOscillator();
    engOsc2 = ctx.createOscillator();
    engOsc1.type = 'sawtooth';
    engOsc2.type = 'triangle';
    engOsc1.frequency.value = 55;
    engOsc2.frequency.value = 110;

    engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 320;

    engGain = ctx.createGain();
    engGain.gain.value = 0.0;

    engOsc1.connect(engFilter);
    engOsc2.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(sfxGain);

    engOsc1.start();
    engOsc2.start();
  }

  function setupScreech() {
    screechSource = ctx.createBufferSource();
    screechSource.buffer = noiseBuffer;
    screechSource.loop = true;

    screechFilter = ctx.createBiquadFilter();
    screechFilter.type = 'bandpass';
    screechFilter.frequency.value = 1450;
    screechFilter.Q.value = 4.5;

    screechGain = ctx.createGain();
    screechGain.gain.value = 0.0;

    screechSource.connect(screechFilter);
    screechFilter.connect(screechGain);
    screechGain.connect(sfxGain);
    screechSource.start();
  }

  function syncMute() {
    if (!ctx) return;
    const st = APEX.Storage.getState();
    masterGain.gain.setTargetAtTime(st.audioEnabled ? 0.72 : 0.0, ctx.currentTime, 0.05);
    musicGain.gain.setTargetAtTime(st.musicEnabled ? 0.28 : 0.0, ctx.currentTime, 0.08);
  }

  function updateEngine(rpmNorm, active, isBoosting) {
    if (!ctx || !engGain) return;
    const now = ctx.currentTime;
    if (!active) {
      engGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const clamped = Math.max(0, Math.min(1.2, rpmNorm));
    const baseFreq = 52 + clamped * 138 + (isBoosting ? 24 : 0);
    engOsc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
    engOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.04);
    engFilter.frequency.setTargetAtTime(280 + clamped * 1100 + (isBoosting ? 500 : 0), now, 0.05);
    engGain.gain.setTargetAtTime(0.09 + clamped * 0.08, now, 0.05);
  }

  function setDriftScreech(intensity) {
    if (!ctx || !screechGain) return;
    const now = ctx.currentTime;
    const val = Math.max(0, Math.min(1, intensity));
    screechGain.gain.setTargetAtTime(val * 0.14, now, 0.04);
    screechFilter.frequency.setTargetAtTime(1250 + val * 600, now, 0.05);
  }

  function playNitroWhoosh() {
    if (!ctx || !noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.35);
    filter.Q.value = 1.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(sfxGain);
    src.start(now);
    src.stop(now + 0.56);
  }

  function playCollision(strength = 0.6) {
    if (!ctx) return;
    const now = ctx.currentTime;
    const s = Math.max(0.2, Math.min(1, strength));

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135 * s + 40, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.18);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.35 * s, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  function playCountdownBeep(isGo) {
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = isGo ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.42 : 0.2));

    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.44 : 0.22));
  }

  function playLapChime() {
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const t = ctx.currentTime + i * 0.07;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g);
      g.connect(sfxGain);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  function playClick() {
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  // Upbeat synthwave 16-step sequencer
  const BASS_SEQ = [110, 110, 130.81, 110, 98, 98, 123.47, 98, 87.31, 87.31, 110, 87.31, 98, 110, 123.47, 130.81];
  const ARP_SEQ = [440, 523.25, 659.25, 523.25, 392, 493.88, 587.33, 493.88, 349.23, 440, 523.25, 440, 392, 493.88, 587.33, 659.25];

  function scheduleMusicStep() {
    if (!ctx || ctx.state !== 'running') return;
    const st = APEX.Storage.getState();
    if (!st.audioEnabled || !st.musicEnabled) return;

    const now = ctx.currentTime;
    const idx = musicStep % 16;

    // Driving synthwave bass
    const bass = ctx.createOscillator();
    bass.type = 'sawtooth';
    bass.frequency.setValueAtTime(BASS_SEQ[idx] * 0.5, now);

    const bf = ctx.createBiquadFilter();
    bf.type = 'lowpass';
    bf.frequency.setValueAtTime(420, now);

    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.24, now);
    bg.gain.exponentialRampToValueAtTime(0.01, now + 0.14);

    bass.connect(bf);
    bf.connect(bg);
    bg.connect(musicGain);
    bass.start(now);
    bass.stop(now + 0.15);

    // Bright arpeggio lead
    if (idx % 2 === 0 || idx % 4 === 3) {
      const arp = ctx.createOscillator();
      arp.type = 'triangle';
      arp.frequency.setValueAtTime(ARP_SEQ[idx], now);

      const ag = ctx.createGain();
      ag.gain.setValueAtTime(0.11, now);
      ag.gain.exponentialRampToValueAtTime(0.005, now + 0.16);

      arp.connect(ag);
      ag.connect(musicGain);
      arp.start(now);
      arp.stop(now + 0.17);
    }

    musicStep++;
  }

  function startMusic() {
    if (musicTimer) return;
    musicTimer = setInterval(scheduleMusicStep, 145);
  }

  function stopMusic() {
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  return {
    unlock,
    syncMute,
    updateEngine,
    setDriftScreech,
    playNitroWhoosh,
    playCollision,
    playCountdownBeep,
    playLapChime,
    playClick,
    startMusic,
    stopMusic
  };
})();
