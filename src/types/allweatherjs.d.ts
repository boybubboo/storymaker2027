declare module 'allweatherjs' {
  import type * as THREE from 'three';

  export function createWeather(options?: Record<string, unknown>): {
    update(dt: number, position?: THREE.Vector3): Record<string, unknown>;
    set(preset: string): void;
    setHour?(hour: number): void;
    setSeason?(season: string): void;
    setCloud?(v: number): void;
    setRain?(v: number): void;
    setSnow?(v: number): void;
    setFog?(v: number): void;
    setWind?(v: number): void;
  };
  export function prepareSky(): Promise<unknown>;
  export function createTornado(options?: Record<string, unknown>): Promise<{
    setTime(seconds: number): Record<string, unknown>;
    applyTo(state: Record<string, unknown>, position: THREE.Vector3 | null, out?: Record<string, unknown>): Record<string, unknown>;
    update(camera: THREE.Camera, state: Record<string, unknown>, opts?: { height?: number; air?: THREE.FogExp2 | THREE.Fog | null }): void;
    dispose(): void;
  }>;
}

declare module 'allweatherjs/weather' {
  import type * as THREE from 'three';
  export function createWeather(options?: Record<string, unknown>): {
    update(dt: number, position?: THREE.Vector3): Record<string, unknown>;
    set(preset: string): void;
  };
}

declare module 'allweatherjs/precipitation' {
  import type * as THREE from 'three';
  export function createPrecipitation(options?: {
    scene: THREE.Object3D;
    quality?: 'low' | 'medium' | 'high';
    seed?: number;
    groundAt?: (x: number, z: number) => number;
    roofAt?: (x: number, z: number) => number | null;
    volume?: { radius: number; above: number; below: number };
    rainDensity?: number;
    snowDensity?: number;
    dropDiameters?: [number, number];
    exposure?: number;
  }): {
    update(
      camera: THREE.Camera,
      weather: {
        time?: number;
        rain?: number;
        snow?: number;
        wetness?: number;
        windX?: number;
        windZ?: number;
        wind?: number;
        season?: number | string;
      },
      dt?: number
    ): void;
    dispose(): void;
  };
}

declare module 'allweatherjs/lightning' {
  import type * as THREE from 'three';
  export function createLightning(options?: {
    scene: THREE.Object3D;
    seed?: number;
    groundAt?: (x: number, z: number) => number;
  }): {
    update(camera: THREE.Camera, state: Record<string, unknown>): void;
    dispose(): void;
  };
}

declare module 'allweatherjs/mist' {
  import type * as THREE from 'three';
  export function createMistBanks(options?: {
    scene: THREE.Object3D;
    groundAt: (x: number, z: number) => number;
    origin?: { x: number; z: number };
    radius?: number;
    count?: number;
    seed?: number;
  }): {
    update(camera: THREE.Camera, state: { time: number; night: number; speed: number }, amount?: number): void;
    dispose(): void;
  };
}

declare module 'allweatherjs/tornado' {
  import type * as THREE from 'three';
  export function createTornado(options?: Record<string, unknown>): Promise<{
    setTime(seconds: number): Record<string, unknown>;
    applyTo(state: Record<string, unknown>, position: THREE.Vector3 | null, out?: Record<string, unknown>): Record<string, unknown>;
    update(camera: THREE.Camera, state: Record<string, unknown>, opts?: { height?: number; air?: THREE.FogExp2 | THREE.Fog | null }): void;
    dispose(): void;
  }>;
}
