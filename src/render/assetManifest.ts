import type { StructureType, TileType, UnitType } from '../engine/types';

export const MODEL_MANIFEST = {
  unit_commander: './assets/models/unit_commander.glb',
  unit_swordsman: './assets/models/unit_swordsman.glb',
  unit_spearman: './assets/models/unit_spearman.glb',
  unit_archer: './assets/models/unit_archer.glb',
  unit_cavalry: './assets/models/unit_cavalry.glb',
  unit_mage: './assets/models/unit_mage.glb',
  unit_catapult: './assets/models/unit_catapult.glb',
  prop_citadel: './assets/models/prop_citadel.glb',
  prop_barracks: './assets/models/prop_barracks.glb',
  prop_village: './assets/models/prop_village.glb',
  prop_watchtower: './assets/models/prop_watchtower.glb',
  prop_field_forge: './assets/models/prop_field_forge.glb',
  prop_barricade: './assets/models/prop_barricade.glb',
  prop_stone_wall: './assets/models/prop_stone_wall.glb',
  prop_crystal_shrine: './assets/models/prop_crystal_shrine.glb',
  prop_supply_chest: './assets/models/prop_supply_chest.glb',
  prop_forest: './assets/models/prop_forest.glb',
  prop_mountain: './assets/models/prop_mountain.glb',
  prop_hill: './assets/models/prop_hill.glb',
} as const;

export const TEXTURE_MANIFEST = {
  grass_albedo: './assets/textures/grass_albedo.webp',
  grass_normal: './assets/textures/grass_normal.webp',
  cobble_albedo: './assets/textures/cobble_albedo.webp',
  cobble_normal: './assets/textures/cobble_normal.webp',
  cliff_albedo: './assets/textures/cliff_albedo.webp',
  cliff_normal: './assets/textures/cliff_normal.webp',
  water_albedo: './assets/textures/water_albedo.webp',
  water_normal: './assets/textures/water_normal.webp',
} as const;

export type ModelKey = keyof typeof MODEL_MANIFEST;
export type TextureKey = keyof typeof TEXTURE_MANIFEST;

export function getUnitModelKey(type: UnitType): ModelKey {
  return `unit_${type}` as ModelKey;
}

export function getStructureModelKey(type: StructureType): ModelKey {
  return `prop_${type}` as ModelKey;
}

export function getTilePropModelKey(type: TileType): ModelKey | null {
  switch (type) {
    case 'citadel':
      return 'prop_citadel';
    case 'barracks':
    case 'war_fortress':
      return 'prop_barracks';
    case 'village':
    case 'fortified_village':
      return 'prop_village';
    case 'crystal_shrine':
      return 'prop_crystal_shrine';
    case 'forest':
      return 'prop_forest';
    case 'mountain':
      return 'prop_mountain';
    case 'hill':
      return 'prop_hill';
    default:
      return null;
  }
}
