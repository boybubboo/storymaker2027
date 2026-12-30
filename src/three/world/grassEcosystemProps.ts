import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import {
  Fn,
  abs,
  clamp,
  cos,
  dot,
  float,
  length,
  max,
  normalView,
  normalize,
  positionLocal,
  positionViewDirection,
  positionWorld,
  pow,
  select,
  sin,
  vec2,
  vec3,
} from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type {
  GrassExtraPropKind,
  GrassFieldConfig,
  GrassPresetId,
  GrassVarietyKind,
  TerrainData,
} from '../../types/maker';
import {
  IslandTerrain,
  getTerrainRadius,
  isInsideCarvedCave,
  isInsideMountainCave,
  resolveGrassExtraProps,
  resolveGrassVarieties,
  resolveGrassZoneConfig,
  sampleTerrainHeight,
  terrainHasMainMountainCave,
} from '../../utils/terrain';
import { asIslandFloatUniformNode } from '../island/waterAndMaterials';
import { buildMushroomVarietyGeometry } from '../foliage/mushroomBuilder';

function prepGeoForColorMerge(
  src: THREE.BufferGeometry,
  colorHex: string
): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal') {
      g.deleteAttribute(attr);
    }
  }
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const c = new THREE.Color(colorHex);
  const count = g.attributes.position.count;
  const cols = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    cols[i * 3] = c.r;
    cols[i * 3 + 1] = c.g;
    cols[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

function mergeColoredParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false) ?? parts[0];
  for (const p of parts) {
    if (p !== merged) p.dispose();
  }
  return merged;
}

/** Smooth ribbon blade with base-to-tip vertex color gradient, optional organic twist & kink */
function createCurvedBladePart(
  height: number,
  width: number,
  arch: number,
  yaw: number,
  ox: number,
  oz: number,
  baseHex: string,
  tipHex: string,
  segs = 3,
  twistRad = 0,
  kinkAt = 0,
  kinkDrop = 0
): THREE.BufferGeometry {
  const baseCol = new THREE.Color(baseHex);
  const tipCol = new THREE.Color(tipHex);
  const tmpCol = new THREE.Color();

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s <= segs; s++) {
    const t = s / segs;
    const halfW = width * (1.0 - Math.pow(t, 1.35) * 0.9);
    const curYaw = yaw + twistRad * t;
    const cosA = Math.cos(curYaw);
    const sinA = Math.sin(curYaw);
    const sideX = -sinA;
    const sideZ = cosA;

    let y = t * height;
    let out = Math.pow(t, 1.65) * arch;
    if (kinkAt > 0 && t > kinkAt) {
      const kt = (t - kinkAt) / Math.max(0.05, 1 - kinkAt);
      y -= kt * kt * kinkDrop * height;
      out += kt * kinkDrop * height * 0.68;
    }
    const cx = ox + cosA * out;
    const cz = oz + sinA * out;
    tmpCol.copy(baseCol).lerp(tipCol, t);

    positions.push(cx - sideX * halfW, y, cz - sideZ * halfW);
    positions.push(cx + sideX * halfW, y, cz + sideZ * halfW);
    normals.push(cosA * 0.45, 0.85, sinA * 0.45, cosA * 0.45, 0.85, sinA * 0.45);
    colors.push(tmpCol.r, tmpCol.g, tmpCol.b, tmpCol.r, tmpCol.g, tmpCol.b);
  }
  for (let s = 0; s < segs; s++) {
    const r0 = s * 2;
    const r1 = r0 + 2;
    indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const nonIndexed = geo.toNonIndexed();
  geo.dispose();
  return nonIndexed;
}

/** 1. Weedy Wheat Grass: organic imperfect uneven golden-green stalks, fine random shafts, segmented seed heads & wispy awns */
function createWeedyWheatClumpGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // 13 varied organic blades (mix of fine wispy shafts, uneven thick/thin blades, subtle kinks & dried ochre tips)
  const blades: Array<[number, number, number, number, number, number, number, number, boolean]> = [
    // [height, width, arch, yaw, ox, oz, twist, kinkDrop, driedTip]
    [0.56, 0.026, 0.27, 0.14, 0.0, 0.0, 0.35, 0.0, false],
    [0.24, 0.011, 0.14, 0.88, 0.06, 0.04, -0.25, 0.0, false],
    [0.67, 0.020, 0.34, 1.72, -0.07, 0.03, 0.42, 0.18, true],
    [0.21, 0.030, 0.13, 2.38, -0.03, -0.07, -0.3, 0.0, false],
    [0.50, 0.012, 0.26, 3.09, 0.08, -0.04, 0.28, 0.0, false],
    [0.72, 0.016, 0.38, 3.91, -0.08, -0.05, -0.45, 0.22, true],
    [0.30, 0.025, 0.17, 4.64, 0.04, 0.08, 0.2, 0.0, false],
    [0.44, 0.010, 0.25, 5.46, -0.04, 0.07, -0.32, 0.0, false],
    [0.37, 0.021, 0.20, 0.58, 0.10, 0.01, 0.18, 0.14, true],
    [0.60, 0.013, 0.31, 2.71, 0.02, -0.09, -0.38, 0.0, false],
    // Extra fine random hair-thin organic side shoots
    [0.46, 0.008, 0.29, 1.24, 0.05, -0.06, 0.5, 0.0, true],
    [0.39, 0.009, 0.23, 4.18, -0.06, 0.05, -0.42, 0.0, false],
    [0.52, 0.008, 0.32, 5.95, 0.01, 0.06, 0.36, 0.16, true],
  ];
  for (let i = 0; i < blades.length; i++) {
    const [h, w, arch, yaw, ox, oz, twist, kinkDrop, driedTip] = blades[i];
    const baseHex = i % 3 === 0 ? '#5D8626' : i % 2 === 0 ? '#6F982C' : '#7E9E34';
    const tipHex = driedTip
      ? i % 2 === 0
        ? '#D6B954'
        : '#C2A046'
      : i % 3 === 0
      ? '#DFEC58'
      : '#C2DA42';
    parts.push(
      createCurvedBladePart(
        h,
        w,
        arch,
        yaw,
        ox,
        oz,
        baseHex,
        tipHex,
        4,
        twist,
        kinkDrop > 0 ? 0.56 : 0,
        kinkDrop
      )
    );
  }

  // 5 slender organic arching wheat shafts with bumpy multi-grain ears & hair-thin awns
  const wheatStalks: Array<[number, number, number, number, number, number]> = [
    // [ox, oz, height, curveX, curveZ, earScale]
    [0.03, 0.02, 0.74, 0.11, 0.05, 1.05],
    [-0.06, -0.03, 0.62, -0.10, -0.06, 0.92],
    [0.07, -0.06, 0.54, 0.09, -0.08, 0.84],
    [-0.04, 0.07, 0.68, -0.07, 0.11, 0.96],
    [0.01, -0.01, 0.45, 0.06, 0.04, 0.76],
  ];
  for (let e = 0; e < wheatStalks.length; e++) {
    const [ox, oz, h, cx, cz, sc] = wheatStalks[e];
    const stalkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ox, 0, oz),
      new THREE.Vector3(ox + cx * 0.25, h * 0.36, oz + cz * 0.25),
      new THREE.Vector3(ox + cx * 0.68, h * 0.72, oz + cz * 0.68),
      new THREE.Vector3(ox + cx * 1.15, h * 0.96, oz + cz * 1.15),
    ]);
    const stalkGeo = new THREE.TubeGeometry(stalkCurve, 5, 0.0046 * sc, 4, false);
    parts.push(prepGeoForColorMerge(stalkGeo, e % 2 === 0 ? '#97AE44' : '#A8B64C'));
    stalkGeo.dispose();

    // Segmented, slightly nodding wheat ear (4 staggered organic grain spikelets + fine awns)
    const tipPt = stalkCurve.getPoint(0.95);
    const tipTan = stalkCurve.getTangent(0.95).normalize();
    const earQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipTan);
    const earColors = ['#B5AE48', '#D1C458', '#DFCE68', '#C6A94A'];
    for (let g = 0; g < 4; g++) {
      const gt = g / 3;
      const side = g % 2 === 0 ? 1 : -1;
      const grain = new THREE.DodecahedronGeometry(0.0155 * sc * (1.0 - gt * 0.22), 0);
      grain.scale(0.75, 1.55, 0.65);
      grain.translate(side * 0.006 * sc, gt * 0.072 * sc, (g % 3 - 1) * 0.004 * sc);
      grain.applyQuaternion(earQuat);
      grain.translate(tipPt.x, tipPt.y, tipPt.z);
      parts.push(prepGeoForColorMerge(grain, earColors[(e + g) % earColors.length]));
      grain.dispose();
    }
    // 4 ultra-fine wispy wheat bristles (awns) splaying naturally past the ear
    for (let a = 0; a < 4; a++) {
      const yaw = e * 1.7 + a * 1.55;
      const awnLen = (0.065 + (a % 2) * 0.028) * sc;
      const awn = new THREE.ConeGeometry(0.0018, awnLen, 3);
      awn.translate(0, awnLen * 0.5 + 0.045 * sc, 0);
      awn.rotateZ(0.14 + (a % 2) * 0.1);
      awn.rotateY(yaw);
      awn.applyQuaternion(earQuat);
      awn.translate(tipPt.x, tipPt.y, tipPt.z);
      parts.push(prepGeoForColorMerge(awn, '#E4D884'));
      awn.dispose();
    }
  }
  return mergeColoredParts(parts);
}

/** 1b. Dead Weed: wiry dried brown & ochre-yellow weed blades & bent stalks for realistic lawn/meadow imperfection */
function createDeadWeedGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // 11 crooked, uneven dried blades (mostly warm weathered browns with muted dry yellow-ochre highlights)
  const dryBlades: Array<[number, number, number, number, number, number, number, number, string, string]> = [
    // [h, w, arch, yaw, ox, oz, twist, kinkDrop, baseHex, tipHex]
    [0.44, 0.017, 0.24, 0.18, 0.0, 0.0, 0.55, 0.24, '#4E3720', '#9E7B3D'],
    [0.32, 0.013, 0.19, 1.05, 0.05, 0.03, -0.42, 0.0, '#5B4024', '#B59449'],
    [0.54, 0.015, 0.30, 1.88, -0.05, 0.04, 0.62, 0.32, '#4A341E', '#8F6D36'],
    [0.26, 0.019, 0.16, 2.62, -0.03, -0.06, -0.35, 0.18, '#634729', '#A88642'],
    [0.48, 0.011, 0.28, 3.38, 0.07, -0.03, 0.48, 0.26, '#533B22', '#C2A252'],
    [0.38, 0.014, 0.22, 4.22, -0.07, -0.04, -0.58, 0.22, '#49331D', '#896834'],
    [0.22, 0.016, 0.13, 5.04, 0.03, 0.07, 0.30, 0.0, '#6B4D2B', '#B8974B'],
    [0.42, 0.010, 0.25, 5.82, -0.02, 0.06, -0.45, 0.28, '#553D23', '#9A783C'],
    [0.58, 0.012, 0.34, 0.68, 0.04, -0.07, 0.52, 0.30, '#4F3821', '#B28F46'],
    [0.29, 0.011, 0.18, 2.15, -0.08, 0.01, -0.38, 0.0, '#604426', '#947339'],
    [0.35, 0.009, 0.23, 3.92, 0.08, 0.05, 0.44, 0.20, '#583E23', '#C6A856'],
  ];
  for (const [h, w, arch, yaw, ox, oz, twist, kinkDrop, baseHex, tipHex] of dryBlades) {
    parts.push(
      createCurvedBladePart(
        h,
        w,
        arch,
        yaw,
        ox,
        oz,
        baseHex,
        tipHex,
        4,
        twist,
        kinkDrop > 0 ? 0.52 : 0,
        kinkDrop
      )
    );
  }

  // 2 thin brittle dried weed seed-stems with tiny dry brown seed forks
  const twigs: Array<[number, number, number, number, number]> = [
    [0.02, -0.02, 0.52, 0.09, 0.06],
    [-0.05, 0.04, 0.41, -0.08, -0.05],
  ];
  for (let t = 0; t < twigs.length; t++) {
    const [ox, oz, h, cx, cz] = twigs[t];
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ox, 0, oz),
      new THREE.Vector3(ox + cx * 0.35, h * 0.42, oz + cz * 0.35),
      new THREE.Vector3(ox + cx * 0.85, h * 0.82, oz + cz * 0.85),
      new THREE.Vector3(ox + cx * 1.15, h, oz + cz * 1.15),
    ]);
    const stemGeo = new THREE.TubeGeometry(curve, 4, 0.0042, 4, false);
    parts.push(prepGeoForColorMerge(stemGeo, t === 0 ? '#684A29' : '#7A5830'));
    stemGeo.dispose();

    const tip = curve.getPoint(0.92);
    for (let f = 0; f < 3; f++) {
      const pod = new THREE.OctahedronGeometry(0.011, 0);
      pod.scale(0.65, 1.35, 0.65);
      pod.translate(
        tip.x + Math.cos(f * 2.1 + t) * 0.018,
        tip.y + (f - 1) * 0.018,
        tip.z + Math.sin(f * 2.1 + t) * 0.018
      );
      parts.push(prepGeoForColorMerge(pod, f === 1 ? '#B89748' : '#5E4123'));
      pod.dispose();
    }
  }
  return mergeColoredParts(parts);
}

/** 2. Indian Plume Grass: tall organically curved stalks crowned with irregular feathery golden-bronze plumes */
function createIndianPlumeGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Basal slender arching leaves (including 2 finer golden-brown dry outer wisps)
  for (let b = 0; b < 9; b++) {
    const yaw = (b / 9) * Math.PI * 2 + 0.22 + Math.sin(b * 2.3) * 0.14;
    const isDry = b === 2 || b === 7;
    parts.push(
      createCurvedBladePart(
        0.44 + (b % 3) * 0.1 + (b % 2) * 0.05,
        isDry ? 0.011 : 0.017,
        0.24 + (b % 3) * 0.06,
        yaw,
        Math.cos(yaw) * 0.045,
        Math.sin(yaw) * 0.045,
        isDry ? '#6B512B' : '#507D31',
        isDry ? '#C6A352' : '#B2CA50',
        4,
        (b % 2 === 0 ? 1 : -1) * 0.35
      )
    );
  }

  // 5 tall organically curved culms topped with irregular feathery golden-bronze plumes
  const stalks: Array<[number, number, number, number, number, number]> = [
    [0.0, 0.0, 1.06, 0.13, 0.09, 1.05],
    [0.09, -0.06, 0.90, -0.15, 0.11, 0.92],
    [-0.09, 0.05, 0.96, 0.12, -0.14, 0.96],
    [0.03, 0.09, 0.80, -0.10, -0.11, 0.84],
    [-0.05, -0.08, 0.72, -0.11, 0.07, 0.76],
  ];
  for (let s = 0; s < stalks.length; s++) {
    const [ox, oz, h, cx, cz, sc] = stalks[s];
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ox, 0, oz),
      new THREE.Vector3(ox + cx * 0.25, h * 0.36, oz + cz * 0.25),
      new THREE.Vector3(ox + cx * 0.68, h * 0.70, oz + cz * 0.68),
      new THREE.Vector3(ox + cx * 1.18, h * 0.98, oz + cz * 1.18),
    ]);
    const stem = new THREE.TubeGeometry(curve, 5, 0.0062 * sc, 4, false);
    parts.push(prepGeoForColorMerge(stem, s % 2 === 0 ? '#85A243' : '#9AA948'));
    stem.dispose();

    const plumeSegs: Array<[number, number, number, string]> = [
      [0.72, 0.042, 0.13, '#BA8332'],
      [0.80, 0.052, 0.14, '#D4A548'],
      [0.89, 0.044, 0.13, '#E4BE66'],
      [0.97, 0.028, 0.10, '#F4DF96'],
    ];
    for (let k = 0; k < plumeSegs.length; k++) {
      const [frac, rx, ry, col] = plumeSegs[k];
      const pt = curve.getPoint(Math.min(0.99, frac));
      const tan = curve.getTangent(Math.min(0.99, frac)).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
      // Slight organic asymmetry & irregular cluster offset so plumes never look like stacked eggs
      const offA = s * 1.9 + k * 2.1;
      const puff = new THREE.DodecahedronGeometry(1.0, 0);
      puff.scale(rx * sc * (0.9 + (k % 2) * 0.18), ry * sc, rx * sc * 0.82);
      puff.rotateY(offA);
      puff.applyQuaternion(q);
      puff.translate(
        pt.x + Math.cos(offA) * 0.012,
        pt.y,
        pt.z + Math.sin(offA) * 0.012
      );
      parts.push(prepGeoForColorMerge(puff, col));
      puff.dispose();
    }
  }
  return mergeColoredParts(parts);
}

/** 3. Carex Sedge: graceful fountain-arching olive-emerald tuft */
function createCarexSedgeGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const count = 12;
  for (let i = 0; i < count; i++) {
    const yaw = (i / count) * Math.PI * 2 + (i % 2) * 0.15;
    const h = 0.38 + (i % 3) * 0.1;
    const arch = 0.34 + (i % 3) * 0.1;
    parts.push(
      createCurvedBladePart(
        h,
        0.018,
        arch,
        yaw,
        Math.cos(yaw) * 0.03,
        Math.sin(yaw) * 0.03,
        '#2E6632',
        i % 2 === 0 ? '#7EB54C' : '#5D9844',
        4
      )
    );
  }
  return mergeColoredParts(parts);
}

/** 4. Clover Carpet: wide lush ground mat of rounded 3-leaf shamrock rosettes + bright white clover blooms */
function createCloverCarpetGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rosettes: Array<[number, number, number, number, number]> = [
    // [ox, oz, y, scale, yaw] — dense 0.62m wide shamrock cushion
    [0.0, 0.0, 0.095, 1.15, 0.2],
    [0.16, 0.09, 0.085, 1.05, 1.2],
    [-0.15, 0.10, 0.092, 1.1, 2.3],
    [0.10, -0.15, 0.082, 1.0, 3.6],
    [-0.13, -0.12, 0.088, 1.05, 4.8],
    [0.25, -0.05, 0.072, 0.94, 0.8],
    [-0.24, -0.02, 0.076, 0.98, 2.9],
    [0.04, 0.24, 0.074, 0.95, 4.1],
    [-0.03, -0.24, 0.070, 0.92, 5.4],
    [0.21, 0.19, 0.068, 0.9, 1.8],
    [-0.20, 0.18, 0.070, 0.92, 3.3],
    [0.20, -0.18, 0.066, 0.88, 0.5],
    [-0.21, -0.17, 0.068, 0.9, 4.4],
  ];

  const leafGreens = ['#268B35', '#34A242', '#1F7A2E', '#42B44C'];

  for (let r = 0; r < rosettes.length; r++) {
    const [ox, oz, y, sc, baseYaw] = rosettes[r];
    for (let l = 0; l < 3; l++) {
      const ang = baseYaw + (l * Math.PI * 2) / 3;
      const leaflet = new THREE.CircleGeometry(0.056 * sc, 7);
      leaflet.scale(1.0, 0.88, 1.0);
      leaflet.rotateX(-Math.PI * 0.45);
      leaflet.translate(0, 0, 0.046 * sc);
      leaflet.rotateY(ang);
      leaflet.translate(ox, y, oz);
      parts.push(prepGeoForColorMerge(leaflet, leafGreens[(r + l) % leafGreens.length]));
      leaflet.dispose();
    }
  }

  // 4 bright white & blush-white clover pom-pom flower heads standing slightly proud so clover reads unmistakably!
  const blooms: Array<[number, number, number, string]> = [
    [0.05, 0.04, 0.17, '#FFFFFF'],
    [-0.12, -0.06, 0.155, '#FDF4F8'],
    [0.15, -0.10, 0.145, '#FFFFFF'],
    [-0.07, 0.15, 0.16, '#F7FDE8'],
  ];
  for (const [bx, bz, by, hex] of blooms) {
    const bStem = new THREE.CylinderGeometry(0.005, 0.006, by, 4);
    bStem.translate(bx, by * 0.5, bz);
    parts.push(prepGeoForColorMerge(bStem, '#328238'));
    bStem.dispose();

    const puff = new THREE.SphereGeometry(0.038, 8, 5);
    puff.scale(1.0, 0.84, 1.0);
    puff.translate(bx, by, bz);
    parts.push(prepGeoForColorMerge(puff, hex));
    puff.dispose();
  }

  return mergeColoredParts(parts);
}

/**
 * 5. Smooth Moss Clumps: plush, smooth, semi-squashed multi-lobe dome pillows in intermixed green hues.
 * Zero angular facets, velvety rounded silhouettes, lightweight via GPU instancing.
 */
function createSmoothMossClumpGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const cushions: Array<{
    ox: number;
    oz: number;
    rx: number;
    ry: number;
    rz: number;
    hex: string;
    seed: number;
  }> = [
    { ox: 0.0, oz: 0.0, rx: 0.34, ry: 0.18, rz: 0.32, hex: '#4B8E32', seed: 1.1 },
    { ox: 0.25, oz: 0.10, rx: 0.25, ry: 0.135, rz: 0.23, hex: '#71B13B', seed: 2.3 },
    { ox: -0.23, oz: 0.12, rx: 0.24, ry: 0.145, rz: 0.26, hex: '#34702B', seed: 3.7 },
    { ox: -0.12, oz: -0.22, rx: 0.26, ry: 0.125, rz: 0.22, hex: '#5DA136', seed: 5.1 },
    { ox: 0.19, oz: -0.18, rx: 0.21, ry: 0.11, rz: 0.21, hex: '#88C241', seed: 6.4 },
    { ox: 0.03, oz: 0.24, rx: 0.19, ry: 0.105, rz: 0.18, hex: '#407D2E', seed: 7.9 },
  ];

  for (const c of cushions) {
    // 14 radial x 8 vertical smooth dome pillow — silky organic silhouette, never blocky
    const dome = new THREE.SphereGeometry(1.0, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
    const pos = dome.attributes.position as THREE.BufferAttribute;
    const baseCol = new THREE.Color(c.hex);
    const crownCol = baseCol.clone().offsetHSL(0.018, 0.08, 0.11);
    const skirtCol = baseCol.clone().multiplyScalar(0.68);
    const tmpCol = new THREE.Color();
    const cols = new Float32Array(pos.count * 3);

    for (let v = 0; v < pos.count; v++) {
      const vx = pos.getX(v);
      const vy = pos.getY(v);
      const vz = pos.getZ(v);
      const ripple =
        1.0 +
        Math.sin(vx * 3.1 + c.seed) * 0.07 +
        Math.cos(vz * 2.9 - c.seed * 0.7) * 0.065;
      const finalY = (vy - 0.13) * c.ry * ripple;
      pos.setXYZ(v, c.ox + vx * c.rx * ripple, finalY, c.oz + vz * c.rz * ripple);
      const hBlend = THREE.MathUtils.clamp((vy + 0.08) * 0.95, 0, 1);
      tmpCol.copy(skirtCol).lerp(crownCol, hBlend);
      cols[v * 3] = tmpCol.r;
      cols[v * 3 + 1] = tmpCol.g;
      cols[v * 3 + 2] = tmpCol.b;
    }

    dome.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    dome.computeVertexNormals();
    const nonIdx = dome.toNonIndexed();
    for (const attr of Object.keys(nonIdx.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'color') {
        nonIdx.deleteAttribute(attr);
      }
    }
    parts.push(nonIdx);
    dome.dispose();
  }

  return mergeColoredParts(parts);
}

/** 6a. Real Botanical Dandelions: 4 shingled tiers of long narrow strap-like ligule petals, glowing honey-orange center, recurved sepal bracts & delicate curled golden stamen filaments */
function createDandelionYellowGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Basal dandelion rosette leaves with organic outward arch & subtle twist
  for (let b = 0; b < 6; b++) {
    const yaw = (b / 6) * Math.PI * 2 + 0.25 + Math.sin(b * 1.7) * 0.18;
    parts.push(
      createCurvedBladePart(
        0.13 + (b % 3) * 0.032,
        0.026 + (b % 2) * 0.008,
        0.15 + (b % 2) * 0.04,
        yaw,
        Math.cos(yaw) * 0.02,
        Math.sin(yaw) * 0.02,
        '#296326',
        '#559836',
        3,
        (b % 2 === 0 ? 1 : -1) * 0.28
      )
    );
  }

  // 3 full-detail dandelion blooms + 1 smaller lower bloom at varied natural leans
  const flowers: Array<[number, number, number, number, number, number]> = [
    // [ox, oz, h, curveX, curveZ, bloomScale]
    [0.0, 0.0, 0.37, 0.048, 0.026, 1.08],
    [0.115, 0.072, 0.30, -0.056, 0.046, 0.94],
    [-0.105, -0.062, 0.34, 0.044, -0.052, 0.98],
    [0.062, -0.112, 0.24, -0.036, -0.038, 0.78],
  ];
  const tmpUp = new THREE.Vector3(0, 1, 0);

  for (let fIdx = 0; fIdx < flowers.length; fIdx++) {
    const [ox, oz, h, cx, cz, sc] = flowers[fIdx];
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ox, 0, oz),
      new THREE.Vector3(ox + cx * 0.28, h * 0.38, oz + cz * 0.28),
      new THREE.Vector3(ox + cx * 0.72, h * 0.74, oz + cz * 0.72),
      new THREE.Vector3(ox + cx, h, oz + cz),
    ]);
    const stem = new THREE.TubeGeometry(stemCurve, 5, 0.0056 * sc, 4, false);
    parts.push(prepGeoForColorMerge(stem, fIdx % 2 === 0 ? '#4B8836' : '#58943F'));
    stem.dispose();

    const tipPt = stemCurve.getPoint(1.0);
    const tipTan = stemCurve.getTangent(1.0).normalize();
    const headQuat = new THREE.Quaternion().setFromUnitVectors(tmpUp, tipTan);

    // Plump green calyx involucre cup underneath the rays
    const calyx = new THREE.ConeGeometry(0.024 * sc, 0.030 * sc, 7);
    calyx.rotateX(Math.PI);
    calyx.translate(0, -0.013 * sc, 0);
    calyx.applyQuaternion(headQuat);
    calyx.translate(tipPt.x, tipPt.y, tipPt.z);
    parts.push(prepGeoForColorMerge(calyx, '#3B6D2C'));
    calyx.dispose();

    // 7 small recurved downward-pointing green sepal bracts under the flower head
    for (let br = 0; br < 7; br++) {
      const ba = (br / 7) * Math.PI * 2 + fIdx * 0.5;
      const bract = new THREE.ConeGeometry(0.0045 * sc, 0.024 * sc, 3);
      bract.rotateX(Math.PI * 0.76);
      bract.translate(0, -0.010 * sc, 0.020 * sc);
      bract.rotateY(ba);
      bract.applyQuaternion(headQuat);
      bract.translate(tipPt.x, tipPt.y, tipPt.z);
      parts.push(prepGeoForColorMerge(bract, br % 2 === 0 ? '#3E722E' : '#4B8035'));
      bract.dispose();
    }

    // Deep glowing warm orange-gold recessed heart (matches photo's rich center warmth)
    const heart = new THREE.SphereGeometry(0.018 * sc, 7, 5);
    heart.scale(1.15, 0.55, 1.15);
    heart.translate(0, 0.006 * sc, 0);
    heart.applyQuaternion(headQuat);
    heart.translate(tipPt.x, tipPt.y, tipPt.z);
    parts.push(prepGeoForColorMerge(heart, '#D97B04'));
    heart.dispose();

    const petalPositions: number[] = [];
    const petalColors: number[] = [];

    const cDeepHeart = new THREE.Color('#D47504');
    const cWarmGold = new THREE.Color('#ECA208');
    const cBrightYellow = new THREE.Color('#F6D316');
    const cLemonTip = new THREE.Color('#FCEB3E');
    const cStamenBase = new THREE.Color('#A85E06');
    const cStamenTip = new THREE.Color('#DDA014');
    const tmpC = new THREE.Color();

    const v0 = new THREE.Vector3();
    const v1 = new THREE.Vector3();
    const v2 = new THREE.Vector3();
    const v3 = new THREE.Vector3();
    const v4 = new THREE.Vector3();
    const v5 = new THREE.Vector3();

    const pushVert = (v: THREE.Vector3, c: THREE.Color) => {
      petalPositions.push(v.x, v.y, v.z);
      petalColors.push(c.r, c.g, c.b);
    };

    /**
     * Adds a slender, strap-like dandelion ligule petal (parallel narrow ribbon with subtle arch/droop
     * and realistic slightly blunt/tapered tip — matching real Taraxacum officinale rays!).
     */
    const addStrapLigule = (
      ang: number,
      rStart: number,
      len: number,
      halfW: number,
      liftRad: number,
      droopRad: number,
      yBase: number,
      rollTilt: number,
      colBase: THREE.Color,
      colTip: THREE.Color
    ) => {
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const sx = -sa;
      const sz = ca;
      const rollY = Math.sin(rollTilt) * halfW;

      const r1 = rStart + Math.cos(liftRad) * (len * 0.54);
      const y1 = yBase + Math.sin(liftRad) * (len * 0.54);
      const endAngle = liftRad + droopRad;
      const r2 = r1 + Math.cos(endAngle) * (len * 0.46);
      const y2 = y1 + Math.sin(endAngle) * (len * 0.46);

      const hw0 = halfW * 0.65;
      const hw1 = halfW * 1.04;
      const hw2 = halfW * 0.52;

      v0.set(ca * rStart + sx * hw0, yBase + rollY * 0.5, sa * rStart + sz * hw0).applyQuaternion(headQuat).add(tipPt);
      v1.set(ca * rStart - sx * hw0, yBase - rollY * 0.5, sa * rStart - sz * hw0).applyQuaternion(headQuat).add(tipPt);
      v2.set(ca * r1 + sx * hw1, y1 + rollY, sa * r1 + sz * hw1).applyQuaternion(headQuat).add(tipPt);
      v3.set(ca * r1 - sx * hw1, y1 - rollY, sa * r1 - sz * hw1).applyQuaternion(headQuat).add(tipPt);
      v4.set(ca * r2 + sx * hw2, y2 + rollY * 0.6, sa * r2 + sz * hw2).applyQuaternion(headQuat).add(tipPt);
      v5.set(ca * r2 - sx * hw2, y2 - rollY * 0.6, sa * r2 - sz * hw2).applyQuaternion(headQuat).add(tipPt);

      tmpC.copy(colBase).lerp(colTip, 0.58);
      // Lower ribbon segment
      pushVert(v0, colBase); pushVert(v1, colBase); pushVert(v2, tmpC);
      pushVert(v1, colBase); pushVert(v3, tmpC); pushVert(v2, tmpC);
      // Upper strap segment (clean slender dandelion tip, not a wide fat diamond)
      pushVert(v2, tmpC); pushVert(v3, tmpC); pushVert(v4, colTip);
      pushVert(v3, tmpC); pushVert(v5, colTip); pushVert(v4, colTip);
    };

    // Tier 1: 20 outer drooping narrow strap ligules (arching gently downward over the green calyx)
    const tier1 = 20;
    for (let p = 0; p < tier1; p++) {
      const j = Math.sin(p * 3.71 + fIdx * 2.1);
      const ang = (p / tier1) * Math.PI * 2 + fIdx * 0.53 + j * 0.08;
      const len = (0.072 + 0.014 * Math.cos(p * 2.53 + fIdx)) * sc;
      const hw = (0.0046 + 0.0009 * Math.sin(p * 1.9)) * sc;
      const lift = -0.04 + 0.10 * j;
      const droop = -0.28 - 0.12 * (0.5 + 0.5 * Math.cos(p * 4.1 + fIdx));
      addStrapLigule(ang, 0.008 * sc, len, hw, lift, droop, 0.001 * sc, j * 0.25, cWarmGold, cLemonTip);
    }

    // Tier 2: 18 mid-outer horizontal fanning narrow strap ligules
    const tier2 = 18;
    for (let p = 0; p < tier2; p++) {
      const j = Math.cos(p * 2.93 + fIdx * 1.9);
      const ang = ((p + 0.5) / tier2) * Math.PI * 2 + fIdx * 0.87 + j * 0.09;
      const len = (0.064 + 0.012 * Math.sin(p * 3.1 + fIdx)) * sc;
      const hw = (0.0044 + 0.0008 * Math.cos(p * 2.3)) * sc;
      const lift = 0.12 + 0.12 * j;
      const droop = -0.18 + 0.06 * Math.sin(p * 2.7);
      addStrapLigule(ang, 0.007 * sc, len, hw, lift, droop, 0.0045 * sc, j * 0.22, cWarmGold, cBrightYellow);
    }

    // Tier 3: 14 mid-inner gently upturned golden strap ligules
    const tier3 = 14;
    for (let p = 0; p < tier3; p++) {
      const j = Math.sin(p * 4.13 + fIdx * 2.7);
      const ang = ((p + 0.25) / tier3) * Math.PI * 2 + fIdx * 1.2 + j * 0.11;
      const len = (0.048 + 0.009 * j) * sc;
      const hw = 0.0042 * sc;
      const lift = 0.34 + 0.14 * j;
      const droop = -0.10;
      addStrapLigule(ang, 0.005 * sc, len, hw, lift, droop, 0.008 * sc, j * 0.2, cDeepHeart, cBrightYellow);
    }

    // Tier 4: 10 tight inner cupped honey-orange crown ligules framing the glowing center
    const tier4 = 10;
    for (let p = 0; p < tier4; p++) {
      const j = Math.cos(p * 3.47 + fIdx * 1.3);
      const ang = ((p + 0.6) / tier4) * Math.PI * 2 + fIdx * 0.4 + j * 0.14;
      const len = (0.030 + 0.006 * j) * sc;
      const hw = 0.0038 * sc;
      const lift = 0.72 + 0.18 * j;
      const droop = -0.04;
      addStrapLigule(ang, 0.003 * sc, len, hw, lift, droop, 0.010 * sc, j * 0.18, cDeepHeart, cWarmGold);
    }

    // Delicate upright curled golden-amber stigma/stamen filaments rising across the mid-inner floret ring!
    const stamenCount = fIdx === 3 ? 12 : 20;
    const goldenAng = Math.PI * (3 - Math.sqrt(5));
    for (let s = 0; s < stamenCount; s++) {
      const sr = (0.013 + Math.sqrt((s + 0.5) / stamenCount) * 0.026) * sc;
      const sa = s * goldenAng + fIdx * 1.7;
      const ca = Math.cos(sa);
      const saSin = Math.sin(sa);
      const px = -saSin;
      const pz = ca;

      const sH = (0.017 + 0.007 * (0.5 + 0.5 * Math.sin(s * 3.9 + fIdx))) * sc;
      const lean = (0.005 + 0.004 * Math.cos(s * 2.3)) * sc;
      const sw = 0.0011 * sc;

      const bx = ca * sr;
      const bz = saSin * sr;
      const by = 0.007 * sc;
      const tx = bx + ca * lean;
      const tz = bz + saSin * lean;
      const ty = by + sH;

      // Slender upright amber filament stalk
      v0.set(bx - px * sw, by, bz - pz * sw).applyQuaternion(headQuat).add(tipPt);
      v1.set(bx + px * sw, by, bz + pz * sw).applyQuaternion(headQuat).add(tipPt);
      v2.set(tx, ty, tz).applyQuaternion(headQuat).add(tipPt);
      pushVert(v0, cStamenBase); pushVert(v1, cStamenBase); pushVert(v2, cStamenTip);

      // Tiny twin curled outward-and-down stigma hooks (iconic curly dandelion top detail!)
      const hookLen = 0.0055 * sc;
      const hookW = 0.0012 * sc;
      for (const side of [-1, 1]) {
        v3.set(tx - ca * hookW, ty, tz - saSin * hookW).applyQuaternion(headQuat).add(tipPt);
        v4.set(tx + ca * hookW, ty, tz + saSin * hookW).applyQuaternion(headQuat).add(tipPt);
        v5.set(
          tx + px * side * hookLen + ca * hookLen * 0.35,
          ty - hookLen * 0.45,
          tz + pz * side * hookLen + saSin * hookLen * 0.35
        ).applyQuaternion(headQuat).add(tipPt);
        pushVert(v3, cStamenTip); pushVert(v4, cStamenTip); pushVert(v5, cStamenBase);
      }
    }

    const petalGeo = new THREE.BufferGeometry();
    petalGeo.setAttribute('position', new THREE.Float32BufferAttribute(petalPositions, 3));
    petalGeo.setAttribute('color', new THREE.Float32BufferAttribute(petalColors, 3));
    petalGeo.computeVertexNormals();
    parts.push(petalGeo);
  }
  return mergeColoredParts(parts);
}

const DANDELION_PUFF_LAYOUT: Array<[number, number, number, number, number, number, number]> = [
  // [ox, oz, height, curveX, curveZ, spokeCount, baseRadius]
  [0.0, 0.0, 0.46, 0.052, -0.028, 38, 0.082],
  [-0.10, 0.072, 0.36, -0.048, 0.036, 30, 0.068],
  [0.092, -0.068, 0.41, 0.044, 0.038, 28, 0.072],
];

/** 6b. Organic Dandelion Puffballs: fine multi-strand gossamer blowballs with organic imperfection, missing-seed gaps & feathery 6-strand tips */
function createDandelionPuffGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const tmpUp = new THREE.Vector3(0, 1, 0);
  const tmpDir = new THREE.Vector3();
  const tmpTanA = new THREE.Vector3();
  const tmpTanB = new THREE.Vector3();
  const tmpMid = new THREE.Vector3();
  const tmpTip = new THREE.Vector3();
  const tmpProng = new THREE.Vector3();

  const pushTriCol = (
    posArr: number[],
    colArr: number[],
    ax: number, ay: number, az: number, cA: THREE.Color,
    bx: number, by: number, bz: number, cB: THREE.Color,
    cx: number, cy: number, cz: number, cC: THREE.Color
  ) => {
    posArr.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    colArr.push(cA.r, cA.g, cA.b, cB.r, cB.g, cB.b, cC.r, cC.g, cC.b);
  };

  const colSeedRoot = new THREE.Color('#B8A57E');
  const colShaft = new THREE.Color('#F3EFE6');
  const colFluff = new THREE.Color('#FFFFFF');

  for (let pIdx = 0; pIdx < DANDELION_PUFF_LAYOUT.length; pIdx++) {
    const [ox, oz, h, curveX, curveZ, spokeCount, baseRadius] = DANDELION_PUFF_LAYOUT[pIdx];
    const headX = ox + curveX;
    const headY = h;
    const headZ = oz + curveZ;

    // 1. Gracefully curved organic pale-green stem
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ox, 0, oz),
      new THREE.Vector3(ox + curveX * 0.24, h * 0.36, oz + curveZ * 0.24),
      new THREE.Vector3(ox + curveX * 0.68, h * 0.72, oz + curveZ * 0.68),
      new THREE.Vector3(headX, headY, headZ),
    ]);
    const stemGeo = new THREE.TubeGeometry(stemCurve, 5, 0.0046, 4, false);
    parts.push(prepGeoForColorMerge(stemGeo, pIdx % 2 === 0 ? '#548E3D' : '#659949'));
    stemGeo.dispose();

    // 2. Bumpy brownish-olive central seed receptacle + recurved dried bract collar
    const hub = new THREE.DodecahedronGeometry(0.0135, 0);
    hub.scale(1.0, 0.88, 1.0);
    hub.translate(headX, headY, headZ);
    parts.push(prepGeoForColorMerge(hub, '#5E4B2B'));
    hub.dispose();

    const bract = new THREE.ConeGeometry(0.016, 0.018, 6);
    bract.translate(headX, headY - 0.016, headZ);
    parts.push(prepGeoForColorMerge(bract, '#4E6E35'));
    bract.dispose();

    // 3. Organic Fibonacci-jittered fine gossamer strands with natural wind-blown missing-seed gaps
    const spokePositions: number[] = [];
    const spokeColors: number[] = [];
    for (let i = 0; i < spokeCount; i++) {
      // Natural missing-seed gaps (so it reads as an organic meadow puffball, not a mechanical orb!)
      const gapWave = Math.sin(i * 4.37 + pIdx * 2.91);
      if (gapWave > 0.84 && i % 3 === pIdx) continue;

      const t = (i + 0.5) / spokeCount;
      const y = 1 - t * 1.84;
      const rRing = Math.sqrt(Math.max(0, 1 - y * y));
      const jitterTheta = Math.sin(i * 5.71 + pIdx * 3.1) * 0.22;
      const jitterY = Math.cos(i * 4.13 + pIdx * 1.7) * 0.08;
      const theta = goldenAngle * i + pIdx * 1.37 + jitterTheta;
      tmpDir
        .set(Math.cos(theta) * rRing, THREE.MathUtils.clamp(y + jitterY, -0.92, 0.99), Math.sin(theta) * rRing)
        .normalize();

      // Organic strand length variation (0.80..1.18) so silhouette is airy & softly uneven
      const lenVar =
        0.82 +
        0.24 * (0.5 + 0.5 * Math.sin(i * 2.73 + pIdx * 1.9)) +
        0.12 * Math.cos(i * 6.11 - pIdx);
      const spokeLen = baseRadius * lenVar;

      if (Math.abs(tmpDir.y) > 0.92) {
        tmpTanA.set(1, 0, 0).cross(tmpDir).normalize();
      } else {
        tmpTanA.copy(tmpUp).cross(tmpDir).normalize();
      }
      tmpTanB.copy(tmpDir).cross(tmpTanA).normalize();

      // Slight organic wind-bow bend along each fine strand
      const bendA = Math.sin(i * 3.2 + pIdx) * 0.005;
      const bendB = Math.cos(i * 2.8 - pIdx) * 0.005;
      tmpMid.set(
        headX + tmpDir.x * spokeLen * 0.52 + tmpTanA.x * bendA + tmpTanB.x * bendB,
        headY + tmpDir.y * spokeLen * 0.52 + tmpTanA.y * bendA + tmpTanB.y * bendB,
        headZ + tmpDir.z * spokeLen * 0.52 + tmpTanA.z * bendA + tmpTanB.z * bendB
      );
      tmpTip.set(
        headX + tmpDir.x * spokeLen + tmpTanA.x * bendA * 1.5,
        headY + tmpDir.y * spokeLen + tmpTanA.y * bendA * 1.5,
        headZ + tmpDir.z * spokeLen + tmpTanA.z * bendA * 1.5
      );

      // Hair-thin 2-segment tapered gossamer strand (warm seed-root fading to pure white filament)
      const wBase = 0.0014;
      const wMid = 0.0010;
      const wTip = 0.0008;

      pushTriCol(
        spokePositions, spokeColors,
        headX - tmpTanA.x * wBase, headY - tmpTanA.y * wBase, headZ - tmpTanA.z * wBase, colSeedRoot,
        headX + tmpTanA.x * wBase, headY + tmpTanA.y * wBase, headZ + tmpTanA.z * wBase, colSeedRoot,
        tmpMid.x + tmpTanA.x * wMid, tmpMid.y + tmpTanA.y * wMid, tmpMid.z + tmpTanA.z * wMid, colShaft
      );
      pushTriCol(
        spokePositions, spokeColors,
        tmpMid.x - tmpTanA.x * wMid, tmpMid.y - tmpTanA.y * wMid, tmpMid.z - tmpTanA.z * wMid, colShaft,
        tmpMid.x + tmpTanA.x * wMid, tmpMid.y + tmpTanA.y * wMid, tmpMid.z + tmpTanA.z * wMid, colShaft,
        tmpTip.x + tmpTanA.x * wTip, tmpTip.y + tmpTanA.y * wTip, tmpTip.z + tmpTanA.z * wTip, colFluff
      );

      // 6 ultra-fine feathery pappus starburst filaments per strand tip (creates soft airy cotton halo!)
      const prongCount = 6;
      const prongLen = (0.017 + 0.005 * lenVar);
      const prongHalfW = 0.0013;
      for (let k = 0; k < prongCount; k++) {
        const a = (k / prongCount) * Math.PI * 2 + i * 0.53 + Math.sin(k * 2.1 + i) * 0.2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const sx = (-sa * tmpTanA.x + ca * tmpTanB.x) * prongHalfW;
        const sy = (-sa * tmpTanA.y + ca * tmpTanB.y) * prongHalfW;
        const sz = (-sa * tmpTanA.z + ca * tmpTanB.z) * prongHalfW;
        const splay = 0.72 + (k % 2) * 0.16;
        const fwd = 0.42 + (k % 3) * 0.14;
        tmpProng
          .set(
            tmpDir.x * fwd + (ca * tmpTanA.x + sa * tmpTanB.x) * splay,
            tmpDir.y * fwd + (ca * tmpTanA.y + sa * tmpTanB.y) * splay,
            tmpDir.z * fwd + (ca * tmpTanA.z + sa * tmpTanB.z) * splay
          )
          .normalize();
        const pLen = prongLen * (0.85 + 0.3 * (k % 2));
        pushTriCol(
          spokePositions, spokeColors,
          tmpTip.x - sx, tmpTip.y - sy, tmpTip.z - sz, colShaft,
          tmpTip.x + sx, tmpTip.y + sy, tmpTip.z + sz, colShaft,
          tmpTip.x + tmpProng.x * pLen,
          tmpTip.y + tmpProng.y * pLen,
          tmpTip.z + tmpProng.z * pLen,
          colFluff
        );
      }
    }

    const spokeGeo = new THREE.BufferGeometry();
    spokeGeo.setAttribute('position', new THREE.Float32BufferAttribute(spokePositions, 3));
    spokeGeo.setAttribute('color', new THREE.Float32BufferAttribute(spokeColors, 3));
    spokeGeo.computeVertexNormals();
    parts.push(spokeGeo);
  }

  return mergeColoredParts(parts);
}

/** 6c. Soft Translucent Inner Puffball Aura (Fresnel-feathered backlit cotton softness inside the fine strands) */
function createDandelionPuffHaloGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let pIdx = 0; pIdx < DANDELION_PUFF_LAYOUT.length; pIdx++) {
    const [ox, oz, h, curveX, curveZ, _spokes, baseRadius] = DANDELION_PUFF_LAYOUT[pIdx];
    const orb = new THREE.IcosahedronGeometry(baseRadius * 1.06, 2);
    const pos = orb.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) {
      const vx = pos.getX(v);
      const vy = pos.getY(v);
      const vz = pos.getZ(v);
      // Gentle organic lumpiness so even the translucent backlit aura is never a perfect vector sphere
      const ripple =
        0.95 +
        0.09 * Math.sin(vx * 36 + pIdx * 2.1) +
        0.07 * Math.cos(vy * 32 - vz * 29 + pIdx);
      pos.setXYZ(
        v,
        ox + curveX + vx * ripple,
        h + vy * ripple * 0.96,
        oz + curveZ + vz * ripple
      );
    }
    orb.computeVertexNormals();
    parts.push(prepGeoForColorMerge(orb, '#FFFDF5'));
    orb.dispose();
  }
  return mergeColoredParts(parts);
}

/** Extra: Daisies & Wildflowers (prominent 5-stem cheerful daisy clusters) */
function createMeadowWildflowerGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const blooms: Array<[number, number, number, number, number]> = [
    [0.0, 0.0, 0.36, 0.08, 0.05],
    [0.13, 0.08, 0.30, -0.15, 0.09],
    [-0.12, 0.07, 0.33, 0.13, -0.10],
    [0.07, -0.12, 0.28, -0.09, -0.12],
    [-0.08, -0.11, 0.31, 0.10, 0.11],
  ];
  for (const [ox, oz, h, tz, tx] of blooms) {
    const stem = new THREE.CylinderGeometry(0.007, 0.01, h, 4);
    stem.translate(0, h * 0.5, 0);
    stem.rotateX(tx);
    stem.rotateZ(tz);
    stem.translate(ox, 0, oz);
    parts.push(prepGeoForColorMerge(stem, '#3E8A36'));
    stem.dispose();

    const hx = ox - Math.sin(tz) * h;
    const hz = oz + Math.sin(tx) * h;
    for (let p = 0; p < 7; p++) {
      const a = (p / 7) * Math.PI * 2;
      const pet = new THREE.CircleGeometry(0.042, 6);
      pet.scale(1.0, 1.45, 1.0);
      pet.rotateX(-Math.PI * 0.46);
      pet.translate(0, 0, 0.046);
      pet.rotateY(a);
      pet.translate(hx, h, hz);
      parts.push(prepGeoForColorMerge(pet, '#FFFFFF'));
      pet.dispose();
    }
    const center = new THREE.SphereGeometry(0.032, 7, 5);
    center.scale(1, 0.62, 1);
    center.translate(hx, h + 0.012, hz);
    parts.push(prepGeoForColorMerge(center, '#FACC15'));
    center.dispose();
  }
  return mergeColoredParts(parts);
}

/** Extra: Woodland Ferns (wide lush 10-frond arching forest fern rosette) */
function createWoodlandFernGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const frondCount = 10;
  for (let i = 0; i < frondCount; i++) {
    const yaw = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.16;
    const h = 0.44 + (i % 2) * 0.14;
    const arch = 0.52 + (i % 2) * 0.14;
    parts.push(
      createCurvedBladePart(
        h,
        0.105,
        arch,
        yaw,
        Math.cos(yaw) * 0.03,
        Math.sin(yaw) * 0.03,
        '#1F5724',
        i % 2 === 0 ? '#5AA840' : '#408A34',
        4
      )
    );
  }
  return mergeColoredParts(parts);
}

/** Extra: Woodland Mushroom Cluster (smooth curved stems + bright spotted caps) */
function createMushroomClusterGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const shrooms: Array<[number, number, number, number, string, boolean]> = [
    [0.0, 0.0, 0.25, 0.145, '#E0352B', true],
    [0.17, 0.09, 0.17, 0.098, '#EA4838', true],
    [-0.14, -0.08, 0.14, 0.082, '#E09242', false],
  ];
  for (const [ox, oz, h, capR, capHex, spots] of shrooms) {
    const stem = new THREE.CylinderGeometry(capR * 0.24, capR * 0.34, h, 8);
    stem.translate(ox, h * 0.5, oz);
    parts.push(prepGeoForColorMerge(stem, '#F7EED8'));
    stem.dispose();

    const cap = new THREE.SphereGeometry(capR, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.56);
    cap.scale(1.0, 0.68, 1.0);
    cap.translate(ox, h * 0.86, oz);
    parts.push(prepGeoForColorMerge(cap, capHex));
    cap.dispose();

    const gill = new THREE.CircleGeometry(capR * 0.96, 10);
    gill.rotateX(Math.PI / 2);
    gill.translate(ox, h * 0.87, oz);
    parts.push(prepGeoForColorMerge(gill, '#EFE0BE'));
    gill.dispose();

    if (spots) {
      for (let s = 0; s < 5; s++) {
        const a = (s / 5) * Math.PI * 2 + 0.5;
        const dot = new THREE.SphereGeometry(capR * 0.17, 6, 4);
        dot.scale(1, 0.45, 1);
        dot.translate(
          ox + Math.cos(a) * capR * 0.52,
          h * 0.86 + capR * 0.54,
          oz + Math.sin(a) * capR * 0.52
        );
        parts.push(prepGeoForColorMerge(dot, '#FFFFFF'));
        dot.dispose();
      }
    }
  }
  return mergeColoredParts(parts);
}

/** Extra: Tall Reeds */
function createTallReedsGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const yaw = (i / 9) * Math.PI * 2 + 0.2;
    parts.push(
      createCurvedBladePart(
        0.92 + (i % 3) * 0.18,
        0.026,
        0.24,
        yaw,
        Math.cos(yaw) * 0.06,
        Math.sin(yaw) * 0.06,
        '#366430',
        '#86AE4A',
        4
      )
    );
  }
  return mergeColoredParts(parts);
}

/**
 * Builds an organic, gritty, velvety-fuzzy cattail head with top/bottom depth vignette,
 * irregular biological silhouette, terminal male spike, and fine micro-fuzz wisps (great up close & in DOF!).
 */
export function buildOrganicCattailHeadParts(params: {
  baseRadius: number;
  headLength: number;
  seed: number;
  withCottonBurst?: boolean;
}): THREE.BufferGeometry[] {
  const { baseRadius, headLength, seed, withCottonBurst = false } = params;
  const parts: THREE.BufferGeometry[] = [];

  // 1. Irregular organic sculpted velvet head (10 radial x 12 vertical rings with subtle wobble + gritty vignette)
  const radSegs = 10;
  const hSegs = 12;
  const cyl = new THREE.CylinderGeometry(baseRadius, baseRadius, headLength, radSegs, hSegs, false);
  const pos = cyl.attributes.position as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);

  const colVignetteDark = new THREE.Color('#231209'); // rich dark vignette at top & bottom shoulders
  const colBellyRich = new THREE.Color('#5A331C');    // velvety warm sienna-mahogany belly
  const colGrittyTaupe = new THREE.Color('#7C5B3E');  // dusty weathered grit & sun-warmed highlights
  const tmpC = new THREE.Color();

  for (let v = 0; v < pos.count; v++) {
    let vx = pos.getX(v);
    const vy = pos.getY(v);
    let vz = pos.getZ(v);
    const u = THREE.MathUtils.clamp(vy / Math.max(0.001, headLength) + 0.5, 0, 1); // 0 bottom .. 1 top
    const ang = Math.atan2(vz, vx);

    // Rounded organic cigar taper (full slightly above middle, soft tapered shoulders, imperfect biological wobble)
    const capTaper = Math.pow(Math.sin(u * Math.PI), 0.36);
    const asymSwell = 0.92 + 0.14 * Math.sin(u * Math.PI * 1.15 - 0.18);
    const organicLump =
      1.0 +
      0.085 * Math.sin(u * 13.7 + seed * 2.1 + ang * 2.0) +
      0.065 * Math.cos(u * 21.3 - ang * 3.0 + seed * 4.3) +
      0.045 * Math.sin(ang * 5.0 + u * 9.0 + seed);
    const rScale = Math.max(0.08, capTaper * asymSwell * organicLump);

    // Subtle organic bend along head axis
    const bendX = Math.sin(u * Math.PI) * baseRadius * 0.24 * Math.sin(seed * 1.7);
    const bendZ = Math.sin(u * Math.PI) * baseRadius * 0.24 * Math.cos(seed * 2.3);
    vx = vx * rScale + bendX;
    vz = vz * rScale + bendZ;
    pos.setXYZ(v, vx, vy, vz);

    // Gritty color gradient + strong top/bottom depth vignette
    const endVignette = Math.pow(Math.sin(u * Math.PI), 0.72); // 0 at ends, 1 across belly
    const grit =
      0.5 +
      0.32 * Math.sin(u * 31.0 + ang * 4.0 + seed * 5.1) +
      0.18 * Math.cos(u * 47.0 - ang * 7.0 + seed * 2.7);
    tmpC.copy(colVignetteDark).lerp(colBellyRich, 0.22 + endVignette * 0.78);
    tmpC.lerp(colGrittyTaupe, THREE.MathUtils.clamp((grit - 0.38) * 0.65, 0, 0.52) * endVignette);
    // Slight directional ambient depth (one side subtly deeper umber for 3D volume!)
    const sideShade = 0.84 + 0.22 * (0.5 + 0.5 * Math.cos(ang - 0.9 + seed));
    tmpC.multiplyScalar(sideShade);
    cols[v * 3] = tmpC.r;
    cols[v * 3 + 1] = tmpC.g;
    cols[v * 3 + 2] = tmpC.b;
  }
  cyl.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  cyl.computeVertexNormals();
  const headNonIdx = cyl.toNonIndexed();
  for (const attr of Object.keys(headNonIdx.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'color') {
      headNonIdx.deleteAttribute(attr);
    }
  }
  parts.push(headNonIdx);
  cyl.dispose();

  // 2. Ultra-fine organic velvet fuzz around the entire silhouette (soft micro-hairs, never jagged spikes!)
  const fuzzPos: number[] = [];
  const fuzzCol: number[] = [];
  const fuzzCount = 46;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const fDark = new THREE.Color('#3B2112');
  const fMid = new THREE.Color('#6D492F');
  const fTip = new THREE.Color('#9E8162');

  for (let i = 0; i < fuzzCount; i++) {
    const u = 0.08 + ((i + 0.5) / fuzzCount) * 0.84;
    const ang = i * golden * 2.1 + seed * 3.7;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const capTaper = Math.pow(Math.sin(u * Math.PI), 0.36);
    const r = baseRadius * capTaper * (0.94 + 0.08 * Math.sin(i * 4.7 + seed));
    const y = (u - 0.5) * headLength;
    const bx = ca * r;
    const bz = sa * r;

    // Tiny wispy velvety micro-hair tangent & slightly outward
    const hairLen = baseRadius * (0.20 + 0.16 * (0.5 + 0.5 * Math.sin(i * 6.3 + seed)));
    const hairW = baseRadius * 0.075;
    const tiltY = (Math.sin(i * 3.9 + seed) * 0.45 + 0.25) * hairLen;
    const tx = bx + ca * hairLen;
    const ty = y + tiltY;
    const tz = bz + sa * hairLen;

    const px = -sa * hairW;
    const pz = ca * hairW;
    const rootC = i % 3 === 0 ? fDark : fMid;
    const tipC = i % 4 === 0 ? fTip : fMid;

    fuzzPos.push(
      bx - px, y - hairW * 0.6, bz - pz,
      bx + px, y + hairW * 0.6, bz + pz,
      tx, ty, tz
    );
    fuzzCol.push(
      rootC.r, rootC.g, rootC.b,
      rootC.r, rootC.g, rootC.b,
      tipC.r, tipC.g, tipC.b
    );
  }

  // Optional tiny pale cotton-seed fluff burst peeking organically from 1 weathered head
  if (withCottonBurst) {
    const burstY = headLength * 0.12;
    const burstAng = seed * 1.9 + 0.8;
    const cFluff = new THREE.Color('#D9CEB8');
    const cWarm = new THREE.Color('#B59D7C');
    for (let f = 0; f < 10; f++) {
      const a = burstAng + (f - 4.5) * 0.16;
      const r0 = baseRadius * 0.92;
      const len = baseRadius * (0.36 + (f % 3) * 0.14);
      const w = baseRadius * 0.14;
      const x0 = Math.cos(a) * r0;
      const z0 = Math.sin(a) * r0;
      const y0 = burstY + Math.sin(f * 2.1) * baseRadius * 0.35;
      fuzzPos.push(
        x0, y0 - w, z0,
        x0, y0 + w, z0,
        Math.cos(a) * (r0 + len), y0 + (f % 2 === 0 ? 0.01 : -0.008), Math.sin(a) * (r0 + len)
      );
      fuzzCol.push(
        cWarm.r, cWarm.g, cWarm.b,
        cWarm.r, cWarm.g, cWarm.b,
        cFluff.r, cFluff.g, cFluff.b
      );
    }
  }

  const fuzzGeo = new THREE.BufferGeometry();
  fuzzGeo.setAttribute('position', new THREE.Float32BufferAttribute(fuzzPos, 3));
  fuzzGeo.setAttribute('color', new THREE.Float32BufferAttribute(fuzzCol, 3));
  fuzzGeo.computeVertexNormals();
  parts.push(fuzzGeo);

  // 3. Slender dried terminal male flower spike rising delicately above the velvet head
  const spikeLen = headLength * 0.42;
  const spike = new THREE.ConeGeometry(baseRadius * 0.15, spikeLen, 4);
  spike.translate(0, headLength * 0.5 + spikeLen * 0.46, 0);
  spike.rotateZ(Math.sin(seed * 3.1) * 0.12);
  parts.push(prepGeoForColorMerge(spike, '#7A633C'));
  spike.dispose();

  return parts;
}

/** Extra: Organic, Imperfect Velvety-Fuzzy Cattails (shared by Grass Ecosystem & Water Banks!) */
export function createOrganicCattailClumpGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tmpUp = new THREE.Vector3(0, 1, 0);
  const stalks: Array<[number, number, number, number, number, number, boolean]> = [
    // [ox, oz, height, curveX, curveZ, headRadius, cottonBurst]
    [0.0, 0.0, 1.08, 0.075, 0.032, 0.033, true],
    [0.12, 0.08, 0.89, -0.095, 0.055, 0.029, false],
    [-0.10, 0.06, 0.98, 0.085, -0.068, 0.031, false],
  ];
  for (let sIdx = 0; sIdx < stalks.length; sIdx++) {
    const [ox, oz, h, cx, cz, headR, burst] = stalks[sIdx];
    const stalkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ox, 0, oz),
      new THREE.Vector3(ox + cx * 0.28, h * 0.36, oz + cz * 0.28),
      new THREE.Vector3(ox + cx * 0.72, h * 0.72, oz + cz * 0.72),
      new THREE.Vector3(ox + cx * 1.04, h * 0.96, oz + cz * 1.04),
    ]);
    const stem = new THREE.TubeGeometry(stalkCurve, 6, 0.0115, 5, false);
    parts.push(prepGeoForColorMerge(stem, sIdx % 2 === 0 ? '#427535' : '#53823A'));
    stem.dispose();

    const headCenter = stalkCurve.getPoint(0.84);
    const headTan = stalkCurve.getTangent(0.84).normalize();
    const headQuat = new THREE.Quaternion().setFromUnitVectors(tmpUp, headTan);
    const headParts = buildOrganicCattailHeadParts({
      baseRadius: headR,
      headLength: 0.175 + (sIdx % 2) * 0.025,
      seed: 1.7 + sIdx * 3.1,
      withCottonBurst: burst,
    });
    for (const hp of headParts) {
      hp.applyQuaternion(headQuat);
      hp.translate(headCenter.x, headCenter.y, headCenter.z);
      parts.push(hp);
    }
  }

  // 7 organic arching sword-like marsh leaves (including 2 weathered yellowing-brown outer blades)
  for (let i = 0; i < 7; i++) {
    const yaw = (i / 7) * Math.PI * 2 + 0.35 + Math.sin(i * 1.9) * 0.16;
    const isDry = i === 1 || i === 5;
    parts.push(
      createCurvedBladePart(
        0.74 + (i % 3) * 0.14,
        0.022 + (i % 2) * 0.006,
        0.22 + (i % 3) * 0.05,
        yaw,
        Math.cos(yaw) * 0.04,
        Math.sin(yaw) * 0.04,
        isDry ? '#564726' : '#366430',
        isDry ? '#B29248' : '#6A9A43',
        4,
        (i % 2 === 0 ? 1 : -1) * 0.32,
        isDry ? 0.58 : 0,
        isDry ? 0.24 : 0
      )
    );
  }
  return mergeColoredParts(parts);
}

/** Extra: Smooth Field Rocks & Pebbles */
function createSmoothFieldStoneGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const stones: Array<[number, number, number, number, number, string]> = [
    [0.0, 0.0, 0.24, 0.14, 0.2, '#828680'],
    [0.2, 0.1, 0.12, 0.075, 0.11, '#757A71'],
    [-0.15, 0.12, 0.095, 0.06, 0.085, '#8F9187'],
  ];
  for (let s = 0; s < stones.length; s++) {
    const [ox, oz, rx, ry, rz, hex] = stones[s];
    const rock = new THREE.IcosahedronGeometry(1.0, 2);
    const pos = rock.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) {
      const vx = pos.getX(v);
      const vy = pos.getY(v);
      const vz = pos.getZ(v);
      const n = 1.0 + Math.sin(vx * 3.0 + s) * 0.1 + Math.cos(vz * 2.8 - s) * 0.08;
      pos.setXYZ(v, ox + vx * rx * n, (vy * 0.8 + 0.12) * ry * n, oz + vz * rz * n);
    }
    rock.computeVertexNormals();
    parts.push(prepGeoForColorMerge(rock, hex));
    rock.dispose();
  }
  return mergeColoredParts(parts);
}

/** Extra: Fallen Leaves & Woodland Twigs */
function createTwigsAndLeavesGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const twig1 = new THREE.CylinderGeometry(0.012, 0.018, 0.46, 5);
  twig1.rotateZ(Math.PI / 2 - 0.06);
  twig1.rotateY(0.4);
  twig1.translate(0.0, 0.028, 0.0);
  parts.push(prepGeoForColorMerge(twig1, '#6E4C32'));
  twig1.dispose();

  const twig2 = new THREE.CylinderGeometry(0.009, 0.013, 0.30, 5);
  twig2.rotateZ(Math.PI / 2 + 0.08);
  twig2.rotateY(-0.85);
  twig2.translate(0.12, 0.022, 0.1);
  parts.push(prepGeoForColorMerge(twig2, '#5E3F29'));
  twig2.dispose();

  const leafCols = ['#C47028', '#D89232', '#A65222', '#E0AE40', '#966E32'];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3;
    const rad = 0.08 + (i % 3) * 0.11;
    const leaf = new THREE.CircleGeometry(0.068, 6);
    leaf.scale(1.3, 0.72, 1.0);
    leaf.rotateX(-Math.PI / 2 + 0.1);
    leaf.rotateY(a * 1.7);
    leaf.translate(Math.cos(a) * rad, 0.02 + (i % 2) * 0.008, Math.sin(a) * rad);
    parts.push(prepGeoForColorMerge(leaf, leafCols[i % leafCols.length]));
    leaf.dispose();
  }
  return mergeColoredParts(parts);
}

/** Extra: Woodland Berry Tufts */
function createBerryTuftGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const yaw = (i / 7) * Math.PI * 2;
    parts.push(
      createCurvedBladePart(0.28 + (i % 2) * 0.06, 0.055, 0.24, yaw, 0, 0, '#285C2A', '#448B3B', 3)
    );
  }
  const berries: Array<[number, number, number]> = [
    [0.06, 0.04, 0.2],
    [-0.07, 0.06, 0.18],
    [0.02, -0.08, 0.22],
    [-0.05, -0.05, 0.17],
    [0.1, -0.02, 0.16],
  ];
  for (let b = 0; b < berries.length; b++) {
    const [bx, bz, by] = berries[b];
    const orb = new THREE.SphereGeometry(0.032, 7, 5);
    orb.translate(bx, by, bz);
    parts.push(prepGeoForColorMerge(orb, b % 2 === 0 ? '#DC2626' : '#E11D48'));
    orb.dispose();
  }
  return mergeColoredParts(parts);
}

/** Fast deterministic spatial hash in [0, 1) */
function hash2(x: number, z: number, salt: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Smooth organic patch field in [0, 1] so moss, clover, weeds & flowers cluster naturally */
function organicPatch(x: number, z: number, freq: number, salt: number): number {
  const v =
    Math.sin(x * freq + salt * 1.7) * Math.cos(z * freq * 0.92 - salt * 1.1) * 0.55 +
    Math.sin((x + z) * freq * 1.73 + salt * 2.9) * 0.3 +
    Math.cos((x - z) * freq * 0.48 + salt * 0.6) * 0.15;
  return THREE.MathUtils.clamp(v * 0.5 + 0.5, 0, 1);
}

interface GrassSpot {
  x: number;
  y: number;
  z: number;
  code: number;
}

interface InstanceTransform {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  ry: number;
  col: string;
}

type FloraBucketKey =
  | 'weedy'
  | 'deadWeed'
  | 'indianGrass'
  | 'carex'
  | 'clover'
  | 'moss'
  | 'dandelions'
  | 'dandelionPuffs'
  | 'wildflowers'
  | 'ferns'
  | 'mushrooms'
  | 'reeds'
  | 'cattails'
  | 'rocks'
  | 'twigsLeaves'
  | 'berryTufts';

/**
 * Builds all GPU-instanced specialty grass varieties & dropdown extra flora/props,
 * partitioned strictly per painted Grass Preset strip so painting Pristine Lawn, Wildflower Meadow,
 * Forest Floor, Golden Prairie, Clover Glade, and Marsh & Reeds side by side shows dramatic variety!
 */
export function buildGrassEcosystemPropsGroup(
  terrain: TerrainData,
  grassCfg: GrassFieldConfig,
  timeUniform: { value: number }
): THREE.Group | null {
  if (!grassCfg.enabled || grassCfg.quality === 'off') return null;

  const worldRadius = getTerrainRadius(terrain);
  const size = terrain.size;
  const width = size + 1;
  const step = (2 * worldRadius) / size;
  const cellArea = step * step;
  const waterLevel = IslandTerrain.waterLevel;
  const hasMainCave = terrainHasMainMountainCave(terrain);
  const caves = terrain.caves ?? [];
  const waterBodies = terrain.waterBodies ?? [];
  const presetGrid = terrain.grassPresetGrid;
  const hasPresetGrid = Boolean(presetGrid && presetGrid.length === width * width);

  // Quality tier multiplier
  const tierMul =
    grassCfg.quality === 'ultra'
      ? 1.35
      : grassCfg.quality === 'dense'
      ? 1.12
      : grassCfg.quality === 'lush'
      ? 0.88
      : 0.58;

  // Partition eligible grass cells by their painted preset code (0 = default/active preset, 1..7 = painted strip)
  const spotsByCode = new Map<number, GrassSpot[]>();

  for (let r = 2; r < size - 2; r++) {
    const rowOff = r * width;
    for (let c = 2; c < size - 2; c++) {
      const idx = rowOff + c;
      const layer = terrain.layers[idx] ?? 0;
      if (layer !== 0 && layer !== 4 && layer !== 9) continue;

      const code = hasPresetGrid ? (presetGrid![idx] ?? 0) : 0;
      // On very large grids, thin out unpainted default cells slightly while keeping painted strips at 100% full resolution
      if (code === 0 && size > 96 && ((r & 1) === 1 || (c & 1) === 1)) continue;

      const wx = -worldRadius + c * step;
      const wz = -worldRadius + r * step;
      const h = terrain.heights[idx];
      if (h < waterLevel + 0.34 || h > 27.5) continue;

      // Slope check
      const hL = terrain.heights[rowOff + c - 1];
      const hR = terrain.heights[rowOff + c + 1];
      const hD = terrain.heights[(r - 1) * width + c];
      const hU = terrain.heights[(r + 1) * width + c];
      const nx = hL - hR;
      const nyRaw = 2.0 * step;
      const nz = hD - hU;
      const ny = nyRaw / (Math.hypot(nx, nyRaw, nz) || 1);
      if (ny < 0.72) continue;

      // Avoid bleeding onto painted dirt roads
      const lN = terrain.layers[(r - 1) * width + c] ?? 0;
      const lS = terrain.layers[(r + 1) * width + c] ?? 0;
      const lW = terrain.layers[rowOff + c - 1] ?? 0;
      const lE = terrain.layers[rowOff + c + 1] ?? 0;
      if (
        lN === 6 || lN === 8 || lS === 6 || lS === 8 ||
        lW === 6 || lW === 8 || lE === 6 || lE === 8
      ) {
        continue;
      }

      // Skip caves
      if (hasMainCave && isInsideMountainCave(wx, wz)) continue;
      if (caves.length > 0 && isInsideCarvedCave(terrain, wx, wz, 0.35).inside) continue;

      // Skip submerged inside elevated water bodies
      let wet = false;
      for (let wi = 0; wi < waterBodies.length; wi++) {
        const wb = waterBodies[wi];
        const wy = waterLevel + Math.max(0, wb.waterLevelOffset ?? 0);
        if (h < wy + 0.25) {
          if (wb.points && wb.points.length >= 2) {
            const hw = Math.max(2.0, (wb.width || 4.2) * 0.55);
            for (let pi = 0; pi < wb.points.length; pi++) {
              const dx = wx - wb.points[pi][0];
              const dz = wz - wb.points[pi][1];
              if (dx * dx + dz * dz < hw * hw) {
                wet = true;
                break;
              }
            }
          } else {
            const rx = Math.max(2.0, wb.radiusX || 5);
            const rz = Math.max(2.0, wb.radiusZ || 5);
            const dx = (wx - wb.center[0]) / rx;
            const dz = (wz - wb.center[1]) / rz;
            if (dx * dx + dz * dz < 1.05) wet = true;
          }
        }
        if (wet) break;
      }
      if (wet) continue;

      let arr = spotsByCode.get(code);
      if (!arr) {
        arr = [];
        spotsByCode.set(code, arr);
      }
      arr.push({ x: wx, y: h, z: wz, code });
    }
  }

  if (spotsByCode.size === 0) return null;

  // Verify sub-scattered coordinates stay inside the exact same grass preset strip
  const pointMatchesCode = (px: number, pz: number, expectedCode: number): boolean => {
    const col = Math.round(((px + worldRadius) / (2 * worldRadius)) * size);
    const row = Math.round(((pz + worldRadius) / (2 * worldRadius)) * size);
    if (col < 1 || col >= size || row < 1 || row >= size) return false;
    const idx = row * width + col;
    const l = terrain.layers[idx] ?? 0;
    if (l !== 0 && l !== 4 && l !== 9) return false;
    if (hasPresetGrid) {
      const c = presetGrid![idx] ?? 0;
      if (c !== expectedCode) return false;
    }
    return true;
  };

  const buckets: Record<FloraBucketKey, InstanceTransform[]> = {
    weedy: [],
    deadWeed: [],
    indianGrass: [],
    carex: [],
    clover: [],
    moss: [],
    dandelions: [],
    dandelionPuffs: [],
    wildflowers: [],
    ferns: [],
    mushrooms: [],
    reeds: [],
    cattails: [],
    rocks: [],
    twigsLeaves: [],
    berryTufts: [],
  };

  /**
   * Area-aware sub-cell scatterer: guarantees small painted strips (e.g. 10m x 30m) get dense,
   * unmistakable coverage of clover, daisies, dandelions, moss pillows, weeds & plumes while
   * staying fast and capped on massive full-island fields!
   */
  const scatterInPreset = (
    targetArr: InstanceTransform[],
    spots: GrassSpot[],
    expectedCode: number,
    density: number,
    perSqM: number,
    maxForBucket: number,
    salt: number,
    patchFreq: number,
    patchStrength: number,
    palette: string[],
    scaleBuilder: (r1: number, r2: number) => [number, number, number],
    yOffset = -0.015
  ) => {
    if (spots.length === 0 || density <= 0.02) return;
    const totalArea = spots.length * cellArea;
    const desiredTotal = Math.min(
      maxForBucket,
      Math.max(18, Math.round(totalArea * perSqM * density * tierMul))
    );
    const avgPerSpot = desiredTotal / spots.length;

    let added = 0;
    if (avgPerSpot >= 1.0) {
      // High local density (e.g. painted strips): place multiple organically jittered instances inside each grid cell!
      const subCount = Math.min(18, Math.max(1, Math.ceil(avgPerSpot * 1.25)));
      const keepProb = Math.min(1.0, avgPerSpot / subCount);
      for (let i = 0; i < spots.length && added < desiredTotal; i++) {
        const sp = spots[i];
        const patchVal = organicPatch(sp.x, sp.z, patchFreq, salt);
        const localMult = THREE.MathUtils.lerp(1.0, 0.38 + patchVal * 1.15, patchStrength);
        for (let k = 0; k < subCount && added < desiredTotal; k++) {
          const kSalt = salt + k * 19.37;
          if (hash2(sp.x, sp.z, kSalt + 0.7) > keepProb * localMult) continue;
          const jx = (hash2(sp.x, sp.z, kSalt + 2.3) - 0.5) * step * 0.96;
          const jz = (hash2(sp.x, sp.z, kSalt + 4.1) - 0.5) * step * 0.96;
          const px = sp.x + jx;
          const pz = sp.z + jz;
          if (!pointMatchesCode(px, pz, expectedCode)) continue;
          const py = sampleTerrainHeight(terrain, px, pz) + yOffset;
          if (py < waterLevel + 0.25) continue;

          const r1 = hash2(px, pz, kSalt + 6.1);
          const r2 = hash2(px, pz, kSalt + 7.9);
          const ry = hash2(px, pz, kSalt + 9.7) * Math.PI * 2;
          const [sx, sy, sz] = scaleBuilder(r1, r2);
          const colIdx = Math.floor(hash2(px, pz, kSalt + 11.3) * palette.length) % palette.length;
          targetArr.push({ x: px, y: py, z: pz, sx, sy, sz, ry, col: palette[colIdx] });
          added++;
        }
      }
    } else {
      // Broad island coverage: evenly distribute across all spots up to cap
      const keepProb = Math.min(1.0, avgPerSpot * 1.35);
      for (let i = 0; i < spots.length && added < desiredTotal; i++) {
        const sp = spots[i];
        const patchVal = organicPatch(sp.x, sp.z, patchFreq, salt);
        const localMult = THREE.MathUtils.lerp(1.0, 0.35 + patchVal * 1.25, patchStrength);
        if (hash2(sp.x, sp.z, salt + 1.1) > keepProb * localMult) continue;
        const jx = (hash2(sp.x, sp.z, salt + 2.7) - 0.5) * step * 0.92;
        const jz = (hash2(sp.x, sp.z, salt + 4.3) - 0.5) * step * 0.92;
        const px = sp.x + jx;
        const pz = sp.z + jz;
        if (!pointMatchesCode(px, pz, expectedCode)) continue;
        const py = sampleTerrainHeight(terrain, px, pz) + yOffset;
        if (py < waterLevel + 0.25) continue;

        const r1 = hash2(px, pz, salt + 6.1);
        const r2 = hash2(px, pz, salt + 7.9);
        const ry = hash2(px, pz, salt + 9.7) * Math.PI * 2;
        const [sx, sy, sz] = scaleBuilder(r1, r2);
        const colIdx = Math.floor(hash2(px, pz, salt + 11.3) * palette.length) % palette.length;
        targetArr.push({ x: px, y: py, z: pz, sx, sy, sz, ry, col: palette[colIdx] });
        added++;
      }
    }
  };

  // Populate flora for EVERY active preset strip independently!
  const activePresetCount = Math.max(1, spotsByCode.size);
  const perPresetCapScale = activePresetCount > 1 ? Math.max(0.45, 1.35 / activePresetCount) : 1.0;

  for (const [code, spots] of spotsByCode.entries()) {
    const cfg = resolveGrassZoneConfig(code, grassCfg);
    if (!cfg.enabled || cfg.quality === 'off') continue;

    const varieties = resolveGrassVarieties(cfg);
    const extras = resolveGrassExtraProps(cfg);

    const activeVar = new Map<GrassVarietyKind, number>();
    const varDistribution = new Map<GrassVarietyKind, 'clumped' | 'even'>();
    for (const v of varieties) {
      if (v.kind === 'normal') continue;
      if (v.enabled && v.density > 0.02) {
        activeVar.set(v.kind, THREE.MathUtils.clamp(v.density, 0.05, 1.5));
        if (v.distribution) varDistribution.set(v.kind, v.distribution);
      }
    }

    const activeEx = new Map<GrassExtraPropKind, number>();
    for (const ex of extras) {
      if (ex.enabled && ex.density > 0.02) {
        const prev = activeEx.get(ex.kind) ?? 0;
        activeEx.set(ex.kind, Math.min(1.5, prev + THREE.MathUtils.clamp(ex.density, 0.05, 1.5)));
      }
    }

    if (activeVar.size === 0 && activeEx.size === 0) continue;

    const heightRatio = THREE.MathUtils.clamp((cfg.bladeHeight ?? 0.26) / 0.28, 0.68, 1.65);

    // 1. Weedy Wheat Grass
    const weedyD = activeVar.get('weedy');
    if (weedyD) {
      scatterInPreset(
        buckets.weedy,
        spots,
        code,
        weedyD,
        0.95,
        Math.round(3200 * perPresetCapScale),
        11 + code * 3,
        0.12,
        0.45,
        ['#F5FFCA', '#E9FA9E', '#FFFFFF', '#DDF58C'],
        (r1, r2) => {
          const w = 0.85 + r1 * 0.65;
          const h = (0.78 + r2 * 0.68) * Math.pow(heightRatio, 0.42);
          return [w, h, w];
        }
      );
    }

    // 1b. Dead Weed (dried yellow-ochre & warm brown blades — Clumped or Evenly Dispersed!)
    const deadWeedD = activeVar.get('deadWeed');
    if (deadWeedD) {
      const distMode = varDistribution.get('deadWeed') ?? 'clumped';
      const isClumped = distMode === 'clumped';
      scatterInPreset(
        buckets.deadWeed,
        spots,
        code,
        deadWeedD,
        isClumped ? 1.15 : 1.05,
        Math.round(3400 * perPresetCapScale),
        17 + code * 3,
        isClumped ? 0.16 : 0.05,
        isClumped ? 0.92 : 0.06,
        ['#FFF6E2', '#F4E4C4', '#E8D5B0', '#FFECC6', '#DCC49E'],
        (r1, r2) => {
          const w = 0.78 + r1 * 0.64;
          const h = (0.68 + r2 * 0.62) * Math.pow(heightRatio, 0.55);
          return [w, h, w];
        }
      );
    }

    // 2. Indian Plume Grass
    const indianD = activeVar.get('indianGrass');
    if (indianD) {
      scatterInPreset(
        buckets.indianGrass,
        spots,
        code,
        indianD,
        0.58,
        Math.round(2100 * perPresetCapScale),
        23 + code * 3,
        0.1,
        0.52,
        ['#FFFDF0', '#FBF0D4', '#FFF5D6', '#F0E0B8'],
        (r1, r2) => {
          const w = 0.88 + r1 * 0.45;
          const h = (0.85 + r2 * 0.48) * Math.pow(heightRatio, 0.35);
          return [w, h, w];
        }
      );
    }

    // 3. Carex Sedge
    const carexD = activeVar.get('carex');
    if (carexD) {
      scatterInPreset(
        buckets.carex,
        spots,
        code,
        carexD,
        0.85,
        Math.round(2800 * perPresetCapScale),
        37 + code * 3,
        0.11,
        0.42,
        ['#EEFFE2', '#DCF5CA', '#F6FFEC', '#CEE8BC'],
        (r1, r2) => {
          const w = 0.88 + r1 * 0.55;
          const h = (0.82 + r2 * 0.48) * Math.pow(heightRatio, 0.42);
          return [w, h, w];
        }
      );
    }

    // 4. Clover Carpet (major ground-covering shamrock mat!)
    const cloverD = activeVar.get('clover');
    if (cloverD) {
      scatterInPreset(
        buckets.clover,
        spots,
        code,
        cloverD,
        1.85,
        Math.round(4800 * perPresetCapScale),
        51 + code * 3,
        0.12,
        0.35,
        ['#FFFFFF', '#F0FFE8', '#E4FAD8', '#F6FFED'],
        (r1, r2) => {
          const w = 0.95 + r1 * 0.72;
          const h = 0.9 + r2 * 0.45;
          return [w, h, w];
        },
        -0.006
      );
    }

    // 5. Smooth Moss Clumps (velvety semi-squashed multi-green cushions!)
    const mossD = activeVar.get('moss');
    if (mossD) {
      scatterInPreset(
        buckets.moss,
        spots,
        code,
        mossD,
        1.05,
        Math.round(3200 * perPresetCapScale),
        67 + code * 3,
        0.13,
        0.55,
        ['#EAFFD4', '#D4F6BC', '#F5FFC8', '#CBE8B0', '#E2F8C4'],
        (r1, r2) => {
          const w = 0.85 + r1 * 0.92;
          const h = 0.78 + r2 * 0.58;
          return [w, h, w * (0.86 + r2 * 0.28)];
        },
        -0.012
      );
    }

    // 6. Dandelions (sunny golden blooms + fluffy white seed puffs)
    const dandD = activeVar.get('dandelions');
    if (dandD) {
      scatterInPreset(
        buckets.dandelions,
        spots,
        code,
        dandD,
        0.95,
        Math.round(3000 * perPresetCapScale),
        83 + code * 3,
        0.12,
        0.4,
        ['#FFFFFF', '#FFFBE0', '#FFF6CC'],
        (r1, r2) => {
          const s = 0.88 + r1 * 0.48;
          return [s, s * (0.85 + r2 * 0.42), s];
        }
      );
      scatterInPreset(
        buckets.dandelionPuffs,
        spots,
        code,
        dandD * 0.38,
        0.36,
        Math.round(1200 * perPresetCapScale),
        89 + code * 3,
        0.12,
        0.45,
        ['#FFFFFF', '#F8FAFC'],
        (r1, r2) => {
          const s = 0.88 + r1 * 0.42;
          return [s, s * (0.88 + r2 * 0.38), s];
        }
      );
    }

    // --- Dropdown Extra Plants & Props ---

    const wfD = activeEx.get('wildflowers');
    if (wfD) {
      scatterInPreset(
        buckets.wildflowers,
        spots,
        code,
        wfD,
        1.1,
        Math.round(3200 * perPresetCapScale),
        103 + code * 3,
        0.12,
        0.38,
        // Pure daisy whites + cheerful meadow pastels
        ['#FFFFFF', '#FFFFFF', '#FEF08A', '#F9A8D4', '#C4B5FD', '#93C5FD'],
        (r1, r2) => {
          const s = 0.92 + r1 * 0.52;
          return [s, s * (0.88 + r2 * 0.4), s];
        }
      );
    }

    const fernD = activeEx.get('ferns');
    if (fernD) {
      scatterInPreset(
        buckets.ferns,
        spots,
        code,
        fernD,
        0.58,
        Math.round(1900 * perPresetCapScale),
        119 + code * 3,
        0.11,
        0.48,
        ['#E8FFE0', '#D7F5CD', '#F0FFE8', '#C6E8BC'],
        (r1, r2) => {
          const s = 0.88 + r1 * 0.68;
          return [s, s * (0.88 + r2 * 0.35), s];
        }
      );
    }

    const mushD = activeEx.get('mushrooms');
    if (mushD) {
      scatterInPreset(
        buckets.mushrooms,
        spots,
        code,
        mushD,
        0.42,
        Math.round(1450 * perPresetCapScale),
        131 + code * 3,
        0.13,
        0.58,
        ['#FFFFFF', '#FFF5EB', '#FCEAD6', '#FFEFE8'],
        (r1, r2) => {
          const s = 0.85 + r1 * 0.62;
          return [s, s * (0.85 + r2 * 0.4), s];
        },
        -0.01
      );
    }

    const reedD = activeEx.get('reeds');
    if (reedD) {
      scatterInPreset(
        buckets.reeds,
        spots,
        code,
        reedD,
        0.68,
        Math.round(2100 * perPresetCapScale),
        149 + code * 3,
        0.1,
        0.45,
        ['#F2FFDF', '#E1F0C8', '#FAF7D4'],
        (r1, r2) => {
          const w = 0.85 + r1 * 0.5;
          const h = 0.85 + r2 * 0.52;
          return [w, h, w];
        }
      );
    }

    const catD = activeEx.get('cattails');
    if (catD) {
      scatterInPreset(
        buckets.cattails,
        spots,
        code,
        catD,
        0.46,
        Math.round(1400 * perPresetCapScale),
        163 + code * 3,
        0.1,
        0.5,
        ['#FFFFFF', '#F5FBE8'],
        (r1, r2) => {
          const w = 0.85 + r1 * 0.42;
          const h = 0.86 + r2 * 0.45;
          return [w, h, w];
        }
      );
    }

    const rockD = activeEx.get('rocks');
    if (rockD) {
      scatterInPreset(
        buckets.rocks,
        spots,
        code,
        rockD,
        0.38,
        Math.round(1250 * perPresetCapScale),
        179 + code * 3,
        0.12,
        0.52,
        ['#D6DBD2', '#C5CBBF', '#E2E4DB', '#B8BFB3'],
        (r1, r2) => {
          const s = 0.68 + r1 * 0.92;
          return [s, s * (0.68 + r2 * 0.45), s * (0.82 + r2 * 0.32)];
        },
        -0.025
      );
    }

    const twigsD = activeEx.get('twigsLeaves');
    if (twigsD) {
      scatterInPreset(
        buckets.twigsLeaves,
        spots,
        code,
        twigsD,
        0.85,
        Math.round(2400 * perPresetCapScale),
        193 + code * 3,
        0.12,
        0.45,
        ['#FFFFFF', '#F7EAD8', '#F0DFC8'],
        (r1, r2) => {
          const s = 0.85 + r1 * 0.78;
          return [s, 0.88 + r2 * 0.3, s];
        },
        0.008
      );
    }

    const berryD = activeEx.get('berryTufts');
    if (berryD) {
      scatterInPreset(
        buckets.berryTufts,
        spots,
        code,
        berryD,
        0.52,
        Math.round(1600 * perPresetCapScale),
        211 + code * 3,
        0.12,
        0.5,
        ['#FFFFFF', '#F2FFE8', '#FFEAF0'],
        (r1, r2) => {
          const s = 0.85 + r1 * 0.55;
          return [s, s * (0.85 + r2 * 0.35), s];
        }
      );
    }
  }

  const group = new THREE.Group();
  group.name = 'GrassEcosystemProps';
  const uTime = asIslandFloatUniformNode(timeUniform);
  const windStr = THREE.MathUtils.clamp(grassCfg.windWaveStrength ?? 1.0, 0.15, 2.2);
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();

  const makeSwayMat = (swayAmp: number, swayFreq: number, roughness = 0.7) => {
    const mat = new MeshStandardNodeMaterial({
      color: '#FFFFFF',
      vertexColors: true,
      roughness,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const maxTiltRad = THREE.MathUtils.clamp(swayAmp * 2.2 * windStr, 0.04, 0.56);
    mat.positionNode = Fn(() => {
      const pos = positionLocal;
      const wp = positionWorld;
      const ry = max(float(0.0), pos.y);
      const hT = clamp(ry.div(0.85), 0.0, 1.0);

      const windDir = normalize(vec2(0.84, 0.54));
      const windPerp = vec2(windDir.y.negate(), windDir.x);

      // Coherent rolling breeze wave synchronized with StylizedGrassSystem
      const waveAlong = dot(vec2(wp.x, wp.z), windDir)
        .mul(0.095)
        .sub(uTime.mul(1.45));
      const rollingWave = sin(waveAlong).mul(0.5).add(0.5);
      const localPhase = wp.x.mul(0.38).add(wp.z.mul(0.34)).add(uTime.mul(swayFreq));
      const alongAngle = float(maxTiltRad).mul(
        float(0.16).add(rollingWave.mul(0.52)).add(sin(localPhase).mul(0.45))
      );
      const crossAngle = sin(localPhase.mul(0.79)).mul(maxTiltRad * 0.32);

      const bendVec = windDir.mul(alongAngle).add(windPerp.mul(crossAngle));
      const rawTheta = length(bendVec);
      const theta = clamp(rawTheta, 0.0, 0.6);
      const bendDir = select(
        rawTheta.greaterThan(0.0001),
        bendVec.div(max(rawTheta, 0.0001)),
        windDir
      );

      // Ground-locked circular-arc cantilever bend (matches StylizedGrassSystem):
      // alpha = 0 at root base (pos.y = 0) so plants NEVER lift off the ground;
      // sinc(alpha) <= 1 so leaning stems dip gently downward instead of sliding flat.
      const alpha = theta.mul(hT);
      const a2 = alpha.mul(alpha);
      const a4 = a2.mul(a2);
      const sincA = float(1.0).sub(a2.mul(1.0 / 6.0)).add(a4.mul(1.0 / 120.0));
      const coscA = alpha.mul(
        float(0.5).sub(a2.mul(1.0 / 24.0)).add(a4.mul(1.0 / 720.0))
      );

      const arcHoriz = ry.mul(coscA);
      const outY = select(pos.y.greaterThan(0.0), ry.mul(sincA), pos.y);
      return vec3(
        pos.x.add(bendDir.x.mul(arcHoriz)),
        outY,
        pos.z.add(bendDir.y.mul(arcHoriz))
      );
    })();
    return mat;
  };

  const addInstanced = (
    name: string,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    items: InstanceTransform[]
  ) => {
    if (items.length === 0) {
      geo.dispose();
      mat.dispose();
      return;
    }
    const mesh = new THREE.InstancedMesh(geo, mat, items.length);
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(0, it.ry, 0);
      dummy.scale.set(it.sx, it.sy, it.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tmpCol.set(it.col));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  };

  const makeSoftPuffHaloMat = (swayAmp: number, freq: number): MeshStandardNodeMaterial => {
    const mat = makeSwayMat(swayAmp, freq, 0.95);
    mat.transparent = true;
    mat.depthWrite = false;
    mat.roughness = 1.0;
    mat.metalness = 0.0;
    mat.side = THREE.FrontSide;
    mat.emissive = new THREE.Color('#FFFBF0');
    mat.emissiveIntensity = 0.22;
    // Soft Fresnel-feathered cotton aura: creamy center, ultra-soft dissolving edge (never a hard vector ball!)
    mat.opacityNode = Fn(() => {
      const ndotv = abs(dot(normalize(normalView), normalize(positionViewDirection)));
      return pow(clamp(ndotv, 0.0, 1.0), float(1.75)).mul(float(0.30));
    })();
    return mat;
  };

  if (buckets.weedy.length > 0) {
    addInstanced('GrassVarietyWeedy', createWeedyWheatClumpGeometry(), makeSwayMat(0.11, 2.0), buckets.weedy);
  }
  if (buckets.deadWeed.length > 0) {
    addInstanced('GrassVarietyDeadWeed', createDeadWeedGeometry(), makeSwayMat(0.09, 2.15, 0.88), buckets.deadWeed);
  }
  if (buckets.indianGrass.length > 0) {
    addInstanced('GrassVarietyIndianPlume', createIndianPlumeGeometry(), makeSwayMat(0.12, 1.65), buckets.indianGrass);
  }
  if (buckets.carex.length > 0) {
    addInstanced('GrassVarietyCarex', createCarexSedgeGeometry(), makeSwayMat(0.095, 1.85), buckets.carex);
  }
  if (buckets.clover.length > 0) {
    addInstanced('GrassVarietyClover', createCloverCarpetGeometry(), makeSwayMat(0.025, 2.1, 0.66), buckets.clover);
  }
  if (buckets.moss.length > 0) {
    addInstanced(
      'GrassVarietyMoss',
      createSmoothMossClumpGeometry(),
      new THREE.MeshStandardMaterial({ color: '#FFFFFF', vertexColors: true, roughness: 0.9, metalness: 0.0 }),
      buckets.moss
    );
  }
  if (buckets.dandelions.length > 0) {
    addInstanced('GrassVarietyDandelions', createDandelionYellowGeometry(), makeSwayMat(0.085, 2.05, 0.62), buckets.dandelions);
  }
  if (buckets.dandelionPuffs.length > 0) {
    addInstanced('GrassVarietyDandelionPuffs', createDandelionPuffGeometry(), makeSwayMat(0.095, 2.15, 0.84), buckets.dandelionPuffs);
    addInstanced('GrassVarietyDandelionPuffHalos', createDandelionPuffHaloGeometry(), makeSoftPuffHaloMat(0.095, 2.15), buckets.dandelionPuffs);
  }
  if (buckets.wildflowers.length > 0) {
    addInstanced('GrassExtraWildflowers', createMeadowWildflowerGeometry(), makeSwayMat(0.085, 2.0, 0.62), buckets.wildflowers);
  }
  if (buckets.ferns.length > 0) {
    addInstanced('GrassExtraFerns', createWoodlandFernGeometry(), makeSwayMat(0.07, 1.55, 0.72), buckets.ferns);
  }
  if (buckets.mushrooms.length > 0) {
    // Mix wild woodland mushroom varieties across grass presets (Portobello, Fly Agaric, Morel, Chanterelle)
    const wildVarieties: Array<'portobello' | 'flyAgaric' | 'morel' | 'chanterelle'> = [
      'portobello',
      'flyAgaric',
      'morel',
      'chanterelle',
    ];
    const perVariety: Record<string, typeof buckets.mushrooms> = {
      portobello: [],
      flyAgaric: [],
      morel: [],
      chanterelle: [],
    };
    buckets.mushrooms.forEach((m, idx) => {
      const v = wildVarieties[idx % wildVarieties.length];
      perVariety[v].push(m);
    });
    wildVarieties.forEach((v, vIdx) => {
      const list = perVariety[v];
      if (!list || list.length === 0) return;
      addInstanced(
        `GrassExtraMushrooms_${v}`,
        buildMushroomVarietyGeometry(v, { cluster: true, mutation: 0.42, seed: 301 + vIdx * 137 }),
        new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          vertexColors: true,
          roughness: 0.72,
          side: THREE.DoubleSide,
        }),
        list
      );
    });
  }
  if (buckets.reeds.length > 0) {
    addInstanced('GrassExtraReeds', createTallReedsGeometry(), makeSwayMat(0.12, 1.75), buckets.reeds);
  }
  if (buckets.cattails.length > 0) {
    addInstanced('GrassExtraCattails', createOrganicCattailClumpGeometry(), makeSwayMat(0.085, 1.6, 0.92), buckets.cattails);
  }
  if (buckets.rocks.length > 0) {
    addInstanced(
      'GrassExtraRocks',
      createSmoothFieldStoneGeometry(),
      new THREE.MeshStandardMaterial({ color: '#FFFFFF', vertexColors: true, roughness: 0.78 }),
      buckets.rocks
    );
  }
  if (buckets.twigsLeaves.length > 0) {
    addInstanced(
      'GrassExtraTwigsLeaves',
      createTwigsAndLeavesGeometry(),
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        vertexColors: true,
        roughness: 0.88,
        side: THREE.DoubleSide,
      }),
      buckets.twigsLeaves
    );
  }
  if (buckets.berryTufts.length > 0) {
    addInstanced('GrassExtraBerryTufts', createBerryTuftGeometry(), makeSwayMat(0.06, 1.8, 0.72), buckets.berryTufts);
  }

  return group.children.length > 0 ? group : null;
}
