import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { SilvanGuideCurve, SilvanSculptHandle } from './silvanOakBuilder';

const HANDLE_COLORS: Record<SilvanSculptHandle['kind'], string> = {
  trunk: '#f4c96b',
  bough: '#f29a4b',
  root: '#8fd182',
};

/**
 * Interactive 3D spline node & guide-curve sculptor for Silvan Old-World Oaks inside Tree Maker Studio.
 * Attaches directly to the hero preview tree's content group so local spline positions transform
 * accurately with Monument Scale, turntable rotation, and preview placement.
 */
export class SilvanSculptSession {
  public enabled = false;
  public activeHandle: (SilvanSculptHandle & { mesh: THREE.Mesh | null }) | null = null;
  public readonly group: THREE.Group;

  private camera: THREE.PerspectiveCamera;
  private domElement: HTMLElement;
  private controls: OrbitControls;
  private onDragStart?: (handle: SilvanSculptHandle) => void;
  private onDragMove?: (handle: SilvanSculptHandle, localTargetPos: THREE.Vector3) => void;
  private onDragEnd?: (handle: SilvanSculptHandle) => void;

  private handles: Array<SilvanSculptHandle & { mesh: THREE.Mesh | null }> = [];
  private activePointerId: number | null = null;
  private hostObject: THREE.Object3D | null = null;

  private dragPlane = new THREE.Plane();
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private hitPointWorld = new THREE.Vector3();
  private dragOffsetWorld = new THREE.Vector3();
  private projected = new THREE.Vector3();
  private tmpWorld = new THREE.Vector3();
  private invHostMatrix = new THREE.Matrix4();

  private nodeGeo = new THREE.SphereGeometry(0.18, 16, 12);
  private materials = {
    trunk: new THREE.MeshBasicMaterial({ color: HANDLE_COLORS.trunk, depthTest: false }),
    bough: new THREE.MeshBasicMaterial({ color: HANDLE_COLORS.bough, depthTest: false }),
    root: new THREE.MeshBasicMaterial({ color: HANDLE_COLORS.root, depthTest: false }),
    active: new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false }),
  };
  private lineMaterials = {
    trunk: new THREE.LineBasicMaterial({
      color: '#f4c96b',
      transparent: true,
      opacity: 0.75,
      depthTest: false,
    }),
    bough: new THREE.LineBasicMaterial({
      color: '#f29a4b',
      transparent: true,
      opacity: 0.56,
      depthTest: false,
    }),
    root: new THREE.LineBasicMaterial({
      color: '#8fd182',
      transparent: true,
      opacity: 0.56,
      depthTest: false,
    }),
  };

  constructor(opts: {
    camera: THREE.PerspectiveCamera;
    domElement: HTMLElement;
    controls: OrbitControls;
    onDragStart?: (handle: SilvanSculptHandle) => void;
    onDragMove?: (handle: SilvanSculptHandle, localTargetPos: THREE.Vector3) => void;
    onDragEnd?: (handle: SilvanSculptHandle) => void;
  }) {
    this.camera = opts.camera;
    this.domElement = opts.domElement;
    this.controls = opts.controls;
    this.onDragStart = opts.onDragStart;
    this.onDragMove = opts.onDragMove;
    this.onDragEnd = opts.onDragEnd;

    this.group = new THREE.Group();
    this.group.name = 'SilvanSculptOverlay';
    this.group.visible = false;
    this.group.userData.noVertexPaint = true;

    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);

    this.attachDomElement(opts.domElement);
    window.addEventListener('pointermove', this._onPointerMove, { passive: false });
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
  }

  public attachDomElement(nextDom: HTMLElement, nextControls?: OrbitControls): void {
    if (this.domElement) {
      this.domElement.removeEventListener('pointerdown', this._onPointerDown);
    }
    this.domElement = nextDom;
    if (nextControls) {
      this.controls = nextControls;
    }
    this.domElement.addEventListener('pointerdown', this._onPointerDown, { passive: false });
  }

  public setEnabled(flag: boolean): void {
    this.enabled = flag;
    this.group.visible = flag;
    if (!flag && this.activeHandle) {
      this._endDrag();
    }
  }

  public get isDragging(): boolean {
    return this.activeHandle !== null;
  }

  public bindToHost(
    host: THREE.Object3D | null,
    handles: SilvanSculptHandle[],
    guideCurves: SilvanGuideCurve[]
  ): void {
    if (this.group.parent && this.group.parent !== host) {
      this.group.parent.remove(this.group);
    }
    this.hostObject = host;
    if (host && this.group.parent !== host) {
      host.add(this.group);
    }
    this.updateHandles(handles, guideCurves);
  }

  public updateHandles(handles: SilvanSculptHandle[], guideCurves: SilvanGuideCurve[]): void {
    while (this.group.children.length > 0) {
      const child = this.group.children.pop()!;
      if ((child as THREE.Line).isLine) {
        (child as THREE.Line).geometry.dispose();
      }
    }

    this.handles = handles.map((h) => ({ ...h, position: h.position.clone(), mesh: null }));

    for (const gc of guideCurves) {
      const pts = gc.curve.getPoints(22);
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(geo, this.lineMaterials[gc.kind] || this.lineMaterials.bough);
      line.renderOrder = 990;
      line.userData.noVertexPaint = true;
      this.group.add(line);
    }

    for (const h of this.handles) {
      const isSelected = Boolean(this.activeHandle && this.activeHandle.id === h.id);
      const mat = isSelected
        ? this.materials.active
        : this.materials[h.kind] || this.materials.bough;
      const mesh = new THREE.Mesh(this.nodeGeo, mat);
      mesh.position.copy(h.position);
      mesh.scale.setScalar(isSelected ? 1.38 : h.kind === 'trunk' ? 1.12 : 0.96);
      mesh.renderOrder = 999;
      mesh.userData.noVertexPaint = true;
      this.group.add(mesh);
      h.mesh = mesh;
    }

    this.group.visible = this.enabled;
  }

  private _handleWorldPosition(h: SilvanSculptHandle, out: THREE.Vector3): THREE.Vector3 {
    out.copy(h.position);
    if (this.hostObject) {
      this.hostObject.updateWorldMatrix(true, false);
      out.applyMatrix4(this.hostObject.matrixWorld);
    }
    return out;
  }

  private _findClosestHandle(clientX: number, clientY: number) {
    if (!this.hostObject) return null;
    const rect = this.domElement.getBoundingClientRect();
    const hitRadiusPx = 34;
    let best: (SilvanSculptHandle & { mesh: THREE.Mesh | null }) | null = null;
    let bestDist = hitRadiusPx;

    for (const h of this.handles) {
      this._handleWorldPosition(h, this.projected).project(this.camera);
      if (this.projected.z > 1) continue;
      const sx = (this.projected.x * 0.5 + 0.5) * rect.width + rect.left;
      const sy = (-this.projected.y * 0.5 + 0.5) * rect.height + rect.top;
      const dist = Math.hypot(clientX - sx, clientY - sy);
      if (dist < bestDist) {
        bestDist = dist;
        best = h;
      }
    }
    return best;
  }

  private _setRayFromPointer(clientX: number, clientY: number): void {
    const rect = this.domElement.getBoundingClientRect();
    this.ndc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);
  }

  private _onPointerDown(e: PointerEvent): void {
    if (!this.enabled || this.activePointerId !== null || e.button !== 0 || !this.hostObject) {
      return;
    }
    const hit = this._findClosestHandle(e.clientX, e.clientY);
    if (!hit) return;

    e.preventDefault();
    e.stopPropagation();

    this.activeHandle = hit;
    this.activePointerId = e.pointerId;
    this.controls.enabled = false;

    const handleWorld = this._handleWorldPosition(hit, this.tmpWorld);
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    this.dragPlane.setFromNormalAndCoplanarPoint(camDir, handleWorld);

    this._setRayFromPointer(e.clientX, e.clientY);
    if (this.raycaster.ray.intersectPlane(this.dragPlane, this.hitPointWorld)) {
      this.dragOffsetWorld.copy(handleWorld).sub(this.hitPointWorld);
    } else {
      this.dragOffsetWorld.set(0, 0, 0);
    }

    if (hit.mesh) {
      hit.mesh.material = this.materials.active;
      hit.mesh.scale.setScalar(1.38);
    }

    this.onDragStart?.(hit);
  }

  private _onPointerMove(e: PointerEvent): void {
    if (
      !this.activeHandle ||
      e.pointerId !== this.activePointerId ||
      !this.hostObject
    ) {
      return;
    }
    e.preventDefault();
    this._setRayFromPointer(e.clientX, e.clientY);
    if (this.raycaster.ray.intersectPlane(this.dragPlane, this.hitPointWorld)) {
      const targetWorld = this.hitPointWorld.clone().add(this.dragOffsetWorld);
      this.hostObject.updateWorldMatrix(true, false);
      this.invHostMatrix.copy(this.hostObject.matrixWorld).invert();
      const localPos = targetWorld.applyMatrix4(this.invHostMatrix);

      localPos.x = THREE.MathUtils.clamp(localPos.x, -9.5, 9.5);
      localPos.z = THREE.MathUtils.clamp(localPos.z, -9.5, 9.5);
      localPos.y = THREE.MathUtils.clamp(localPos.y, -0.35, 14.5);

      this.activeHandle.position.copy(localPos);
      if (this.activeHandle.mesh) {
        this.activeHandle.mesh.position.copy(localPos);
      }
      this.onDragMove?.(this.activeHandle, localPos);
    }
  }

  private _onPointerUp(e: PointerEvent): void {
    if (this.activePointerId === null || e.pointerId !== this.activePointerId) return;
    this._endDrag();
  }

  private _endDrag(): void {
    const finished = this.activeHandle;
    this.activeHandle = null;
    this.activePointerId = null;
    this.controls.enabled = true;
    if (finished) {
      this.onDragEnd?.(finished);
    }
  }

  public dispose(): void {
    this.domElement.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    if (this.group.parent) {
      this.group.parent.remove(this.group);
    }
    while (this.group.children.length > 0) {
      const child = this.group.children.pop()!;
      if ((child as THREE.Line).isLine) {
        (child as THREE.Line).geometry.dispose();
      }
    }
    this.nodeGeo.dispose();
    Object.values(this.materials).forEach((m) => m.dispose());
    Object.values(this.lineMaterials).forEach((m) => m.dispose());
  }
}
