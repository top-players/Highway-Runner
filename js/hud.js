/* =========================================================
   APEX VELOCITY 3D — HUD, 2D Minimap & Touch Controls
   ========================================================= */
window.APEX = window.APEX || {};

APEX.HUD = (function () {
  const el = {
    speed: document.getElementById('hudSpeed'),
    rpm: document.getElementById('hudRpmBar'),
    nitroBar: document.getElementById('hudNitroBar'),
    nitroPct: document.getElementById('hudNitroPct'),
    posBox: document.getElementById('hudPosBox'),
    pos: document.getElementById('hudPos'),
    posOrd: document.getElementById('hudPosOrd'),
    lap: document.getElementById('hudLap'),
    maxLaps: document.getElementById('hudMaxLaps'),
    lives: document.getElementById('hudLives'),
    raceTime: document.getElementById('hudRaceTime'),
    lapTime: document.getElementById('hudLapTime'),
    bestLap: document.getElementById('hudBestLap'),
    driftBadge: document.getElementById('driftBadge'),
    driftPoints: document.getElementById('driftPoints'),
    wrongWay: document.getElementById('wrongWayBanner'),
    speedLines: document.getElementById('speedLines'),
    minimap: document.getElementById('minimapCanvas')
  };

  const mmCtx = el.minimap.getContext('2d');
  let mmBounds = null;

  function setupMinimap(track) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    track.samples.forEach((s) => {
      if (s.pos.x < minX) minX = s.pos.x;
      if (s.pos.x > maxX) maxX = s.pos.x;
      if (s.pos.z < minZ) minZ = s.pos.z;
      if (s.pos.z > maxZ) maxZ = s.pos.z;
    });
    const pad = 18;
    const w = el.minimap.width;
    const h = el.minimap.height;
    const span = Math.max(maxX - minX, maxZ - minZ) || 1;
    const scale = (Math.min(w, h) - pad * 2) / span;
    const offX = (w - (maxX - minX) * scale) * 0.5 - minX * scale;
    const offZ = (h - (maxZ - minZ) * scale) * 0.5 - minZ * scale;
    mmBounds = { scale, offX, offZ, w, h };
  }

  function toMM(pos) {
    return {
      x: pos.x * mmBounds.scale + mmBounds.offX,
      y: pos.z * mmBounds.scale + mmBounds.offZ
    };
  }

  function drawMinimap(track, racers) {
    if (!mmBounds) return;
    mmCtx.clearRect(0, 0, mmBounds.w, mmBounds.h);

    // Track outline
    mmCtx.beginPath();
    track.samples.forEach((s, idx) => {
      const p = toMM(s.pos);
      if (idx === 0) mmCtx.moveTo(p.x, p.y);
      else mmCtx.lineTo(p.x, p.y);
    });
    mmCtx.closePath();
    mmCtx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    mmCtx.lineWidth = 6;
    mmCtx.stroke();

    mmCtx.strokeStyle = 'rgba(0, 229, 255, 0.45)';
    mmCtx.lineWidth = 2;
    mmCtx.stroke();

    // Start line marker
    const s0 = toMM(track.samples[0].pos);
    mmCtx.fillStyle = '#ffffff';
    mmCtx.fillRect(s0.x - 3, s0.y - 3, 6, 6);

    // Racer dots
    racers.forEach((r) => {
      const p = toMM(r.pos);
      mmCtx.beginPath();
      mmCtx.arc(p.x, p.y, r.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      mmCtx.fillStyle = r.isPlayer ? '#00e5ff' : '#ff5e1a';
      mmCtx.fill();
      if (r.isPlayer) {
        mmCtx.strokeStyle = '#ffffff';
        mmCtx.lineWidth = 1.5;
        mmCtx.stroke();
      }
    });
  }

  function ordinal(n) {
    if (n === 1) return 'ST';
    if (n === 2) return 'ND';
    if (n === 3) return 'RD';
    return 'TH';
  }

  function update(player, racers, track, rank, raceTime, maxLaps, mode, lapTimeLimit = 50) {
    const kmh = Math.round(Math.abs(player.speed) * 3.6);
    el.speed.textContent = kmh;

    const rpmNorm = Math.min(1, (Math.abs(player.speed) / player.maxSpeed) * 0.95 + (player.isBoosting ? 0.12 : 0));
    el.rpm.style.width = Math.round(rpmNorm * 100) + '%';

    const nitroPct = Math.round(player.nitro);
    el.nitroBar.style.width = nitroPct + '%';
    el.nitroPct.textContent = nitroPct + '%';

    el.posBox.classList.toggle('hidden', mode === 'timetrial');
    el.pos.textContent = rank;
    el.posOrd.textContent = ordinal(rank);

    const displayLap = Math.min(player.lap, maxLaps);
    el.lap.textContent = displayLap;
    el.maxLaps.textContent = '/ ' + maxLaps;

    if (el.lives) {
      let hearts = '';
      for (let i = 0; i < player.maxLives; i++) {
        hearts += i < player.lives ? '&#9829; ' : '<span class="lost">&#9829;</span> ';
      }
      el.lives.innerHTML = hearts.trim();
    }

    if (mode === 'quick') {
      const quickRem = Math.max(0, 120 - raceTime);
      el.raceTime.textContent = APEX.Storage.formatTime(quickRem);
      el.raceTime.style.color = quickRem <= 15 ? '#ff3355' : '#f3f7ff';
    } else {
      el.raceTime.textContent = APEX.Storage.formatTime(raceTime);
      el.raceTime.style.color = '#f3f7ff';
    }
    const lapElapsed = Math.max(0, raceTime - player.lapStartTime);
    const lapRemaining = Math.max(0, lapTimeLimit - lapElapsed);
    el.lapTime.textContent = lapRemaining.toFixed(2) + 's';
    el.lapTime.style.color = lapRemaining <= 10 ? '#ff3355' : '#f3f7ff';
    el.bestLap.textContent = APEX.Storage.formatTime(player.bestLap);

    if (player.isDrifting && player.driftPoints > 5) {
      el.driftBadge.classList.remove('hidden');
      el.driftPoints.textContent = '+' + player.driftPoints;
    } else {
      el.driftBadge.classList.add('hidden');
    }

    el.wrongWay.classList.toggle('hidden', !player.wrongWay);
    el.speedLines.classList.toggle('hidden', !player.isBoosting);

    drawMinimap(track, racers);
  }

  function setupTouchControls(inputState, onLaneSwitch) {
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const container = document.getElementById('touchControls');
    if (isTouch) {
      document.body.classList.add('is-touch');
      container.classList.remove('hidden');
    }

    // Discrete Left/Right lane-switch tap buttons
    [
      { id: 'tcLeft', delta: -1, key: 'left' },
      { id: 'tcRight', delta: 1, key: 'right' }
    ].forEach(({ id, delta, key }) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        APEX.Audio.unlock();
        inputState[key] = true;
        btn.classList.add('pressed');
        if (onLaneSwitch) onLaneSwitch(delta);
      });
      const onUp = (e) => {
        e.preventDefault();
        inputState[key] = false;
        btn.classList.remove('pressed');
      };
      btn.addEventListener('pointerup', onUp);
      btn.addEventListener('pointercancel', onUp);
      btn.addEventListener('pointerleave', onUp);
    });

    // Continuous Accelerate, Slow Down, and Nitro hold buttons
    const bindings = [
      { id: 'tcGas', key: 'up' },
      { id: 'tcDrift', key: 'down' },
      { id: 'tcNitro', key: 'nitro' }
    ];

    bindings.forEach(({ id, key }) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      const onDown = (e) => {
        e.preventDefault();
        APEX.Audio.unlock();
        inputState[key] = true;
        btn.classList.add('pressed');
      };
      const onUp = (e) => {
        e.preventDefault();
        inputState[key] = false;
        btn.classList.remove('pressed');
      };
      btn.addEventListener('pointerdown', onDown);
      btn.addEventListener('pointerup', onUp);
      btn.addEventListener('pointercancel', onUp);
      btn.addEventListener('pointerleave', onUp);
    });
  }

  return {
    setupMinimap,
    update,
    setupTouchControls
  };
})();
