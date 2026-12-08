/* =========================================================
   APEX VELOCITY 3D — 5 Closed-Loop 3D Tracks & Scenery
   ========================================================= */
window.APEX = window.APEX || {};

APEX.TrackBuilder = (function () {
  const UP = new THREE.Vector3(0, 1, 0);

  const TRACK_DEFS = {
    sunset: {
      skyColor: 0xff8c5a,
      fogColor: 0xff9a6c,
      fogNear: 120,
      fogFar: 520,
      groundColor: 0xc2985b,
      asphalt: 'standard',
      roadWidth: 19,
      sunColor: 0xffd2a6,
      sunIntensity: 1.35,
      ambientColor: 0x6b4c6e,
      points: [
        [0, 2, 0], [0, 3, -95], [35, 8, -190], [115, 14, -245],
        [210, 10, -220], [270, 4, -140], [255, 2, -35], [195, 5, 45],
        [220, 11, 140], [175, 15, 225], [85, 8, 240], [15, 3, 175], [-10, 2, 90]
      ]
    },
    neon: {
      skyColor: 0x070a18,
      fogColor: 0x0b1026,
      fogNear: 90,
      fogFar: 420,
      groundColor: 0x0c101d,
      asphalt: 'neon',
      roadWidth: 18,
      sunColor: 0x66aaff,
      sunIntensity: 0.75,
      ambientColor: 0x263258,
      points: [
        [0, 0, 0], [0, 0, -110], [85, 0, -145], [155, 4, -110],
        [155, 6, -20], [235, 6, 15], [250, 2, 110], [160, 0, 165],
        [85, 0, 120], [50, 4, 195], [-45, 2, 200], [-65, 0, 105], [-15, 0, 65]
      ]
    },
    alpine: {
      skyColor: 0x7cb8e8,
      fogColor: 0xa7d1f2,
      fogNear: 110,
      fogFar: 480,
      groundColor: 0xdce8f2,
      asphalt: 'standard',
      roadWidth: 17.5,
      sunColor: 0xfff8eb,
      sunIntensity: 1.25,
      ambientColor: 0x5c738f,
      points: [
        [0, 4, 0], [0, 8, -95], [45, 18, -175], [135, 28, -210],
        [220, 24, -155], [185, 16, -80], [260, 12, -10], [275, 6, 95],
        [195, 14, 175], [105, 22, 145], [60, 18, 225], [-30, 10, 190], [-20, 5, 95]
      ]
    },
    canyon: {
      skyColor: 0xf49d6e,
      fogColor: 0xe88b5a,
      fogNear: 120,
      fogFar: 520,
      groundColor: 0xb35533,
      asphalt: 'canyon',
      roadWidth: 19,
      sunColor: 0xffe0b2,
      sunIntensity: 1.4,
      ambientColor: 0x6b3a2e,
      points: [
        [0, 6, 0], [0, 6, -135], [60, 12, -235], [175, 16, -255],
        [275, 10, -195], [305, 4, -75], [240, 2, 35], [265, 8, 145],
        [185, 14, 235], [75, 12, 220], [10, 8, 145], [-10, 6, 75]
      ]
    },
    apex_circuit: {
      skyColor: 0x0b1224,
      fogColor: 0x101a33,
      fogNear: 140,
      fogFar: 560,
      groundColor: 0x1a3022,
      asphalt: 'circuit',
      roadWidth: 20,
      sunColor: 0xdbe9ff,
      sunIntensity: 1.05,
      ambientColor: 0x3b4d70,
      points: [
        [0, 0, 0], [0, 0, -130], [50, 2, -225], [160, 4, -240],
        [255, 2, -180], [220, 0, -90], [275, 0, -15], [265, 2, 95],
        [195, 4, 185], [110, 2, 155], [70, 0, 215], [-25, 0, 195], [-15, 0, 95]
      ]
    }
  };

  function build(trackId, scene, roadWidthOverride) {
    const def = TRACK_DEFS[trackId] || TRACK_DEFS.sunset;
    const activeRoadWidth = roadWidthOverride || def.roadWidth;
    const group = new THREE.Group();

    // Sky & Fog
    scene.background = new THREE.Color(def.skyColor);
    scene.fog = new THREE.Fog(def.fogColor, def.fogNear, def.fogFar);

    // Lighting
    const hemi = new THREE.HemisphereLight(def.sunColor, def.ambientColor, 0.75);
    group.add(hemi);

    const sun = new THREE.DirectionalLight(def.sunColor, def.sunIntensity);
    sun.position.set(120, 180, 90);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 550;
    const d = 240;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    group.add(sun);

    // Base Ground Plane
    const groundGeo = new THREE.PlaneGeometry(1800, 1800);
    const groundMat = new THREE.MeshStandardMaterial({
      color: def.groundColor,
      roughness: 0.95,
      metalness: 0.02
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(120, -1.5, 0);
    ground.receiveShadow = true;
    group.add(ground);

    // Closed Spline Curve
    const ctrlPts = def.points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const curve = new THREE.CatmullRomCurve3(ctrlPts, true, 'catmullrom', 0.45);
    const N = 480;
    const spaced = curve.getSpacedPoints(N);
    // getSpacedPoints(N) returns N+1 points where last == first; drop duplicate
    spaced.pop();

    const samples = [];
    let accumS = 0;
    for (let i = 0; i < N; i++) {
      const p = spaced[i];
      const next = spaced[(i + 1) % N];
      const prev = spaced[(i - 1 + N) % N];
      if (i > 0) accumS += p.distanceTo(prev);

      const tangent = new THREE.Vector3().subVectors(next, prev).normalize();
      const right = new THREE.Vector3().crossVectors(tangent, UP).normalize();
      samples.push({
        index: i,
        pos: p,
        tangent,
        right,
        s: accumS
      });
    }
    const totalLength = accumS + spaced[0].distanceTo(spaced[N - 1]);

    // Build Road Ribbon + Curbs + Guardrails
    const halfW = activeRoadWidth * 0.5;
    const roadVerts = [];
    const roadUVs = [];
    const roadIdx = [];

    const curbVerts = [];
    const curbUVs = [];
    const curbIdx = [];

    const railL = [];
    const railR = [];

    for (let i = 0; i <= N; i++) {
      const smp = samples[i % N];
      const p = smp.pos;
      const r = smp.right;
      const vCoord = i * 0.45;

      // Road left/right
      const pL = p.clone().addScaledVector(r, -halfW);
      const pR = p.clone().addScaledVector(r, halfW);
      roadVerts.push(pL.x, pL.y + 0.04, pL.z, pR.x, pR.y + 0.04, pR.z);
      roadUVs.push(0, vCoord, 1, vCoord);

      // Left & right curb strips
      const cL0 = p.clone().addScaledVector(r, -halfW - 1.2);
      const cL1 = p.clone().addScaledVector(r, -halfW);
      const cR0 = p.clone().addScaledVector(r, halfW);
      const cR1 = p.clone().addScaledVector(r, halfW + 1.2);

      curbVerts.push(
        cL0.x, cL0.y + 0.06, cL0.z,
        cL1.x, cL1.y + 0.06, cL1.z,
        cR0.x, cR0.y + 0.06, cR0.z,
        cR1.x, cR1.y + 0.06, cR1.z
      );
      curbUVs.push(0, vCoord * 0.6, 1, vCoord * 0.6, 0, vCoord * 0.6, 1, vCoord * 0.6);

      if (i < N) {
        const b = i * 2;
        roadIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);

        const cb = i * 4;
        curbIdx.push(cb, cb + 1, cb + 4, cb + 1, cb + 5, cb + 4);
        curbIdx.push(cb + 2, cb + 3, cb + 6, cb + 3, cb + 7, cb + 6);
      }

      if (i < N) {
        railL.push(p.clone().addScaledVector(r, -halfW - 1.55).add(new THREE.Vector3(0, 0.55, 0)));
        railR.push(p.clone().addScaledVector(r, halfW + 1.55).add(new THREE.Vector3(0, 0.55, 0)));
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadVerts, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUVs, 2));
    roadGeo.setIndex(roadIdx);
    roadGeo.computeVertexNormals();

    const roadMat = new THREE.MeshStandardMaterial({
      map: APEX.Textures.getAsphalt(def.asphalt),
      roughness: 0.72,
      metalness: 0.08
    });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    group.add(roadMesh);

    // Curbs
    const curbGeo = new THREE.BufferGeometry();
    curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbVerts, 3));
    curbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(curbUVs, 2));
    curbGeo.setIndex(curbIdx);
    curbGeo.computeVertexNormals();

    const curbMat =
      trackId === 'apex_circuit'
        ? new THREE.MeshStandardMaterial({ map: APEX.Textures.getCurbTexture(), roughness: 0.6 })
        : new THREE.MeshStandardMaterial({
            color: trackId === 'neon' ? 0x00e5ff : trackId === 'alpine' ? 0xe6f2ff : 0x6f7582,
            emissive: trackId === 'neon' ? 0x004466 : 0x000000,
            roughness: 0.7
          });
    const curbMesh = new THREE.Mesh(curbGeo, curbMat);
    curbMesh.receiveShadow = true;
    group.add(curbMesh);

    // Guardrail tubes
    const railMat = new THREE.MeshStandardMaterial({
      color: trackId === 'neon' ? 0x1e2b4d : 0x8f9bb0,
      metalness: 0.6,
      roughness: 0.35
    });
    [railL, railR].forEach((pts) => {
      const rCurve = new THREE.CatmullRomCurve3(pts, true);
      const rGeo = new THREE.TubeGeometry(rCurve, 220, 0.24, 6, true);
      const rMesh = new THREE.Mesh(rGeo, railMat);
      rMesh.castShadow = true;
      group.add(rMesh);
    });

    // Start / Finish Line & Overhead Gantry
    buildStartGantry(group, samples[0], activeRoadWidth, trackId);

    // Track-specific Scenery
    buildScenery(group, trackId, samples, activeRoadWidth);

    scene.add(group);

    function findNearestSample(pos, hintIndex) {
      let bestIdx = 0;
      let bestDistSq = Infinity;

      if (hintIndex !== undefined && hintIndex >= 0) {
        const windowSize = 36;
        for (let off = -windowSize; off <= windowSize; off++) {
          const idx = (hintIndex + off + N) % N;
          const sp = samples[idx].pos;
          const dx = pos.x - sp.x;
          const dz = pos.z - sp.z;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestIdx = idx;
          }
        }
        if (bestDistSq < 1600) {
          return samples[bestIdx];
        }
      }

      for (let i = 0; i < N; i++) {
        const sp = samples[i].pos;
        const dx = pos.x - sp.x;
        const dz = pos.z - sp.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
      return samples[bestIdx];
    }

    return {
      id: trackId,
      group,
      samples,
      N,
      roadWidth: activeRoadWidth,
      totalLength,
      findNearestSample
    };
  }

  function buildStartGantry(group, startSample, roadWidth, trackId) {
    const gantry = new THREE.Group();
    gantry.position.copy(startSample.pos);
    const angle = Math.atan2(startSample.tangent.x, startSample.tangent.z);
    gantry.rotation.y = angle;

    // Checkered road strip
    const lineGeo = new THREE.PlaneGeometry(roadWidth, 3.2);
    const lineMat = new THREE.MeshStandardMaterial({
      map: APEX.Textures.getCheckered(),
      roughness: 0.6
    });
    const lineMesh = new THREE.Mesh(lineGeo, lineMat);
    lineMesh.rotation.x = -Math.PI / 2;
    lineMesh.position.y = 0.08;
    gantry.add(lineMesh);

    // Gantry pillars & banner
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x222938, metalness: 0.7, roughness: 0.3 });
    const half = roadWidth * 0.5 + 1.4;
    [-half, half].forEach((x) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.9, 8.5, 0.9), pillarMat);
      p.position.set(x, 4.25, 0);
      p.castShadow = true;
      gantry.add(p);
    });

    const bannerMat = new THREE.MeshStandardMaterial({
      map: APEX.Textures.getNeonSign('HIGHWAY RUNNER', trackId === 'neon' ? '#ff2e93' : '#00e5ff'),
      emissive: 0xffffff,
      emissiveMap: APEX.Textures.getNeonSign('HIGHWAY RUNNER', trackId === 'neon' ? '#ff2e93' : '#00e5ff'),
      emissiveIntensity: 0.75
    });
    const banner = new THREE.Mesh(new THREE.BoxGeometry(roadWidth + 2.8, 2.6, 0.8), bannerMat);
    banner.position.set(0, 7.6, 0);
    gantry.add(banner);

    group.add(gantry);
  }

  function buildScenery(group, trackId, samples, roadWidth) {
    const N = samples.length;
    const halfW = roadWidth * 0.5;

    if (trackId === 'sunset') {
      // Ocean Plane
      const ocean = new THREE.Mesh(
        new THREE.PlaneGeometry(1600, 1600),
        new THREE.MeshStandardMaterial({ color: 0x165a8a, metalness: 0.7, roughness: 0.2 })
      );
      ocean.rotation.x = -Math.PI / 2;
      ocean.position.set(420, -1.2, 0);
      group.add(ocean);

      // Palm Trees & Coastal Rocks
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6e472b, roughness: 0.9 });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x2d8a3e, roughness: 0.7 });
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x8f6b52, roughness: 0.92 });

      for (let i = 6; i < N; i += 10) {
        const s = samples[i];
        const side = i % 20 === 6 ? -1 : 1;
        const dist = halfW + 5 + (i % 7);
        const pos = s.pos.clone().addScaledVector(s.right, side * dist);

        // Palm tree
        const palm = new THREE.Group();
        palm.position.set(pos.x, pos.y - 0.5, pos.z);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 7.5, 7), trunkMat);
        trunk.position.y = 3.75;
        trunk.rotation.z = side * -0.1;
        palm.add(trunk);

        for (let k = 0; k < 5; k++) {
          const frond = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.6, 5), leafMat);
          frond.position.set(side * -0.4, 7.3, 0);
          frond.rotation.z = Math.PI * 0.42;
          frond.rotation.y = (k / 5) * Math.PI * 2;
          palm.add(frond);
        }
        group.add(palm);

        if (i % 30 === 6) {
          const cliff = new THREE.Mesh(new THREE.DodecahedronGeometry(6 + (i % 4), 0), rockMat);
          const cPos = s.pos.clone().addScaledVector(s.right, -1 * (halfW + 18));
          cliff.position.set(cPos.x, cPos.y + 1, cPos.z);
          cliff.scale.set(1.4, 1.8, 1.4);
          group.add(cliff);
        }
      }
    } else if (trackId === 'neon') {
      const bMat1 = new THREE.MeshStandardMaterial({ color: 0x11172b, roughness: 0.4, metalness: 0.6 });
      const winCyan = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
      const winPink = new THREE.MeshBasicMaterial({ color: 0xff2e93 });
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x333c54 });

      for (let i = 4; i < N; i += 8) {
        const s = samples[i];
        [-1, 1].forEach((side) => {
          const d = halfW + 12 + ((i * 3) % 14);
          const pos = s.pos.clone().addScaledVector(s.right, side * d);
          const h = 24 + ((i * 7) % 42);
          const w = 10 + ((i * 5) % 8);
          const bldg = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), bMat1);
          bldg.position.set(pos.x, h * 0.5 - 1.5, pos.z);
          group.add(bldg);

          // Glowing neon strip on building
          const strip = new THREE.Mesh(
            new THREE.BoxGeometry(w + 0.3, 0.5, w + 0.3),
            (i + side) % 2 === 0 ? winCyan : winPink
          );
          strip.position.set(pos.x, h - 4, pos.z);
          group.add(strip);
        });

        // Streetlamps
        if (i % 16 === 4) {
          const lPos = s.pos.clone().addScaledVector(s.right, halfW + 2.2);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 6.5, 6), poleMat);
          pole.position.set(lPos.x, lPos.y + 3.2, lPos.z);
          group.add(pole);

          const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.25, 0.4), winCyan);
          lamp.position.set(lPos.x, lPos.y + 6.4, lPos.z);
          group.add(lamp);
        }
      }
    } else if (trackId === 'alpine') {
      const pineTrunk = new THREE.MeshStandardMaterial({ color: 0x4f3422 });
      const pineLeaf = new THREE.MeshStandardMaterial({ color: 0x1d5237, roughness: 0.85 });
      const snowCap = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.7 });
      const mtnMat = new THREE.MeshStandardMaterial({ color: 0x5d6e82, roughness: 0.9 });

      for (let i = 5; i < N; i += 8) {
        const s = samples[i];
        const side = i % 16 === 5 ? -1 : 1;
        const pos = s.pos.clone().addScaledVector(s.right, side * (halfW + 6 + (i % 8)));

        const tree = new THREE.Group();
        tree.position.set(pos.x, pos.y - 0.5, pos.z);
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.35, 2.2, 6), pineTrunk);
        tr.position.y = 1.1;
        const c1 = new THREE.Mesh(new THREE.ConeGeometry(2.1, 4.8, 7), pineLeaf);
        c1.position.y = 4.0;
        const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.4, 3.4, 7), snowCap);
        c2.position.y = 6.0;
        tree.add(tr, c1, c2);
        group.add(tree);

        if (i % 32 === 5) {
          const mPos = s.pos.clone().addScaledVector(s.right, -side * (halfW + 36));
          const mtn = new THREE.Mesh(new THREE.ConeGeometry(24, 52, 6), mtnMat);
          mtn.position.set(mPos.x, 22, mPos.z);
          group.add(mtn);
        }
      }

      // Two Alpine Tunnels
      [110, 320].forEach((startIdx) => {
        for (let k = 0; k < 18; k += 2) {
          const s = samples[(startIdx + k) % N];
          const arch = new THREE.Mesh(
            new THREE.CylinderGeometry(halfW + 2.4, halfW + 2.4, 4.5, 12, 1, true, 0, Math.PI),
            new THREE.MeshStandardMaterial({ color: 0x3b4454, side: THREE.DoubleSide, roughness: 0.85 })
          );
          arch.position.copy(s.pos);
          arch.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);
          arch.rotation.z = Math.PI / 2;
          arch.rotation.order = 'YXZ';
          group.add(arch);
        }
      });
    } else if (trackId === 'canyon') {
      const mesaMat = new THREE.MeshStandardMaterial({ color: 0x9e4328, roughness: 0.92 });
      const archMat = new THREE.MeshStandardMaterial({ color: 0xb85232, roughness: 0.9 });

      for (let i = 10; i < N; i += 14) {
        const s = samples[i];
        const side = i % 28 === 10 ? -1 : 1;
        const pos = s.pos.clone().addScaledVector(s.right, side * (halfW + 22 + (i % 12)));
        const h = 18 + (i % 20);
        const mesa = new THREE.Mesh(new THREE.CylinderGeometry(10, 15, h, 7), mesaMat);
        mesa.position.set(pos.x, h * 0.5 - 2, pos.z);
        group.add(mesa);
      }

      // Rocky Canyon Arches over track
      [95, 290].forEach((idx) => {
        const s = samples[idx];
        const arch = new THREE.Mesh(new THREE.TorusGeometry(halfW + 3, 2.6, 7, 16, Math.PI), archMat);
        arch.position.copy(s.pos);
        arch.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);
        group.add(arch);
      });
    } else if (trackId === 'apex_circuit') {
      // Grandstands & Floodlights
      const standMat = new THREE.MeshStandardMaterial({ color: 0x26314a, roughness: 0.6 });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0xe6edf7, roughness: 0.4 });
      const lightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

      for (let i = 10; i < 95; i += 14) {
        const s = samples[i];
        const pos = s.pos.clone().addScaledVector(s.right, halfW + 14);
        const stand = new THREE.Group();
        stand.position.copy(pos);
        stand.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);
        const base = new THREE.Mesh(new THREE.BoxGeometry(10, 7, 18), standMat);
        base.position.y = 3.5;
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(11, 0.7, 19), roofMat);
        canopy.position.set(-1, 8.5, 0);
        stand.add(base, canopy);
        group.add(stand);
      }

      for (let i = 0; i < N; i += 40) {
        const s = samples[i];
        const pos = s.pos.clone().addScaledVector(s.right, -(halfW + 9));
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, 16, 6), standMat);
        tower.position.set(pos.x, pos.y + 8, pos.z);
        const head = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 0.8), lightMat);
        head.position.set(pos.x, pos.y + 16, pos.z);
        head.lookAt(s.pos);
        group.add(tower, head);
      }
    }
  }

  return { build };
})();
