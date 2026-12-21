/* =========================================================
   APEX VELOCITY 3D — Main Game Engine, Showroom & Race Loop
   ========================================================= */
(function () {
  const canvas = document.getElementById('gameCanvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.2, 950);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // =========================================================
  // GLOBAL INPUT STATE
  // =========================================================
  const input = {
    up: false,
    down: false,
    left: false,
    right: false,
    drift: false,
    nitro: false
  };

  let activeLaneCount = 4;

  APEX.HUD.setupTouchControls(input, (delta) => {
    if ((currentScreen === 'racing' || currentScreen === 'countdown') && playerRacer) {
      APEX.RacerController.switchLane(playerRacer, delta, activeLaneCount);
    }
  });

  // =========================================================
  // SCENE MANAGEMENT (GARAGE vs RACE)
  // =========================================================
  let currentScreen = 'garage'; // 'garage' | 'countdown' | 'racing' | 'paused' | 'results'
  let garageScene = null;
  let turntable = null;
  let showroomCar = null;
  let garageOrbitYaw = 0.55;
  let garageOrbitDist = 7.2;
  let isDraggingGarage = false;
  let lastPointerX = 0;

  let raceScene = null;
  let activeTrack = null;
  let racers = [];
  let playerRacer = null;
  let raceTime = 0;
  let countdownTimer = 0;
  let lastCountdownInt = 4;
  let maxLaps = 4;
  let lapTimeLimit = 70;
  let cameraMode = 0; // 0: Chase, 1: Bumper, 2: Wide Cinematic, 3: Driver's Seat / Cockpit
  let topViewEnabled = false;
  let mirrorDirt = 0;

  const cockpitEl = {
    overlay: document.getElementById('cockpitOverlay'),
    wheel: document.getElementById('cockpitWheel'),
    speed: document.getElementById('cockpitSpeed'),
    rpm: document.getElementById('cockpitRpm'),
    nitro: document.getElementById('cockpitNitro'),
    mirrorCanvas: document.getElementById('mirrorCanvas'),
    mirrorDirt: document.getElementById('mirrorDirtOverlay'),
    mirrorHint: document.getElementById('mirrorCleanHint')
  };
  const mirrorCtx = cockpitEl.mirrorCanvas ? cockpitEl.mirrorCanvas.getContext('2d') : null;
  let camPosSmooth = new THREE.Vector3();
  let camLookSmooth = new THREE.Vector3();
  let prevPlayerLap = 1;

  // =========================================================
  // 3D GARAGE SHOWROOM
  // =========================================================
  function initGarageScene() {
    garageScene = new THREE.Scene();
    garageScene.background = new THREE.Color(0x070b14);
    garageScene.fog = new THREE.Fog(0x070b14, 14, 42);

    const amb = new THREE.AmbientLight(0x3a4a6e, 0.9);
    garageScene.add(amb);

    const keyLight = new THREE.SpotLight(0xffffff, 2.2, 40, Math.PI / 4, 0.45);
    keyLight.position.set(5, 9, 6);
    keyLight.castShadow = true;
    garageScene.add(keyLight);

    const rimLightCyan = new THREE.PointLight(0x00e5ff, 2.0, 22);
    rimLightCyan.position.set(-6, 3.5, -4);
    garageScene.add(rimLightCyan);

    const rimLightOrange = new THREE.PointLight(0xff5e1a, 1.4, 22);
    rimLightOrange.position.set(6, 3.0, -5);
    garageScene.add(rimLightOrange);

    // Showroom Floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshStandardMaterial({ color: 0x090d18, roughness: 0.35, metalness: 0.6 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    garageScene.add(floor);

    // Turntable Platform
    turntable = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 3.6, 0.22, 48),
      new THREE.MeshStandardMaterial({
        map: APEX.Textures.getTurntableGrid(),
        roughness: 0.3,
        metalness: 0.7
      })
    );
    disc.position.y = 0.11;
    disc.receiveShadow = true;
    turntable.add(disc);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.48, 0.045, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.22;
    turntable.add(ring);

    garageScene.add(turntable);
    refreshShowroomCar();
  }

  function refreshShowroomCar() {
    if (!turntable) return;
    if (showroomCar) {
      turntable.remove(showroomCar.root);
    }
    const st = APEX.Storage.getState();
    const custom = st.carCustom[st.selectedCarId];
    showroomCar = APEX.CarBuilder.createCarMesh(st.selectedCarId, custom.paint, custom.rim);
    showroomCar.root.position.y = 0.22;
    turntable.add(showroomCar.root);
  }

  // Garage Orbit Drag & Zoom
  canvas.addEventListener('pointerdown', (e) => {
    APEX.Audio.unlock();
    if (currentScreen !== 'garage') return;
    isDraggingGarage = true;
    lastPointerX = e.clientX;
  });
  window.addEventListener('pointermove', (e) => {
    if (!isDraggingGarage || currentScreen !== 'garage') return;
    const dx = e.clientX - lastPointerX;
    lastPointerX = e.clientX;
    garageOrbitYaw -= dx * 0.008;
  });
  window.addEventListener('pointerup', () => {
    isDraggingGarage = false;
  });
  canvas.addEventListener('wheel', (e) => {
    if (currentScreen !== 'garage') return;
    garageOrbitDist = Math.max(4.8, Math.min(10.5, garageOrbitDist + e.deltaY * 0.004));
  }, { passive: true });

  // =========================================================
  // GARAGE UI WIRING
  // =========================================================
  const ui = {
    garage: document.getElementById('garageUI'),
    raceHUD: document.getElementById('raceHUD'),
    pauseModal: document.getElementById('pauseModal'),
    resultsModal: document.getElementById('resultsModal'),
    coins: document.getElementById('coinsDisplay'),
    cups: document.getElementById('cupsDisplay'),
    carIdx: document.getElementById('carIndexBadge'),
    carName: document.getElementById('carName'),
    carClass: document.getElementById('carClass'),
    statSpeed: document.getElementById('statSpeed'),
    statAccel: document.getElementById('statAccel'),
    statHandling: document.getElementById('statHandling'),
    statNitro: document.getElementById('statNitro'),
    valSpeed: document.getElementById('valSpeed'),
    valAccel: document.getElementById('valAccel'),
    valHandling: document.getElementById('valHandling'),
    valNitro: document.getElementById('valNitro'),
    paintSwatches: document.getElementById('paintSwatches'),
    rimSwatches: document.getElementById('rimSwatches'),
    carUnlockBox: document.getElementById('carUnlockBox'),
    carUnlockDesc: document.getElementById('carUnlockDesc'),
    btnBuyCar: document.getElementById('btnBuyCar'),
    trackList: document.getElementById('trackList'),
    trackBestLap: document.getElementById('trackBestLap'),
    trackBestRace: document.getElementById('trackBestRace'),
    trackTargets: document.getElementById('trackTargets'),
    modeDesc: document.getElementById('modeDesc'),
    btnStartRace: document.getElementById('btnStartRace'),
    countdownBanner: document.getElementById('countdownBanner'),
    lapBanner: document.getElementById('lapBanner'),
    speedLines: document.getElementById('speedLines')
  };

  function renderGarageUI() {
    const st = APEX.Storage.getState();
    const carIdx = APEX.CARS.findIndex((c) => c.id === st.selectedCarId);
    const car = APEX.CARS[carIdx] || APEX.CARS[0];
    const custom = st.carCustom[car.id];
    const eff = APEX.Storage.getEffectiveStats(car.id);
    const isCarUnlocked = st.unlockedCars.includes(car.id);

    ui.coins.textContent = st.coins;
    const winsCount = Object.keys(st.careerWins).length;
    ui.cups.textContent = winsCount + '/3';

    ui.carIdx.textContent = (carIdx + 1) + ' / ' + APEX.CARS.length;
    ui.carName.textContent = car.name.toUpperCase();
    ui.carClass.textContent = car.classLabel;

    ui.statSpeed.style.width = eff.speed + '%';
    ui.valSpeed.textContent = eff.speed;
    ui.statAccel.style.width = eff.accel + '%';
    ui.valAccel.textContent = eff.accel;
    ui.statHandling.style.width = eff.handling + '%';
    ui.valHandling.textContent = eff.handling;
    ui.statNitro.style.width = eff.nitro + '%';
    ui.valNitro.textContent = eff.nitro;

    // Paint Swatches
    ui.paintSwatches.innerHTML = '';
    APEX.PAINT_SWATCHES.forEach((sw) => {
      const btn = document.createElement('button');
      btn.className = 'swatch' + (custom.paint.toLowerCase() === sw.hex.toLowerCase() ? ' active' : '');
      btn.style.background = sw.hex;
      btn.title = sw.name;
      btn.onclick = () => {
        APEX.Audio.unlock();
        APEX.Audio.playClick();
        custom.paint = sw.hex;
        APEX.Storage.save();
        if (showroomCar) showroomCar.setPaint(sw.hex);
        renderGarageUI();
      };
      ui.paintSwatches.appendChild(btn);
    });

    // Rim Swatches
    ui.rimSwatches.innerHTML = '';
    APEX.RIM_SWATCHES.forEach((sw) => {
      const btn = document.createElement('button');
      btn.className = 'swatch' + (custom.rim.toLowerCase() === sw.hex.toLowerCase() ? ' active' : '');
      btn.style.background = sw.hex;
      btn.title = sw.name;
      btn.onclick = () => {
        APEX.Audio.unlock();
        APEX.Audio.playClick();
        custom.rim = sw.hex;
        APEX.Storage.save();
        if (showroomCar) showroomCar.setRim(sw.hex);
        renderGarageUI();
      };
      ui.rimSwatches.appendChild(btn);
    });

    // Upgrades
    ['speed', 'handling', 'nitro'].forEach((key) => {
      const lvl = custom.upgrades[key] || 0;
      const cost = APEX.Storage.getUpgradeCost(lvl);
      const cap = key.charAt(0).toUpperCase() + key.slice(1);
      const lvlEl = document.getElementById('upg' + cap + 'Lvl');
      const costEl = document.getElementById('upg' + cap + 'Cost');
      const btnEl = document.querySelector(`.upgrade-btn[data-upgrade="${key}"]`);

      lvlEl.textContent = `LV ${lvl}/5`;
      if (lvl >= 5) {
        costEl.textContent = 'MAX';
        btnEl.disabled = true;
      } else {
        costEl.textContent = cost + ' ★';
        btnEl.disabled = !isCarUnlocked || st.coins < cost;
      }
    });

    // Unlock Box
    if (!isCarUnlocked) {
      ui.carUnlockBox.classList.remove('hidden');
      ui.carUnlockDesc.textContent = car.unlockHint;
      ui.btnBuyCar.textContent = `UNLOCK FOR ${car.cost} ★`;
      ui.btnBuyCar.disabled = st.coins < car.cost;
    } else {
      ui.carUnlockBox.classList.add('hidden');
    }

    // Mode Tabs
    document.querySelectorAll('.mode-tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.mode === st.selectedMode);
    });
    const modeDescriptions = {
      career: 'Play sequentially from Level 1 to Level 3 (4 laps, ~70s/lap) against 10 rivals.',
      quick: 'All 3 levels unlocked! Pick any level for a 1-lap, 2-minute race across 12 lanes against 11 NPCs + extra traffic.',
      timetrial: 'All 3 levels unlocked! Solo 4-lap run against the 70s/lap clock.'
    };
    ui.modeDesc.textContent = modeDescriptions[st.selectedMode];

    // If in Career Cup and selected track isn't unlocked yet, snap to latest unlocked track
    if (st.selectedMode === 'career' && !st.unlockedTracks.includes(st.selectedTrackId)) {
      st.selectedTrackId = st.unlockedTracks[st.unlockedTracks.length - 1] || APEX.TRACKS[0].id;
    }

    // Track List (with level preview pictures)
    ui.trackList.innerHTML = '';
    APEX.TRACKS.forEach((tr, i) => {
      const unlocked = st.selectedMode !== 'career' || st.unlockedTracks.includes(tr.id);
      const won = !!st.careerWins[tr.id];
      const medal = st.trialMedals[tr.id];

      const item = document.createElement('button');
      item.className = 'track-item' +
        (st.selectedTrackId === tr.id ? ' active' : '') +
        (!unlocked ? ' locked' : '');

      let badgeHtml = `<span class="track-badge">${tr.difficulty}</span>`;
      if (!unlocked) badgeHtml = `<span class="track-badge">LOCKED</span>`;
      else if (st.selectedMode === 'timetrial' && medal) badgeHtml = `<span class="track-badge won">${medal.toUpperCase()}</span>`;
      else if (won) badgeHtml = `<span class="track-badge won">WON ★</span>`;

      const thumbUrl = APEX.Textures.getTrackPreviewDataUrl(tr.id);
      item.innerHTML = `
        <img class="track-thumb" src="${thumbUrl}" alt="${tr.name}" />
        <div class="track-info">
          <div class="track-item-title">${i + 1}. ${tr.name}</div>
          <div class="track-item-sub">${tr.subtitle}</div>
        </div>
        ${badgeHtml}
      `;
      item.onclick = () => {
        if (!unlocked) return;
        APEX.Audio.unlock();
        APEX.Audio.playClick();
        st.selectedTrackId = tr.id;
        APEX.Storage.save();
        renderGarageUI();
      };
      ui.trackList.appendChild(item);
    });

    // Track Metadata
    const curTrack = APEX.TRACKS.find((t) => t.id === st.selectedTrackId) || APEX.TRACKS[0];
    ui.trackBestLap.textContent = APEX.Storage.formatTime(st.bestLapTimes[curTrack.id]);
    ui.trackBestRace.textContent = APEX.Storage.formatTime(st.bestRaceTimes[curTrack.id]);
    ui.trackTargets.textContent =
      `G ${APEX.Storage.formatTime(curTrack.trialTargets.gold)} / S ${APEX.Storage.formatTime(curTrack.trialTargets.silver)}`;

    ui.btnStartRace.disabled = !isCarUnlocked;
    ui.btnStartRace.querySelector('span').textContent = !isCarUnlocked ? 'UNLOCK CAR TO RACE' : 'START RACE';
  }

  document.getElementById('btnPrevCar').onclick = () => {
    APEX.Audio.unlock();
    APEX.Audio.playClick();
    const st = APEX.Storage.getState();
    const idx = APEX.CARS.findIndex((c) => c.id === st.selectedCarId);
    const nextIdx = (idx - 1 + APEX.CARS.length) % APEX.CARS.length;
    st.selectedCarId = APEX.CARS[nextIdx].id;
    APEX.Storage.save();
    refreshShowroomCar();
    renderGarageUI();
  };

  document.getElementById('btnNextCar').onclick = () => {
    APEX.Audio.unlock();
    APEX.Audio.playClick();
    const st = APEX.Storage.getState();
    const idx = APEX.CARS.findIndex((c) => c.id === st.selectedCarId);
    const nextIdx = (idx + 1) % APEX.CARS.length;
    st.selectedCarId = APEX.CARS[nextIdx].id;
    APEX.Storage.save();
    refreshShowroomCar();
    renderGarageUI();
  };

  document.querySelectorAll('.upgrade-btn').forEach((btn) => {
    btn.onclick = () => {
      APEX.Audio.unlock();
      const st = APEX.Storage.getState();
      if (APEX.Storage.upgradeCar(st.selectedCarId, btn.dataset.upgrade)) {
        APEX.Audio.playLapChime();
        renderGarageUI();
      }
    };
  });

  ui.btnBuyCar.onclick = () => {
    APEX.Audio.unlock();
    const st = APEX.Storage.getState();
    if (APEX.Storage.buyCar(st.selectedCarId)) {
      APEX.Audio.playLapChime();
      renderGarageUI();
    }
  };

  document.querySelectorAll('.mode-tab').forEach((tab) => {
    tab.onclick = () => {
      APEX.Audio.unlock();
      APEX.Audio.playClick();
      const st = APEX.Storage.getState();
      st.selectedMode = tab.dataset.mode;
      APEX.Storage.save();
      renderGarageUI();
    };
  });

  const btnAudioToggle = document.getElementById('btnAudioToggle');
  function updateAudioButton() {
    const st = APEX.Storage.getState();
    btnAudioToggle.innerHTML = st.audioEnabled ? '&#128266;' : '&#128263;';
    document.getElementById('btnToggleMusicPause').textContent = 'MUSIC: ' + (st.musicEnabled ? 'ON' : 'OFF');
  }
  btnAudioToggle.onclick = () => {
    APEX.Audio.unlock();
    const st = APEX.Storage.getState();
    st.audioEnabled = !st.audioEnabled;
    APEX.Storage.save();
    APEX.Audio.syncMute();
    updateAudioButton();
  };

  ui.btnStartRace.onclick = () => {
    APEX.Audio.unlock();
    APEX.Audio.playClick();
    startRace();
  };

  // =========================================================
  // RACE LIFECYCLE
  // =========================================================
  function startRace() {
    const st = APEX.Storage.getState();
    const trackDef = APEX.TRACKS.find((t) => t.id === st.selectedTrackId) || APEX.TRACKS[0];
    maxLaps = st.selectedMode === 'quick' ? 1 : trackDef.laps;
    lapTimeLimit = st.selectedMode === 'quick' ? 120 : (trackDef.lapTimeLimit || 70);
    activeLaneCount = st.selectedMode === 'quick' ? 12 : 4;

    raceScene = new THREE.Scene();
    activeTrack = APEX.TrackBuilder.build(trackDef.id, raceScene, activeLaneCount === 12 ? 42 : null);
    APEX.Particles.init(raceScene);
    APEX.SkidMarks.init(raceScene);
    APEX.HUD.setupMinimap(activeTrack);

    const isNeonLevel = trackDef.id === 'neon';
    const NEON_NPC_PAINTS = ['#ff00aa', '#39ff14', '#ffe600', '#ff5500', '#bc13fe', '#ff2a6d', '#7dff00', '#ffaa00', '#ff1e56', '#a8ff00'];

    racers = [];
    const custom = st.carCustom[st.selectedCarId];
    const pMesh = APEX.CarBuilder.createCarMesh(st.selectedCarId, isNeonLevel ? '#ffffff' : custom.paint, isNeonLevel ? '#00f5ff' : custom.rim, isNeonLevel);
    if (isNeonLevel) {
      // Distinct player underglow + floating cyan arrow marker in Level 2
      const underglow = new THREE.Mesh(
        new THREE.RingGeometry(1.4, 2.35, 32),
        new THREE.MeshBasicMaterial({ color: 0x00ffff, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
      );
      underglow.rotation.x = -Math.PI / 2;
      underglow.position.y = 0.09;
      pMesh.root.add(underglow);

      const marker = new THREE.Mesh(
        new THREE.ConeGeometry(0.42, 0.85, 4),
        new THREE.MeshBasicMaterial({ color: 0x00ffff })
      );
      marker.rotation.x = Math.PI;
      marker.position.set(0, 2.35, 0);
      pMesh.root.add(marker);
    }
    raceScene.add(pMesh.root);

    playerRacer = APEX.RacerController.createRacer({
      isPlayer: true,
      name: 'YOU',
      carId: st.selectedCarId,
      mesh: pMesh
    });
    racers.push(playerRacer);

    // Add 11 NPC Opponents in Quick Race, 10 in Career Cup, 0 in Time Trial
    const npcCount = st.selectedMode === 'quick' ? 11 : st.selectedMode === 'timetrial' ? 0 : 10;
    for (let i = 0; i < npcCount; i++) {
      const aiCarId = APEX.RacerController.AI_CARS[i % APEX.RacerController.AI_CARS.length];
      const aiPaint = isNeonLevel
        ? NEON_NPC_PAINTS[i % NEON_NPC_PAINTS.length]
        : APEX.RacerController.AI_PAINTS[i % APEX.RacerController.AI_PAINTS.length];
      const aiMesh = APEX.CarBuilder.createCarMesh(
        aiCarId,
        aiPaint,
        isNeonLevel ? aiPaint : '#d8e2f0',
        isNeonLevel
      );
      raceScene.add(aiMesh.root);
      racers.push(
        APEX.RacerController.createRacer({
          isPlayer: false,
          name: APEX.RacerController.AI_NAMES[i],
          carId: aiCarId,
          mesh: aiMesh,
          aiLaneOffset: APEX.RacerController.getLaneOffset(i % 4, activeTrack),
          aiBaseSkill: st.selectedMode === 'quick' && i % 3 === 0
            ? 0.84 + (i % 2) * 0.04
            : 0.68 + (i % 5) * 0.025
        })
      );
    }

    const posTotalEl = document.querySelector('#hudPosBox .hud-total');
    if (posTotalEl) posTotalEl.textContent = '/ ' + racers.length;

    const trafficCount = st.selectedMode === 'quick' ? 8 : (trackDef.trafficCount || 12);
    const enablePickups = st.selectedMode !== 'quick';
    APEX.RacerController.placeOnGrid(racers, activeTrack, activeLaneCount);
    APEX.TrafficManager.init(raceScene, activeTrack, playerRacer.trackDist, trafficCount, isNeonLevel, enablePickups, activeLaneCount);

    raceTime = 0;
    countdownTimer = 3.2;
    lastCountdownInt = 4;
    prevPlayerLap = 1;
    mirrorDirt = 0;
    if (cockpitEl.overlay) cockpitEl.overlay.classList.add('hidden');
    currentScreen = 'countdown';

    // Snap camera behind player immediately
    const fwd = new THREE.Vector3(-Math.sin(playerRacer.heading), 0, -Math.cos(playerRacer.heading));
    camPosSmooth.copy(playerRacer.pos).addScaledVector(fwd, -8.5).add(new THREE.Vector3(0, 3.6, 0));
    camLookSmooth.copy(playerRacer.pos).addScaledVector(fwd, 8);

    ui.garage.classList.add('hidden');
    ui.pauseModal.classList.add('hidden');
    ui.resultsModal.classList.add('hidden');
    ui.raceHUD.classList.remove('hidden');
    ui.countdownBanner.classList.remove('hidden', 'go');
    ui.lapBanner.classList.add('hidden');
    ui.speedLines.classList.add('hidden');
  }

  function finishRace() {
    currentScreen = 'results';
    APEX.Audio.updateEngine(0, false, false);
    APEX.Audio.setDriftScreech(0);
    ui.speedLines.classList.add('hidden');

    const st = APEX.Storage.getState();
    const trackDef = APEX.TRACKS.find((t) => t.id === st.selectedTrackId) || APEX.TRACKS[0];

    // Sort standings
    const sorted = [...racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });

    const rank = sorted.indexOf(playerRacer) + 1;
    const totalRacers = sorted.length;

    // Best lap & race records
    if (playerRacer.bestLap < (st.bestLapTimes[trackDef.id] || Infinity)) {
      st.bestLapTimes[trackDef.id] = playerRacer.bestLap;
    }
    if (playerRacer.finishTime < (st.bestRaceTimes[trackDef.id] || Infinity)) {
      st.bestRaceTimes[trackDef.id] = playerRacer.finishTime;
    }

    // Coins & Career Unlocks
    let coinsEarned = playerRacer.bonusCoins || 0;
    let unlockMessages = [];
    const winner = sorted[0];

    if (playerRacer.crashedOut) {
      document.getElementById('resultsBadge').textContent = 'OUT OF LIVES';
      document.getElementById('resultsTitle').textContent = 'CRASHED OUT';
    } else if (playerRacer.timedOut) {
      document.getElementById('resultsBadge').textContent = '50S LAP LIMIT';
      document.getElementById('resultsTitle').textContent = 'TIME UP';
    } else if (st.selectedMode === 'timetrial') {
      const best = playerRacer.bestLap;
      let medal = null;
      if (best <= trackDef.trialTargets.gold) { medal = 'gold'; coinsEarned += trackDef.rewardWin; }
      else if (best <= trackDef.trialTargets.silver) { medal = 'silver'; coinsEarned += Math.round(trackDef.rewardWin * 0.65); }
      else if (best <= trackDef.trialTargets.bronze) { medal = 'bronze'; coinsEarned += Math.round(trackDef.rewardWin * 0.4); }

      if (medal) {
        const prev = st.trialMedals[trackDef.id];
        const order = { bronze: 1, silver: 2, gold: 3 };
        if (!prev || order[medal] > order[prev]) {
          st.trialMedals[trackDef.id] = medal;
        }
        document.getElementById('resultsBadge').textContent = medal.toUpperCase() + ' MEDAL!';
        document.getElementById('resultsTitle').textContent = 'TIME TRIAL COMPLETE';
      } else {
        document.getElementById('resultsBadge').textContent = 'RUN COMPLETE';
        document.getElementById('resultsTitle').textContent = 'KEEP PUSHING!';
      }
    } else if (st.selectedMode === 'quick') {
      const ord = rank === 1 ? '1ST' : rank === 2 ? '2ND' : rank === 3 ? '3RD' : rank + 'TH';
      document.getElementById('resultsBadge').textContent = `2:00 COMPLETE • ${ord} PLACE`;
      document.getElementById('resultsTitle').textContent = rank === 1 ? 'VICTORY!' : `${winner.name} WON!`;
      if (rank === 1) {
        coinsEarned += 150;
        unlockMessages.push('1st Place after 2:00! You won 150 ★ coins!');
      } else {
        unlockMessages.push(`${winner.name} was 1st after 2:00 and won the 150 ★ prize!`);
      }
    } else {
      const ord = rank === 1 ? '1ST' : rank === 2 ? '2ND' : rank === 3 ? '3RD' : rank + 'TH';
      document.getElementById('resultsBadge').textContent = `${ord} PLACE!`;
      document.getElementById('resultsTitle').textContent = rank === 1 ? 'VICTORY' : `${winner.name} WON!`;

      // Descending coin prizes for 1st through 5th position
      const prizeShares = [1.0, 0.65, 0.45, 0.30, 0.15];
      const posPrize = rank <= 5 ? Math.round(trackDef.rewardWin * prizeShares[rank - 1]) : 0;
      coinsEarned += posPrize;

      if (rank === 1) {
        unlockMessages.push(`1st Place Prize: +${posPrize} ★ for car upgrades!`);

        if (st.selectedMode === 'career') {
          const firstWin = !st.careerWins[trackDef.id];
          st.careerWins[trackDef.id] = true;
          if (firstWin) coinsEarned += 150;

          // Unlock next level
          const tIdx = APEX.TRACKS.findIndex((t) => t.id === trackDef.id);
          if (tIdx >= 0 && tIdx + 1 < APEX.TRACKS.length) {
            const nextTrack = APEX.TRACKS[tIdx + 1];
            if (!st.unlockedTracks.includes(nextTrack.id)) {
              st.unlockedTracks.push(nextTrack.id);
              unlockMessages.push(`Unlocked ${nextTrack.name}!`);
            }
          }
          // Unlock reward car
          if (trackDef.unlockCarId && !st.unlockedCars.includes(trackDef.unlockCarId)) {
            st.unlockedCars.push(trackDef.unlockCarId);
            const uCar = APEX.Storage.getCar(trackDef.unlockCarId);
            unlockMessages.push(`Unlocked Car: ${uCar.name}!`);
          }
        }
      } else if (posPrize > 0) {
        unlockMessages.push(`${ord} Place Prize: +${posPrize} ★! (${winner.name} won 1st: ${trackDef.rewardWin} ★)`);
      } else {
        unlockMessages.push(`${winner.name} won 1st place (${trackDef.rewardWin} ★). Finish Top 5 for a coin prize!`);
      }

      // Completing a level unlocks the next level so the player can advance
      const tIdx = APEX.TRACKS.findIndex((t) => t.id === trackDef.id);
      if (tIdx >= 0 && tIdx + 1 < APEX.TRACKS.length) {
        const nextTrack = APEX.TRACKS[tIdx + 1];
        if (!st.unlockedTracks.includes(nextTrack.id)) {
          st.unlockedTracks.push(nextTrack.id);
          unlockMessages.push(`Unlocked ${nextTrack.name}!`);
        }
      }
    }

    // Show "NEXT LEVEL" button only in Career Cup when current level is completed and a next level exists
    const btnNext = document.getElementById('btnResultsNextLevel');
    const curIdx = APEX.TRACKS.findIndex((t) => t.id === trackDef.id);
    if (st.selectedMode === 'career' && !playerRacer.crashedOut && !playerRacer.timedOut && curIdx >= 0 && curIdx + 1 < APEX.TRACKS.length) {
      const nextTrack = APEX.TRACKS[curIdx + 1];
      btnNext.textContent = `GO TO LEVEL ${curIdx + 2} ►`;
      btnNext.classList.remove('hidden');
      btnNext.onclick = () => {
        APEX.Audio.unlock();
        APEX.Audio.playClick();
        st.selectedTrackId = nextTrack.id;
        APEX.Storage.save();
        startRace();
      };
    } else {
      btnNext.classList.add('hidden');
    }

    st.coins += coinsEarned;
    APEX.Storage.save();

    document.getElementById('resultsSub').textContent = `${trackDef.name} • ${st.selectedMode.toUpperCase()}`;
    document.getElementById('resCoins').textContent = `+${coinsEarned} ★`;
    document.getElementById('resTime').textContent = APEX.Storage.formatTime(playerRacer.finishTime);
    document.getElementById('resBestLap').textContent = APEX.Storage.formatTime(playerRacer.bestLap);

    const notice = document.getElementById('resUnlockNotice');
    if (unlockMessages.length > 0) {
      notice.textContent = unlockMessages.join('  •  ');
      notice.classList.remove('hidden');
    } else {
      notice.classList.add('hidden');
    }

    const table = document.getElementById('resultsTable');
    table.innerHTML = '';
    sorted.forEach((r, idx) => {
      const row = document.createElement('div');
      row.className = 'res-row' + (r.isPlayer ? ' player' : '');
      const tStr = r.finished ? APEX.Storage.formatTime(r.finishTime) : `+${((sorted[0].totalProgress - r.totalProgress) * 0.08).toFixed(2)}s`;
      row.innerHTML = `
        <span>#${idx + 1}</span>
        <span>${r.name}</span>
        <span class="res-time">${tStr}</span>
      `;
      table.appendChild(row);
    });

    ui.resultsModal.classList.remove('hidden');
  }

  function exitToGarage() {
    currentScreen = 'garage';
    topViewEnabled = false;
    camera.up.set(0, 1, 0);
    if (cockpitEl.overlay) cockpitEl.overlay.classList.add('hidden');
    APEX.Audio.updateEngine(0, false, false);
    APEX.Audio.setDriftScreech(0);
    ui.raceHUD.classList.add('hidden');
    ui.pauseModal.classList.add('hidden');
    ui.resultsModal.classList.add('hidden');
    ui.speedLines.classList.add('hidden');
    ui.garage.classList.remove('hidden');
    refreshShowroomCar();
    renderGarageUI();
  }

  function togglePause() {
    if (currentScreen === 'racing') {
      currentScreen = 'paused';
      APEX.Audio.updateEngine(0, false, false);
      APEX.Audio.setDriftScreech(0);
      const st = APEX.Storage.getState();
      const tr = APEX.TRACKS.find((t) => t.id === st.selectedTrackId) || APEX.TRACKS[0];
      document.getElementById('pauseTrackName').textContent = tr.name;
      ui.pauseModal.classList.remove('hidden');
    } else if (currentScreen === 'paused') {
      currentScreen = 'racing';
      ui.pauseModal.classList.add('hidden');
    }
  }

  // HUD & Modal Buttons
  document.getElementById('btnHudCam').onclick = () => {
    topViewEnabled = false;
    cameraMode = (cameraMode + 1) % 4;
  };
  document.getElementById('btnHudReset').onclick = () => {
    if (currentScreen === 'racing' && playerRacer && activeTrack) {
      APEX.RacerController.resetToTrack(playerRacer, activeTrack, activeLaneCount);
    }
  };
  document.getElementById('btnHudPause').onclick = togglePause;
  document.getElementById('btnResume').onclick = togglePause;
  document.getElementById('btnRestart').onclick = startRace;
  document.getElementById('btnQuitToGarage').onclick = exitToGarage;
  document.getElementById('btnResultsRestart').onclick = startRace;
  document.getElementById('btnResultsGarage').onclick = exitToGarage;

  document.getElementById('btnToggleMusicPause').onclick = () => {
    const st = APEX.Storage.getState();
    st.musicEnabled = !st.musicEnabled;
    APEX.Storage.save();
    APEX.Audio.syncMute();
    updateAudioButton();
  };

  // =========================================================
  // KEYBOARD CONTROLS
  // =========================================================
  window.addEventListener('keydown', (e) => {
    APEX.Audio.unlock();
    const k = e.key.toLowerCase();
    if (k === 'w' || e.key === 'ArrowUp') input.up = true;
    if (k === 's' || e.key === 'ArrowDown') input.down = true;
    if ((k === 'a' || e.key === 'ArrowLeft') && !e.repeat) {
      input.left = true;
      if ((currentScreen === 'racing' || currentScreen === 'countdown') && playerRacer) {
        APEX.RacerController.switchLane(playerRacer, -1, activeLaneCount);
      }
    }
    if ((k === 'd' || e.key === 'ArrowRight') && !e.repeat) {
      input.right = true;
      if ((currentScreen === 'racing' || currentScreen === 'countdown') && playerRacer) {
        APEX.RacerController.switchLane(playerRacer, 1, activeLaneCount);
      }
    }
    if (e.code === 'Space') { input.drift = true; if (currentScreen === 'racing') e.preventDefault(); }
    if (e.key === 'Shift') input.nitro = true;

    if (k === 'c' && (currentScreen === 'racing' || currentScreen === 'countdown')) {
      topViewEnabled = false;
      cameraMode = (cameraMode + 1) % 4;
    }
    if (k === 't' && !e.repeat && (currentScreen === 'racing' || currentScreen === 'countdown')) {
      topViewEnabled = !topViewEnabled;
    }
    if (e.key === '0' && cameraMode === 3 && !topViewEnabled) {
      mirrorDirt = 0;
      APEX.Audio.playClick();
    }
    if (k === 'r' && currentScreen === 'racing' && playerRacer && activeTrack) {
      APEX.RacerController.resetToTrack(playerRacer, activeTrack, activeLaneCount);
    }
    if ((k === 'p' || e.key === 'Escape') && (currentScreen === 'racing' || currentScreen === 'paused')) {
      togglePause();
    }
  });

  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'w' || e.key === 'ArrowUp') input.up = false;
    if (k === 's' || e.key === 'ArrowDown') input.down = false;
    if (k === 'a' || e.key === 'ArrowLeft') input.left = false;
    if (k === 'd' || e.key === 'ArrowRight') input.right = false;
    if (e.code === 'Space') input.drift = false;
    if (e.key === 'Shift') input.nitro = false;
  });

  // =========================================================
  // CAMERA UPDATE (3 MODES)
  // =========================================================
  function updateRaceCamera(dt) {
    if (!playerRacer) return;
    const fwd = new THREE.Vector3(-Math.sin(playerRacer.heading), 0, -Math.cos(playerRacer.heading));
    const speedNorm = Math.min(1, Math.abs(playerRacer.speed) / playerRacer.maxSpeed);

    let targetFov = 62 + speedNorm * 10 + (playerRacer.isBoosting ? 13 : 0);

    if (topViewEnabled) {
      // Top-down 2D-style perspective looking straight down at the 3D cars
      targetFov = 42 + (playerRacer.isBoosting ? 6 : 0);
      const desiredPos = playerRacer.pos.clone()
        .addScaledVector(fwd, 10)
        .add(new THREE.Vector3(0, 56, 0));
      const desiredLook = playerRacer.pos.clone()
        .addScaledVector(fwd, 10);
      camPosSmooth.lerp(desiredPos, Math.min(1, 12 * dt));
      camLookSmooth.lerp(desiredLook, Math.min(1, 12 * dt));
      camera.up.set(fwd.x, 0, fwd.z).normalize();
    } else {
      camera.up.set(0, 1, 0);
      if (cameraMode === 0) {
        // Dynamic Chase Cam
        const desiredPos = playerRacer.pos.clone()
          .addScaledVector(fwd, -7.8 - speedNorm * 1.6)
          .add(new THREE.Vector3(0, 3.6 + speedNorm * 0.3, 0));
        const desiredLook = playerRacer.pos.clone()
          .addScaledVector(fwd, 11)
          .add(new THREE.Vector3(0, 1.1, 0));
        camPosSmooth.lerp(desiredPos, Math.min(1, 10 * dt));
        camLookSmooth.lerp(desiredLook, Math.min(1, 12 * dt));
      } else if (cameraMode === 1) {
        // Unobstructed Bumper Cam (front car body does not block road)
        targetFov += 6;
        const desiredPos = playerRacer.pos.clone()
          .addScaledVector(fwd, 2.25)
          .add(new THREE.Vector3(0, 1.38, 0));
        const desiredLook = playerRacer.pos.clone()
          .addScaledVector(fwd, 24)
          .add(new THREE.Vector3(0, 1.0, 0));
        camPosSmooth.copy(desiredPos);
        camLookSmooth.copy(desiredLook);
      } else if (cameraMode === 2) {
        // Wide Cinematic Cam
        const desiredPos = playerRacer.pos.clone()
          .addScaledVector(fwd, -12.5)
          .add(new THREE.Vector3(0, 5.4, 0));
        const desiredLook = playerRacer.pos.clone()
          .addScaledVector(fwd, 10)
          .add(new THREE.Vector3(0, 1.0, 0));
        camPosSmooth.lerp(desiredPos, Math.min(1, 7 * dt));
        camLookSmooth.lerp(desiredLook, Math.min(1, 9 * dt));
      } else {
        // Mode 3: Driver's Seat / Cockpit View
        targetFov += 5;
        const desiredPos = playerRacer.pos.clone()
          .addScaledVector(fwd, 2.1)
          .add(new THREE.Vector3(0, 1.52, 0));
        const desiredLook = playerRacer.pos.clone()
          .addScaledVector(fwd, 25)
          .add(new THREE.Vector3(0, 1.05, 0));
        camPosSmooth.copy(desiredPos);
        camLookSmooth.copy(desiredLook);
      }
    }

    updateCockpitOverlay(dt, speedNorm);

    if (Math.abs(targetFov - camera.fov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, 8 * dt);
      camera.updateProjectionMatrix();
    }
    camera.position.copy(camPosSmooth);
    camera.lookAt(camLookSmooth);
  }

  function updateCockpitOverlay(dt, speedNorm) {
    if (!cockpitEl.overlay) return;
    const isCockpit = cameraMode === 3 && !topViewEnabled && (currentScreen === 'racing' || currentScreen === 'countdown');
    cockpitEl.overlay.classList.toggle('hidden', !isCockpit);
    if (!isCockpit || !playerRacer || !activeTrack) return;

    // Steering wheel rotation & dashboard gauges
    const wheelDeg = -playerRacer.steerAngle * 145;
    cockpitEl.wheel.style.transform = `rotate(${wheelDeg.toFixed(1)}deg)`;
    cockpitEl.speed.textContent = Math.round(Math.abs(playerRacer.speed) * 3.6);
    cockpitEl.rpm.style.width = Math.round(Math.min(1, speedNorm * 0.95 + (playerRacer.isBoosting ? 0.12 : 0)) * 100) + '%';
    cockpitEl.nitro.textContent = Math.round(playerRacer.nitro) + '%';

    // Accumulate environment-specific dirt on mirror ONLY in Driver's Seat view
    if (currentScreen === 'racing') {
      mirrorDirt = Math.min(1, mirrorDirt + 0.048 * dt);
    }
    const envClass = activeTrack.id === 'alpine' ? 'env-snow' : activeTrack.id === 'neon' ? 'env-smog' : 'env-dust';
    cockpitEl.mirrorDirt.className = 'mirror-dirt ' + envClass;
    cockpitEl.mirrorDirt.style.opacity = (mirrorDirt * 0.92).toFixed(2);
    cockpitEl.mirrorHint.classList.toggle('hidden', mirrorDirt < 0.32);

    // Draw live Rearview Mirror showing the road & cars behind the player
    if (!mirrorCtx) return;
    const w = cockpitEl.mirrorCanvas.width;
    const h = cockpitEl.mirrorCanvas.height;
    mirrorCtx.clearRect(0, 0, w, h);

    // Sky & road background by track
    const skyColors = { sunset: '#e07a5f', neon: '#080e24', alpine: '#87bce8', apex_circuit: '#0c152b' };
    mirrorCtx.fillStyle = skyColors[activeTrack.id] || '#10182b';
    mirrorCtx.fillRect(0, 0, w, h * 0.42);

    mirrorCtx.fillStyle = '#222733';
    mirrorCtx.beginPath();
    mirrorCtx.moveTo(w * 0.34, h * 0.42);
    mirrorCtx.lineTo(w * 0.66, h * 0.42);
    mirrorCtx.lineTo(w, h);
    mirrorCtx.lineTo(0, h);
    mirrorCtx.closePath();
    mirrorCtx.fill();

    // Center dashed lane marker
    mirrorCtx.strokeStyle = activeTrack.id === 'neon' ? '#00e5ff' : '#ffd000';
    mirrorCtx.lineWidth = 2;
    mirrorCtx.setLineDash([5, 5]);
    mirrorCtx.beginPath();
    mirrorCtx.moveTo(w * 0.5, h * 0.44);
    mirrorCtx.lineTo(w * 0.5, h);
    mirrorCtx.stroke();
    mirrorCtx.setLineDash([]);

    // Project cars behind player into the mirror
    const smp = activeTrack.samples[playerRacer.sampleIndex];
    const allBehind = [];
    const checkCar = (pos, color) => {
      const dx = pos.x - playerRacer.pos.x;
      const dz = pos.z - playerRacer.pos.z;
      const backDist = -(dx * smp.tangent.x + dz * smp.tangent.z);
      if (backDist > 2 && backDist < 120) {
        const latDiff = (dx * smp.right.x + dz * smp.right.z);
        allBehind.push({ backDist, latDiff, color });
      }
    };
    racers.forEach((r) => {
      if (r !== playerRacer) checkCar(r.pos, '#ff3355');
    });
    APEX.TrafficManager.getTraffic().forEach((t) => {
      checkCar(t.pos, '#ffd000');
    });

    allBehind.sort((a, b) => b.backDist - a.backDist);
    allBehind.forEach((c) => {
      const depth = 1 - c.backDist / 120;
      const y = h * (0.44 + depth * 0.48);
      const x = w * 0.5 - (c.latDiff / (activeTrack.roadWidth * 0.5)) * (w * 0.34) * (0.35 + depth * 0.65);
      const cw = 8 + depth * 22;
      const ch = 5 + depth * 12;
      mirrorCtx.fillStyle = c.color;
      mirrorCtx.fillRect(x - cw * 0.5, y - ch * 0.5, cw, ch);
      // Headlights in mirror
      mirrorCtx.fillStyle = '#ffffff';
      mirrorCtx.fillRect(x - cw * 0.4, y - ch * 0.2, 3, 2);
      mirrorCtx.fillRect(x + cw * 0.4 - 3, y - ch * 0.2, 3, 2);
    });
  }

  // =========================================================
  // 5-MINUTE (300s) SESSION LOCK (CODE: 2405)
  // =========================================================
  const LOCK_DURATION = 300;
  let sessionRemainingSec = LOCK_DURATION;
  let sessionLocked = false; // No lock at the beginning of the game
  let lockSaveAccum = 0;

  const lockModal = document.getElementById('lockModal');
  const rulesModal = document.getElementById('rulesModal');
  let showingRules = false;
  const lockBadge = document.getElementById('lockBadge');
  const lockTitle = document.getElementById('lockTitle');
  const lockSub = document.getElementById('lockSub');
  const lockInput = document.getElementById('lockPasswordInput');
  const lockError = document.getElementById('lockError');
  const sessionTimerDisplay = document.getElementById('sessionTimerDisplay');

  function updateSessionTimerUI() {
    if (!sessionTimerDisplay) return;
    const sec = Math.max(0, Math.ceil(sessionRemainingSec));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    sessionTimerDisplay.textContent = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function triggerSessionLock(isTimeout = false) {
    sessionLocked = true;
    sessionRemainingSec = isTimeout ? 0 : LOCK_DURATION;
    updateSessionTimerUI();
    APEX.Audio.updateEngine(0, false, false);
    APEX.Audio.setDriftScreech(0);
    if (isTimeout) {
      lockBadge.textContent = '5-MIN TIME LIMIT';
      lockTitle.textContent = 'GAME LOCKED';
      lockSub.textContent = 'Your 5-minute session has ended. Enter passcode to restart from Level 1.';
    } else {
      lockBadge.textContent = 'PASSCODE REQUIRED';
      lockTitle.textContent = 'HIGHWAY RUNNER';
      lockSub.textContent = 'Enter passcode to unlock and start your 5-minute session.';
    }
    lockError.classList.add('hidden');
    lockInput.value = '';
    lockModal.classList.remove('hidden');
    setTimeout(() => lockInput.focus(), 50);
  }

  function attemptUnlock() {
    if (lockInput.value.trim() === '2405') {
      APEX.Audio.unlock();
      sessionLocked = false;
      sessionRemainingSec = LOCK_DURATION;
      updateSessionTimerUI();
      lockError.classList.add('hidden');
      lockModal.classList.add('hidden');
      // Always start fresh from Level 1, show Rules & Controls first before homepage
      APEX.Storage.reset();
      exitToGarage();
      showingRules = true;
      rulesModal.classList.remove('hidden');
    } else {
      lockError.classList.remove('hidden');
      lockInput.value = '';
      lockInput.focus();
    }
  }

  document.getElementById('btnContinueToHome').onclick = () => {
    APEX.Audio.unlock();
    APEX.Audio.playClick();
    showingRules = false;
    rulesModal.classList.add('hidden');
  };

  document.getElementById('btnUnlockGame').onclick = attemptUnlock;
  lockInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') attemptUnlock();
  });

  updateSessionTimerUI();

  // =========================================================
  // MAIN ANIMATION LOOP
  // =========================================================
  let lastTime = performance.now();

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (sessionLocked || showingRules) {
      if (currentScreen === 'garage') renderer.render(garageScene, camera);
      else if (raceScene) renderer.render(raceScene, camera);
      return;
    }

    sessionRemainingSec -= dt;
    lockSaveAccum += dt;
    if (lockSaveAccum >= 1) {
      lockSaveAccum = 0;
      updateSessionTimerUI();
    }
    if (sessionRemainingSec <= 0) {
      triggerSessionLock(true);
      return;
    }

    if (currentScreen === 'garage') {
      if (!isDraggingGarage) garageOrbitYaw += 0.24 * dt;
      camera.fov = 48;
      camera.updateProjectionMatrix();
      camera.position.set(
        Math.sin(garageOrbitYaw) * garageOrbitDist,
        2.35,
        Math.cos(garageOrbitYaw) * garageOrbitDist
      );
      camera.lookAt(0, 0.78, 0);
      renderer.render(garageScene, camera);
      return;
    }

    if (currentScreen === 'countdown') {
      countdownTimer -= dt;
      const countInt = Math.ceil(countdownTimer);
      if (countInt !== lastCountdownInt && countInt >= 1 && countInt <= 3) {
        lastCountdownInt = countInt;
        ui.countdownBanner.textContent = countInt;
        APEX.Audio.playCountdownBeep(false);
      }
      if (countdownTimer <= 0.25) {
        ui.countdownBanner.textContent = 'GO!';
        ui.countdownBanner.classList.add('go');
        APEX.Audio.playCountdownBeep(true);
        currentScreen = 'racing';
        setTimeout(() => ui.countdownBanner.classList.add('hidden'), 650);
      }
      updateRaceCamera(dt);
      APEX.HUD.update(playerRacer, racers, activeTrack, 1, 0, maxLaps, APEX.Storage.getState().selectedMode, lapTimeLimit);
      renderer.render(raceScene, camera);
      return;
    }

    if (currentScreen === 'racing') {
      raceTime += dt;

      const pProg = playerRacer.totalProgress;
      const isQuickTimed = APEX.Storage.getState().selectedMode === 'quick';
      for (let i = 0; i < racers.length; i++) {
        APEX.RacerController.updateRacer(racers[i], input, activeTrack, dt, raceTime, maxLaps, pProg, playerRacer, activeLaneCount, isQuickTimed);
      }
      APEX.TrafficManager.update(dt, activeTrack, playerRacer);
      APEX.RacerController.resolveCarCollisions(racers, activeTrack);
      APEX.Particles.update(dt);

      // Final Lap banner
      if (playerRacer.lap > prevPlayerLap) {
        prevPlayerLap = playerRacer.lap;
        if (playerRacer.lap === maxLaps) {
          ui.lapBanner.classList.remove('hidden');
          setTimeout(() => ui.lapBanner.classList.add('hidden'), 2000);
        }
      }

      // Rank calculation
      let rank = 1;
      for (let i = 0; i < racers.length; i++) {
        if (racers[i] !== playerRacer && racers[i].totalProgress > playerRacer.totalProgress) {
          rank++;
        }
      }

      // Audio updates
      const rpmNorm = Math.abs(playerRacer.speed) / playerRacer.maxSpeed;
      APEX.Audio.updateEngine(rpmNorm, true, playerRacer.isBoosting);
      APEX.Audio.setDriftScreech(playerRacer.isDrifting ? 0.8 : 0);

      updateRaceCamera(dt);
      APEX.HUD.update(
        playerRacer,
        racers,
        activeTrack,
        rank,
        raceTime,
        maxLaps,
        APEX.Storage.getState().selectedMode,
        lapTimeLimit
      );

      // Enforce 50-second per-lap time limit & 2-minute Quick Race limit
      const activeMode = APEX.Storage.getState().selectedMode;
      if (!playerRacer.finished && activeMode === 'quick' && raceTime >= 120) {
        playerRacer.finished = true;
        playerRacer.finishTime = 120;
      } else if (!playerRacer.finished && (raceTime - playerRacer.lapStartTime) >= lapTimeLimit) {
        playerRacer.timedOut = true;
        playerRacer.finished = true;
        playerRacer.finishTime = raceTime;
      }

      if (playerRacer.finished && (!playerRacer.crashedOut || playerRacer.flipTimer <= 0)) {
        finishRace();
      }

      renderer.render(raceScene, camera);
      return;
    }

    if (currentScreen === 'paused' || currentScreen === 'results') {
      renderer.render(raceScene, camera);
    }
  }

  // Boot (always start fresh from Level 1)
  APEX.Storage.reset();
  initGarageScene();
  updateAudioButton();
  renderGarageUI();
  requestAnimationFrame(animate);
})();
