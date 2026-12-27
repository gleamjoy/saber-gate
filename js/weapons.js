// js/weapons.js - Dual Plasma Claws & Quad Missile Launcher 3D Models, Projectiles & Explosions
(function () {
  const WEAPON_DEFS = [
    {
      id: 'saber',
      hotkey: '1',
      icon: '⚔️',
      name: '광선검',
      shortDesc: '균형 · 3연속 베기',
      primaryLabel: '광선검 베기',
      skillLabel: '⚡ 플라즈마 파동 (우클릭 / F)',
      skillShort: '플라즈마 파동',
      baseSkillCost: 34,
      crosshairClass: 'ch-saber'
    },
    {
      id: 'claws',
      hotkey: '2',
      icon: '🐾',
      name: '에너지 클로',
      shortDesc: '초고속 · 쌍수 난무',
      primaryLabel: '쌍수 초고속 할퀴기',
      skillLabel: '❌ 크로스 립 난무 (우클릭 / F)',
      skillShort: '크로스 립',
      baseSkillCost: 26,
      crosshairClass: 'ch-claws'
    },
    {
      id: 'missile',
      hotkey: '3',
      icon: '🚀',
      name: '미사일 발사기',
      shortDesc: '원거리 · 광역 폭발',
      primaryLabel: '고폭 미사일 발사',
      skillLabel: '🎯 유도 미사일 살보 (우클릭 / F)',
      skillShort: '유도 살보',
      baseSkillCost: 40,
      crosshairClass: 'ch-missile'
    }
  ];

  window.WEAPON_DEFS = WEAPON_DEFS;

  // =========================================================================
  // 1. DUAL PLASMA CLAWS (Left & Right 1st-Person Energy Gauntlets)
  // =========================================================================
  class PlasmaClaws {
    constructor(camera, scene) {
      this.camera = camera;
      this.scene = scene;

      this.visible = false;
      this.equipProgress = 1;
      this.bladeLengthScale = 1.0;

      // Rapid 4-hit alternating slash state
      this.isSwinging = false;
      this.swingTime = 0;
      this.swingDuration = 0.14;
      this.swingComboIndex = 0; // 0: R swipe, 1: L swipe, 2: R upper-slash, 3: Dual X-snap
      this.swingType = 'normal'; // 'normal' | 'crossrip'
      this.hasCheckedHit = false;
      this.hasCheckedSecondHit = false;
      this.comboResetTimer = 0;

      this.bobTime = 0;
      this.swayX = 0;
      this.swayY = 0;

      this.scratchArcs = [];
      this.preset = window.SABER_PRESETS[0];

      this._buildModel();
      this.setPreset(this.preset);
      this.setVisible(false);
    }

    _buildModel() {
      this.rig = new THREE.Group();
      this.camera.add(this.rig);

      const darkMetal = new THREE.MeshStandardMaterial({
        color: 0x1b2230,
        metalness: 0.88,
        roughness: 0.25
      });
      const chromeMetal = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        metalness: 0.92,
        roughness: 0.18
      });
      this.coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      this.auraMat = new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      this.outerAuraMat = new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      this.accentMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });

      const buildGauntlet = (side) => {
        // side: -1 for left hand, +1 for right hand
        const hand = new THREE.Group();
        const pivot = new THREE.Group();
        hand.add(pivot);

        // Forearm armor bracer
        const bracer = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.34), darkMetal);
        bracer.position.set(0, -0.02, 0.12);
        pivot.add(bracer);

        // Knuckle housing & chrome vent plates
        const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.085, 0.14), chromeMetal);
        knuckle.position.set(0, 0.015, -0.05);
        pivot.add(knuckle);

        // Glowing kyber conduit strip on top of gauntlet
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.22), this.accentMat);
        strip.position.set(0, 0.055, 0.06);
        pivot.add(strip);

        // 3 Curved Razor Plasma Blades extending forward (-Z)
        const bladesGroup = new THREE.Group();
        bladesGroup.position.set(0, 0.02, -0.10);
        pivot.add(bladesGroup);

        const offsets = [-0.052, 0, 0.052];
        const lengths = [0.46, 0.56, 0.46];

        offsets.forEach((ox, idx) => {
          const len = lengths[idx];
          const singleBlade = new THREE.Group();
          singleBlade.position.set(ox, idx === 1 ? 0.012 : 0, 0);
          // Slight natural claw splay
          singleBlade.rotation.y = -ox * 1.4;
          singleBlade.rotation.x = -0.08;

          // Emitter socket
          const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.05, 8), darkMetal);
          socket.rotation.x = Math.PI / 2;
          socket.position.z = -0.01;
          singleBlade.add(socket);

          // Inner white-hot sharp dagger blade (ConeGeometry flattened vertically)
          const coreGeo = new THREE.ConeGeometry(0.018, len, 4);
          coreGeo.rotateX(-Math.PI / 2);
          coreGeo.scale(0.38, 1.35, 1);
          coreGeo.translate(0, 0, -len * 0.5 - 0.02);
          const core = new THREE.Mesh(coreGeo, this.coreMat);
          singleBlade.add(core);

          // Glowing colored plasma sheath
          const auraGeo = new THREE.ConeGeometry(0.032, len * 1.05, 4);
          auraGeo.rotateX(-Math.PI / 2);
          auraGeo.scale(0.45, 1.55, 1);
          auraGeo.translate(0, 0, -len * 0.52 - 0.02);
          const aura = new THREE.Mesh(auraGeo, this.auraMat);
          singleBlade.add(aura);

          // Soft outer bloom
          const outerGeo = new THREE.ConeGeometry(0.048, len * 1.08, 4);
          outerGeo.rotateX(-Math.PI / 2);
          outerGeo.scale(0.55, 1.7, 1);
          outerGeo.translate(0, 0, -len * 0.53 - 0.02);
          const outer = new THREE.Mesh(outerGeo, this.outerAuraMat);
          singleBlade.add(outer);

          bladesGroup.add(singleBlade);
        });

        this.rig.add(hand);
        return {
          hand,
          pivot,
          bladesGroup,
          idlePos: new THREE.Vector3(side * 0.43, -0.31, -0.44),
          idleRot: new THREE.Euler(0.14, -side * 0.24, side * 0.32)
        };
      };

      this.left = buildGauntlet(-1);
      this.right = buildGauntlet(1);

      // Shared dynamic PointLight in front of player casting claw glow onto walls & zombies
      this.clawLight = new THREE.PointLight(0x00e5ff, 0, 10.5, 1.45);
      this.clawLight.position.set(0, -0.15, -0.8);
      this.rig.add(this.clawLight);
    }

    setPreset(preset) {
      this.preset = preset;
      this.auraMat.color.setHex(preset.hex);
      this.outerAuraMat.color.setHex(preset.hex);
      this.accentMat.color.setHex(preset.hex);
      this.coreMat.color.setHex(preset.core);
      this.clawLight.color.setHex(preset.hex);
    }

    setVisible(visible) {
      this.visible = visible;
      this.rig.visible = visible;
      this.clawLight.visible = visible;
      if (visible) {
        this.equipProgress = 0;
        this.left.hand.position.set(this.left.idlePos.x, this.left.idlePos.y - 0.35, this.left.idlePos.z + 0.15);
        this.right.hand.position.set(this.right.idlePos.x, this.right.idlePos.y - 0.35, this.right.idlePos.z + 0.15);
      } else {
        this.isSwinging = false;
      }
    }

    setBladeLengthScale(scale) {
      this.bladeLengthScale = scale;
    }

    addMouseSway(dx, dy) {
      this.swayX = Math.max(-0.07, Math.min(0.07, this.swayX - dx * 0.00016));
      this.swayY = Math.max(-0.05, Math.min(0.05, this.swayY + dy * 0.00016));
    }

    startSwing(speedMultiplier, type) {
      if (this.isSwinging) return false;
      this.isSwinging = true;
      this.swingType = type || 'normal';
      this.swingTime = 0;
      const baseDur = this.swingType === 'crossrip' ? 0.28 : 0.135;
      this.swingDuration = baseDur / Math.max(0.6, speedMultiplier || 1);
      this.hasCheckedHit = false;
      this.hasCheckedSecondHit = false;
      this.comboResetTimer = 0.9;

      if (this.swingType === 'crossrip') {
        this._spawnClawScratch(0, true);
        this._spawnClawScratch(1, true);
      } else {
        this._spawnClawScratch(this.swingComboIndex, false);
        if (this.swingComboIndex === 3) {
          this._spawnClawScratch(1, false);
        }
      }
      return true;
    }

    _spawnClawScratch(comboIdx, isCrossRip) {
      const p = this.preset;
      const group = new THREE.Group();
      group.position.set(0, -0.04, -0.88);

      const radius = isCrossRip ? 1.15 : 0.85 * (0.88 + 0.12 * this.bladeLengthScale);
      const lineSpacing = isCrossRip ? 0.13 : 0.095;

      // 3 parallel razor claw slash streaks!
      for (let k = -1; k <= 1; k++) {
        const r = radius + k * lineSpacing;
        const arcGeo = new THREE.RingGeometry(r - 0.028, r, 20, 1, -Math.PI * 0.36, Math.PI * 0.72);
        const arcMat = new THREE.MeshBasicMaterial({
          color: k === 0 ? 0xffffff : p.hex,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const mesh = new THREE.Mesh(arcGeo, arcMat);
        mesh.position.y = k * 0.05;
        group.add(mesh);
      }

      if (comboIdx === 0) {
        group.rotation.set(Math.PI / 2 - 0.15, 0.55, 0.32);
      } else if (comboIdx === 1) {
        group.rotation.set(Math.PI / 2 - 0.15, -0.55, -0.32);
      } else if (comboIdx === 2) {
        group.rotation.set(Math.PI / 2 - 0.05, 0.15, 0.12);
      } else {
        group.rotation.set(Math.PI / 2 - 0.12, 0.45, 0.25);
      }

      this.camera.add(group);
      this.scratchArcs.push({
        group,
        age: 0,
        life: isCrossRip ? 0.24 : 0.13,
        spinDir: comboIdx === 1 ? -1 : 1
      });
    }

    update(dt, time, isMoving, onHitWindow) {
      if (this.equipProgress < 1) {
        this.equipProgress = Math.min(1, this.equipProgress + dt * 6.5);
      }

      // Always clean up scratch trails even when switched away
      for (let i = this.scratchArcs.length - 1; i >= 0; i--) {
        const a = this.scratchArcs[i];
        a.age += dt;
        const p = a.age / a.life;
        a.group.rotation.z += dt * 5.8 * a.spinDir;
        a.group.scale.setScalar(1 + p * 0.28);
        a.group.children.forEach((child) => {
          child.material.opacity = Math.max(0, (1 - p) * 0.9);
        });
        if (a.age >= a.life) {
          this.camera.remove(a.group);
          a.group.children.forEach((child) => {
            child.geometry.dispose();
            child.material.dispose();
          });
          this.scratchArcs.splice(i, 1);
        }
      }

      if (!this.visible) {
        this.clawLight.intensity = 0;
        return;
      }

      const bladeExt = Math.max(0.01, this.equipProgress * this.bladeLengthScale);
      const flicker = 1 + Math.sin(time * 62) * 0.04;
      this.left.bladesGroup.scale.set(flicker, flicker, bladeExt);
      this.right.bladesGroup.scale.set(flicker, flicker, bladeExt);
      this.clawLight.intensity = this.equipProgress * (2.1 + Math.sin(time * 48) * 0.22);

      // Walk bob & mouse sway
      this.swayX += (0 - this.swayX) * Math.min(1, dt * 12);
      this.swayY += (0 - this.swayY) * Math.min(1, dt * 12);
      this.bobTime += dt * (isMoving ? 12.0 : 2.4);
      const bobX = isMoving ? Math.cos(this.bobTime) * 0.025 : Math.cos(this.bobTime) * 0.004;
      const bobY = isMoving ? Math.abs(Math.sin(this.bobTime)) * 0.028 : Math.sin(this.bobTime) * 0.006;

      if (!this.isSwinging && this.comboResetTimer > 0) {
        this.comboResetTimer -= dt;
        if (this.comboResetTimer <= 0) this.swingComboIndex = 0;
      }

      const lerpHandIdle = (g, sideSign) => {
        const drop = (1 - this.equipProgress) * 0.30;
        const target = new THREE.Vector3(
          g.idlePos.x + bobX * sideSign + this.swayX,
          g.idlePos.y + bobY + this.swayY - drop,
          g.idlePos.z
        );
        g.hand.position.lerp(target, Math.min(1, dt * 16));
        g.pivot.rotation.x = THREE.MathUtils.lerp(g.pivot.rotation.x, g.idleRot.x + this.swayY * 1.2, Math.min(1, dt * 16));
        g.pivot.rotation.y = THREE.MathUtils.lerp(g.pivot.rotation.y, g.idleRot.y + this.swayX * 1.5, Math.min(1, dt * 16));
        g.pivot.rotation.z = THREE.MathUtils.lerp(g.pivot.rotation.z, g.idleRot.z, Math.min(1, dt * 16));
      };

      if (this.isSwinging) {
        this.swingTime += dt;
        const t = Math.min(1, this.swingTime / this.swingDuration);
        const curve = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

        if (!this.hasCheckedHit && t >= 0.32) {
          this.hasCheckedHit = true;
          if (onHitWindow) onHitWindow(this.swingType, this.swingComboIndex, 1);
        }
        if (this.swingType === 'crossrip' && !this.hasCheckedSecondHit && t >= 0.64) {
          this.hasCheckedSecondHit = true;
          if (onHitWindow) onHitWindow(this.swingType, this.swingComboIndex, 2);
        }

        if (this.swingType === 'crossrip') {
          // Both claws cross violently across the center in an X-rip!
          const thrust = Math.sin(t * Math.PI) * 0.34;
          this.right.hand.position.set(
            THREE.MathUtils.lerp(0.62, -0.45, curve),
            THREE.MathUtils.lerp(-0.10, -0.42, curve),
            -0.44 - thrust
          );
          this.right.pivot.rotation.set(
            THREE.MathUtils.lerp(0.35, -0.45, curve),
            THREE.MathUtils.lerp(-0.55, 0.95, curve),
            THREE.MathUtils.lerp(0.65, -0.85, curve)
          );

          this.left.hand.position.set(
            THREE.MathUtils.lerp(-0.62, 0.45, curve),
            THREE.MathUtils.lerp(-0.10, -0.42, curve),
            -0.44 - thrust
          );
          this.left.pivot.rotation.set(
            THREE.MathUtils.lerp(0.35, -0.45, curve),
            THREE.MathUtils.lerp(0.55, -0.95, curve),
            THREE.MathUtils.lerp(-0.65, 0.85, curve)
          );
        } else if (this.swingComboIndex === 0 || this.swingComboIndex === 2) {
          // Fast Right Claw Slash
          const thrust = Math.sin(t * Math.PI) * 0.30;
          this.right.hand.position.set(
            THREE.MathUtils.lerp(0.58, -0.32, curve),
            this.swingComboIndex === 0
              ? THREE.MathUtils.lerp(-0.14, -0.44, curve)
              : THREE.MathUtils.lerp(-0.42, -0.10, curve),
            -0.44 - thrust
          );
          this.right.pivot.rotation.set(
            THREE.MathUtils.lerp(0.25, -0.35, curve),
            THREE.MathUtils.lerp(-0.35, 0.85, curve),
            THREE.MathUtils.lerp(0.55, -0.65, curve)
          );
          lerpHandIdle(this.left, -1);
        } else if (this.swingComboIndex === 1) {
          // Fast Left Claw Slash
          const thrust = Math.sin(t * Math.PI) * 0.30;
          this.left.hand.position.set(
            THREE.MathUtils.lerp(-0.58, 0.32, curve),
            THREE.MathUtils.lerp(-0.14, -0.44, curve),
            -0.44 - thrust
          );
          this.left.pivot.rotation.set(
            THREE.MathUtils.lerp(0.25, -0.35, curve),
            THREE.MathUtils.lerp(0.35, -0.85, curve),
            THREE.MathUtils.lerp(-0.55, 0.65, curve)
          );
          lerpHandIdle(this.right, 1);
        } else {
          // 4th Hit Finisher: Dual Scissor Snap!
          const thrust = Math.sin(t * Math.PI) * 0.34;
          this.right.hand.position.set(
            THREE.MathUtils.lerp(0.55, 0.04, curve),
            -0.25 - Math.sin(t * Math.PI) * 0.08,
            -0.44 - thrust
          );
          this.right.pivot.rotation.set(-0.15, THREE.MathUtils.lerp(-0.4, 0.55, curve), 0.15);

          this.left.hand.position.set(
            THREE.MathUtils.lerp(-0.55, -0.04, curve),
            -0.25 - Math.sin(t * Math.PI) * 0.08,
            -0.44 - thrust
          );
          this.left.pivot.rotation.set(-0.15, THREE.MathUtils.lerp(0.4, -0.55, curve), -0.15);
        }

        if (t >= 1) {
          this.isSwinging = false;
          if (this.swingType === 'normal') {
            this.swingComboIndex = (this.swingComboIndex + 1) % 4;
          }
        }
      } else {
        lerpHandIdle(this.left, -1);
        lerpHandIdle(this.right, 1);
      }
    }
  }

  // =========================================================================
  // 2. QUAD MISSILE LAUNCHER (1st-Person Heavy Launcher, Rockets & Explosions)
  // =========================================================================
  const ROCKET_GEO = {
    body: new THREE.CylinderGeometry(0.085, 0.085, 0.68, 10),
    nose: new THREE.ConeGeometry(0.086, 0.24, 10),
    fin: new THREE.BoxGeometry(0.24, 0.02, 0.16),
    flame: new THREE.ConeGeometry(0.11, 0.45, 8),
    smoke: new THREE.SphereGeometry(0.13, 6, 6),
    blastCore: new THREE.SphereGeometry(1, 14, 12),
    blastRing: new THREE.RingGeometry(0.75, 1.0, 24)
  };
  ROCKET_GEO.body.rotateX(Math.PI / 2);
  ROCKET_GEO.nose.rotateX(-Math.PI / 2);
  ROCKET_GEO.flame.rotateX(Math.PI / 2);

  class MissileLauncher {
    constructor(camera, scene) {
      this.camera = camera;
      this.scene = scene;

      this.visible = false;
      this.equipProgress = 1;

      this.fireCooldown = 0;
      this.recoilZ = 0;
      this.recoilPitch = 0;
      this.muzzleFlashTimer = 0;
      this.nextBarrel = 0;

      // Queued homing salvo bursts
      this.salvoQueue = [];

      // Active world-space missiles, smoke trail puffs, and 3D explosions
      this.missiles = [];
      this.trails = [];
      this.explosions = [];

      this.bobTime = 0;
      this.swayX = 0;
      this.swayY = 0;
      this.preset = window.SABER_PRESETS[0];

      this._buildModel();
      this.setPreset(this.preset);
      this.setVisible(false);
    }

    _buildModel() {
      this.rig = new THREE.Group();
      this.idlePos = new THREE.Vector3(0.41, -0.29, -0.52);
      this.idleRot = new THREE.Euler(0.02, -0.05, 0);
      this.rig.position.copy(this.idlePos);
      this.camera.add(this.rig);

      this.pivot = new THREE.Group();
      this.rig.add(this.pivot);

      const hullMat = new THREE.MeshStandardMaterial({
        color: 0x222938,
        metalness: 0.82,
        roughness: 0.34
      });
      const darkMetal = new THREE.MeshStandardMaterial({
        color: 0x111622,
        metalness: 0.88,
        roughness: 0.28
      });
      const chromeMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        metalness: 0.9,
        roughness: 0.22
      });
      const hazardMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        metalness: 0.4,
        roughness: 0.5
      });

      this.glowMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
      this.warheadMat = new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0x9f1239,
        emissiveIntensity: 0.65,
        roughness: 0.35,
        metalness: 0.5
      });

      // Main Quad Launcher Chassis
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.72), hullMat);
      chassis.position.set(0, 0, 0.04);
      this.pivot.add(chassis);

      // Front armored collar with orange hazard stripes
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.10), darkMetal);
      collar.position.set(0, 0, -0.29);
      this.pivot.add(collar);

      const stripeL = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.16, 0.22), hazardMat);
      stripeL.position.set(-0.135, 0, -0.10);
      this.pivot.add(stripeL);

      // Side energy core conduit
      const energyTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.48, 8), this.glowMat);
      energyTube.rotation.x = Math.PI / 2;
      energyTube.position.set(-0.138, 0.055, 0.04);
      this.pivot.add(energyTube);

      // 4 Quad Launch Barrels & visible recessed warhead tips
      this.warheadTips = [];
      const barrelOffsets = [
        [-0.062, 0.058],
        [0.062, 0.058],
        [-0.062, -0.058],
        [0.062, -0.058]
      ];
      barrelOffsets.forEach(([bx, by]) => {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.22, 12), chromeMat);
        tube.rotation.x = Math.PI / 2;
        tube.position.set(bx, by, -0.34);
        this.pivot.add(tube);

        const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.04, 10), darkMetal);
        bore.rotation.x = Math.PI / 2;
        bore.position.set(bx, by, -0.44);
        this.pivot.add(bore);

        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.08, 10), this.warheadMat);
        tip.rotation.x = -Math.PI / 2;
        tip.position.set(bx, by, -0.42);
        this.pivot.add(tip);
        this.warheadTips.push(tip);
      });

      // Top Tactical Holo-Sight
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.03, 0.36), darkMetal);
      rail.position.set(0, 0.135, -0.06);
      this.pivot.add(rail);

      const sightFrame = new THREE.Mesh(
        new THREE.TorusGeometry(0.055, 0.007, 6, 4),
        this.glowMat
      );
      sightFrame.rotation.z = Math.PI / 4;
      sightFrame.position.set(-0.02, 0.195, -0.14);
      this.pivot.add(sightFrame);

      // Muzzle Flash & Dynamic Muzzle Light
      this.muzzleFlashMat = new THREE.MeshBasicMaterial({
        color: 0xffaa33,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      this.muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), this.muzzleFlashMat);
      this.muzzleFlash.position.set(0, 0, -0.55);
      this.pivot.add(this.muzzleFlash);

      this.muzzleLight = new THREE.PointLight(0xff8a2b, 0, 12, 1.5);
      this.muzzleLight.position.set(0, 0.05, -0.6);
      this.pivot.add(this.muzzleLight);
    }

    setPreset(preset) {
      this.preset = preset;
      this.glowMat.color.setHex(preset.hex);
    }

    setVisible(visible) {
      this.visible = visible;
      this.rig.visible = visible;
      if (visible) {
        this.equipProgress = 0;
        this.rig.position.set(this.idlePos.x, this.idlePos.y - 0.38, this.idlePos.z + 0.18);
      } else {
        this.muzzleLight.intensity = 0;
        this.muzzleFlashMat.opacity = 0;
      }
    }

    addMouseSway(dx, dy) {
      this.swayX = Math.max(-0.06, Math.min(0.06, this.swayX - dx * 0.00014));
      this.swayY = Math.max(-0.05, Math.min(0.05, this.swayY + dy * 0.00014));
    }

    canFirePrimary() {
      return this.fireCooldown <= 0;
    }

    firePrimary(speedMultiplier, damage, blastRadius, onSpawned) {
      if (this.fireCooldown > 0) return false;
      this.fireCooldown = 0.72 / Math.max(0.6, speedMultiplier || 1);
      this._triggerRecoil(false);
      this._spawnMissile({
        isSalvo: false,
        damage,
        blastRadius,
        speed: 37,
        targetZombie: null
      });
      if (onSpawned) onSpawned();
      return true;
    }

    startSalvo(count, damagePerMissile, blastRadius, zombieList, onEachLaunch) {
      // Pick best live targets (prioritize zombies closest to the Castle Gate!)
      const candidates = zombieList
        .filter((z) => !z.dead)
        .sort((a, b) => b.group.position.z - a.group.position.z);

      for (let i = 0; i < count; i++) {
        const target = candidates.length > 0 ? candidates[i % candidates.length] : null;
        this.salvoQueue.push({
          delay: i * 0.075,
          damage: damagePerMissile,
          blastRadius,
          target,
          spreadIndex: i,
          totalCount: count,
          onLaunch: onEachLaunch
        });
      }
      return true;
    }

    _triggerRecoil(isSalvo) {
      this.recoilZ = Math.min(0.24, this.recoilZ + (isSalvo ? 0.10 : 0.19));
      this.recoilPitch = Math.min(0.32, this.recoilPitch + (isSalvo ? 0.11 : 0.22));
      this.muzzleFlashTimer = isSalvo ? 0.075 : 0.11;
      this.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
      this.muzzleFlash.scale.setScalar(isSalvo ? 0.85 : 1.25);

      // Hide just-fired barrel warhead briefly so reload feels tactile
      const tip = this.warheadTips[this.nextBarrel % 4];
      if (tip) {
        tip.scale.setScalar(0.01);
      }
      this.nextBarrel = (this.nextBarrel + 1) % 4;
    }

    _spawnMissile(opts) {
      // Compute world muzzle position & exact crosshair target point
      const camPos = new THREE.Vector3();
      const camDir = new THREE.Vector3();
      this.camera.getWorldPosition(camPos);
      this.camera.getWorldDirection(camDir);

      const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
      const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);

      const muzzlePos = camPos.clone()
        .addScaledVector(camDir, 0.85)
        .addScaledVector(camRight, 0.32)
        .addScaledVector(camUp, -0.22);

      // Aim point far along crosshair so shot converges cleanly onto center crosshair
      const aimPoint = camPos.clone().addScaledVector(camDir, 24);
      const velDir = aimPoint.sub(muzzlePos).normalize();

      if (opts.isSalvo) {
        // Fan micro-missiles slightly outward on launch before homing kicks in!
        const spreadAngle = ((opts.spreadIndex - (opts.totalCount - 1) / 2) * 0.14);
        velDir.addScaledVector(camRight, spreadAngle);
        velDir.addScaledVector(camUp, 0.09 + (opts.spreadIndex % 2) * 0.05);
        velDir.normalize();
      }

      // Build 3D Rocket Mesh
      const group = new THREE.Group();
      group.position.copy(muzzlePos);

      const scale = opts.isSalvo ? 0.72 : 1.05;
      group.scale.setScalar(scale);

      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.75,
        roughness: 0.3
      });
      const noseColor = opts.isSalvo ? this.preset.hex : 0xf43f5e;
      const noseMat = new THREE.MeshBasicMaterial({ color: noseColor });
      const flameMat = new THREE.MeshBasicMaterial({
        color: opts.isSalvo ? this.preset.hex : 0xffaa22,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });

      const body = new THREE.Mesh(ROCKET_GEO.body, bodyMat);
      group.add(body);

      const nose = new THREE.Mesh(ROCKET_GEO.nose, noseMat);
      nose.position.z = -0.45;
      group.add(nose);

      const fin1 = new THREE.Mesh(ROCKET_GEO.fin, noseMat);
      fin1.position.z = 0.25;
      group.add(fin1);

      const fin2 = new THREE.Mesh(ROCKET_GEO.fin, noseMat);
      fin2.rotation.z = Math.PI / 2;
      fin2.position.z = 0.25;
      group.add(fin2);

      const flame = new THREE.Mesh(ROCKET_GEO.flame, flameMat);
      flame.position.z = 0.52;
      group.add(flame);

      const light = new THREE.PointLight(opts.isSalvo ? this.preset.hex : 0xff7722, 1.8, 9, 1.6);
      light.position.z = 0.35;
      group.add(light);

      // Orient missile nose (-Z) along velDir
      const lookTarget = muzzlePos.clone().add(velDir);
      group.lookAt(lookTarget);
      // lookAt points +Z toward target, rotate Y by PI so -Z nose points forward
      group.rotateY(Math.PI);

      this.scene.add(group);
      this.missiles.push({
        group,
        flame,
        dir: velDir,
        speed: opts.speed,
        damage: opts.damage,
        blastRadius: opts.blastRadius,
        isSalvo: opts.isSalvo,
        target: opts.targetZombie,
        age: 0,
        traveled: 0,
        trailTimer: 0,
        colorHex: opts.isSalvo ? this.preset.hex : 0xff7a1a
      });
    }

    _spawnTrailPuff(pos, colorHex, isSalvo) {
      const mat = new THREE.MeshBasicMaterial({
        color: isSalvo ? colorHex : 0xfdba74,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(ROCKET_GEO.smoke, mat);
      mesh.position.copy(pos);
      mesh.scale.setScalar(isSalvo ? 0.65 : 0.9);
      this.scene.add(mesh);

      this.trails.push({
        mesh,
        age: 0,
        life: 0.26
      });
    }

    _spawnExplosionFX(pos, radius, colorHex, isBig) {
      const group = new THREE.Group();
      group.position.copy(pos);

      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const core = new THREE.Mesh(ROCKET_GEO.blastCore, coreMat);
      group.add(core);

      const fireMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const fire = new THREE.Mesh(ROCKET_GEO.blastCore, fireMat);
      group.add(fire);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const ring = new THREE.Mesh(ROCKET_GEO.blastRing, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = Math.max(0.18 - pos.y, -pos.y + 0.18);
      group.add(ring);

      const light = new THREE.PointLight(colorHex, isBig ? 5.5 : 3.5, radius * 3.5, 1.3);
      group.add(light);

      this.scene.add(group);
      this.explosions.push({
        group,
        core,
        fire,
        ring,
        light,
        maxRadius: radius,
        age: 0,
        life: isBig ? 0.42 : 0.32
      });
    }

    update(dt, time, isMoving) {
      if (this.fireCooldown > 0) {
        this.fireCooldown = Math.max(0, this.fireCooldown - dt);
      }
      if (this.equipProgress < 1) {
        this.equipProgress = Math.min(1, this.equipProgress + dt * 5.8);
      }

      // Process staggered homing salvo launches
      for (let i = this.salvoQueue.length - 1; i >= 0; i--) {
        const item = this.salvoQueue[i];
        item.delay -= dt;
        if (item.delay <= 0) {
          this.salvoQueue.splice(i, 1);
          if (this.visible) {
            this._triggerRecoil(true);
          }
          this._spawnMissile({
            isSalvo: true,
            damage: item.damage,
            blastRadius: item.blastRadius,
            speed: 33,
            targetZombie: item.target,
            spreadIndex: item.spreadIndex,
            totalCount: item.totalCount
          });
          if (item.onLaunch) item.onLaunch();
        }
      }

      // Recover recessed warhead tips smoothly
      for (const tip of this.warheadTips) {
        if (tip.scale.x < 1) {
          const next = Math.min(1, tip.scale.x + dt * 3.4);
          tip.scale.setScalar(next);
        }
      }

      if (!this.visible) return;

      // Muzzle flash decay
      if (this.muzzleFlashTimer > 0) {
        this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
        const f = this.muzzleFlashTimer / 0.11;
        this.muzzleFlashMat.opacity = Math.min(1, f * 0.95);
        this.muzzleLight.intensity = f * 4.2;
      } else {
        this.muzzleFlashMat.opacity = 0;
        this.muzzleLight.intensity = 0;
      }

      // Recoil spring decay
      this.recoilZ += (0 - this.recoilZ) * Math.min(1, dt * 11);
      this.recoilPitch += (0 - this.recoilPitch) * Math.min(1, dt * 10);

      // Walk bob & mouse sway
      this.swayX += (0 - this.swayX) * Math.min(1, dt * 10);
      this.swayY += (0 - this.swayY) * Math.min(1, dt * 10);
      this.bobTime += dt * (isMoving ? 9.0 : 1.6);
      const bobX = isMoving ? Math.cos(this.bobTime) * 0.018 : Math.cos(this.bobTime) * 0.003;
      const bobY = isMoving ? Math.abs(Math.sin(this.bobTime)) * 0.020 : Math.sin(this.bobTime) * 0.005;
      const equipDrop = (1 - this.equipProgress) * 0.36;

      const targetPos = new THREE.Vector3(
        this.idlePos.x + bobX + this.swayX,
        this.idlePos.y + bobY + this.swayY - equipDrop,
        this.idlePos.z + this.recoilZ
      );
      this.rig.position.lerp(targetPos, Math.min(1, dt * 16));
      this.pivot.rotation.x = THREE.MathUtils.lerp(
        this.pivot.rotation.x,
        this.idleRot.x + this.recoilPitch + this.swayY * 1.1,
        Math.min(1, dt * 16)
      );
      this.pivot.rotation.y = THREE.MathUtils.lerp(
        this.pivot.rotation.y,
        this.idleRot.y + this.swayX * 1.3,
        Math.min(1, dt * 16)
      );
    }

    updateProjectiles(dt, zombieManager, onExplosion) {
      const cfg = window.GAME_CONFIG;

      // Update flying missiles
      for (let i = this.missiles.length - 1; i >= 0; i--) {
        const m = this.missiles[i];
        m.age += dt;

        // Homing steering for Salvo missiles after short 0.08s launch clearance
        if (m.isSalvo && m.age > 0.07) {
          if (!m.target || m.target.dead) {
            // Re-acquire closest live zombie in corridor
            let best = null;
            let bestDist = Infinity;
            for (const z of zombieManager.zombies) {
              if (z.dead) continue;
              const d = z.group.position.distanceTo(m.group.position);
              if (d < bestDist) {
                bestDist = d;
                best = z;
              }
            }
            m.target = best;
          }
          if (m.target && !m.target.dead) {
            const aimPos = m.target.group.position.clone();
            aimPos.y += 1.05 * m.target.scale;
            const desired = aimPos.sub(m.group.position).normalize();
            m.dir.lerp(desired, Math.min(1, dt * 9.5)).normalize();
          }
        }

        const step = m.speed * dt;
        m.group.position.addScaledVector(m.dir, step);
        m.traveled += step;

        // Re-orient missile nose along current velocity
        const lookAhead = m.group.position.clone().add(m.dir);
        m.group.lookAt(lookAhead);
        m.group.rotateY(Math.PI);

        // Flicker thruster flame
        const fScale = 0.85 + Math.random() * 0.45;
        m.flame.scale.set(1, 1, fScale);

        // Smoke/flame exhaust trail
        m.trailTimer -= dt;
        if (m.trailTimer <= 0) {
          m.trailTimer = m.isSalvo ? 0.022 : 0.025;
          this._spawnTrailPuff(m.group.position, m.colorHex, m.isSalvo);
        }

        // Collision check: direct zombie hit OR environment hit
        let detonated = false;
        let directHitZombie = null;
        const pos = m.group.position;

        for (const z of zombieManager.zombies) {
          if (z.dead) continue;
          const dx = z.group.position.x - pos.x;
          const dz = z.group.position.z - pos.z;
          const zHeight = 1.95 * z.scale;
          const hitR = z.hitRadius + (m.isSalvo ? 0.45 : 0.55);
          if (dx * dx + dz * dz <= hitR * hitR && pos.y >= -0.2 && pos.y <= zHeight + 0.45) {
            detonated = true;
            directHitZombie = z;
            break;
          }
        }

        if (
          !detonated &&
          (pos.y <= 0.22 ||
            pos.y >= cfg.WALL_HEIGHT + 4 ||
            Math.abs(pos.x) >= cfg.CORRIDOR_HALF_W - 0.25 ||
            pos.z <= cfg.SPAWN_Z - 1.4 ||
            pos.z >= cfg.GATE_Z - 0.55 ||
            m.traveled >= 76)
        ) {
          detonated = true;
        }

        if (detonated) {
          const blastPos = pos.clone();
          blastPos.y = Math.max(0.35, blastPos.y);
          this._spawnExplosionFX(blastPos, m.blastRadius, m.colorHex, !m.isSalvo);
          zombieManager.spawnSparks(blastPos, m.colorHex, m.isSalvo ? 14 : 24);

          if (onExplosion) {
            onExplosion(blastPos, m.damage, m.blastRadius, !m.isSalvo, directHitZombie, m.colorHex);
          }

          this.scene.remove(m.group);
          this.missiles.splice(i, 1);
        }
      }

      // Update exhaust trail puffs
      for (let i = this.trails.length - 1; i >= 0; i--) {
        const tr = this.trails[i];
        tr.age += dt;
        const p = tr.age / tr.life;
        tr.mesh.scale.setScalar(0.75 + p * 1.4);
        tr.mesh.material.opacity = Math.max(0, (1 - p) * 0.55);
        if (tr.age >= tr.life) {
          this.scene.remove(tr.mesh);
          tr.mesh.material.dispose();
          this.trails.splice(i, 1);
        }
      }

      // Update 3D explosion fireballs & shockwave rings
      for (let i = this.explosions.length - 1; i >= 0; i--) {
        const ex = this.explosions[i];
        ex.age += dt;
        const p = Math.min(1, ex.age / ex.life);
        const easeOut = 1 - Math.pow(1 - p, 3);

        const coreScale = Math.max(0.05, ex.maxRadius * 0.45 * (1 - p * 0.6));
        ex.core.scale.setScalar(coreScale);
        ex.core.material.opacity = Math.max(0, (1 - p * 1.3) * 0.95);

        const fireScale = Math.max(0.1, ex.maxRadius * 0.68 * easeOut);
        ex.fire.scale.setScalar(fireScale);
        ex.fire.material.opacity = Math.max(0, (1 - p) * 0.72);

        const ringScale = Math.max(0.2, ex.maxRadius * 1.05 * easeOut);
        ex.ring.scale.setScalar(ringScale);
        ex.ring.material.opacity = Math.max(0, (1 - p) * 0.85);

        ex.light.intensity = Math.max(0, (1 - p) * 5.0);

        if (ex.age >= ex.life) {
          this.scene.remove(ex.group);
          ex.core.material.dispose();
          ex.fire.material.dispose();
          ex.ring.material.dispose();
          this.explosions.splice(i, 1);
        }
      }
    }

    clearProjectiles() {
      this.salvoQueue = [];
      for (const m of this.missiles) {
        this.scene.remove(m.group);
      }
      this.missiles = [];
      for (const tr of this.trails) {
        this.scene.remove(tr.mesh);
        tr.mesh.material.dispose();
      }
      this.trails = [];
      for (const ex of this.explosions) {
        this.scene.remove(ex.group);
        ex.core.material.dispose();
        ex.fire.material.dispose();
        ex.ring.material.dispose();
      }
      this.explosions = [];
    }
  }

  window.PlasmaClaws = PlasmaClaws;
  window.MissileLauncher = MissileLauncher;
})();
