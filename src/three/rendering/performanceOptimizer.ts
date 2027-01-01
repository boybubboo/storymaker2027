import { useEffect, useState } from 'react';

export type PerformanceProfileId = 'animate' | 'balanced' | 'cinema';

export interface PerformanceOptimizerConfig {
  profile: PerformanceProfileId;
  /** Viewport DPR multiplier (0.75..2.0) */
  pixelRatioScale: number;
  /** Target FPS for the live dynamic grass governor */
  grassTargetFps: 30 | 60 | 90 | 120;
  /** Null = auto-govern grass scale; 0.35..1.0 = locked manual scale */
  grassScaleOverride: number | null;
  /** Cache static shadows while animating */
  freezeStaticShadows: boolean;
  /** Pause background foliage wind while animating */
  pauseWindSway: boolean;
  /** Auto-sharpen when camera/timeline stops moving */
  autoSharpenWhenIdle: boolean;
}

export interface GpuAdapterStatus {
  backend: 'webgpu' | 'webgl' | 'unknown';
  isFallback: boolean;
  label: string;
}

export const PERFORMANCE_PROFILES: Record<
  PerformanceProfileId,
  Omit<PerformanceOptimizerConfig, 'profile'>
> = {
  animate: {
    pixelRatioScale: 1.0,
    grassTargetFps: 60,
    grassScaleOverride: 0.65,
    freezeStaticShadows: true,
    pauseWindSway: true,
    autoSharpenWhenIdle: true,
  },
  balanced: {
    pixelRatioScale: 1.25,
    grassTargetFps: 60,
    grassScaleOverride: null,
    freezeStaticShadows: false,
    pauseWindSway: false,
    autoSharpenWhenIdle: true,
  },
  cinema: {
    pixelRatioScale: 2.0,
    grassTargetFps: 120,
    grassScaleOverride: 1.0,
    freezeStaticShadows: false,
    pauseWindSway: false,
    autoSharpenWhenIdle: false,
  },
};

const STORAGE_KEY = 'storymaker.perfOptimizer.v1';

const DEFAULT_CONFIG: PerformanceOptimizerConfig = {
  profile: 'balanced',
  ...PERFORMANCE_PROFILES.balanced,
};

let currentConfig: PerformanceOptimizerConfig = (() => {
  if (typeof window === 'undefined') return { ...DEFAULT_CONFIG };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw) as Partial<PerformanceOptimizerConfig>;
    return { ...DEFAULT_CONFIG, ...parsed };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
})();

let currentGpuStatus: GpuAdapterStatus = {
  backend: 'unknown',
  isFallback: false,
  label: 'Detecting GPU…',
};

const listeners = new Set<() => void>();
const emit = () => {
  listeners.forEach((fn) => fn());
};

export function getPerformanceOptimizerConfig(): PerformanceOptimizerConfig {
  return currentConfig;
}

export function updatePerformanceOptimizerConfig(
  patch: Partial<PerformanceOptimizerConfig>
): void {
  currentConfig = { ...currentConfig, ...patch };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(currentConfig));
  } catch {
    // ignore quota errors
  }
  emit();
}

export function applyPerformanceProfile(profile: PerformanceProfileId): void {
  updatePerformanceOptimizerConfig({
    profile,
    ...PERFORMANCE_PROFILES[profile],
  });
}

export function getGpuAdapterStatus(): GpuAdapterStatus {
  return currentGpuStatus;
}

export function setGpuAdapterStatus(status: GpuAdapterStatus): void {
  if (
    currentGpuStatus.backend === status.backend &&
    currentGpuStatus.isFallback === status.isFallback &&
    currentGpuStatus.label === status.label
  ) {
    return;
  }
  currentGpuStatus = status;
  emit();
}

export function usePerformanceOptimizer(): PerformanceOptimizerConfig {
  const [cfg, setCfg] = useState<PerformanceOptimizerConfig>(currentConfig);
  useEffect(() => {
    const sync = () => setCfg(currentConfig);
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);
  return cfg;
}

export function useGpuAdapterStatus(): GpuAdapterStatus {
  const [status, setStatus] = useState<GpuAdapterStatus>(currentGpuStatus);
  useEffect(() => {
    const sync = () => setStatus(currentGpuStatus);
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);
  return status;
}

/** Probe navigator.gpu adapter info so the user knows immediately if their RTX GPU is active. */
export async function probeWebGpuAdapterLabel(): Promise<GpuAdapterStatus> {
  try {
    const nav = navigator as Navigator & {
      gpu?: {
        requestAdapter: (opts?: { powerPreference?: string }) => Promise<{
          isFallbackAdapter?: boolean;
          info?: { vendor?: string; architecture?: string; description?: string; device?: string };
        } | null>;
      };
    };
    if (!nav.gpu) {
      return { backend: 'webgl', isFallback: true, label: 'WebGL Fallback' };
    }
    const adapter = await nav.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) {
      return { backend: 'webgl', isFallback: true, label: 'WebGL Fallback' };
    }
    const info = adapter.info;
    const rawLabel =
      info?.description ||
      [info?.vendor, info?.device || info?.architecture].filter(Boolean).join(' ') ||
      'WebGPU Discrete GPU';
    const isFallback = Boolean((adapter as { isFallbackAdapter?: boolean }).isFallbackAdapter);
    const status: GpuAdapterStatus = {
      backend: 'webgpu',
      isFallback,
      label: isFallback ? `Software (${rawLabel})` : rawLabel,
    };
    setGpuAdapterStatus(status);
    return status;
  } catch {
    const fallback: GpuAdapterStatus = {
      backend: 'webgl',
      isFallback: true,
      label: 'WebGL Fallback',
    };
    setGpuAdapterStatus(fallback);
    return fallback;
  }
}
