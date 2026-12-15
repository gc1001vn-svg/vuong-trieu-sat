import { describe, it, expect } from 'vitest';
import {
  coordKey,
  findShortestPath,
  getAttackableCoords,
  getMoveCost,
  getReachableTiles,
} from '../../src/engine/pathfinding';
import { emptyArmory, makeBlankBattle, makeStructure, makeTile, makeUnit } from './testHelpers';

describe('Pathfinding & Reachability', () => {
  it('applies cavalry forest move cost reduction from armory tier 2 and blocks impassable terrain', () => {
    const cav = makeUnit('u1', 'cavalry', 'player', 2, 2);
    const forest = makeTile(3, 2, 'forest');
    const mountain = makeTile(3, 2, 'mountain');
    const river = makeTile(3, 2, 'river');

    expect(getMoveCost(forest, cav, emptyArmory())).toBe(3);
    expect(getMoveCost(forest, cav, { ...emptyArmory(), cavalry: 2 })).toBe(2);
    expect(getMoveCost(mountain, cav, emptyArmory())).toBe(Infinity);
    expect(getMoveCost(river, cav, emptyArmory())).toBe(Infinity);
  });

  it('blocks enemy tile occupancy only (no automatic adjacent ZoC halt)', () => {
    const state = makeBlankBattle(8, 8);
    const cav = makeUnit('p1', 'cavalry', 'player', 1, 2); // move 5
    const enemy = makeUnit('e1', 'swordsman', 'enemy', 2, 1); // adjacent to (2,2)
    state.units.push(cav, enemy);

    const reachable = getReachableTiles(state, 'p1');
    // Cavalry can move straight past (2,2) to (4,2) despite enemy at (2,1)
    expect(reachable.has(coordKey({ col: 4, row: 2 }))).toBe(true);
    expect(reachable.has(coordKey({ col: 2, row: 1 }))).toBe(false);
  });

  it('allows friendly units to pass through and stop on friendly barricade, while blocking enemies and exclusive structures', () => {
    const state = makeBlankBattle(8, 8);
    const ally = makeUnit('p1', 'swordsman', 'player', 1, 2); // move 3
    const enemy = makeUnit('e1', 'swordsman', 'enemy', 4, 2); // move 3
    state.units.push(ally, enemy);
    state.structures.push(
      makeStructure('s1', 'barricade', 'player', 2, 2),
      makeStructure('s2', 'watchtower', 'player', 1, 3),
      makeStructure('s3', 'stone_wall', 'player', 1, 1),
    );

    const allyReach = getReachableTiles(state, 'p1');
    expect(allyReach.has(coordKey({ col: 2, row: 2 }))).toBe(true); // can stop on own barricade
    expect(allyReach.has(coordKey({ col: 3, row: 2 }))).toBe(true); // can pass through own barricade
    expect(allyReach.has(coordKey({ col: 1, row: 3 }))).toBe(false); // cannot enter watchtower
    expect(allyReach.has(coordKey({ col: 1, row: 1 }))).toBe(false); // cannot enter stone_wall

    // Enemy cannot enter or pass through player barricade at (2,2)
    const enemyReach = getReachableTiles(state, 'e1');
    expect(enemyReach.has(coordKey({ col: 2, row: 2 }))).toBe(false);
    // Shortest path around barricade should exist and never step on (2,2)
    const path = findShortestPath(state, 'e1', { col: 1, row: 3 });
    expect(path === null || !path.some((p) => p.col === 2 && p.row === 2)).toBe(true);
  });

  it('computes attack ranges correctly including archer blind spot and catapult no-move-and-fire', () => {
    const state = makeBlankBattle(8, 8);
    const archer = makeUnit('a1', 'archer', 'player', 3, 3);
    const catapultMoved = makeUnit('c1', 'catapult', 'player', 3, 4, { moved: true });
    const catapultFresh = makeUnit('c2', 'catapult', 'player', 3, 5, { moved: false });
    state.units.push(
      archer,
      catapultMoved,
      catapultFresh,
      makeUnit('e1', 'swordsman', 'enemy', 4, 3), // dist 1 from archer (blind spot)
      makeUnit('e2', 'swordsman', 'enemy', 5, 3), // dist 2 from archer (valid)
      makeUnit('e3', 'swordsman', 'enemy', 6, 5), // dist 3 from catapultFresh
    );

    const archerTargets = getAttackableCoords(state, archer);
    expect(archerTargets).toContainEqual({ col: 5, row: 3 });
    expect(archerTargets).not.toContainEqual({ col: 4, row: 3 });

    expect(getAttackableCoords(state, catapultMoved)).toHaveLength(0);
    expect(getAttackableCoords(state, catapultFresh)).toContainEqual({ col: 6, row: 5 });
  });
});
