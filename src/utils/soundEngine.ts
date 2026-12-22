import type { PunchType } from './punchEngine';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public enabled = true;

  private getContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    if (!this.noiseBuffer) {
      const sampleRate = this.ctx.sampleRate;
      const length = sampleRate * 0.5;
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  // Announcer Voice (100% free, built into browser)
  speak(text: string) {
    if (!this.enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel(); // Purani voice turant roke
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 0.95;  // Slightly dramatic pacing
    utterance.pitch = 0.85; // Deeper ring-announcer tone
    utterance.volume = 1.0; // Max loudness
    window.speechSynthesis.speak(utterance);
  }

  playMatchStart() {
    this.playBell();
    setTimeout(() => {
      this.speak('Starting the match. Fight!');
    }, 650);
  }

  playMatchEnd(totalStrikes: number, bestCombo: number) {
    this.playBell();
    setTimeout(() => {
      this.speak(
        `Ending the match. Here is your result. ${totalStrikes} total actions, best combo ${bestCombo}.`
      );
    }, 700);
  }

  playPunch(type: PunchType) {
    const ctx = this.getContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;

    // 1. DUCK / SLIP — Louder air whoosh
    if (type === 'DUCK') {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(700, now);
      filter.frequency.exponentialRampToValueAtTime(180, now + 0.2);
      filter.Q.value = 1.6;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.65, now + 0.04); // Boosted volume
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.26);
      return;
    }

    const isHeavy = type === 'HOOK' || type === 'UPPERCUT';
    const isMedium = type === 'CROSS';

    // Master loud bus with compressor (loud & clean, no distortion)
    const masterGain = ctx.createGain();
    masterGain.gain.value = 1.6; // Boosted overall punch loudness

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -12;
    compressor.knee.value = 14;
    compressor.ratio.value = 8;

    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    // 2. SUB-BASS THUMP (Heavy bag body)
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    const startFreq = isHeavy ? 150 : isMedium ? 170 : 200;
    const endFreq = isHeavy ? 32 : isMedium ? 40 : 50;
    const decay = isHeavy ? 0.24 : isMedium ? 0.18 : 0.13;

    sub.frequency.setValueAtTime(startFreq, now);
    sub.frequency.exponentialRampToValueAtTime(endFreq, now + decay);

    subGain.gain.setValueAtTime(isHeavy ? 0.95 : isMedium ? 0.8 : 0.65, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + decay + 0.04);

    sub.connect(subGain);
    subGain.connect(masterGain);
    sub.start(now);
    sub.stop(now + decay + 0.05);

    // 3. MID-PUNCH BODY
    const body = ctx.createBufferSource();
    body.buffer = this.noiseBuffer;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(isHeavy ? 560 : 720, now);
    lowpass.frequency.exponentialRampToValueAtTime(110, now + 0.15);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(isHeavy ? 0.75 : 0.55, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.19 : 0.13));

    body.connect(lowpass);
    lowpass.connect(bodyGain);
    bodyGain.connect(masterGain);
    body.start(now);
    body.stop(now + 0.21);

    // 4. LEATHER GLOVE SNAP (Sharp crack)
    const snap = ctx.createBufferSource();
    snap.buffer = this.noiseBuffer;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(isHeavy ? 1500 : 2200, now);
    bandpass.Q.value = 1.2;

    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(isHeavy ? 0.55 : 0.6, now);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    snap.connect(bandpass);
    bandpass.connect(snapGain);
    snapGain.connect(masterGain);
    snap.start(now);
    snap.stop(now + 0.055);
  }

  private strikeBell(ctx: AudioContext, startTime: number, volume: number) {
    const harmonics = [
      { freq: 622, amp: 1.0, decay: 1.6 },
      { freq: 1244, amp: 0.45, decay: 1.2 },
      { freq: 1890, amp: 0.28, decay: 0.9 },
      { freq: 2510, amp: 0.18, decay: 0.65 },
    ];

    harmonics.forEach(({ freq, amp, decay }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(volume * amp, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0008, startTime + decay);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + decay + 0.05);
    });
  }

  playBell() {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Louder triple ring bell: DING-DING-DING
    this.strikeBell(ctx, now, 0.36);
    this.strikeBell(ctx, now + 0.18, 0.34);
    this.strikeBell(ctx, now + 0.36, 0.4);
  }
}

export const soundEngine = new SoundEngine();