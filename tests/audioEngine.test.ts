import { describe, it, expect, vi, beforeEach } from 'vitest';
import { audioEngine } from '../src/services/audioEngine';

describe('PodcastAudioEngine episode transition & CORS fallback', () => {
  const getInternals = () =>
    audioEngine as unknown as {
      corsAudio: HTMLAudioElement;
      directAudio: HTMLAudioElement;
      audio: HTMLAudioElement;
    };

  const prepEl = (el: HTMLAudioElement) => {
    el.pause = vi.fn();
    el.load = vi.fn();
    el.play = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(el, 'duration', { value: 1800, configurable: true });
    Object.defineProperty(el, 'ended', { value: false, configurable: true });
    Object.defineProperty(el, 'readyState', { value: 1, configurable: true });
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    const { corsAudio, directAudio } = getInternals();
    prepEl(corsAudio);
    prepEl(directAudio);
  });

  it('uses directAudio without crossOrigin on remote streams when audio DSP effects are off', async () => {
    const internals = getInternals();

    await audioEngine.loadAndPlay('https://cdn.example.com/ep2.mp3', {
      startPosition: 0,
      autoplay: true,
      voiceBoost: false,
      trimSilence: 'off',
    });

    expect(internals.audio).toBe(internals.directAudio);
    expect(internals.directAudio.crossOrigin).toBeNull();
    expect(internals.directAudio.getAttribute('crossorigin')).toBeNull();
    expect(internals.directAudio.play).toHaveBeenCalledTimes(1);
  });

  it('switches to un-captured directAudio and resets stale position when a non-CORS episode follows a CORS episode with Voice Boost', async () => {
    const internals = getInternals();

    // Episode 1 plays via corsAudio (Voice Boost enabled) and reaches 1799s at conclusion
    await audioEngine.loadAndPlay('https://cors-cdn.example.com/ep1.mp3', {
      startPosition: 1200,
      autoplay: true,
      voiceBoost: true,
    });
    expect(internals.audio).toBe(internals.corsAudio);
    expect(internals.corsAudio.currentTime).toBe(1200);
    internals.corsAudio.currentTime = 1799;
    internals.corsAudio.dispatchEvent(new Event('timeupdate'));

    // Episode 2 (fresh, startPosition: 0) fails CORS on corsAudio -> must switch to directAudio
    internals.corsAudio.play = vi.fn().mockRejectedValueOnce(new Error('CORS blocked'));
    internals.directAudio.play = vi.fn().mockResolvedValueOnce(undefined);
    internals.directAudio.currentTime = 0;

    await audioEngine.loadAndPlay('http://non-cors-cdn.example.com/ep2.mp3', {
      startPosition: 0,
      autoplay: true,
      voiceBoost: true,
    });

    expect(internals.audio).toBe(internals.directAudio);
    expect(internals.corsAudio.pause).toHaveBeenCalled();
    expect(internals.directAudio.crossOrigin).toBeNull();
    expect(internals.directAudio.play).toHaveBeenCalledTimes(1);
    // Must NOT carry over 1799s from Episode 1 onto Episode 2
    expect(internals.directAudio.currentTime).toBe(0);
  });

  it('ignores events from inactive audio element and suppresses pause before ended', () => {
    const internals = getInternals();
    const onPlayStateChange = vi.fn();
    const onEnded = vi.fn();

    audioEngine.init({
      onTimeUpdate: vi.fn(),
      onPlayStateChange,
      onEnded,
      onError: vi.fn(),
    });

    internals.audio = internals.directAudio;

    // Inactive corsAudio events must be ignored
    internals.corsAudio.dispatchEvent(new Event('ended'));
    expect(onEnded).not.toHaveBeenCalled();

    // Active directAudio pause right before ended must not fire pause callback
    Object.defineProperty(internals.directAudio, 'ended', { value: true, configurable: true });
    internals.directAudio.dispatchEvent(new Event('pause'));
    internals.directAudio.dispatchEvent(new Event('ended'));

    expect(onPlayStateChange).not.toHaveBeenCalled();
    expect(onEnded).toHaveBeenCalledTimes(1);
  });
});
