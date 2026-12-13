/**
 * Clean audio controller for a user-selected MP3/audio track in the visual reel player
 * and Canvas MediaRecorder export (no synthetic oscillator chords).
 */
export class RecapAudioController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private customObjectUrl: string | null = null;
  private isMuted = false;

  private ensureContext() {
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = this.isMuted ? 0 : 0.9;
    master.connect(ctx.destination);

    const dest = ctx.createMediaStreamDestination();
    master.connect(dest);

    this.ctx = ctx;
    this.masterGain = master;
    this.streamDest = dest;
    return ctx;
  }

  public getAudioStream(): MediaStream | null {
    if (!this.audioEl) return null;
    this.ensureContext();
    return this.streamDest?.stream || null;
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.08);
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
    if (!this.audioEl) return;
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (resetTime) this.audioEl.currentTime = 0;
    try {
      await this.audioEl.play();
    } catch {
      // Autoplay blocked or unreadable track
    }
  }

  public pause() {
    if (this.audioEl) {
      this.audioEl.pause();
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
        // Ignore already detached node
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
