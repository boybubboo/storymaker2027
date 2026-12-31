import * as THREE from 'three';

export function makePinLabelSprite(letter: string, bgColor: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 64, 64);
    ctx.beginPath();
    ctx.arc(32, 32, 26, 0, Math.PI * 2);
    ctx.fillStyle = bgColor;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, 32, 34);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.14, 0.14, 0.14);
  sprite.renderOrder = 998;
  return sprite;
}

export function createPinCrossMarkerGroup(variant: 'green' | 'red'): THREE.Group {
  const colorHex = variant === 'green' ? '#22FF66' : '#FF3B4E';
  const badgeBg = variant === 'green' ? '#129A45' : '#C92032';
  const group = new THREE.Group();
  group.name = variant === 'green' ? 'StoryContactPinGreen' : 'StoryContactPinRed';

  const coreMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.92,
    depthTest: false,
    depthWrite: false,
  });
  const armMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.85,
    depthTest: false,
    depthWrite: false,
  });

  const core = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 16), coreMat);
  core.renderOrder = 997;
  if (variant === 'red') core.userData.isRedPinHandle = true;
  group.add(core);

  const ringGeo = new THREE.RingGeometry(0.13, 0.165, 28);
  ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    })
  );
  ring.renderOrder = 996;
  if (variant === 'red') ring.userData.isRedPinHandle = true;
  group.add(ring);

  const fwdArm = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.014, 0.24), armMat);
  fwdArm.position.set(0, 0, 0.14);
  fwdArm.renderOrder = 996;
  group.add(fwdArm);

  const fwdTip = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.1, 10), coreMat);
  fwdTip.rotation.x = Math.PI / 2;
  fwdTip.position.set(0, 0, 0.28);
  fwdTip.renderOrder = 997;
  group.add(fwdTip);

  const backArm = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.18), armMat);
  backArm.position.set(0, 0, -0.11);
  backArm.renderOrder = 996;
  group.add(backArm);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.014, 0.022), armMat);
  leftArm.position.set(0.11, 0, 0);
  leftArm.renderOrder = 996;
  group.add(leftArm);

  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.014, 0.022), armMat);
  rightArm.position.set(-0.11, 0, 0);
  rightArm.renderOrder = 996;
  group.add(rightArm);

  const lblF = makePinLabelSprite('F', badgeBg);
  lblF.position.set(0, 0.06, 0.36);
  const lblB = makePinLabelSprite('B', badgeBg);
  lblB.position.set(0, 0.06, -0.25);
  const lblL = makePinLabelSprite('L', badgeBg);
  lblL.position.set(0.25, 0.06, 0);
  const lblR = makePinLabelSprite('R', badgeBg);
  lblR.position.set(-0.25, 0.06, 0);
  group.add(lblF, lblB, lblL, lblR);

  return group;
}

export function buildRibbonMeshGeometry(
  pts: [number, number, number][],
  halfWidth = 0.055,
  yOffset = 0.032
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  if (pts.length < 2) {
    geo.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
    return geo;
  }
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    let dx = next[0] - prev[0];
    let dz = next[2] - prev[2];
    const len = Math.hypot(dx, dz);
    if (len < 1e-5) {
      dx = 0;
      dz = 1;
    } else {
      dx /= len;
      dz /= len;
    }
    const nx = -dz * halfWidth;
    const nz = dx * halfWidth;
    const py = pts[i][1] + yOffset;
    positions.push(pts[i][0] + nx, py, pts[i][2] + nz);
    positions.push(pts[i][0] - nx, py, pts[i][2] - nz);

    if (i > 0) {
      const base = (i - 1) * 2;
      indices.push(base, base + 2, base + 1);
      indices.push(base + 1, base + 2, base + 3);
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export interface PinPathVisualRig {
  root: THREE.Group;
  greenCross: THREE.Group;
  redCross: THREE.Group;
  approachRing: THREE.Mesh;
  walkRibbon: THREE.Mesh;
  backupRibbon: THREE.Mesh;
  throwArcLine: THREE.Line;
  throwTargetRing: THREE.Mesh;
  verticalClimbLine: THREE.Line;
  climbStartRing: THREE.Mesh;
  climbEndRing: THREE.Mesh;
  chevronsGroup: THREE.Group;
  waypointsGroup: THREE.Group;
  waypointMeshes: THREE.Mesh[];
  lastPathSig: string;
}

export function createPinPathVisualRig(): PinPathVisualRig {
  const root = new THREE.Group();
  root.name = 'StoryPinPathVisualRig';
  root.visible = false;

  const greenCross = createPinCrossMarkerGroup('green');
  const redCross = createPinCrossMarkerGroup('red');

  const approachGeo = new THREE.RingGeometry(0.18, 0.24, 28);
  approachGeo.rotateX(-Math.PI / 2);
  const approachRing = new THREE.Mesh(
    approachGeo,
    new THREE.MeshBasicMaterial({
      color: '#F59E0B',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    })
  );
  approachRing.renderOrder = 994;

  const walkRibbon = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({
      color: '#22D3EE',
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    })
  );
  walkRibbon.renderOrder = 992;

  const backupRibbon = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({
      color: '#F59E0B',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    })
  );
  backupRibbon.renderOrder = 993;

  const throwArcLine = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineDashedMaterial({
      color: '#F97316',
      dashSize: 0.16,
      gapSize: 0.1,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
      depthWrite: false,
    })
  );
  throwArcLine.visible = false;
  throwArcLine.renderOrder = 995;

  const throwTargetGeo = new THREE.RingGeometry(0.16, 0.26, 28);
  throwTargetGeo.rotateX(-Math.PI / 2);
  const throwTargetRing = new THREE.Mesh(
    throwTargetGeo,
    new THREE.MeshBasicMaterial({
      color: '#F97316',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    })
  );
  throwTargetRing.visible = false;
  throwTargetRing.renderOrder = 996;

  const verticalClimbLine = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineDashedMaterial({
      color: '#A78BFA',
      dashSize: 0.14,
      gapSize: 0.08,
      transparent: true,
      opacity: 0.94,
      depthTest: false,
      depthWrite: false,
    })
  );
  verticalClimbLine.visible = false;
  verticalClimbLine.renderOrder = 995;

  const climbRingGeo = new THREE.RingGeometry(0.14, 0.22, 24);
  climbRingGeo.rotateX(-Math.PI / 2);
  const climbStartRing = new THREE.Mesh(
    climbRingGeo,
    new THREE.MeshBasicMaterial({
      color: '#60A5FA',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    })
  );
  climbStartRing.visible = false;
  climbStartRing.renderOrder = 996;

  const climbEndRing = new THREE.Mesh(
    climbRingGeo.clone(),
    new THREE.MeshBasicMaterial({
      color: '#A78BFA',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    })
  );
  climbEndRing.visible = false;
  climbEndRing.renderOrder = 996;

  const chevronsGroup = new THREE.Group();
  const waypointsGroup = new THREE.Group();

  root.add(
    walkRibbon,
    backupRibbon,
    throwArcLine,
    throwTargetRing,
    verticalClimbLine,
    climbStartRing,
    climbEndRing,
    chevronsGroup,
    approachRing,
    waypointsGroup,
    greenCross,
    redCross
  );

  return {
    root,
    greenCross,
    redCross,
    approachRing,
    walkRibbon,
    backupRibbon,
    throwArcLine,
    throwTargetRing,
    verticalClimbLine,
    climbStartRing,
    climbEndRing,
    chevronsGroup,
    waypointsGroup,
    waypointMeshes: [],
    lastPathSig: '',
  };
}
