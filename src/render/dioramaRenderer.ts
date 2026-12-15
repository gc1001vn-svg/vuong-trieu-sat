import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { TERRAIN_CONFIG } from '../engine/constants';
import { getMoraleModifiers } from '../engine/morale';
import { coordKey, getUnitAt } from '../engine/pathfinding';
import type {
  BattleState,
  Coord,
  EnemyIntent,
  Faction,
  TileState,
  UnitState,
  UnitType,
} from '../engine/types';
import {
  getStructureModelKey,
  getTilePropModelKey,
  getUnitModelKey,
  MODEL_MANIFEST,
  TEXTURE_MANIFEST,
  type ModelKey,
  type TextureKey,
} from './assetManifest';
import type { VfxKind } from './particles';
import type { SpriteAtlas } from './spriteAtlas';

export interface BoardHighlights {
  selectedCoord: Coord | null;
  moveCoords: Set<string>;
  attackCoords: Set<string>;
  spellCoords: Set<string>;
  buildCoords: Set<string>;
  movePath: Coord[];
  dangerCoords?: Set<string>;
  enemyIntents?: EnemyIntent[];
  critTargets?: Set<string>;
}

interface ActiveProjectile {
  mesh: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  arcHeight: number;
  progress: number;
  duration: number;
  kind: 'arrow' | 'fireball' | 'boulder' | 'meteor';
  onImpact?: () => void;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  gravity: number;
  life: number;
  maxLife: number;
}

interface ShockRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface FloatingPopup {
  world: THREE.Vector3;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface UnitAnimAction {
  kind: 'lunge' | 'recoil';
  dirX: number;
  dirZ: number;
  life: number;
  duration: number;
  flashUntil: number;
}

interface ProjectedUnitLabel {
  unit: UnitState;
  x: number;
  y: number;
  isCritTarget: boolean;
}

interface ProjectedStructLabel {
  x: number;
  y: number;
  text: string;
  bgColor: string;
}

export class BoardRenderer {
  private canvas: HTMLCanvasElement;
  private overlayCanvas: HTMLCanvasElement;
  private overlayCtx: CanvasRenderingContext2D;

  private glRenderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;

  private worldGroup = new THREE.Group();
  private boardGroup = new THREE.Group();
  private tileGroup = new THREE.Group();
  private propGroup = new THREE.Group();
  private hazardGroup = new THREE.Group();
  private highlightGroup = new THREE.Group();
  private unitGroup = new THREE.Group();
  private fxGroup = new THREE.Group();

  private oceanMesh: THREE.Mesh | null = null;
  private waterAlbedoTex: THREE.Texture | null = null;
  private waterNormalTex: THREE.Texture | null = null;
  private texCache = new Map<TextureKey, THREE.Texture>();
  private modelCache = new Map<ModelKey, THREE.Group>();
  private sharedGeometries = new Set<THREE.BufferGeometry>();
  private sharedHighlightQuadGeo: THREE.PlaneGeometry;
  private sharedBurstGeo: THREE.BoxGeometry;
  private sharedShockRingGeo: THREE.RingGeometry;
  private assetsLoading = false;

  private tileHitMeshes: THREE.Mesh[] = [];
  private unitContainers = new Map<string, THREE.Group>();
  private unitMoveOverrides = new Map<string, { x: number; z: number; bounce: number; yaw?: number }>();
  private unitAnimActions = new Map<string, UnitAnimAction>();
  private unitFacing = new Map<string, number>();
  private dynamicLights: THREE.PointLight[] = [];

  private projectiles: ActiveProjectile[] = [];
  private burstParticles: BurstParticle[] = [];
  private shockRings: ShockRing[] = [];
  private popups: FloatingPopup[] = [];

  private state: BattleState | null = null;
  private highlights: BoardHighlights = {
    selectedCoord: null,
    moveCoords: new Set(),
    attackCoords: new Set(),
    spellCoords: new Set(),
    buildCoords: new Set(),
    movePath: [],
  };

  private cssW = 390;
  private cssH = 600;
  private dpr = 1;
  private rafId = 0;
  private lastTs = 0;
  private animClock = 0;
  private hitStopRemaining = 0;
  private trauma = 0;
  private reduceShake = false;
  private destroyed = false;

  // Camera controls
  private camYaw = Math.PI * 0.25; // 45 deg isometric
  private camPitch = 0.78; // ~45 deg elevation
  private camZoom = 1.0;
  private camPan = new THREE.Vector2(0, 0);
  private targetYaw = Math.PI * 0.25;

  // Pointer state
  private activePointers = new Map<number, { x: number; y: number }>();
  private dragStartPos: { x: number; y: number } | null = null;
  private isDragging = false;
  private lastPinchDist = 0;
  private onTileTapCb: ((coord: Coord | null) => void) | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private raycaster = new THREE.Raycaster();

  constructor(canvas: HTMLCanvasElement, _atlas: SpriteAtlas) {
    this.canvas = canvas;

    // Create crisp 2D Retina HUD overlay stacked inside .canvas-wrap
    this.overlayCanvas = document.createElement('canvas');
    this.overlayCanvas.className = 'war-overlay-canvas';
    this.overlayCanvas.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:4;';
    this.canvas.parentElement?.appendChild(this.overlayCanvas);
    this.overlayCtx = this.overlayCanvas.getContext('2d')!;

    this.sharedHighlightQuadGeo = new THREE.PlaneGeometry(0.86, 0.86);
    this.sharedHighlightQuadGeo.rotateX(-Math.PI / 2);
    this.sharedBurstGeo = new THREE.BoxGeometry(0.085, 0.085, 0.085);
    this.sharedShockRingGeo = new THREE.RingGeometry(0.18, 0.28, 24);
    this.sharedShockRingGeo.rotateX(-Math.PI / 2);
    this.sharedGeometries.add(this.sharedHighlightQuadGeo);
    this.sharedGeometries.add(this.sharedBurstGeo);
    this.sharedGeometries.add(this.sharedShockRingGeo);

    this.camera = new THREE.PerspectiveCamera(34, 390 / 600, 0.1, 160);
    this.initWebGL();
    this.setupSceneLightsAndOcean();

    this.worldGroup.add(this.boardGroup);
    this.boardGroup.add(
      this.tileGroup,
      this.propGroup,
      this.hazardGroup,
      this.highlightGroup,
      this.unitGroup,
      this.fxGroup,
    );
    this.scene.add(this.worldGroup);

    this.resize();
    this.bindEvents();
    void this.preloadAssets();

    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private initWebGL(): void {
    try {
      const renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.glRenderer = renderer;
    } catch {
      this.glRenderer = null;
    }
  }

  private setupSceneLightsAndOcean(): void {
    this.scene.background = new THREE.Color(0x0b1626);
    this.scene.fog = new THREE.FogExp2(0x0b1626, 0.021);

    // Warm medieval sunlight + cool sky hemisphere fill
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x2a1f16, 0.92);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 2.25);
    sun.position.set(11, 17, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 45;
    sun.shadow.camera.left = -10;
    sun.shadow.camera.right = 10;
    sun.shadow.camera.top = 10;
    sun.shadow.camera.bottom = -10;
    sun.shadow.bias = -0.0008;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x60a5fa, 0.55);
    rim.position.set(-10, 8, -10);
    this.scene.add(rim);

    // Full-bleed ocean surrounding the diorama island
    const oceanGeo = new THREE.PlaneGeometry(90, 90, 1, 1);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x164e63,
      roughness: 0.28,
      metalness: 0.18,
    });
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.position.y = -0.44;
    ocean.receiveShadow = true;
    this.oceanMesh = ocean;
    this.scene.add(ocean);
  }

  private async loadGlbSafe(url: string): Promise<THREE.Group> {
    const loader = new GLTFLoader();
    if (url.startsWith('data:')) {
      const comma = url.indexOf(',');
      const b64 = url.slice(comma + 1);
      const binStr = atob(b64);
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) {
        bytes[i] = binStr.charCodeAt(i);
      }
      const gltf = await loader.parseAsync(bytes.buffer, '');
      return gltf.scene;
    }
    const gltf = await loader.loadAsync(url);
    return gltf.scene;
  }

  private async loadTextureSafe(key: TextureKey, url: string): Promise<THREE.Texture> {
    if (!url.startsWith('data:') && typeof fetch === 'function' && typeof createImageBitmap === 'function') {
      try {
        const res = await fetch(url, { credentials: 'same-origin' });
        if (res.ok) {
          const blob = await res.blob();
          const bitmap = await createImageBitmap(blob);
          const tex = new THREE.Texture(bitmap);
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.colorSpace = key.endsWith('_normal')
            ? THREE.NoColorSpace
            : THREE.SRGBColorSpace;
          tex.needsUpdate = true;
          this.texCache.set(key, tex);
          return tex;
        }
      } catch {
        // Fallback to TextureLoader below
      }
    }
    return new Promise((resolve, reject) => {
      const loader = new THREE.TextureLoader();
      loader.load(
        url,
        (tex) => {
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.colorSpace = key.endsWith('_normal')
            ? THREE.NoColorSpace
            : THREE.SRGBColorSpace;
          tex.needsUpdate = true;
          this.texCache.set(key, tex);
          resolve(tex);
        },
        undefined,
        reject,
      );
    });
  }

  private async preloadAssets(): Promise<void> {
    if (this.assetsLoading) return;
    this.assetsLoading = true;
    try {
      await Promise.all(
        (Object.entries(TEXTURE_MANIFEST) as Array<[TextureKey, string]>).map(([k, url]) =>
          this.loadTextureSafe(k, url).catch(() => null),
        ),
      );

      this.waterAlbedoTex = this.texCache.get('water_albedo') ?? null;
      this.waterNormalTex = this.texCache.get('water_normal') ?? null;
      if (this.oceanMesh && this.waterAlbedoTex) {
        const wAlbedo = this.waterAlbedoTex.clone();
        wAlbedo.needsUpdate = true;
        wAlbedo.repeat.set(22, 22);
        const wNorm = this.waterNormalTex?.clone() ?? null;
        if (wNorm) {
          wNorm.needsUpdate = true;
          wNorm.repeat.set(22, 22);
          this.waterNormalTex = wNorm;
        }
        this.waterAlbedoTex = wAlbedo;
        const mat = this.oceanMesh.material as THREE.MeshStandardMaterial;
        mat.map = wAlbedo;
        if (wNorm) {
          mat.normalMap = wNorm;
          mat.normalScale.set(0.55, 0.55);
        }
        mat.color.setHex(0xffffff);
        mat.needsUpdate = true;
      }

      await Promise.all(
        (Object.entries(MODEL_MANIFEST) as Array<[ModelKey, string]>).map(async ([k, url]) => {
          try {
            const scene = await this.loadGlbSafe(url);
            scene.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                const m = obj as THREE.Mesh;
                m.castShadow = true;
                m.receiveShadow = true;
                this.sharedGeometries.add(m.geometry);
              }
            });
            this.modelCache.set(k, scene);
          } catch {
            // Keep graceful fallback
          }
        }),
      );

      if (!this.destroyed && this.state) {
        this.rebuildBoardAndUnits();
      }
    } finally {
      this.assetsLoading = false;
    }
  }

  setReduceShake(reduce: boolean): void {
    this.reduceShake = reduce;
    if (reduce) this.trauma = 0;
  }

  setState(state: BattleState, recenter = false): void {
    const dimChanged =
      !this.state ||
      this.state.width !== state.width ||
      this.state.height !== state.height ||
      this.state.id !== state.id;
    this.state = state;
    if (recenter || dimChanged) {
      this.centerCamera();
    }
    this.rebuildBoardAndUnits();
  }

  setHighlights(highlights: BoardHighlights): void {
    this.highlights = highlights;
    this.rebuildHighlights();
  }

  onTileTap(cb: (coord: Coord | null) => void): void {
    this.onTileTapCb = cb;
  }

  centerCamera(): void {
    this.camPan.set(0, 0);
    this.camZoom = 1.0;
    this.targetYaw = Math.PI * 0.25;
  }

  rotateCameraStep(): void {
    this.targetYaw += Math.PI * 0.25;
  }

  focusOnCoord(coord: Coord): void {
    const w = this.gridToWorld(coord.col, coord.row, 0);
    this.camPan.set(w.x, w.z);
  }

  zoomBy(factor: number): void {
    this.camZoom = Math.max(0.65, Math.min(2.2, this.camZoom * factor));
  }

  private gridToWorld(col: number, row: number, y = 0): THREE.Vector3 {
    if (!this.state) return new THREE.Vector3(col, y, row);
    const cx = (this.state.width - 1) / 2;
    const cz = (this.state.height - 1) / 2;
    return new THREE.Vector3(col - cx, y, row - cz);
  }

  private getTileTopY(type: TileState['type']): number {
    switch (type) {
      case 'river':
        return -0.14;
      case 'bridge':
        return -0.02;
      case 'hill':
        return 0.22;
      case 'mountain':
        return 0.1;
      case 'citadel':
      case 'war_fortress':
        return 0.08;
      default:
        return 0.0;
    }
  }

  private cloneTintedModel(key: ModelKey, faction: Faction | 'neutral', acted = false): THREE.Group | null {
    const proto = this.modelCache.get(key);
    if (!proto) return null;
    const clone = proto.clone(true);
    const primaryColor =
      faction === 'player'
        ? 0x2563eb
        : faction === 'enemy'
          ? 0xdc2626
          : 0x64748b;
    const accentColor =
      faction === 'player'
        ? 0xf59e0b
        : faction === 'enemy'
          ? 0x475569
          : 0xd97706;

    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const origMat = mesh.material as THREE.MeshStandardMaterial;
        const mat = origMat.clone();
        if (mat.name.startsWith('PrimaryColor')) {
          mat.color.setHex(primaryColor);
        } else if (mat.name.startsWith('AccentColor')) {
          mat.color.setHex(accentColor);
        }
        if (acted) {
          mat.color.multiplyScalar(0.58);
        }
        mesh.material = mat;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    return clone;
  }

  private disposeObjectResources(obj: THREE.Object3D): void {
    obj.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        if (mesh.geometry && !this.sharedGeometries.has(mesh.geometry)) {
          mesh.geometry.dispose();
        }
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else if (mesh.material) {
          mesh.material.dispose();
        }
      }
    });
  }

  private clearGroup(group: THREE.Group): void {
    while (group.children.length > 0) {
      const ch = group.children[0];
      group.remove(ch);
      this.disposeObjectResources(ch);
    }
  }

  private rebuildBoardAndUnits(): void {
    if (!this.state) return;
    const state = this.state;

    this.clearGroup(this.tileGroup);
    this.clearGroup(this.propGroup);
    this.clearGroup(this.hazardGroup);
    this.clearGroup(this.unitGroup);
    this.tileHitMeshes = [];
    this.unitContainers.clear();
    for (const l of this.dynamicLights) this.boardGroup.remove(l);
    this.dynamicLights = [];

    // 1. Thick Geological Island Base Skirt (Into the Breach style)
    const cliffAlbedo = this.texCache.get('cliff_albedo');
    const cliffNormal = this.texCache.get('cliff_normal');
    const cliffMat = new THREE.MeshStandardMaterial({
      color: cliffAlbedo ? 0xffffff : 0x3b2f26,
      map: cliffAlbedo ?? null,
      normalMap: cliffNormal ?? null,
      roughness: 0.9,
      metalness: 0.05,
    });
    if (cliffAlbedo) {
      cliffAlbedo.repeat.set(Math.max(2, Math.round(state.width / 2)), 1);
    }
    const skirtGeo = new THREE.BoxGeometry(state.width + 0.14, 0.72, state.height + 0.14);
    const skirt = new THREE.Mesh(skirtGeo, cliffMat);
    skirt.position.set(0, -0.5, 0);
    skirt.receiveShadow = true;
    skirt.castShadow = true;
    this.tileGroup.add(skirt);

    // Subtle dark gold frame collar around island edge
    const collarGeo = new THREE.BoxGeometry(state.width + 0.2, 0.06, state.height + 0.2);
    const collarMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.65,
      metalness: 0.35,
    });
    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.position.set(0, -0.17, 0);
    this.tileGroup.add(collar);

    const grassAlbedo = this.texCache.get('grass_albedo');
    const grassNormal = this.texCache.get('grass_normal');
    const cobbleAlbedo = this.texCache.get('cobble_albedo');
    const cobbleNormal = this.texCache.get('cobble_normal');

    const grassMat = new THREE.MeshStandardMaterial({
      color: grassAlbedo ? 0xdbe8c8 : 0x5c7f3b,
      map: grassAlbedo ?? null,
      normalMap: grassNormal ?? null,
      roughness: 0.85,
      metalness: 0.02,
    });
    const hillMat = new THREE.MeshStandardMaterial({
      color: grassAlbedo ? 0xc2d19e : 0x6f8248,
      map: grassAlbedo ?? null,
      normalMap: grassNormal ?? null,
      roughness: 0.85,
    });
    const cobbleMat = new THREE.MeshStandardMaterial({
      color: cobbleAlbedo ? 0xebe5d8 : 0x9b8d74,
      map: cobbleAlbedo ?? null,
      normalMap: cobbleNormal ?? null,
      roughness: 0.76,
      metalness: 0.08,
    });
    const riverMat = new THREE.MeshStandardMaterial({
      color: this.waterAlbedoTex ? 0x7dd3fc : 0x21769b,
      map: this.waterAlbedoTex ?? null,
      normalMap: this.waterNormalTex ?? null,
      roughness: 0.22,
      metalness: 0.15,
    });
    const bridgeMat = new THREE.MeshStandardMaterial({
      color: 0x92653b,
      roughness: 0.75,
    });

    const boxGeo = new THREE.BoxGeometry(0.96, 1.0, 0.96);

    for (let r = 0; r < state.height; r++) {
      for (let c = 0; c < state.width; c++) {
        const tile = state.tiles[r][c];
        const topY = this.getTileTopY(tile.type);
        const worldPos = this.gridToWorld(c, r, 0);

        const slabH = 0.28 + Math.max(-0.14, topY);
        let mat = grassMat;
        if (
          tile.type === 'road' ||
          tile.type === 'citadel' ||
          tile.type === 'barracks' ||
          tile.type === 'war_fortress' ||
          tile.type === 'crystal_shrine' ||
          tile.type === 'fortified_village'
        ) {
          mat = cobbleMat;
        } else if (tile.type === 'river') {
          mat = riverMat;
        } else if (tile.type === 'bridge') {
          mat = bridgeMat;
        } else if (tile.type === 'hill') {
          mat = hillMat;
        }

        const mesh = new THREE.Mesh(boxGeo, mat);
        mesh.scale.set(1, slabH, 1);
        mesh.position.set(worldPos.x, topY - slabH / 2, worldPos.z);
        mesh.receiveShadow = true;
        mesh.castShadow = tile.type === 'hill' || tile.type === 'citadel';
        mesh.userData = { col: c, row: r };
        this.tileGroup.add(mesh);
        this.tileHitMeshes.push(mesh);

        // Edge waterfall where river touches map edge
        if (
          tile.type === 'river' &&
          (c === 0 || c === state.width - 1 || r === 0 || r === state.height - 1)
        ) {
          const wfMat = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 0.35,
            transparent: true,
            opacity: 0.78,
            roughness: 0.2,
          });
          const wf = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.5, 0.08), wfMat);
          const dx = c === 0 ? -0.52 : c === state.width - 1 ? 0.52 : 0;
          const dz = r === 0 ? -0.52 : r === state.height - 1 ? 0.52 : 0;
          wf.position.set(worldPos.x + dx, -0.28, worldPos.z + dz);
          if (dx !== 0) wf.rotation.y = Math.PI / 2;
          this.hazardGroup.add(wf);
        }

        // Owner collar ring for capturable buildings
        if (TERRAIN_CONFIG[tile.type].capturable) {
          const ringColor =
            tile.owner === 'player'
              ? 0x3b82f6
              : tile.owner === 'enemy'
                ? 0xef4444
                : 0xfbbf24;
          const ringGeo = new THREE.RingGeometry(0.36, 0.45, 24);
          ringGeo.rotateX(-Math.PI / 2);
          const ringMat = new THREE.MeshBasicMaterial({
            color: ringColor,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
          });
          const ring = new THREE.Mesh(ringGeo, ringMat);
          ring.position.set(worldPos.x, topY + 0.012, worldPos.z);
          this.propGroup.add(ring);
        }

        // Tile 3D Prop (Citadel, Village, Barracks, Shrine, Forest, Mountain, Hill)
        const propKey = getTilePropModelKey(tile.type);
        if (propKey) {
          const model = this.cloneTintedModel(propKey, tile.owner === 'neutral' ? 'neutral' : tile.owner);
          if (model) {
            const scale = tile.type === 'citadel' ? 0.92 : tile.type === 'forest' ? 0.95 : 0.88;
            model.scale.setScalar(scale);
            model.position.set(worldPos.x, topY, worldPos.z);
            this.propGroup.add(model);
          }
          if (tile.type === 'crystal_shrine') {
            const glow = new THREE.PointLight(0x22d3ee, 1.35, 3.2);
            glow.position.set(worldPos.x, topY + 0.65, worldPos.z);
            this.boardGroup.add(glow);
            this.dynamicLights.push(glow);
          }
        }

        // Fire / Ice Hazards
        if (tile.hazard === 'fire') {
          const fireGeo = new THREE.PlaneGeometry(0.82, 0.82);
          fireGeo.rotateX(-Math.PI / 2);
          const fireMat = new THREE.MeshBasicMaterial({
            color: 0xf97316,
            transparent: true,
            opacity: 0.65,
          });
          const fireTile = new THREE.Mesh(fireGeo, fireMat);
          fireTile.position.set(worldPos.x, topY + 0.018, worldPos.z);
          fireTile.userData = { hazardKind: 'fire', seed: c * 3 + r };
          this.hazardGroup.add(fireTile);
          const fLight = new THREE.PointLight(0xf97316, 1.1, 2.4);
          fLight.position.set(worldPos.x, topY + 0.35, worldPos.z);
          this.boardGroup.add(fLight);
          this.dynamicLights.push(fLight);
        } else if (tile.hazard === 'ice') {
          const iceGeo = new THREE.PlaneGeometry(0.86, 0.86);
          iceGeo.rotateX(-Math.PI / 2);
          const iceMat = new THREE.MeshStandardMaterial({
            color: 0xbae6fd,
            emissive: 0x0284c7,
            emissiveIntensity: 0.25,
            roughness: 0.12,
            metalness: 0.1,
            transparent: true,
            opacity: 0.72,
          });
          const iceTile = new THREE.Mesh(iceGeo, iceMat);
          iceTile.position.set(worldPos.x, topY + 0.018, worldPos.z);
          this.hazardGroup.add(iceTile);
        }
      }
    }

    // 2. Field Structures
    for (const s of state.structures) {
      if (s.hp <= 0) continue;
      const topY = this.getTileTopY(state.tiles[s.row][s.col].type);
      const pos = this.gridToWorld(s.col, s.row, topY);
      const model = this.cloneTintedModel(getStructureModelKey(s.type), s.owner);
      if (model) {
        model.scale.setScalar(0.82);
        model.position.copy(pos);
        this.propGroup.add(model);
      }
      if (s.type === 'field_forge' || s.type === 'watchtower') {
        const forgeLight = new THREE.PointLight(0xfb923c, 1.25, 2.8);
        forgeLight.position.set(pos.x, pos.y + 0.55, pos.z);
        this.boardGroup.add(forgeLight);
        this.dynamicLights.push(forgeLight);
      }
    }

    // 3. Supply Chests
    if (state.supplyChests) {
      for (const chest of state.supplyChests) {
        const topY = this.getTileTopY(state.tiles[chest.row][chest.col].type);
        const pos = this.gridToWorld(chest.col, chest.row, topY);
        const model = this.cloneTintedModel('prop_supply_chest', 'neutral');
        if (model) {
          model.scale.setScalar(0.75);
          model.position.copy(pos);
          model.userData = { chestSpin: true, baseY: topY };
          this.propGroup.add(model);
        }
      }
    }

    // 4. Upcoming Reinforcement Warning Portals (next turn)
    if (state.reinforcements) {
      for (const wave of state.reinforcements) {
        if (wave.spawned || wave.turn > state.turn + 1) continue;
        for (const sp of wave.units) {
          const tile = state.tiles[sp.row]?.[sp.col];
          if (!tile) continue;
          const topY = this.getTileTopY(tile.type);
          const pos = this.gridToWorld(sp.col, sp.row, topY + 0.025);
          const warnGeo = new THREE.RingGeometry(0.24, 0.42, 16);
          warnGeo.rotateX(-Math.PI / 2);
          const warnMat = new THREE.MeshBasicMaterial({
            color: 0xa855f7,
            transparent: true,
            opacity: 0.82,
            side: THREE.DoubleSide,
          });
          const warnRing = new THREE.Mesh(warnGeo, warnMat);
          warnRing.position.copy(pos);
          warnRing.userData = { pulseSpeed: 5.5 };
          this.hazardGroup.add(warnRing);
        }
      }
    }

    // 5. Units
    for (const unit of state.units) {
      if (unit.hp <= 0) continue;
      const topY = this.getTileTopY(state.tiles[unit.row][unit.col].type);
      const pos = this.gridToWorld(unit.col, unit.row, topY);

      const container = new THREE.Group();
      container.position.copy(pos);

      const defaultYaw = unit.faction === 'player' ? -Math.PI * 0.25 : Math.PI * 0.75;
      if (!this.unitFacing.has(unit.id)) {
        this.unitFacing.set(unit.id, defaultYaw);
      }
      container.rotation.y = this.unitFacing.get(unit.id)!;

      const model = this.cloneTintedModel(getUnitModelKey(unit.type), unit.faction, unit.acted);
      if (model) {
        const s = unit.type === 'commander' ? 0.88 : unit.type === 'cavalry' ? 0.86 : 0.8;
        model.scale.setScalar(s);
        container.add(model);
      } else {
        // Immediate geometry placeholder before GLB finishes parsing
        const cyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.28, 0.52, 10),
          new THREE.MeshStandardMaterial({
            color: unit.faction === 'player' ? 0x2563eb : 0xdc2626,
          }),
        );
        cyl.position.y = 0.26;
        container.add(cyl);
      }

      // High-morale golden aura ring on ground
      if (getMoraleModifiers(unit.morale).tier === 'high') {
        const auraGeo = new THREE.RingGeometry(0.37, 0.44, 24);
        auraGeo.rotateX(-Math.PI / 2);
        const auraMat = new THREE.MeshBasicMaterial({
          color: 0xfacc15,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
        });
        const aura = new THREE.Mesh(auraGeo, auraMat);
        aura.position.y = 0.015;
        aura.userData = { pulseSpeed: 4.0 };
        container.add(aura);
      }

      container.userData = { unitId: unit.id, baseY: topY, seed: unit.col * 1.7 + unit.row * 2.3 };
      this.unitGroup.add(container);
      this.unitContainers.set(unit.id, container);
    }

    this.rebuildHighlights();
  }

  private rebuildHighlights(): void {
    this.clearGroup(this.highlightGroup);
    if (!this.state) return;
    const state = this.state;

    const addTileHighlight = (coordStr: string, color: number, opacity: number, yOff = 0.022) => {
      const [c, r] = coordStr.split(',').map(Number);
      if (r < 0 || r >= state.height || c < 0 || c >= state.width) return;
      const topY = this.getTileTopY(state.tiles[r][c].type);
      const pos = this.gridToWorld(c, r, topY + yOff);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const m = new THREE.Mesh(this.sharedHighlightQuadGeo, mat);
      m.position.copy(pos);
      this.highlightGroup.add(m);
    };

    // Danger zone overlay (toggleable Fire Emblem style)
    this.highlights.dangerCoords?.forEach((k) => addTileHighlight(k, 0xef4444, 0.42, 0.021));

    this.highlights.moveCoords.forEach((k) => addTileHighlight(k, 0x38bdf8, 0.42, 0.02));
    this.highlights.attackCoords.forEach((k) => addTileHighlight(k, 0xf43f5e, 0.56, 0.024));
    this.highlights.spellCoords.forEach((k) => addTileHighlight(k, 0xc084fc, 0.52, 0.024));
    this.highlights.buildCoords.forEach((k) => addTileHighlight(k, 0xfbbf24, 0.48, 0.024));

    // Selected coordinate golden frame
    if (this.highlights.selectedCoord) {
      const { col, row } = this.highlights.selectedCoord;
      if (row >= 0 && row < state.height && col >= 0 && col < state.width) {
        const topY = this.getTileTopY(state.tiles[row][col].type);
        const pos = this.gridToWorld(col, row, topY + 0.032);
        const ringGeo = new THREE.RingGeometry(0.36, 0.47, 4);
        ringGeo.rotateZ(Math.PI / 4);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xfacc15,
          side: THREE.DoubleSide,
        });
        const sel = new THREE.Mesh(ringGeo, ringMat);
        sel.position.copy(pos);
        sel.userData = { pulseSpeed: 4.5 };
        this.highlightGroup.add(sel);
      }
    }

    // Hold Points Objective golden beacons
    if (state.objective?.type === 'hold_points' && state.objective.targetPoints) {
      for (const pt of state.objective.targetPoints) {
        const tile = state.tiles[pt.row]?.[pt.col];
        if (!tile) continue;
        const topY = this.getTileTopY(tile.type);
        const pos = this.gridToWorld(pt.col, pt.row, topY + 0.03);
        const beaconGeo = new THREE.RingGeometry(0.32, 0.41, 16);
        beaconGeo.rotateX(-Math.PI / 2);
        const beaconMat = new THREE.MeshBasicMaterial({
          color: tile.owner === 'player' ? 0x4ade80 : 0xfacc15,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
        });
        const b = new THREE.Mesh(beaconGeo, beaconMat);
        b.position.copy(pos);
        b.userData = { pulseSpeed: 3.5 };
        this.highlightGroup.add(b);
      }
    }

    // Enemy Intent Telegraph Arcs (Into the Breach style)
    if (this.highlights.enemyIntents) {
      for (const intent of this.highlights.enemyIntents) {
        const tileA = state.tiles[intent.from.row]?.[intent.from.col];
        const tileB = state.tiles[intent.target.row]?.[intent.target.col];
        if (!tileA || !tileB) continue;
        const pA = this.gridToWorld(intent.from.col, intent.from.row, this.getTileTopY(tileA.type) + 0.45);
        const pB = this.gridToWorld(intent.target.col, intent.target.row, this.getTileTopY(tileB.type) + 0.25);
        const mid = pA.clone().lerp(pB, 0.5);
        mid.y += 0.65 + pA.distanceTo(pB) * 0.14;
        const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
        const tubeGeo = new THREE.TubeGeometry(curve, 18, 0.032, 6, false);
        const tubeMat = new THREE.MeshBasicMaterial({
          color: 0xfb7185,
          transparent: true,
          opacity: 0.72,
        });
        this.highlightGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

        const targetRingGeo = new THREE.RingGeometry(0.24, 0.34, 16);
        targetRingGeo.rotateX(-Math.PI / 2);
        const targetRing = new THREE.Mesh(
          targetRingGeo,
          new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
        );
        targetRing.position.set(pB.x, this.getTileTopY(tileB.type) + 0.03, pB.z);
        targetRing.userData = { pulseSpeed: 6.0 };
        this.highlightGroup.add(targetRing);
      }
    }
  }

  animateUnitPath(unitId: string, path: Coord[], durationMs = 240): Promise<void> {
    if (path.length <= 1 || !this.state) return Promise.resolve();
    const state = this.state;
    const startTs = performance.now();

    return new Promise((resolve) => {
      const step = (now: number) => {
        if (this.destroyed) {
          resolve();
          return;
        }
        const t = Math.max(0, Math.min(1, (now - startTs) / Math.max(1, durationMs)));
        const segFloat = t * (path.length - 1);
        const idx = Math.max(0, Math.min(path.length - 2, Math.floor(segFloat)));
        const localT = segFloat - idx;
        const a = path[idx];
        const b = path[idx + 1];

        const wA = this.gridToWorld(a.col, a.row, 0);
        const wB = this.gridToWorld(b.col, b.row, 0);
        const x = wA.x + (wB.x - wA.x) * localT;
        const z = wA.z + (wB.z - wA.z) * localT;
        const bounce = Math.abs(Math.sin(t * (path.length - 1) * Math.PI)) * 0.16;

        const dx = wB.x - wA.x;
        const dz = wB.z - wA.z;
        const yaw = dx !== 0 || dz !== 0 ? Math.atan2(-dx, -dz) : this.unitFacing.get(unitId);
        if (yaw !== undefined) this.unitFacing.set(unitId, yaw);

        const col = Math.round(a.col + (b.col - a.col) * localT);
        const row = Math.round(a.row + (b.row - a.row) * localT);
        const safeTile = state.tiles[Math.max(0, Math.min(state.height - 1, row))]?.[Math.max(0, Math.min(state.width - 1, col))];
        const baseY = safeTile ? this.getTileTopY(safeTile.type) : 0;

        this.unitMoveOverrides.set(unitId, { x, z, bounce: baseY + bounce, yaw });

        if (t < 1) {
          requestAnimationFrame(step);
        } else {
          this.unitMoveOverrides.delete(unitId);
          resolve();
        }
      };
      requestAnimationFrame(step);
    });
  }

  triggerCombatFx(
    attackerCoord: Coord,
    targetCoord: Coord,
    attackerType: UnitType,
    damage: number,
    killed: boolean,
    opts?: { isCrit?: boolean; pincerDamage?: number; knockbackLabel?: string | null },
  ): void {
    if (!this.state) return;
    const fromTile = this.state.tiles[attackerCoord.row]?.[attackerCoord.col];
    const toTile = this.state.tiles[targetCoord.row]?.[targetCoord.col];
    const fromY = fromTile ? this.getTileTopY(fromTile.type) : 0;
    const toY = toTile ? this.getTileTopY(toTile.type) : 0;
    const fromPos = this.gridToWorld(attackerCoord.col, attackerCoord.row, fromY);
    const toPos = this.gridToWorld(targetCoord.col, targetCoord.row, toY);

    const dx = toPos.x - fromPos.x;
    const dz = toPos.z - fromPos.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = dx / len;
    const nz = dz / len;

    // Face attacker toward target and trigger lunge
    const attackerUnit = getUnitAt(this.state, attackerCoord.col, attackerCoord.row);
    const defenderUnit = getUnitAt(this.state, targetCoord.col, targetCoord.row);
    if (attackerUnit) {
      this.unitFacing.set(attackerUnit.id, Math.atan2(-dx, -dz));
      this.unitAnimActions.set(attackerUnit.id, {
        kind: 'lunge',
        dirX: nx,
        dirZ: nz,
        life: 0,
        duration: 0.24,
        flashUntil: 0,
      });
    }

    const applyImpact = () => {
      if (defenderUnit) {
        this.unitAnimActions.set(defenderUnit.id, {
          kind: 'recoil',
          dirX: nx,
          dirZ: nz,
          life: 0,
          duration: 0.26,
          flashUntil: 0.14,
        });
      }
      if (!this.reduceShake) {
        this.trauma = Math.min(1.0, this.trauma + (opts?.isCrit || killed ? 0.78 : 0.38));
      }
      // Hit-stop per game-feel skill tiers
      this.hitStopRemaining = opts?.isCrit || killed ? 0.11 : 0.05;

      const fxColor =
        attackerType === 'mage'
          ? 0x38bdf8
          : attackerType === 'catapult'
            ? 0xf97316
            : opts?.isCrit
              ? 0xfacc15
              : 0xfef08a;
      this.spawnBurst(toPos.clone().add(new THREE.Vector3(0, 0.4, 0)), fxColor, opts?.isCrit || killed ? 18 : 10);
      this.spawnShockwave(toPos.clone().add(new THREE.Vector3(0, 0.05, 0)), fxColor, opts?.isCrit ? 1.45 : 1.0);

      if (opts?.isCrit) {
        this.popups.push({
          world: toPos.clone().add(new THREE.Vector3(0, 1.05, 0)),
          text: `⚡ CHÍ MẠNG! -${damage}`,
          color: '#fde047',
          life: 0,
          maxLife: 1.25,
          scale: 1.25,
        });
      } else {
        this.popups.push({
          world: toPos.clone().add(new THREE.Vector3(0, 0.85, 0)),
          text: killed ? `-${damage} 💀` : `-${damage}`,
          color: killed ? '#f87171' : '#fef08a',
          life: 0,
          maxLife: 1.05,
          scale: killed ? 1.2 : 1.0,
        });
      }
      if (opts?.pincerDamage && opts.pincerDamage > 0) {
        this.popups.push({
          world: toPos.clone().add(new THREE.Vector3(0.2, 1.28, 0)),
          text: `🤝 Đánh Bồi +${opts.pincerDamage}`,
          color: '#67e8f9',
          life: 0,
          maxLife: 1.15,
          scale: 1.0,
        });
      }
      if (opts?.knockbackLabel) {
        this.popups.push({
          world: toPos.clone().add(new THREE.Vector3(-0.15, 1.45, 0)),
          text: opts.knockbackLabel,
          color: '#fb923c',
          life: 0,
          maxLife: 1.2,
          scale: 1.05,
        });
      }
    };

    if (attackerType === 'archer' || attackerType === 'mage' || attackerType === 'catapult') {
      const kind =
        attackerType === 'archer'
          ? 'arrow'
          : attackerType === 'mage'
            ? 'fireball'
            : 'boulder';
      this.launchProjectile(
        fromPos.clone().add(new THREE.Vector3(0, 0.55, 0)),
        toPos.clone().add(new THREE.Vector3(0, 0.4, 0)),
        kind,
        applyImpact,
      );
    } else {
      applyImpact();
    }
  }

  triggerVfx(kind: VfxKind, coord: Coord, popupText?: string, popupColor = '#facc15'): void {
    if (!this.state) return;
    const tile = this.state.tiles[coord.row]?.[coord.col];
    const topY = tile ? this.getTileTopY(tile.type) : 0;
    const pos = this.gridToWorld(coord.col, coord.row, topY + 0.35);

    const colorMap: Record<VfxKind, number> = {
      slash: 0xfef08a,
      arrow: 0xfde047,
      fireball: 0xf97316,
      boulder: 0xea580c,
      meteor: 0xef4444,
      frost: 0x38bdf8,
      heal: 0x4ade80,
      build_dust: 0xfbbf24,
      level_up: 0xfacc15,
    };
    const col = colorMap[kind] ?? 0xfacc15;
    if (kind === 'meteor') {
      const sky = pos.clone().add(new THREE.Vector3(-1.5, 4.5, -1.0));
      this.launchProjectile(sky, pos, 'meteor', () => {
        if (!this.reduceShake) this.trauma = Math.min(1, this.trauma + 0.85);
        this.spawnBurst(pos, 0xef4444, 24);
        this.spawnShockwave(pos.clone().setY(topY + 0.06), 0xf97316, 2.2);
      });
    } else {
      this.spawnBurst(pos, col, kind === 'frost' || kind === 'heal' ? 16 : 10);
      this.spawnShockwave(pos.clone().setY(topY + 0.05), col, 1.3);
    }

    if (popupText) {
      this.popups.push({
        world: pos.clone().add(new THREE.Vector3(0, 0.65, 0)),
        text: popupText,
        color: popupColor,
        life: 0,
        maxLife: 1.2,
        scale: 1.05,
      });
    }
  }

  triggerProjectileVfx(
    fromCoord: Coord,
    toCoord: Coord,
    projKind: 'arrow' | 'fireball' | 'boulder' | 'meteor',
    impactKind: VfxKind,
    popupText?: string,
    popupColor = '#f87171',
  ): void {
    if (!this.state) return;
    const fTile = this.state.tiles[fromCoord.row]?.[fromCoord.col];
    const tTile = this.state.tiles[toCoord.row]?.[toCoord.col];
    const fY = fTile ? this.getTileTopY(fTile.type) : 0;
    const tY = tTile ? this.getTileTopY(tTile.type) : 0;
    const from = this.gridToWorld(fromCoord.col, fromCoord.row, fY + 0.58);
    const to = this.gridToWorld(toCoord.col, toCoord.row, tY + 0.35);

    this.launchProjectile(from, to, projKind, () => {
      if (!this.reduceShake) {
        this.trauma = Math.min(1.0, this.trauma + 0.32);
      }
      this.triggerVfx(impactKind, toCoord, popupText, popupColor);
    });
  }

  private launchProjectile(
    from: THREE.Vector3,
    to: THREE.Vector3,
    kind: 'arrow' | 'fireball' | 'boulder' | 'meteor',
    onImpact?: () => void,
  ): void {
    const color =
      kind === 'arrow'
        ? 0xfde047
        : kind === 'fireball'
          ? 0x38bdf8
          : kind === 'meteor'
            ? 0xef4444
            : 0xf97316;
    const radius = kind === 'arrow' ? 0.06 : kind === 'meteor' ? 0.24 : 0.14;
    const geo =
      kind === 'arrow'
        ? new THREE.ConeGeometry(0.05, 0.34, 6)
        : new THREE.IcosahedronGeometry(radius, 1);
    const mat = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(from);
    this.fxGroup.add(mesh);

    this.projectiles.push({
      mesh,
      from,
      to,
      arcHeight: kind === 'boulder' ? 1.5 : kind === 'arrow' ? 0.55 : kind === 'meteor' ? 0.4 : 0.35,
      progress: 0,
      duration: kind === 'meteor' ? 0.28 : 0.22,
      kind,
      onImpact,
    });
  }

  private spawnBurst(origin: THREE.Vector3, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(this.sharedBurstGeo, mat);
      mesh.position.copy(origin);
      this.fxGroup.add(mesh);
      const angle = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 2.4;
      this.burstParticles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(angle) * spd, 1.8 + Math.random() * 2.5, Math.sin(angle) * spd),
        gravity: 7.5,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.25,
      });
    }
  }

  private spawnShockwave(origin: THREE.Vector3, color: number, maxScale: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.sharedShockRingGeo, mat);
    mesh.position.copy(origin);
    this.fxGroup.add(mesh);
    this.shockRings.push({ mesh, life: 0, maxLife: 0.42, maxScale });
  }

  private tick = (ts: number): void => {
    if (this.destroyed) return;
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    // Trauma decays in real time (remains smooth during hit-stop)
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - rawDt * 2.4);
    }

    let dt = rawDt;
    if (this.hitStopRemaining > 0) {
      this.hitStopRemaining = Math.max(0, this.hitStopRemaining - rawDt);
      dt = rawDt * 0.08;
    }
    this.animClock += dt;

    // Smooth camera yaw step interpolation
    this.camYaw += (this.targetYaw - this.camYaw) * Math.min(1, rawDt * 10);

    // Drift ocean wave texture
    if (this.waterAlbedoTex) {
      this.waterAlbedoTex.offset.x = (this.animClock * 0.014) % 1;
      this.waterAlbedoTex.offset.y = (this.animClock * 0.009) % 1;
    }
    if (this.waterNormalTex) {
      this.waterNormalTex.offset.x = (this.animClock * 0.014) % 1;
      this.waterNormalTex.offset.y = (this.animClock * 0.009) % 1;
    }

    // Animate props (supply chests bob & spin, pulse rings)
    this.propGroup.children.forEach((child) => {
      if (child.userData.chestSpin) {
        child.rotation.y = this.animClock * 1.4;
        child.position.y = (child.userData.baseY ?? 0) + Math.sin(this.animClock * 3) * 0.06 + 0.04;
      }
    });
    this.hazardGroup.children.forEach((child) => {
      if (child.userData.pulseSpeed) {
        const s = 0.92 + Math.sin(this.animClock * child.userData.pulseSpeed) * 0.1;
        child.scale.set(s, s, 1);
      } else if (child.userData.hazardKind === 'fire') {
        const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
        mat.opacity = 0.45 + Math.sin(this.animClock * 9 + (child.userData.seed ?? 0)) * 0.22;
      }
    });
    this.highlightGroup.children.forEach((child) => {
      if (child.userData.pulseSpeed) {
        const s = 0.94 + Math.sin(this.animClock * child.userData.pulseSpeed) * 0.08;
        child.scale.set(s, s, 1);
      }
    });

    // Animate Units (Idle breathing + Move path + Lunge/Recoil + Hit-Flash)
    for (const [uid, container] of this.unitContainers) {
      const baseY = (container.userData.baseY as number) ?? 0;
      const seed = (container.userData.seed as number) ?? 0;
      const moveOv = this.unitMoveOverrides.get(uid);
      const act = this.unitAnimActions.get(uid);

      if (moveOv) {
        container.position.set(moveOv.x, moveOv.bounce, moveOv.z);
        if (moveOv.yaw !== undefined) container.rotation.y = moveOv.yaw;
      } else if (this.state) {
        const u = this.state.units.find((x) => x.id === uid);
        if (u) {
          const basePos = this.gridToWorld(u.col, u.row, baseY);
          const idleBob = u.acted ? 0 : Math.sin(this.animClock * 3.1 + seed) * 0.025;
          let offX = 0;
          let offZ = 0;
          let flash = false;

          if (act) {
            act.life += rawDt;
            const p = Math.min(1, act.life / act.duration);
            const curve = Math.sin(p * Math.PI);
            const mag = act.kind === 'lunge' ? 0.36 * curve : 0.22 * curve;
            offX = act.dirX * mag;
            offZ = act.dirZ * mag;
            flash = act.life < act.flashUntil;
            if (p >= 1) this.unitAnimActions.delete(uid);
          }

          container.position.set(basePos.x + offX, basePos.y + idleBob, basePos.z + offZ);
          container.rotation.y = this.unitFacing.get(uid) ?? container.rotation.y;

          // Subtle weapon sway & hit-flash emissive
          container.traverse((sub) => {
            if (sub.name === 'Weapon' && !u.acted) {
              sub.rotation.z = Math.sin(this.animClock * 2.8 + seed) * 0.08;
            }
            if ((sub as THREE.Mesh).isMesh) {
              const mat = (sub as THREE.Mesh).material as THREE.MeshStandardMaterial;
              if (mat && 'emissive' in mat && !mat.name.includes('Glow')) {
                if (flash) {
                  mat.emissive.setHex(0xffffff);
                  mat.emissiveIntensity = 0.85;
                } else {
                  mat.emissive.setHex(0x000000);
                  mat.emissiveIntensity = 0;
                }
              }
            }
          });
        }
      }
    }

    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.progress += dt / p.duration;
      const t = Math.min(1, p.progress);
      p.mesh.position.lerpVectors(p.from, p.to, t);
      p.mesh.position.y += Math.sin(t * Math.PI) * p.arcHeight;
      if (p.kind === 'arrow') {
        p.mesh.lookAt(p.to);
        p.mesh.rotateX(Math.PI / 2);
      } else {
        p.mesh.rotation.x += dt * 10;
        p.mesh.rotation.y += dt * 8;
      }
      if (t >= 1) {
        this.fxGroup.remove(p.mesh);
        this.disposeObjectResources(p.mesh);
        p.onImpact?.();
        this.projectiles.splice(i, 1);
      }
    }

    // Update burst particles
    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const bp = this.burstParticles[i];
      bp.life += dt;
      bp.vel.y -= bp.gravity * dt;
      bp.mesh.position.addScaledVector(bp.vel, dt);
      const frac = 1 - bp.life / bp.maxLife;
      const mat = bp.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, frac);
      bp.mesh.scale.setScalar(Math.max(0.1, frac));
      if (bp.life >= bp.maxLife) {
        this.fxGroup.remove(bp.mesh);
        this.disposeObjectResources(bp.mesh);
        this.burstParticles.splice(i, 1);
      }
    }

    // Update shockwave rings
    for (let i = this.shockRings.length - 1; i >= 0; i--) {
      const r = this.shockRings[i];
      r.life += dt;
      const p = Math.min(1, r.life / r.maxLife);
      r.mesh.scale.setScalar(1 + p * r.maxScale * 2.2);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - p) * 0.85);
      if (p >= 1) {
        this.fxGroup.remove(r.mesh);
        this.disposeObjectResources(r.mesh);
        this.shockRings.splice(i, 1);
      }
    }

    // Update camera transform + trauma shake
    this.updateCameraTransform();

    if (this.glRenderer) {
      this.glRenderer.render(this.scene, this.camera);
    }
    this.renderOverlay2D(rawDt);

    this.rafId = requestAnimationFrame(this.tick);
  };

  private updateCameraTransform(): void {
    const w = this.state ? this.state.width : 8;
    const h = this.state ? this.state.height : 8;
    const aspect = Math.max(0.4, this.cssW / Math.max(1, this.cssH));
    const tanHalfV = Math.tan((this.camera.fov * Math.PI) / 360);
    const tanHalfH = tanHalfV * aspect;
    const diagHalf = Math.hypot(w, h) * 0.5 + 0.45;
    const baseDist = Math.max((diagHalf * 1.03) / tanHalfH, (diagHalf * 0.78) / tanHalfV, 16);
    const dist = baseDist / this.camZoom;

    const shakeMag = this.reduceShake ? 0 : this.trauma * this.trauma * 0.24;
    const shakeX = shakeMag * Math.sin(this.animClock * 42);
    const shakeY = shakeMag * Math.cos(this.animClock * 51);

    const lookAt = new THREE.Vector3(this.camPan.x + shakeX, 0.25 + shakeY, this.camPan.y);
    const horiz = Math.cos(this.camPitch) * dist;
    const vert = Math.sin(this.camPitch) * dist;
    this.camera.position.set(
      lookAt.x + Math.sin(this.camYaw) * horiz,
      lookAt.y + vert,
      lookAt.z + Math.cos(this.camYaw) * horiz,
    );
    this.camera.lookAt(lookAt);
  }

  private projectToScreen(world: THREE.Vector3): { x: number; y: number } {
    const v = world.clone().project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * this.cssW,
      y: (-v.y * 0.5 + 0.5) * this.cssH,
    };
  }

  private renderOverlay2D(dt: number): void {
    const ctx = this.overlayCtx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssW, this.cssH);

    if (this.state) {
      // Collect unit screen badges sorted back-to-front
      const labels: ProjectedUnitLabel[] = [];
      for (const u of this.state.units) {
        if (u.hp <= 0) continue;
        const c = this.unitContainers.get(u.id);
        const w = c ? c.position.clone() : this.gridToWorld(u.col, u.row, 0);
        const pt = this.projectToScreen(w.add(new THREE.Vector3(0, 0.08, 0)));
        const isCritTarget = Boolean(
          this.highlights.critTargets?.has(coordKey({ col: u.col, row: u.row })),
        );
        labels.push({ unit: u, x: pt.x, y: pt.y, isCritTarget });
      }

      for (const item of labels) {
        const u = item.unit;
        const hpBg = u.faction === 'player' ? '#1e40af' : '#991b1b';
        const hpLabel = u.type === 'commander' ? `♛${u.hp}` : `${u.hp}`;
        this.drawMiniBadge(ctx, item.x + 14, item.y + 4, hpLabel, hpBg);

        if (u.rank > 0) {
          const stars = u.rank === 2 ? '★★' : '★';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 3;
          ctx.strokeText(stars, item.x, item.y - 34);
          ctx.fillStyle = '#fde047';
          ctx.fillText(stars, item.x, item.y - 34);
        }

        if (getMoraleModifiers(u.morale).tier === 'panic') {
          this.drawMiniBadge(ctx, item.x - 14, item.y + 4, '!', '#7c2d12');
        } else if (u.isRoyalGuard) {
          this.drawMiniBadge(ctx, item.x - 14, item.y + 4, '✦', '#92400e');
        }

        if (item.isCritTarget) {
          this.drawMiniBadge(ctx, item.x, item.y - 24, '⚡CM', '#ca8a04');
        }
      }

      // Damaged / temporary structures
      const structLabels: ProjectedStructLabel[] = [];
      for (const s of this.state.structures) {
        if (s.hp <= 0) continue;
        if (s.hp < s.maxHp || s.turnsRemaining !== null) {
          const topY = this.getTileTopY(this.state.tiles[s.row][s.col].type);
          const pt = this.projectToScreen(this.gridToWorld(s.col, s.row, topY + 0.1));
          structLabels.push({
            x: pt.x,
            y: pt.y + 10,
            text: s.turnsRemaining !== null ? `${s.hp}·${s.turnsRemaining}L` : `${s.hp}/${s.maxHp}`,
            bgColor: s.owner === 'player' ? '#1d4ed8' : '#b91c1c',
          });
        }
      }
      for (const sl of structLabels) {
        this.drawMiniBadge(ctx, sl.x, sl.y, sl.text, sl.bgColor);
      }
    }

    // Floating combat & reward popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life += dt;
      pop.world.y += dt * 0.72;
      const alpha = Math.max(0, 1 - pop.life / pop.maxLife);
      const pt = this.projectToScreen(pop.world);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${Math.round(14 * pop.scale)}px -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 4;
      ctx.strokeText(pop.text, pt.x, pt.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pt.x, pt.y);
      ctx.restore();
      if (pop.life >= pop.maxLife) {
        this.popups.splice(i, 1);
      }
    }

    ctx.restore();
  }

  private drawMiniBadge(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    text: string,
    bgColor: string,
  ): void {
    ctx.save();
    ctx.font = '800 10px -apple-system, BlinkMacSystemFont, sans-serif';
    const w = Math.max(19, ctx.measureText(text).width + 8);
    const h = 14;
    ctx.fillStyle = bgColor;
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  resize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cssW = rect.width;
    this.cssH = rect.height;

    this.camera.aspect = this.cssW / this.cssH;
    this.camera.updateProjectionMatrix();

    if (this.glRenderer) {
      this.glRenderer.setPixelRatio(this.dpr);
      this.glRenderer.setSize(this.cssW, this.cssH, false);
    }

    this.overlayCanvas.width = Math.round(this.cssW * this.dpr);
    this.overlayCanvas.height = Math.round(this.cssH * this.dpr);
  };

  private pickTileAt(clientX: number, clientY: number): Coord | null {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.tileHitMeshes, false);
    if (hits.length > 0) {
      const { col, row } = hits[0].object.userData as { col: number; row: number };
      return { col, row };
    }
    return null;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.canvas.setPointerCapture?.(e.pointerId);
    const rect = this.canvas.getBoundingClientRect();
    const pt = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    this.activePointers.set(e.pointerId, pt);

    if (this.activePointers.size === 1) {
      this.dragStartPos = pt;
      this.isDragging = false;
    } else if (this.activePointers.size === 2) {
      this.isDragging = true;
      const pts = Array.from(this.activePointers.values());
      this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.activePointers.has(e.pointerId)) return;
    const rect = this.canvas.getBoundingClientRect();
    const prev = this.activePointers.get(e.pointerId)!;
    const next = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    this.activePointers.set(e.pointerId, next);

    if (this.activePointers.size === 1 && this.dragStartPos) {
      const totalDist = Math.hypot(next.x - this.dragStartPos.x, next.y - this.dragStartPos.y);
      if (totalDist > 10) this.isDragging = true;
      if (this.isDragging) {
        const dx = next.x - prev.x;
        const dy = next.y - prev.y;
        const speed = 0.018 / this.camZoom;
        const sinY = Math.sin(this.camYaw);
        const cosY = Math.cos(this.camYaw);
        // Pan along camera ground right/forward vectors
        this.camPan.x -= (dx * cosY + dy * sinY) * speed;
        this.camPan.y -= (-dx * sinY + dy * cosY) * speed;
        const maxPan = this.state ? Math.max(this.state.width, this.state.height) * 0.55 : 5;
        this.camPan.clampLength(0, maxPan);
      }
    } else if (this.activePointers.size === 2) {
      const pts = Array.from(this.activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (this.lastPinchDist > 5) {
        this.zoomBy(dist / this.lastPinchDist);
      }
      this.lastPinchDist = dist;
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    const upPt = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const wasTap =
      this.activePointers.size === 1 &&
      !this.isDragging &&
      this.dragStartPos &&
      Math.hypot(upPt.x - this.dragStartPos.x, upPt.y - this.dragStartPos.y) <= 10;

    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size === 0) {
      this.dragStartPos = null;
      this.isDragging = false;
      this.lastPinchDist = 0;
    }

    if (wasTap && this.state && this.onTileTapCb) {
      const coord = this.pickTileAt(e.clientX, e.clientY);
      this.onTileTapCb(coord);
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.zoomBy(e.deltaY < 0 ? 1.1 : 0.9);
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.resize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas);
    }
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerUp);
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: false });
  }

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.resize);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerUp);
    this.canvas.removeEventListener('wheel', this.handleWheel);
    this.clearGroup(this.tileGroup);
    this.clearGroup(this.propGroup);
    this.clearGroup(this.hazardGroup);
    this.clearGroup(this.highlightGroup);
    this.clearGroup(this.unitGroup);
    this.clearGroup(this.fxGroup);
    if (this.oceanMesh) {
      this.disposeObjectResources(this.oceanMesh);
    }
    this.sharedGeometries.forEach((g) => g.dispose());
    this.sharedGeometries.clear();
    this.texCache.forEach((t) => t.dispose());
    this.texCache.clear();
    this.modelCache.clear();
    this.overlayCanvas.remove();
    this.glRenderer?.dispose();
  }
}

export function getFactionLabel(faction: Faction): string {
  return faction === 'player' ? 'Quân Hoàng Gia' : 'Đế Chế Sắt';
}
