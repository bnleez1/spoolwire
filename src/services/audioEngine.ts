import type { TrimSilenceLevel } from '../types/podcast';

export interface AudioEngineCallbacks {
  onTimeUpdate: (currentTime: number, duration: number, deltaListened: number, speedSaved: number, trimSaved: number) => void;
  onPlayStateChange: (isPlaying: boolean, isBuffering: boolean) => void;
  onEnded: () => void;
  onError: (message: string) => void;
  onTrimSilenceActive?: (active: boolean) => void;
  onMediaAction?: (action: 'play' | 'pause' | 'seekbackward' | 'seekforward' | 'nexttrack' | 'previoustrack' | 'seekto', seekTime?: number) => void;
}

const TRIM_CONFIG: Record<
  Exclude<TrimSilenceLevel, 'off'>,
  { rmsThreshold: number; boostMultiplier: number; holdFrames: number }
> = {
  mild: { rmsThreshold: 0.012, boostMultiplier: 1.45, holdFrames: 6 },
  medium: { rmsThreshold: 0.02, boostMultiplier: 1.85, holdFrames: 4 },
  aggressive: { rmsThreshold: 0.032, boostMultiplier: 2.35, holdFrames: 3 },
};

class PodcastAudioEngine {
  private corsAudio: HTMLAudioElement;
  private directAudio: HTMLAudioElement;
  private audio: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private highpass: BiquadFilterNode | null = null;
  private presenceEq: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private makeupGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private webAudioAvailable = false;
  private usingCorsMode = false;

  private callbacks: AudioEngineCallbacks | null = null;
  private baseSpeed = 1.0;
  private baseVolume = 1.0;
  private voiceBoost = false;
  private trimSilence: TrimSilenceLevel = 'off';
  private trimActive = false;
  private silentFrames = 0;
  private trimInterval: number | null = null;

  private lastTickTime = 0;
  private lastPosition = 0;
  private pendingStartPosition = 0;
  private pendingAutoplay = false;
  private loadGeneration = 0;
  private currentBlobUrl: string | null = null;
  private currentSrc = '';
  private retriedWithoutCors = false;
  private fadeMultiplier = 1.0;

  constructor() {
    this.corsAudio = new Audio();
    this.corsAudio.preload = 'metadata';
    this.corsAudio.crossOrigin = 'anonymous';

    this.directAudio = new Audio();
    this.directAudio.preload = 'metadata';

    this.audio = this.directAudio;
    this.bindAudioEvents(this.corsAudio);
    this.bindAudioEvents(this.directAudio);
  }

  public init(callbacks: AudioEngineCallbacks): void {
    this.callbacks = callbacks;
    this.setupMediaSessionHandlers();
  }

  private deactivateElement(el: HTMLAudioElement): void {
    el.pause();
    el.removeAttribute('src');
    el.load();
  }

  private bindAudioEvents(el: HTMLAudioElement): void {
    el.addEventListener('playing', () => {
      if (el !== this.audio) return;
      this.lastTickTime = performance.now();
      this.lastPosition = el.currentTime;
      this.callbacks?.onPlayStateChange(true, false);
      this.updateMediaSessionPlaybackState('playing');
      this.startTrimLoop();
    });

    el.addEventListener('pause', () => {
      if (el !== this.audio) return;
      this.stopTrimLoop();
      // When an episode finishes, browsers fire `pause` right before `ended`.
      // Let `ended` drive the transition cleanly without triggering pause-sync races.
      if (el.ended) return;
      this.callbacks?.onPlayStateChange(false, false);
      this.updateMediaSessionPlaybackState('paused');
    });

    el.addEventListener('waiting', () => {
      if (el !== this.audio) return;
      this.callbacks?.onPlayStateChange(!el.paused, true);
    });

    el.addEventListener('canplay', () => {
      if (el !== this.audio) return;
      if (el.paused && this.pendingAutoplay) return;
      this.callbacks?.onPlayStateChange(!el.paused, false);
    });

    el.addEventListener('timeupdate', () => {
      if (el !== this.audio) return;
      const now = performance.now();
      const pos = el.currentTime;
      const dur = Number.isFinite(el.duration) ? el.duration : 0;

      let deltaListened = 0;
      let speedSaved = 0;
      let trimSaved = 0;

      if (!el.paused && this.lastTickTime > 0) {
        const wallDelta = Math.min((now - this.lastTickTime) / 1000, 2.0);
        const mediaDelta = Math.max(0, pos - this.lastPosition);
        if (wallDelta > 0 && mediaDelta >= 0 && mediaDelta < 8) {
          deltaListened = wallDelta;
          if (this.baseSpeed > 1.0) {
            speedSaved = Math.max(0, wallDelta * (this.baseSpeed - 1.0));
          }
          if (this.trimActive && el.playbackRate > this.baseSpeed) {
            trimSaved = Math.max(0, wallDelta * (el.playbackRate - this.baseSpeed));
          }
        }
      }

      this.lastTickTime = now;
      this.lastPosition = pos;
      this.callbacks?.onTimeUpdate(pos, dur, deltaListened, speedSaved, trimSaved);
      this.updateMediaSessionPosition(pos, dur);
    });

    el.addEventListener('ended', () => {
      if (el !== this.audio) return;
      this.stopTrimLoop();
      this.updateMediaSessionPlaybackState('paused');
      this.callbacks?.onEnded();
    });

    el.addEventListener('error', () => {
      if (el !== this.audio) return;
      const gen = this.loadGeneration;
      // If CORS mode failed on a remote podcast CDN, seamlessly switch to directAudio
      // (which is never captured by Web Audio createMediaElementSource, avoiding CORS silence).
      if (this.usingCorsMode && !this.retriedWithoutCors && this.currentSrc && !this.currentBlobUrl) {
        void this.retryWithoutCors(gen).catch((err) => {
          if (gen === this.loadGeneration) {
            this.callbacks?.onError(
              err instanceof Error ? err.message : 'Unable to load audio stream'
            );
          }
        });
        return;
      }
      const err = el.error;
      if (!err) return;
      this.callbacks?.onError(err.message || 'Unable to load audio stream');
    });
  }

  private ensureWebAudioGraph(): void {
    if (!this.usingCorsMode || this.audio !== this.corsAudio || this.webAudioAvailable) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      try {
        this.ctx = new AudioCtx({ latencyHint: 'playback' });
      } catch {
        this.ctx = new AudioCtx();
      }
      this.sourceNode = this.ctx.createMediaElementSource(this.corsAudio);

      this.highpass = this.ctx.createBiquadFilter();
      this.highpass.type = 'highpass';
      this.highpass.frequency.value = 85;

      this.presenceEq = this.ctx.createBiquadFilter();
      this.presenceEq.type = 'peaking';
      this.presenceEq.frequency.value = 2800;
      this.presenceEq.Q.value = 1.1;
      this.presenceEq.gain.value = 0;

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -24;
      this.compressor.knee.value = 20;
      this.compressor.ratio.value = 4.5;
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.15;

      this.makeupGain = this.ctx.createGain();
      this.makeupGain.gain.value = 1.0;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;

      this.sourceNode.connect(this.highpass);
      this.highpass.connect(this.presenceEq);
      this.presenceEq.connect(this.compressor);
      this.compressor.connect(this.makeupGain);
      this.makeupGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.webAudioAvailable = true;
      this.applyVoiceBoostNodes();
    } catch {
      this.webAudioAvailable = false;
    }
  }

  private applyVoiceBoostNodes(): void {
    if (!this.webAudioAvailable || !this.ctx || !this.presenceEq || !this.compressor || !this.makeupGain || !this.highpass) {
      return;
    }
    const now = this.ctx.currentTime;
    if (this.voiceBoost) {
      this.highpass.frequency.setTargetAtTime(90, now, 0.05);
      this.presenceEq.gain.setTargetAtTime(4.5, now, 0.05);
      this.compressor.threshold.setTargetAtTime(-24, now, 0.05);
      this.compressor.ratio.setTargetAtTime(4.5, now, 0.05);
      this.makeupGain.gain.setTargetAtTime(1.45, now, 0.05);
    } else {
      this.highpass.frequency.setTargetAtTime(20, now, 0.05);
      this.presenceEq.gain.setTargetAtTime(0, now, 0.05);
      this.compressor.threshold.setTargetAtTime(0, now, 0.05);
      this.compressor.ratio.setTargetAtTime(1, now, 0.05);
      this.makeupGain.gain.setTargetAtTime(1.0, now, 0.05);
    }
  }

  private startTrimLoop(): void {
    this.stopTrimLoop();
    if (this.trimSilence === 'off' || !this.usingCorsMode || this.audio !== this.corsAudio || !this.webAudioAvailable || !this.analyser) return;

    const buffer = new Float32Array(this.analyser.fftSize);
    this.trimInterval = window.setInterval(() => {
      if (this.audio.paused || this.trimSilence === 'off' || !this.analyser) {
        this.setTrimActive(false);
        return;
      }
      const cfg = TRIM_CONFIG[this.trimSilence];
      this.analyser.getFloatTimeDomainData(buffer);
      let sum = 0;
      for (let i = 0; i < buffer.length; i++) {
        sum += buffer[i] * buffer[i];
      }
      const rms = Math.sqrt(sum / buffer.length);

      if (rms < cfg.rmsThreshold) {
        this.silentFrames++;
        if (this.silentFrames >= cfg.holdFrames) {
          const targetRate = Math.min(3.5, this.baseSpeed * cfg.boostMultiplier);
          if (Math.abs(this.audio.playbackRate - targetRate) > 0.05) {
            this.audio.playbackRate = targetRate;
          }
          this.setTrimActive(true);
        }
      } else {
        this.silentFrames = 0;
        if (this.trimActive || Math.abs(this.audio.playbackRate - this.baseSpeed) > 0.02) {
          this.audio.playbackRate = this.baseSpeed;
        }
        this.setTrimActive(false);
      }
    }, 65);
  }

  private stopTrimLoop(): void {
    if (this.trimInterval !== null) {
      clearInterval(this.trimInterval);
      this.trimInterval = null;
    }
    this.silentFrames = 0;
    this.setTrimActive(false);
    if (Math.abs(this.audio.playbackRate - this.baseSpeed) > 0.02) {
      this.audio.playbackRate = this.baseSpeed;
    }
  }

  private setTrimActive(active: boolean): void {
    if (this.trimActive !== active) {
      this.trimActive = active;
      this.callbacks?.onTrimSilenceActive?.(active);
    }
  }

  private applyPendingSeek(targetEl: HTMLAudioElement, targetPos: number, gen: number): void {
    if (targetPos <= 0) return;
    const setPos = () => {
      if (gen !== this.loadGeneration || targetEl !== this.audio) return;
      const dur = targetEl.duration;
      if (Number.isFinite(dur) && dur > 0) {
        if (targetPos < dur - 1) {
          targetEl.currentTime = targetPos;
        }
      } else {
        targetEl.currentTime = targetPos;
      }
    };
    if (targetEl.readyState >= 1) {
      setPos();
    } else {
      targetEl.addEventListener('loadedmetadata', setPos, { once: true });
    }
  }

  private async retryWithoutCors(gen: number): Promise<void> {
    if (
      gen !== this.loadGeneration ||
      this.retriedWithoutCors ||
      !this.currentSrc ||
      this.currentBlobUrl
    ) {
      return;
    }
    this.retriedWithoutCors = true;
    this.usingCorsMode = false;
    this.stopTrimLoop();

    // Switch to directAudio (never attached to MediaElementAudioSourceNode) so Chromium
    // plays full-volume native audio instead of outputting CORS-tainted zeroes.
    const previous = this.audio;
    this.audio = this.directAudio;
    if (previous !== this.directAudio) {
      this.deactivateElement(previous);
    }
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }

    const resumePos = this.pendingStartPosition;
    this.directAudio.crossOrigin = null;
    this.directAudio.removeAttribute('crossorigin');
    this.directAudio.src = this.currentSrc;
    this.directAudio.load();
    this.applyPendingSeek(this.directAudio, resumePos, gen);
    this.directAudio.playbackRate = this.baseSpeed;
    this.directAudio.volume = Math.max(0, Math.min(1, this.baseVolume * this.fadeMultiplier));
    if (this.pendingAutoplay) {
      await this.play();
    }
  }

  public async loadAndPlay(
    url: string,
    options: {
      blob?: Blob;
      startPosition?: number;
      autoplay?: boolean;
      speed?: number;
      volume?: number;
      voiceBoost?: boolean;
      trimSilence?: TrimSilenceLevel;
      metadata?: { title: string; artist: string; album: string; artwork?: string };
    }
  ): Promise<void> {
    const gen = ++this.loadGeneration;
    this.stopTrimLoop();
    if (this.currentBlobUrl) {
      URL.revokeObjectURL(this.currentBlobUrl);
      this.currentBlobUrl = null;
    }

    const startPos = options.startPosition && options.startPosition > 0 ? options.startPosition : 0;
    this.retriedWithoutCors = false;
    this.currentSrc = url;
    this.fadeMultiplier = 1.0;
    this.lastPosition = startPos;
    this.lastTickTime = 0;
    this.pendingStartPosition = startPos;
    this.pendingAutoplay = options.autoplay !== false;

    const needsCors =
      Boolean(options.blob) ||
      Boolean(options.voiceBoost) ||
      Boolean(options.trimSilence && options.trimSilence !== 'off');

    const nextEl = needsCors ? this.corsAudio : this.directAudio;
    const prevEl = this.audio;
    this.audio = nextEl;
    if (prevEl !== nextEl) {
      this.deactivateElement(prevEl);
    }

    if (options.blob) {
      this.currentBlobUrl = URL.createObjectURL(options.blob);
      this.usingCorsMode = true;
      this.corsAudio.crossOrigin = 'anonymous';
      this.corsAudio.src = this.currentBlobUrl;
    } else if (needsCors) {
      this.usingCorsMode = true;
      this.corsAudio.crossOrigin = 'anonymous';
      this.corsAudio.src = url;
    } else {
      this.usingCorsMode = false;
      this.directAudio.crossOrigin = null;
      this.directAudio.removeAttribute('crossorigin');
      this.directAudio.src = url;
      if (this.ctx && this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      }
    }

    if (typeof options.speed === 'number') this.setSpeed(options.speed);
    if (typeof options.volume === 'number') this.setVolume(options.volume);
    if (typeof options.voiceBoost === 'boolean') this.setVoiceBoost(options.voiceBoost);
    if (options.trimSilence) this.setTrimSilence(options.trimSilence);

    this.audio.load();
    this.applyPendingSeek(this.audio, startPos, gen);

    if (options.metadata) {
      this.updateMediaSessionMetadata(options.metadata);
    }

    if (this.pendingAutoplay) {
      try {
        await this.play();
      } catch (err) {
        if (
          gen === this.loadGeneration &&
          this.usingCorsMode &&
          !this.retriedWithoutCors &&
          !this.currentBlobUrl
        ) {
          await this.retryWithoutCors(gen);
          return;
        }
        if (gen === this.loadGeneration && this.retriedWithoutCors) {
          return;
        }
        throw err;
      }
    }
  }

  public async play(): Promise<void> {
    if (
      this.audio === this.corsAudio &&
      (this.voiceBoost || this.trimSilence !== 'off') &&
      this.usingCorsMode
    ) {
      this.ensureWebAudioGraph();
      if (this.ctx && this.ctx.state === 'suspended') {
        await this.ctx.resume().catch(() => {});
      }
    }
    this.audio.playbackRate = this.baseSpeed;
    this.audio.volume = Math.max(0, Math.min(1, this.baseVolume * this.fadeMultiplier));
    await this.audio.play();
  }

  public pause(): void {
    this.audio.pause();
  }

  public seek(seconds: number): void {
    const dur = Number.isFinite(this.audio.duration) ? this.audio.duration : Infinity;
    const clamped = Math.max(0, Math.min(seconds, dur));
    this.audio.currentTime = clamped;
    this.lastPosition = clamped;
    this.lastTickTime = performance.now();
  }

  public setSpeed(speed: number): void {
    this.baseSpeed = Math.max(0.5, Math.min(3.0, Number(speed.toFixed(2))));
    if (!this.trimActive) {
      this.audio.playbackRate = this.baseSpeed;
    }
  }

  public setVolume(volume: number): void {
    this.baseVolume = Math.max(0, Math.min(1, volume));
    this.audio.volume = Math.max(0, Math.min(1, this.baseVolume * this.fadeMultiplier));
  }

  public setFadeMultiplier(multiplier: number): void {
    this.fadeMultiplier = Math.max(0, Math.min(1, multiplier));
    this.audio.volume = Math.max(0, Math.min(1, this.baseVolume * this.fadeMultiplier));
  }

  public setVoiceBoost(enabled: boolean): void {
    this.voiceBoost = enabled;
    if (enabled && this.usingCorsMode) {
      this.ensureWebAudioGraph();
    }
    this.applyVoiceBoostNodes();
  }

  public setTrimSilence(level: TrimSilenceLevel): void {
    this.trimSilence = level;
    if (level !== 'off' && this.usingCorsMode) {
      this.ensureWebAudioGraph();
    }
    if (level === 'off') {
      this.stopTrimLoop();
    } else if (!this.audio.paused) {
      this.startTrimLoop();
    }
  }

  public getCurrentTime(): number {
    return this.audio.currentTime || 0;
  }

  public getDuration(): number {
    return Number.isFinite(this.audio.duration) ? this.audio.duration : 0;
  }

  private setupMediaSessionHandlers(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const safeBind = (action: MediaSessionAction, handler: MediaSessionActionHandler) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Not all actions supported on all platforms
      }
    };

    safeBind('play', () => this.callbacks?.onMediaAction?.('play'));
    safeBind('pause', () => this.callbacks?.onMediaAction?.('pause'));
    safeBind('seekbackward', () => this.callbacks?.onMediaAction?.('seekbackward'));
    safeBind('seekforward', () => this.callbacks?.onMediaAction?.('seekforward'));
    safeBind('previoustrack', () => this.callbacks?.onMediaAction?.('previoustrack'));
    safeBind('nexttrack', () => this.callbacks?.onMediaAction?.('nexttrack'));
    safeBind('seekto', (details) => {
      if (typeof details.seekTime === 'number') {
        this.callbacks?.onMediaAction?.('seekto', details.seekTime);
      }
    });
  }

  public updateMediaSessionMetadata(meta: {
    title: string;
    artist: string;
    album: string;
    artwork?: string;
  }): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: meta.title,
        artist: meta.artist,
        album: meta.album,
        artwork: meta.artwork
          ? [
              { src: meta.artwork, sizes: '512x512', type: 'image/jpeg' },
              { src: meta.artwork, sizes: '256x256', type: 'image/png' },
            ]
          : [],
      });
    } catch {
      // Ignore MediaMetadata errors
    }
  }

  private updateMediaSessionPlaybackState(state: MediaSessionPlaybackState): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = state;
    } catch {
      // Ignore
    }
  }

  private updateMediaSessionPosition(position: number, duration: number): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (!duration || !Number.isFinite(duration) || position > duration) return;
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: this.audio.playbackRate || 1,
        position: Math.max(0, position),
      });
    } catch {
      // Ignore
    }
  }
}

export const audioEngine = new PodcastAudioEngine();
