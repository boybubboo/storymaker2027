import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  GrassExtraPropKind,
  GrassExtraPropSlot,
  GrassFieldConfig,
  GrassVarietyKind,
  GrassVarietySlot,
} from '../../types/maker';
import { createGrassFloraSpecimenGeometry } from './grassEcosystemProps';
import { forceReleaseRendererContext, probeHardwareWebGL2 } from '../rendering/webglUtils';

export type GrassStudioPreviewMode = 'blade' | 'clump' | 'preset';

export interface GrassStudioPreviewState {
  mode: GrassStudioPreviewMode;
  config: GrassFieldConfig;
  varieties: GrassVarietySlot[];
  extraProps: GrassExtraPropSlot[];
  focusedFloraKind?: GrassVarietyKind | GrassExtraPropKind | null;
  soloFloraInspect?: boolean;
}

const MAX_CLUMP_BLADES = 84;
const BLADE_SEGMENTS_Y = 20;

function seededRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function bladeNoiseStyleToCode(style?: GrassFieldConfig['bladeNoiseStyle']): number {
  if (style === 'none') return 0.0;
  if (style === 'grunge') return 2.0;
  if (style === 'grain') return 3.0;
  return 1.0;
}

/**
 * Builds a high-resolution, botanically accurate 3D grass blade BufferGeometry
 * with a raised V-keeled central midrib (left margin, central vein ridge, right margin),
 * natural sheath-to-ribbon-to-needle taper, and vertex attributes:
 *  - position.x: normalized across-blade coordinate (-1..+1)
 *  - position.y: normalized along-blade height (0..1)
 *  - position.z: central midrib keel depth (+keel at center, 0 at margins)
 *  - aWidthProfile: botanical width multiplier at height y (0..1)
 */
function createBotanicalBladeBaseGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const widthProfiles: number[] = [];
  const indices: number[] = [];

  for (let row = 0; row < BLADE_SEGMENTS_Y; row++) {
    const t = row / BLADE_SEGMENTS_Y;
    // Botanical ribbon profile: sturdy sheath base -> lush mid belly -> graceful lance taper
    const sheathBase = 0.72 + 0.28 * Math.min(1, t / 0.18);
    const lanceTaper = Math.pow(Math.max(0.001, 1.0 - Math.pow(t, 1.68)), 0.76);
    const widthProfile = sheathBase * lanceTaper;
    const keelDepth = Math.sin(Math.min(1, t * 1.05) * Math.PI) * 0.26 * widthProfile;

    // 3 columns per row: left margin (-1), raised midrib ridge (0), right margin (+1)
    const sides = [-1.0, 0.0, 1.0];
    for (let c = 0; c < 3; c++) {
      const s = sides[c];
      const zKeel = c === 1 ? keelDepth : -keelDepth * 0.22;
      positions.push(s, t, zKeel);
      uvs.push(s * 0.5 + 0.5, t);
      widthProfiles.push(widthProfile);
    }
  }

  // Final needle-tip apex vertex (t = 1.0)
  const tipIndex = BLADE_SEGMENTS_Y * 3;
  positions.push(0.0, 1.0, 0.0);
  uvs.push(0.5, 1.0);
  widthProfiles.push(0.0);

  for (let row = 0; row < BLADE_SEGMENTS_Y - 1; row++) {
    const r0 = row * 3;
    const r1 = (row + 1) * 3;
    // Left half of blade (left margin -> midrib)
    indices.push(r0, r0 + 1, r1);
    indices.push(r0 + 1, r1 + 1, r1);
    // Right half of blade (midrib -> right margin)
    indices.push(r0 + 1, r0 + 2, r1 + 1);
    indices.push(r0 + 2, r1 + 2, r1 + 1);
  }

  // Tip cap triangles
  const lastRow = (BLADE_SEGMENTS_Y - 1) * 3;
  indices.push(lastRow, lastRow + 1, tipIndex);
  indices.push(lastRow + 1, lastRow + 2, tipIndex);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aWidthProfile', new THREE.Float32BufferAttribute(widthProfiles, 1));
  geo.setIndex(indices);
  return geo;
}

/**
 * Wraps the high-res botanical blade into an InstancedBufferGeometry for the
 * live 3D grass clump, storing deterministic spread + tuft-center coordinates
 * so dragging Tuft Clumpiness smoothly pulls blades into natural fountain clusters.
 */
function createClumpInstancedGeometry(baseBlade: THREE.BufferGeometry): THREE.InstancedBufferGeometry {
  const inst = new THREE.InstancedBufferGeometry();
  inst.setAttribute('position', baseBlade.getAttribute('position').clone());
  inst.setAttribute('uv', baseBlade.getAttribute('uv').clone());
  inst.setAttribute('aWidthProfile', baseBlade.getAttribute('aWidthProfile').clone());
  if (baseBlade.index) inst.setIndex(baseBlade.index.clone());

  const seedPos = new Float32Array(MAX_CLUMP_BLADES * 4);
  const bladeVar = new Float32Array(MAX_CLUMP_BLADES * 4);
  const extra = new Float32Array(MAX_CLUMP_BLADES * 4);

  // 5 organic tuft anchor hubs arranged on the mossy mound
  const tuftHubs: Array<[number, number]> = [
    [0.0, 0.0],
    [-0.17, 0.11],
    [0.18, 0.09],
    [-0.12, -0.16],
    [0.14, -0.14],
  ];

  const goldenAngle = 2.399963229728653;

  for (let i = 0; i < MAX_CLUMP_BLADES; i++) {
    const r0 = seededRand(i * 1.13 + 7.1);
    const r1 = seededRand(i * 2.41 + 19.3);
    const r2 = seededRand(i * 3.77 + 41.7);
    const r3 = seededRand(i * 5.09 + 67.9);
    const r4 = seededRand(i * 6.31 + 97.3);

    // Even phyllotaxis spread across the mound (r <= 0.34)
    const evenR = Math.sqrt((i + 0.45) / MAX_CLUMP_BLADES) * 0.33;
    const evenAngle = i * goldenAngle + (r0 - 0.5) * 0.38;
    const evenX = Math.cos(evenAngle) * evenR;
    const evenZ = Math.sin(evenAngle) * evenR;

    // Clumped position near one of the 5 tuft hubs
    const hub = tuftHubs[i % tuftHubs.length];
    const clumpR = (0.014 + Math.pow(r1, 0.72) * 0.072) * (i % 5 === 0 ? 1.15 : 0.92);
    const clumpAng = r2 * Math.PI * 2;
    const clumpX = hub[0] + Math.cos(clumpAng) * clumpR;
    const clumpZ = hub[1] + Math.sin(clumpAng) * clumpR;

    seedPos[i * 4 + 0] = evenX;
    seedPos[i * 4 + 1] = evenZ;
    seedPos[i * 4 + 2] = clumpX;
    seedPos[i * 4 + 3] = clumpZ;

    // Per-blade natural variation: height, width, arch droop, color warmth
    const isOuter = evenR > 0.2;
    bladeVar[i * 4 + 0] = (isOuter ? 0.74 : 0.88) + r0 * 0.44;
    bladeVar[i * 4 + 1] = 0.78 + r1 * 0.48;
    bladeVar[i * 4 + 2] = 0.72 + r2 * 0.68;
    bladeVar[i * 4 + 3] = r3;

    // Yaw radiates slightly outward from clump hub for authentic fountain splay
    const outYaw = Math.atan2(clumpZ - hub[1], clumpX - hub[0]) + (r4 - 0.5) * 1.1;
    const carexThreshold = (i * 0.61803398875) % 1;
    const phase = r4 * Math.PI * 2;
    const leanBias = 0.2 + r1 * 0.35;

    extra[i * 4 + 0] = outYaw;
    extra[i * 4 + 1] = carexThreshold;
    extra[i * 4 + 2] = phase;
    extra[i * 4 + 3] = leanBias;
  }

  inst.setAttribute('aSeedPos', new THREE.InstancedBufferAttribute(seedPos, 4));
  inst.setAttribute('aBladeVar', new THREE.InstancedBufferAttribute(bladeVar, 4));
  inst.setAttribute('aExtra', new THREE.InstancedBufferAttribute(extra, 4));
  inst.instanceCount = MAX_CLUMP_BLADES;
  return inst;
}

interface BladeUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uBladeHeight: THREE.IUniform<number>;
  uBladeWidth: THREE.IUniform<number>;
  uCarexMix: THREE.IUniform<number>;
  uTuftClumpiness: THREE.IUniform<number>;
  uWindWaveStrength: THREE.IUniform<number>;
  uTipGlow: THREE.IUniform<number>;
  uPrimaryColor: THREE.IUniform<THREE.Color>;
  uSecondaryColor: THREE.IUniform<THREE.Color>;
  uBladeNoiseStyle: THREE.IUniform<number>;
  uBladeNoiseStrength: THREE.IUniform<number>;
  uBladeSheen: THREE.IUniform<number>;
  uSunDir: THREE.IUniform<THREE.Vector3>;
  uRimDir: THREE.IUniform<THREE.Vector3>;
}

function createBotanicalBladeShaderMaterial(
  isInstanced: boolean,
  sharedUniforms: BladeUniforms
): THREE.ShaderMaterial {
  const vertexShader = /* glsl */ `
    attribute float aWidthProfile;
    ${
      isInstanced
        ? `
    attribute vec4 aSeedPos;
    attribute vec4 aBladeVar;
    attribute vec4 aExtra;
    `
        : ''
    }

    uniform float uTime;
    uniform float uBladeHeight;
    uniform float uBladeWidth;
    uniform float uCarexMix;
    uniform float uTuftClumpiness;
    uniform float uWindWaveStrength;

    varying float vHeight;
    varying float vSide;
    varying float vColorVar;
    varying float vIsCarex;
    varying vec3 vWorldNormal;
    varying vec3 vWorldPos;

    float moundSurfaceY(vec2 xz) {
      float r2 = dot(xz, xz);
      return max(-0.04, 0.042 * (1.0 - r2 * 4.2));
    }

    void main() {
      float side = position.x;
      float h = position.y;
      float keel = position.z;

      ${
        isInstanced
          ? `
      vec2 rootXZ = mix(aSeedPos.xy, aSeedPos.zw, clamp(uTuftClumpiness, 0.0, 1.0));
      float rootY = moundSurfaceY(rootXZ) - 0.008;
      float yaw = aExtra.x;
      float isCarex = step(aExtra.y, uCarexMix);
      float phase = aExtra.z;
      float leanBias = aExtra.w;

      float heightMul = aBladeVar.x * mix(1.0, 1.24, isCarex);
      float widthMul = aBladeVar.y * mix(1.0, 0.84, isCarex);
      float archMul = aBladeVar.z;
      vColorVar = aBladeVar.w;
      vIsCarex = isCarex;

      float bladeH = uBladeHeight * heightMul;
      float bladeW = uBladeWidth * widthMul;
      float baseArch = mix(0.24 + leanBias * 0.42, 0.92 + leanBias * 0.48, isCarex) * archMul;
      `
          : `
      vec2 rootXZ = vec2(0.0, 0.0);
      float rootY = 0.0;
      float yaw = 0.34;
      float isCarex = clamp(uCarexMix, 0.0, 1.0);
      float phase = 0.5;

      vColorVar = 0.52;
      vIsCarex = isCarex;

      float bladeH = uBladeHeight;
      float bladeW = uBladeWidth;
      // Single hero blade bends gracefully with Carex Arch Mix while remaining proudly framed
      float baseArch = mix(0.26, 0.92, isCarex);
      `
      }

      // Organic secondary wind sway (rolling gust + delicate tip flutter)
      float windAmp = clamp(uWindWaveStrength, 0.05, 2.5);
      float gust = sin(uTime * 1.65 + phase + rootXZ.x * 3.8) * 0.55
                 + sin(uTime * 3.1 + phase * 1.7 + rootXZ.y * 4.5) * 0.25;
      float flutter = sin(uTime * 5.2 + phase * 2.3) * 0.14 * h * h;
      float dynamicBend = baseArch + (gust * 0.22 + flutter) * windAmp;

      // Exact C2-continuous cantilever arc bending (length-preserving!)
      float theta = clamp(dynamicBend, -1.25, 1.48) * h;
      float sinT = sin(theta);
      float cosT = cos(theta);
      float arcForward = (abs(theta) > 0.001)
        ? bladeH * h * (1.0 - cosT) / theta
        : 0.0;
      float arcUp = (abs(theta) > 0.001)
        ? bladeH * h * sinT / theta
        : bladeH * h;

      // Subtle lateral twist & wind cross-sway for organic life
      float crossSway = cos(uTime * 1.9 + phase * 1.4) * 0.045 * windAmp * h * h * bladeH;
      float twist = sin(h * 2.4 + phase) * 0.16 * h;
      float cosTw = cos(twist);
      float sinTw = sin(twist);

      float halfW = bladeW * 0.5 * aWidthProfile;
      float localX = side * halfW;
      float localZ = keel * bladeW * 1.15;

      // Rotate cross-section slightly with natural leaf twist
      float rx = localX * cosTw - localZ * sinTw;
      float rz = localX * sinTw + localZ * cosTw;

      // Blade local tangent (along height) and normal (perpendicular to curve)
      vec3 tangent = normalize(vec3(0.0, cosT, sinT));
      vec3 curveNormal = normalize(vec3(0.0, -sinT, cosT));

      // V-channel folded leaf normal across blade width (catches specular sheen on both slopes of midrib!)
      float vSlope = -side * 0.44 * smoothstep(0.02, 0.25, h) * (1.0 - smoothstep(0.84, 1.0, h));
      vec3 localNormal = normalize(vec3(vSlope, 0.0, 1.0));
      localNormal = normalize(vec3(localNormal.x, curveNormal.y * localNormal.z + tangent.y * 0.05, curveNormal.z * localNormal.z));

      vec3 bladeLocal = vec3(
        rx + crossSway,
        arcUp + rz * curveNormal.y,
        arcForward + rz * curveNormal.z
      );

      // Rotate around Y by blade yaw
      float cy = cos(yaw);
      float sy = sin(yaw);
      vec3 worldOffset = vec3(
        bladeLocal.x * cy + bladeLocal.z * sy,
        bladeLocal.y,
        -bladeLocal.x * sy + bladeLocal.z * cy
      );
      vec3 worldN = normalize(vec3(
        localNormal.x * cy + localNormal.z * sy,
        localNormal.y,
        -localNormal.x * sy + localNormal.z * cy
      ));

      vec3 pos = vec3(rootXZ.x, rootY, rootXZ.y) + worldOffset;
      vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
      vWorldPos = worldPosition.xyz;
      vWorldNormal = normalize(mat3(modelMatrix) * worldN);
      vHeight = h;
      vSide = side;

      gl_Position = projectionMatrix * viewMatrix * worldPosition;
    }
  `;

  const fragmentShader = /* glsl */ `
    uniform vec3 uPrimaryColor;
    uniform vec3 uSecondaryColor;
    uniform float uTipGlow;
    uniform float uBladeNoiseStyle;
    uniform float uBladeNoiseStrength;
    uniform float uBladeSheen;
    uniform vec3 uSunDir;
    uniform vec3 uRimDir;

    varying float vHeight;
    varying float vSide;
    varying float vColorVar;
    varying float vIsCarex;
    varying vec3 vWorldNormal;
    varying vec3 vWorldPos;

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float noise2D(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      float a = hash21(i);
      float b = hash21(i + vec2(1.0, 0.0));
      float c = hash21(i + vec2(0.0, 1.0));
      float d = hash21(i + vec2(1.0, 1.0));
      return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    }

    void main() {
      vec3 N = normalize(vWorldNormal);
      if (!gl_FrontFacing) N = -N;
      vec3 V = normalize(cameraPosition - vWorldPos);
      vec3 L = normalize(uSunDir);
      vec3 RDir = normalize(uRimDir);

      // Rich botanical root -> mid -> sunlit tip gradient
      vec3 rootCol = uPrimaryColor * vec3(0.42, 0.48, 0.36);
      vec3 midCol = mix(uPrimaryColor, uSecondaryColor, 0.22 + vColorVar * 0.14);
      vec3 tipCol = mix(uSecondaryColor, uSecondaryColor * vec3(1.12, 1.10, 0.88), 0.35);

      // Carex sedge blades lean subtly warmer-olive along the arch
      midCol = mix(midCol, midCol * vec3(1.05, 1.02, 0.84), vIsCarex * 0.28);

      vec3 col = mix(rootCol, midCol, smoothstep(0.0, 0.48, vHeight));
      col = mix(col, tipCol, smoothstep(0.42, 0.98, vHeight));

      // Raised botanical central midrib crease & luminous pale-green margins
      float midRib = 1.0 - smoothstep(0.0, 0.18, abs(vSide));
      float marginGlow = smoothstep(0.72, 1.0, abs(vSide)) * smoothstep(0.12, 0.85, vHeight);
      col *= 0.94 + midRib * 0.14 * smoothstep(0.08, 0.85, vHeight);
      col += uSecondaryColor * marginGlow * 0.08;

      // Procedural blade surface micro-texture (Veins / Grunge / Grain)
      if (uBladeNoiseStyle > 0.5 && uBladeNoiseStrength > 0.005) {
        float micro = 0.0;
        if (uBladeNoiseStyle < 1.5) {
          // Parallel botanical vascular leaf veins running length of blade
          float fineVeins = sin(abs(vSide) * 34.0) * 0.5 + 0.5;
          float majorRibs = sin(abs(vSide) * 14.0) * 0.5 + 0.5;
          float cellCross = noise2D(vec2(vSide * 6.0, vHeight * 24.0)) * 0.18;
          float vFade = smoothstep(0.04, 0.22, vHeight) * (1.0 - smoothstep(0.88, 1.0, vHeight));
          micro = ((fineVeins * 0.55 + majorRibs * 0.45 + cellCross) - 0.52) * 0.62 * vFade;
        } else if (uBladeNoiseStyle < 2.5) {
          // Organic weathered grunge mottling (natural woodland speckling & sap blotches)
          float n1 = noise2D(vec2(vSide * 3.4 + vColorVar * 9.1, vHeight * 6.2 + vColorVar * 5.7));
          float n2 = noise2D(vec2(vSide * 10.5 + vColorVar * 17.3, vHeight * 18.0 + vColorVar * 12.1));
          float blotch = smoothstep(0.32, 0.72, n1 * 0.68 + n2 * 0.32);
          micro = (blotch - 0.5) * 0.72;
          // Subtle warm-ochre weathered flecks in dark grunge valleys
          col = mix(col, col * vec3(1.06, 0.94, 0.72), (1.0 - blotch) * uBladeNoiseStrength * 0.34);
        } else {
          // Fine tactile cellulose micro-grain
          float g1 = noise2D(vec2(vSide * 22.0 + vColorVar * 13.7, vHeight * 48.0 + vColorVar * 19.3));
          float g2 = noise2D(vec2(vSide * 44.0 + 3.1, vHeight * 88.0 + 7.7));
          micro = ((g1 * 0.65 + g2 * 0.35) - 0.5) * 0.68;
        }
        col *= clamp(1.0 + micro * uBladeNoiseStrength, 0.58, 1.44);
      }

      // Soft storybook wrap diffuse + hemisphere ambient
      float ndl = dot(N, L);
      float wrapDiff = clamp((ndl + 0.52) / 1.52, 0.0, 1.0);
      float hemi = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
      vec3 ambient = mix(vec3(0.20, 0.27, 0.17), vec3(0.46, 0.56, 0.54), hemi);
      vec3 direct = vec3(1.0, 0.96, 0.85) * wrapDiff * 0.92;

      // Backlit chlorophyll subsurface translucency (Gruffalo forest sunlit glow!)
      float backDot = clamp(dot(-V, L), 0.0, 1.0);
      float rimBack = clamp(dot(-V, RDir), 0.0, 1.0);
      float fresnel = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.6);
      float thinMask = smoothstep(0.10, 0.94, vHeight) * (0.78 + abs(vSide) * 0.32);
      vec3 sssTint = mix(uSecondaryColor, vec3(0.96, 0.94, 0.44), 0.22);
      vec3 sss = sssTint * (pow(backDot, 2.2) * 0.48 + pow(rimBack, 2.0) * 0.34 + fresnel * 0.28)
               * thinMask * clamp(uTipGlow * 1.15, 0.12, 1.45);

      // Matte <-> Shiny waxy cuticle specular highlight (responds live to bladeSheen)
      float sheen = clamp(uBladeSheen, 0.0, 1.0);
      vec3 H1 = normalize(L + V);
      vec3 H2 = normalize(RDir + V);
      float specExp = mix(6.0, 42.0, sheen);
      float specKey = pow(clamp(dot(N, H1), 0.0, 1.0), specExp);
      float specRim = pow(clamp(dot(N, H2), 0.0, 1.0), specExp * 0.7) * 0.55;
      // Extra broad velvet sheen along the curved blade rib when shiny
      float waxyBroad = pow(clamp(dot(N, H1), 0.0, 1.0), 4.5) * sheen * 0.22;
      vec3 specCol = vec3(1.0, 0.98, 0.90) * ((specKey + specRim) * sheen * 0.88 + waxyBroad)
                   * smoothstep(0.08, 0.92, vHeight);

      // Subtle cool shadow bounce + root ambient occlusion
      float rootAo = mix(0.64, 1.04, smoothstep(0.0, 0.42, vHeight));
      vec3 lit = col * (ambient + direct) * rootAo + sss + specCol;

      // Gentle filmic shoulder so high tipGlow + high sheen stays luscious, never clipped white
      lit = lit / (vec3(1.0) + max(lit - vec3(0.92), vec3(0.0)) * 0.9);

      gl_FragColor = vec4(lit, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;

  return new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    vertexShader,
    fragmentShader,
    side: THREE.DoubleSide,
  });
}

/**
 * Creates a sculpted, tactile woodland soil + moss earth plinth so the clump
 * and preset diorama feel rooted in a real storybook forest floor rather than
 * floating in space.
 */
function createWoodlandMoundGroup(): {
  group: THREE.Group;
  mossMat: THREE.MeshStandardMaterial;
  soilMat: THREE.MeshStandardMaterial;
  mossMesh: THREE.Mesh;
} {
  const group = new THREE.Group();

  // Organic beveled soil base
  const soilGeo = new THREE.CylinderGeometry(0.42, 0.37, 0.11, 28, 3);
  const sPos = soilGeo.getAttribute('position');
  for (let i = 0; i < sPos.count; i++) {
    const x = sPos.getX(i);
    const y = sPos.getY(i);
    const z = sPos.getZ(i);
    const ang = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    const wobble = 1.0 + Math.sin(ang * 3.0 + 0.7) * 0.045 + Math.cos(ang * 5.0 - 0.4) * 0.025;
    let ny = y;
    if (y > 0.02) {
      // Gentle dome crown on top matching moundSurfaceY()
      ny = 0.042 * Math.max(0, 1.0 - r * r * 4.2);
    }
    sPos.setXYZ(i, x * wobble, ny - 0.045, z * wobble);
  }
  soilGeo.computeVertexNormals();

  const soilMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#3B2A1E'),
    roughness: 0.94,
    metalness: 0.0,
  });
  const soilMesh = new THREE.Mesh(soilGeo, soilMat);
  soilMesh.position.y = -0.008;
  group.add(soilMesh);

  // Soft mossy turf carpet cap that responds to underlayerCoverage & grass palette
  const mossGeo = new THREE.CylinderGeometry(0.41, 0.42, 0.036, 28, 2);
  const mPos = mossGeo.getAttribute('position');
  for (let i = 0; i < mPos.count; i++) {
    const x = mPos.getX(i);
    const y = mPos.getY(i);
    const z = mPos.getZ(i);
    const ang = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    const wobble = 1.0 + Math.sin(ang * 3.0 + 0.7) * 0.048 + Math.cos(ang * 5.0 - 0.4) * 0.028;
    const dome = 0.044 * Math.max(0, 1.0 - r * r * 4.2);
    const micro = Math.sin(x * 24.0) * Math.cos(z * 22.0) * 0.005 * (1.0 - r * 1.5);
    mPos.setXYZ(i, x * wobble, y > 0 ? dome + micro : dome - 0.026, z * wobble);
  }
  mossGeo.computeVertexNormals();

  const mossMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#3A6B32'),
    roughness: 0.92,
    metalness: 0.0,
  });
  const mossMesh = new THREE.Mesh(mossGeo, mossMat);
  group.add(mossMesh);

  return { group, mossMat, soilMat, mossMesh };
}

/**
 * Subtle dark-woodland studio gradient dome behind the specimen.
 */
function createBackdropDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(12, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#13241B') },
      uMidColor: { value: new THREE.Color('#0E1B14') },
      uBottomColor: { value: new THREE.Color('#08100C') },
      uGlowColor: { value: new THREE.Color('#2B482F') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uBottomColor;
      uniform vec3 uGlowColor;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uBottomColor, uMidColor, smoothstep(0.18, 0.54, h));
        col = mix(col, uTopColor, smoothstep(0.52, 0.94, h));
        float sunGlow = pow(max(0.0, dot(normalize(vDir), normalize(vec3(0.45, 0.42, -0.78)))), 4.0);
        col += uGlowColor * sunGlow * 0.42;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

const LOW_GROUND_FLORA = new Set<GrassVarietyKind | GrassExtraPropKind>([
  'moss',
  'clover',
  'rocks',
  'twigsLeaves',
  'waterLilies',
  'duckweedFrogbit',
  'mushrooms',
  'woodAnemone',
  'wildGarlic',
  'marshMarigold',
]);

const TALL_SPIRE_FLORA = new Set<GrassVarietyKind | GrassExtraPropKind>([
  'cattails',
  'reeds',
  'wheatGrain',
  'indianGrass',
  'foxgloveMullein',
  'lavenderLupine',
  'meadowsweetLoosestrife',
  'wildCarrotYarrow',
  'chicoryBurnet',
  'brackenFern',
  'ferns',
  'horsetail',
  'hazelScrub',
  'blackthornBramble',
  'arrowheadRush',
]);

interface FloraSpecimenItem {
  kind: GrassVarietyKind | GrassExtraPropKind;
  density: number;
  sizeScale: number;
}

export class GrassBladeStudioEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private isSoftwareGl: boolean;
  private disposed = false;

  private rafId: number | null = null;
  private resizeObserver: ResizeObserver;
  private clockStart = performance.now();
  private lastFrameMs = performance.now();
  private simTime = 0;

  private mode: GrassStudioPreviewMode = 'blade';
  private bladeUniforms: BladeUniforms;
  private singleBladeGroup: THREE.Group;
  private singleBladeMesh: THREE.Mesh;
  private singleBladeMat: THREE.ShaderMaterial;
  private singleRootPad: THREE.Mesh;
  private clumpGroup: THREE.Group;
  private clumpMesh: THREE.Mesh;
  private clumpGeo: THREE.InstancedBufferGeometry;
  private clumpMat: THREE.ShaderMaterial;
  private mound: ReturnType<typeof createWoodlandMoundGroup>;
  private floraGroup: THREE.Group;
  private floraMaterial: THREE.MeshStandardMaterial;
  private floraMeshes: Array<{ mesh: THREE.Mesh; baseRotZ: number; phase: number; swayMul: number }> =
    [];
  private floraSignature = '';
  private currentWindStrength = 0.9;
  private currentBladeVisualH = 0.88;
  private currentClumpVisualH = 0.44;
  private hasFloraSpecimens = false;
  private isSoloInspect = false;
  private soloInspectHeight = 0.52;
  private soloInspectSpan = 0.44;

  // Interactive turntable orbit state
  private dragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private userYawTarget = 0.28;
  private userPitchTarget = 0.22;
  private curYaw = 0.28;
  private curPitch = 0.22;
  private curDist = 1.65;
  private curTargetY = 0.44;
  private curFov = 32;
  private lastInteractMs = 0;
  private needsSoftRender = true;

  // Reusable scratch objects (zero per-frame allocations)
  private readonly tmpTarget = new THREE.Vector3();
  private readonly tmpColorPrimary = new THREE.Color();
  private readonly tmpColorSecondary = new THREE.Color();
  private readonly tmpSoilMoss = new THREE.Color();
  private readonly tmpBox = new THREE.Box3();
  private readonly tmpSize = new THREE.Vector3();

  private readonly onPointerDownBound: (e: PointerEvent) => void;
  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerUpBound: (e: PointerEvent) => void;
  private readonly onDoubleClickBound: () => void;

  constructor(container: HTMLElement, initialState: GrassStudioPreviewState) {
    this.container = container;
    const probe = probeHardwareWebGL2();
    this.isSoftwareGl = probe.isSoftwareGl;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: false,
      powerPreference: 'default',
      preserveDrawingBuffer: false,
    });
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0C1812');

    const w = Math.max(container.clientWidth, 240);
    const h = Math.max(container.clientHeight, 180);
    this.renderer.setSize(w, h, false);
    this.camera = new THREE.PerspectiveCamera(34, w / h, 0.04, 30);

    // Subtle studio PMREM environment for botanical leaf sheen
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new RoomEnvironment();
      this.envRT = pmrem.fromScene(envScene, 0.04);
      this.scene.environment = this.envRT.texture;
      envScene.dispose();
      pmrem.dispose();
    } catch {
      this.envRT = null;
    }

    // Storybook forest studio backdrop + 3-point lighting
    this.scene.add(createBackdropDome());

    const hemi = new THREE.HemisphereLight('#C6E9FF', '#2C3D24', 0.96);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFF3D6', 2.05);
    keyLight.position.set(2.4, 3.6, 2.5);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#FFE49C', 1.15);
    rimLight.position.set(-2.2, 2.1, -2.6);
    this.scene.add(rimLight);

    const sunDir = keyLight.position.clone().normalize();
    const rimDir = rimLight.position.clone().normalize();

    this.bladeUniforms = {
      uTime: { value: 0 },
      uBladeHeight: { value: 0.92 },
      uBladeWidth: { value: 0.14 },
      uCarexMix: { value: 0.2 },
      uTuftClumpiness: { value: 0.35 },
      uWindWaveStrength: { value: 0.9 },
      uTipGlow: { value: 0.64 },
      uPrimaryColor: { value: new THREE.Color('#36A844') },
      uSecondaryColor: { value: new THREE.Color('#8AE254') },
      uBladeNoiseStyle: { value: 1.0 },
      uBladeNoiseStrength: { value: 0.35 },
      uBladeSheen: { value: 0.32 },
      uSunDir: { value: sunDir },
      uRimDir: { value: rimDir },
    };

    const baseBladeGeo = createBotanicalBladeBaseGeometry();

    // 1. Single Real 3D Hero Blade (Macro Blade mode)
    this.singleBladeGroup = new THREE.Group();
    this.singleBladeMat = createBotanicalBladeShaderMaterial(false, this.bladeUniforms);
    this.singleBladeMesh = new THREE.Mesh(baseBladeGeo, this.singleBladeMat);
    this.singleBladeMesh.frustumCulled = false;
    this.singleBladeGroup.add(this.singleBladeMesh);

    // Subtle dark-moss root collar disk so the hero blade is visibly grounded
    const rootPadGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.032, 20);
    const rootPadMat = new THREE.MeshStandardMaterial({
      color: '#2B3624',
      roughness: 0.95,
      metalness: 0.0,
    });
    this.singleRootPad = new THREE.Mesh(rootPadGeo, rootPadMat);
    this.singleRootPad.position.y = -0.014;
    this.singleBladeGroup.add(this.singleRootPad);
    this.scene.add(this.singleBladeGroup);

    // 2. Real 3D Multi-Blade Clump + Woodland Mound + Flora Specimens (Clump & Preset modes)
    this.clumpGroup = new THREE.Group();
    this.mound = createWoodlandMoundGroup();
    this.clumpGroup.add(this.mound.group);

    this.clumpGeo = createClumpInstancedGeometry(baseBladeGeo);
    this.clumpMat = createBotanicalBladeShaderMaterial(true, this.bladeUniforms);
    this.clumpMesh = new THREE.Mesh(this.clumpGeo, this.clumpMat);
    this.clumpMesh.frustumCulled = false;
    this.clumpGroup.add(this.clumpMesh);

    this.floraGroup = new THREE.Group();
    this.floraMaterial = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      vertexColors: true,
      roughness: 0.68,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    this.clumpGroup.add(this.floraGroup);
    this.scene.add(this.clumpGroup);

    // Pointer turntable controls
    this.onPointerDownBound = (e: PointerEvent) => {
      this.dragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.lastInteractMs = performance.now();
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failures
      }
    };
    this.onPointerMoveBound = (e: PointerEvent) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.userYawTarget -= dx * 0.0115;
      this.userPitchTarget = THREE.MathUtils.clamp(
        this.userPitchTarget + dy * 0.0085,
        -0.08,
        0.92
      );
      this.lastInteractMs = performance.now();
      this.needsSoftRender = true;
    };
    this.onPointerUpBound = (e: PointerEvent) => {
      if (!this.dragging) return;
      this.dragging = false;
      this.lastInteractMs = performance.now();
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    };
    this.onDoubleClickBound = () => {
      this.resetCameraAngle();
    };

    canvas.addEventListener('pointerdown', this.onPointerDownBound);
    canvas.addEventListener('pointermove', this.onPointerMoveBound);
    canvas.addEventListener('pointerup', this.onPointerUpBound);
    canvas.addEventListener('pointercancel', this.onPointerUpBound);
    canvas.addEventListener('dblclick', this.onDoubleClickBound);

    this.resizeObserver = new ResizeObserver(() => {
      this.handleResize();
    });
    this.resizeObserver.observe(this.container);

    this.updateState(initialState, true);
    this.snapCameraToTarget();
    this.scheduleLoop();
  }

  public resetCameraAngle(): void {
    this.userYawTarget = this.mode === 'blade' ? 0.34 : 0.42;
    this.userPitchTarget = this.mode === 'blade' ? 0.14 : 0.29;
    this.lastInteractMs = performance.now();
    this.needsSoftRender = true;
  }

  public updateState(state: GrassStudioPreviewState, force = false): void {
    if (this.disposed) return;

    const prevMode = this.mode;
    this.mode = state.mode;
    const cfg = state.config;

    const primaryHex = cfg.primaryColor ?? '#36A844';
    const secondaryHex = cfg.secondaryColor ?? '#8AE254';
    this.tmpColorPrimary.set(primaryHex);
    this.tmpColorSecondary.set(secondaryHex);

    this.bladeUniforms.uPrimaryColor.value.copy(this.tmpColorPrimary);
    this.bladeUniforms.uSecondaryColor.value.copy(this.tmpColorSecondary);
    this.bladeUniforms.uCarexMix.value = THREE.MathUtils.clamp(cfg.carexMix ?? 0.18, 0.0, 1.0);
    this.bladeUniforms.uTuftClumpiness.value = THREE.MathUtils.clamp(
      cfg.tuftClumpiness ?? 0.16,
      0.0,
      1.0
    );
    this.currentWindStrength = THREE.MathUtils.clamp(cfg.windWaveStrength ?? 0.9, 0.05, 2.5);
    this.bladeUniforms.uWindWaveStrength.value = this.currentWindStrength;
    this.bladeUniforms.uTipGlow.value = THREE.MathUtils.clamp(cfg.tipGlow ?? 0.64, 0.0, 1.4);
    this.bladeUniforms.uBladeNoiseStyle.value = bladeNoiseStyleToCode(cfg.bladeNoiseStyle);
    this.bladeUniforms.uBladeNoiseStrength.value = THREE.MathUtils.clamp(
      cfg.bladeNoiseStrength ?? 0.35,
      0.0,
      1.0
    );
    this.bladeUniforms.uBladeSheen.value = THREE.MathUtils.clamp(cfg.bladeSheen ?? 0.32, 0.0, 1.0);

    // Update flora material shininess subtly with blade sheen
    this.floraMaterial.roughness = THREE.MathUtils.lerp(0.84, 0.42, this.bladeUniforms.uBladeSheen.value);

    // Update mossy underlayer plinth color & visibility from underlayerCoverage + palette
    const underCov = THREE.MathUtils.clamp(cfg.underlayerCoverage ?? 1.0, 0.0, 1.4);
    this.tmpSoilMoss.set('#3B2A1E').lerp(
      this.tmpColorPrimary.clone().multiplyScalar(0.72),
      THREE.MathUtils.clamp(underCov * 0.78, 0.0, 0.94)
    );
    this.mound.mossMat.color.copy(this.tmpSoilMoss);
    this.mound.mossMesh.scale.y = 0.6 + THREE.MathUtils.clamp(cfg.underlayerThickness ?? 0.25, 0.05, 1.0) * 1.1;

    // Resolve normal grass density factor & clump instance count
    const normalSlot = state.varieties.find((v) => v.kind === 'normal');
    const normalFactor = !normalSlot
      ? 1.0
      : normalSlot.enabled
        ? THREE.MathUtils.clamp(normalSlot.density, 0.08, 1.6)
        : 0.0;

    const qualityMul =
      cfg.quality === 'off'
        ? 0
        : cfg.quality === 'light'
          ? 0.36
          : cfg.quality === 'lush'
            ? 0.62
            : cfg.quality === 'dense'
              ? 0.84
              : 1.0;

    const covNorm = THREE.MathUtils.clamp((cfg.grassCoverage ?? 1.6) / 2.0, 0.14, 1.15);
    const bladeCount =
      !cfg.enabled || cfg.quality === 'off' || normalFactor <= 0.01
        ? 0
        : Math.max(8, Math.min(MAX_CLUMP_BLADES, Math.round(MAX_CLUMP_BLADES * qualityMul * covNorm * Math.min(1.15, normalFactor))));
    this.clumpGeo.instanceCount = bladeCount;

    // Map real-world meters to macro studio visual proportions so every slider
    // change is immediately legible AND the blade fills the viewport generously
    const realH = THREE.MathUtils.clamp(cfg.bladeHeight ?? 0.44, 0.08, 1.85);
    const realW = THREE.MathUtils.clamp(cfg.bladeWidth ?? 0.028, 0.005, 0.14);

    if (this.mode === 'blade') {
      // Single macro blade: responds visibly to Blade Height & Blade Width while staying hero-sized!
      const hT = THREE.MathUtils.clamp((realH - 0.12) / 1.25, 0, 1);
      const wT = THREE.MathUtils.clamp((realW - 0.006) / 0.095, 0, 1);
      this.currentBladeVisualH = 0.62 + hT * 0.64; // 0.62..1.26 units
      const visualW = 0.055 + Math.pow(wT, 0.78) * 0.24; // 0.055..0.295 units
      this.bladeUniforms.uBladeHeight.value = this.currentBladeVisualH;
      this.bladeUniforms.uBladeWidth.value = visualW;
    } else {
      // Clump / Preset mode: authentic real-world height & width proportions on the 0.84m mound
      const clumpH = 0.24 + THREE.MathUtils.clamp((realH - 0.12) / 1.25, 0, 1) * 0.56;
      const clumpW = 0.022 + THREE.MathUtils.clamp((realW - 0.006) / 0.095, 0, 1) * 0.068;
      this.currentClumpVisualH = clumpH;
      this.bladeUniforms.uBladeHeight.value = clumpH;
      this.bladeUniforms.uBladeWidth.value = clumpW;
    }

    const soloInspect = Boolean(
      this.mode === 'preset' &&
        state.soloFloraInspect &&
        state.focusedFloraKind &&
        state.focusedFloraKind !== 'normal'
    );
    this.isSoloInspect = soloInspect;

    this.singleBladeGroup.visible = this.mode === 'blade';
    this.clumpGroup.visible = this.mode !== 'blade';
    this.clumpMesh.visible = this.mode !== 'blade' && !soloInspect;
    this.floraGroup.visible = this.mode === 'preset';

    // Rebuild 3D flora specimens ONLY when in preset mode and the flora composition changed
    if (this.mode === 'preset') {
      this.syncFloraSpecimens(
        state.varieties,
        state.extraProps,
        state.focusedFloraKind ?? null,
        soloInspect
      );
    }

    if (force || prevMode !== this.mode) {
      if (this.mode === 'blade' && prevMode !== 'blade') {
        this.userYawTarget = 0.34;
        this.userPitchTarget = 0.12;
      } else if (this.mode !== 'blade' && prevMode === 'blade') {
        this.userYawTarget = 0.42;
        this.userPitchTarget = 0.29;
      }
    }

    this.needsSoftRender = true;
  }

  private syncFloraSpecimens(
    varieties: GrassVarietySlot[],
    extraProps: GrassExtraPropSlot[],
    focusedFloraKind: GrassVarietyKind | GrassExtraPropKind | null,
    soloInspect: boolean
  ): void {
    const items: FloraSpecimenItem[] = [];
    const seen = new Set<string>();

    // In solo inspect mode, render ONLY the hovered/focused flora specimen dead-center!
    if (soloInspect && focusedFloraKind && focusedFloraKind !== 'normal') {
      const matchVar = varieties.find((v) => v.kind === focusedFloraKind);
      const matchEx = extraProps.find((e) => e.kind === focusedFloraKind);
      items.push({
        kind: focusedFloraKind,
        density: matchVar?.density ?? matchEx?.density ?? 0.9,
        sizeScale: matchVar?.sizeScale ?? matchEx?.sizeScale ?? 0.9,
      });
      seen.add(focusedFloraKind);
    } else {
      // If a specific flora kind is focused, put it first alongside the active diorama
      if (focusedFloraKind && focusedFloraKind !== 'normal') {
        const matchVar = varieties.find((v) => v.kind === focusedFloraKind);
        const matchEx = extraProps.find((e) => e.kind === focusedFloraKind);
        items.push({
          kind: focusedFloraKind,
          density: matchVar?.density ?? matchEx?.density ?? 0.85,
          sizeScale: matchVar?.sizeScale ?? matchEx?.sizeScale ?? 0.88,
        });
        seen.add(focusedFloraKind);
      }

      // Collect enabled extra props & non-normal varieties sorted by visual impact (density)
      const candidates: FloraSpecimenItem[] = [];
      for (const ex of extraProps) {
        if (ex.enabled && ex.density > 0.02 && !seen.has(ex.kind)) {
          candidates.push({
            kind: ex.kind,
            density: ex.density,
            sizeScale: ex.sizeScale ?? 0.78,
          });
          seen.add(ex.kind);
        }
      }
      for (const v of varieties) {
        if (v.kind !== 'normal' && v.enabled && v.density > 0.02 && !seen.has(v.kind)) {
          candidates.push({
            kind: v.kind,
            density: v.density,
            sizeScale: v.sizeScale ?? 0.78,
          });
          seen.add(v.kind);
        }
      }

      candidates.sort((a, b) => b.density - a.density);
      for (const c of candidates) {
        if (items.length >= 6) break;
        items.push(c);
      }
    }

    const sig =
      (soloInspect ? 'SOLO|' : 'MIX|') +
      items.map((it) => `${it.kind}:${it.density.toFixed(2)}:${it.sizeScale.toFixed(2)}`).join('|');
    if (sig === this.floraSignature) return;
    this.floraSignature = sig;

    // Dispose old flora geometries cleanly
    for (const entry of this.floraMeshes) {
      this.floraGroup.remove(entry.mesh);
      entry.mesh.geometry.dispose();
    }
    this.floraMeshes = [];
    this.hasFloraSpecimens = items.length > 0;

    if (items.length === 0) return;

    // Curated theatrical diorama staging coordinates on the 0.84m mound
    // Front/side spots for low ground flora, back/flank spots for tall spires & ferns
    const tallSlots: Array<[number, number, number]> = [
      [-0.21, -0.13, 0.3],
      [0.22, -0.12, -0.45],
      [0.02, -0.22, 0.15],
      [-0.24, 0.08, 0.85],
      [0.24, 0.09, -0.8],
      [0.0, 0.16, 0.0],
    ];
    const lowSlots: Array<[number, number, number]> = [
      [0.16, 0.17, 0.4],
      [-0.17, 0.16, -0.5],
      [0.0, 0.23, 0.15],
      [-0.24, -0.05, 0.9],
      [0.24, -0.04, -0.9],
      [0.02, -0.18, 0.2],
    ];

    let tallIdx = 0;
    let lowIdx = 0;

    items.forEach((item, idx) => {
      const geo = createGrassFloraSpecimenGeometry(item.kind, idx);
      if (!geo) return;

      geo.computeBoundingBox();
      const bbox = geo.boundingBox ?? this.tmpBox.setFromBufferAttribute(geo.getAttribute('position') as THREE.BufferAttribute);
      bbox.getSize(this.tmpSize);
      const rawH = Math.max(0.05, this.tmpSize.y);
      const rawSpan = Math.max(0.05, Math.max(this.tmpSize.x, this.tmpSize.z));

      const isLow = LOW_GROUND_FLORA.has(item.kind);
      const isTall = TALL_SPIRE_FLORA.has(item.kind);

      let scale: number;
      if (soloInspect) {
        // Generous hero studio framing for solo plant inspection
        const targetH = isLow ? 0.42 : 0.68;
        scale = targetH / rawH;
        const maxSoloSpan = 0.62;
        if (rawSpan * scale > maxSoloSpan) {
          scale = maxSoloSpan / rawSpan;
        }
        this.soloInspectHeight = Math.max(0.18, rawH * scale);
        this.soloInspectSpan = Math.max(0.24, rawSpan * scale);
      } else {
        // Normalize specimen size tastefully to the miniature diorama mound scale
        let targetH = isTall ? 0.56 : isLow ? 0.19 : 0.36;
        if (focusedFloraKind && idx === 0) {
          targetH *= 1.18;
        }
        targetH *= THREE.MathUtils.clamp(0.76 + (item.sizeScale - 0.75) * 0.45, 0.62, 1.25);

        scale = targetH / rawH;
        // Guard against overly wide flat carpets overflowing the mound
        const maxSpan = isLow ? 0.36 : 0.42;
        if (rawSpan * scale > maxSpan) {
          scale = maxSpan / rawSpan;
        }
      }

      const mesh = new THREE.Mesh(geo, this.floraMaterial);
      mesh.scale.setScalar(scale);

      let sx = 0;
      let sz = 0;
      let yaw = soloInspect ? 0.35 : idx * 1.15;

      if (soloInspect || (focusedFloraKind && idx === 0 && items.length === 1)) {
        sx = 0.0;
        sz = 0.0;
      } else if (isLow) {
        const slot = lowSlots[lowIdx % lowSlots.length];
        lowIdx++;
        sx = slot[0];
        sz = slot[1];
        yaw = slot[2];
      } else {
        const slot = tallSlots[tallIdx % tallSlots.length];
        tallIdx++;
        sx = slot[0];
        sz = slot[1];
        yaw = slot[2];
      }

      // Ground specimen flush onto the dome surface
      const r2 = sx * sx + sz * sz;
      const surfaceY = Math.max(-0.02, 0.042 * (1.0 - r2 * 4.2));
      const groundedY = surfaceY - bbox.min.y * scale - 0.01;

      mesh.position.set(sx, groundedY, sz);
      mesh.rotation.y = yaw;
      this.floraGroup.add(mesh);

      this.floraMeshes.push({
        mesh,
        baseRotZ: 0,
        phase: idx * 1.47 + 0.4,
        swayMul: isLow ? 0.018 : 0.048,
      });
    });
  }

  private getTargetCameraSpec(): { dist: number; targetY: number; fov: number } {
    if (this.mode === 'blade') {
      // Frame the single real 3D blade so it fills ~80% of the viewport height!
      const h = this.currentBladeVisualH;
      const fov = 32;
      const halfFovRad = THREE.MathUtils.degToRad(fov * 0.5);
      // Add slight extra breathing room when Carex arch curves the blade outward
      const archPad = 1.0 + this.bladeUniforms.uCarexMix.value * 0.12;
      const dist = (h * 0.62 * archPad) / Math.tan(halfFovRad);
      return {
        dist: THREE.MathUtils.clamp(dist, 1.12, 2.55),
        targetY: h * 0.46,
        fov,
      };
    }

    if (this.mode === 'clump') {
      const h = this.currentClumpVisualH;
      return {
        dist: THREE.MathUtils.clamp(1.22 + h * 0.78, 1.32, 2.05),
        targetY: Math.max(0.16, h * 0.48),
        fov: 35,
      };
    }

    if (this.isSoloInspect) {
      // Close studio spotlight framing around the solo hovered flora specimen
      const fov = 34;
      const halfFovRad = THREE.MathUtils.degToRad(fov * 0.5);
      const fitDim = Math.max(this.soloInspectHeight * 1.18, this.soloInspectSpan * 0.92);
      const dist = THREE.MathUtils.clamp((fitDim * 0.68) / Math.tan(halfFovRad), 0.95, 1.95);
      return {
        dist,
        targetY: Math.max(0.11, this.soloInspectHeight * 0.44 + 0.02),
        fov,
      };
    }

    // Preset diorama mode: wide enough to frame mound + grass clump + surrounding 3D flora
    const h = Math.max(this.currentClumpVisualH, this.hasFloraSpecimens ? 0.54 : 0.42);
    return {
      dist: THREE.MathUtils.clamp(1.48 + h * 0.76, 1.62, 2.38),
      targetY: Math.max(0.22, h * 0.46),
      fov: 37,
    };
  }

  private snapCameraToTarget(): void {
    const spec = this.getTargetCameraSpec();
    this.curDist = spec.dist;
    this.curTargetY = spec.targetY;
    this.curFov = spec.fov;
    this.curYaw = this.userYawTarget;
    this.curPitch = this.userPitchTarget;
    this.applyCameraTransform();
  }

  private applyCameraTransform(): void {
    if (Math.abs(this.camera.fov - this.curFov) > 0.05) {
      this.camera.fov = this.curFov;
      this.camera.updateProjectionMatrix();
    }
    const cosP = Math.cos(this.curPitch);
    const sinP = Math.sin(this.curPitch);
    const sinY = Math.sin(this.curYaw);
    const cosY = Math.cos(this.curYaw);

    this.tmpTarget.set(0, this.curTargetY, 0);
    this.camera.position.set(
      sinY * cosP * this.curDist,
      this.curTargetY + sinP * this.curDist,
      cosY * cosP * this.curDist
    );
    this.camera.lookAt(this.tmpTarget);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 160);
    const h = Math.max(this.container.clientHeight, 120);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.needsSoftRender = true;
  }

  private afterSoftwareDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        if (!sync) {
          this.rafId = requestAnimationFrame(cb);
          return;
        }
        const status = gl.clientWaitSync(sync, 0, 0);
        if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
          gl.deleteSync(sync);
          this.rafId = requestAnimationFrame(cb);
        } else {
          setTimeout(poll, 16);
        }
      };
      setTimeout(poll, 16);
    } else {
      this.rafId = requestAnimationFrame(cb);
    }
  }

  private scheduleLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min((now - this.lastFrameMs) / 1000, 0.05);
      this.lastFrameMs = now;

      // On software GL, only animate smoothly while dragging or settling to keep UI silky
      const spec = this.getTargetCameraSpec();
      const idleElapsed = now - this.lastInteractMs;

      if (!this.isSoftwareGl && !this.dragging && idleElapsed > 2400) {
        // Gentle turntable showcase drift so 3D form & specular sheen shimmer naturally
        const driftSpeed = this.mode === 'blade' ? 0.14 : 0.2;
        this.userYawTarget += dt * driftSpeed;
      }

      const dampRate = 7.5;
      this.curYaw = THREE.MathUtils.damp(this.curYaw, this.userYawTarget, dampRate, dt);
      this.curPitch = THREE.MathUtils.damp(this.curPitch, this.userPitchTarget, dampRate, dt);
      this.curDist = THREE.MathUtils.damp(this.curDist, spec.dist, dampRate, dt);
      this.curTargetY = THREE.MathUtils.damp(this.curTargetY, spec.targetY, dampRate, dt);
      this.curFov = THREE.MathUtils.damp(this.curFov, spec.fov, dampRate, dt);

      const settling =
        Math.abs(this.curYaw - this.userYawTarget) > 0.002 ||
        Math.abs(this.curPitch - this.userPitchTarget) > 0.002 ||
        Math.abs(this.curDist - spec.dist) > 0.003 ||
        Math.abs(this.curTargetY - spec.targetY) > 0.003;

      if (!this.isSoftwareGl || this.needsSoftRender || settling || this.dragging) {
        this.simTime = (now - this.clockStart) * 0.001;
        this.bladeUniforms.uTime.value = this.simTime;

        // Subtle synchronized breeze sway on flora diorama specimens
        if (this.mode === 'preset' && this.floraMeshes.length > 0) {
          const wAmp = this.currentWindStrength;
          for (let i = 0; i < this.floraMeshes.length; i++) {
            const item = this.floraMeshes[i];
            item.mesh.rotation.z =
              item.baseRotZ + Math.sin(this.simTime * 1.85 + item.phase) * item.swayMul * wAmp;
            item.mesh.rotation.x =
              Math.cos(this.simTime * 1.45 + item.phase * 1.3) * item.swayMul * 0.55 * wAmp;
          }
        }

        this.applyCameraTransform();
        this.renderer.render(this.scene, this.camera);
        this.needsSoftRender = false;
      }

      if (this.isSoftwareGl) {
        this.afterSoftwareDraw(tick);
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver.disconnect();

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    canvas.removeEventListener('pointermove', this.onPointerMoveBound);
    canvas.removeEventListener('pointerup', this.onPointerUpBound);
    canvas.removeEventListener('pointercancel', this.onPointerUpBound);
    canvas.removeEventListener('dblclick', this.onDoubleClickBound);

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m?.dispose());
      }
    });

    if (this.envRT) {
      this.envRT.dispose();
      this.envRT = null;
    }

    forceReleaseRendererContext(this.renderer);
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
