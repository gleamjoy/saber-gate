// js/saber.js - First-Person 3D Lightsaber, Dynamic Blade Lighting, Combo Slashes & Plasma Wave
(function () {
  const SABER_PRESETS = [
    { id: 'cyan', name: '시안 블루', hex: 0x00e5ff, css: '#00e5ff', core: 0xffffff },
    { id: 'emerald', name: '에메랄드 그린', hex: 0x22ff66, css: '#22ff66', core: 0xf0fff4 },
    { id: 'amethyst', name: '아메시스트 퍼플', hex: 0xc055ff, css: '#c055ff', core: 0xfdf4ff },
    { id: 'crimson', name: '크림슨 레드', hex: 0xff2244, css: '#ff2244', core: 0xfff1f2 },
    { id: 'gold', name: '솔라 골드', hex: 0xffcc00, css: '#ffcc00', core: 0xfffff0 }
  ];

  window.SABER_PRESETS = SABER_PRESETS;

  class Lightsaber {
    constructor(camera, scene) {
      this.camera = camera;
      this.scene = scene;

      this.presetIndex = 0;
      this.ignition = 0; // 0 -> 1 blade extension
      this.isIgnited = false;

      // Swing animation state
      this.isSwinging = false;
      this.swingTime = 0;
      this.swingDuration = 0.27;
      this.swingComboIndex = 0; // 0: R->L diag, 1: L->R diag, 2: wide horizontal cleave
      this.swingType = 'normal'; // 'normal' | 'wave'
      this.hasCheckedHit = false;
      this.comboResetTimer = 0;

      this.bladeLengthScale = 1.0;
      this.bobTime = 0;
      this.swayX = 0;
      this.swayY = 0;
      this.visible = true;
      this.equipProgress = 1;
      this.ultMode = 'none'; // 'none' | 'startup' | 'slash' | 'return' | 'sheathe' | 'outro'
      this.ultProgress = 0;
      this.ultSlashSide = 0;

      // World-space plasma waves & slash arcs
      this.waves = [];
      this.slashArcs = [];

      this._buildModel();
      this._buildScabbard();
      this.setPreset(0);
    }

    _buildModel() {
      // Root rig attached to the 1st-person camera
      this.rig = new THREE.Group();
      this.rig.position.set(0.42, -0.34, -0.58);
      this.camera.add(this.rig);

      this.pivot = new THREE.Group();
      this.rig.add(this.pivot);

      const darkMetal = new THREE.MeshStandardMaterial({
        color: 0x1e242e,
        metalness: 0.85,
        roughness: 0.25
      });
      const chromeMetal = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        metalness: 0.92,
        roughness: 0.15
      });
      const gripMat = new THREE.MeshStandardMaterial({
        color: 0x0f1218,
        metalness: 0.3,
        roughness: 0.85
      });

      // Hilt body
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.30, 14), chromeMetal);
      hilt.position.y = -0.15;
      this.pivot.add(hilt);

      // Textured grip bands
      for (let i = 0; i < 4; i++) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.029, 0.022, 14), gripMat);
        ring.position.y = -0.25 + i * 0.042;
        this.pivot.add(ring);
      }

      // Pommel cap
      const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.025, 0.04, 12), darkMetal);
      pommel.position.y = -0.31;
      this.pivot.add(pommel);

      // Emitter shroud & crossguard accents
      const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.028, 0.065, 14), darkMetal);
      emitter.position.y = 0.02;
      this.pivot.add(emitter);

      const emitterRing = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.007, 8, 18), chromeMetal);
      emitterRing.rotation.x = Math.PI / 2;
      emitterRing.position.y = 0.048;
      this.pivot.add(emitterRing);

      // Glowing kyber crystal indicator button on hilt
      this.crystalBtnMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
      const btn = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.032, 0.014), this.crystalBtnMat);
      btn.position.set(0, -0.05, 0.028);
      this.pivot.add(btn);

      // Blade group (scales on Y from 0 to bladeLengthScale during ignition!)
      this.bladeGroup = new THREE.Group();
      this.bladeGroup.position.y = 0.05;
      this.pivot.add(this.bladeGroup);

      // Inner white-hot plasma core
      this.coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const coreGeo = new THREE.CylinderGeometry(0.012, 0.016, 1.05, 12);
      coreGeo.translate(0, 0.525, 0);
      this.coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
      this.bladeGroup.add(this.coreMesh);

      // Rounded tip
      const tipMesh = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 10), this.coreMat);
      tipMesh.position.y = 1.05;
      this.bladeGroup.add(tipMesh);

      // Middle plasma aura
      this.auraMat = new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const auraGeo = new THREE.CylinderGeometry(0.028, 0.034, 1.08, 12);
      auraGeo.translate(0, 0.54, 0);
      this.auraMesh = new THREE.Mesh(auraGeo, this.auraMat);
      this.bladeGroup.add(this.auraMesh);

      // Outer bloom sheath
      this.outerAuraMat = new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const outerGeo = new THREE.CylinderGeometry(0.052, 0.058, 1.12, 12);
      outerGeo.translate(0, 0.56, 0);
      this.outerMesh = new THREE.Mesh(outerGeo, this.outerAuraMat);
      this.bladeGroup.add(this.outerMesh);

      // Dynamic 3D PointLight casting real colored lightsaber light onto castle walls & zombies!
      this.bladeLight = new THREE.PointLight(0x00e5ff, 0, 11.5, 1.4);
      this.bladeLight.position.set(0, 0.6, 0.05);
      this.bladeGroup.add(this.bladeLight);

      // Default idle resting angle (classic Jedi/FPS ready guard)
      this.idlePos = new THREE.Vector3(0.42, -0.34, -0.58);
      this.idleRot = new THREE.Euler(-0.32, 0.18, 0.34);
      this.pivot.rotation.copy(this.idleRot);
      this.bladeGroup.scale.set(1, 0.001, 1);
    }

    _buildScabbard() {
      // Sleek 1st-person Cyber-Scabbard (칼집) for Ultimate Iaido Sheathe Finale!
      this.scabbardRig = new THREE.Group();
      this.scabbardRig.visible = false;
      this.camera.add(this.scabbardRig);

      const sheathMat = new THREE.MeshStandardMaterial({
        color: 0x111827,
        metalness: 0.85,
        roughness: 0.26
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: 0xd1d5db,
        metalness: 0.92,
        roughness: 0.16
      });
      this.scabbardGlowMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });

      // Main elongated scabbard body (opening faces +Y in local space)
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.030, 0.72, 12), sheathMat);
      body.scale.set(1.15, 1, 0.78);
      body.position.y = -0.36;
      this.scabbardRig.add(body);

      // Metallic mouth collar (Koiguchi)
      const mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.040, 0.07, 12), trimMat);
      mouth.scale.set(1.15, 1, 0.82);
      mouth.position.y = 0.0;
      this.scabbardRig.add(mouth);

      // Glowing energy channel stripe along scabbard length
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.56, 0.06), this.scabbardGlowMat);
      stripe.position.set(0, -0.34, 0.005);
      this.scabbardRig.add(stripe);

      // Glowing ring around scabbard mouth
      const mouthRing = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.006, 8, 18), this.scabbardGlowMat);
      mouthRing.rotation.x = Math.PI / 2;
      mouthRing.position.y = 0.032;
      this.scabbardRig.add(mouthRing);

      // Iconic anime 4-point star glint right at scabbard mouth on "CLICK!"
      this.glintGroup = new THREE.Group();
      this.glintGroup.position.set(0, 0.045, 0.03);
      this.glintMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const hBar = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.035), this.glintMat);
      const vBar = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.34), this.glintMat);
      const coreStar = new THREE.Mesh(new THREE.CircleGeometry(0.055, 12), this.glintMat);
      this.glintGroup.add(hBar, vBar, coreStar);
      this.scabbardRig.add(this.glintGroup);
    }

    setUltPose(mode, progress, slashSide) {
      this.ultMode = mode || 'none';
      this.ultProgress = progress || 0;
      if (typeof slashSide === 'number') this.ultSlashSide = slashSide;
      if (this.ultMode === 'none') {
        this.scabbardRig.visible = false;
        this.glintMat.opacity = 0;
      }
    }

    spawnUltSlashArc(side) {
      this._spawnSlashArc(side % 3, true);
    }

    setPreset(index) {
      this.presetIndex = ((index % SABER_PRESETS.length) + SABER_PRESETS.length) % SABER_PRESETS.length;
      const p = SABER_PRESETS[this.presetIndex];
      this.auraMat.color.setHex(p.hex);
      this.outerAuraMat.color.setHex(p.hex);
      this.crystalBtnMat.color.setHex(p.hex);
      this.coreMat.color.setHex(p.core);
      this.bladeLight.color.setHex(p.hex);
      if (this.scabbardGlowMat) this.scabbardGlowMat.color.setHex(p.hex);
      return p;
    }

    getPreset() {
      return SABER_PRESETS[this.presetIndex];
    }

    ignite() {
      this.isIgnited = true;
    }

    setVisible(visible) {
      this.visible = visible;
      this.rig.visible = visible;
      this.bladeLight.visible = visible;
      if (visible) {
        this.equipProgress = 0;
      } else {
        this.isSwinging = false;
      }
    }

    setBladeLengthScale(scale) {
      this.bladeLengthScale = scale;
    }

    addMouseSway(dx, dy) {
      this.swayX = Math.max(-0.08, Math.min(0.08, this.swayX - dx * 0.00018));
      this.swayY = Math.max(-0.06, Math.min(0.06, this.swayY + dy * 0.00018));
    }

    startSwing(speedMultiplier, type) {
      if (this.isSwinging) return false;
      this.isSwinging = true;
      this.swingType = type || 'normal';
      this.swingTime = 0;
      const baseDur = this.swingType === 'wave' ? 0.32 : 0.25;
      this.swingDuration = baseDur / Math.max(0.6, speedMultiplier || 1);
      this.hasCheckedHit = false;
      this.comboResetTimer = 0.85;

      // Spawn glowing 3D slash arc in front of the player camera!
      this._spawnSlashArc(this.swingComboIndex, this.swingType === 'wave');
      return true;
    }

    _spawnSlashArc(comboIdx, isHeavy) {
      const p = this.getPreset();
      const radius = isHeavy ? 1.55 : 1.18 * (0.85 + 0.15 * this.bladeLengthScale);
      const thickness = isHeavy ? 0.28 : 0.18;
      const arcGeo = new THREE.RingGeometry(radius - thickness, radius, 22, 1, -Math.PI * 0.42, Math.PI * 0.84);
      const arcMat = new THREE.MeshBasicMaterial({
        color: p.hex,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const arc = new THREE.Mesh(arcGeo, arcMat);
      arc.position.set(0, -0.05, -0.95);

      if (isHeavy) {
        arc.rotation.set(Math.PI / 2 - 0.15, 0, 0);
      } else if (comboIdx === 0) {
        arc.rotation.set(Math.PI / 2 - 0.2, 0.42, 0.35);
      } else if (comboIdx === 1) {
        arc.rotation.set(Math.PI / 2 - 0.2, -0.42, -0.35);
      } else {
        arc.rotation.set(Math.PI / 2 - 0.08, 0, 0);
      }

      this.camera.add(arc);
      this.slashArcs.push({
        mesh: arc,
        age: 0,
        life: 0.17,
        spinDir: comboIdx === 1 ? -1 : 1
      });
    }

    spawnPlasmaWave(origin, direction, damage, widthScale) {
      const p = this.getPreset();
      const group = new THREE.Group();
      group.position.copy(origin);

      const scaleW = widthScale || 1.0;

      // Outer glowing crescent arc
      const waveGeo = new THREE.RingGeometry(1.1 * scaleW, 1.55 * scaleW, 24, 1, -Math.PI * 0.38, Math.PI * 0.76);
      const waveMat = new THREE.MeshBasicMaterial({
        color: p.hex,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const outer = new THREE.Mesh(waveGeo, waveMat);
      outer.rotation.x = -Math.PI / 2;
      outer.rotation.z = Math.PI / 2;
      group.add(outer);

      // Inner white-hot crescent core
      const coreGeo = new THREE.RingGeometry(1.24 * scaleW, 1.42 * scaleW, 24, 1, -Math.PI * 0.34, Math.PI * 0.68);
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.rotation.x = -Math.PI / 2;
      core.rotation.z = Math.PI / 2;
      core.position.y = 0.02;
      group.add(core);

      const waveLight = new THREE.PointLight(p.hex, 2.2, 9);
      group.add(waveLight);

      // Orient toward flat forward direction
      const flatDir = new THREE.Vector3(direction.x, 0, direction.z).normalize();
      const angle = Math.atan2(flatDir.x, flatDir.z);
      group.rotation.y = angle;

      this.scene.add(group);
      this.waves.push({
        group,
        dir: flatDir,
        speed: 30,
        damage,
        radius: 1.75 * scaleW,
        traveled: 0,
        maxDist: 34,
        hitSet: new Set()
      });
    }

    update(dt, time, isMoving, onHitWindow) {
      // Smooth lightsaber ignition
      if (this.isIgnited && this.ignition < 1) {
        this.ignition = Math.min(1, this.ignition + dt * 4.5);
      }
      if (this.equipProgress < 1) {
        this.equipProgress = Math.min(1, this.equipProgress + dt * 6.5);
      }
      const targetLen = Math.max(0.001, this.ignition * this.bladeLengthScale);
      const flicker = this.isIgnited ? (1 + Math.sin(time * 55) * 0.04) : 1;
      this.bladeGroup.scale.set(flicker, targetLen, flicker);
      this.bladeLight.intensity = this.visible ? this.ignition * (2.5 + Math.sin(time * 42) * 0.25) : 0;

      // Update camera-attached slash arc trails even if weapon switched
      for (let i = this.slashArcs.length - 1; i >= 0; i--) {
        const a = this.slashArcs[i];
        a.age += dt;
        const p = a.age / a.life;
        a.mesh.material.opacity = Math.max(0, (1 - p) * 0.85);
        a.mesh.rotation.z += dt * 4.5 * a.spinDir;
        a.mesh.scale.setScalar(1 + p * 0.22);
        if (a.age >= a.life) {
          this.camera.remove(a.mesh);
          a.mesh.geometry.dispose();
          a.mesh.material.dispose();
          this.slashArcs.splice(i, 1);
        }
      }

      if (!this.visible) return;

      // Ultimate Iaido Cinematic Override Pose (Draw -> Omnislash -> Return -> Sheathe into Scabbard!)
      if (this.ultMode !== 'none') {
        this._updateUltPose(dt, time);
        return;
      }

      // Walk bob & mouse sway decay
      this.swayX += (0 - this.swayX) * Math.min(1, dt * 10);
      this.swayY += (0 - this.swayY) * Math.min(1, dt * 10);
      if (isMoving) {
        this.bobTime += dt * 10.5;
      } else {
        this.bobTime += dt * 1.8;
      }
      const bobX = isMoving ? Math.cos(this.bobTime) * 0.022 : Math.cos(this.bobTime) * 0.004;
      const bobY = isMoving ? Math.abs(Math.sin(this.bobTime)) * 0.026 : Math.sin(this.bobTime) * 0.006;

      // Combo timeout reset
      if (!this.isSwinging && this.comboResetTimer > 0) {
        this.comboResetTimer -= dt;
        if (this.comboResetTimer <= 0) {
          this.swingComboIndex = 0;
        }
      }

      if (this.isSwinging) {
        this.swingTime += dt;
        const t = Math.min(1, this.swingTime / this.swingDuration);

        // Trigger damage window right at peak slash momentum
        if (!this.hasCheckedHit && t >= 0.34) {
          this.hasCheckedHit = true;
          if (onHitWindow) onHitWindow(this.swingType, this.swingComboIndex);
        }

        // Smooth ease-in-out curve for crisp Jedi slash feel
        const swingCurve = t < 0.5
          ? 2 * t * t
          : 1 - Math.pow(-2 * t + 2, 2) / 2;

        if (this.swingType === 'wave') {
          // Wide heroic two-handed horizontal sweep
          this.rig.position.set(
            THREE.MathUtils.lerp(0.65, -0.78, swingCurve),
            -0.25 - Math.sin(t * Math.PI) * 0.14,
            -0.55 - Math.sin(t * Math.PI) * 0.24
          );
          this.pivot.rotation.set(
            -1.25,
            THREE.MathUtils.lerp(-1.1, 1.35, swingCurve),
            THREE.MathUtils.lerp(-1.15, 1.25, swingCurve)
          );
        } else if (this.swingComboIndex === 0) {
          // Slash 1: Right-high to Left-low diagonal
          this.rig.position.set(
            THREE.MathUtils.lerp(0.55, -0.58, swingCurve),
            THREE.MathUtils.lerp(-0.12, -0.52, swingCurve),
            -0.56 - Math.sin(t * Math.PI) * 0.22
          );
          this.pivot.rotation.set(
            THREE.MathUtils.lerp(-0.15, -1.45, swingCurve),
            THREE.MathUtils.lerp(-0.4, 0.85, swingCurve),
            THREE.MathUtils.lerp(-0.55, 1.45, swingCurve)
          );
        } else if (this.swingComboIndex === 1) {
          // Slash 2: Left-high to Right-low diagonal
          this.rig.position.set(
            THREE.MathUtils.lerp(-0.48, 0.62, swingCurve),
            THREE.MathUtils.lerp(-0.14, -0.50, swingCurve),
            -0.56 - Math.sin(t * Math.PI) * 0.22
          );
          this.pivot.rotation.set(
            THREE.MathUtils.lerp(-0.2, -1.42, swingCurve),
            THREE.MathUtils.lerp(0.95, -0.55, swingCurve),
            THREE.MathUtils.lerp(1.35, -0.85, swingCurve)
          );
        } else {
          // Slash 3: Fast horizontal cleave
          this.rig.position.set(
            THREE.MathUtils.lerp(0.60, -0.68, swingCurve),
            -0.30 - Math.sin(t * Math.PI) * 0.08,
            -0.52 - Math.sin(t * Math.PI) * 0.28
          );
          this.pivot.rotation.set(
            -1.28,
            THREE.MathUtils.lerp(-0.9, 1.2, swingCurve),
            THREE.MathUtils.lerp(-0.95, 1.25, swingCurve)
          );
        }

        if (t >= 1) {
          this.isSwinging = false;
          if (this.swingType === 'normal') {
            this.swingComboIndex = (this.swingComboIndex + 1) % 3;
          }
        }
      } else {
        // Smooth return to idle pose (with equip draw rise)
        const equipDrop = (1 - this.equipProgress) * 0.32;
        const targetPos = new THREE.Vector3(
          this.idlePos.x + bobX + this.swayX,
          this.idlePos.y + bobY + this.swayY - equipDrop,
          this.idlePos.z
        );
        this.rig.position.lerp(targetPos, Math.min(1, dt * 14));
        this.pivot.rotation.x = THREE.MathUtils.lerp(this.pivot.rotation.x, this.idleRot.x + this.swayY * 1.4 - equipDrop * 1.2, Math.min(1, dt * 14));
        this.pivot.rotation.y = THREE.MathUtils.lerp(this.pivot.rotation.y, this.idleRot.y + this.swayX * 1.8, Math.min(1, dt * 14));
        this.pivot.rotation.z = THREE.MathUtils.lerp(this.pivot.rotation.z, this.idleRot.z, Math.min(1, dt * 14));
      }
    }

    _updateUltPose(dt, time) {
      const p = Math.max(0, Math.min(1, this.ultProgress));
      const flicker = 1 + Math.sin(time * 70) * 0.05;

      if (this.ultMode === 'startup') {
        // Low horizontal Iaido ready draw stance!
        this.scabbardRig.visible = false;
        this.bladeGroup.scale.set(flicker, this.bladeLengthScale * 1.15, flicker);
        this.bladeLight.intensity = 3.6;
        this.rig.position.lerp(new THREE.Vector3(-0.34, -0.44, -0.52), Math.min(1, dt * 18));
        this.pivot.rotation.set(-0.95, 0.85, -1.25);
      } else if (this.ultMode === 'slash') {
        // High-speed alternating omnislash arcs!
        this.scabbardRig.visible = false;
        this.bladeGroup.scale.set(flicker * 1.2, this.bladeLengthScale * 1.25, flicker * 1.2);
        this.bladeLight.intensity = 4.2;
        const side = this.ultSlashSide % 2 === 0 ? 1 : -1;
        this.rig.position.set(
          THREE.MathUtils.lerp(side * 0.62, -side * 0.62, p),
          THREE.MathUtils.lerp(-0.14, -0.46, p),
          -0.54 - Math.sin(p * Math.PI) * 0.25
        );
        this.pivot.rotation.set(
          -1.25,
          THREE.MathUtils.lerp(-side * 0.95, side * 1.15, p),
          THREE.MathUtils.lerp(-side * 1.05, side * 1.2, p)
        );
      } else if (this.ultMode === 'return') {
        // Stylish backward dash holding saber raised to the right
        this.scabbardRig.visible = true;
        this.scabbardRig.position.set(-0.28, -0.58 + p * 0.30, -0.56);
        this.scabbardRig.rotation.set(0.18, 0.12, -0.68);
        this.glintMat.opacity = 0;

        this.bladeGroup.scale.set(flicker, this.bladeLengthScale * 1.05, flicker);
        this.bladeLight.intensity = 3.0;
        this.rig.position.lerp(new THREE.Vector3(0.32, -0.14, -0.54), Math.min(1, dt * 16));
        this.pivot.rotation.set(-0.25, -0.2, 0.95);
      } else if (this.ultMode === 'sheathe') {
        // Dramatic slow slide into Cyber-Scabbard -> CLICK! + Star Glint!
        this.scabbardRig.visible = true;
        const scPos = new THREE.Vector3(-0.20, -0.26, -0.55);
        const scRot = new THREE.Euler(0.16, 0.10, -0.78);
        this.scabbardRig.position.copy(scPos);
        this.scabbardRig.rotation.copy(scRot);

        // Slide axis along scabbard's local +Y direction
        const slideDir = new THREE.Vector3(0, 1, 0).applyEuler(scRot).normalize();
        const clickT = 0.72;

        if (p < clickT) {
          // Sword slides smoothly down along the scabbard mouth!
          const s = p / clickT;
          const ease = s < 0.75 ? (s / 0.75) * 0.85 : 0.85 + ((s - 0.75) / 0.25) * 0.15;
          const distFromMouth = THREE.MathUtils.lerp(0.58, 0.035, ease);
          const hiltPos = scPos.clone().addScaledVector(slideDir, distFromMouth);
          this.rig.position.copy(hiltPos);
          // Point blade DOWN into scabbard (invert Y by rotating Z by PI from scabbard angle)
          this.pivot.rotation.set(scRot.x, scRot.y, scRot.z + Math.PI);

          // Blade smoothly slides/retracts into the scabbard interior!
          const remainingBlade = Math.max(0.001, (1 - ease * 0.96) * this.bladeLengthScale * 0.95);
          this.bladeGroup.scale.set(flicker, remainingBlade, flicker);
          this.bladeLight.intensity = (1 - ease) * 2.8;
          this.glintMat.opacity = 0;
        } else {
          // CLICK! Locked flush in scabbard + bright anime horizontal star glint!
          const post = (p - clickT) / (1 - clickT);
          const snapPos = scPos.clone().addScaledVector(slideDir, 0.015);
          this.rig.position.copy(snapPos);
          this.pivot.rotation.set(scRot.x, scRot.y, scRot.z + Math.PI);
          this.bladeGroup.scale.set(1, 0.001, 1);
          this.bladeLight.intensity = 0;

          const glintAlpha = post < 0.25 ? post / 0.25 : Math.max(0, 1 - (post - 0.25) / 0.75);
          this.glintMat.opacity = glintAlpha;
          const gScale = 0.75 + Math.sin(post * Math.PI) * 0.85;
          this.glintGroup.scale.set(gScale * 1.35, gScale, 1);
          this.glintGroup.rotation.z = post * 0.6;
        }
      } else if (this.ultMode === 'outro') {
        // Scabbard lowers out of view smoothly
        this.scabbardRig.visible = true;
        this.scabbardRig.position.set(-0.20, -0.26 - p * 0.45, -0.55);
        this.glintMat.opacity = 0;
        this.rig.position.set(-0.18, -0.25 - p * 0.45, -0.55);
        this.bladeGroup.scale.set(1, 0.001, 1);
        this.bladeLight.intensity = 0;
      }
    }

    updateWaves(dt, zombieManager, onWaveHit) {
      const cfg = window.GAME_CONFIG;
      for (let i = this.waves.length - 1; i >= 0; i--) {
        const w = this.waves[i];
        const step = w.speed * dt;
        w.group.position.addScaledVector(w.dir, step);
        w.traveled += step;

        // Check piercing hits against all active zombies
        for (const z of zombieManager.zombies) {
          if (z.dead || w.hitSet.has(z.id)) continue;
          const dx = z.group.position.x - w.group.position.x;
          const dz = z.group.position.z - w.group.position.z;
          const hitR = w.radius + z.hitRadius;
          if (dx * dx + dz * dz <= hitR * hitR) {
            w.hitSet.add(z.id);
            if (onWaveHit) onWaveHit(z, w.damage, w.dir);
          }
        }

        const outOfBounds =
          w.traveled >= w.maxDist ||
          Math.abs(w.group.position.x) > cfg.CORRIDOR_HALF_W + 0.5 ||
          w.group.position.z < cfg.SPAWN_Z - 4 ||
          w.group.position.z > cfg.GATE_Z + 1;

        if (outOfBounds) {
          this.scene.remove(w.group);
          this.waves.splice(i, 1);
        }
      }
    }

    clearWaves() {
      for (const w of this.waves) {
        this.scene.remove(w.group);
      }
      this.waves = [];
    }
  }

  window.Lightsaber = Lightsaber;
})();
