import { TERRAIN_CONFIG } from '../engine/constants';
import { getMoraleModifiers } from '../engine/morale';
import { coordKey, getStructureAt, getUnitAt } from '../engine/pathfinding';
import type { BattleState, Coord, Faction, TileState, UnitState } from '../engine/types';
import {
  getTileElevation,
  gridToIso,
  screenToGrid,
  TILE_H,
  TILE_W,
  type IsoCamera,
} from './isoMath';
import { ParticleSystem, type VfxKind } from './particles';
import {
  getBuildingSpriteKey,
  getStructureSpriteKey,
  getUnitSpriteKey,
  type SpriteAtlas,
} from './spriteAtlas';

export interface BoardHighlights {
  selectedCoord: Coord | null;
  moveCoords: Set<string>;
  attackCoords: Set<string>;
  spellCoords: Set<string>;
  buildCoords: Set<string>;
  movePath: Coord[];
}

interface UnitAnimOverride {
  col: number;
  row: number;
}

const TILE_COLORS: Record<
  TileState['type'],
  { top: string; topLight: string; leftEdge: string; rightEdge: string }
> = {
  plains: { top: '#6d8c42', topLight: '#7b9c4c', leftEdge: '#4f682f', rightEdge: '#3d5224' },
  road: { top: '#a79575', topLight: '#b9a684', leftEdge: '#7b6c52', rightEdge: '#615540' },
  forest: { top: '#4e6f33', topLight: '#5c803d', leftEdge: '#375023', rightEdge: '#2b3f1b' },
  hill: { top: '#78894d', topLight: '#8a9d59', leftEdge: '#6c6252', rightEdge: '#52493d' },
  mountain: { top: '#6e7681', topLight: '#858e9b', leftEdge: '#4f5660', rightEdge: '#3b4149' },
  river: { top: '#256b8e', topLight: '#3083ab', leftEdge: '#1a4f6b', rightEdge: '#143c52' },
  bridge: { top: '#946b45', topLight: '#aa7c52', leftEdge: '#64472c', rightEdge: '#4e3621' },
  village: { top: '#728c4b', topLight: '#819d56', leftEdge: '#586e39', rightEdge: '#44552b' },
  fortified_village: { top: '#747a6e', topLight: '#868c80', leftEdge: '#54584e', rightEdge: '#3f433b' },
  crystal_shrine: { top: '#537364', topLight: '#5f8776', leftEdge: '#3a5449', rightEdge: '#2a3e36' },
  barracks: { top: '#6d746e', topLight: '#7d857e', leftEdge: '#4d534f', rightEdge: '#3a3f3c' },
  war_fortress: { top: '#646970', topLight: '#767c84', leftEdge: '#484c52', rightEdge: '#35383d' },
  citadel: { top: '#837b6d', topLight: '#978e7e', leftEdge: '#5e584d', rightEdge: '#464139' },
};

export class BoardRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private atlas: SpriteAtlas;
  public particles = new ParticleSystem();

  private state: BattleState | null = null;
  private highlights: BoardHighlights = {
    selectedCoord: null,
    moveCoords: new Set(),
    attackCoords: new Set(),
    spellCoords: new Set(),
    buildCoords: new Set(),
    movePath: [],
  };
  private camera: IsoCamera = { x: 0, y: 180, zoom: 1 };
  private cssW = 390;
  private cssH = 600;
  private dpr = 1;
  private rafId = 0;
  private lastTs = 0;
  private animClock = 0;
  private unitAnims = new Map<string, UnitAnimOverride>();

  private onTileTapCb: ((coord: Coord | null) => void) | null = null;
  private activePointers = new Map<number, { x: number; y: number }>();
  private dragStartPos: { x: number; y: number } | null = null;
  private isDragging = false;
  private lastPinchDist = 0;
  private destroyed = false;
  private needsInitialCenter = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(canvas: HTMLCanvasElement, atlas: SpriteAtlas) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context unavailable');
    this.ctx = context;
    this.atlas = atlas;

    this.resize();
    this.bindEvents();
    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  onTileTap(cb: (coord: Coord | null) => void): void {
    this.onTileTapCb = cb;
  }

  setState(state: BattleState, recenter = false): void {
    this.state = state;
    if (recenter) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.resize();
        this.centerCamera();
        this.needsInitialCenter = false;
      } else {
        this.needsInitialCenter = true;
      }
    }
  }

  setHighlights(highlights: BoardHighlights): void {
    this.highlights = highlights;
  }

  setReduceShake(reduce: boolean): void {
    this.particles.setReduceShake(reduce);
  }

  centerCamera(): void {
    if (!this.state) return;
    const midCol = (this.state.width - 1) / 2;
    const midRow = (this.state.height - 1) / 2;
    const centerIso = gridToIso(midCol, midRow, 0);

    const boardSpanW = (this.state.width + this.state.height) * (TILE_W / 2) + 60;
    const fitZoom = Math.min(1.15, Math.max(0.55, (this.cssW - 24) / boardSpanW));

    this.camera = {
      x: centerIso.x,
      y: centerIso.y - 10,
      zoom: fitZoom,
    };
  }

  focusOnCoord(coord: Coord): void {
    if (!this.state) return;
    const tile = this.state.tiles[coord.row]?.[coord.col];
    const elev = tile ? getTileElevation(tile) : 0;
    const iso = gridToIso(coord.col, coord.row, elev);
    this.camera.x = iso.x;
    this.camera.y = iso.y;
  }

  zoomBy(factor: number): void {
    this.camera.zoom = Math.max(0.52, Math.min(1.85, this.camera.zoom * factor));
    this.clampCamera();
  }

  private clampCamera(): void {
    if (!this.state) return;
    const mid = gridToIso((this.state.width - 1) / 2, (this.state.height - 1) / 2, 0);
    const maxSpanX = (this.state.width + this.state.height) * (TILE_W / 4) + 80;
    const maxSpanY = (this.state.width + this.state.height) * (TILE_H / 4) + 120;
    this.camera.x = Math.max(mid.x - maxSpanX, Math.min(mid.x + maxSpanX, this.camera.x));
    this.camera.y = Math.max(mid.y - maxSpanY, Math.min(mid.y + maxSpanY, this.camera.y));
  }

  triggerVfx(kind: VfxKind, coord: Coord, popupText?: string, popupColor = '#ffffff'): void {
    const tile = this.state?.tiles[coord.row]?.[coord.col];
    const elev = tile ? getTileElevation(tile) : 0;
    const iso = gridToIso(coord.col, coord.row, elev);
    this.particles.triggerBurst(kind, iso.x, iso.y - 16);
    if (popupText) {
      this.particles.spawnPopup(iso.x, iso.y - 38, popupText, popupColor, 1.05);
    }
  }

  triggerProjectileVfx(
    from: Coord,
    to: Coord,
    projKind: 'arrow' | 'fireball' | 'boulder' | 'meteor',
    impactKind: VfxKind,
    popupText?: string,
    popupColor = '#ef4444',
  ): void {
    const tFrom = this.state?.tiles[from.row]?.[from.col];
    const tTo = this.state?.tiles[to.row]?.[to.col];
    const pFrom = gridToIso(from.col, from.row, tFrom ? getTileElevation(tFrom) : 0);
    const pTo = gridToIso(to.col, to.row, tTo ? getTileElevation(tTo) : 0);
    this.particles.spawnProjectile(pFrom.x, pFrom.y - 22, pTo.x, pTo.y - 14, projKind, () => {
      this.particles.triggerBurst(impactKind, pTo.x, pTo.y - 16);
      if (popupText) {
        this.particles.spawnPopup(pTo.x, pTo.y - 38, popupText, popupColor, 1.1);
      }
    });
  }

  animateUnitPath(unitId: string, path: Coord[], durationMs = 260): Promise<void> {
    if (path.length <= 1) return Promise.resolve();
    return new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(safetyTimer);
        this.unitAnims.delete(unitId);
        resolve();
      };

      const safetyTimer = window.setTimeout(finish, durationMs + 140);
      const start = performance.now();
      const totalSegs = path.length - 1;

      const step = (now: number) => {
        if (settled || this.destroyed) {
          finish();
          return;
        }
        const t = Math.max(0, Math.min(1, (now - start) / durationMs));
        const scaled = t * totalSegs;
        const idx = Math.min(totalSegs - 1, Math.floor(scaled));
        const localT = scaled - idx;
        const a = path[idx];
        const b = path[idx + 1];
        this.unitAnims.set(unitId, {
          col: a.col + (b.col - a.col) * localT,
          row: a.row + (b.row - a.row) * localT,
        });

        if (t >= 1) {
          finish();
        } else {
          requestAnimationFrame(step);
        }
      };

      requestAnimationFrame(step);
    });
  }

  resize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(rect.width * this.dpr);
    const targetH = Math.round(rect.height * this.dpr);
    if (
      this.canvas.width !== targetW ||
      this.canvas.height !== targetH ||
      this.cssW !== rect.width ||
      this.cssH !== rect.height
    ) {
      this.cssW = rect.width;
      this.cssH = rect.height;
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    if (this.needsInitialCenter && this.state) {
      this.needsInitialCenter = false;
      this.centerCamera();
    }
  };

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
      if (totalDist > 10) {
        this.isDragging = true;
      }
      if (this.isDragging) {
        this.camera.x -= (next.x - prev.x) / this.camera.zoom;
        this.camera.y -= (next.y - prev.y) / this.camera.zoom;
        this.clampCamera();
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
      const coord = screenToGrid(
        upPt.x,
        upPt.y,
        this.camera,
        this.state.tiles,
        this.cssW,
        this.cssH,
      );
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
  }

  private loop = (now: number): void => {
    if (this.destroyed) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;
    this.animClock += dt;
    this.particles.update(dt);
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private render(): void {
    this.resize();
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Carved dark oak War-Table background
    const bgGrad = ctx.createRadialGradient(
      this.cssW * 0.5,
      this.cssH * 0.44,
      30,
      this.cssW * 0.5,
      this.cssH * 0.5,
      Math.max(this.cssW, this.cssH) * 0.8,
    );
    bgGrad.addColorStop(0, '#442e20');
    bgGrad.addColorStop(0.6, '#2a1c14');
    bgGrad.addColorStop(1, '#140e0b');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.cssW, this.cssH);

    // Subtle carved oak table grain planks
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.lineWidth = 1;
    for (let y = 40; y < this.cssH; y += 54) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.cssW, y);
      ctx.stroke();
    }

    if (!this.state) {
      ctx.restore();
      return;
    }

    const shake = this.particles.getShakeOffset();
    ctx.translate(
      this.cssW / 2 + shake.x - this.camera.x * this.camera.zoom,
      this.cssH / 2 + shake.y - this.camera.y * this.camera.zoom,
    );
    ctx.scale(this.camera.zoom, this.camera.zoom);

    this.drawBoardShadowSlab(ctx, this.state);

    // 2. Depth-sorted tiles, terrain props, buildings, structures, and units
    const maxSum = this.state.width - 1 + (this.state.height - 1);
    for (let sum = 0; sum <= maxSum; sum++) {
      const rMin = Math.max(0, sum - (this.state.width - 1));
      const rMax = Math.min(this.state.height - 1, sum);
      for (let row = rMin; row <= rMax; row++) {
        const col = sum - row;
        const tile = this.state.tiles[row][col];
        this.drawTile(ctx, tile);
      }
    }

    // 3. Movement Path Arrow Overlay
    if (this.highlights.movePath.length >= 2) {
      this.drawMovePath(ctx, this.state, this.highlights.movePath);
    }

    // 4. Depth-sorted Props, Structures & Units (sorted by col + row)
    for (let sum = 0; sum <= maxSum; sum++) {
      const rMin = Math.max(0, sum - (this.state.width - 1));
      const rMax = Math.min(this.state.height - 1, sum);
      for (let row = rMin; row <= rMax; row++) {
        const col = sum - row;
        const tile = this.state.tiles[row][col];
        const elev = getTileElevation(tile);
        const iso = gridToIso(col, row, elev);

        this.drawTileProp(ctx, tile, iso.x, iso.y);
        const struct = getStructureAt(this.state, col, row);
        if (struct) {
          this.drawStructure(ctx, struct, iso.x, iso.y);
        }

        // Draw standing unit (check animated override)
        const staticUnit = getUnitAt(this.state, col, row);
        if (staticUnit && !this.unitAnims.has(staticUnit.id)) {
          this.drawUnit(ctx, staticUnit, iso.x, iso.y);
        }
      }
    }

    // Draw moving animated units on top
    for (const [unitId, pos] of this.unitAnims.entries()) {
      const unit = this.state.units.find((u) => u.id === unitId);
      if (!unit) continue;
      const iso = gridToIso(pos.col, pos.row, 8);
      this.drawUnit(ctx, unit, iso.x, iso.y);
    }

    // 5. World-space VFX particles, projectiles, shockwaves, and floating combat numbers
    this.particles.renderWorld(ctx);

    ctx.restore();
  }

  private drawBoardShadowSlab(ctx: CanvasRenderingContext2D, state: BattleState): void {
    const top = gridToIso(0, 0, 0);
    const right = gridToIso(state.width - 1, 0, 0);
    const bottom = gridToIso(state.width - 1, state.height - 1, 0);
    const left = gridToIso(0, state.height - 1, 0);

    const hw = TILE_W / 2;
    const hh = TILE_H / 2;
    const rimDepth = 22;

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.moveTo(top.x, top.y - hh + rimDepth + 12);
    ctx.lineTo(right.x + hw + 10, right.y + rimDepth + 12);
    ctx.lineTo(bottom.x, bottom.y + hh + rimDepth + 16);
    ctx.lineTo(left.x - hw - 10, left.y + rimDepth + 12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawTile(ctx: CanvasRenderingContext2D, tile: TileState): void {
    const elev = getTileElevation(tile);
    const { x: cx, y: cy } = gridToIso(tile.col, tile.row, elev);
    const hw = TILE_W / 2;
    const hh = TILE_H / 2;
    const palette = TILE_COLORS[tile.type];
    const slabH = Math.max(10, 14 + elev);

    // Extruded diamond side walls (3D board slab thickness)
    ctx.beginPath();
    ctx.moveTo(cx - hw, cy);
    ctx.lineTo(cx, cy + hh);
    ctx.lineTo(cx, cy + hh + slabH);
    ctx.lineTo(cx - hw, cy + slabH);
    ctx.closePath();
    ctx.fillStyle = palette.leftEdge;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx + hw, cy);
    ctx.lineTo(cx, cy + hh);
    ctx.lineTo(cx, cy + hh + slabH);
    ctx.lineTo(cx + hw, cy + slabH);
    ctx.closePath();
    ctx.fillStyle = palette.rightEdge;
    ctx.fill();

    // Diamond top surface
    ctx.beginPath();
    ctx.moveTo(cx, cy - hh);
    ctx.lineTo(cx + hw, cy);
    ctx.lineTo(cx, cy + hh);
    ctx.lineTo(cx - hw, cy);
    ctx.closePath();

    const grad = ctx.createLinearGradient(cx - hw, cy - hh, cx + hw, cy + hh);
    grad.addColorStop(0, palette.topLight);
    grad.addColorStop(1, palette.top);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(22, 16, 10, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // River animated water shimmer
    if (tile.type === 'river') {
      const waveOffset = Math.sin(this.animClock * 2.4 + tile.col * 0.8 + tile.row * 0.6) * 4;
      ctx.save();
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - 16, cy - 3 + waveOffset * 0.3);
      ctx.quadraticCurveTo(cx, cy - 6 - waveOffset * 0.3, cx + 16, cy - 2 + waveOffset * 0.3);
      ctx.moveTo(cx - 10, cy + 6 - waveOffset * 0.2);
      ctx.quadraticCurveTo(cx + 2, cy + 3 + waveOffset * 0.3, cx + 14, cy + 7);
      ctx.stroke();
      ctx.restore();
    } else if (tile.type === 'bridge') {
      // Wooden planks across isometric bridge
      ctx.save();
      ctx.strokeStyle = '#5c3d22';
      ctx.lineWidth = 1.5;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(cx - 14 + i * 5, cy - 6 + i * 2.5);
        ctx.lineTo(cx + 14 + i * 5, cy + 6 + i * 2.5);
        ctx.stroke();
      }
      ctx.restore();
    } else if (tile.type === 'road') {
      // Subtle cobblestone dots
      ctx.fillStyle = 'rgba(255, 245, 225, 0.16)';
      ctx.beginPath();
      ctx.ellipse(cx - 8, cy - 2, 4, 2, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 7, cy + 3, 3.5, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Highlights
    const k = coordKey(tile);
    const isSelected =
      this.highlights.selectedCoord?.col === tile.col &&
      this.highlights.selectedCoord?.row === tile.row;

    let overlayColor: string | null = null;
    let borderColor: string | null = null;
    if (isSelected) {
      overlayColor = 'rgba(250, 204, 21, 0.32)';
      borderColor = '#facc15';
    } else if (this.highlights.attackCoords.has(k)) {
      overlayColor = 'rgba(239, 68, 68, 0.38)';
      borderColor = '#f87171';
    } else if (this.highlights.spellCoords.has(k)) {
      overlayColor = 'rgba(168, 85, 247, 0.38)';
      borderColor = '#c084fc';
    } else if (this.highlights.buildCoords.has(k)) {
      overlayColor = 'rgba(245, 158, 11, 0.36)';
      borderColor = '#fbbf24';
    } else if (this.highlights.moveCoords.has(k)) {
      overlayColor = 'rgba(34, 211, 238, 0.28)';
      borderColor = '#22d3ee';
    }

    if (overlayColor) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cy - hh + 2);
      ctx.lineTo(cx + hw - 4, cy);
      ctx.lineTo(cx, cy + hh - 2);
      ctx.lineTo(cx - hw + 4, cy);
      ctx.closePath();
      ctx.fillStyle = overlayColor;
      ctx.fill();
      if (borderColor) {
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = isSelected ? 2.4 : 1.7;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawMovePath(ctx: CanvasRenderingContext2D, state: BattleState, path: Coord[]): void {
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = '#0ea5e9';
    ctx.shadowBlur = 8;

    ctx.beginPath();
    path.forEach((c, idx) => {
      const tile = state.tiles[c.row][c.col];
      const p = gridToIso(c.col, c.row, getTileElevation(tile));
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();

    const last = path[path.length - 1];
    const lastIso = gridToIso(last.col, last.row, getTileElevation(state.tiles[last.row][last.col]));
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(lastIso.x, lastIso.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawTileProp(ctx: CanvasRenderingContext2D, tile: TileState, cx: number, cy: number): void {
    const key = getBuildingSpriteKey(tile.type, tile.owner);
    if (!key) return;

    const tCfg = TERRAIN_CONFIG[tile.type];
    const sprite = this.atlas.get(key);

    // Owner colored aura ring under capturable landmarks
    if (tCfg.capturable && tile.owner !== 'neutral') {
      ctx.save();
      ctx.strokeStyle = tile.owner === 'player' ? '#3b82f6' : '#ef4444';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 31, 14, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (sprite) {
      const drawW = tile.type === 'citadel' || tile.type === 'war_fortress' ? 84 : 74;
      const drawH = drawW;
      ctx.drawImage(sprite, cx - drawW / 2, cy - drawH + 14, drawW, drawH);
    }

    // Faction pennant badge on owned capturable buildings (distinguishes Villages/Barracks/Shrines clearly)
    if (tCfg.capturable) {
      const flagX = cx + 18;
      const flagY = cy - 36;
      const flagColor =
        tile.owner === 'player' ? '#2563eb' : tile.owner === 'enemy' ? '#dc2626' : '#94a3b8';
      const wave = Math.sin(this.animClock * 4 + tile.col) * 1.5;

      ctx.save();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(flagX, flagY + 14);
      ctx.lineTo(flagX, flagY);
      ctx.stroke();

      ctx.fillStyle = flagColor;
      ctx.beginPath();
      ctx.moveTo(flagX, flagY);
      ctx.lineTo(flagX + 12, flagY + 3 + wave);
      ctx.lineTo(flagX, flagY + 8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
    }

    // Capture Progress Bar when contested
    if (tCfg.capturable && tile.capturePoints < tile.maxCapturePoints) {
      const barW = 36;
      const ratio = tile.capturePoints / tile.maxCapturePoints;
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(cx - barW / 2 - 1, cy + 8, barW + 2, 6);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(cx - barW / 2, cy + 9, barW * ratio, 4);
      ctx.restore();
    }
  }

  private drawStructure(
    ctx: CanvasRenderingContext2D,
    struct: BattleState['structures'][number],
    cx: number,
    cy: number,
  ): void {
    const key = getStructureSpriteKey(struct.type);
    const sprite = this.atlas.get(key);

    // Owner plinth ring
    ctx.save();
    ctx.strokeStyle =
      struct.type === 'stone_wall'
        ? '#38bdf8'
        : struct.owner === 'player'
          ? '#3b82f6'
          : '#ef4444';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 26, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    if (sprite) {
      const sz = struct.type === 'watchtower' ? 76 : 68;
      ctx.drawImage(sprite, cx - sz / 2, cy - sz + 13, sz, sz);
    }

    // Animated warm ember flicker on Field Forge
    if (struct.type === 'field_forge') {
      const glow = 0.35 + Math.sin(this.animClock * 7 + struct.col) * 0.15;
      ctx.save();
      ctx.fillStyle = `rgba(251, 146, 60, ${glow})`;
      ctx.beginPath();
      ctx.arc(cx + 4, cy - 16, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Enemy/Player structure badge & HP bar if damaged
    if (struct.hp < struct.maxHp || struct.turnsRemaining !== null) {
      const label =
        struct.turnsRemaining !== null
          ? `${struct.hp}HP·${struct.turnsRemaining}L`
          : `${struct.hp}/${struct.maxHp}`;
      this.drawMiniBadge(ctx, cx, cy + 12, label, struct.owner === 'player' ? '#1d4ed8' : '#b91c1c');
    }
  }

  private drawUnit(ctx: CanvasRenderingContext2D, unit: UnitState, cx: number, cy: number): void {
    const key = getUnitSpriteKey(unit.faction, unit.type);
    const sprite = this.atlas.get(key);
    const moraleTier = getMoraleModifiers(unit.morale).tier;

    // Soft oval drop shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 3, 21, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // High morale golden aura ring
    if (moraleTier === 'high') {
      const pulse = 0.55 + Math.sin(this.animClock * 4.5 + unit.col) * 0.25;
      ctx.strokeStyle = `rgba(250, 204, 21, ${pulse})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 25, 11.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (unit.type === 'commander') {
      ctx.strokeStyle = unit.faction === 'player' ? '#93c5fd' : '#fca5a5';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 24, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Dim already-acted unit slightly
    if (unit.acted) {
      ctx.globalAlpha = 0.62;
    }

    if (sprite) {
      const sz = unit.type === 'commander' || unit.type === 'cavalry' ? 76 : 70;
      ctx.drawImage(sprite, cx - sz / 2, cy - sz + 11, sz, sz);
    } else {
      ctx.fillStyle = unit.faction === 'player' ? '#2563eb' : '#dc2626';
      ctx.beginPath();
      ctx.arc(cx, cy - 18, 15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Jewel-like HP badge bottom-right + Veterancy stars + Panic marker
    const hpColor = unit.faction === 'player' ? '#1e40af' : '#991b1b';
    const hpText = unit.type === 'commander' ? `♛${unit.hp}` : `${unit.hp}`;
    this.drawMiniBadge(ctx, cx + 16, cy - 2, hpText, hpColor);

    if (unit.rank > 0) {
      const stars = unit.rank === 2 ? '★★' : '★';
      ctx.save();
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.strokeText(stars, cx, cy - 52);
      ctx.fillStyle = '#fde047';
      ctx.fillText(stars, cx, cy - 52);
      ctx.restore();
    }

    if (moraleTier === 'panic') {
      this.drawMiniBadge(ctx, cx - 16, cy - 2, '!', '#7c2d12');
    } else if (unit.isRoyalGuard) {
      this.drawMiniBadge(ctx, cx - 16, cy - 2, '✦', '#92400e');
    }
  }

  private drawMiniBadge(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    text: string,
    bgColor: string,
  ): void {
    ctx.save();
    ctx.font = '700 10px -apple-system, BlinkMacSystemFont, sans-serif';
    const w = Math.max(18, ctx.measureText(text).width + 8);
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
}

export function getFactionLabel(faction: Faction): string {
  return faction === 'player' ? 'Quân Hoàng Gia' : 'Đế Chế Sắt';
}
