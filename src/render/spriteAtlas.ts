import type { Faction, Owner, StructureType, TileType, UnitType } from '../engine/types';

export const SPRITE_MANIFEST = {
  unit_player_commander: './assets/sprites/unit_player_commander.webp',
  unit_player_swordsman: './assets/sprites/unit_player_swordsman.webp',
  unit_player_spearman: './assets/sprites/unit_player_spearman.webp',
  unit_player_archer: './assets/sprites/unit_player_archer.webp',
  unit_player_cavalry: './assets/sprites/unit_player_cavalry.webp',
  unit_player_mage: './assets/sprites/unit_player_mage.webp',
  unit_player_catapult: './assets/sprites/unit_player_catapult.webp',

  unit_enemy_commander: './assets/sprites/unit_enemy_commander.webp',
  unit_enemy_swordsman: './assets/sprites/unit_enemy_swordsman.webp',
  unit_enemy_spearman: './assets/sprites/unit_enemy_spearman.webp',
  unit_enemy_archer: './assets/sprites/unit_enemy_archer.webp',
  unit_enemy_cavalry: './assets/sprites/unit_enemy_cavalry.webp',
  unit_enemy_mage: './assets/sprites/unit_enemy_mage.webp',
  unit_enemy_catapult: './assets/sprites/unit_enemy_catapult.webp',

  terrain_forest: './assets/sprites/terrain_forest.webp',
  terrain_hill: './assets/sprites/terrain_hill.webp',
  terrain_mountain: './assets/sprites/terrain_mountain.webp',

  building_village: './assets/sprites/building_village.webp',
  building_fortified_village: './assets/sprites/building_fortified_village.webp',
  building_barracks: './assets/sprites/building_barracks.webp',
  building_war_fortress: './assets/sprites/building_war_fortress.webp',
  building_crystal_shrine: './assets/sprites/building_crystal_shrine.webp',
  building_citadel_player: './assets/sprites/building_citadel_player.webp',
  building_citadel_enemy: './assets/sprites/building_citadel_enemy.webp',

  structure_barricade: './assets/sprites/structure_barricade.webp',
  structure_watchtower: './assets/sprites/structure_watchtower.webp',
  structure_field_forge: './assets/sprites/structure_field_forge.webp',
  structure_stone_wall: './assets/sprites/structure_stone_wall.webp',

  portrait_player: './assets/portraits/portrait_player.webp',
  portrait_enemy: './assets/portraits/portrait_enemy.webp',
} as const;

export type SpriteKey = keyof typeof SPRITE_MANIFEST;

export function getUnitSpriteKey(faction: Faction, unitType: UnitType): SpriteKey {
  return `unit_${faction}_${unitType}` as SpriteKey;
}

export function getStructureSpriteKey(type: StructureType): SpriteKey {
  return `structure_${type}` as SpriteKey;
}

export function getBuildingSpriteKey(type: TileType, owner: Owner): SpriteKey | null {
  switch (type) {
    case 'forest':
      return 'terrain_forest';
    case 'hill':
      return 'terrain_hill';
    case 'mountain':
      return 'terrain_mountain';
    case 'village':
      return 'building_village';
    case 'fortified_village':
      return 'building_fortified_village';
    case 'barracks':
      return 'building_barracks';
    case 'war_fortress':
      return 'building_war_fortress';
    case 'crystal_shrine':
      return 'building_crystal_shrine';
    case 'citadel':
      return owner === 'enemy' ? 'building_citadel_enemy' : 'building_citadel_player';
    default:
      return null;
  }
}

export class SpriteAtlas {
  private images = new Map<SpriteKey, HTMLImageElement>();
  private ready = false;
  private loadingPromise: Promise<void> | null = null;

  async loadAll(): Promise<void> {
    if (this.ready) return;
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      const entries = Object.entries(SPRITE_MANIFEST) as Array<[SpriteKey, string]>;
      await Promise.all(
        entries.map(
          ([key, url]) =>
            new Promise<void>((resolve) => {
              const img = new Image();
              img.decoding = 'async';
              img.onload = () => {
                this.images.set(key, img);
                resolve();
              };
              img.onerror = () => {
                // Keep resilient even if single asset missing
                resolve();
              };
              img.src = url;
            }),
        ),
      );
      this.ready = true;
    })();

    return this.loadingPromise;
  }

  get(key: SpriteKey): HTMLImageElement | null {
    return this.images.get(key) ?? null;
  }

  isReady(): boolean {
    return this.ready;
  }
}
