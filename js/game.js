// js/game.js - Main Game Loop, 3-Weapon FPS Arsenal (Saber, Claws, Missile Launcher), Infinite Stages & Radar
(function () {
  const STORAGE_KEY = 'saber_gate_records_v1';

  const UPGRADE_POOL = [
    {
      id: 'damage',
      icon: '⚔️',
      title: '전 무기 화력 증폭',
      desc: '광선검·에너지 클로·미사일 발사기의 모든 공격력이 28% 증가합니다.',
      tag: '전체 공격력 +28%',
      apply: (s) => { s.damage = Math.round(s.damage * 1.28); }
    },
    {
      id: 'reach',
      icon: '📏',
      title: '검신 연장 & 폭발 확대',
      desc: '광선검·클로 사거리가 +16%, 미사일 폭발 반경이 +18% 넓어집니다.',
      tag: '사거리 & 폭발 범위',
      apply: (s, game) => {
        s.reach *= 1.16;
        s.bladeScale = Math.min(1.65, s.bladeScale + 0.14);
        s.blastRadiusScale = Math.min(1.85, s.blastRadiusScale + 0.18);
        game.saber.setBladeLengthScale(s.bladeScale);
        game.claws.setBladeLengthScale(s.bladeScale);
      }
    },
    {
      id: 'speed',
      icon: '⚡',
      title: '초고속 공격 & 연사',
      desc: '광선검·클로 휘두르기 속도와 미사일 발사 속도가 18% 빨라집니다.',
      tag: '공속 & 연사 +18%',
      apply: (s) => { s.swingSpeed *= 1.18; }
    },
    {
      id: 'skill',
      icon: '🌊',
      title: '특수 스킬 오버클럭',
      desc: '파동 폭·크로스 립 위력이 증가하고 유도 살보 미사일이 +1발 추가되며 에너지 소모가 줄어듭니다.',
      tag: '스킬 강화 & 소모↓',
      apply: (s) => {
        s.waveWidth = Math.min(2.1, s.waveWidth + 0.24);
        s.skillCostDiscount = Math.min(14, s.skillCostDiscount + 4);
        s.skillPowerScale += 0.18;
        s.salvoCount = Math.min(8, s.salvoCount + 1);
        s.energyRegen += 3.5;
      }
    },
    {
      id: 'ordnance',
      icon: '💥',
      title: '고폭 탄두 & 치명타',
      desc: '미사일 폭발 피해가 +25% 증가하고 모든 무기에 치명타 확률 +15%가 추가됩니다.',
      tag: '폭발↑ & 치명타 +15%',
      apply: (s) => {
        s.missileDmgScale += 0.25;
        s.critChance = Math.min(0.75, s.critChance + 0.15);
      }
    },
    {
      id: 'repair',
      icon: '🏰',
      title: '성문 보강 & 긴급 보수',
      desc: '성문 최대 내구도가 +75 증가하고, 즉시 내구도를 120 회복합니다.',
      tag: '최대 +75 / 회복 +120',
      apply: (s) => {
        s.gateMaxHp += 75;
        s.gateHp = Math.min(s.gateMaxHp, s.gateHp + 120);
      }
    },
    {
      id: 'shockwave',
      icon: '🛡️',
      title: '성문 장갑 & 충격파 방어막',
      desc: '성문이 받는 피해가 15% 감소하고, 피격 시 주기적으로 좀비를 밀쳐냅니다.',
      tag: '피해감소 & 넉백',
      apply: (s) => {
        s.gateShieldLevel += 1;
        s.gateDamageReduction = Math.min(0.6, s.gateDamageReduction + 0.15);
      }
    },
    {
      id: 'mobility',
      icon: '💨',
      title: '포스 기동력 강화',
      desc: '이동 속도가 15% 빨라지고 포스 대시 쿨타임이 감소합니다.',
      tag: '이속 & 대시 강화',
      apply: (s) => {
        s.moveSpeed = Math.min(15, s.moveSpeed * 1.15);
        s.dashCooldown = Math.max(0.75, s.dashCooldown * 0.82);
      }
    },
    {
      id: 'siphon',
      icon: '🔋',
      title: '카이바 에너지 흡수',
      desc: '좀비 처치 시 스킬 에너지 회복량이 크게 증가하고 성문을 소량 수리합니다.',
      tag: '처치 에너지 & 수리',
      apply: (s) => {
        s.killEnergy += 7;
        s.killGateRepair += 2.5;
      }
    }
  ];

  class SaberGateGame {
    constructor() {
      this.state = 'title'; // 'title' | 'playing' | 'upgrade' | 'paused' | 'gameover'
      this.records = this._loadRecords();

      // Three.js Core
      this.container = document.getElementById('game-container');
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.08, 220);
      this.camera.rotation.order = 'YXZ';
      this.scene.add(this.camera);

      this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.container.appendChild(this.renderer.domElement);

      // Subsystems & 3-Weapon Arsenal
      this.sound = new window.SoundEngine();
      this.world = new window.CastleWorld(this.scene);
      this.saber = new window.Lightsaber(this.camera, this.scene);
      this.claws = new window.PlasmaClaws(this.camera, this.scene);
      this.launcher = new window.MissileLauncher(this.camera, this.scene);
      this.zombies = new window.ZombieManager(this.scene);

      this.activeWeaponIndex = 0; // 0: saber, 1: claws, 2: missile
      this.startWeaponIndex = 0;
      this.lastWheelSwitchTime = 0;

      // Player Camera & Motion State
      this.playerPos = new THREE.Vector3(0, window.GAME_CONFIG.PLAYER_EYE_Y, window.GAME_CONFIG.PLAYER_START_Z);
      this.yaw = 0;
      this.pitch = -0.04;
      this.targetTurnYawOffset = 0;
      this.shakeTime = 0;
      this.shakeIntensity = 0;
      this.hitStopTimer = 0;

      // Dash & Lunge State
      this.dashTimer = 0;
      this.dashCdTimer = 0;
      this.dashDir = new THREE.Vector3();
      this.lungeTimer = 0;
      this.lungeDir = new THREE.Vector3();

      // Ultimate Iaido Finisher State (천섬 발도)
      this.ult = {
        active: false,
        phase: 'none',
        timer: 0,
        targets: [],
        currentTargetIdx: 0,
        stepDuration: 0.11,
        stepTimer: 0,
        fromPos: new THREE.Vector3(),
        toPos: new THREE.Vector3(),
        originPos: new THREE.Vector3(),
        watchYaw: 0,
        prevWeaponIndex: 0,
        cameraRoll: 0,
        slideSoundPlayed: false,
        detonated: false,
        killCount: 0
      };
      this.ultMeshes = [];

      // Input State
      this.keys = {};
      this.mouseDownLeft = false;
      this.touchAttackHeld = false;
      this.isDragging = false;
      this.lastMouseX = 0;
      this.lastMouseY = 0;
      this.isPointerLocked = false;
      this.isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      this.joyTouchId = null;
      this.joyOriginX = 0;
      this.joyOriginY = 0;
      this.lookTouchId = null;
      this.lookLastX = 0;
      this.lookLastY = 0;
      this.atkTouchId = null;
      this.atkLastX = 0;
      this.atkLastY = 0;

      // Stage & Wave State
      this.stage = 1;
      this.spawnQueue = [];
      this.spawnTimer = 0;
      this.stageClearDelay = 0;
      this.currentUpgradeChoices = [];

      // Gameplay Stats (reset on new run)
      this.stats = this._createDefaultStats();
      this.score = 0;
      this.kills = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.comboTimer = 0;
      this.gateShieldCd = 0;
      this.gateWarningTimer = 0;
      this.bannerTimer = 0;
      this.hitMarkerTimer = 0;
      this.clockTime = 0;
      this.lastFrameTime = performance.now();

      this._cacheDom();
      this._buildColorPickers();
      this._buildWeaponSelectors();
      this._bindEvents();
      this._bindTouchControls();
      this._updateRecordsUI();
      this._syncFullscreenUI();
      if (this.isTouchDevice) {
        this._enableTouchUI();
      }
      this.selectSaberColor(0);
      this.selectWeapon(0, false);

      this._syncCamera(0);
      requestAnimationFrame((t) => this._loop(t));
    }

    _createDefaultStats() {
      return {
        damage: 34,
        reach: 3.65,
        bladeScale: 1.0,
        blastRadiusScale: 1.0,
        missileDmgScale: 1.0,
        skillPowerScale: 1.0,
        critChance: 0.08,
        swingSpeed: 1.0,
        moveSpeed: 8.6,
        dashCooldown: 1.8,
        energy: 100,
        maxEnergy: 100,
        energyRegen: 10,
        skillCostDiscount: 0,
        waveWidth: 1.05,
        salvoCount: 4,
        killEnergy: 10,
        killGateRepair: 0,
        ultCharge: 100,
        gateHp: 300,
        gateMaxHp: 300,
        gateDamageReduction: 0,
        gateShieldLevel: 0
      };
    }

    _cacheDom() {
      this.dom = {
        hud: document.getElementById('hud'),
        alertVignette: document.getElementById('alert-vignette'),
        dashFlash: document.getElementById('dash-flash'),
        ultCinematic: document.getElementById('ult-cinematic'),
        ultFlash: document.getElementById('ult-flash'),
        stageNum: document.getElementById('stage-num'),
        stageTheme: document.getElementById('stage-theme'),
        zombiesLeft: document.getElementById('zombies-left'),
        gateHpText: document.getElementById('gate-hp-text'),
        gateHpFill: document.getElementById('gate-hp-fill'),
        gateWarning: document.getElementById('gate-warning'),
        scoreVal: document.getElementById('score-val'),
        killsVal: document.getElementById('kills-val'),
        bestStageHud: document.getElementById('best-stage-hud'),
        bossBarWrap: document.getElementById('boss-bar-wrap'),
        bossName: document.getElementById('boss-name'),
        bossHpFill: document.getElementById('boss-hp-fill'),
        banner: document.getElementById('banner'),
        bannerTitle: document.getElementById('banner-title'),
        bannerSub: document.getElementById('banner-sub'),
        crosshair: document.getElementById('crosshair'),
        hitMarker: document.getElementById('hit-marker'),
        comboBox: document.getElementById('combo-box'),
        comboCount: document.getElementById('combo-count'),
        radarCanvas: document.getElementById('radar-canvas'),
        skillName: document.getElementById('skill-name'),
        energyText: document.getElementById('energy-text'),
        energyFill: document.getElementById('energy-fill'),
        ultText: document.getElementById('ult-text'),
        ultFill: document.getElementById('ult-fill'),
        ultCardRow: document.getElementById('ult-row'),
        ultBtn: document.getElementById('ult-btn'),
        ultBtnFill: document.getElementById('ult-btn-fill'),
        ultBtnStatus: document.getElementById('ult-btn-status'),
        dashStatus: document.getElementById('dash-status'),
        weaponHotbar: document.getElementById('weapon-hotbar'),
        saberDot: document.getElementById('saber-dot'),
        saberName: document.getElementById('saber-name'),
        fullscreenBtn: document.getElementById('fullscreen-btn'),
        muteBtn: document.getElementById('mute-btn'),
        pauseHudBtn: document.getElementById('pause-hud-btn'),
        floatingFsBtn: document.getElementById('floating-fs-btn'),
        floatingMuteBtn: document.getElementById('floating-mute-btn'),
        floatingPauseBtn: document.getElementById('floating-pause-btn'),
        lockHint: document.getElementById('lock-hint'),

        touchControls: document.getElementById('touch-controls'),
        touchJoyZone: document.getElementById('touch-joy-zone'),
        touchJoystick: document.getElementById('touch-joystick'),
        joyKnob: document.getElementById('joy-knob'),
        touchAttackBtn: document.getElementById('touch-attack-btn'),
        touchSkillBtn: document.getElementById('touch-skill-btn'),
        touchSkillFill: document.getElementById('touch-skill-fill'),
        touchSkillLabel: document.getElementById('touch-skill-label'),
        touchDashBtn: document.getElementById('touch-dash-btn'),
        touchDashLabel: document.getElementById('touch-dash-label'),
        touchTurnBtn: document.getElementById('touch-turn-btn'),

        startOverlay: document.getElementById('start-overlay'),
        startWeaponPicker: document.getElementById('start-weapon-picker'),
        startColorPicker: document.getElementById('start-color-picker'),
        bestRecordBox: document.getElementById('best-record-box'),
        startBestStage: document.getElementById('start-best-stage'),
        startBestScore: document.getElementById('start-best-score'),
        startBtn: document.getElementById('start-btn'),
        startFullscreenBtn: document.getElementById('start-fullscreen-btn'),

        upgradeOverlay: document.getElementById('upgrade-overlay'),
        upgradeHeading: document.getElementById('upgrade-heading'),
        upgradeCards: document.getElementById('upgrade-cards'),

        pauseOverlay: document.getElementById('pause-overlay'),
        pauseColorPicker: document.getElementById('pause-color-picker'),
        resumeBtn: document.getElementById('resume-btn'),
        pauseFullscreenBtn: document.getElementById('pause-fullscreen-btn'),
        restartPauseBtn: document.getElementById('restart-pause-btn'),

        gameoverOverlay: document.getElementById('gameover-overlay'),
        finalStage: document.getElementById('final-stage'),
        finalKills: document.getElementById('final-kills'),
        finalCombo: document.getElementById('final-combo'),
        finalScore: document.getElementById('final-score'),
        newRecordTag: document.getElementById('new-record-tag'),
        retryBtn: document.getElementById('retry-btn')
      };
      this.radarCtx = this.dom.radarCanvas.getContext('2d');
    }

    _buildColorPickers() {
      const containers = [this.dom.startColorPicker, this.dom.pauseColorPicker];
      containers.forEach((container) => {
        container.innerHTML = '';
        window.SABER_PRESETS.forEach((preset, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'swatch-btn' + (idx === this.saber.presetIndex ? ' selected' : '');
          btn.style.setProperty('--swatch-hex', preset.css);
          btn.dataset.index = String(idx);
          btn.innerHTML = `<span class="swatch-dot"></span><span>${preset.name}</span>`;
          btn.addEventListener('click', () => this.selectSaberColor(idx));
          container.appendChild(btn);
        });
      });
    }

    _buildWeaponSelectors() {
      // Start-screen starting weapon selector
      if (this.dom.startWeaponPicker) {
        this.dom.startWeaponPicker.innerHTML = '';
        window.WEAPON_DEFS.forEach((w, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'weapon-pick-btn' + (idx === this.startWeaponIndex ? ' selected' : '');
          btn.dataset.weaponIndex = String(idx);
          btn.innerHTML = `
            <span class="wp-top"><kbd>${w.hotkey}</kbd><span class="wp-icon">${w.icon}</span></span>
            <span class="wp-name">${w.name}</span>
            <span class="wp-desc">${w.shortDesc}</span>
          `;
          btn.addEventListener('click', () => {
            this.startWeaponIndex = idx;
            this.selectWeapon(idx, false);
            this._syncStartWeaponUI();
          });
          this.dom.startWeaponPicker.appendChild(btn);
        });
      }

      // In-game bottom weapon hotbar
      if (this.dom.weaponHotbar) {
        this.dom.weaponHotbar.innerHTML = '';
        window.WEAPON_DEFS.forEach((w, idx) => {
          const slot = document.createElement('button');
          slot.type = 'button';
          slot.className = 'weapon-slot' + (idx === this.activeWeaponIndex ? ' active' : '');
          slot.dataset.weaponIndex = String(idx);
          slot.innerHTML = `
            <kbd class="ws-key">${w.hotkey}</kbd>
            <span class="ws-icon">${w.icon}</span>
            <span class="ws-meta">
              <span class="ws-name">${w.name}</span>
              <span class="ws-sub">${w.skillShort}</span>
            </span>
          `;
          slot.addEventListener('mousedown', (e) => e.stopPropagation());
          slot.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
          slot.addEventListener('click', (e) => {
            e.stopPropagation();
            if (this.state === 'playing' && !this.ult.active) {
              this.selectWeapon(idx, true);
            }
          });
          this.dom.weaponHotbar.appendChild(slot);
        });
      }
    }

    _syncStartWeaponUI() {
      document.querySelectorAll('.weapon-pick-btn').forEach((btn) => {
        btn.classList.toggle('selected', Number(btn.dataset.weaponIndex) === this.startWeaponIndex);
      });
    }

    getActiveWeaponDef() {
      return window.WEAPON_DEFS[this.activeWeaponIndex] || window.WEAPON_DEFS[0];
    }

    getCurrentSkillCost() {
      const def = this.getActiveWeaponDef();
      return Math.max(12, def.baseSkillCost - this.stats.skillCostDiscount);
    }

    selectWeapon(index, playSound) {
      const total = window.WEAPON_DEFS.length;
      const nextIdx = ((index % total) + total) % total;
      const changed = nextIdx !== this.activeWeaponIndex;
      this.activeWeaponIndex = nextIdx;

      const def = this.getActiveWeaponDef();
      this.saber.setVisible(def.id === 'saber');
      this.claws.setVisible(def.id === 'claws');
      this.launcher.setVisible(def.id === 'missile');

      if (this.state === 'playing') {
        this.sound.setHumActive(def.id === 'saber');
        if (playSound && changed) {
          if (def.id === 'saber') this.sound.playIgnite();
          else if (def.id === 'claws') this.sound.playClawEquip();
          else if (def.id === 'missile') this.sound.playLauncherEquip();
        }
      }

      // Sync HUD weapon hotbar, skill label, and crosshair style
      document.querySelectorAll('.weapon-slot').forEach((slot) => {
        slot.classList.toggle('active', Number(slot.dataset.weaponIndex) === this.activeWeaponIndex);
      });

      if (this.dom.skillName) {
        const cost = this.getCurrentSkillCost();
        this.dom.skillName.textContent = `${def.skillLabel} · ${cost}`;
      }

      if (this.dom.crosshair) {
        this.dom.crosshair.classList.remove('ch-saber', 'ch-claws', 'ch-missile');
        this.dom.crosshair.classList.add(def.crosshairClass);
      }
    }

    selectSaberColor(index) {
      const preset = this.saber.setPreset(index);
      this.claws.setPreset(preset);
      this.launcher.setPreset(preset);
      this._applySaberColorCSS(preset);
      document.querySelectorAll('.swatch-btn').forEach((btn) => {
        btn.classList.toggle('selected', Number(btn.dataset.index) === this.saber.presetIndex);
      });
    }

    _applySaberColorCSS(preset) {
      document.documentElement.style.setProperty('--saber-color', preset.css);
      this.dom.saberName.textContent = preset.name;
    }

    _loadRecords() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          return {
            bestStage: Number(parsed.bestStage) || 0,
            bestScore: Number(parsed.bestScore) || 0
          };
        }
      } catch (e) {}
      return { bestStage: 0, bestScore: 0 };
    }

    _saveRecords() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.records));
      } catch (e) {}
    }

    _updateRecordsUI() {
      if (this.records.bestStage > 0) {
        this.dom.bestRecordBox.classList.remove('hidden');
        this.dom.startBestStage.textContent = `STAGE ${this.records.bestStage}`;
        this.dom.startBestScore.textContent = this.records.bestScore.toLocaleString();
      }
      this.dom.bestStageHud.textContent = Math.max(this.stage, this.records.bestStage || 1);
    }

    _bindEvents() {
      const handleResize = () => {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
      };
      window.addEventListener('resize', handleResize);
      window.addEventListener('orientationchange', () => setTimeout(handleResize, 120));

      this.dom.startBtn.addEventListener('click', () => this.startNewRun());
      this.dom.retryBtn.addEventListener('click', () => this.startNewRun());
      this.dom.resumeBtn.addEventListener('click', () => this.resumeGame());
      this.dom.restartPauseBtn.addEventListener('click', () => this.startNewRun());
      [this.dom.muteBtn, this.dom.floatingMuteBtn].forEach((btn) => {
        if (!btn) return;
        btn.addEventListener('mousedown', (e) => e.stopPropagation());
        btn.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this._toggleMute();
        });
      });

      [this.dom.pauseHudBtn, this.dom.floatingPauseBtn].forEach((btn) => {
        if (!btn) return;
        btn.addEventListener('mousedown', (e) => e.stopPropagation());
        btn.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this.state === 'playing') this.pauseGame();
          else if (this.state === 'paused') this.resumeGame();
        });
      });

      // Fullscreen buttons (Floating top-right, Start screen, In-Game HUD, Pause menu)
      [this.dom.fullscreenBtn, this.dom.floatingFsBtn, this.dom.startFullscreenBtn, this.dom.pauseFullscreenBtn].forEach((btn) => {
        if (!btn) return;
        btn.addEventListener('mousedown', (e) => e.stopPropagation());
        btn.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this._toggleFullscreen();
        });
      });

      document.addEventListener('fullscreenchange', () => {
        this._syncFullscreenUI();
        handleResize();
      });
      document.addEventListener('webkitfullscreenchange', () => {
        this._syncFullscreenUI();
        handleResize();
      });

      if (this.dom.ultBtn) {
        this.dom.ultBtn.addEventListener('mousedown', (e) => e.stopPropagation());
        this.dom.ultBtn.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
        this.dom.ultBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this.state === 'playing' && !this.ult.active) {
            this._tryUltimate();
          }
        });
      }

      // Pointer Lock status
      document.addEventListener('pointerlockchange', () => {
        this.isPointerLocked = document.pointerLockElement === this.renderer.domElement;
        if (this.state === 'playing') {
          this.dom.lockHint.classList.toggle('hidden', this.isPointerLocked);
        }
      });

      // Mouse Look (supports BOTH Pointer Lock FPS & Drag fallback!)
      window.addEventListener('mousemove', (e) => {
        if (this.state !== 'playing' || this.ult.active) return;
        let dx = 0;
        let dy = 0;
        if (this.isPointerLocked) {
          dx = e.movementX || 0;
          dy = e.movementY || 0;
        } else if (this.isDragging) {
          dx = (e.clientX - this.lastMouseX) * 1.6;
          dy = (e.clientY - this.lastMouseY) * 1.6;
        }
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;

        if (dx !== 0 || dy !== 0) {
          const sens = 0.0024;
          this.yaw -= dx * sens;
          this.pitch = Math.max(-0.95, Math.min(0.95, this.pitch - dy * sens));
          this.saber.addMouseSway(dx, dy);
          this.claws.addMouseSway(dx, dy);
          this.launcher.addMouseSway(dx, dy);
        }
      });

      // Mouse Wheel Weapon Switching
      window.addEventListener('wheel', (e) => {
        if (this.state !== 'playing' || this.ult.active) return;
        const now = performance.now();
        if (now - this.lastWheelSwitchTime < 120) return;
        if (Math.abs(e.deltaY) < 4) return;
        this.lastWheelSwitchTime = now;
        const dir = e.deltaY > 0 ? 1 : -1;
        this.selectWeapon(this.activeWeaponIndex + dir, true);
      }, { passive: true });

      this.renderer.domElement.addEventListener('mousedown', (e) => {
        if (this.state !== 'playing' || this.ult.active || this.isTouchDevice) return;
        this.sound.init();
        if (!this.isPointerLocked && this.renderer.domElement.requestPointerLock) {
          try {
            Promise.resolve(this.renderer.domElement.requestPointerLock()).catch(() => {});
          } catch (err) {}
        }
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;

        if (e.button === 0) {
          this.mouseDownLeft = true;
          this.isDragging = true;
          this._tryPrimaryAttack();
        } else if (e.button === 2) {
          this._tryWeaponSkill();
        }
      });

      window.addEventListener('mouseup', (e) => {
        if (e.button === 0) {
          this.mouseDownLeft = false;
          this.isDragging = false;
        }
      });

      window.addEventListener('contextmenu', (e) => {
        if (this.state === 'playing') e.preventDefault();
      });

      // Keyboard Controls
      window.addEventListener('keydown', (e) => {
        const code = e.code;
        this.keys[code] = true;

        if (this.state === 'upgrade') {
          if (code === 'Digit1' && this.currentUpgradeChoices[0]) this._pickUpgrade(0);
          if (code === 'Digit2' && this.currentUpgradeChoices[1]) this._pickUpgrade(1);
          if (code === 'Digit3' && this.currentUpgradeChoices[2]) this._pickUpgrade(2);
          return;
        }

        if (code === 'Escape' || code === 'KeyP') {
          if (this.state === 'playing') {
            this.pauseGame();
          } else if (this.state === 'paused') {
            this.resumeGame();
          }
          return;
        }

        if (this.state !== 'playing' || this.ult.active) return;

        if (code === 'Space') {
          e.preventDefault();
          this._tryPrimaryAttack();
        } else if (code === 'KeyF') {
          this._tryWeaponSkill();
        } else if (code === 'KeyX') {
          this._tryUltimate();
        } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
          this._tryDash();
        } else if (code === 'KeyR') {
          this.targetTurnYawOffset += Math.PI;
        } else if (code === 'KeyC') {
          this.selectSaberColor(this.saber.presetIndex + 1);
        } else if (code === 'KeyM') {
          this._toggleMute();
        } else if (code === 'Digit1') {
          this.selectWeapon(0, true);
        } else if (code === 'Digit2') {
          this.selectWeapon(1, true);
        } else if (code === 'Digit3') {
          this.selectWeapon(2, true);
        } else if (code === 'Tab') {
          e.preventDefault();
          this.selectWeapon(this.activeWeaponIndex + 1, true);
        }
      });

      window.addEventListener('keyup', (e) => {
        this.keys[e.code] = false;
      });
    }

    _toggleMute() {
      const muted = this.sound.toggleMute();
      if (this.dom.muteBtn) this.dom.muteBtn.textContent = muted ? '🔇 음소거' : '🔊 사운드';
      if (this.dom.floatingMuteBtn) this.dom.floatingMuteBtn.textContent = muted ? '🔇' : '🔊';
    }

    _isFullscreen() {
      return !!(document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement);
    }

    _toggleFullscreen() {
      const doc = document;
      const el = doc.documentElement;
      try {
        if (this._isFullscreen()) {
          const exit = doc.exitFullscreen || doc.webkitExitFullscreen || doc.msExitFullscreen;
          if (exit) Promise.resolve(exit.call(doc)).catch(() => {});
        } else {
          const req = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
          if (req) {
            Promise.resolve(req.call(el)).catch(() => {
              if (this.state === 'playing') {
                this._showBanner('전체화면 안내', '브라우저 메뉴에서 전체화면 또는 홈 화면 추가를 이용하세요!', 2.4);
              }
            });
          } else {
            if (this.state === 'playing') {
              this._showBanner('전체화면 안내', 'iOS Safari는 공유 → "홈 화면에 추가"로 전체화면 플레이가 가능합니다!', 2.8);
            } else {
              alert('iOS Safari에서는 하단 공유 버튼 → "홈 화면에 추가"를 누르면 전체화면으로 플레이할 수 있습니다.');
            }
          }
        }
      } catch (e) {}
    }

    _syncFullscreenUI() {
      const active = this._isFullscreen();
      if (this.dom.fullscreenBtn) {
        this.dom.fullscreenBtn.textContent = active ? '⛶ 창모드' : '⛶ 전체화면';
      }
      if (this.dom.floatingFsBtn) {
        this.dom.floatingFsBtn.textContent = active ? '⛶ 창모드' : '⛶ 전체화면';
      }
      if (this.dom.startFullscreenBtn) {
        this.dom.startFullscreenBtn.textContent = active ? '⛶ 창모드' : '⛶ 전체화면';
      }
      if (this.dom.pauseFullscreenBtn) {
        this.dom.pauseFullscreenBtn.textContent = active ? '⛶ 전체화면 해제' : '⛶ 전체화면 전환';
      }
    }

    _enableTouchUI() {
      this.isTouchDevice = true;
      document.body.classList.add('is-touch');
      if (this.dom.touchControls) {
        this.dom.touchControls.classList.remove('hidden');
      }
      if (this.dom.lockHint) {
        this.dom.lockHint.classList.add('hidden');
      }
    }

    _bindTouchControls() {
      const canvas = this.renderer.domElement;

      // Auto-detect touch on hybrid devices on first touch
      window.addEventListener('touchstart', () => {
        if (!this.isTouchDevice) this._enableTouchUI();
      }, { passive: true, once: true });

      // 1. Floating Virtual Joystick (Touch anywhere inside left-bottom zone!)
      const joyZone = this.dom.touchJoyZone || this.dom.touchJoystick;
      const joy = this.dom.touchJoystick;
      const knob = this.dom.joyKnob;
      const maxRadius = 40;

      const updateJoyVisual = (dx, dy) => {
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(maxRadius, dist);
        const angle = Math.atan2(dy, dx);
        const kx = dist > 0.01 ? Math.cos(angle) * clamped : 0;
        const ky = dist > 0.01 ? Math.sin(angle) * clamped : 0;
        if (knob) knob.style.transform = `translate(${kx}px, ${ky}px)`;
        this.touchMoveX = kx / maxRadius;
        this.touchMoveY = -ky / maxRadius;
      };

      const resetJoy = () => {
        this.joyTouchId = null;
        this.touchMoveX = 0;
        this.touchMoveY = 0;
        if (knob) knob.style.transform = 'translate(0px, 0px)';
        if (joy) {
          joy.classList.remove('active');
          joy.style.left = '';
          joy.style.bottom = '';
        }
      };

      if (joyZone) {
        joyZone.addEventListener('touchstart', (e) => {
          if (this.state !== 'playing' || this.ult.active) return;
          e.preventDefault();
          e.stopPropagation();
          this.sound.init();
          if (this.joyTouchId === null && e.changedTouches.length > 0) {
            const t = e.changedTouches[0];
            this.joyTouchId = t.identifier;
            const zRect = joyZone.getBoundingClientRect();
            this.joyOriginX = t.clientX;
            this.joyOriginY = t.clientY;
            // Reposition floating joystick smoothly right under thumb!
            if (joy) {
              joy.classList.add('active');
              const relX = Math.max(58, Math.min(zRect.width - 58, t.clientX - zRect.left));
              const relBottom = Math.max(58, Math.min(zRect.height - 58, zRect.bottom - t.clientY));
              joy.style.left = `${relX - 59}px`;
              joy.style.bottom = `${relBottom - 59}px`;
            }
            updateJoyVisual(0, 0);
          }
        }, { passive: false });

        joyZone.addEventListener('touchmove', (e) => {
          if (this.joyTouchId === null) return;
          e.preventDefault();
          for (const t of e.changedTouches) {
            if (t.identifier === this.joyTouchId) {
              updateJoyVisual(t.clientX - this.joyOriginX, t.clientY - this.joyOriginY);
              break;
            }
          }
        }, { passive: false });

        const endJoy = (e) => {
          if (this.joyTouchId === null) return;
          for (const t of e.changedTouches) {
            if (t.identifier === this.joyTouchId) {
              resetJoy();
              break;
            }
          }
        };
        joyZone.addEventListener('touchend', endJoy, { passive: true });
        joyZone.addEventListener('touchcancel', endJoy, { passive: true });
      }

      // 2. Touch Drag on Canvas for 1st-Person Aiming (Right Thumb / Anywhere on Canvas)
      canvas.addEventListener('touchstart', (e) => {
        if (this.state !== 'playing' || this.ult.active) return;
        e.preventDefault();
        this.sound.init();
        if (this.lookTouchId === null && e.changedTouches.length > 0) {
          const t = e.changedTouches[0];
          this.lookTouchId = t.identifier;
          this.lookLastX = t.clientX;
          this.lookLastY = t.clientY;
        }
      }, { passive: false });

      canvas.addEventListener('touchmove', (e) => {
        if (this.state !== 'playing' || this.ult.active || this.lookTouchId === null) return;
        e.preventDefault();
        for (const t of e.changedTouches) {
          if (t.identifier === this.lookTouchId) {
            const dx = t.clientX - this.lookLastX;
            const dy = t.clientY - this.lookLastY;
            this.lookLastX = t.clientX;
            this.lookLastY = t.clientY;
            const sens = 0.0048;
            this.yaw -= dx * sens;
            this.pitch = Math.max(-0.95, Math.min(0.95, this.pitch - dy * sens));
            this.saber.addMouseSway(dx * 1.4, dy * 1.4);
            this.claws.addMouseSway(dx * 1.4, dy * 1.4);
            this.launcher.addMouseSway(dx * 1.4, dy * 1.4);
            break;
          }
        }
      }, { passive: false });

      const endLook = (e) => {
        if (this.lookTouchId === null) return;
        for (const t of e.changedTouches) {
          if (t.identifier === this.lookTouchId) {
            this.lookTouchId = null;
            break;
          }
        }
      };
      canvas.addEventListener('touchend', endLook, { passive: true });
      canvas.addEventListener('touchcancel', endLook, { passive: true });

      // 3. Touch Action Buttons (Attack with Drag-to-Aim!, Skill, Dash, 180 Turn)
      const atkBtn = this.dom.touchAttackBtn;
      if (atkBtn) {
        atkBtn.addEventListener('touchstart', (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (this.state !== 'playing' || this.ult.active) return;
          this.sound.init();
          this.touchAttackHeld = true;
          atkBtn.classList.add('pressed');
          if (this.atkTouchId === null && e.changedTouches.length > 0) {
            const t = e.changedTouches[0];
            this.atkTouchId = t.identifier;
            this.atkLastX = t.clientX;
            this.atkLastY = t.clientY;
          }
          this._tryPrimaryAttack();
        }, { passive: false });
        atkBtn.addEventListener('touchmove', (e) => {
          if (this.state !== 'playing' || this.ult.active || this.atkTouchId === null) return;
          e.preventDefault();
          for (const t of e.changedTouches) {
            if (t.identifier === this.atkTouchId) {
              const dx = t.clientX - this.atkLastX;
              const dy = t.clientY - this.atkLastY;
              this.atkLastX = t.clientX;
              this.atkLastY = t.clientY;
              const sens = 0.0052;
              this.yaw -= dx * sens;
              this.pitch = Math.max(-0.95, Math.min(0.95, this.pitch - dy * sens));
              this.saber.addMouseSway(dx * 1.3, dy * 1.3);
              this.claws.addMouseSway(dx * 1.3, dy * 1.3);
              this.launcher.addMouseSway(dx * 1.3, dy * 1.3);
              break;
            }
          }
        }, { passive: false });
        const endAtk = (e) => {
          e.preventDefault();
          for (const t of e.changedTouches) {
            if (t.identifier === this.atkTouchId) {
              this.atkTouchId = null;
              break;
            }
          }
          if (this.atkTouchId === null) {
            this.touchAttackHeld = false;
            atkBtn.classList.remove('pressed');
          }
        };
        atkBtn.addEventListener('touchend', endAtk, { passive: false });
        atkBtn.addEventListener('touchcancel', endAtk, { passive: false });
      }

      const bindTapBtn = (el, fn) => {
        if (!el) return;
        el.addEventListener('touchstart', (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (this.state !== 'playing' || this.ult.active) return;
          this.sound.init();
          el.classList.add('pressed');
          fn();
        }, { passive: false });
        const clear = () => el.classList.remove('pressed');
        el.addEventListener('touchend', clear, { passive: true });
        el.addEventListener('touchcancel', clear, { passive: true });
      };

      bindTapBtn(this.dom.touchSkillBtn, () => this._tryWeaponSkill());
      bindTapBtn(this.dom.touchDashBtn, () => this._tryDash());
      bindTapBtn(this.dom.touchTurnBtn, () => { this.targetTurnYawOffset += Math.PI; });
    }

    startNewRun() {
      this.sound.init();
      this.saber.ignite();
      this.saber.setUltPose('none');
      this.saber.clearWaves();
      this.launcher.clearProjectiles();
      this.zombies.clearAll();
      this._clearUltFX();
      this.ult.active = false;
      this.ult.phase = 'none';
      this.ult.cameraRoll = 0;
      this.camera.fov = 74;
      this.camera.rotation.z = 0;
      this.camera.updateProjectionMatrix();
      if (this.dom.ultCinematic) this.dom.ultCinematic.classList.remove('active');
      if (this.dom.ultFlash) this.dom.ultFlash.classList.remove('active');

      this.stats = this._createDefaultStats();
      this.saber.setBladeLengthScale(this.stats.bladeScale);
      this.claws.setBladeLengthScale(this.stats.bladeScale);
      this.stage = 1;
      this.score = 0;
      this.kills = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.comboTimer = 0;
      this.gateShieldCd = 0;
      this.gateWarningTimer = 0;
      this.dashTimer = 0;
      this.dashCdTimer = 0;
      this.lungeTimer = 0;
      this.targetTurnYawOffset = 0;

      // Place player in front of the Castle Gate looking straight down the corridor
      this.playerPos.set(0, window.GAME_CONFIG.PLAYER_EYE_Y, window.GAME_CONFIG.PLAYER_START_Z);
      this.yaw = 0;
      this.pitch = -0.03;
      this.keys = {};
      this.mouseDownLeft = false;
      this.touchAttackHeld = false;
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      this.joyTouchId = null;
      this.lookTouchId = null;
      if (this.dom.joyKnob) this.dom.joyKnob.style.transform = 'translate(0px, 0px)';

      // Switch UI overlays
      this.dom.startOverlay.classList.add('hidden');
      this.dom.upgradeOverlay.classList.add('hidden');
      this.dom.pauseOverlay.classList.add('hidden');
      this.dom.gameoverOverlay.classList.add('hidden');
      this.dom.hud.classList.remove('hidden');
      if (this.dom.floatingPauseBtn) this.dom.floatingPauseBtn.classList.remove('hidden');

      this.state = 'playing';
      this.activeWeaponIndex = -1; // Force equip trigger
      this.selectWeapon(this.startWeaponIndex, true);
      this._requestLock();
      this._startStage(1);
      this._updateHUD();
    }

    _requestLock() {
      if (this.isTouchDevice) {
        if (this.dom.lockHint) this.dom.lockHint.classList.add('hidden');
        return;
      }
      if (this.renderer.domElement.requestPointerLock) {
        try {
          Promise.resolve(this.renderer.domElement.requestPointerLock()).catch(() => {});
        } catch (e) {}
      }
      this.dom.lockHint.classList.toggle('hidden', this.isPointerLocked);
    }

    _exitLock() {
      if (document.pointerLockElement && document.exitPointerLock) {
        try {
          document.exitPointerLock();
        } catch (e) {}
      }
    }

    _resetTouchInputs() {
      this.mouseDownLeft = false;
      this.touchAttackHeld = false;
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      this.joyTouchId = null;
      this.lookTouchId = null;
      this.atkTouchId = null;
      if (this.dom.joyKnob) this.dom.joyKnob.style.transform = 'translate(0px, 0px)';
      if (this.dom.touchJoystick) {
        this.dom.touchJoystick.classList.remove('active');
        this.dom.touchJoystick.style.left = '';
        this.dom.touchJoystick.style.bottom = '';
      }
      if (this.dom.touchAttackBtn) this.dom.touchAttackBtn.classList.remove('pressed');
    }

    pauseGame() {
      this.state = 'paused';
      this.sound.setHumActive(false);
      this._resetTouchInputs();
      this._exitLock();
      this.dom.pauseOverlay.classList.remove('hidden');
      this.dom.lockHint.classList.add('hidden');
    }

    resumeGame() {
      this.state = 'playing';
      this.sound.setHumActive(this.getActiveWeaponDef().id === 'saber');
      this.dom.pauseOverlay.classList.add('hidden');
      this._requestLock();
    }

    _startStage(stageNum) {
      this.stage = stageNum;
      const themeName = this.world.applyStageTheme(stageNum);
      this.dom.stageNum.textContent = `STAGE ${stageNum}`;
      this.dom.stageTheme.textContent = themeName;
      this.dom.bestStageHud.textContent = Math.max(stageNum, this.records.bestStage || 1);

      // Build infinite procedural wave composition for this stage
      const isBossStage = stageNum % 5 === 0;
      const totalCount = Math.round(7 + stageNum * 2.8 + Math.floor(stageNum / 3) * 2);
      const queue = [];

      for (let i = 0; i < totalCount; i++) {
        const r = Math.random();
        if (stageNum === 1) {
          queue.push('walker');
        } else if (stageNum === 2) {
          queue.push(r < 0.34 ? 'runner' : 'walker');
        } else if (stageNum === 3) {
          queue.push(r < 0.22 ? 'brute' : r < 0.52 ? 'runner' : 'walker');
        } else {
          if (r < 0.16) queue.push('toxic');
          else if (r < 0.35) queue.push('brute');
          else if (r < 0.65) queue.push('runner');
          else queue.push('walker');
        }
      }

      if (isBossStage) {
        const bossCount = Math.min(3, Math.floor(stageNum / 5));
        for (let b = 0; b < bossCount; b++) {
          queue.splice(Math.floor(queue.length * 0.45), 0, 'boss');
        }
        this.sound.playBossRoar();
        this._showBanner(`STAGE ${stageNum} — BOSS`, `👑 성문 파괴자 출현! 성문을 사수하라!`, 3.0);
      } else {
        const subMsg = stageNum === 1
          ? '1·2·3 키로 광선검·클로·미사일을 전환해 성문을 지켜라!'
          : stageNum === 2
          ? '빠른 질주 좀비가 등장합니다!'
          : stageNum === 3
          ? '단단한 중갑 좀비가 몰려옵니다!'
          : stageNum === 4
          ? '맹독 좀비가 등장합니다!'
          : `끝없는 웨이브! ${themeName}의 공세를 막아내세요!`;
        this._showBanner(`STAGE ${stageNum}`, subMsg, 2.5);
      }

      this.spawnQueue = queue;
      this.spawnTimer = 0.7;
      this.stageClearDelay = 0;
      this._updateHUD();
    }

    _showBanner(title, sub, duration) {
      this.dom.bannerTitle.textContent = title;
      this.dom.bannerSub.textContent = sub;
      this.dom.banner.classList.remove('hidden');
      this.bannerTimer = duration || 2.2;
    }

    _pulseCrosshair() {
      this.dom.crosshair.classList.add('swinging');
      setTimeout(() => this.dom.crosshair.classList.remove('swinging'), 120);
    }

    _rollDamage(baseAmount) {
      const isCrit = Math.random() < this.stats.critChance;
      return Math.round(baseAmount * (isCrit ? 1.65 : 1.0));
    }

    _tryPrimaryAttack() {
      const def = this.getActiveWeaponDef();

      if (def.id === 'saber') {
        if (this.saber.startSwing(this.stats.swingSpeed, 'normal')) {
          this.sound.playSwing(this.saber.swingComboIndex);
          this._pulseCrosshair();
        }
      } else if (def.id === 'claws') {
        if (this.claws.startSwing(this.stats.swingSpeed, 'normal')) {
          this.sound.playClawSlash(this.claws.swingComboIndex);
          this._pulseCrosshair();
        }
      } else if (def.id === 'missile') {
        const dmg = Math.round(this.stats.damage * 1.95 * this.stats.missileDmgScale);
        const radius = 4.6 * this.stats.blastRadiusScale;
        if (this.launcher.firePrimary(this.stats.swingSpeed, dmg, radius)) {
          this.sound.playMissileLaunch(false);
          this._addShake(0.11, 0.032);
          this._pulseCrosshair();
        }
      }
    }

    _tryWeaponSkill() {
      const cost = this.getCurrentSkillCost();
      if (this.stats.energy < cost) return;
      const def = this.getActiveWeaponDef();

      if (def.id === 'saber') {
        if (this.saber.startSwing(this.stats.swingSpeed, 'wave')) {
          this.stats.energy -= cost;
          this.sound.playPlasmaWave();
          this._addShake(0.14, 0.04);

          const lookDir = new THREE.Vector3();
          this.camera.getWorldDirection(lookDir);
          const origin = this.playerPos.clone();
          origin.y = 1.15;
          origin.addScaledVector(new THREE.Vector3(lookDir.x, 0, lookDir.z).normalize(), 1.1);
          const waveDmg = Math.round(this.stats.damage * 1.45 * this.stats.skillPowerScale);
          this.saber.spawnPlasmaWave(origin, lookDir, waveDmg, this.stats.waveWidth);
        }
      } else if (def.id === 'claws') {
        if (this.claws.startSwing(this.stats.swingSpeed, 'crossrip')) {
          this.stats.energy -= cost;
          this.sound.playClawCrossRip();
          this._addShake(0.14, 0.045);

          // Short forward predatory lunge for Cross-Rip!
          this.lungeDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
          this.lungeTimer = 0.14;
          this.dom.dashFlash.classList.add('active');
          setTimeout(() => this.dom.dashFlash.classList.remove('active'), 140);
        }
      } else if (def.id === 'missile') {
        if (this.launcher.salvoQueue.length > 0) return;
        this.stats.energy -= cost;
        const salvoDmg = Math.round(this.stats.damage * 1.28 * this.stats.missileDmgScale * this.stats.skillPowerScale);
        const salvoRadius = 3.5 * this.stats.blastRadiusScale;
        this.launcher.startSalvo(this.stats.salvoCount, salvoDmg, salvoRadius, this.zombies.zombies, () => {
          this.sound.playMissileLaunch(true);
          this._addShake(0.08, 0.024);
          this._pulseCrosshair();
        });
      }
    }

    _tryDash() {
      if (this.dashCdTimer > 0 || this.dashTimer > 0) return;
      const moveInput = this._getMoveVector();
      if (moveInput.lengthSq() > 0.01) {
        this.dashDir.copy(moveInput).normalize();
      } else {
        this.dashDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
      }
      this.dashTimer = 0.16;
      this.dashCdTimer = this.stats.dashCooldown;
      this.sound.playDash();
      this.dom.dashFlash.classList.add('active');
      setTimeout(() => this.dom.dashFlash.classList.remove('active'), 160);
    }

    _getMoveVector() {
      let forward = this.touchMoveY;
      let right = this.touchMoveX;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) forward += 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) forward -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) right += 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) right -= 1;

      const vec = new THREE.Vector3();
      if (Math.abs(forward) > 0.05 || Math.abs(right) > 0.05) {
        const fx = -Math.sin(this.yaw);
        const fz = -Math.cos(this.yaw);
        const rx = Math.cos(this.yaw);
        const rz = -Math.sin(this.yaw);
        vec.set(fx * forward + rx * right, 0, fz * forward + rz * right);
        const len = vec.length();
        if (len > 1) vec.divideScalar(len);
      }
      return vec;
    }

    _performSaberHitCheck(swingType, comboIdx) {
      const lookDir = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
      const reach = this.stats.reach * (swingType === 'wave' ? 1.15 : comboIdx === 2 ? 1.12 : 1.0);
      const baseDmg = this.stats.damage * (comboIdx === 2 ? 1.25 : 1.0);
      const saberHex = this.saber.getPreset().hex;

      let hitAny = false;
      let killedAny = false;

      for (const z of this.zombies.zombies) {
        if (z.dead) continue;
        const dx = z.group.position.x - this.playerPos.x;
        const dz = z.group.position.z - this.playerPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > reach + z.hitRadius) continue;

        const dirToZ = dist > 0.001 ? new THREE.Vector3(dx / dist, 0, dz / dist) : lookDir;
        const dot = dirToZ.dot(lookDir);
        const minDot = dist < 1.55 ? -0.15 : 0.22;
        if (dot >= minDot) {
          hitAny = true;
          const dmg = this._rollDamage(baseDmg);
          const killed = this.zombies.damageZombie(z, dmg, lookDir, saberHex, (kz) => this._onZombieKilled(kz));
          if (killed) killedAny = true;
        }
      }

      if (hitAny) {
        this.sound.playSliceHit(killedAny);
        this._triggerHitMarker();
        this._addShake(killedAny ? 0.14 : 0.08, killedAny ? 0.055 : 0.028);
        this.hitStopTimer = killedAny ? 0.032 : 0.015;
      }
    }

    _performClawHitCheck(swingType, comboIdx, hitNum) {
      const lookDir = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
      const isCrossRip = swingType === 'crossrip';
      const reach = this.stats.reach * (isCrossRip ? 1.08 : 0.78);
      const baseDmg = isCrossRip
        ? this.stats.damage * 0.96 * this.stats.skillPowerScale
        : this.stats.damage * (comboIdx === 3 ? 0.92 : 0.66);
      const colorHex = this.saber.getPreset().hex;

      let hitAny = false;
      let killedAny = false;

      for (const z of this.zombies.zombies) {
        if (z.dead) continue;
        const dx = z.group.position.x - this.playerPos.x;
        const dz = z.group.position.z - this.playerPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > reach + z.hitRadius) continue;

        const dirToZ = dist > 0.001 ? new THREE.Vector3(dx / dist, 0, dz / dist) : lookDir;
        const dot = dirToZ.dot(lookDir);
        const minDot = isCrossRip ? 0.05 : dist < 1.5 ? -0.2 : 0.25;
        if (dot >= minDot) {
          hitAny = true;
          const dmg = this._rollDamage(baseDmg);
          const knock = lookDir.clone().multiplyScalar(isCrossRip ? 1.25 : 0.62);
          const killed = this.zombies.damageZombie(z, dmg, knock, colorHex, (kz) => this._onZombieKilled(kz));
          if (killed) killedAny = true;
          // Claws siphon extra energy on rapid hits!
          if (!isCrossRip) {
            this.stats.energy = Math.min(this.stats.maxEnergy, this.stats.energy + 3);
          }
        }
      }

      if (hitAny) {
        this.sound.playSliceHit(killedAny);
        this._triggerHitMarker();
        this._addShake(isCrossRip ? 0.12 : 0.05, isCrossRip ? 0.048 : 0.02);
        if (killedAny || (isCrossRip && hitNum === 2)) {
          this.hitStopTimer = 0.02;
        }
      }
    }

    _onMissileExplosion(blastPos, baseDamage, blastRadius, isBig, directHitZombie, colorHex) {
      this.sound.playExplosion(isBig);

      // Distance-scaled camera rumble from explosion
      const distToPlayer = this.playerPos.distanceTo(blastPos);
      const proximity = Math.max(0.25, 1 - distToPlayer / 45);
      this._addShake(isBig ? 0.24 : 0.14, (isBig ? 0.075 : 0.04) * proximity);

      let hitAny = false;
      for (const z of this.zombies.zombies) {
        if (z.dead) continue;
        const dx = z.group.position.x - blastPos.x;
        const dz = z.group.position.z - blastPos.z;
        const dist = Math.hypot(dx, dz);
        const effectiveR = blastRadius + z.hitRadius;

        if (dist <= effectiveR) {
          hitAny = true;
          const isDirect = directHitZombie && z.id === directHitZombie.id;
          const falloff = isDirect ? 1.15 : Math.max(0.55, 1 - (dist / effectiveR) * 0.45);
          const dmg = this._rollDamage(baseDamage * falloff);

          // Radial blast knockback biased away from the Castle Gate (-Z)
          const knockDir = new THREE.Vector3(dx, 0, dz);
          if (knockDir.lengthSq() < 0.01) knockDir.set(0, 0, -1);
          else knockDir.normalize();
          knockDir.z = Math.min(knockDir.z, -0.55);
          knockDir.normalize().multiplyScalar(isBig ? 1.45 : 1.0);

          this.zombies.damageZombie(z, dmg, knockDir, colorHex, (kz) => this._onZombieKilled(kz));
        }
      }

      if (hitAny) {
        this._triggerHitMarker();
      }
    }

    _onZombieKilled(zombie, fromUltimate) {
      this.kills += 1;
      this.combo += 1;
      this.comboTimer = 3.2;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;

      const comboMult = 1 + Math.min(2.5, (this.combo - 1) * 0.1);
      this.score += Math.round(zombie.score * comboMult);
      this.stats.energy = Math.min(this.stats.maxEnergy, this.stats.energy + this.stats.killEnergy);

      if (!fromUltimate) {
        const gain = zombie.isBoss ? 30 : zombie.type === 'brute' ? 16 : 11;
        this.stats.ultCharge = Math.min(100, this.stats.ultCharge + gain);
      }

      if (this.stats.killGateRepair > 0) {
        this.stats.gateHp = Math.min(this.stats.gateMaxHp, this.stats.gateHp + this.stats.killGateRepair);
      }

      // Toxic zombie death explosion knocks back & damages nearby zombies!
      if (zombie.type === 'toxic' && !fromUltimate) {
        const origin = zombie.group.position;
        for (const other of this.zombies.zombies) {
          if (other.dead || other.id === zombie.id) continue;
          const d = other.group.position.distanceTo(origin);
          if (d < 4.0) {
            const away = other.group.position.clone().sub(origin).normalize();
            away.z = -Math.abs(away.z) - 0.5;
            this.zombies.damageZombie(other, 24, away, 0xa3ff12, (kz) => this._onZombieKilled(kz));
          }
        }
      }
    }

    // =========================================================================
    // ULTIMATE IAIDO FINISHER: 천섬 발도 (Auto-Slash All -> Return -> Sheathe -> Kill All!)
    // =========================================================================
    _tryUltimate() {
      if (this.ult.active || this.stats.ultCharge < 100) return;

      const alive = this.zombies.zombies.filter((z) => !z.dead);
      if (alive.length === 0) {
        this._showBanner('필살기 대기', '베어낼 좀비가 등장하면 [X]키를 누르세요!', 1.4);
        return;
      }

      // Sort all alive zombies from closest to player down the corridor for a flowing slash chain
      const px = this.playerPos.x;
      const pz = this.playerPos.z;
      alive.sort((a, b) => {
        const da = Math.hypot(a.group.position.x - px, a.group.position.z - pz);
        const db = Math.hypot(b.group.position.x - px, b.group.position.z - pz);
        return da - db;
      });

      // Compute average position of zombies so when returning to origin, player faces all frozen victims!
      let avgX = 0;
      let avgZ = 0;
      for (const z of alive) {
        avgX += z.group.position.x;
        avgZ += z.group.position.z;
      }
      avgX /= alive.length;
      avgZ /= alive.length;
      const dx = avgX - this.playerPos.x;
      const dz = avgZ - this.playerPos.z;
      const watchYaw = Math.hypot(dx, dz) > 0.4 ? Math.atan2(-dx, -dz) : 0;

      this.stats.ultCharge = 0;
      this._resetTouchInputs();
      this.dashTimer = 0;
      this.lungeTimer = 0;
      this.targetTurnYawOffset = 0;

      this.ult = {
        active: true,
        phase: 'startup',
        timer: 0,
        targets: alive,
        currentTargetIdx: 0,
        stepDuration: Math.max(0.068, Math.min(0.135, 1.45 / Math.max(1, alive.length))),
        stepTimer: 0,
        fromPos: this.playerPos.clone(),
        toPos: this.playerPos.clone(),
        originPos: this.playerPos.clone(),
        watchYaw,
        prevWeaponIndex: this.activeWeaponIndex,
        cameraRoll: 0,
        slideSoundPlayed: false,
        detonated: false,
        killCount: alive.length
      };

      // Force-equip Lightsaber for Iaido draw & sheathe sequence
      this.saber.setVisible(true);
      this.claws.setVisible(false);
      this.launcher.setVisible(false);
      this.sound.setHumActive(false);
      this.saber.setUltPose('startup', 0);

      this.sound.playUltStart();
      if (this.dom.ultCinematic) this.dom.ultCinematic.classList.add('active');
      this._showBanner('⚡ 천섬 발도 — 일도양단', `${alive.length}마리 일섬 개시!`, 1.5);
    }

    _spawnUltDashTrail(startPos, endPos) {
      const hex = this.saber.getPreset().hex;
      const vec = endPos.clone().sub(startPos);
      const len = vec.length();
      if (len < 0.1) return;

      const mid = startPos.clone().add(endPos).multiplyScalar(0.5);
      const geo = new THREE.CylinderGeometry(0.055, 0.055, len, 6);
      const mat = new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const beam = new THREE.Mesh(geo, mat);
      beam.position.copy(mid);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vec.clone().normalize());
      this.scene.add(beam);
      this.ultMeshes.push({ mesh: beam, kind: 'trail' });
    }

    _spawnZombieCutMark(zombie, sideIndex) {
      const hex = this.saber.getPreset().hex;
      const pos = zombie.group.position.clone();
      const s = zombie.scale;
      pos.y += 1.15 * s;

      const group = new THREE.Group();
      group.position.copy(pos);

      // Diagonal glowing plasma cut line frozen right across the zombie's torso!
      const cutW = 2.0 * s;
      const coreGeo = new THREE.PlaneGeometry(cutW, 0.065 * s);
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const outerGeo = new THREE.PlaneGeometry(cutW * 1.18, 0.22 * s);
      const outerMat = new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });

      const core = new THREE.Mesh(coreGeo, coreMat);
      const outer = new THREE.Mesh(outerGeo, outerMat);
      const angle = (sideIndex % 2 === 0 ? 0.55 : -0.55);
      core.rotation.z = angle;
      outer.rotation.z = angle;

      // Also add crossed back-face plane so it looks sharp from any angle down the corridor
      const core2 = core.clone();
      core2.rotation.y = Math.PI / 2;
      const outer2 = outer.clone();
      outer2.rotation.y = Math.PI / 2;

      group.add(core, outer, core2, outer2);
      this.scene.add(group);
      this.ultMeshes.push({ mesh: group, kind: 'cutmark' });
    }

    _clearUltFX(onlyKind) {
      for (let i = this.ultMeshes.length - 1; i >= 0; i--) {
        const entry = this.ultMeshes[i];
        if (onlyKind && entry.kind !== onlyKind) continue;
        this.scene.remove(entry.mesh);
        entry.mesh.traverse((obj) => {
          if (obj.geometry) obj.geometry.dispose();
          if (obj.material) obj.material.dispose();
        });
        this.ultMeshes.splice(i, 1);
      }
    }

    _startUltHop(idx) {
      const cfg = window.GAME_CONFIG;
      const u = this.ult;
      const target = u.targets[idx];
      if (!target || target.dead) return;

      u.fromPos.copy(this.playerPos);
      const side = idx % 2 === 0 ? 1 : -1;
      const zPos = target.group.position;

      // Position camera cleanly alongside/slightly past the target zombie
      const tx = Math.max(-cfg.PLAYER_BOUNDS_X, Math.min(cfg.PLAYER_BOUNDS_X, zPos.x + side * (1.35 + target.hitRadius * 0.4)));
      const tz = Math.max(cfg.PLAYER_MIN_Z, Math.min(cfg.PLAYER_MAX_Z, zPos.z + (idx === 0 ? 1.5 : 0.7)));
      u.toPos.set(tx, cfg.PLAYER_EYE_Y, tz);

      // Aim camera straight across the slashed zombie
      const lookDx = zPos.x - tx;
      const lookDz = zPos.z - tz;
      this.yaw = Math.atan2(-lookDx, -lookDz);
      this.pitch = -0.06;
      u.cameraRoll = side * 0.14;

      // Visual trail, frozen cut mark on zombie, slash arc & audio!
      const trailStart = u.fromPos.clone();
      trailStart.y = 1.25;
      const trailEnd = u.toPos.clone();
      trailEnd.y = 1.25;
      this._spawnUltDashTrail(trailStart, trailEnd);
      this._spawnZombieCutMark(target, idx);
      this.zombies.spawnSparks(new THREE.Vector3(zPos.x, 1.15 * target.scale, zPos.z), this.saber.getPreset().hex, 12);
      this.saber.spawnUltSlashArc(idx);
      this.sound.playUltSlash(idx);
      this._addShake(0.06, 0.028);
    }

    _updateUltimate(dt) {
      const u = this.ult;
      u.timer += dt;

      if (u.phase === 'startup') {
        const dur = 0.34;
        const p = Math.min(1, u.timer / dur);
        this.camera.fov = THREE.MathUtils.lerp(74, 64, p);
        this.camera.updateProjectionMatrix();
        this.saber.setUltPose('startup', p);

        if (u.timer >= dur) {
          u.phase = 'slashing';
          u.timer = 0;
          u.currentTargetIdx = 0;
          u.stepTimer = 0;
          this._startUltHop(0);
        }
      } else if (u.phase === 'slashing') {
        u.stepTimer += dt;
        const p = Math.min(1, u.stepTimer / u.stepDuration);
        const ease = 1 - Math.pow(1 - p, 2);

        this.playerPos.lerpVectors(u.fromPos, u.toPos, ease);
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 85, Math.min(1, dt * 16));
        this.camera.updateProjectionMatrix();
        this.saber.setUltPose('slash', p, u.currentTargetIdx);

        if (u.stepTimer >= u.stepDuration) {
          u.currentTargetIdx += 1;
          if (u.currentTargetIdx < u.targets.length) {
            u.stepTimer = 0;
            this._startUltHop(u.currentTargetIdx);
          } else {
            // Finished slashing EVERY zombie -> Dash back to original position!
            u.phase = 'returning';
            u.timer = 0;
            u.fromPos.copy(this.playerPos);
            u.toPos.copy(u.originPos);
            const tA = u.fromPos.clone(); tA.y = 1.25;
            const tB = u.toPos.clone(); tB.y = 1.25;
            this._spawnUltDashTrail(tA, tB);
            this.sound.playUltReturn();
          }
        }
      } else if (u.phase === 'returning') {
        const dur = 0.34;
        const p = Math.min(1, u.timer / dur);
        const ease = 1 - Math.pow(1 - p, 3);

        this.playerPos.lerpVectors(u.fromPos, u.toPos, ease);
        // Smooth shortest-angle yaw rotation to face all frozen zombies!
        let diff = u.watchYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * 15);
        this.pitch = THREE.MathUtils.lerp(this.pitch, -0.04, Math.min(1, dt * 14));
        u.cameraRoll = THREE.MathUtils.lerp(u.cameraRoll, 0, Math.min(1, dt * 14));
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 72, Math.min(1, dt * 12));
        this.camera.updateProjectionMatrix();
        this.saber.setUltPose('return', p);

        if (u.timer >= dur) {
          this.playerPos.copy(u.originPos);
          this.yaw = u.watchYaw;
          this.pitch = -0.04;
          u.cameraRoll = 0;
          u.phase = 'sheathing';
          u.timer = 0;
        }
      } else if (u.phase === 'sheathing') {
        const dur = 0.92;
        const p = Math.min(1, u.timer / dur);
        if (!u.slideSoundPlayed) {
          u.slideSoundPlayed = true;
          this.sound.playUltSheatheSlide();
        }
        this.saber.setUltPose('sheathe', p);

        // THE MOMENT THE BLADE CLICKS INTO THE SCABBARD -> EVERY ZOMBIE DIES AT ONCE!
        if (p >= 0.72 && !u.detonated) {
          u.detonated = true;
          this.sound.playUltSheatheClick();
          this.sound.playUltDetonate();
          this._addShake(0.32, 0.085);
          this._triggerHitMarker();

          if (this.dom.ultFlash) {
            this.dom.ultFlash.classList.add('active');
            setTimeout(() => this.dom.ultFlash.classList.remove('active'), 180);
          }

          // Remove frozen cut lines and simultaneously execute EVERY marked zombie!
          this._clearUltFX('cutmark');
          const hex = this.saber.getPreset().hex;
          let executed = 0;
          for (const z of u.targets) {
            if (z.dead) continue;
            executed += 1;
            const knock = new THREE.Vector3((Math.random() - 0.5) * 1.4, 0, -1.2).normalize();
            this.zombies.damageZombie(z, z.maxHp + 9999, knock, hex, (kz) => this._onZombieKilled(kz, true));
          }
          this._showBanner('⚔️ 일도양단!', `${executed}마리 동시 섬멸!`, 1.7);
        }

        if (u.timer >= dur) {
          u.phase = 'outro';
          u.timer = 0;
        }
      } else if (u.phase === 'outro') {
        const dur = 0.38;
        const p = Math.min(1, u.timer / dur);
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 74, Math.min(1, dt * 12));
        this.camera.updateProjectionMatrix();
        this.saber.setUltPose('outro', p);

        // Fade out glowing dash trails
        for (const entry of this.ultMeshes) {
          if (entry.mesh.material) {
            entry.mesh.material.opacity = Math.max(0, (1 - p) * 0.8);
          }
        }

        if (u.timer >= dur) {
          this._clearUltFX();
          this.saber.setUltPose('none');
          this.camera.fov = 74;
          this.camera.rotation.z = 0;
          this.camera.updateProjectionMatrix();
          if (this.dom.ultCinematic) this.dom.ultCinematic.classList.remove('active');

          u.active = false;
          u.phase = 'none';
          // Restore whatever weapon player had equipped before casting Ultimate!
          this.activeWeaponIndex = -1;
          this.selectWeapon(u.prevWeaponIndex, false);
        }
      }
    }

    _onGateAttacked(zombie) {
      if (this.state !== 'playing') return;

      const reducedDmg = Math.max(1, Math.round(zombie.damage * (1 - this.stats.gateDamageReduction)));
      this.stats.gateHp = Math.max(0, this.stats.gateHp - reducedDmg);
      this.sound.playGateHit();
      this._addShake(0.22, 0.075);
      this.gateWarningTimer = 1.65;
      this.dom.alertVignette.classList.add('active');
      setTimeout(() => this.dom.alertVignette.classList.remove('active'), 220);

      this.world.triggerGateHit(this.stats.gateHp / this.stats.gateMaxHp);

      if (this.stats.gateShieldLevel > 0 && this.gateShieldCd <= 0) {
        this.gateShieldCd = Math.max(2.2, 5.5 - this.stats.gateShieldLevel * 0.9);
        this.world.triggerGateShockwave();
        this.zombies.knockbackNearGate(6.5, 11 + this.stats.gateShieldLevel * 3.5);
      }

      if (this.stats.gateHp <= 0) {
        this._triggerGameOver();
      }
    }

    _triggerStageClear() {
      this.state = 'upgrade';
      this.sound.setHumActive(false);
      this._exitLock();
      this.sound.playStageClear();
      this.saber.clearWaves();
      this.launcher.clearProjectiles();
      this._resetTouchInputs();

      // Auto-repair 15% of castle gate durability on stage clear
      this.stats.gateHp = Math.min(this.stats.gateMaxHp, this.stats.gateHp + Math.round(this.stats.gateMaxHp * 0.15));

      if (this.stage > this.records.bestStage) {
        this.records.bestStage = this.stage;
        this._saveRecords();
      }

      const pool = [...UPGRADE_POOL];
      const choices = [];
      for (let i = 0; i < 3 && pool.length > 0; i++) {
        const idx = Math.floor(Math.random() * pool.length);
        choices.push(pool.splice(idx, 1)[0]);
      }
      this.currentUpgradeChoices = choices;

      this.dom.upgradeHeading.textContent = `STAGE ${this.stage} 방어 성공!`;
      this.dom.upgradeCards.innerHTML = '';

      choices.forEach((upg, idx) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'upgrade-card';
        card.innerHTML = `
          <kbd class="upg-hotkey">${idx + 1}</kbd>
          <div class="upg-icon">${upg.icon}</div>
          <div class="upg-title">${upg.title}</div>
          <div class="upg-desc">${upg.desc}</div>
          <div class="upg-tag">${upg.tag}</div>
        `;
        card.addEventListener('click', () => this._pickUpgrade(idx));
        this.dom.upgradeCards.appendChild(card);
      });

      this.dom.upgradeOverlay.classList.remove('hidden');
    }

    _pickUpgrade(idx) {
      const upg = this.currentUpgradeChoices[idx];
      if (!upg) return;
      upg.apply(this.stats, this);
      this.sound.playUpgradePick();
      this.dom.upgradeOverlay.classList.add('hidden');
      this.state = 'playing';
      // Refresh skill cost label in case skillCostDiscount changed
      this.selectWeapon(this.activeWeaponIndex, false);
      this.sound.setHumActive(this.getActiveWeaponDef().id === 'saber');
      this._requestLock();
      this._startStage(this.stage + 1);
    }

    _triggerGameOver() {
      this.state = 'gameover';
      this._exitLock();
      this.sound.stopHum();
      this._resetTouchInputs();

      let isNewRecord = false;
      if (this.stage > this.records.bestStage) {
        this.records.bestStage = this.stage;
        isNewRecord = true;
      }
      if (this.score > this.records.bestScore) {
        this.records.bestScore = this.score;
        isNewRecord = true;
      }
      if (isNewRecord) this._saveRecords();
      this._updateRecordsUI();

      this.dom.finalStage.textContent = `STAGE ${this.stage}`;
      this.dom.finalKills.textContent = `${this.kills}마리`;
      this.dom.finalCombo.textContent = `${this.maxCombo} COMBO`;
      this.dom.finalScore.textContent = this.score.toLocaleString();
      this.dom.newRecordTag.classList.toggle('hidden', !isNewRecord);
      this.dom.gameoverOverlay.classList.remove('hidden');
    }

    _triggerHitMarker() {
      this.hitMarkerTimer = 0.13;
      this.dom.hitMarker.classList.add('show');
    }

    _addShake(duration, intensity) {
      this.shakeTime = Math.max(this.shakeTime, duration);
      this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    }

    _syncCamera(dt) {
      let sx = 0;
      let sy = 0;
      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - dt);
        sx = (Math.random() - 0.5) * 2 * this.shakeIntensity;
        sy = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      }
      this.camera.position.set(this.playerPos.x + sx, this.playerPos.y + sy, this.playerPos.z);
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
      this.camera.rotation.z = this.ult.active ? this.ult.cameraRoll : 0;
    }

    _updateHUD() {
      const s = this.stats;
      const gatePct = Math.max(0, Math.min(100, (s.gateHp / s.gateMaxHp) * 100));
      this.dom.gateHpText.textContent = `${Math.ceil(s.gateHp)} / ${s.gateMaxHp}`;
      this.dom.gateHpFill.style.width = `${gatePct}%`;
      this.dom.gateHpFill.classList.toggle('warn', gatePct <= 60 && gatePct > 30);
      this.dom.gateHpFill.classList.toggle('danger', gatePct <= 30);

      const remaining = this.spawnQueue.length + this.zombies.zombies.length;
      this.dom.zombiesLeft.textContent = remaining;
      this.dom.scoreVal.textContent = this.score.toLocaleString();
      this.dom.killsVal.textContent = this.kills;

      const energyPct = Math.round((s.energy / s.maxEnergy) * 100);
      this.dom.energyText.textContent = `${energyPct}%`;
      this.dom.energyFill.style.width = `${energyPct}%`;
      const canUseSkill = s.energy >= this.getCurrentSkillCost();
      this.dom.energyFill.classList.toggle('low', !canUseSkill);
      if (this.dom.touchSkillBtn) {
        this.dom.touchSkillBtn.style.opacity = canUseSkill ? '1' : '0.52';
      }
      if (this.dom.touchSkillFill) {
        this.dom.touchSkillFill.style.height = `${energyPct}%`;
      }
      if (this.dom.touchSkillLabel) {
        this.dom.touchSkillLabel.textContent = canUseSkill ? '스킬' : `${energyPct}%`;
      }
      if (this.dom.touchDashBtn) {
        this.dom.touchDashBtn.style.opacity = this.dashCdTimer <= 0 ? '1' : '0.52';
      }
      if (this.dom.touchDashLabel) {
        this.dom.touchDashLabel.textContent = this.dashCdTimer <= 0 ? '💨 대시' : `${this.dashCdTimer.toFixed(1)}초`;
      }

      if (this.dom.ultFill && this.dom.ultText) {
        const ultPct = Math.floor(Math.min(100, s.ultCharge));
        const ultReady = ultPct >= 100 && !this.ult.active;
        this.dom.ultFill.style.width = `${ultPct}%`;
        this.dom.ultFill.classList.toggle('ready', ultReady);
        this.dom.ultText.textContent = this.ult.active ? '발동 중!' : ultReady ? '준비 완료! [X]' : `${ultPct}%`;
        if (this.dom.ultCardRow) this.dom.ultCardRow.classList.toggle('ready', ultReady);

        if (this.dom.ultBtn) {
          this.dom.ultBtn.classList.toggle('ready', ultReady);
          this.dom.ultBtn.disabled = !ultReady;
        }
        if (this.dom.ultBtnFill) {
          this.dom.ultBtnFill.style.width = `${ultPct}%`;
        }
        if (this.dom.ultBtnStatus) {
          this.dom.ultBtnStatus.textContent = this.ult.active
            ? '천섬 발동 중!'
            : ultReady
            ? '발동! (클릭/X)'
            : `충전 ${ultPct}%`;
        }
      }

      if (this.dashCdTimer <= 0) {
        this.dom.dashStatus.textContent = '준비됨';
        this.dom.dashStatus.classList.remove('cooling');
      } else {
        this.dom.dashStatus.textContent = `${this.dashCdTimer.toFixed(1)}초`;
        this.dom.dashStatus.classList.add('cooling');
      }

      if (this.combo >= 2 && this.comboTimer > 0) {
        this.dom.comboBox.classList.remove('hidden');
        this.dom.comboCount.textContent = this.combo;
      } else {
        this.dom.comboBox.classList.add('hidden');
      }

      const activeBoss = this.zombies.zombies.find((z) => z.isBoss && !z.dead);
      if (activeBoss) {
        this.dom.bossBarWrap.classList.remove('hidden');
        this.dom.bossName.textContent = `STAGE ${this.stage} ${activeBoss.name}`;
        this.dom.bossHpFill.style.width = `${Math.max(0, (activeBoss.hp / activeBoss.maxHp) * 100)}%`;
      } else {
        this.dom.bossBarWrap.classList.add('hidden');
      }

      this.dom.gateWarning.classList.toggle('hidden', this.gateWarningTimer <= 0);
    }

    _drawRadar() {
      const ctx = this.radarCtx;
      const w = this.dom.radarCanvas.width;
      const h = this.dom.radarCanvas.height;
      const cfg = window.GAME_CONFIG;

      ctx.clearRect(0, 0, w, h);

      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w / 2, 12);
      ctx.lineTo(w / 2, h - 12);
      ctx.stroke();

      ctx.fillStyle = 'rgba(168, 85, 247, 0.75)';
      ctx.fillRect(8, 5, w - 16, 4);

      const gateDanger = this.gateWarningTimer > 0;
      ctx.fillStyle = gateDanger ? '#f43f5e' : '#38bdf8';
      ctx.fillRect(6, h - 10, w - 12, 6);

      const mapX = (x) => ((x + cfg.CORRIDOR_HALF_W) / cfg.CORRIDOR_WIDTH) * (w - 16) + 8;
      const mapZ = (z) => ((z - cfg.SPAWN_Z) / (cfg.GATE_Z - cfg.SPAWN_Z)) * (h - 24) + 12;

      for (const z of this.zombies.zombies) {
        if (z.dead) continue;
        const zx = mapX(z.group.position.x);
        const zy = mapZ(z.group.position.z);
        ctx.beginPath();
        const r = z.isBoss ? 6 : z.type === 'brute' ? 4.5 : 3.4;
        ctx.arc(zx, zy, r, 0, Math.PI * 2);
        ctx.fillStyle = z.isBoss
          ? '#ff1e56'
          : z.type === 'runner'
          ? '#fb7185'
          : z.type === 'brute'
          ? '#fb923c'
          : z.type === 'toxic'
          ? '#a3ff12'
          : '#4ade80';
        ctx.fill();
      }

      // Draw Plasma Waves
      ctx.strokeStyle = this.saber.getPreset().css;
      ctx.lineWidth = 2.5;
      for (const wave of this.saber.waves) {
        const wx = mapX(wave.group.position.x);
        const wy = mapZ(wave.group.position.z);
        ctx.beginPath();
        ctx.moveTo(wx - 8, wy);
        ctx.lineTo(wx + 8, wy);
        ctx.stroke();
      }

      // Draw Flying Missiles on Radar!
      for (const m of this.launcher.missiles) {
        const mx = mapX(m.group.position.x);
        const my = mapZ(m.group.position.z);
        ctx.beginPath();
        ctx.arc(mx, my, m.isSalvo ? 2.4 : 3.2, 0, Math.PI * 2);
        ctx.fillStyle = m.isSalvo ? this.saber.getPreset().css : '#fb923c';
        ctx.fill();
      }

      // Draw Player
      const px = mapX(this.playerPos.x);
      const py = mapZ(this.playerPos.z);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-this.yaw);
      ctx.fillStyle = this.saber.getPreset().css;
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(5, 5);
      ctx.lineTo(0, 2);
      ctx.lineTo(-5, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    _loop(now) {
      requestAnimationFrame((t) => this._loop(t));
      const rawDt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
      this.lastFrameTime = now;
      this.clockTime += rawDt;

      if (this.state !== 'playing') {
        this.world.update(rawDt, this.clockTime, this.stats.gateHp / this.stats.gateMaxHp);
        if (this.state === 'title') {
          this.camera.position.set(
            Math.sin(this.clockTime * 0.35) * 1.2,
            2.1 + Math.sin(this.clockTime * 0.7) * 0.12,
            7.2
          );
          this.camera.rotation.set(-0.05, Math.sin(this.clockTime * 0.25) * 0.08, 0);
        }
        this.renderer.render(this.scene, this.camera);
        return;
      }

      // Ultimate Iaido Finisher Cinematic Loop!
      if (this.ult.active) {
        this._updateUltimate(rawDt);
        if (this.hitMarkerTimer > 0) {
          this.hitMarkerTimer -= rawDt;
          if (this.hitMarkerTimer <= 0) this.dom.hitMarker.classList.remove('show');
        }
        if (this.bannerTimer > 0) {
          this.bannerTimer -= rawDt;
          if (this.bannerTimer <= 0) this.dom.banner.classList.add('hidden');
        }
        this._syncCamera(rawDt);
        this.saber.update(rawDt, this.clockTime, false);
        // Freeze live zombies in time while still animating sparks & sliced death debris!
        this.zombies.update(rawDt, this.playerPos, this.camera.position, null, true);
        this.world.update(rawDt * 0.25, this.clockTime, this.stats.gateHp / this.stats.gateMaxHp);
        this._updateHUD();
        this._drawRadar();
        this.renderer.render(this.scene, this.camera);
        return;
      }

      let dt = rawDt;
      if (this.hitStopTimer > 0) {
        this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
        dt = rawDt * 0.18;
      }

      if (this.keys['KeyQ']) this.yaw += 2.4 * dt;
      if (this.keys['KeyE']) this.yaw -= 2.4 * dt;
      if (this.targetTurnYawOffset > 0.001) {
        const step = Math.min(this.targetTurnYawOffset, dt * 15);
        this.yaw += step;
        this.targetTurnYawOffset -= step;
      }

      // Player Movement along the straight corridor
      const cfg = window.GAME_CONFIG;
      let isMoving = false;
      if (this.dashTimer > 0) {
        this.dashTimer = Math.max(0, this.dashTimer - dt);
        this.playerPos.addScaledVector(this.dashDir, 26 * dt);
        isMoving = true;
      } else if (this.lungeTimer > 0) {
        this.lungeTimer = Math.max(0, this.lungeTimer - dt);
        this.playerPos.addScaledVector(this.lungeDir, 17 * dt);
        isMoving = true;
      } else {
        const moveVec = this._getMoveVector();
        if (moveVec.lengthSq() > 0.001) {
          this.playerPos.addScaledVector(moveVec, this.stats.moveSpeed * dt);
          isMoving = true;
        }
      }

      this.playerPos.x = Math.max(-cfg.PLAYER_BOUNDS_X, Math.min(cfg.PLAYER_BOUNDS_X, this.playerPos.x));
      this.playerPos.z = Math.max(cfg.PLAYER_MIN_Z, Math.min(cfg.PLAYER_MAX_Z, this.playerPos.z));

      // Continuous primary attack while holding Left Click or Touch Attack button
      if (this.mouseDownLeft || this.touchAttackHeld) {
        const def = this.getActiveWeaponDef();
        if (def.id === 'saber' && !this.saber.isSwinging) {
          this._tryPrimaryAttack();
        } else if (def.id === 'claws' && !this.claws.isSwinging) {
          this._tryPrimaryAttack();
        } else if (def.id === 'missile' && this.launcher.canFirePrimary()) {
          this._tryPrimaryAttack();
        }
      }

      // Timers & Resource Regeneration
      if (this.dashCdTimer > 0) this.dashCdTimer = Math.max(0, this.dashCdTimer - dt);
      if (this.gateShieldCd > 0) this.gateShieldCd = Math.max(0, this.gateShieldCd - dt);
      if (this.gateWarningTimer > 0) this.gateWarningTimer = Math.max(0, this.gateWarningTimer - dt);
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.combo = 0;
      }
      if (this.hitMarkerTimer > 0) {
        this.hitMarkerTimer -= rawDt;
        if (this.hitMarkerTimer <= 0) this.dom.hitMarker.classList.remove('show');
      }
      if (this.bannerTimer > 0) {
        this.bannerTimer -= rawDt;
        if (this.bannerTimer <= 0) this.dom.banner.classList.add('hidden');
      }

      this.stats.energy = Math.min(this.stats.maxEnergy, this.stats.energy + this.stats.energyRegen * dt);
      if (this.zombies.zombies.length > 0) {
        this.stats.ultCharge = Math.min(100, this.stats.ultCharge + 1.2 * dt);
      }

      // Infinite Wave Spawner
      if (this.spawnQueue.length > 0) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          const nextType = this.spawnQueue.shift();
          this.zombies.spawn(nextType, this.stage);
          const baseInterval = Math.max(0.42, 1.55 - this.stage * 0.085);
          this.spawnTimer = baseInterval * (0.75 + Math.random() * 0.5);
        }
      } else if (this.zombies.zombies.length === 0) {
        this.stageClearDelay += dt;
        if (this.stageClearDelay >= 0.85) {
          this._triggerStageClear();
          return;
        }
      }

      // Update Camera, All 3 Weapons (world projectiles keep flying across switches!), Zombies & World
      this._syncCamera(rawDt);
      this.saber.update(dt, this.clockTime, isMoving, (type, comboIdx) => {
        this._performSaberHitCheck(type, comboIdx);
      });
      this.claws.update(dt, this.clockTime, isMoving, (type, comboIdx, hitNum) => {
        this._performClawHitCheck(type, comboIdx, hitNum);
      });
      this.launcher.update(dt, this.clockTime, isMoving);

      this.saber.updateWaves(dt, this.zombies, (z, dmg, dir) => {
        const rolled = this._rollDamage(dmg);
        const killed = this.zombies.damageZombie(z, rolled, dir, this.saber.getPreset().hex, (kz) => this._onZombieKilled(kz));
        this.sound.playSliceHit(killed);
        this._triggerHitMarker();
      });
      this.launcher.updateProjectiles(dt, this.zombies, (blastPos, dmg, radius, isBig, directZ, colorHex) => {
        this._onMissileExplosion(blastPos, dmg, radius, isBig, directZ, colorHex);
      });

      this.zombies.update(dt, this.playerPos, this.camera.position, (z) => this._onGateAttacked(z));
      this.world.update(dt, this.clockTime, this.stats.gateHp / this.stats.gateMaxHp);

      this._updateHUD();
      this._drawRadar();
      this.renderer.render(this.scene, this.camera);
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.saberGateGame = new SaberGateGame();
  });
})();
