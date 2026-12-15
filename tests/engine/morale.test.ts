import { describe, it, expect } from 'vitest';
import {
  getMoraleModifiers,
  isEncircled,
  isInSupply,
  processTurnStart,
} from '../../src/engine/morale';
import { MAX_MANA } from '../../src/engine/constants';
import { makeBlankBattle, makeStructure, makeTile, makeUnit } from './testHelpers';

describe('Morale, Supply & Start-of-Turn Automation', () => {
  it('maps morale tiers to exact spec modifiers', () => {
    expect(getMoraleModifiers(90)).toEqual({ atkMult: 1.15, defBonus: 0.1, tier: 'high' });
    expect(getMoraleModifiers(70)).toEqual({ atkMult: 1.0, defBonus: 0, tier: 'normal' });
    expect(getMoraleModifiers(30)).toEqual({ atkMult: 0.8, defBonus: -0.15, tier: 'panic' });
  });

  it('detects encirclement and out-of-supply accurately', () => {
    const state = makeBlankBattle(10, 10);
    const isolated = makeUnit('p1', 'swordsman', 'player', 7, 1, { morale: 70 }); // dist 8 from citadel (0,0)
    const e1 = makeUnit('e1', 'swordsman', 'enemy', 6, 1);
    const e2 = makeUnit('e2', 'swordsman', 'enemy', 8, 1);
    state.units.push(isolated, e1, e2);

    expect(isEncircled(state, isolated)).toBe(true);
    expect(isInSupply(state, isolated)).toBe(false);

    // Adding an adjacent ally breaks encirclement
    state.units.push(makeUnit('p2', 'swordsman', 'player', 7, 2));
    expect(isEncircled(state, isolated)).toBe(false);
  });

  it('processes income (Mana capped at 150), healing, Watchtower/War Fortress auto-fire with 1-HP Commander floor, and 3-turn Stone Wall expiry', () => {
    const state = makeBlankBattle(8, 8);
    state.gold.player = 100;
    state.mana.player = 140; // near cap 150
    state.tiles[1][0] = makeTile(0, 1, 'crystal_shrine', 'player'); // +25 mana
    state.tiles[2][0] = makeTile(0, 2, 'war_fortress', 'player'); // +100 gold, fires range 1-2

    state.structures.push(
      makeStructure('wt1', 'watchtower', 'player', 2, 2), // fires range 2-3
      makeStructure('sw1', 'stone_wall', 'player', 5, 5, { turnsRemaining: 1 }), // expires this turn
    );

    // Enemy regular unit in Watchtower range (dist 2) with 3 HP -> killed!
    const weakEnemy = makeUnit('e1', 'swordsman', 'enemy', 4, 2, { hp: 3 });
    // Enemy Commander in War Fortress range (dist 1) with 2 HP -> floored at 1 HP!
    const enemyCmd = makeUnit('ecmd', 'commander', 'enemy', 1, 2, { hp: 2 });
    const playerCmd = makeUnit('pcmd', 'commander', 'player', 0, 0, { hp: 8 });
    state.units.push(playerCmd, weakEnemy, enemyCmd);

    const { state: next, events } = processTurnStart(state);

    // Income: Citadel(150g, 10m) + Shrine(25m) + WarFortress(100g) => +250g, mana capped at 150
    expect(next.gold.player).toBe(350);
    expect(next.mana.player).toBe(MAX_MANA);
    // Player commander on citadel heals +3 HP (8 -> 11)
    expect(next.units.find((u) => u.id === 'pcmd')?.hp).toBe(11);
    // Watchtower killed 3 HP swordsman
    expect(next.units.find((u) => u.id === 'e1')).toBeUndefined();
    // War Fortress hit 2 HP enemy commander -> floored at 1 HP, winner stays null
    expect(next.units.find((u) => u.id === 'ecmd')?.hp).toBe(1);
    expect(next.winner).toBeNull();
    // Stone Wall with turnsRemaining 1 expired
    expect(next.structures.find((s) => s.id === 'sw1')).toBeUndefined();
    expect(events.some((e) => e.type === 'structure_expired')).toBe(true);
  });
});
