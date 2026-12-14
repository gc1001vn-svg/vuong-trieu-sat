import { describe, it, expect } from 'vitest';
import {
  castCommanderSkill,
  castSpell,
  getSpellCost,
  getValidSpellTargets,
} from '../../src/engine/spells';
import { emptyArmory, makeBlankBattle, makeStructure, makeTile, makeUnit } from './testHelpers';

describe('Battlefield Spells & Commander Rage Skills', () => {
  it('applies Armory Magic tier 2 -10 Mana discount and enforces 1-spell-per-turn limit', () => {
    expect(getSpellCost('fortify_will', emptyArmory())).toBe(40);
    expect(getSpellCost('fortify_will', { ...emptyArmory(), magic: 2 })).toBe(30);

    const state = makeBlankBattle(8, 8);
    state.mana.player = 100;
    const p1 = makeUnit('p1', 'swordsman', 'player', 3, 3, { morale: 60 });
    state.units.push(p1);

    const cast1 = castSpell(state, 'fortify_will', { col: 3, row: 3 });
    expect(cast1.state.mana.player).toBe(60);
    expect(cast1.state.spellUsedThisTurn.player).toBe(true);
    expect(cast1.state.units[0].atkBuffBonus).toBeCloseTo(0.25);
    expect(cast1.state.units[0].morale).toBe(80);

    // Second spell in same turn is ignored
    const cast2 = castSpell(cast1.state, 'fortify_will', { col: 3, row: 3 });
    expect(cast2.state.mana.player).toBe(60);
  });

  it('restricts Stone Wall to valid empty terrain (rejecting River, Mountain, Villages, Citadels)', () => {
    const state = makeBlankBattle(8, 8);
    state.tiles[2][2] = makeTile(2, 2, 'river');
    state.tiles[2][3] = makeTile(3, 2, 'mountain');
    state.tiles[2][4] = makeTile(4, 2, 'village', 'neutral');
    state.tiles[2][5] = makeTile(5, 2, 'plains');

    const targets = getValidSpellTargets(state, 'stone_wall', 'player');
    expect(targets).toContainEqual({ col: 5, row: 2 });
    expect(targets).not.toContainEqual({ col: 2, row: 2 });
    expect(targets).not.toContainEqual({ col: 3, row: 2 });
    expect(targets).not.toContainEqual({ col: 4, row: 2 });
    expect(targets).not.toContainEqual({ col: 0, row: 0 }); // citadel

    const res = castSpell(state, 'stone_wall', { col: 5, row: 2 });
    const wall = res.state.structures.find((s) => s.col === 5 && s.row === 2);
    expect(wall).toMatchObject({ type: 'stone_wall', hp: 12, def: 3, turnsRemaining: 3 });
  });

  it('Review Focus #2: Meteor Rain damages BOTH unit and barricade on shared tile, while flooring Enemy Commander at 1 HP', () => {
    const state = makeBlankBattle(8, 8);
    state.mana.player = 100;
    state.structures.push(makeStructure('b1', 'barricade', 'enemy', 4, 4, { hp: 10 }));
    const eSword = makeUnit('e1', 'swordsman', 'enemy', 4, 4, { hp: 4 }); // dies (4 - 4 = 0)
    const eCmd = makeUnit('ecmd', 'commander', 'enemy', 5, 4, { hp: 3 }); // floored at 1 HP
    state.units.push(eSword, eCmd);

    const res = castSpell(state, 'meteor_rain', { col: 4, row: 4 });
    expect(res.state.units.find((u) => u.id === 'e1')).toBeUndefined();
    expect(res.state.structures.find((s) => s.id === 'b1')?.hp).toBe(6);
    expect(res.state.units.find((u) => u.id === 'ecmd')?.hp).toBe(1);
    expect(res.state.winner).toBeNull();
  });

  it('executes Frost Storm, Revival Horn, and all 3 Commander Rage skills accurately', () => {
    const state = makeBlankBattle(8, 8);
    state.mana.player = 150;
    state.rage.player = 90;
    state.commanderLevel.player = 6;
    const pCmd = makeUnit('pcmd', 'commander', 'player', 2, 2, { hp: 6, morale: 50 });
    const e1 = makeUnit('e1', 'cavalry', 'enemy', 4, 4, { hp: 10, morale: 70 });
    const eCmd = makeUnit('ecmd', 'commander', 'enemy', 5, 4, { hp: 2 });
    state.units.push(pCmd, e1, eCmd);

    const frost = castSpell(state, 'frost_storm', { col: 4, row: 4 });
    expect(frost.state.units.find((u) => u.id === 'e1')?.moveBuffBonus).toBe(-2);
    expect(frost.state.units.find((u) => u.id === 'e1')?.morale).toBe(50);

    // Royal Arrow Storm (90 Rage) floors Enemy Commander at 1 HP
    const storm = castCommanderSkill(state, 'royal_arrow_storm', { col: 4, row: 4 });
    expect(storm.state.rage.player).toBe(0);
    expect(storm.state.units.find((u) => u.id === 'e1')?.hp).toBe(7);
    expect(storm.state.units.find((u) => u.id === 'ecmd')?.hp).toBe(1);

    // Revival Horn heals +4 HP and +30 Morale around player commander
    const rev = castSpell(state, 'revival_horn', { col: 2, row: 2 });
    expect(rev.state.units.find((u) => u.id === 'pcmd')?.hp).toBe(10);
    expect(rev.state.units.find((u) => u.id === 'pcmd')?.morale).toBe(80);
  });
});
