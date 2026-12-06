class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getOutput(ctx: AudioContext): AudioNode {
    if (!this.masterGain) {
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.knee.setValueAtTime(16, ctx.currentTime);
      compressor.ratio.setValueAtTime(5, ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, ctx.currentTime);
      compressor.release.setValueAtTime(0.16, ctx.currentTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.95, ctx.currentTime);

      compressor.connect(gain);
      gain.connect(ctx.destination);
      this.masterGain = compressor as unknown as GainNode;
      return compressor;
    }
    return this.masterGain;
  }

  public unlock(): void {
    const ctx = this.ensureCtx();
    if (ctx) {
      this.getOutput(ctx);
    }
  }

  public playShurikenThrow(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const out = this.getOutput(ctx);
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1080, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.085);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playKatanaSlash(comboStep = 1): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const out = this.getOutput(ctx);
    const now = ctx.currentTime;
    const isHeavy = comboStep === 3;

    // Sharp katana steel whistle
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    const baseFreq = isHeavy ? 290 : 390 + comboStep * 105;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * (isHeavy ? 2.5 : 2.3), now + 0.028);
    osc.frequency.exponentialRampToValueAtTime(isHeavy ? 125 : 175, now + (isHeavy ? 0.19 : 0.14));

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isHeavy ? 1400 : 1950, now);
    filter.Q.value = 1.9;

    gain.gain.setValueAtTime(isHeavy ? 0.28 : 0.21, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.20 : 0.15));

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.21);

    // High steel singing harmonic (Nioh katana edge shimmer)
    const singOsc = ctx.createOscillator();
    const singGain = ctx.createGain();
    singOsc.type = 'sine';
    singOsc.frequency.setValueAtTime(isHeavy ? 2350 : 2750 + comboStep * 280, now);
    singOsc.frequency.exponentialRampToValueAtTime(1180, now + 0.09);
    singGain.gain.setValueAtTime(isHeavy ? 0.09 : 0.065, now);
    singGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    singOsc.connect(singGain);
    singGain.connect(out);
    singOsc.start(now);
    singOsc.stop(now + 0.1);

    // Crisp razor air-cut whoosh layer
    const bufDur = isHeavy ? 0.15 : 0.11;
    const bufLen = Math.floor(ctx.sampleRate * bufDur);
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.36));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'bandpass';
    airFilter.frequency.setValueAtTime(isHeavy ? 2100 : 2650 + comboStep * 320, now);
    airFilter.frequency.exponentialRampToValueAtTime(isHeavy ? 520 : 780, now + bufDur);
    const airGain = ctx.createGain();
    airGain.gain.setValueAtTime(isHeavy ? 0.24 : 0.19, now);
    airGain.gain.exponentialRampToValueAtTime(0.001, now + bufDur);
    noise.connect(airFilter);
    airFilter.connect(airGain);
    airGain.connect(out);
    noise.start(now);
  }

  public playPaperHit(
    kind: 'katana' | 'shuriken' | 'tackle' | 'player' = 'katana',
    heavy = false,
    isCrit = false,
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const out = this.getOutput(ctx);
    const now = ctx.currentTime;

    // Layer 1: Punchy low-mid body impact thump
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = kind === 'player' ? 'sawtooth' : 'triangle';
    if (kind === 'shuriken') {
      bodyOsc.frequency.setValueAtTime(290, now);
      bodyOsc.frequency.exponentialRampToValueAtTime(88, now + 0.085);
    } else if (kind === 'player') {
      bodyOsc.frequency.setValueAtTime(145, now);
      bodyOsc.frequency.exponentialRampToValueAtTime(44, now + 0.18);
    } else if (kind === 'katana') {
      bodyOsc.frequency.setValueAtTime(heavy || isCrit ? 180 : 215, now);
      bodyOsc.frequency.exponentialRampToValueAtTime(heavy || isCrit ? 38 : 48, now + (heavy ? 0.15 : 0.11));
    } else {
      bodyOsc.frequency.setValueAtTime(195, now);
      bodyOsc.frequency.exponentialRampToValueAtTime(54, now + 0.11);
    }
    bodyGain.gain.setValueAtTime(
      kind === 'player' ? 0.36 : kind === 'katana' && (heavy || isCrit) ? 0.44 : 0.34,
      now,
    );
    bodyGain.gain.exponentialRampToValueAtTime(
      0.001,
      now + (kind === 'player' ? 0.19 : kind === 'katana' && heavy ? 0.16 : 0.12),
    );
    bodyOsc.connect(bodyGain);
    bodyGain.connect(out);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.21);

    // Layer 2: Crisp origami shear / Nioh armor-slice burst
    const bufferSize = Math.floor(ctx.sampleRate * (heavy || isCrit ? 0.14 : 0.11));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(
      kind === 'shuriken' ? 2400 : kind === 'katana' ? (heavy ? 1850 : 2100) : 1550,
      now,
    );
    filter.Q.value = kind === 'katana' ? 1.15 : 0.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(kind === 'katana' && (heavy || isCrit) ? 0.42 : 0.34, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy || isCrit ? 0.14 : 0.11));

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(now);

    // Layer 3: Blade / Shuriken steel transient bite + Nioh dual-partial metallic ring
    if (kind === 'shuriken' || kind === 'katana') {
      const edgeOsc = ctx.createOscillator();
      const edgeGain = ctx.createGain();
      edgeOsc.type = kind === 'katana' ? 'triangle' : 'sine';
      edgeOsc.frequency.setValueAtTime(
        kind === 'shuriken' ? 1820 : heavy || isCrit ? 1480 : 1620,
        now,
      );
      edgeOsc.frequency.exponentialRampToValueAtTime(
        kind === 'shuriken' ? 980 : heavy || isCrit ? 520 : 680,
        now + (heavy ? 0.085 : 0.065),
      );
      edgeGain.gain.setValueAtTime(
        kind === 'shuriken' ? 0.18 : heavy || isCrit ? 0.24 : 0.19,
        now,
      );
      edgeGain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.095 : 0.07));
      edgeOsc.connect(edgeGain);
      edgeGain.connect(out);
      edgeOsc.start(now);
      edgeOsc.stop(now + 0.1);

      if (kind === 'katana') {
        // High steel spark shimmer overtone
        const sparkOsc = ctx.createOscillator();
        const sparkGain = ctx.createGain();
        sparkOsc.type = 'sine';
        sparkOsc.frequency.setValueAtTime(isCrit ? 2960 : heavy ? 2480 : 2640, now);
        sparkOsc.frequency.exponentialRampToValueAtTime(1240, now + 0.08);
        sparkGain.gain.setValueAtTime(isCrit || heavy ? 0.15 : 0.11, now);
        sparkGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        sparkOsc.connect(sparkGain);
        sparkGain.connect(out);
        sparkOsc.start(now);
        sparkOsc.stop(now + 0.095);
      }
    }
  }

  public playEnemyDefeat(isBoss = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const out = this.getOutput(ctx);
    const now = ctx.currentTime;

    // Deep fold-collapse punch
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(isBoss ? 140 : 210, now);
    sub.frequency.exponentialRampToValueAtTime(isBoss ? 36 : 52, now + (isBoss ? 0.36 : 0.16));
    subGain.gain.setValueAtTime(isBoss ? 0.44 : 0.3, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + (isBoss ? 0.38 : 0.17));
    sub.connect(subGain);
    subGain.connect(out);
    sub.start(now);
    sub.stop(now + (isBoss ? 0.4 : 0.18));

    // Bright confirmation ping
    const ping = ctx.createOscillator();
    const pingGain = ctx.createGain();
    ping.type = 'triangle';
    ping.frequency.setValueAtTime(isBoss ? 659.25 : 783.99, now);
    ping.frequency.exponentialRampToValueAtTime(isBoss ? 987.77 : 1046.5, now + 0.09);
    pingGain.gain.setValueAtTime(0.14, now);
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    ping.connect(pingGain);
    pingGain.connect(out);
    ping.start(now);
    ping.stop(now + 0.19);
  }

  public playUnfoldChime(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const out = this.getOutput(ctx);
    const now = ctx.currentTime;

    // Grounded impact pulse under the pentatonic chime
    const pulse = ctx.createOscillator();
    const pulseGain = ctx.createGain();
    pulse.type = 'sine';
    pulse.frequency.setValueAtTime(165, now);
    pulse.frequency.exponentialRampToValueAtTime(55, now + 0.18);
    pulseGain.gain.setValueAtTime(0.3, now);
    pulseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    pulse.connect(pulseGain);
    pulseGain.connect(out);
    pulse.start(now);
    pulse.stop(now + 0.2);

    // Japanese pentatonic chord (D5, A5, E6)
    const freqs = [587.33, 880.0, 1318.51];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.032;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.44);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.46);
    });
  }

  public playSmokeWard(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const out = this.getOutput(ctx);
    const now = ctx.currentTime;

    const bufferSize = Math.floor(ctx.sampleRate * 0.35);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.4));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(850, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.35);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(now);
  }

  public playTaikoHit(low = true): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const out = this.getOutput(ctx);
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(low ? 128 : 190, now);
    osc.frequency.exponentialRampToValueAtTime(low ? 42 : 68, now + 0.3);

    gain.gain.setValueAtTime(0.38, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playWaveCleared(waveIndex: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const out = this.getOutput(ctx);
    const now = ctx.currentTime;

    // Subtle rising two-note bamboo/bell cue whose pitch climbs with each cleared wave
    const roots = [392.0, 440.0, 493.88, 587.33, 659.25];
    const base = roots[waveIndex % roots.length];
    const interval = waveIndex % 2 === 0 ? 1.5 : 1.3333;
    const notes = [base, base * interval];

    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.09;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playWaveTransition(waveIndex: number, isFinalWave = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const out = this.getOutput(ctx);
    const now = ctx.currentTime;

    // Taiko drum strike whose punch & pitch shift per wave
    const taikoFreqStart = isFinalWave ? 105 : 145 + (waveIndex % 4) * 22;
    const taikoFreqEnd = isFinalWave ? 36 : 52 + (waveIndex % 4) * 8;
    const strikeOffsets = isFinalWave ? [0, 0.18] : waveIndex >= 2 ? [0, 0.14] : [0];

    strikeOffsets.forEach((offset, sIdx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + offset;
      const startF = taikoFreqStart * (sIdx === 1 ? 1.25 : 1);
      osc.frequency.setValueAtTime(startF, t);
      osc.frequency.exponentialRampToValueAtTime(taikoFreqEnd, t + 0.28);

      gain.gain.setValueAtTime(sIdx === 0 ? 0.32 : 0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.34);
    });

    // Distinct Japanese pentatonic horn/koto motif changing after every wave
    const waveScales: number[][] = [
      [293.66, 392.0, 587.33],
      [329.63, 493.88, 659.25, 783.99],
      [392.0, 523.25, 659.25, 987.77],
      [440.0, 587.33, 880.0, 1174.66],
    ];
    const motif = isFinalWave
      ? [220.0, 329.63, 440.0, 659.25, 880.0]
      : waveScales[Math.max(0, waveIndex - 1) % waveScales.length];

    motif.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isFinalWave ? (idx === 0 ? 'sawtooth' : 'triangle') : idx % 2 === 0 ? 'triangle' : 'sine';
      const t = now + 0.04 + idx * (isFinalWave ? 0.075 : 0.065);
      osc.frequency.setValueAtTime(freq, t);

      if (isFinalWave && idx === 0) {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(900, t);
        filter.frequency.exponentialRampToValueAtTime(340, t + 0.55);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.13, t + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.58);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(out);
        osc.start(t);
        osc.stop(t + 0.6);
      } else {
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(isFinalWave ? 0.13 : 0.11, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
        osc.connect(gain);
        gain.connect(out);
        osc.start(t);
        osc.stop(t + 0.45);
      }
    });
  }

  public playSomersault(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const out = this.getOutput(ctx);
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.24);

    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playTackleDash(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const out = this.getOutput(ctx);
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(82, now + 0.16);

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playTackleImpact(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const out = this.getOutput(ctx);
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.18);

    gain.gain.setValueAtTime(0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.21);

    this.playPaperHit('tackle');
  }

  public playStageClear(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const out = this.getOutput(ctx);
    const now = ctx.currentTime;
    const notes = [440, 523.25, 659.25, 880, 1046.5];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.08;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.15, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }
}

export const soundEngine = new SoundEngine();
