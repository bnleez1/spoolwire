import { describe, it, expect, vi, beforeEach } from 'vitest';
import { audioEngine } from '../src/services/audioEngine';

describe('PodcastAudioEngine episode transition & CORS fallback', () => {
  const getAudioEl = () =>
    (audioEngine as unknown as { audio: HTMLAudioElement }).audio;

  beforeEach(() => {
    vi.restoreAllMocks();
    const el = getAudioEl();
    el.pause = vi.fn();
    el.load = vi.fn();
    el.play = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(el, 'duration', { value: 1800, configurable: true });
    Object.defineProperty(el, 'ended', { value: false, configurable: true });
    Object.defineProperty(el, 'readyState', { value: 1, configurable: true });
  });

  it('does not set crossOrigin on remote streams when audio DSP effects are off', async () => {
    const el = getAudioEl();

    await audioEngine.loadAndPlay('https://cdn.example.com/ep2.mp3', {
      startPosition: 0,
      autoplay: true,
      voiceBoost: false,
      trimSilence: 'off',
    });

    expect(el.crossOrigin).toBeNull();
    expect(el.getAttribute('crossorigin')).toBeNull();
    expect(el.play).toHaveBeenCalledTimes(1);
  });

  it('resets stale previous-episode position to 0 when retrying a fresh episode without CORS', async () => {
    const el = getAudioEl();

    // Simulate Episode 1 playing and reaching 1799s at conclusion
    await audioEngine.loadAndPlay('https://cdn.example.com/ep1.mp3', {
      startPosition: 1200,
      autoplay: true,
      voiceBoost: true,
    });
    expect(el.currentTime).toBe(1200);
    el.currentTime = 1799;
    el.dispatchEvent(new Event('timeupdate'));

    // Simulate Episode 2 (fresh, startPosition: 0) failing CORS on first play() and succeeding on retry
    const playMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('CORS blocked'))
      .mockResolvedValueOnce(undefined);
    el.play = playMock;
    el.currentTime = 0;

    await audioEngine.loadAndPlay('https://cdn.example.com/ep2.mp3', {
      startPosition: 0,
      autoplay: true,
      voiceBoost: true,
    });

    expect(playMock).toHaveBeenCalledTimes(2);
    expect(el.crossOrigin).toBeNull();
    // Must NOT carry over 1799s from Episode 1 onto Episode 2
    expect(el.currentTime).toBe(0);
  });

  it('does not emit pause state change when browser fires pause right before ended', () => {
    const el = getAudioEl();
    const onPlayStateChange = vi.fn();
    const onEnded = vi.fn();

    audioEngine.init({
      onTimeUpdate: vi.fn(),
      onPlayStateChange,
      onEnded,
      onError: vi.fn(),
    });

    Object.defineProperty(el, 'ended', { value: true, configurable: true });
    el.dispatchEvent(new Event('pause'));
    el.dispatchEvent(new Event('ended'));

    expect(onPlayStateChange).not.toHaveBeenCalled();
    expect(onEnded).toHaveBeenCalledTimes(1);
  });
});
