/* =========================================================
   APEX VELOCITY 3D — Procedural 3D Car Builder (6 Models)
   ========================================================= */
window.APEX = window.APEX || {};

APEX.CarBuilder = (function () {
  function createCarMesh(carId, paintHex, rimHex, neonGlow = false) {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const paintMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(paintHex || '#00d9ff'),
      emissive: neonGlow ? new THREE.Color(paintHex || '#00d9ff') : new THREE.Color(0x000000),
      emissiveIntensity: neonGlow ? 0.85 : 0,
      metalness: neonGlow ? 0.35 : 0.65,
      roughness: 0.22
    });

    const rimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(rimHex || '#d8e2f0'),
      emissive: neonGlow ? new THREE.Color(rimHex || '#d8e2f0') : new THREE.Color(0x000000),
      emissiveIntensity: neonGlow ? 0.45 : 0,
      metalness: 0.85,
      roughness: 0.2
    });

    const carbonMat = new THREE.MeshStandardMaterial({
      map: APEX.Textures.getCarbonFiber(),
      metalness: 0.35,
      roughness: 0.45
    });

    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x101826,
      metalness: 0.9,
      roughness: 0.1,
      transparent: true,
      opacity: 0.88
    });

    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x15171c,
      roughness: 0.82,
      metalness: 0.08
    });

    const headMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xdff8ff,
      emissiveIntensity: 1.6
    });

    const tailMat = new THREE.MeshStandardMaterial({
      color: 0xff1e38,
      emissive: 0xff1128,
      emissiveIntensity: 0.9
    });

    const neonMat = new THREE.MeshStandardMaterial({
      color: 0x00e5ff,
      emissive: 0x00e5ff,
      emissiveIntensity: 1.8
    });

    const paintMeshes = [];
    const rimMeshes = [];

    function addPainted(mesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      bodyGroup.add(mesh);
      paintMeshes.push(mesh);
      return mesh;
    }

    function addPart(mesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      bodyGroup.add(mesh);
      return mesh;
    }

    // Silhouette parameters per car
    const specs = {
      coupe: { w: 2.02, l: 4.35, h: 0.56, cabW: 1.54, cabL: 2.05, cabH: 0.52, noseSlope: -0.06, wing: 'lip' },
      rally: { w: 2.12, l: 4.15, h: 0.64, cabW: 1.66, cabL: 2.25, cabH: 0.60, noseSlope: -0.03, wing: 'rally' },
      drift: { w: 2.16, l: 4.45, h: 0.54, cabW: 1.56, cabL: 1.95, cabH: 0.48, noseSlope: -0.08, wing: 'gt' },
      hyper: { w: 2.18, l: 4.58, h: 0.46, cabW: 1.48, cabL: 1.85, cabH: 0.42, noseSlope: -0.12, wing: 'active' },
      cyber: { w: 2.14, l: 4.62, h: 0.48, cabW: 1.50, cabL: 2.15, cabH: 0.40, noseSlope: -0.14, wing: 'cyber' },
      apex:  { w: 2.22, l: 4.75, h: 0.44, cabW: 1.38, cabL: 1.80, cabH: 0.42, noseSlope: -0.15, wing: 'lmp' }
    };
    const s = specs[carId] || specs.coupe;

    // Lower chassis / splitter
    const chassis = addPart(new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.06, 0.18, s.l + 0.14), carbonMat));
    chassis.position.set(0, 0.34, 0);

    // Main lower body
    const mainBody = addPainted(new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.l), paintMat));
    mainBody.position.set(0, 0.38 + s.h * 0.5, 0);

    // Sloped hood
    const hood = addPainted(new THREE.Mesh(new THREE.BoxGeometry(s.w * 0.92, s.h * 0.45, s.l * 0.34), paintMat));
    hood.position.set(0, 0.38 + s.h * 0.72, -s.l * 0.3);
    hood.rotation.x = s.noseSlope;

    // Cabin / Greenhouse
    const cabin = addPart(new THREE.Mesh(new THREE.BoxGeometry(s.cabW, s.cabH, s.cabL), glassMat));
    cabin.position.set(0, 0.38 + s.h + s.cabH * 0.42, 0.15);

    // Roof cap
    const roof = addPainted(new THREE.Mesh(new THREE.BoxGeometry(s.cabW * 0.92, 0.08, s.cabL * 0.7), paintMat));
    roof.position.set(0, 0.38 + s.h + s.cabH * 0.84, 0.2);

    // Side skirts / fenders
    const skirtL = addPart(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, s.l * 0.56), carbonMat));
    skirtL.position.set(-s.w * 0.51, 0.34, 0);
    const skirtR = skirtL.clone();
    skirtR.position.x = s.w * 0.51;
    addPart(skirtR);

    // Car-specific details
    if (carId === 'rally') {
      const scoop = addPart(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.55), carbonMat));
      scoop.position.set(0, 0.38 + s.h + s.cabH * 0.92, 0.1);
      // Rally fog lights
      [-0.36, 0.36].forEach((x) => {
        const fog = addPart(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), headMat));
        fog.rotation.x = Math.PI / 2;
        fog.position.set(x, 0.55, -s.l * 0.52);
      });
    }

    if (carId === 'hyper' || carId === 'apex') {
      // Side air intakes
      [-s.w * 0.5, s.w * 0.5].forEach((x) => {
        const intake = addPart(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.9), carbonMat));
        intake.position.set(x, 0.58, 0.35);
      });
    }

    if (carId === 'cyber') {
      // Glowing front & rear lightbars
      const fBar = addPart(new THREE.Mesh(new THREE.BoxGeometry(s.w * 0.86, 0.07, 0.08), neonMat));
      fBar.position.set(0, 0.60, -s.l * 0.5 - 0.02);
      const sideStripL = addPart(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, s.l * 0.72), neonMat));
      sideStripL.position.set(-s.w * 0.51, 0.45, 0);
      const sideStripR = sideStripL.clone();
      sideStripR.position.x = s.w * 0.51;
      addPart(sideStripR);
    }

    if (carId === 'apex') {
      // Central LMP shark fin
      const fin = addPart(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 1.35), carbonMat));
      fin.position.set(0, 0.38 + s.h + s.cabH * 0.72, 1.05);
    }

    // Spoilers / Wings
    const rearZ = s.l * 0.46;
    const deckY = 0.38 + s.h;
    if (s.wing === 'lip') {
      const lip = addPart(new THREE.Mesh(new THREE.BoxGeometry(s.w * 0.88, 0.08, 0.24), carbonMat));
      lip.position.set(0, deckY + 0.04, rearZ);
    } else if (s.wing === 'rally') {
      const wing = addPainted(new THREE.Mesh(new THREE.BoxGeometry(s.w * 0.94, 0.09, 0.34), paintMat));
      wing.position.set(0, deckY + 0.32, rearZ - 0.05);
      [-0.65, 0.65].forEach((x) => {
        const strut = addPainted(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.28), paintMat));
        strut.position.set(x, deckY + 0.16, rearZ - 0.05);
      });
    } else {
      const wingH = s.wing === 'gt' || s.wing === 'lmp' ? 0.38 : 0.26;
      const wing = addPart(new THREE.Mesh(new THREE.BoxGeometry(s.w * 1.02, 0.07, 0.36), carbonMat));
      wing.position.set(0, deckY + wingH, rearZ);
      [-0.55, 0.55].forEach((x) => {
        const strut = addPart(new THREE.Mesh(new THREE.BoxGeometry(0.06, wingH, 0.2), carbonMat));
        strut.position.set(x, deckY + wingH * 0.5, rearZ);
      });
      // Endplates
      [-s.w * 0.51, s.w * 0.51].forEach((x) => {
        const plate = addPainted(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.42), paintMat));
        plate.position.set(x, deckY + wingH, rearZ);
      });
    }

    // Headlights
    [-s.w * 0.35, s.w * 0.35].forEach((x) => {
      const hl = addPart(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.1), headMat));
      hl.position.set(x, 0.56, -s.l * 0.49);
    });

    // Taillights / Brake lights
    [-s.w * 0.34, s.w * 0.34].forEach((x) => {
      const tl = addPart(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.1), tailMat));
      tl.position.set(x, 0.60, s.l * 0.49);
    });

    // Exhaust pipes + Nitro flame cones
    const flames = [];
    [-0.36, 0.36].forEach((x) => {
      const pipe = addPart(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.22, 10), rimMat));
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(x, 0.34, s.l * 0.51);

      const flameMat = new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.9
      });
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.95, 10), flameMat);
      flame.rotation.x = Math.PI / 2;
      flame.position.set(x, 0.34, s.l * 0.52 + 0.45);
      flame.visible = false;
      bodyGroup.add(flame);
      flames.push(flame);
    });

    // Wheels (FL, FR, RL, RR)
    const wheelRadius = 0.37;
    const wheelWidth = 0.28;
    const wheelGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 20);
    wheelGeo.rotateZ(Math.PI / 2);

    const rimGeo = new THREE.CylinderGeometry(wheelRadius * 0.62, wheelRadius * 0.62, wheelWidth + 0.02, 12);
    rimGeo.rotateZ(Math.PI / 2);

    const spokeGeo = new THREE.BoxGeometry(wheelWidth + 0.04, 0.07, wheelRadius * 1.12);

    const wheelOffsets = [
      { x: -s.w * 0.48, z: -s.l * 0.31, front: true },
      { x:  s.w * 0.48, z: -s.l * 0.31, front: true },
      { x: -s.w * 0.49, z:  s.l * 0.31, front: false },
      { x:  s.w * 0.49, z:  s.l * 0.31, front: false }
    ];

    const wheels = wheelOffsets.map((wo) => {
      const pivot = new THREE.Group();
      pivot.position.set(wo.x, wheelRadius, wo.z);

      const spinGroup = new THREE.Group();
      const tire = new THREE.Mesh(wheelGeo, tireMat);
      tire.castShadow = true;
      const rim = new THREE.Mesh(rimGeo, rimMat);
      const spoke1 = new THREE.Mesh(spokeGeo, rimMat);
      const spoke2 = new THREE.Mesh(spokeGeo, rimMat);
      spoke2.rotation.x = Math.PI / 2;

      rimMeshes.push(rim, spoke1, spoke2);
      spinGroup.add(tire, rim, spoke1, spoke2);
      pivot.add(spinGroup);
      root.add(pivot);

      return { pivot, spinGroup, front: wo.front };
    });

    return {
      root,
      bodyGroup,
      paintMat,
      rimMat,
      tailMat,
      wheels,
      flames,
      setPaint(hex) {
        paintMat.color.set(hex);
      },
      setRim(hex) {
        rimMat.color.set(hex);
      },
      setBraking(isBraking) {
        tailMat.emissiveIntensity = isBraking ? 2.6 : 0.85;
      },
      setNitro(active) {
        flames.forEach((f) => {
          f.visible = active;
          if (active) {
            const sc = 0.85 + Math.random() * 0.55;
            f.scale.set(1, sc, 1);
            f.material.color.setHex(Math.random() > 0.35 ? 0x00e5ff : 0xffaa00);
          }
        });
      },
      updateWheels(speed, steerAngle, dt) {
        const spin = (speed * dt) / wheelRadius;
        wheels.forEach((w) => {
          if (w.front) {
            w.pivot.rotation.y = steerAngle;
          }
          w.spinGroup.rotation.x -= spin;
        });
      }
    };
  }

  return { createCarMesh };
})();
