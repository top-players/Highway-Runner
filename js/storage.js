/* =========================================================
   APEX VELOCITY 3D — Data Definitions & LocalStorage State
   ========================================================= */
window.APEX = window.APEX || {};

APEX.PAINT_SWATCHES = [
  { name: 'Velocity Cyan', hex: '#00d9ff' },
  { name: 'Crimson Blaze', hex: '#ff2442' },
  { name: 'Solar Gold', hex: '#ffbe00' },
  { name: 'Emerald Neon', hex: '#00e676' },
  { name: 'Electric Violet', hex: '#8e24ff' },
  { name: 'Pearl White', hex: '#f0f4ff' },
  { name: 'Stealth Matte', hex: '#232938' },
  { name: 'Sunset Orange', hex: '#ff5e1a' }
];

APEX.RIM_SWATCHES = [
  { name: 'Alloy Silver', hex: '#d8e2f0' },
  { name: 'Obsidian Black', hex: '#1c2029' },
  { name: 'Championship Gold', hex: '#ffd000' },
  { name: 'Cyan Anodized', hex: '#00e5ff' },
  { name: 'Racing Red', hex: '#ff2e4c' }
];

APEX.CARS = [
  {
    id: 'coupe',
    name: 'Street Coupe',
    classLabel: 'CLASS D • STARTER',
    cost: 0,
    unlockHint: 'Unlocked by default',
    stats: { speed: 60, accel: 62, handling: 66, nitro: 56 },
    defaultPaint: '#00d9ff',
    defaultRim: '#d8e2f0'
  },
  {
    id: 'rally',
    name: 'Rally Turbo',
    classLabel: 'CLASS C • AWD TURBO',
    cost: 50,
    unlockHint: 'Win Sunset Coast Cup or buy for 50 ★',
    stats: { speed: 68, accel: 74, handling: 76, nitro: 64 },
    defaultPaint: '#ff5e1a',
    defaultRim: '#ffd000'
  },
  {
    id: 'drift',
    name: 'Drift GT',
    classLabel: 'CLASS B • REAR-BIAS GT',
    cost: 100,
    unlockHint: 'Win Neon Midnight Cup or buy for 100 ★',
    stats: { speed: 75, accel: 73, handling: 84, nitro: 78 },
    defaultPaint: '#8e24ff',
    defaultRim: '#d8e2f0'
  },
  {
    id: 'hyper',
    name: 'Carbon Hypercar',
    classLabel: 'CLASS A • AERO CARBON',
    cost: 150,
    unlockHint: 'Win Alpine Pass Cup or buy for 150 ★',
    stats: { speed: 86, accel: 83, handling: 80, nitro: 82 },
    defaultPaint: '#ff2442',
    defaultRim: '#1c2029'
  },
  {
    id: 'cyber',
    name: 'Cyber Prototype',
    classLabel: 'CLASS S • FUTURE EV',
    cost: 200,
    unlockHint: 'Buy for 200 ★',
    stats: { speed: 91, accel: 92, handling: 86, nitro: 90 },
    defaultPaint: '#232938',
    defaultRim: '#00e5ff'
  },
  {
    id: 'apex',
    name: 'Apex Legend',
    classLabel: 'CLASS X • CHAMPIONSHIP PROTOTYPE',
    cost: 250,
    unlockHint: 'Win Grand Apex Cup or buy for 250 ★',
    stats: { speed: 97, accel: 95, handling: 94, nitro: 96 },
    defaultPaint: '#ffbe00',
    defaultRim: '#1c2029'
  }
];

APEX.TRACKS = [
  {
    id: 'sunset',
    name: 'Level 1: Sunset Coast',
    subtitle: 'Golden-hour cliffs, ocean & palms',
    laps: 5,
    lapTimeLimit: 50,
    trafficCount: 10,
    difficulty: 'LEVEL 1',
    rewardWin: 300,
    trialTargets: { gold: 34, silver: 40, bronze: 47 },
    unlockCarId: 'rally'
  },
  {
    id: 'neon',
    name: 'Level 2: Neon Midnight',
    subtitle: 'Glowing skyscrapers & tight turns',
    laps: 5,
    lapTimeLimit: 50,
    trafficCount: 18,
    difficulty: 'LEVEL 2',
    rewardWin: 450,
    trialTargets: { gold: 34, silver: 40, bronze: 47 },
    unlockCarId: 'drift'
  },
  {
    id: 'alpine',
    name: 'Level 3: Alpine Pass',
    subtitle: 'Snowy peaks, tunnels & hairpins',
    laps: 5,
    lapTimeLimit: 50,
    trafficCount: 22,
    difficulty: 'LEVEL 3',
    rewardWin: 600,
    trialTargets: { gold: 35, silver: 42, bronze: 48 },
    unlockCarId: 'hyper'
  },
  {
    id: 'apex_circuit',
    name: 'Level 4: Grand Apex',
    subtitle: 'Floodlit stadium, curbs & chicanes',
    laps: 5,
    lapTimeLimit: 50,
    trafficCount: 26,
    difficulty: 'LEVEL 4',
    rewardWin: 850,
    trialTargets: { gold: 34, silver: 40, bronze: 47 },
    unlockCarId: 'apex'
  }
];

APEX.Storage = (function () {
  const KEY = 'apex_velocity_3d_save_v1';

  function defaultState() {
    const carCustom = {};
    APEX.CARS.forEach((c) => {
      carCustom[c.id] = {
        paint: c.defaultPaint,
        rim: c.defaultRim,
        upgrades: { speed: 0, handling: 0, nitro: 0 }
      };
    });

    return {
      coins: 200,
      selectedCarId: 'coupe',
      selectedTrackId: 'sunset',
      selectedMode: 'career',
      unlockedCars: ['coupe'],
      unlockedTracks: ['sunset'],
      careerWins: {}, // trackId: true
      bestLapTimes: {}, // trackId: seconds
      bestRaceTimes: {}, // trackId: seconds
      trialMedals: {}, // trackId: 'gold'|'silver'|'bronze'
      carCustom: carCustom,
      audioEnabled: true,
      musicEnabled: true
    };
  }

  let state = defaultState();

  function reset() {
    state = defaultState();
    try {
      localStorage.removeItem(KEY);
    } catch (e) {}
  }

  function save() {
    // Progress is intentionally not stored across restarts
  }

  function getState() {
    return state;
  }

  function getCar(carId) {
    return APEX.CARS.find((c) => c.id === carId) || APEX.CARS[0];
  }

  function getEffectiveStats(carId) {
    const car = getCar(carId);
    const custom = state.carCustom[car.id] || { upgrades: { speed: 0, handling: 0, nitro: 0 } };
    const upg = custom.upgrades;
    return {
      speed: Math.min(100, car.stats.speed + upg.speed * 3),
      accel: Math.min(100, car.stats.accel + upg.speed * 2 + upg.handling),
      handling: Math.min(100, car.stats.handling + upg.handling * 3),
      nitro: Math.min(100, car.stats.nitro + upg.nitro * 4)
    };
  }

  function getUpgradeCost(level) {
    return 150 + level * 120;
  }

  function upgradeCar(carId, statKey) {
    const custom = state.carCustom[carId];
    if (!custom) return false;
    const lvl = custom.upgrades[statKey] || 0;
    if (lvl >= 5) return false;
    const cost = getUpgradeCost(lvl);
    if (state.coins < cost) return false;
    state.coins -= cost;
    custom.upgrades[statKey] = lvl + 1;
    save();
    return true;
  }

  function buyCar(carId) {
    if (state.unlockedCars.includes(carId)) return true;
    const car = getCar(carId);
    if (state.coins < car.cost) return false;
    state.coins -= car.cost;
    state.unlockedCars.push(carId);
    state.selectedCarId = carId;
    save();
    return true;
  }

  function formatTime(sec) {
    if (sec === undefined || sec === null || !isFinite(sec)) return '--:--.--';
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    const s = Math.floor(rem);
    const ms = Math.floor((rem - s) * 100);
    return (
      String(mins).padStart(2, '0') +
      ':' +
      String(s).padStart(2, '0') +
      '.' +
      String(ms).padStart(2, '0')
    );
  }

  return {
    getState,
    reset,
    save,
    getCar,
    getEffectiveStats,
    getUpgradeCost,
    upgradeCar,
    buyCar,
    formatTime
  };
})();
