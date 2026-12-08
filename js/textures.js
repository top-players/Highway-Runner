/* =========================================================
   APEX VELOCITY 3D — Procedural Canvas Texture Generator
   ========================================================= */
window.APEX = window.APEX || {};

APEX.Textures = (function () {
  const cache = {};

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function getAsphalt(variant = 'standard') {
    const key = 'asphalt_' + variant;
    if (cache[key]) return cache[key];

    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');

    const baseColor = variant === 'neon' ? '#171b28' : variant === 'canyon' ? '#2c2524' : '#23262e';
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 512, 512);

    // Asphalt grain noise
    for (let i = 0; i < 9000; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = Math.random() > 0.5 ? 255 : 0;
      ctx.fillStyle = `rgba(${v},${v},${v},${Math.random() * 0.06})`;
      ctx.fillRect(x, y, 2, 2);
    }

    // Subtle tire wear tracks
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(105, 0, 70, 512);
    ctx.fillRect(337, 0, 70, 512);

    // Edge shoulder lines
    ctx.fillStyle = variant === 'neon' ? '#00e5ff' : '#e6ebf5';
    ctx.fillRect(16, 0, 10, 512);
    ctx.fillRect(486, 0, 10, 512);

    // Center dashed lane line
    ctx.fillStyle = variant === 'neon' ? '#ff2e93' : variant === 'circuit' ? '#ffffff' : '#ffd000';
    for (let y = 16; y < 512; y += 96) {
      ctx.fillRect(250, y, 12, 54);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    cache[key] = tex;
    return tex;
  }

  function getCarbonFiber() {
    if (cache.carbon) return cache.carbon;
    const c = makeCanvas(64, 64);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#14171f';
    ctx.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 8) {
      for (let x = 0; x < 64; x += 8) {
        ctx.fillStyle = (x + y) % 16 === 0 ? '#242a38' : '#191d28';
        ctx.fillRect(x, y, 4, 8);
        ctx.fillStyle = '#2d3445';
        ctx.fillRect(x + 4, y, 4, 4);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    cache.carbon = tex;
    return tex;
  }

  function getCurbTexture() {
    if (cache.curb) return cache.curb;
    const c = makeCanvas(128, 256);
    const ctx = c.getContext('2d');
    for (let y = 0; y < 256; y += 64) {
      ctx.fillStyle = (y / 64) % 2 === 0 ? '#ff2442' : '#f4f7ff';
      ctx.fillRect(0, y, 128, 64);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    cache.curb = tex;
    return tex;
  }

  function getCheckered() {
    if (cache.checker) return cache.checker;
    const c = makeCanvas(256, 64);
    const ctx = c.getContext('2d');
    const size = 16;
    for (let y = 0; y < 64; y += size) {
      for (let x = 0; x < 256; x += size) {
        ctx.fillStyle = ((x / size + y / size) % 2 === 0) ? '#ffffff' : '#11141c';
        ctx.fillRect(x, y, size, size);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    cache.checker = tex;
    return tex;
  }

  function getNeonSign(label, accent = '#00e5ff') {
    const key = 'sign_' + label + '_' + accent;
    if (cache[key]) return cache[key];
    const c = makeCanvas(512, 160);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#090c18';
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 144);
    ctx.font = '900 54px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = accent;
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, 256, 82);
    const tex = new THREE.CanvasTexture(c);
    cache[key] = tex;
    return tex;
  }

  function getTurntableGrid() {
    if (cache.turntable) return cache.turntable;
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0d1322';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(0, 229, 255, 0.25)';
    ctx.lineWidth = 2;
    [90, 150, 210, 246].forEach((r) => {
      ctx.beginPath();
      ctx.arc(256, 256, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(a) * 90, 256 + Math.sin(a) * 90);
      ctx.lineTo(256 + Math.cos(a) * 246, 256 + Math.sin(a) * 246);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    cache.turntable = tex;
    return tex;
  }

  function getParticleSprite() {
    if (cache.particle) return cache.particle;
    const c = makeCanvas(64, 64);
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.4, 'rgba(255,255,255,0.6)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    cache.particle = tex;
    return tex;
  }

  function getTrackPreviewDataUrl(trackId) {
    const key = 'preview_' + trackId;
    if (cache[key]) return cache[key];
    const c = makeCanvas(160, 96);
    const ctx = c.getContext('2d');

    if (trackId === 'sunset') {
      const sky = ctx.createLinearGradient(0, 0, 0, 60);
      sky.addColorStop(0, '#ff6a4d');
      sky.addColorStop(1, '#ffc371');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, 160, 96);
      ctx.fillStyle = '#ffd56b';
      ctx.beginPath();
      ctx.arc(118, 34, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#165a8a';
      ctx.fillRect(0, 52, 160, 44);
      // Palm silhouette
      ctx.fillStyle = '#1f2b1d';
      ctx.fillRect(24, 24, 4, 34);
      ctx.beginPath();
      ctx.arc(26, 24, 12, Math.PI, Math.PI * 2);
      ctx.fill();
    } else if (trackId === 'neon') {
      ctx.fillStyle = '#070b1a';
      ctx.fillRect(0, 0, 160, 96);
      const heights = [48, 62, 38, 66, 52, 44];
      heights.forEach((h, i) => {
        ctx.fillStyle = '#111833';
        ctx.fillRect(i * 27 + 2, 62 - h, 22, h);
        ctx.fillStyle = i % 2 === 0 ? '#00f5ff' : '#ff00aa';
        ctx.fillRect(i * 27 + 2, 62 - h + 4, 22, 3);
      });
    } else if (trackId === 'alpine') {
      const sky = ctx.createLinearGradient(0, 0, 0, 60);
      sky.addColorStop(0, '#4f93d6');
      sky.addColorStop(1, '#cbe6ff');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, 160, 96);
      ctx.fillStyle = '#5c6e82';
      ctx.beginPath();
      ctx.moveTo(0, 64); ctx.lineTo(42, 18); ctx.lineTo(88, 64);
      ctx.moveTo(64, 64); ctx.lineTo(116, 14); ctx.lineTo(160, 64);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(31, 30); ctx.lineTo(42, 18); ctx.lineTo(53, 30);
      ctx.moveTo(103, 27); ctx.lineTo(116, 14); ctx.lineTo(129, 27);
      ctx.fill();
      ctx.fillStyle = '#1d5237';
      ctx.fillRect(0, 60, 160, 36);
    } else {
      ctx.fillStyle = '#091124';
      ctx.fillRect(0, 0, 160, 96);
      // Stadium floodlights
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(18, 14, 18, 6);
      ctx.fillRect(124, 14, 18, 6);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.moveTo(27, 20); ctx.lineTo(10, 64); ctx.lineTo(48, 64);
      ctx.moveTo(133, 20); ctx.lineTo(112, 64); ctx.lineTo(150, 64);
      ctx.fill();
      ctx.fillStyle = '#1b3524';
      ctx.fillRect(0, 56, 160, 40);
    }

    // Perspective Road
    ctx.fillStyle = '#232732';
    ctx.beginPath();
    ctx.moveTo(62, 54);
    ctx.lineTo(98, 54);
    ctx.lineTo(144, 96);
    ctx.lineTo(16, 96);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = trackId === 'neon' ? '#00f5ff' : '#ffd000';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(80, 56);
    ctx.lineTo(80, 96);
    ctx.stroke();
    ctx.setLineDash([]);

    const url = c.toDataURL('image/png');
    cache[key] = url;
    return url;
  }

  return {
    getAsphalt,
    getCarbonFiber,
    getCurbTexture,
    getCheckered,
    getNeonSign,
    getTurntableGrid,
    getParticleSprite,
    getTrackPreviewDataUrl
  };
})();
