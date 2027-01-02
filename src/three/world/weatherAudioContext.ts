/**
 * Lightweight shared AudioContext holder for AllWeatherJS procedural spatial weather sound.
 * Kept in a zero-dependency module so UI buttons can unlock Web Audio synchronously
 * inside a user click gesture without statically importing `allweatherjs`.
 */

let sharedCtx: AudioContext | null = null;

function resolveAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

export function isWeatherAudioSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(resolveAudioContextCtor() && typeof AudioWorkletNode !== 'undefined');
}

export function getSharedWeatherAudioContext(): AudioContext | null {
  if (sharedCtx && sharedCtx.state === 'closed') {
    sharedCtx = null;
  }
  return sharedCtx;
}

/**
 * Call synchronously inside a click/pointer handler when the user enables Weather Sound.
 */
export function unlockWeatherAudioContext(): AudioContext | null {
  if (!isWeatherAudioSupported()) return null;
  if (!sharedCtx || sharedCtx.state === 'closed') {
    const Ctor = resolveAudioContextCtor();
    if (!Ctor) return null;
    try {
      sharedCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}
