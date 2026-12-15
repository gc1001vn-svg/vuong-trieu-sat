import { describe, it, expect } from 'vitest';
import { executeAttack, previewCombat } from '../../src/engine/combat';
import { makeBlankBattle, makeStructure, makeTile, makeUnit } from './testHelpers';

describe('Combat & Counterattack Engine', () => {
  it('computes deterministic damage with weapon triangle, Mage pierce, and 75% counterattack', () => {
    const state = makeBlankBattle(8, 8);
    const spear = makeUnit('p1', 'spearman', 'player', 2, 2); // ATK 5, x1.45 vs cav = 7.25
    const cav = makeUnit('e1', 'cavalry', 'enemy', 3, 2); // DEF 3 -> effDef = 0.24 => round(7.25 * 0.76) = 6
    state.units.push(spear, cav);

    const preview = previewCombat(state, 'p1', { col: 3, row: 2 });
    expect(preview.attackerDamage).toBe(6);
    expect(preview.matchupLabel).toBe('advantage');
    expect(preview.canCounter).toBe(true);
    expect(preview.counterDamage).toBeGreaterThanOrEqual(1);
    expect(preview.counterDamage).toBeLessThan(preview.attackerDamage);

    // Mage ignores 50% target DEF and 50% terrain DEF
    state.tiles[2][5] = makeTile(5, 2, 'mountain', 'neutral'); // +35% def
    const mage = makeUnit('p2', 'mage', 'player', 4, 2);
    const swordOnMtn = makeUnit('e2', 'swordsman', 'enemy', 5, 2);
    state.units.push(mage, swordOnMtn);
    const magePreview = previewCombat(state, 'p2', { col: 5, row: 2 });
    // effDef = 3*0.5*0.08 + 0.35*0.5 = 0.12 + 0.175 = 0.295 -> round(7 * 0.705) = 5
    expect(magePreview.attackerDamage).toBe(5);
  });

  it('Review Focus #2: attacking a tile with unit + barricade hits unit first with barricade DEF, while empty barricade takes damage directly', () => {
    const state = makeBlankBattle(8, 8);
    state.armory.enemy.infantry = 3; // +10% extra DEF on Barricade => +25% total barricade DEF
    state.structures.push(makeStructure('b1', 'barricade', 'enemy', 3, 2));
    const defender = makeUnit('e1', 'swordsman', 'enemy', 3, 2);
    const attacker = makeUnit('p1', 'swordsman', 'player', 2, 2);
    state.units.push(attacker, defender);

    const previewWithUnit = previewCombat(state, 'p1', { col: 3, row: 2 });
    expect(previewWithUnit.targetType).toBe('unit');
    expect(previewWithUnit.targetUnitId).toBe('e1');
    expect(previewWithUnit.terrainDefPct).toBe(25); // 15% barricade + 10% infantry tier 3

    // Remove defender -> attacking same tile now hits the Barricade directly
    state.units = [attacker];
    const previewEmptyBarricade = previewCombat(state, 'p1', { col: 3, row: 2 });
    expect(previewEmptyBarricade.targetType).toBe('structure');
    expect(previewEmptyBarricade.targetStructureId).toBe('b1');
    expect(previewEmptyBarricade.canCounter).toBe(false);

    // Catapult deals +50% damage vs field structures
    const cat = makeUnit('cat1', 'catapult', 'player', 0, 2);
    state.units.push(cat);
    const catPreview = previewCombat(state, 'cat1', { col: 3, row: 2 });
    expect(catPreview.attackerDamage).toBeGreaterThan(previewEmptyBarricade.attackerDamage * 2);
  });

  it('promotes unit at 100 XP with +2 HP heal and wins immediately on direct Enemy Commander kill', () => {
    const state = makeBlankBattle(8, 8);
    const hero = makeUnit('p1', 'swordsman', 'player', 2, 2, { hp: 7, xp: 60 });
    const enemyCmd = makeUnit('ecmd', 'commander', 'enemy', 3, 2, { hp: 2 });
    state.units.push(hero, enemyCmd);

    const result = executeAttack(state, 'p1', { col: 3, row: 2 });
    expect(result.killedUnit).toBe(true);
    expect(result.promoted).toBe(true); // 60 + 20 + 45 = 125 >= 100
    const updatedHero = result.state.units.find((u) => u.id === 'p1')!;
    expect(updatedHero.rank).toBe(1);
    expect(updatedHero.hp).toBe(9); // healed +2 on promotion
    expect(result.state.winner).toBe('player');
    expect(result.state.winReason).toBe('commander_defeated');
  });

  it('allows Watchtower counterattack at range 2-3 (flat 2 DMG) and no counter at range 1', () => {
    const state = makeBlankBattle(8, 8);
    state.structures.push(makeStructure('wt1', 'watchtower', 'enemy', 4, 2));
    const archer = makeUnit('a1', 'archer', 'player', 2, 2); // dist 2
    const sword = makeUnit('s1', 'swordsman', 'player', 3, 2); // dist 1
    state.units.push(archer, sword);

    expect(previewCombat(state, 'a1', { col: 4, row: 2 }).counterDamage).toBe(2);
    expect(previewCombat(state, 's1', { col: 4, row: 2 }).counterDamage).toBe(0);

    // Attacker dying from Watchtower counterattack increments losses and clears capturingUnitId
    state.tiles[2][2] = makeTile(2, 2, 'village', 'enemy');
    state.tiles[2][2].capturePoints = 10;
    state.tiles[2][2].capturingUnitId = 'a2';
    state.units.push(makeUnit('a2', 'archer', 'player', 2, 2, { hp: 2 }));
    const killedRes = executeAttack(state, 'a2', { col: 4, row: 2 });
    expect(killedRes.state.playerLosses).toBe(1);
    expect(killedRes.state.tiles[2][2].capturingUnitId).toBeNull();
    expect(killedRes.state.tiles[2][2].capturePoints).toBe(20);
  });
});
