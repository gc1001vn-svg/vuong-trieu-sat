import { describe, it, expect } from 'vitest';
import {
  UNIT_CONFIG,
  TERRAIN_CONFIG,
  STRUCTURE_CONFIG,
  SPELL_CONFIG,
  COMMANDER_SKILL_CONFIG,
  ARMORY_CONFIG,
  COMMANDER_XP_THRESHOLDS,
  MAX_MANA,
  MAX_FIELD_STRUCTURES,
  getMatchupMultiplier,
} from '../../src/engine/constants';

describe('Core Spec Constants', () => {
  it('defines all 7 unit classes with exact spec base stats', () => {
    expect(Object.keys(UNIT_CONFIG)).toHaveLength(7);
    expect(UNIT_CONFIG.commander).toMatchObject({
      cost: 0,
      hp: 12,
      atk: 7,
      def: 4,
      move: 4,
      minRange: 1,
      maxRange: 1,
      canCapture: true,
      canMoveAndAttack: true,
      canCounter: true,
    });
    expect(UNIT_CONFIG.swordsman).toMatchObject({
      cost: 150,
      hp: 10,
      atk: 5,
      def: 3,
      move: 3,
      minRange: 1,
      maxRange: 1,
      canCapture: true,
    });
    expect(UNIT_CONFIG.spearman).toMatchObject({
      cost: 200,
      hp: 10,
      atk: 5,
      def: 3,
      move: 3,
      canCapture: true,
    });
    expect(UNIT_CONFIG.archer).toMatchObject({
      cost: 250,
      hp: 10,
      atk: 5,
      def: 1,
      move: 3,
      minRange: 2,
      maxRange: 3,
      canCapture: false,
    });
    expect(UNIT_CONFIG.cavalry).toMatchObject({
      cost: 350,
      hp: 10,
      atk: 7,
      def: 3,
      move: 5,
      minRange: 1,
      maxRange: 1,
      canCapture: false,
    });
    expect(UNIT_CONFIG.mage).toMatchObject({
      cost: 400,
      hp: 10,
      atk: 7,
      def: 1,
      move: 3,
      minRange: 1,
      maxRange: 2,
      canCapture: false,
    });
    expect(UNIT_CONFIG.catapult).toMatchObject({
      cost: 500,
      hp: 10,
      atk: 9,
      def: 2,
      move: 2,
      minRange: 2,
      maxRange: 4,
      canCapture: false,
      canMoveAndAttack: false,
      canCounter: false,
    });
  });

  it('matches exact weapon triangle and counter multipliers', () => {
    expect(getMatchupMultiplier('swordsman', 'spearman')).toBe(1.35);
    expect(getMatchupMultiplier('spearman', 'swordsman')).toBe(0.8);
    expect(getMatchupMultiplier('spearman', 'cavalry')).toBe(1.45);
    expect(getMatchupMultiplier('cavalry', 'spearman')).toBe(0.7);
    expect(getMatchupMultiplier('cavalry', 'archer')).toBe(1.3);
    expect(getMatchupMultiplier('cavalry', 'mage')).toBe(1.3);
    expect(getMatchupMultiplier('cavalry', 'catapult')).toBe(1.3);
    expect(getMatchupMultiplier('cavalry', 'swordsman')).toBe(1.2);
    expect(getMatchupMultiplier('archer', 'swordsman')).toBe(1.15);
    expect(getMatchupMultiplier('archer', 'spearman')).toBe(1.15);
    expect(getMatchupMultiplier('archer', 'mage')).toBe(1.15);
    expect(getMatchupMultiplier('swordsman', 'swordsman')).toBe(1.0);
  });

  it('defines all 13 tile types, 4 structures, 5 spells, 3 commander skills, 5 armory branches and 9 XP thresholds', () => {
    expect(Object.keys(TERRAIN_CONFIG)).toHaveLength(13);
    expect(TERRAIN_CONFIG.citadel.capturePoints).toBe(30);
    expect(TERRAIN_CONFIG.citadel.goldIncome).toBe(150);
    expect(TERRAIN_CONFIG.citadel.manaIncome).toBe(10);
    expect(TERRAIN_CONFIG.crystal_shrine.manaIncome).toBe(25);
    expect(TERRAIN_CONFIG.fortified_village.goldIncome).toBe(160);
    expect(TERRAIN_CONFIG.fortified_village.capturePoints).toBe(30);
    expect(Object.keys(STRUCTURE_CONFIG)).toHaveLength(4);
    expect(STRUCTURE_CONFIG.barricade).toMatchObject({ goldCost: 80, hp: 12, def: 2, countsTowardCap: true });
    expect(STRUCTURE_CONFIG.watchtower).toMatchObject({ goldCost: 160, hp: 14, def: 2, countsTowardCap: true });
    expect(STRUCTURE_CONFIG.field_forge).toMatchObject({ goldCost: 200, hp: 12, def: 2, countsTowardCap: true });
    expect(STRUCTURE_CONFIG.stone_wall).toMatchObject({ hp: 12, def: 3, countsTowardCap: false });
    expect(Object.keys(SPELL_CONFIG)).toHaveLength(5);
    expect(Object.keys(COMMANDER_SKILL_CONFIG)).toHaveLength(3);
    expect(Object.keys(ARMORY_CONFIG)).toHaveLength(5);
    expect(ARMORY_CONFIG.infantry.costs).toEqual([30, 70, 130]);
    expect(COMMANDER_XP_THRESHOLDS).toEqual([100, 220, 360, 520, 700, 900, 1120, 1360, 1620]);
    expect(MAX_MANA).toBe(150);
    expect(MAX_FIELD_STRUCTURES).toBe(6);
  });
});
