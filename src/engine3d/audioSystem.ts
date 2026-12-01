export interface AudioVolumes {
  crowd: number; // 0..1
  music: number; // 0..1
  sfx: number;   // 0..1
}

export type StadiumMood =
  | 'idle'
  | 'question'
  | 'pass'
  | 'stage10_question'
  | 'stage10_shot'
  | 'goal'
  | 'fail';

const AUDIO_PREFS_KEY = 'pikirgoal_audio_volumes_v1';

const DEFAULT_VOLUMES: AudioVolumes = {
  crowd: 0.55,
  music: 0.4,
  sfx: 0.75,
};

function loadVolumes(): AudioVolumes {
  try {
    const raw = localStorage.getItem(AUDIO_PREFS_KEY);
    if (!raw) return { ...DEFAULT_VOLUMES };
    const parsed = JSON.parse(raw);
    return {
      crowd:
        typeof parsed.crowd === 'number'
          ? Math.max(0, Math.min(1, parsed.crowd))
          : DEFAULT_VOLUMES.crowd,
      music:
        typeof parsed.music === 'number'
          ? Math.max(0, Math.min(1, parsed.music))
          : DEFAULT_VOLUMES.music,
      sfx:
        typeof parsed.sfx === 'number'
          ? Math.max(0, Math.min(1, parsed.sfx))
          : DEFAULT_VOLUMES.sfx,
    };
  } catch {
    return { ...DEFAULT_VOLUMES };
  }
}

function saveVolumes(volumes: AudioVolumes): void {
  try {
    localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(volumes));
  } catch {
    // Ignore storage errors
  }
}

class StadiumAudioEngine {
  private ctx: AudioContext | null = null;
  private crowdGain: GainNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  private crowdSource: AudioBufferSourceNode | null = null;
  private musicMasterGain: GainNode | null = null;
  private sfxMasterGain: GainNode | null = null;

  private volumes: AudioVolumes = loadVolumes();
  private mood: StadiumMood = 'idle';
  private isRunning = false;
  private musicTimerId: number | null = null;
  private musicStep = 0;

  public getVolumes(): AudioVolumes {
    return { ...this.volumes };
  }

  public setVolumes(next: Partial<AudioVolumes>): AudioVolumes {
    this.volumes = {
      crowd:
        next.crowd !== undefined
          ? Math.max(0, Math.min(1, next.crowd))
          : this.volumes.crowd,
      music:
        next.music !== undefined
          ? Math.max(0, Math.min(1, next.music))
          : this.volumes.music,
      sfx:
        next.sfx !== undefined
          ? Math.max(0, Math.min(1, next.sfx))
          : this.volumes.sfx,
    };
    saveVolumes(this.volumes);
    this.applyVolumeTargets();
    return this.getVolumes();
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.crowdGain = this.ctx.createGain();
      this.crowdGain.gain.value = 0;
      this.crowdFilter = this.ctx.createBiquadFilter();
      this.crowdFilter.type = 'bandpass';
      this.crowdFilter.frequency.value = 650;
      this.crowdFilter.Q.value = 0.7;
      this.crowdFilter.connect(this.crowdGain);
      this.crowdGain.connect(this.ctx.destination);

      this.musicMasterGain = this.ctx.createGain();
      this.musicMasterGain.gain.value = this.volumes.music * 0.25;
      this.musicMasterGain.connect(this.ctx.destination);

      this.sfxMasterGain = this.ctx.createGain();
      this.sfxMasterGain.gain.value = this.volumes.sfx;
      this.sfxMasterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds = 4): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * seconds;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  public startMatchAudio(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.isRunning) {
      this.isRunning = true;

      // Start continuous looped stadium crowd noise
      const noiseBuf = this.createPinkNoiseBuffer(ctx, 4);
      const source = ctx.createBufferSource();
      source.buffer = noiseBuf;
      source.loop = true;
      if (this.crowdFilter) {
        source.connect(this.crowdFilter);
      }
      source.start();
      this.crowdSource = source;

      // Start energetic stadium music sequencer
      this.musicStep = 0;
      this.startMusicLoop();
    }

    this.setMood('question');
    this.playWhistle('start');
  }

  public stopMatchAudio(): void {
    this.isRunning = false;
    if (this.musicTimerId !== null) {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
    if (this.crowdSource) {
      try {
        this.crowdSource.stop();
        this.crowdSource.disconnect();
      } catch {
        // Ignore already stopped
      }
      this.crowdSource = null;
    }
    if (this.crowdGain && this.ctx) {
      this.crowdGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
  }

  public setMood(nextMood: StadiumMood): void {
    this.mood = nextMood;
    this.applyVolumeTargets();
  }

  private applyVolumeTargets(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    if (this.crowdGain && this.crowdFilter) {
      let crowdMult = 0.22;
      let freq = 620;
      if (!this.isRunning) {
        crowdMult = 0;
      } else {
        switch (this.mood) {
          case 'question':
            crowdMult = 0.14; // Duck crowd when question appears
            freq = 540;
            break;
          case 'pass':
            crowdMult = 0.36; // Surge cheer on pass
            freq = 920;
            break;
          case 'stage10_question':
            crowdMult = 0.28; // Tense lively stadium
            freq = 780;
            break;
          case 'stage10_shot':
            crowdMult = 0.44;
            freq = 1050;
            break;
          case 'goal':
            crowdMult = 0.62; // Huge stadium roar
            freq = 1200;
            break;
          case 'fail':
            crowdMult = 0.25; // Disappointed crowd groan
            freq = 360;
            break;
          default:
            crowdMult = 0.2;
        }
      }
      this.crowdGain.gain.setTargetAtTime(
        this.volumes.crowd * crowdMult,
        now,
        0.18
      );
      this.crowdFilter.frequency.setTargetAtTime(freq, now, 0.2);
    }

    if (this.musicMasterGain) {
      let musicDuck = 1.0;
      if (this.mood === 'question') musicDuck = 0.72;
      if (this.mood === 'stage10_question' || this.mood === 'stage10_shot') {
        musicDuck = 1.15;
      }
      this.musicMasterGain.gain.setTargetAtTime(
        this.volumes.music * 0.24 * musicDuck,
        now,
        0.15
      );
    }

    if (this.sfxMasterGain) {
      this.sfxMasterGain.gain.setTargetAtTime(this.volumes.sfx, now, 0.05);
    }
  }

  private startMusicLoop(): void {
    if (this.musicTimerId !== null) {
      window.clearInterval(this.musicTimerId);
    }
    // 136 BPM 8th-note groove (~220ms per step)
    const bassPattern = [110, 110, 130.81, 146.83, 110, 110, 164.81, 146.83];
    const leadPattern = [
      440, 0, 523.25, 587.33, 659.25, 0, 587.33, 523.25,
    ];
    const tenseLead = [
      523.25, 659.25, 587.33, 783.99, 659.25, 880, 783.99, 659.25,
    ];

    this.musicTimerId = window.setInterval(() => {
      if (!this.isRunning || !this.ctx || !this.musicMasterGain) return;
      if (this.volumes.music <= 0.01) return;

      const now = this.ctx.currentTime;
      const step = this.musicStep % 8;
      this.musicStep++;

      // Bass pulse
      const bassFreq = bassPattern[step];
      const bassOsc = this.ctx.createOscillator();
      const bassGain = this.ctx.createGain();
      bassOsc.type = 'triangle';
      bassOsc.frequency.setValueAtTime(bassFreq, now);
      bassGain.gain.setValueAtTime(0.32, now);
      bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      bassOsc.connect(bassGain);
      bassGain.connect(this.musicMasterGain);
      bassOsc.start(now);
      bassOsc.stop(now + 0.2);

      // Subtle stadium kick drum on beats 0 and 4
      if (step === 0 || step === 4) {
        const drumOsc = this.ctx.createOscillator();
        const drumGain = this.ctx.createGain();
        drumOsc.type = 'sine';
        drumOsc.frequency.setValueAtTime(115, now);
        drumOsc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
        drumGain.gain.setValueAtTime(0.45, now);
        drumGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        drumOsc.connect(drumGain);
        drumGain.connect(this.musicMasterGain);
        drumOsc.start(now);
        drumOsc.stop(now + 0.14);
      }

      // Energetic lead riff (brighter in Stage 10)
      const isClimax =
        this.mood === 'stage10_question' ||
        this.mood === 'stage10_shot' ||
        this.mood === 'goal';
      const leadFreq = isClimax ? tenseLead[step] : leadPattern[step];
      if (leadFreq > 0) {
        const leadOsc = this.ctx.createOscillator();
        const leadGain = this.ctx.createGain();
        leadOsc.type = isClimax ? 'sawtooth' : 'sine';
        leadOsc.frequency.setValueAtTime(leadFreq, now);
        leadGain.gain.setValueAtTime(isClimax ? 0.11 : 0.14, now);
        leadGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        leadOsc.connect(leadGain);
        leadGain.connect(this.musicMasterGain);
        leadOsc.start(now);
        leadOsc.stop(now + 0.18);
      }
    }, 220);
  }

  public playKick(isPowerShot = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxMasterGain || this.volumes.sfx <= 0.01) return;
    const now = ctx.currentTime;

    // Foot-to-ball leather impact pop
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(isPowerShot ? 240 : 185, now);
    thump.frequency.exponentialRampToValueAtTime(38, now + (isPowerShot ? 0.22 : 0.15));
    thumpGain.gain.setValueAtTime(isPowerShot ? 0.65 : 0.45, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + (isPowerShot ? 0.24 : 0.16));
    thump.connect(thumpGain);
    thumpGain.connect(this.sfxMasterGain);
    thump.start(now);
    thump.stop(now + 0.25);

    // Crisp cleat snap
    const snap = ctx.createOscillator();
    const snapGain = ctx.createGain();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(isPowerShot ? 920 : 620, now);
    snap.frequency.exponentialRampToValueAtTime(140, now + 0.06);
    snapGain.gain.setValueAtTime(0.28, now);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    snap.connect(snapGain);
    snapGain.connect(this.sfxMasterGain);
    snap.start(now);
    snap.stop(now + 0.08);
  }

  public playPassSuccess(isFast = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxMasterGain || this.volumes.sfx <= 0.01) return;
    const now = ctx.currentTime;

    this.playKick(false);

    const notes = isFast ? [523.25, 659.25, 783.99] : [523.25, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const start = now + 0.05 + idx * 0.06;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.22, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(gain);
      gain.connect(this.sfxMasterGain!);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  public playWhistle(kind: 'start' | 'end' | 'goal'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxMasterGain || this.volumes.sfx <= 0.01) return;
    const now = ctx.currentTime;

    const triggerPeaWhistle = (startOffset: number, duration: number) => {
      const start = now + startOffset;
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(2850, start);
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(36, start);
      lfoGain.gain.setValueAtTime(140, start);

      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.03);
      gain.gain.setValueAtTime(0.18, start + duration - 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

      osc.connect(gain);
      gain.connect(this.sfxMasterGain!);

      osc.start(start);
      lfo.start(start);
      osc.stop(start + duration + 0.02);
      lfo.stop(start + duration + 0.02);
    };

    if (kind === 'start') {
      triggerPeaWhistle(0, 0.34);
    } else if (kind === 'end') {
      triggerPeaWhistle(0, 0.18);
      triggerPeaWhistle(0.24, 0.45);
    } else {
      triggerPeaWhistle(0, 0.16);
      triggerPeaWhistle(0.22, 0.16);
      triggerPeaWhistle(0.44, 0.45);
    }
  }

  public playGoalCelebration(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxMasterGain || this.volumes.sfx <= 0.01) return;
    const now = ctx.currentTime;

    this.playKick(true);
    this.playWhistle('goal');

    const fanfare = [523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const start = now + 0.1 + idx * 0.09;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.14, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      osc.connect(gain);
      gain.connect(this.sfxMasterGain!);
      osc.start(start);
      osc.stop(start + 0.58);
    });
  }

  public playFailSequence(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxMasterGain || this.volumes.sfx <= 0.01) return;
    const now = ctx.currentTime;

    this.playWhistle('end');
    const notes = [311.13, 246.94];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const start = now + 0.08 + idx * 0.16;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.16, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(gain);
      gain.connect(this.sfxMasterGain!);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }

  public playTensionTick(isCritical = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxMasterGain || this.volumes.sfx <= 0.01) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isCritical ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isCritical ? 980 : 720, now);
    gain.gain.setValueAtTime(isCritical ? 0.16 : 0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.sfxMasterGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }
}

export const stadiumAudio = new StadiumAudioEngine();
