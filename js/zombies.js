// js/zombies.js - Articulated 3D Zombies (Walker, Runner, Brute, Toxic, Boss), Slice Effects & Sparks
(function () {
  const ZOMBIE_TYPES = {
    walker: {
      name: '일반 좀비',
      hp: 45,
      speed: 2.1,
      damage: 5,
      attackInterval: 1.45,
      scale: 1.0,
      hitRadius: 0.72,
      score: 100,
      skin: 0x5d8252,
      clothes: 0x2d3748,
      eye: 0xfacc15,
      accent: 0x475569
    },
    runner: {
      name: '질주 좀비',
      hp: 30,
      speed: 4.0,
      damage: 4,
      attackInterval: 1.05,
      scale: 0.9,
      hitRadius: 0.65,
      score: 140,
      skin: 0x7a4f52,
      clothes: 0x3b1822,
      eye: 0xff2244,
      accent: 0x991b1b
    },
    brute: {
      name: '중갑 좀비',
      hp: 155,
      speed: 1.45,
      damage: 10,
      attackInterval: 1.75,
      scale: 1.38,
      hitRadius: 1.0,
      score: 260,
      skin: 0x4d6452,
      clothes: 0x334155,
      eye: 0xf97316,
      accent: 0x64748b
    },
    toxic: {
      name: '맹독 좀비',
      hp: 55,
      speed: 2.6,
      damage: 12,
      attackInterval: 1.35,
      scale: 1.02,
      hitRadius: 0.75,
      score: 180,
      skin: 0x39c956,
      clothes: 0x164e31,
      eye: 0xa3ff12,
      accent: 0x4ade80
    },
    boss: {
      name: '성문 파괴자 보스',
      hp: 520,
      speed: 1.4,
      damage: 16,
      attackInterval: 1.65,
      scale: 2.05,
      hitRadius: 1.45,
      score: 1000,
      skin: 0x52315e,
      clothes: 0x1e1326,
      eye: 0xff1e56,
      accent: 0xf59e0b
    }
  };

  window.ZOMBIE_TYPES = ZOMBIE_TYPES;

  let nextZombieId = 1;

  // Shared geometries for smooth 60fps performance even with 30+ zombies
  const GEO = {
    head: new THREE.BoxGeometry(0.46, 0.48, 0.46),
    eye: new THREE.BoxGeometry(0.09, 0.06, 0.05),
    torso: new THREE.BoxGeometry(0.56, 0.74, 0.34),
    arm: new THREE.BoxGeometry(0.18, 0.68, 0.18),
    leg: new THREE.BoxGeometry(0.21, 0.74, 0.21),
    shoulder: new THREE.BoxGeometry(0.32, 0.22, 0.36),
    horn: new THREE.ConeGeometry(0.08, 0.32, 6),
    pustule: new THREE.SphereGeometry(0.13, 8, 8),
    spark: new THREE.BoxGeometry(0.08, 0.08, 0.24),
    sliceChunk: new THREE.BoxGeometry(0.44, 0.44, 0.34)
  };

  class ZombieManager {
    constructor(scene) {
      this.scene = scene;
      this.zombies = [];
      this.particles = [];
      this.debris = [];
    }

    spawn(typeKey, stage, xPos) {
      const base = ZOMBIE_TYPES[typeKey] || ZOMBIE_TYPES.walker;
      const cfg = window.GAME_CONFIG;

      // Infinite stage scaling formula
      const hpScale = 1 + (stage - 1) * 0.20 + Math.floor((stage - 1) / 5) * 0.28;
      const speedScale = Math.min(1.38, 1 + (stage - 1) * 0.022);
      const dmgScale = 1 + (stage - 1) * 0.06;

      const maxHp = Math.round(base.hp * hpScale);
      const speed = base.speed * speedScale;
      const damage = Math.round(base.damage * dmgScale);

      const group = new THREE.Group();
      const spawnX = typeof xPos === 'number'
        ? xPos
        : (Math.random() - 0.5) * (cfg.CORRIDOR_WIDTH - 2.4);
      const spawnZ = cfg.SPAWN_Z + Math.random() * 3.5;

      group.position.set(spawnX, 0, spawnZ);
      group.scale.setScalar(base.scale);

      const skinMat = new THREE.MeshStandardMaterial({
        color: base.skin,
        roughness: 0.82,
        metalness: 0.06,
        emissive: typeKey === 'toxic' ? 0x15803d : 0x000000,
        emissiveIntensity: typeKey === 'toxic' ? 0.45 : 0
      });
      const clothesMat = new THREE.MeshStandardMaterial({
        color: base.clothes,
        roughness: 0.88,
        metalness: typeKey === 'brute' || typeKey === 'boss' ? 0.55 : 0.08
      });
      const eyeMat = new THREE.MeshBasicMaterial({ color: base.eye });
      const accentMat = new THREE.MeshStandardMaterial({
        color: base.accent,
        metalness: 0.65,
        roughness: 0.35
      });

      // Lower body (legs)
      const leftLeg = new THREE.Mesh(GEO.leg, clothesMat);
      leftLeg.position.set(-0.15, 0.37, 0);
      group.add(leftLeg);

      const rightLeg = new THREE.Mesh(GEO.leg, clothesMat);
      rightLeg.position.set(0.15, 0.37, 0);
      group.add(rightLeg);

      // Upper body group (tilts forward when running or attacking)
      const upperBody = new THREE.Group();
      upperBody.position.y = 0.74;
      group.add(upperBody);

      const torso = new THREE.Mesh(GEO.torso, clothesMat);
      torso.position.y = 0.37;
      upperBody.add(torso);

      // Head
      const head = new THREE.Mesh(GEO.head, skinMat);
      head.position.set(0, 0.98, 0.05);
      upperBody.add(head);

      // Glowing Eyes (facing +Z, straight down corridor toward Castle Gate & Player)
      const leftEye = new THREE.Mesh(GEO.eye, eyeMat);
      leftEye.position.set(-0.11, 1.02, 0.28);
      upperBody.add(leftEye);

      const rightEye = new THREE.Mesh(GEO.eye, eyeMat);
      rightEye.position.set(0.11, 1.02, 0.28);
      upperBody.add(rightEye);

      // Outstretched zombie arms
      const leftArmPivot = new THREE.Group();
      leftArmPivot.position.set(-0.37, 0.65, 0);
      const leftArm = new THREE.Mesh(GEO.arm, skinMat);
      leftArm.position.set(0, -0.26, 0.16);
      leftArm.rotation.x = -1.25;
      leftArmPivot.add(leftArm);
      upperBody.add(leftArmPivot);

      const rightArmPivot = new THREE.Group();
      rightArmPivot.position.set(0.37, 0.65, 0);
      const rightArm = new THREE.Mesh(GEO.arm, skinMat);
      rightArm.position.set(0, -0.26, 0.16);
      rightArm.rotation.x = -1.25;
      rightArmPivot.add(rightArm);
      upperBody.add(rightArmPivot);

      // Archetype visual details
      if (typeKey === 'brute' || typeKey === 'boss') {
        for (const s of [-1, 1]) {
          const pad = new THREE.Mesh(GEO.shoulder, accentMat);
          pad.position.set(s * 0.42, 0.72, 0);
          upperBody.add(pad);
        }
      }
      if (typeKey === 'boss') {
        for (const s of [-1, 1]) {
          const horn = new THREE.Mesh(GEO.horn, accentMat);
          horn.position.set(s * 0.2, 1.32, 0.05);
          horn.rotation.z = -s * 0.35;
          upperBody.add(horn);
        }
        const bossAura = new THREE.PointLight(0xff2255, 2.2, 9);
        bossAura.position.set(0, 1.2, 0.4);
        upperBody.add(bossAura);
      }
      if (typeKey === 'toxic') {
        const pustuleMat = new THREE.MeshBasicMaterial({ color: 0xa3ff12 });
        const p1 = new THREE.Mesh(GEO.pustule, pustuleMat);
        p1.position.set(0.18, 0.52, 0.2);
        upperBody.add(p1);
        const p2 = new THREE.Mesh(GEO.pustule, pustuleMat);
        p2.position.set(-0.16, 0.32, 0.18);
        upperBody.add(p2);
      }

      // Floating mini 3D HP bar above zombie (visible once damaged or for Brute/Boss)
      const hpBarGroup = new THREE.Group();
      hpBarGroup.position.set(0, 2.15, 0);
      const hpBg = new THREE.Mesh(
        new THREE.PlaneGeometry(0.9, 0.11),
        new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
      );
      const hpFillMat = new THREE.MeshBasicMaterial({
        color: typeKey === 'boss' ? 0xf43f5e : 0x22c55e,
        side: THREE.DoubleSide
      });
      const hpFill = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.07), hpFillMat);
      hpFill.position.z = 0.01;
      hpBarGroup.add(hpBg);
      hpBarGroup.add(hpFill);
      hpBarGroup.visible = typeKey === 'brute' || typeKey === 'boss';
      group.add(hpBarGroup);

      this.scene.add(group);

      const zombie = {
        id: nextZombieId++,
        type: typeKey,
        name: base.name,
        isBoss: typeKey === 'boss',
        group,
        upperBody,
        leftLeg,
        rightLeg,
        leftArmPivot,
        rightArmPivot,
        skinMat,
        clothesMat,
        hpBarGroup,
        hpFill,
        hpFillMat,
        hp: maxHp,
        maxHp,
        speed,
        damage,
        attackInterval: base.attackInterval,
        attackTimer: 0.35,
        scale: base.scale,
        hitRadius: base.hitRadius,
        score: Math.round(base.score * (1 + (stage - 1) * 0.12)),
        baseSkinHex: base.skin,
        animPhase: Math.random() * Math.PI * 2,
        hitFlash: 0,
        knockbackVel: new THREE.Vector3(),
        weaveDir: Math.random() > 0.5 ? 1 : -1,
        atGate: false,
        dead: false
      };

      this.zombies.push(zombie);
      return zombie;
    }

    damageZombie(zombie, amount, knockDir, saberColorHex, onKilled) {
      if (zombie.dead) return false;
      zombie.hp -= amount;
      zombie.hitFlash = 0.14;
      zombie.hpBarGroup.visible = true;

      // Update floating HP bar
      const ratio = Math.max(0, zombie.hp / zombie.maxHp);
      zombie.hpFill.scale.x = Math.max(0.001, ratio);
      zombie.hpFill.position.x = -(1 - ratio) * 0.42;
      if (ratio < 0.35) {
        zombie.hpFillMat.color.setHex(0xef4444);
      } else if (ratio < 0.65) {
        zombie.hpFillMat.color.setHex(0xf59e0b);
      }

      // Apply knockback along corridor (pushes zombies back away from the Castle Gate!)
      const kbStrength = zombie.isBoss ? 2.8 : zombie.type === 'brute' ? 4.5 : 8.5;
      if (knockDir) {
        zombie.knockbackVel.x += knockDir.x * kbStrength * 0.65;
        zombie.knockbackVel.z += knockDir.z * kbStrength;
      } else {
        zombie.knockbackVel.z -= kbStrength;
      }

      // Spawn bright sizzling plasma sparks
      const hitPos = zombie.group.position.clone();
      hitPos.y += 1.15 * zombie.scale;
      this.spawnSparks(hitPos, saberColorHex, zombie.hp <= 0 ? 18 : 9);

      if (zombie.hp <= 0) {
        this._killZombie(zombie, saberColorHex);
        if (onKilled) onKilled(zombie);
        return true;
      }
      return false;
    }

    _killZombie(zombie, saberColorHex) {
      zombie.dead = true;
      const pos = zombie.group.position.clone();
      const s = zombie.scale;

      // Spawn two cauterized sliced halves flying apart (epic lightsaber slice feel!)
      for (const half of [-1, 1]) {
        const chunkMat = new THREE.MeshStandardMaterial({
          color: half === 1 ? zombie.baseSkinHex : 0x262d3d,
          emissive: saberColorHex,
          emissiveIntensity: 0.75,
          roughness: 0.7
        });
        const chunk = new THREE.Mesh(GEO.sliceChunk, chunkMat);
        chunk.scale.setScalar(s);
        chunk.position.set(pos.x, pos.y + (half === 1 ? 1.25 * s : 0.55 * s), pos.z);
        this.scene.add(chunk);

        this.debris.push({
          mesh: chunk,
          vel: new THREE.Vector3(
            half * (2.2 + Math.random() * 2.4),
            half === 1 ? 3.5 + Math.random() * 2.2 : 1.2 + Math.random() * 1.4,
            -2.0 - Math.random() * 2.8
          ),
          rotVel: new THREE.Vector3(
            (Math.random() - 0.5) * 9,
            (Math.random() - 0.5) * 9,
            (Math.random() - 0.5) * 9
          ),
          age: 0,
          life: 0.85
        });
      }

      // Toxic zombie bursts with neon green splash sparks!
      if (zombie.type === 'toxic') {
        this.spawnSparks(new THREE.Vector3(pos.x, pos.y + 1.0, pos.z), 0xa3ff12, 22);
      }

      this.scene.remove(zombie.group);
    }

    spawnSparks(origin, colorHex, count) {
      for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? 0xffffff : colorHex,
          transparent: true,
          opacity: 1,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const p = new THREE.Mesh(GEO.spark, mat);
        p.position.copy(origin);
        const speed = 3.5 + Math.random() * 7.5;
        const theta = Math.random() * Math.PI * 2;
        const vy = 1.5 + Math.random() * 5.2;
        const vel = new THREE.Vector3(Math.cos(theta) * speed, vy, Math.sin(theta) * speed);
        p.lookAt(origin.clone().add(vel));
        this.scene.add(p);

        this.particles.push({
          mesh: p,
          vel,
          age: 0,
          life: 0.25 + Math.random() * 0.25
        });
      }
    }

    knockbackNearGate(radius, force) {
      const cfg = window.GAME_CONFIG;
      for (const z of this.zombies) {
        if (z.dead) continue;
        if (cfg.GATE_Z - z.group.position.z <= radius) {
          z.knockbackVel.z -= force;
          z.atGate = false;
        }
      }
    }

    update(dt, playerPos, cameraPos, onGateAttack, freezeZombies) {
      const cfg = window.GAME_CONFIG;
      const gateStopZ = cfg.GATE_Z - 1.35;

      for (let i = this.zombies.length - 1; i >= 0; i--) {
        const z = this.zombies[i];
        if (z.dead) {
          this.zombies.splice(i, 1);
          continue;
        }
        if (freezeZombies) {
          if (z.hpBarGroup.visible && cameraPos) {
            z.hpBarGroup.lookAt(cameraPos.x, z.group.position.y + 2.15 * z.scale, cameraPos.z);
          }
          continue;
        }

        // Hit flash decay
        if (z.hitFlash > 0) {
          z.hitFlash = Math.max(0, z.hitFlash - dt);
          z.skinMat.emissive.setHex(0xffffff);
          z.skinMat.emissiveIntensity = z.hitFlash * 6.5;
        } else {
          z.skinMat.emissive.setHex(z.type === 'toxic' ? 0x15803d : 0x000000);
          z.skinMat.emissiveIntensity = z.type === 'toxic' ? 0.45 : 0;
        }

        // Knockback velocity integration
        if (z.knockbackVel.lengthSq() > 0.01) {
          z.group.position.x += z.knockbackVel.x * dt;
          z.group.position.z += z.knockbackVel.z * dt;
          z.knockbackVel.multiplyScalar(Math.max(0, 1 - dt * 9.5));
        }

        const pos = z.group.position;
        z.atGate = pos.z >= gateStopZ;

        if (!z.atGate) {
          // Advance relentlessly down the straight corridor toward the Castle Gate (+Z)!
          pos.z += z.speed * dt;

          // Runner zombies try to dodge sideways around the player to slip past into the Castle Gate!
          if (z.type === 'runner') {
            const dzToPlayer = playerPos.z - pos.z;
            if (dzToPlayer > 0 && dzToPlayer < 12) {
              const dx = pos.x - playerPos.x;
              const dodgeDir = Math.abs(dx) < 0.25 ? z.weaveDir : Math.sign(dx);
              pos.x += dodgeDir * 1.5 * dt;
            }
          } else if (z.type === 'walker') {
            pos.x += Math.sin(z.animPhase * 0.5) * 0.45 * dt;
          }

          // Walk animation
          z.animPhase += dt * z.speed * 2.5;
          const swing = Math.sin(z.animPhase) * 0.55;
          z.leftLeg.rotation.x = swing;
          z.rightLeg.rotation.x = -swing;
          z.leftArmPivot.rotation.x = Math.sin(z.animPhase + 0.5) * 0.25;
          z.rightArmPivot.rotation.x = -Math.sin(z.animPhase + 0.5) * 0.25;
          z.upperBody.rotation.x = z.type === 'runner' ? 0.28 : 0.1;
          z.upperBody.rotation.z = Math.cos(z.animPhase) * 0.06;
        } else {
          // Reached the Castle Gate — relentlessly smash the gate!
          pos.z = gateStopZ;
          z.animPhase += dt * 9.5;
          const slam = Math.sin(z.animPhase);
          z.leftArmPivot.rotation.x = slam * 0.85;
          z.rightArmPivot.rotation.x = slam * 0.85;
          z.upperBody.rotation.x = 0.22 + slam * 0.18;

          z.attackTimer -= dt;
          if (z.attackTimer <= 0) {
            z.attackTimer = z.attackInterval;
            if (onGateAttack) onGateAttack(z);
          }
        }

        // Clamp within straight corridor walls
        const maxX = cfg.CORRIDOR_HALF_W - 0.65 * z.scale;
        if (pos.x < -maxX) {
          pos.x = -maxX;
          z.weaveDir = 1;
        } else if (pos.x > maxX) {
          pos.x = maxX;
          z.weaveDir = -1;
        }
        if (pos.z < cfg.SPAWN_Z - 1) pos.z = cfg.SPAWN_Z - 1;

        // Keep HP bar facing camera
        if (z.hpBarGroup.visible && cameraPos) {
          z.hpBarGroup.lookAt(cameraPos.x, pos.y + 2.15 * z.scale, cameraPos.z);
        }
      }

      // Update spark particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.age += dt;
        p.vel.y -= 16 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.material.opacity = Math.max(0, 1 - p.age / p.life);
        if (p.age >= p.life) {
          this.scene.remove(p.mesh);
          p.mesh.material.dispose();
          this.particles.splice(i, 1);
        }
      }

      // Update sliced zombie debris halves
      for (let i = this.debris.length - 1; i >= 0; i--) {
        const d = this.debris[i];
        d.age += dt;
        d.vel.y -= 15 * dt;
        d.mesh.position.addScaledVector(d.vel, dt);
        if (d.mesh.position.y < 0.25) {
          d.mesh.position.y = 0.25;
          d.vel.y *= -0.35;
          d.vel.x *= 0.7;
          d.vel.z *= 0.7;
        }
        d.mesh.rotation.x += d.rotVel.x * dt;
        d.mesh.rotation.y += d.rotVel.y * dt;
        d.mesh.rotation.z += d.rotVel.z * dt;

        const fade = Math.max(0, 1 - d.age / d.life);
        d.mesh.scale.setScalar(Math.max(0.01, fade));
        if (d.age >= d.life) {
          this.scene.remove(d.mesh);
          d.mesh.material.dispose();
          this.debris.splice(i, 1);
        }
      }
    }

    clearAll() {
      for (const z of this.zombies) {
        this.scene.remove(z.group);
      }
      this.zombies = [];
      for (const p of this.particles) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
      }
      this.particles = [];
      for (const d of this.debris) {
        this.scene.remove(d.mesh);
        d.mesh.material.dispose();
      }
      this.debris = [];
    }
  }

  window.ZombieManager = ZombieManager;
})();
