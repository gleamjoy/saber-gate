// js/audio.js - Procedural Web Audio API Lightsaber & Combat Synthesizer (Zero External Assets)
(function () {
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.humGain = null;
      this.humOsc1 = null;
      this.humOsc2 = null;
      this.humRunning = false;
    }

    init() {
      try {
        if (this.ctx) {
          if (this.ctx.state === 'suspended') {
            Promise.resolve(this.ctx.resume()).catch(() => {});
          }
          return;
        }
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.45;
        this.masterGain.connect(this.ctx.destination);
        if (this.ctx.state === 'suspended') {
          Promise.resolve(this.ctx.resume()).catch(() => {});
        }
      } catch (e) {
        this.ctx = null;
      }
    }

    setMuted(muted) {
      this.muted = muted;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.45, this.ctx.currentTime, 0.03);
      }
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    startHum() {
      this.init();
      if (!this.ctx || this.humRunning) return;
      const now = this.ctx.currentTime;

      this.humGain = this.ctx.createGain();
      this.humGain.gain.setValueAtTime(0.001, now);
      this.humGain.gain.exponentialRampToValueAtTime(0.075, now + 0.45);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(260, now);

      this.humOsc1 = this.ctx.createOscillator();
      this.humOsc1.type = 'sawtooth';
      this.humOsc1.frequency.setValueAtTime(92, now);

      this.humOsc2 = this.ctx.createOscillator();
      this.humOsc2.type = 'triangle';
      this.humOsc2.frequency.setValueAtTime(95.5, now); // Beat frequency creates iconic saber hum!

      this.humOsc1.connect(filter);
      this.humOsc2.connect(filter);
      filter.connect(this.humGain);
      this.humGain.connect(this.masterGain);

      this.humOsc1.start(now);
      this.humOsc2.start(now);
      this.humRunning = true;
    }

    stopHum() {
      if (!this.ctx || !this.humRunning) return;
      const now = this.ctx.currentTime;
      try {
        this.humGain.gain.setTargetAtTime(0.0001, now, 0.08);
        this.humOsc1.stop(now + 0.25);
        this.humOsc2.stop(now + 0.25);
      } catch (e) {}
      this.humRunning = false;
    }

    setHumActive(active) {
      if (!this.ctx) return;
      if (active) {
        if (!this.humRunning) {
          this.startHum();
        } else if (this.humGain) {
          this.humGain.gain.setTargetAtTime(0.075, this.ctx.currentTime, 0.06);
        }
      } else if (this.humRunning && this.humGain) {
        this.humGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.06);
      }
    }

    playClawEquip() {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Iconic plasma-metal "SNIKT!" blade extension
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(1950, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.22);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.28, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.25);

      this._playNoiseBurst(0.14, 3400, 0.26);
    }

    playClawSlash(comboIdx) {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const pitch = 280 + (comboIdx || 0) * 55;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(pitch * 1.4, now);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.65, now + 0.11);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(600, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.14);

      this._playNoiseBurst(0.1, 2900 + (comboIdx || 0) * 300, 0.24);
    }

    playClawCrossRip() {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Twin ferocious X-slash rip
      [0, 0.065].forEach((offset, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(520 + i * 140, now + offset);
        osc.frequency.exponentialRampToValueAtTime(140, now + offset + 0.22);

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1600 + i * 500, now + offset);
        filter.Q.value = 1.4;

        gain.gain.setValueAtTime(0.001, now + offset);
        gain.gain.linearRampToValueAtTime(0.36, now + offset + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.24);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now + offset);
        osc.stop(now + offset + 0.26);
      });

      this._playNoiseBurst(0.24, 2400, 0.34);
    }

    playLauncherEquip() {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Heavy metallic clunk + targeting lock beep
      const clunk = this.ctx.createOscillator();
      const cGain = this.ctx.createGain();
      clunk.type = 'sine';
      clunk.frequency.setValueAtTime(150, now);
      clunk.frequency.exponentialRampToValueAtTime(48, now + 0.13);
      cGain.gain.setValueAtTime(0.4, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      clunk.connect(cGain);
      cGain.connect(this.masterGain);
      clunk.start(now);
      clunk.stop(now + 0.16);

      const beep = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      beep.type = 'square';
      beep.frequency.setValueAtTime(880, now + 0.1);
      beep.frequency.setValueAtTime(1180, now + 0.16);
      bGain.gain.setValueAtTime(0.001, now + 0.1);
      bGain.gain.linearRampToValueAtTime(0.11, now + 0.11);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      beep.connect(bGain);
      bGain.connect(this.masterGain);
      beep.start(now + 0.1);
      beep.stop(now + 0.25);
    }

    playMissileLaunch(isSalvo) {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Pneumatic tube thump + rocket thrust hiss
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isSalvo ? 260 : 185, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.19);

      gain.gain.setValueAtTime(isSalvo ? 0.3 : 0.44, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.23);

      this._playNoiseBurst(isSalvo ? 0.18 : 0.30, isSalvo ? 1500 : 1050, isSalvo ? 0.24 : 0.34);
    }

    playExplosion(isBig) {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dur = isBig ? 0.52 : 0.36;

      // Deep sub-bass detonation
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isBig ? 125 : 150, now);
      osc.frequency.exponentialRampToValueAtTime(26, now + dur);

      gain.gain.setValueAtTime(isBig ? 0.68 : 0.46, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);

      // Fiery blast roar & shrapnel crackle
      this._playNoiseBurst(dur, isBig ? 420 : 620, isBig ? 0.48 : 0.32);
      this._playNoiseBurst(dur * 0.55, 1900, isBig ? 0.22 : 0.16);
    }

    playUltStart() {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Deep time-stop bass drop
      const bass = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      bass.type = 'sine';
      bass.frequency.setValueAtTime(160, now);
      bass.frequency.exponentialRampToValueAtTime(32, now + 0.42);
      bGain.gain.setValueAtTime(0.65, now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
      bass.connect(bGain);
      bGain.connect(this.masterGain);
      bass.start(now);
      bass.stop(now + 0.48);

      // Shimmering high anime resonance ring
      const chime = this.ctx.createOscillator();
      const cGain = this.ctx.createGain();
      chime.type = 'triangle';
      chime.frequency.setValueAtTime(1320, now);
      chime.frequency.exponentialRampToValueAtTime(880, now + 0.38);
      cGain.gain.setValueAtTime(0.22, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.40);
      chime.connect(cGain);
      cGain.connect(this.masterGain);
      chime.start(now);
      chime.stop(now + 0.42);

      this._playNoiseBurst(0.24, 2400, 0.25);
    }

    playUltSlash(index) {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const base = 360 + Math.min(12, index || 0) * 45;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(base * 1.9, now);
      osc.frequency.exponentialRampToValueAtTime(base * 0.55, now + 0.11);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(base * 2.8, now);
      filter.Q.value = 2.0;

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.32, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.14);

      this._playNoiseBurst(0.08, 3600 + Math.min(10, index || 0) * 180, 0.26);
    }

    playUltReturn() {
      this.init();
      if (!this.ctx) return;
      this._playNoiseBurst(0.24, 1500, 0.28);
    }

    playUltSheatheSlide() {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Subtle metallic slide into scabbard
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1450, now);
      osc.frequency.exponentialRampToValueAtTime(720, now + 0.34);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2200, now);
      filter.Q.value = 3.5;

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.38);

      this._playNoiseBurst(0.28, 3200, 0.10);
    }

    playUltSheatheClick() {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Iconic crisp anime katana scabbard lock "CHAK / KLING!"
      [2580, 4120, 5600].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + 0.22);

        const vol = idx === 0 ? 0.38 : idx === 1 ? 0.24 : 0.14;
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + (0.28 - idx * 0.05));

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.3);
      });

      // Sharp mechanical latch snap
      this._playNoiseBurst(0.04, 4800, 0.38);
    }

    playUltDetonate() {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Thunderous delayed omnislash execution burst!
      const sub = this.ctx.createOscillator();
      const sGain = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(140, now);
      sub.frequency.exponentialRampToValueAtTime(24, now + 0.62);
      sGain.gain.setValueAtTime(0.75, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      sub.connect(sGain);
      sGain.connect(this.masterGain);
      sub.start(now);
      sub.stop(now + 0.68);

      const chord = [523.25, 659.25, 1046.5];
      chord.forEach((f) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.5, now + 0.45);
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(2600, now);
        filt.frequency.exponentialRampToValueAtTime(300, now + 0.45);
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
        osc.connect(filt);
        filt.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.5);
      });

      this._playNoiseBurst(0.42, 1800, 0.46);
      this._playNoiseBurst(0.50, 520, 0.42);
    }

    playIgnite() {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Iconic plasma snap-hiss ignition
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.48);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.32, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(650, now);
      filter.Q.value = 1.6;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.54);

      this._playNoiseBurst(0.28, 1800, 0.22);
      this.startHum();
    }

    playSwing(comboIdx) {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const baseFreq = 130 + (comboIdx || 0) * 26;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.95, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + 0.22);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(340, now);
      filter.frequency.exponentialRampToValueAtTime(980, now + 0.09);
      filter.frequency.exponentialRampToValueAtTime(240, now + 0.22);
      filter.Q.value = 1.8;

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.34, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.25);
    }

    playPlasmaWave() {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.42);

      gain.gain.setValueAtTime(0.38, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, now);
      filter.frequency.exponentialRampToValueAtTime(300, now + 0.42);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.46);

      this._playNoiseBurst(0.25, 2200, 0.24);
    }

    playSliceHit(killed) {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Crisp sizzling plasma burn + bass punch
      this._playNoiseBurst(killed ? 0.19 : 0.11, killed ? 2800 : 2100, killed ? 0.34 : 0.22);

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(killed ? 210 : 160, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.14);

      gain.gain.setValueAtTime(killed ? 0.42 : 0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.17);
    }

    playDash() {
      this.init();
      if (!this.ctx) return;
      this._playNoiseBurst(0.16, 1200, 0.2);
    }

    playGateHit() {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Heavy wooden/iron castle gate thud
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.26);

      gain.gain.setValueAtTime(0.65, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.3);

      this._playNoiseBurst(0.12, 420, 0.25);
    }

    playStageClear() {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const notes = [392.0, 493.88, 587.33, 783.99];
      notes.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.09);
        gain.gain.setValueAtTime(0.001, now + i * 0.09);
        gain.gain.linearRampToValueAtTime(0.26, now + i * 0.09 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.38);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now + i * 0.09);
        osc.stop(now + i * 0.09 + 0.4);
      });
    }

    playBossRoar() {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(95, now);
      osc.frequency.linearRampToValueAtTime(52, now + 0.75);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(380, now);

      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.42, now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.88);
    }

    playUpgradePick() {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      [523.25, 659.25, 1046.5].forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.06);
        gain.gain.setValueAtTime(0.22, now + i * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.25);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now + i * 0.06);
        osc.stop(now + i * 0.06 + 0.26);
      });
    }

    _playNoiseBurst(duration, centerFreq, volume) {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(centerFreq, now);
      filter.Q.value = 1.2;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
    }
  }

  window.SoundEngine = SoundEngine;
})();
