/**
 * Procedural Web Audio Sound Synthesizer for Tactical FPS
 * Zero external audio assets, 100% synthesized and low-latency.
 */

class SoundSystem {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private volume: number = 0.7;
  private isMuted: boolean = false;

  private initCtx() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime);
    }
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime);
    }
    return this.isMuted;
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public playGunshot(weaponId: string, isLocal: boolean = true) {
    try {
      this.initCtx();
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;
      const gainScale = isLocal ? 1.0 : 0.35;

      // Base noise buffer for gunshot crack
      const sampleRate = this.ctx.sampleRate;
      const dur = weaponId === 'awp' ? 0.6 : weaponId === 'shotgun' ? 0.45 : weaponId === 'deagle' ? 0.35 : 0.22;
      const buffer = this.ctx.createBuffer(1, sampleRate * dur, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleRate * 0.04));
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      const noiseGain = this.ctx.createGain();

      // Punch oscillator (kick thump)
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();

      switch (weaponId) {
        case 'awp': {
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(4500, t);
          filter.frequency.exponentialRampToValueAtTime(300, t + 0.5);
          noiseGain.gain.setValueAtTime(1.2 * gainScale, t);
          noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);

          osc.type = 'triangle';
          osc.frequency.setValueAtTime(180, t);
          osc.frequency.exponentialRampToValueAtTime(25, t + 0.4);
          oscGain.gain.setValueAtTime(1.0 * gainScale, t);
          oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
          break;
        }
        case 'scar': {
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(3600, t);
          filter.frequency.exponentialRampToValueAtTime(300, t + 0.28);
          noiseGain.gain.setValueAtTime(1.05 * gainScale, t);
          noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(175, t);
          osc.frequency.exponentialRampToValueAtTime(28, t + 0.22);
          oscGain.gain.setValueAtTime(0.9 * gainScale, t);
          oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
          break;
        }
        case 'ak47': {
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(3200, t);
          filter.frequency.exponentialRampToValueAtTime(350, t + 0.22);
          noiseGain.gain.setValueAtTime(0.9 * gainScale, t);
          noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(160, t);
          osc.frequency.exponentialRampToValueAtTime(30, t + 0.18);
          oscGain.gain.setValueAtTime(0.8 * gainScale, t);
          oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
          break;
        }
        case 'm4a1': {
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(1800, t);
          filter.Q.setValueAtTime(2, t);
          noiseGain.gain.setValueAtTime(0.65 * gainScale, t);
          noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

          osc.type = 'sine';
          osc.frequency.setValueAtTime(140, t);
          osc.frequency.exponentialRampToValueAtTime(35, t + 0.14);
          oscGain.gain.setValueAtTime(0.6 * gainScale, t);
          oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
          break;
        }
        case 'shotgun': {
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(2800, t);
          filter.frequency.exponentialRampToValueAtTime(200, t + 0.35);
          noiseGain.gain.setValueAtTime(1.1 * gainScale, t);
          noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);

          osc.type = 'square';
          osc.frequency.setValueAtTime(120, t);
          osc.frequency.exponentialRampToValueAtTime(30, t + 0.25);
          oscGain.gain.setValueAtTime(0.7 * gainScale, t);
          oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
          break;
        }
        case 'deagle': {
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(3800, t);
          filter.frequency.exponentialRampToValueAtTime(250, t + 0.3);
          noiseGain.gain.setValueAtTime(1.0 * gainScale, t);
          noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);

          osc.type = 'triangle';
          osc.frequency.setValueAtTime(170, t);
          osc.frequency.exponentialRampToValueAtTime(35, t + 0.2);
          oscGain.gain.setValueAtTime(0.85 * gainScale, t);
          oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
          break;
        }
        default: {
          // Glock & MP5 & standard pistols
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(2200, t);
          noiseGain.gain.setValueAtTime(0.6 * gainScale, t);
          noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);

          osc.type = 'sine';
          osc.frequency.setValueAtTime(130, t);
          osc.frequency.exponentialRampToValueAtTime(40, t + 0.1);
          oscGain.gain.setValueAtTime(0.5 * gainScale, t);
          oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
          break;
        }
      }

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(this.masterGain);

      osc.connect(oscGain);
      oscGain.connect(this.masterGain);

      noise.start(t);
      noise.stop(t + dur);

      osc.start(t);
      osc.stop(t + dur);
    } catch {
      // Audio context policy guard
    }
  }

  public playEmptyClick() {
    try {
      this.initCtx();
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(900, t);
      osc.frequency.exponentialRampToValueAtTime(400, t + 0.04);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.05);
    } catch {}
  }

  public playReload() {
    try {
      this.initCtx();
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;

      // Click 1: Mag out
      const osc1 = this.ctx.createOscillator();
      const gain1 = this.ctx.createGain();
      osc1.frequency.setValueAtTime(600, t + 0.1);
      osc1.frequency.exponentialRampToValueAtTime(250, t + 0.2);
      gain1.gain.setValueAtTime(0.001, t);
      gain1.gain.setValueAtTime(0.3, t + 0.1);
      gain1.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc1.connect(gain1);
      gain1.connect(this.masterGain);
      osc1.start(t + 0.1);
      osc1.stop(t + 0.26);

      // Click 2: Mag in
      const osc2 = this.ctx.createOscillator();
      const gain2 = this.ctx.createGain();
      osc2.frequency.setValueAtTime(300, t + 0.7);
      osc2.frequency.setValueAtTime(800, t + 0.75);
      gain2.gain.setValueAtTime(0.001, t);
      gain2.gain.setValueAtTime(0.4, t + 0.7);
      gain2.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
      osc2.connect(gain2);
      gain2.connect(this.masterGain);
      osc2.start(t + 0.7);
      osc2.stop(t + 0.86);

      // Click 3: Bolt slide rack
      const osc3 = this.ctx.createOscillator();
      const gain3 = this.ctx.createGain();
      osc3.type = 'sawtooth';
      osc3.frequency.setValueAtTime(950, t + 1.2);
      osc3.frequency.exponentialRampToValueAtTime(450, t + 1.35);
      gain3.gain.setValueAtTime(0.001, t);
      gain3.gain.setValueAtTime(0.35, t + 1.2);
      gain3.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
      osc3.connect(gain3);
      gain3.connect(this.masterGain);
      osc3.start(t + 1.2);
      osc3.stop(t + 1.45);
    } catch {}
  }

  public playHitmark(isHeadshot: boolean = false) {
    try {
      this.initCtx();
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;

      if (isHeadshot) {
        // High pitch metallic 'Dink' bell sound
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1760, t); // A6
        osc.frequency.exponentialRampToValueAtTime(880, t + 0.18);
        gain.gain.setValueAtTime(0.45, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.2);
      } else {
        // Quick hit tick
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(800, t);
        osc.frequency.exponentialRampToValueAtTime(300, t + 0.05);
        gain.gain.setValueAtTime(0.3, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.06);
      }
    } catch {}
  }

  public playFootstep(surface: 'dust' | 'metal' | 'concrete' = 'concrete') {
    try {
      this.initCtx();
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const freq = surface === 'metal' ? 220 : surface === 'dust' ? 85 : 120;
      osc.type = surface === 'metal' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(30, t + 0.08);

      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.09);
    } catch {}
  }

  public playExplosion() {
    try {
      this.initCtx();
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;

      // Heavy low boom
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(120, t);
      osc.frequency.exponentialRampToValueAtTime(20, t + 0.8);
      oscGain.gain.setValueAtTime(0.9, t);
      oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.8);

      // Noise blast
      const sampleRate = this.ctx.sampleRate;
      const dur = 1.0;
      const buffer = this.ctx.createBuffer(1, sampleRate * dur, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleRate * 0.25));
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(600, t);
      filter.frequency.linearRampToValueAtTime(100, t + dur);

      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.8, t);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(oscGain);
      oscGain.connect(this.masterGain);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(this.masterGain);

      osc.start(t);
      osc.stop(t + 0.85);
      noise.start(t);
      noise.stop(t + dur);
    } catch {}
  }

  public playFlashbang() {
    try {
      this.initCtx();
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;

      // Initial pop
      this.playExplosion();

      // High tinnitus ringing tone
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(3200, t + 0.1);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.setValueAtTime(0.35, t + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 3.2);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t + 0.1);
      osc.stop(t + 3.3);
    } catch {}
  }

  public playBuy() {
    try {
      this.initCtx();
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, t); // C5
      osc.frequency.setValueAtTime(659.25, t + 0.08); // E5
      osc.frequency.setValueAtTime(783.99, t + 0.16); // G5
      gain.gain.setValueAtTime(0.25, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.36);
    } catch {}
  }

  public playRoundStart() {
    try {
      this.initCtx();
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, t);
      osc.frequency.setValueAtTime(554.37, t + 0.12);
      osc.frequency.setValueAtTime(659.25, t + 0.24);
      gain.gain.setValueAtTime(0.3, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.65);
    } catch {}
  }

  public playMolotovIgnite() {
    try {
      this.initCtx();
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;

      // 1. Glass bottle shatter crack
      const sampleRate = this.ctx.sampleRate;
      const dur = 0.4;
      const buffer = this.ctx.createBuffer(1, sampleRate * dur, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleRate * 0.08));
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(2400, t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.7, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      noise.start(t);
      noise.stop(t + dur);

      // 2. Whoosh fire ignition
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, t + 0.05);
      osc.frequency.exponentialRampToValueAtTime(45, t + 0.7);
      oscGain.gain.setValueAtTime(0.001, t);
      oscGain.gain.setValueAtTime(0.5, t + 0.05);
      oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
      osc.connect(oscGain);
      oscGain.connect(this.masterGain);
      osc.start(t + 0.05);
      osc.stop(t + 0.75);
    } catch {}
  }

  public playSmokeHiss() {
    try {
      this.initCtx();
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;
      const sampleRate = this.ctx.sampleRate;
      const dur = 1.2;
      const buffer = this.ctx.createBuffer(1, sampleRate * dur, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1);
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1200, t);
      filter.Q.setValueAtTime(1.5, t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.35, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      noise.start(t);
      noise.stop(t + dur);
    } catch {}
  }

  public playRoundWin(won: boolean) {
    try {
      this.initCtx();
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;
      const chords = won ? [523.25, 659.25, 783.99, 1046.5] : [440, 415.3, 392, 349.2];
      chords.forEach((freq, idx) => {
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t + idx * 0.15);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.setValueAtTime(0.25, t + idx * 0.15);
        gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.15 + 0.4);
        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(t + idx * 0.15);
        osc.stop(t + idx * 0.15 + 0.45);
      });
    } catch {}
  }

  public playKnifeSlash() {
    try {
      this.initCtx();
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(650, t);
      osc.frequency.exponentialRampToValueAtTime(140, t + 0.12);
      gain.gain.setValueAtTime(0.35, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.13);
    } catch {}
  }

  public playKnifeHit() {
    try {
      this.initCtx();
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, t);
      osc.frequency.exponentialRampToValueAtTime(55, t + 0.14);
      gain.gain.setValueAtTime(0.55, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.15);
    } catch {}
  }

  public playButterflyFlip() {
    try {
      this.initCtx();
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;
      // Crisp Balisong metallic clack-clack-snap sequence
      const hits = [
        { delay: 0.02, freq: 1450, endFreq: 780, vol: 0.22 },
        { delay: 0.22, freq: 1850, endFreq: 950, vol: 0.18 },
        { delay: 0.48, freq: 1620, endFreq: 860, vol: 0.16 },
        { delay: 0.78, freq: 2100, endFreq: 1120, vol: 0.25 },
        { delay: 1.06, freq: 1320, endFreq: 520, vol: 0.28 },
      ];
      for (const h of hits) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(h.freq, t + h.delay);
        osc.frequency.exponentialRampToValueAtTime(h.endFreq, t + h.delay + 0.045);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.setValueAtTime(h.vol, t + h.delay);
        gain.gain.exponentialRampToValueAtTime(0.001, t + h.delay + 0.05);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t + h.delay);
        osc.stop(t + h.delay + 0.055);
      }
    } catch {}
  }

  // --- VEHICLE AUDIO & ROADKILL IMPACTS ---
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;

  public updateVehicleEngine(speedRatio: number, isDriving: boolean) {
    try {
      this.initCtx();
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;

      if (!isDriving) {
        if (this.engineGain) {
          this.engineGain.gain.setTargetAtTime(0, t, 0.1);
        }
        return;
      }

      if (!this.engineOsc) {
        this.engineOsc = this.ctx.createOscillator();
        this.engineGain = this.ctx.createGain();
        this.engineOsc.type = 'sawtooth';
        this.engineOsc.frequency.setValueAtTime(55, t);
        this.engineGain.gain.setValueAtTime(0.01, t);

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(320, t);

        this.engineOsc.connect(filter);
        filter.connect(this.engineGain);
        this.engineGain.connect(this.masterGain);
        this.engineOsc.start();
      }

      const clamped = Math.max(0, Math.min(1.2, speedRatio));
      const targetFreq = 50 + clamped * 135;
      const targetVol = 0.15 + clamped * 0.22;
      this.engineOsc.frequency.setTargetAtTime(targetFreq, t, 0.08);
      if (this.engineGain) {
        this.engineGain.gain.setTargetAtTime(this.isMuted ? 0 : targetVol, t, 0.08);
      }
    } catch {}
  }

  public playVehicleCrash() {
    try {
      this.initCtx();
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;

      // Heavy metallic crunch noise burst
      const sampleRate = this.ctx.sampleRate;
      const dur = 0.5;
      const buffer = this.ctx.createBuffer(1, sampleRate * dur, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleRate * 0.12));
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, t);
      filter.frequency.exponentialRampToValueAtTime(180, t + 0.45);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(1.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);

      // Low bass impact thud
      const sub = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(120, t);
      sub.frequency.exponentialRampToValueAtTime(25, t + 0.35);
      subGain.gain.setValueAtTime(0.9, t);
      subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      sub.connect(subGain);
      subGain.connect(this.masterGain);

      noise.start(t);
      sub.start(t);
      sub.stop(t + 0.4);
    } catch {}
  }

  public playBodyThud() {
    try {
      this.initCtx();
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(95, t);
      osc.frequency.exponentialRampToValueAtTime(32, t + 0.22);
      gain.gain.setValueAtTime(0.7, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.25);
    } catch {}
  }

  public playVehicleHorn() {
    try {
      this.initCtx();
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;
      [420, 520].forEach((freq) => {
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.22, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(t);
        osc.stop(t + 0.4);
      });
    } catch {}
  }
}

export const sound = new SoundSystem();
