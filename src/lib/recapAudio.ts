/**
 * Gentle Web Audio soundtrack controller for the interactive Semester Recap player
 * and Canvas MediaRecorder video export. Supports both a custom MP3/audio file
 * and a warm built-in worship-inspired ambient progression fallback.
 */

const CHORD_PROGRESSION = [
  // Cadd9: C3, G3, D4, E4
  [130.81, 196.0, 293.66, 329.63],
  // G/B: B2, G3, D4, G4
  [123.47, 196.0, 293.66, 392.0],
  // Am7: A2, E3, G3, C4, E4
  [110.0, 164.81, 196.0, 261.63, 329.63],
  // Fmaj7: F2, C3, E3, A3, C4
  [87.31, 130.81, 164.81, 220.0, 261.63],
  // C/E: E3, G3, C4, E4
  [164.81, 196.0, 261.63, 329.63],
  // Dm7: D3, A3, C4, F4
  [146.83, 220.0, 261.63, 349.23],
  // Gsus4 -> G: G2, D3, G3, C4
  [98.0, 146.83, 196.0, 261.63],
  // Cmaj7 resolve: C3, G3, B3, E4
  [130.81, 196.0, 246.94, 329.63],
];

const MELODY_NOTES = [
  523.25, 587.33, 659.25, 587.33,
  392.0, 493.88, 587.33, 493.88,
  523.25, 659.25, 783.99, 659.25,
  440.0, 523.25, 659.25, 523.25,
];

export class RecapAudioController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private chordTimer: number | null = null;
  private stepIndex = 0;
  private isPlaying = false;
  private isMuted = false;

  private audioEl: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private customObjectUrl: string | null = null;

  private ensureContext() {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = this.isMuted ? 0 : 0.45;
    master.connect(ctx.destination);

    const dest = ctx.createMediaStreamDestination();
    master.connect(dest);

    this.ctx = ctx;
    this.masterGain = master;
    this.streamDest = dest;
    return ctx;
  }

  public getAudioStream(): MediaStream | null {
    this.ensureContext();
    return this.streamDest?.stream || null;
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.45, this.ctx.currentTime, 0.08);
    }
    if (this.audioEl) {
      this.audioEl.muted = muted;
    }
  }

  public setCustomAudioFile(file: File | null) {
    this.stopCustomElement();
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }
    if (!file) return;

    this.customObjectUrl = URL.createObjectURL(file);
    const el = new Audio(this.customObjectUrl);
    el.loop = true;
    el.crossOrigin = 'anonymous';
    el.muted = this.isMuted;

    const ctx = this.ensureContext();
    this.mediaSource = ctx.createMediaElementSource(el);
    if (this.masterGain) {
      this.mediaSource.connect(this.masterGain);
    }
    this.audioEl = el;
  }

  public async start(resetTime = false) {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    this.isPlaying = true;

    if (this.audioEl) {
      this.stopAmbientSynth();
      if (resetTime) this.audioEl.currentTime = 0;
      try {
        await this.audioEl.play();
      } catch {
        // Fallback to synth if custom audio playback fails
        this.startAmbientSynth();
      }
      return;
    }

    this.startAmbientSynth();
  }

  public pause() {
    this.isPlaying = false;
    if (this.audioEl) {
      this.audioEl.pause();
    }
    this.stopAmbientSynth();
  }

  private startAmbientSynth() {
    this.stopAmbientSynth();
    if (!this.ctx || !this.masterGain) return;

    const playStep = () => {
      if (!this.isPlaying || !this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      const chord = CHORD_PROGRESSION[this.stepIndex % CHORD_PROGRESSION.length];
      const melodyFreq = MELODY_NOTES[this.stepIndex % MELODY_NOTES.length];

      // Warm low-pass pad voice per chord tone
      chord.forEach((freq, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(650, now);

        const peak = idx === 0 ? 0.14 : 0.065;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(peak, now + 0.55);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 3.1);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);

        osc.start(now);
        osc.stop(now + 3.2);
      });

      // Soft bell-like piano upper note
      const melOsc = this.ctx.createOscillator();
      const melGain = this.ctx.createGain();
      melOsc.type = 'sine';
      melOsc.frequency.setValueAtTime(melodyFreq, now + 0.2);
      melGain.gain.setValueAtTime(0.0001, now + 0.2);
      melGain.gain.linearRampToValueAtTime(0.055, now + 0.35);
      melGain.gain.exponentialRampToValueAtTime(0.0005, now + 2.4);
      melOsc.connect(melGain);
      melGain.connect(this.masterGain);
      melOsc.start(now + 0.2);
      melOsc.stop(now + 2.5);

      this.stepIndex += 1;
    };

    playStep();
    this.chordTimer = window.setInterval(playStep, 2600);
  }

  private stopAmbientSynth() {
    if (this.chordTimer !== null) {
      window.clearInterval(this.chordTimer);
      this.chordTimer = null;
    }
  }

  private stopCustomElement() {
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.src = '';
      this.audioEl = null;
    }
    if (this.mediaSource) {
      try {
        this.mediaSource.disconnect();
      } catch {
        // Ignore disconnect error if already detached
      }
      this.mediaSource = null;
    }
  }

  public dispose() {
    this.pause();
    this.stopCustomElement();
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
