// js/world.js - Straight Castle Corridor, Fortified Castle Gate, Torches, Dynamic Atmosphere
(function () {
  window.GAME_CONFIG = {
    CORRIDOR_WIDTH: 10.4,
    CORRIDOR_HALF_W: 5.2,
    PLAYER_BOUNDS_X: 4.15,
    SPAWN_Z: -64,
    GATE_Z: 14,
    PLAYER_START_Z: 6.5,
    PLAYER_MIN_Z: -54,
    PLAYER_MAX_Z: 11.7,
    PLAYER_EYE_Y: 1.72,
    WALL_HEIGHT: 7.5
  };

  const STAGE_THEMES = [
    {
      name: '달빛 성채',
      sky: 0x0a1022,
      fog: 0x0d152a,
      ambient: 0x42577c,
      moon: 0x9ec4ff,
      portal: 0x38bdf8,
      torch: 0xff8a2b
    },
    {
      name: '역병의 안개',
      sky: 0x081a16,
      fog: 0x0b221c,
      ambient: 0x3a6a58,
      moon: 0x86efac,
      portal: 0x22c55e,
      torch: 0xf59e0b
    },
    {
      name: '붉은 혈월',
      sky: 0x1d090e,
      fog: 0x260c13,
      ambient: 0x703945,
      moon: 0xfca5a5,
      portal: 0xef4444,
      torch: 0xff6b2b
    },
    {
      name: '심연의 폭풍',
      sky: 0x130b24,
      fog: 0x1a0f31,
      ambient: 0x5c4388,
      moon: 0xd8b4fe,
      portal: 0xa855f7,
      torch: 0xe879f9
    },
    {
      name: '군주의 밤',
      sky: 0x1f0b05,
      fog: 0x2c0e06,
      ambient: 0x80422b,
      moon: 0xfdba74,
      portal: 0xff3b00,
      torch: 0xff5500
    }
  ];

  function createStoneTexture(baseHex, lineHex, tileX, tileY, variation) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = lineHex;
    ctx.fillRect(0, 0, 256, 256);

    const w = 256 / tileX;
    const h = 256 / tileY;

    const baseR = parseInt(baseHex.slice(1, 3), 16);
    const baseG = parseInt(baseHex.slice(3, 5), 16);
    const baseB = parseInt(baseHex.slice(5, 7), 16);

    for (let row = 0; row < tileY; row++) {
      const offset = (row % 2) * (w * 0.5);
      for (let col = -1; col <= tileX; col++) {
        const v = Math.floor((Math.random() - 0.5) * variation);
        const r = Math.max(0, Math.min(255, baseR + v));
        const g = Math.max(0, Math.min(255, baseG + v));
        const b = Math.max(0, Math.min(255, baseB + v));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(col * w + offset + 2, row * h + 2, w - 4, h - 4);

        // Subtle highlight edge
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(col * w + offset + 2, row * h + 2, w - 4, 3);
      }
    }

    // Subtle grain
    for (let i = 0; i < 650; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.05)';
      ctx.fillRect(x, y, 2, 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function createGateTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    // Dark oak planks
    ctx.fillStyle = '#332015';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 16; i++) {
      const x = i * 32;
      const shade = 38 + ((i * 19) % 18);
      ctx.fillStyle = `rgb(${shade + 18}, ${shade}, ${Math.floor(shade * 0.65)})`;
      ctx.fillRect(x + 2, 0, 28, 512);
    }

    // Center seam
    ctx.fillStyle = '#110a06';
    ctx.fillRect(252, 0, 8, 512);

    // Iron bands
    const bands = [50, 175, 315, 440];
    for (const by of bands) {
      ctx.fillStyle = '#2a303c';
      ctx.fillRect(0, by, 512, 28);
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, by, 512, 5);
      // Rivets
      ctx.fillStyle = '#94a3b8';
      for (let rx = 20; rx < 512; rx += 42) {
        ctx.beginPath();
        ctx.arc(rx, by + 14, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Glowing arcane seal emblem on the castle gate
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(256, 256, 78, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(256, 162);
    ctx.lineTo(318, 256);
    ctx.lineTo(256, 350);
    ctx.lineTo(194, 256);
    ctx.closePath();
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    return tex;
  }

  class CastleWorld {
    constructor(scene) {
      this.scene = scene;
      this.torches = [];
      this.torchLights = [];
      this.embers = [];
      this.portalRings = [];
      this.gateShockwaveMesh = null;
      this.gateShockwaveTimer = 0;
      this.gateFlashTimer = 0;

      this._setupAtmosphere();
      this._buildCorridor();
      this._buildCastleGate();
      this._buildSpawnPortal();
      this._buildStarsAndMoon();
      this._buildEmbers();
      this.applyStageTheme(1);
    }

    _setupAtmosphere() {
      this.scene.background = new THREE.Color(0x0a1022);
      this.scene.fog = new THREE.FogExp2(0x0d152a, 0.022);

      this.hemiLight = new THREE.HemisphereLight(0x6b8cff, 0x1a1412, 0.85);
      this.scene.add(this.hemiLight);

      this.ambientLight = new THREE.AmbientLight(0x42577c, 0.55);
      this.scene.add(this.ambientLight);

      this.moonLight = new THREE.DirectionalLight(0x9ec4ff, 0.9);
      this.moonLight.position.set(16, 42, -25);
      this.scene.add(this.moonLight);
    }

    _buildCorridor() {
      const cfg = window.GAME_CONFIG;
      const length = cfg.GATE_Z - cfg.SPAWN_Z + 12; // 90m long straight corridor
      const centerZ = (cfg.GATE_Z + cfg.SPAWN_Z) * 0.5;

      // Cobblestone straight lane floor
      const floorTex = createStoneTexture('#363b47', '#1a1d24', 4, 4, 22);
      floorTex.repeat.set(3, Math.round(length / 3.5));
      const floorMat = new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.88,
        metalness: 0.12
      });
      const floorGeo = new THREE.PlaneGeometry(cfg.CORRIDOR_WIDTH + 1.2, length);
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, 0, centerZ);
      this.scene.add(floor);

      // Center royal runner / guidance line stripes (visualizing the straight lane clearly)
      const laneMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0x0f172a,
        roughness: 0.6,
        metalness: 0.35
      });
      const laneRunner = new THREE.Mesh(new THREE.PlaneGeometry(2.8, length - 4), laneMat);
      laneRunner.rotation.x = -Math.PI / 2;
      laneRunner.position.set(0, 0.015, centerZ);
      this.scene.add(laneRunner);

      // Glowing lane edge trims
      this.laneTrimMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.35
      });
      for (const side of [-1, 1]) {
        const trim = new THREE.Mesh(new THREE.PlaneGeometry(0.08, length - 6), this.laneTrimMat);
        trim.rotation.x = -Math.PI / 2;
        trim.position.set(side * 1.45, 0.02, centerZ);
        this.scene.add(trim);
      }

      // Defensive threshold line near the Castle Gate ("이 선을 넘기지 마라!")
      const dangerLineMat = new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.65
      });
      const dangerLine = new THREE.Mesh(new THREE.PlaneGeometry(cfg.CORRIDOR_WIDTH - 0.4, 0.22), dangerLineMat);
      dangerLine.rotation.x = -Math.PI / 2;
      dangerLine.position.set(0, 0.025, cfg.GATE_Z - 2.4);
      this.scene.add(dangerLine);

      // Castle Walls (Left & Right)
      const wallTex = createStoneTexture('#3e4352', '#1c1f28', 4, 4, 24);
      wallTex.repeat.set(Math.round(length / 5), 2);
      const wallMat = new THREE.MeshStandardMaterial({
        map: wallTex,
        roughness: 0.9,
        metalness: 0.1
      });

      const pillarMat = new THREE.MeshStandardMaterial({
        color: 0x2c3240,
        roughness: 0.85,
        metalness: 0.18
      });

      for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(1.4, cfg.WALL_HEIGHT, length), wallMat);
        wall.position.set(side * (cfg.CORRIDOR_HALF_W + 0.7), cfg.WALL_HEIGHT / 2, centerZ);
        this.scene.add(wall);

        // Battlement merlons along top of walls
        for (let z = cfg.SPAWN_Z; z <= cfg.GATE_Z; z += 4.5) {
          const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.15, 2.2), pillarMat);
          merlon.position.set(side * (cfg.CORRIDOR_HALF_W + 0.7), cfg.WALL_HEIGHT + 0.55, z);
          this.scene.add(merlon);
        }
      }

      // Stone Pillars, Overhead Castle Archways, and Flickering Torches
      let torchLightIndex = 0;
      for (let z = cfg.GATE_Z - 4; z >= cfg.SPAWN_Z + 4; z -= 9.5) {
        // Overhead gothic stone beam every 2nd pillar
        const isArch = Math.abs(Math.round((z - (cfg.GATE_Z - 4)) / 9.5)) % 2 === 0;
        if (isArch) {
          const beam = new THREE.Mesh(
            new THREE.BoxGeometry(cfg.CORRIDOR_WIDTH + 1.6, 1.0, 1.25),
            pillarMat
          );
          beam.position.set(0, cfg.WALL_HEIGHT - 0.4, z);
          this.scene.add(beam);
        }

        for (const side of [-1, 1]) {
          // Wall buttress pillar
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.95, cfg.WALL_HEIGHT + 0.4, 1.15), pillarMat);
          pillar.position.set(side * (cfg.CORRIDOR_HALF_W - 0.1), cfg.WALL_HEIGHT / 2, z);
          this.scene.add(pillar);

          // Torch bracket & flame
          const tx = side * (cfg.CORRIDOR_HALF_W - 0.72);
          const ty = 3.25;

          const handle = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.04, 0.7, 6),
            new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.9 })
          );
          handle.position.set(tx, ty - 0.25, z);
          handle.rotation.z = side * 0.35;
          this.scene.add(handle);

          const flameMat = new THREE.MeshBasicMaterial({ color: 0xffaa33 });
          const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), flameMat);
          flame.position.set(tx - side * 0.12, ty + 0.15, z);
          flame.scale.set(0.75, 1.4, 0.75);
          this.scene.add(flame);

          this.torches.push({
            mesh: flame,
            baseY: ty + 0.15,
            phase: Math.random() * Math.PI * 2
          });
        }

        // Add real point light in the center of the corridor at torch height (performance friendly!)
        if (torchLightIndex < 6) {
          const light = new THREE.PointLight(0xff8a2b, 1.65, 22, 1.6);
          light.position.set(0, 3.8, z);
          this.scene.add(light);
          this.torchLights.push({
            light,
            baseIntensity: 1.65,
            phase: Math.random() * Math.PI * 2
          });
          torchLightIndex++;
        }
      }
    }

    _buildCastleGate() {
      const cfg = window.GAME_CONFIG;
      const gateGroup = new THREE.Group();
      gateGroup.position.set(0, 0, cfg.GATE_Z);

      // Massive castle keep wall framing the gate
      const keepMat = new THREE.MeshStandardMaterial({
        color: 0x252b38,
        roughness: 0.9,
        metalness: 0.15
      });

      // Left & right gatehouse towers
      for (const side of [-1, 1]) {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(3.4, 13.5, 4.2), keepMat);
        tower.position.set(side * 5.8, 6.75, 1.2);
        gateGroup.add(tower);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(3.9, 1.2, 4.7), keepMat);
        cap.position.set(side * 5.8, 13.8, 1.2);
        gateGroup.add(cap);
      }

      // Upper gatehouse parapet
      const header = new THREE.Mesh(new THREE.BoxGeometry(10.6, 5.2, 3.2), keepMat);
      header.position.set(0, 9.1, 0.9);
      gateGroup.add(header);

      // Actual fortified wooden & iron Castle Gate doors
      const gateTex = createGateTexture();
      this.gateDoorMat = new THREE.MeshStandardMaterial({
        map: gateTex,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.35,
        roughness: 0.72,
        metalness: 0.3
      });
      this.gateDoor = new THREE.Mesh(new THREE.BoxGeometry(8.6, 6.6, 0.75), this.gateDoorMat);
      this.gateDoor.position.set(0, 3.3, -0.35);
      gateGroup.add(this.gateDoor);

      // Glowing shield bar / energy rune barrier on the gate
      this.gateBarrierMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide
      });
      this.gateBarrier = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 6.6), this.gateBarrierMat);
      this.gateBarrier.position.set(0, 3.3, -0.85);
      gateGroup.add(this.gateBarrier);

      // Gate light illuminating the gate face when player looks back
      this.gateLight = new THREE.PointLight(0x38bdf8, 1.9, 16);
      this.gateLight.position.set(0, 4.2, -2.5);
      gateGroup.add(this.gateLight);

      // Gate shockwave ring (for Castle Shield Shockwave upgrade)
      const shockMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide
      });
      this.gateShockwaveMesh = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.6, 28), shockMat);
      this.gateShockwaveMesh.rotation.x = -Math.PI / 2;
      this.gateShockwaveMesh.position.set(0, 0.35, cfg.GATE_Z - 1.2);
      this.scene.add(this.gateShockwaveMesh);

      this.gateGroup = gateGroup;
      this.scene.add(gateGroup);
    }

    _buildSpawnPortal() {
      const cfg = window.GAME_CONFIG;
      const portalGroup = new THREE.Group();
      portalGroup.position.set(0, 0, cfg.SPAWN_Z - 1.5);

      const archMat = new THREE.MeshStandardMaterial({
        color: 0x1b1e29,
        roughness: 0.9
      });

      // Dark stone archway at far end of the straight corridor
      for (const side of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(2.2, 8.5, 2.4), archMat);
        col.position.set(side * 5.2, 4.25, 0);
        portalGroup.add(col);
      }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(12.6, 2.2, 2.6), archMat);
      lintel.position.set(0, 8.2, 0);
      portalGroup.add(lintel);

      // Swirling dark portal plane
      this.portalCoreMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide
      });
      const portalCore = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 7.2), this.portalCoreMat);
      portalCore.position.set(0, 3.6, 0.2);
      portalGroup.add(portalCore);

      // Rotating cursed rings
      for (let i = 0; i < 2; i++) {
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.7 - i * 0.2,
          side: THREE.DoubleSide
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(2.4 + i * 0.9, 2.65 + i * 0.9, 32), ringMat);
        ring.position.set(0, 3.5, 0.4 + i * 0.15);
        portalGroup.add(ring);
        this.portalRings.push(ring);
      }

      this.portalLight = new THREE.PointLight(0x38bdf8, 2.5, 24);
      this.portalLight.position.set(0, 3.5, 2.5);
      portalGroup.add(this.portalLight);

      this.scene.add(portalGroup);
    }

    _buildStarsAndMoon() {
      // Starfield overhead
      const starGeo = new THREE.BufferGeometry();
      const count = 420;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 180;
        positions[i * 3 + 1] = 24 + Math.random() * 65;
        positions[i * 3 + 2] = -120 + Math.random() * 160;
      }
      starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const starMat = new THREE.PointsMaterial({
        color: 0xdbeafe,
        size: 0.45,
        transparent: true,
        opacity: 0.85,
        fog: false
      });
      this.stars = new THREE.Points(starGeo, starMat);
      this.scene.add(this.stars);

      // Giant dramatic Moon at the far end of the corridor sky
      this.moonMat = new THREE.MeshBasicMaterial({
        color: 0xdbeafe,
        fog: false
      });
      this.moonMesh = new THREE.Mesh(new THREE.SphereGeometry(7.2, 24, 24), this.moonMat);
      this.moonMesh.position.set(0, 26, -112);
      this.scene.add(this.moonMesh);
    }

    _buildEmbers() {
      const cfg = window.GAME_CONFIG;
      const count = 75;
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * cfg.CORRIDOR_WIDTH;
        pos[i * 3 + 1] = 0.5 + Math.random() * 6.5;
        pos[i * 3 + 2] = cfg.SPAWN_Z + Math.random() * (cfg.GATE_Z - cfg.SPAWN_Z);
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.emberMat = new THREE.PointsMaterial({
        color: 0xfdba74,
        size: 0.13,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      this.emberPoints = new THREE.Points(geo, this.emberMat);
      this.scene.add(this.emberPoints);
    }

    applyStageTheme(stage) {
      const isBoss = stage % 5 === 0;
      const themeIndex = isBoss ? 4 : (stage - 1) % 4;
      const theme = STAGE_THEMES[themeIndex];
      this.currentTheme = theme;

      this.scene.background.setHex(theme.sky);
      this.scene.fog.color.setHex(theme.fog);
      this.ambientLight.color.setHex(theme.ambient);
      this.moonLight.color.setHex(theme.moon);
      this.moonMat.color.setHex(theme.moon);
      this.portalCoreMat.color.setHex(theme.portal);
      this.portalLight.color.setHex(theme.portal);
      this.laneTrimMat.color.setHex(theme.portal);

      for (const r of this.portalRings) {
        r.material.color.setHex(theme.portal);
      }
      for (const t of this.torchLights) {
        t.light.color.setHex(theme.torch);
      }
      return theme.name;
    }

    triggerGateHit(hpRatio) {
      this.gateFlashTimer = 0.35;
      if (hpRatio <= 0.35) {
        this.gateBarrierMat.color.setHex(0xef4444);
        this.gateLight.color.setHex(0xef4444);
      } else if (hpRatio <= 0.65) {
        this.gateBarrierMat.color.setHex(0xf59e0b);
        this.gateLight.color.setHex(0xf59e0b);
      } else {
        this.gateBarrierMat.color.setHex(0x38bdf8);
        this.gateLight.color.setHex(0x38bdf8);
      }
    }

    triggerGateShockwave() {
      this.gateShockwaveTimer = 0.55;
      this.gateShockwaveMesh.scale.set(1, 1, 1);
      this.gateShockwaveMesh.material.opacity = 0.85;
    }

    update(dt, time, gateHpRatio) {
      // Flicker wall torches
      for (const t of this.torches) {
        const f = Math.sin(time * 13 + t.phase) * 0.14 + Math.cos(time * 21 + t.phase) * 0.08;
        t.mesh.scale.set(0.75 + f * 0.5, 1.4 + f, 0.75 + f * 0.5);
        t.mesh.position.y = t.baseY + f * 0.15;
      }
      for (const tl of this.torchLights) {
        tl.light.intensity = tl.baseIntensity + Math.sin(time * 10 + tl.phase) * 0.25;
      }

      // Spin cursed spawn portal rings
      if (this.portalRings.length >= 2) {
        this.portalRings[0].rotation.z = time * 0.9;
        this.portalRings[1].rotation.z = -time * 0.65;
      }

      // Drift ambient embers upward
      const posAttr = this.emberPoints.geometry.attributes.position;
      const arr = posAttr.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] += dt * (0.45 + ((i % 7) * 0.06));
        arr[i] += Math.sin(time + i) * dt * 0.15;
        if (arr[i + 1] > 7.2) {
          arr[i + 1] = 0.3;
        }
      }
      posAttr.needsUpdate = true;

      // Castle Gate damage flash & energy barrier pulse
      if (this.gateFlashTimer > 0) {
        this.gateFlashTimer = Math.max(0, this.gateFlashTimer - dt);
        this.gateDoorMat.emissive.setHex(0xdc2626);
        this.gateDoorMat.emissiveIntensity = 0.4 + this.gateFlashTimer * 3.0;
        this.gateBarrierMat.opacity = 0.35 + this.gateFlashTimer * 0.9;
      } else {
        const baseColor = gateHpRatio <= 0.35 ? 0x7f1d1d : gateHpRatio <= 0.65 ? 0x78350f : 0x0c4a6e;
        this.gateDoorMat.emissive.setHex(baseColor);
        this.gateDoorMat.emissiveIntensity = 0.28 + Math.sin(time * 3) * 0.08;
        this.gateBarrierMat.opacity = 0.12 + Math.sin(time * 2.5) * 0.05;
      }

      // Gate shockwave animation
      if (this.gateShockwaveTimer > 0) {
        this.gateShockwaveTimer = Math.max(0, this.gateShockwaveTimer - dt);
        const progress = 1 - this.gateShockwaveTimer / 0.55;
        const scale = 1 + progress * 8.5;
        this.gateShockwaveMesh.scale.set(scale, scale, 1);
        this.gateShockwaveMesh.material.opacity = (1 - progress) * 0.8;
      }
    }
  }

  window.CastleWorld = CastleWorld;
})();
