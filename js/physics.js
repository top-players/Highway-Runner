/* =========================================================
   APEX VELOCITY 3D — Arcade Physics, Drift, Particles & AI
   ========================================================= */
window.APEX = window.APEX || {};

APEX.Particles = (function () {
  const MAX_PARTICLES = 160;
  let pool = [];
  let group = null;

  function init(scene) {
    if (group) scene.remove(group);
    group = new THREE.Group();
    pool = [];
    const spriteTex = APEX.Textures.getParticleSprite();

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const mat = new THREE.SpriteMaterial({
        map: spriteTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      group.add(sprite);
      pool.push({
        sprite,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        grow: 1
      });
    }
    scene.add(group);
  }

  function spawn(pos, vel, colorHex, size, life, grow = 1.8) {
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (p.life <= 0) {
        p.life = life;
        p.maxLife = life;
        p.grow = grow;
        p.vel.copy(vel);
        p.sprite.position.copy(pos);
        p.sprite.scale.set(size, size, 1);
        p.sprite.material.color.setHex(colorHex);
        p.sprite.material.opacity = 0.85;
        p.sprite.visible = true;
        return;
      }
    }
  }

  function emitSmoke(pos) {
    const v = new THREE.Vector3(
      (Math.random() - 0.5) * 2.4,
      0.7 + Math.random() * 1.1,
      (Math.random() - 0.5) * 2.4
    );
    spawn(pos, v, 0xdbe3f0, 0.75, 0.55, 2.4);
  }

  function emitSparks(pos, count = 8) {
    for (let i = 0; i < count; i++) {
      const v = new THREE.Vector3(
        (Math.random() - 0.5) * 14,
        2.5 + Math.random() * 6,
        (Math.random() - 0.5) * 14
      );
      spawn(pos, v, Math.random() > 0.4 ? 0xffaa00 : 0xff4400, 0.42, 0.32, 0.4);
    }
  }

  function update(dt) {
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.sprite.visible = false;
        continue;
      }
      p.sprite.position.addScaledVector(p.vel, dt);
      p.vel.y -= 4.5 * dt;
      const t = p.life / p.maxLife;
      p.sprite.material.opacity = t * 0.75;
      const s = p.sprite.scale.x + p.grow * dt;
      p.sprite.scale.set(s, s, 1);
    }
  }

  return { init, emitSmoke, emitSparks, update };
})();

APEX.SkidMarks = (function () {
  const MAX_MARKS = 220;
  let marks = [];
  let cursor = 0;
  let group = null;
  let geo = null;
  let mat = null;

  function init(scene) {
    if (group) scene.remove(group);
    group = new THREE.Group();
    marks = [];
    cursor = 0;

    geo = new THREE.PlaneGeometry(0.36, 1.35);
    geo.rotateX(-Math.PI / 2);
    mat = new THREE.MeshBasicMaterial({
      color: 0x0b0d12,
      transparent: true,
      opacity: 0.48,
      depthWrite: false
    });

    for (let i = 0; i < MAX_MARKS; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      group.add(m);
      marks.push(m);
    }
    scene.add(group);
  }

  function add(pos, heading) {
    const m = marks[cursor];
    cursor = (cursor + 1) % MAX_MARKS;
    m.position.set(pos.x, pos.y + 0.06, pos.z);
    m.rotation.y = heading;
    m.visible = true;
  }

  return { init, add };
})();

APEX.RacerController = (function () {
  const AI_NAMES = ['KAI', 'NOVA', 'VIPER', 'REX', 'SOLARIS', 'BLITZ', 'AXEL', 'ZARA', 'ORION', 'DRIFT-X', 'TITAN'];
  const AI_PAINTS = [
    '#ff2442', '#ffd000', '#00e676', '#8e24ff', '#ff5e1a',
    '#00d9ff', '#ff2e93', '#f0f4ff', '#22e58b', '#ff9900', '#38bdf8'
  ];
  const AI_CARS = ['rally', 'drift', 'hyper', 'cyber', 'coupe', 'apex'];

  function createRacer(opts) {
    const stats = opts.isPlayer
      ? APEX.Storage.getEffectiveStats(opts.carId)
      : APEX.Storage.getCar(opts.carId).stats;

    // Convert 0..100 stats to physical units (m/s)
    // Moderate cruise (~22 m/s) completes a ~1540m lap in ~70s; Nitro completes it sooner
    const maxSpeed = opts.isPlayer ? (30 + stats.speed * 0.14) : (24 + stats.speed * 0.10);
    const minCruiseSpeed = 16;
    const baseCruiseSpeed = 22;
    const accelRate = 22 + stats.accel * 0.26;
    const turnRate = 1.65 + stats.handling * 0.011;
    const nitroCap = 100;
    const nitroDrain = 26 - stats.nitro * 0.1;

    return {
      isPlayer: !!opts.isPlayer,
      name: opts.name,
      carId: opts.carId,
      mesh: opts.mesh,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      speed: 0,
      minCruiseSpeed,
      baseCruiseSpeed,
      heading: 0,
      steerAngle: 0,
      driftAngle: 0,
      isDrifting: false,
      driftPoints: 0,
      isBoosting: false,
      nitro: 100,
      maxSpeed,
      accelRate,
      turnRate,
      nitroDrain,
      sampleIndex: 0,
      trackDist: 0,
      laneIndex: 1,
      lateralOffset: 0,
      lateralVel: 0,
      lap: 1,
      totalProgress: 0,
      lives: 4,
      maxLives: 4,
      bonusCoins: 0,
      crashedOut: false,
      timedOut: false,
      finished: false,
      finishTime: 0,
      lapStartTime: 0,
      bestLap: Infinity,
      wrongWay: false,
      // AI specific
      aiLaneOffset: opts.aiLaneOffset || 0,
      aiBaseSkill: opts.aiBaseSkill || 0.92,
      smokeTimer: 0,
      collisionCooldown: 0,
      flipTimer: 0
    };
  }

  function getLaneOffset(laneIndex, track, laneCount = 4) {
    const margin = laneCount > 4 ? 3.2 : 3.6;
    const spacing = (track.roadWidth - margin) / (laneCount - 1);
    return (laneIndex - (laneCount - 1) * 0.5) * spacing;
  }

  function getSampleAtDist(track, dist) {
    const len = track.totalLength;
    let d = dist % len;
    if (d < 0) d += len;
    const fIdx = (d / len) * track.N;
    const i0 = Math.floor(fIdx) % track.N;
    const i1 = (i0 + 1) % track.N;
    const alpha = fIdx - Math.floor(fIdx);
    const s0 = track.samples[i0];
    const s1 = track.samples[i1];
    const pos = new THREE.Vector3().lerpVectors(s0.pos, s1.pos, alpha);
    const tangent = new THREE.Vector3().lerpVectors(s0.tangent, s1.tangent, alpha).normalize();
    const right = new THREE.Vector3().lerpVectors(s0.right, s1.right, alpha).normalize();
    return { index: i0, pos, tangent, right };
  }

  function placeOnGrid(racers, track, laneCount = 4) {
    const startIdx = track.N - 6;
    racers.forEach((r, idx) => {
      if (laneCount === 12) {
        // Quick Race: 12 distinct lanes side-by-side (player in lane 5, 11 NPCs in the other 11 lanes)
        const sIdx = startIdx;
        const smp = track.samples[sIdx];
        const lane = r.isPlayer ? 5 : (idx <= 5 ? idx - 1 : idx);
        const lateral = getLaneOffset(lane, track, 12);

        r.laneIndex = lane;
        r.lateralOffset = lateral;
        r.aiLaneOffset = lateral;
        r.lateralVel = 0;
        r.trackDist = smp.s;
        r.pos.copy(smp.pos).addScaledVector(smp.right, lateral);
        r.heading = Math.atan2(-smp.tangent.x, -smp.tangent.z);
        r.speed = r.isPlayer ? r.baseCruiseSpeed : 0;
        r.vel.set(0, 0, 0);
        r.driftAngle = 0;
        r.steerAngle = 0;
        r.nitro = 100;
        r.sampleIndex = sIdx;
        r.lap = 1;
        r.totalProgress = sIdx - track.N;
        r.lives = 4;
        r.maxLives = 4;
        r.bonusCoins = 0;
        r.flipTimer = 0;
        r.crashedOut = false;
        r.timedOut = false;
        r.finished = false;
        r.finishTime = 0;
        r.lapStartTime = 0;
        r.bestLap = Infinity;

        r.mesh.root.position.copy(r.pos);
        r.mesh.root.rotation.y = r.heading;
        return;
      }

      const row = Math.floor(idx / 2);
      const col = idx % 2 === 0 ? -1 : 1;
      const sIdx = (startIdx - row * 4 + track.N) % track.N;
      const smp = track.samples[sIdx];
      const lane = idx % 2 === 0 ? 1 : 2;
      const lateral = r.isPlayer ? getLaneOffset(lane, track, laneCount) : col * 3.4;

      r.laneIndex = lane;
      r.lateralOffset = lateral;
      r.lateralVel = 0;
      r.trackDist = smp.s;
      r.pos.copy(smp.pos).addScaledVector(smp.right, lateral);
      r.heading = Math.atan2(-smp.tangent.x, -smp.tangent.z);
      r.speed = r.isPlayer ? r.baseCruiseSpeed : 0;
      r.vel.set(0, 0, 0);
      r.driftAngle = 0;
      r.steerAngle = 0;
      r.nitro = 100;
      r.sampleIndex = sIdx;
      r.lap = 1;
      r.totalProgress = sIdx - track.N; // slightly behind start line
      r.lives = 4;
      r.maxLives = 4;
      r.bonusCoins = 0;
      r.flipTimer = 0;
      r.crashedOut = false;
      r.timedOut = false;
      r.finished = false;
      r.finishTime = 0;
      r.lapStartTime = 0;
      r.bestLap = Infinity;

      r.mesh.root.position.copy(r.pos);
      r.mesh.root.rotation.y = r.heading;
    });
  }

  function resetToTrack(racer, track, laneCount = 4) {
    const smp = track.samples[racer.sampleIndex];
    racer.trackDist = smp.s;
    racer.laneIndex = Math.max(0, Math.min(laneCount - 1, racer.laneIndex));
    racer.lateralOffset = getLaneOffset(racer.laneIndex, track, laneCount);
    racer.lateralVel = 0;
    racer.pos.copy(smp.pos).addScaledVector(smp.right, racer.lateralOffset);
    racer.heading = Math.atan2(-smp.tangent.x, -smp.tangent.z);
    racer.speed = racer.isPlayer ? racer.baseCruiseSpeed : 0;
    racer.vel.set(0, 0, 0);
    racer.driftAngle = 0;
  }

  function switchLane(racer, delta, laneCount = 4) {
    if (!racer || racer.finished) return;
    racer.laneIndex = Math.max(0, Math.min(laneCount - 1, racer.laneIndex + delta));
  }

  function updateRacer(racer, input, track, dt, raceTime, maxLaps, playerProgress, playerRef, laneCount = 4, timedRace = false) {
    if (racer.collisionCooldown > 0) racer.collisionCooldown -= dt;

    let throttle = 0;
    let brake = 0;
    let steerInput = 0;
    let wantDrift = false;
    let wantNitro = false;

    if (racer.isPlayer && !racer.finished) {
      const accelHeld = input.up;
      const brakeHeld = input.down;
      const wantNitro = input.nitro;

      const canBoost = wantNitro && racer.nitro > 2;
      if (canBoost && !racer.isBoosting) {
        APEX.Audio.playNitroWhoosh();
      }
      racer.isBoosting = canBoost;
      if (racer.isBoosting) {
        racer.nitro = Math.max(0, racer.nitro - racer.nitroDrain * dt);
      } else {
        racer.nitro = Math.min(100, racer.nitro + 4.5 * dt);
      }

      const boostSpeedMult = racer.isBoosting ? 1.36 : 1.0;
      const boostAccelMult = racer.isBoosting ? 1.6 : 1.0;
      const effectiveMaxSpeed = racer.maxSpeed * boostSpeedMult;

      if (accelHeld || racer.isBoosting) {
        racer.speed += racer.accelRate * boostAccelMult * dt;
      } else if (brakeHeld) {
        racer.speed -= racer.accelRate * 1.85 * dt;
      } else {
        // Continuous cruising toward baseCruiseSpeed
        const diffCruise = racer.baseCruiseSpeed - racer.speed;
        racer.speed += diffCruise * Math.min(1, 2.2 * dt);
      }

      racer.speed = Math.max(racer.minCruiseSpeed, Math.min(effectiveMaxSpeed, racer.speed));

      // Advance along track spline
      const prevIdx = racer.sampleIndex;
      racer.trackDist = (racer.trackDist + racer.speed * dt) % track.totalLength;
      const smp = getSampleAtDist(track, racer.trackDist);
      racer.sampleIndex = smp.index;

      // Smooth discrete lane-switching lerp + body tilt
      const targetLat = getLaneOffset(racer.laneIndex, track, laneCount);
      const prevLat = racer.lateralOffset;
      racer.lateralOffset += (targetLat - racer.lateralOffset) * Math.min(1, 11 * dt);
      racer.lateralVel = (racer.lateralOffset - prevLat) / Math.max(0.001, dt);

      racer.pos.copy(smp.pos).addScaledVector(smp.right, racer.lateralOffset);
      const trackYaw = Math.atan2(-smp.tangent.x, -smp.tangent.z);
      const laneYawTilt = Math.max(-0.24, Math.min(0.24, -racer.lateralVel * 0.028));
      racer.heading = trackYaw + laneYawTilt;
      racer.steerAngle = Math.max(-0.35, Math.min(0.35, laneYawTilt * 1.4));
      racer.isDrifting = Math.abs(racer.lateralVel) > 4.5 && input.drift;
      racer.wrongWay = false;

      // Lap counting
      if (prevIdx > track.N * 0.85 && racer.sampleIndex < track.N * 0.15) {
        if (racer.totalProgress > 0) {
          const lapDur = raceTime - racer.lapStartTime;
          if (lapDur > 6 && lapDur < racer.bestLap) {
            racer.bestLap = lapDur;
          }
          racer.lapStartTime = raceTime;
          racer.lap++;
          APEX.Audio.playLapChime();
          if (!timedRace && racer.lap > maxLaps) {
            racer.finished = true;
            racer.finishTime = raceTime;
          }
        } else {
          racer.lapStartTime = raceTime;
        }
      }

      racer.totalProgress = (racer.lap - 1) * track.N + racer.sampleIndex;

      // Update 3D Mesh + Body Tilt (or Crash Flip Animation) + Wheels + Lights
      racer.mesh.root.position.copy(racer.pos);
      racer.mesh.root.rotation.y = racer.heading;
      const pitch = Math.asin(Math.max(-0.5, Math.min(0.5, smp.tangent.y)));
      racer.mesh.root.rotation.x = pitch;

      if (racer.flipTimer > 0) {
        racer.flipTimer = Math.max(0, racer.flipTimer - dt);
        const p = 1 - racer.flipTimer / 0.65;
        racer.mesh.root.position.y += Math.sin(p * Math.PI) * 2.1;
        racer.mesh.bodyGroup.rotation.z = p * Math.PI * 2;
        racer.mesh.bodyGroup.rotation.x = Math.sin(p * Math.PI) * 0.45;
      } else {
        const targetRoll = Math.max(-0.11, Math.min(0.11, -racer.lateralVel * 0.014));
        const targetPitch = accelHeld || racer.isBoosting ? 0.025 : brakeHeld ? -0.045 : 0;
        racer.mesh.bodyGroup.rotation.z += (targetRoll - racer.mesh.bodyGroup.rotation.z) * Math.min(1, 12 * dt);
        racer.mesh.bodyGroup.rotation.x += (targetPitch - racer.mesh.bodyGroup.rotation.x) * Math.min(1, 10 * dt);
      }

      racer.mesh.setBraking(brakeHeld);
      racer.mesh.setNitro(racer.isBoosting);
      racer.mesh.updateWheels(racer.speed, racer.steerAngle, dt);
      return;
    }

    // AI Driver (also drives finished player car smoothly)
    const aiCtrl = computeAI(racer, track, playerProgress, playerRef, laneCount);
    throttle = aiCtrl.throttle;
    brake = aiCtrl.brake;
    steerInput = aiCtrl.steer;
    wantDrift = aiCtrl.drift;
    wantNitro = aiCtrl.nitro;

    // Nitro logic
    const canBoost = wantNitro && racer.nitro > 2 && throttle > 0;
    if (canBoost && !racer.isBoosting && racer.isPlayer) {
      APEX.Audio.playNitroWhoosh();
    }
    racer.isBoosting = canBoost;
    if (racer.isBoosting) {
      racer.nitro = Math.max(0, racer.nitro - racer.nitroDrain * dt);
    } else {
      racer.nitro = Math.min(100, racer.nitro + 3.2 * dt);
    }

    const boostSpeedMult = racer.isBoosting ? 1.28 : 1.0;
    const boostAccelMult = racer.isBoosting ? 1.48 : 1.0;
    const effectiveMaxSpeed = racer.maxSpeed * boostSpeedMult;

    // Acceleration & Braking
    if (throttle > 0) {
      racer.speed += racer.accelRate * boostAccelMult * dt;
    } else if (brake > 0) {
      if (racer.speed > 1) {
        racer.speed -= racer.accelRate * 1.9 * dt;
      } else {
        racer.speed -= racer.accelRate * 0.7 * dt; // Reverse
      }
    } else {
      // Natural rolling drag
      racer.speed *= Math.pow(0.55, dt);
    }

    // Clamp speed
    racer.speed = Math.max(-18, Math.min(effectiveMaxSpeed, racer.speed));

    // Steering & Drift
    const speedFactor = Math.min(1, Math.abs(racer.speed) / 14);
    const reverseSign = racer.speed >= -0.5 ? 1 : -1;
    const targetSteer = steerInput * 0.42;
    racer.steerAngle += (targetSteer - racer.steerAngle) * Math.min(1, 10 * dt);

    const canDrift = wantDrift && Math.abs(steerInput) > 0.1 && racer.speed > 18;
    racer.isDrifting = canDrift;

    const targetDrift = canDrift ? steerInput * 0.38 : 0;
    racer.driftAngle += (targetDrift - racer.driftAngle) * Math.min(1, 7.5 * dt);

    const turnMult = canDrift ? 1.32 : 1.0;
    racer.heading += steerInput * racer.turnRate * turnMult * speedFactor * reverseSign * dt;

    // Move along heading
    const fwdX = -Math.sin(racer.heading);
    const fwdZ = -Math.cos(racer.heading);
    racer.pos.x += fwdX * racer.speed * dt;
    racer.pos.z += fwdZ * racer.speed * dt;

    // Drift Nitro Charge & Particles
    if (racer.isDrifting) {
      racer.nitro = Math.min(100, racer.nitro + 22 * dt);
      racer.driftPoints += Math.round(racer.speed * 1.6 * dt);
      racer.smokeTimer += dt;
      if (racer.smokeTimer > 0.045) {
        racer.smokeTimer = 0;
        const rearL = racer.pos.clone().add(new THREE.Vector3(-Math.cos(racer.heading) * 0.9, 0.1, Math.sin(racer.heading) * 0.9));
        const rearR = racer.pos.clone().add(new THREE.Vector3(Math.cos(racer.heading) * 0.9, 0.1, -Math.sin(racer.heading) * 0.9));
        APEX.Particles.emitSmoke(rearL);
        APEX.Particles.emitSmoke(rearR);
        APEX.SkidMarks.add(rearL, racer.heading);
        APEX.SkidMarks.add(rearR, racer.heading);
      }
    } else if (!wantDrift) {
      racer.driftPoints = 0;
    }

    // Track Spline Projection, Elevation & Guardrail Collision
    const prevIdx = racer.sampleIndex;
    const smp = track.findNearestSample(racer.pos, prevIdx);
    racer.sampleIndex = smp.index;

    // Elevation snap smoothly
    racer.pos.y += (smp.pos.y - racer.pos.y) * Math.min(1, 18 * dt);

    // Lateral offset check
    const toCar = new THREE.Vector3().subVectors(racer.pos, smp.pos);
    const lateral = toCar.dot(smp.right);
    const maxLat = track.roadWidth * 0.5 + 0.55;

    if (Math.abs(lateral) > maxLat) {
      const sign = Math.sign(lateral);
      const excess = Math.abs(lateral) - maxLat;
      racer.pos.addScaledVector(smp.right, -sign * excess);

      // Gentle glancing alignment toward track tangent
      const trackYaw = Math.atan2(-smp.tangent.x, -smp.tangent.z);
      let diff = trackYaw - racer.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      racer.heading += diff * 0.25;
      racer.speed *= 0.88;

      if (racer.collisionCooldown <= 0) {
        racer.collisionCooldown = 0.25;
        APEX.Particles.emitSparks(racer.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), 7);
        if (racer.isPlayer) {
          APEX.Audio.playCollision(Math.min(1, Math.abs(racer.speed) / 45));
        }
      }
    }

    // Wrong way check
    const dotDir = fwdX * smp.tangent.x + fwdZ * smp.tangent.z;
    racer.wrongWay = racer.speed > 5 && dotDir < -0.35;

    // Lap counting (crossing from high index > 0.85*N to low index < 0.15*N)
    if (prevIdx > track.N * 0.85 && racer.sampleIndex < track.N * 0.15) {
      if (racer.totalProgress > 0) {
        const lapDur = raceTime - racer.lapStartTime;
        if (lapDur > 6 && lapDur < racer.bestLap) {
          racer.bestLap = lapDur;
        }
        racer.lapStartTime = raceTime;
        racer.lap++;
        if (racer.isPlayer && !racer.finished) {
          APEX.Audio.playLapChime();
        }
        if (!timedRace && racer.lap > maxLaps && !racer.finished) {
          racer.finished = true;
          racer.finishTime = raceTime;
        }
      } else {
        // First crossing of start line after grid launch
        racer.lapStartTime = raceTime;
      }
    } else if (prevIdx < track.N * 0.15 && racer.sampleIndex > track.N * 0.85) {
      // Backwards over start line
      if (racer.totalProgress > 0) racer.lap = Math.max(1, racer.lap - 1);
    }

    racer.totalProgress = (racer.lap - 1) * track.N + racer.sampleIndex;

    // Update 3D Mesh + Body Lean + Wheels + Lights
    racer.mesh.root.position.copy(racer.pos);
    racer.mesh.root.rotation.y = racer.heading + racer.driftAngle;
    // Match track pitch
    const pitch = Math.asin(Math.max(-0.5, Math.min(0.5, smp.tangent.y)));
    racer.mesh.root.rotation.x = pitch;

    // Body roll & squat (or crash flip animation if crashed out)
    if (racer.flipTimer > 0) {
      racer.flipTimer = Math.max(0, racer.flipTimer - dt);
      const p = 1 - racer.flipTimer / 0.65;
      racer.mesh.root.position.y += Math.sin(p * Math.PI) * 2.1;
      racer.mesh.bodyGroup.rotation.z = p * Math.PI * 2;
      racer.mesh.bodyGroup.rotation.x = Math.sin(p * Math.PI) * 0.45;
    } else {
      const targetRoll = -steerInput * speedFactor * 0.065;
      const targetPitch = (throttle > 0 ? 0.025 : brake > 0 ? -0.04 : 0);
      racer.mesh.bodyGroup.rotation.z += (targetRoll - racer.mesh.bodyGroup.rotation.z) * Math.min(1, 9 * dt);
      racer.mesh.bodyGroup.rotation.x += (targetPitch - racer.mesh.bodyGroup.rotation.x) * Math.min(1, 9 * dt);
    }

    racer.mesh.setBraking(brake > 0 || racer.isDrifting);
    racer.mesh.setNitro(racer.isBoosting);
    racer.mesh.updateWheels(racer.speed, racer.steerAngle, dt);
  }

  function computeAI(racer, track, playerProgress, playerRef, laneCount = 4) {
    // Dodge traffic cars ahead by shifting AI lane offset
    const traffic = APEX.TrafficManager.getTraffic();
    for (let i = 0; i < traffic.length; i++) {
      const t = traffic[i];
      const dxT = t.pos.x - racer.pos.x;
      const dzT = t.pos.z - racer.pos.z;
      const dSq = dxT * dxT + dzT * dzT;
      if (dSq < 480) {
        const tLat = getLaneOffset(t.laneIndex, track, laneCount);
        if (Math.abs(tLat - racer.aiLaneOffset) < 2.6) {
          // Shift to an adjacent open lane
          const nextLane = t.laneIndex < laneCount - 1 ? t.laneIndex + 1 : t.laneIndex - 1;
          racer.aiLaneOffset = getLaneOffset(nextLane, track, laneCount);
        }
      }
    }

    // Strongly dodge the player when approaching from behind so no rear-end ever happens
    let brakeForPlayer = false;
    if (playerRef && racer !== playerRef && !playerRef.finished) {
      const dxP = playerRef.pos.x - racer.pos.x;
      const dzP = playerRef.pos.z - racer.pos.z;
      const dSqP = dxP * dxP + dzP * dzP;
      if (dSqP < 1600) {
        const smp = track.samples[racer.sampleIndex];
        const aheadDot = dxP * smp.tangent.x + dzP * smp.tangent.z;
        if (aheadDot > -1.0 && Math.abs(playerRef.lateralOffset - racer.aiLaneOffset) < 3.4) {
          const dodgeLane = playerRef.laneIndex < laneCount - 1 ? playerRef.laneIndex + 1 : playerRef.laneIndex - 1;
          racer.aiLaneOffset = getLaneOffset(dodgeLane, track, laneCount);
          if (dSqP < 160 && aheadDot > 0) {
            brakeForPlayer = true;
          }
        }
      }
    }

    const lookIdx = (racer.sampleIndex + 16) % track.N;
    const targetSmp = track.samples[lookIdx];
    const targetPos = targetSmp.pos.clone().addScaledVector(targetSmp.right, racer.aiLaneOffset);

    const dx = targetPos.x - racer.pos.x;
    const dz = targetPos.z - racer.pos.z;
    const desiredYaw = Math.atan2(-dx, -dz);

    let diff = desiredYaw - racer.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    const steer = Math.max(-1, Math.min(1, diff * 2.2));

    // Moderate rubber-banding relative to player
    const gap = playerProgress - racer.totalProgress;
    let skill = racer.aiBaseSkill;
    if (gap > 30) skill = Math.min(0.90, skill + 0.05);
    else if (gap < -30) skill = Math.max(0.64, skill - 0.08);

    const sharpTurn = Math.abs(diff) > 0.45;
    const throttle = brakeForPlayer ? 0 : (sharpTurn && racer.speed > racer.maxSpeed * 0.72 ? 0.35 : skill);
    const nitro = false;

    return {
      throttle,
      brake: brakeForPlayer ? 0.7 : 0,
      steer,
      drift: Math.abs(diff) > 0.55 && racer.speed > 26,
      nitro
    };
  }

  function isPlayerFault(player, otherPos, otherSpeed, track) {
    const smp = track.samples[player.sampleIndex];
    const dx = otherPos.x - player.pos.x;
    const dz = otherPos.z - player.pos.z;
    const longDot = dx * smp.tangent.x + dz * smp.tangent.z;
    // Any car coming from behind the player never causes a collision or life loss
    if (longDot < 0.5) {
      return false;
    }
    return true;
  }

  function applyPlayerLifeLoss(player, otherPos) {
    player.lives = Math.max(0, player.lives - 1);
    player.collisionCooldown = 1.25;
    player.flipTimer = 0.65;

    const mid = new THREE.Vector3(
      (otherPos.x + player.pos.x) * 0.5,
      player.pos.y + 0.65,
      (otherPos.z + player.pos.z) * 0.5
    );
    APEX.Particles.emitSparks(mid, 12);
    APEX.Audio.playCollision(0.9);
    APEX.TrafficManager.triggerCrashFeedback();

    if (player.lives <= 0) {
      player.crashedOut = true;
      player.finished = true;
    }
  }

  function resolveCarCollisions(racers, track) {
    const player = racers.find((r) => r.isPlayer);
    if (!player || player.finished || player.collisionCooldown > 0) return;

    const minDist = 2.75;
    for (let i = 0; i < racers.length; i++) {
      const other = racers[i];
      if (other === player) continue;
      const dx = other.pos.x - player.pos.x;
      const dz = other.pos.z - player.pos.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        if (isPlayerFault(player, other.pos, other.speed, track)) {
          applyPlayerLifeLoss(player, other.pos);
          return;
        }
      }
    }
  }

  return {
    AI_NAMES,
    AI_PAINTS,
    AI_CARS,
    createRacer,
    placeOnGrid,
    resetToTrack,
    switchLane,
    getLaneOffset,
    getSampleAtDist,
    isPlayerFault,
    applyPlayerLifeLoss,
    updateRacer,
    resolveCarCollisions
  };
})();

APEX.TrafficManager = (function () {
  const TRAFFIC_COUNT = 14;
  const LIFE_PICKUP_COUNT = 4;
  const TRAFFIC_PAINTS = ['#cfd8e6', '#3a4659', '#2b7de9', '#f2a900', '#e04f5f', '#2ecc71'];
  const NEON_PAINTS = ['#ff00aa', '#39ff14', '#ffe600', '#ff6600', '#bc13fe', '#ff2a6d'];
  const TRAFFIC_CARS = ['coupe', 'rally', 'drift'];
  let traffic = [];
  let lifePickups = [];
  let lastPickupLap = 1;
  let activeLaneCount = 4;
  let screenFlashTimer = 0;

  function getTraffic() {
    return traffic;
  }

  function circularDistAhead(fromDist, toDist, totalLen) {
    let d = (toDist - fromDist) % totalLen;
    if (d < 0) d += totalLen;
    return d;
  }

  function findSafeSpawn(playerDist, totalLen, excludeCar) {
    for (let attempt = 0; attempt < 20; attempt++) {
      const ahead = 140 + Math.random() * 220;
      const candDist = (playerDist + ahead) % totalLen;
      const candLane = Math.floor(Math.random() * activeLaneCount);

      const occupiedLanes = new Set();
      let tooCloseInSameLane = false;

      for (let i = 0; i < traffic.length; i++) {
        const t = traffic[i];
        if (t === excludeCar) continue;
        let diff = Math.abs(t.trackDist - candDist);
        if (diff > totalLen * 0.5) diff = totalLen - diff;
        if (diff < 28) {
          occupiedLanes.add(t.laneIndex);
          if (t.laneIndex === candLane) {
            tooCloseInSameLane = true;
          }
        }
      }

      // Always leave at least 1 open lane
      if (!tooCloseInSameLane && occupiedLanes.size < activeLaneCount - 1) {
        return { trackDist: candDist, laneIndex: candLane };
      }
    }
    return {
      trackDist: (playerDist + 180 + Math.random() * 140) % totalLen,
      laneIndex: Math.floor(Math.random() * activeLaneCount)
    };
  }

  function init(scene, track, playerDist, trafficCount = TRAFFIC_COUNT, neonMode = false, enablePickups = true, laneCount = 4) {
    traffic = [];
    activeLaneCount = laneCount;
    const palette = neonMode ? NEON_PAINTS : TRAFFIC_PAINTS;
    for (let i = 0; i < trafficCount; i++) {
      const carId = TRAFFIC_CARS[i % TRAFFIC_CARS.length];
      const paint = palette[i % palette.length];
      const mesh = APEX.CarBuilder.createCarMesh(carId, paint, neonMode ? paint : '#b0bac9', neonMode);
      scene.add(mesh.root);

      const car = {
        mesh,
        trackDist: 0,
        laneIndex: 0,
        speed: 17 + (i % 5) * 2.5,
        pos: new THREE.Vector3(),
        cooldown: 0
      };
      traffic.push(car);
    }

    // Spread traffic cleanly ahead of the player
    const stepDist = Math.max(14, Math.floor(320 / Math.max(1, trafficCount)));
    for (let i = 0; i < trafficCount; i++) {
      const baseAhead = 55 + i * stepDist;
      const car = traffic[i];
      const slot = findSafeSpawn((playerDist + baseAhead - 140 + track.totalLength) % track.totalLength, track.totalLength, car);
      car.trackDist = slot.trackDist;
      car.laneIndex = slot.laneIndex;
      updateTrafficPose(car, track, 0);
    }

    // Extra Life (+1 ♥) 3D pickups on the track (disabled when enablePickups is false)
    lifePickups = [];
    lastPickupLap = 1;
    if (!enablePickups) return;
    const orbGeo = new THREE.OctahedronGeometry(0.75, 0);
    const ringGeo = new THREE.TorusGeometry(1.05, 0.08, 8, 24);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xff2455,
      emissive: 0xff1144,
      emissiveIntensity: 1.6,
      roughness: 0.2,
      metalness: 0.3
    });
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    for (let i = 0; i < LIFE_PICKUP_COUNT; i++) {
      const group = new THREE.Group();
      const orb = new THREE.Mesh(orbGeo, orbMat);
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      group.add(orb, ring);
      scene.add(group);

      const p = {
        group,
        trackDist: (playerDist + 160 + i * 280) % track.totalLength,
        laneIndex: (i + 1) % 4,
        pos: new THREE.Vector3(),
        phase: i * 1.3,
        collectedThisLap: false
      };
      updatePickupPose(p, track, 0);
      lifePickups.push(p);
    }
  }

  function updatePickupPose(p, track, dt) {
    p.phase += dt * 3.2;
    const smp = APEX.RacerController.getSampleAtDist(track, p.trackDist);
    const lat = APEX.RacerController.getLaneOffset(p.laneIndex, track);
    p.pos.copy(smp.pos).addScaledVector(smp.right, lat);
    p.group.position.set(p.pos.x, p.pos.y + 1.15 + Math.sin(p.phase) * 0.22, p.pos.z);
    p.group.rotation.y += dt * 2.4;
  }

  function updateTrafficPose(car, track, dt) {
    const smp = APEX.RacerController.getSampleAtDist(track, car.trackDist);
    const lat = APEX.RacerController.getLaneOffset(car.laneIndex, track, activeLaneCount);
    car.pos.copy(smp.pos).addScaledVector(smp.right, lat);
    car.mesh.root.position.copy(car.pos);
    car.mesh.root.rotation.y = Math.atan2(-smp.tangent.x, -smp.tangent.z);
    car.mesh.root.rotation.x = Math.asin(Math.max(-0.5, Math.min(0.5, smp.tangent.y)));
    if (dt > 0) car.mesh.updateWheels(car.speed, 0, dt);
  }

  function triggerCrashFeedback() {
    const flash = document.getElementById('screenFlash');
    if (flash) {
      flash.classList.add('active');
      screenFlashTimer = 0.24;
    }
  }

  function update(dt, track, player) {
    if (screenFlashTimer > 0) {
      screenFlashTimer -= dt;
      if (screenFlashTimer <= 0) {
        const flash = document.getElementById('screenFlash');
        if (flash) flash.classList.remove('active');
      }
    }

    const totalLen = track.totalLength;
    for (let i = 0; i < traffic.length; i++) {
      const car = traffic[i];
      if (car.cooldown > 0) car.cooldown -= dt;

      car.trackDist = (car.trackDist + car.speed * dt) % totalLen;

      // Recycle if traffic car falls behind player by > 32m (i.e. ahead distance > totalLen - 32)
      const ahead = circularDistAhead(player.trackDist, car.trackDist, totalLen);
      if (ahead > totalLen - 32 && ahead < totalLen - 2) {
        const slot = findSafeSpawn(player.trackDist, totalLen, car);
        car.trackDist = slot.trackDist;
        car.laneIndex = slot.laneIndex;
        car.speed = 16 + Math.random() * 11;
      }

      updateTrafficPose(car, track, dt);

      // Overlap check against player (no physical bounce; loses a life only if player's fault)
      if (!player.finished && car.cooldown <= 0 && player.collisionCooldown <= 0) {
        const dx = car.pos.x - player.pos.x;
        const dz = car.pos.z - player.pos.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < 8.4) {
          car.cooldown = 1.25;
          if (APEX.RacerController.isPlayerFault(player, car.pos, car.speed, track)) {
            APEX.RacerController.applyPlayerLifeLoss(player, car.pos);
          }
        }
      }
    }

    // Respawn Extra Life pickups at the start of each new lap (max 2 per lap)
    if (player.lap !== lastPickupLap) {
      lastPickupLap = player.lap;
      for (let i = 0; i < lifePickups.length; i++) {
        const p = lifePickups[i];
        p.collectedThisLap = false;
        p.group.visible = true;
        p.trackDist = (player.trackDist + 150 + i * 260) % totalLen;
        p.laneIndex = Math.floor(Math.random() * 4);
      }
    }

    // Update & collect Extra Life pickups
    for (let i = 0; i < lifePickups.length; i++) {
      const p = lifePickups[i];
      if (p.collectedThisLap) continue;
      updatePickupPose(p, track, dt);

      if (!player.finished) {
        const dx = p.pos.x - player.pos.x;
        const dz = p.pos.z - player.pos.z;
        if (dx * dx + dz * dz < 6.8) {
          if (player.lives < player.maxLives) {
            player.lives++;
          } else {
            player.bonusCoins += 25;
          }
          p.collectedThisLap = true;
          p.group.visible = false;
          APEX.Audio.playLapChime();
          APEX.Particles.emitSparks(p.group.position.clone(), 10);
        }
      }
    }
  }

  return { init, update, getTraffic, triggerCrashFeedback };
})();
