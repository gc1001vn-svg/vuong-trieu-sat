# Vương Triều Sắt — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build **Vương Triều Sắt**, an offline-first iPhone portrait PWA medieval tactical strategy game featuring Isometric 2.5D 3D-miniature War-Table art (Style 3), 2 resources (Gold + Mana), live map construction & upgrades, Morale/Supply, 5 Battlefield Spells, 7 unit classes, 10 handcrafted Campaign missions, symmetric Skirmish mode, meta-progression, and a single-file offline HTML fallback.

**Architecture:** Clean separation between a zero-DOM pure TypeScript engine (`src/engine/` — fully unit-tested with Vitest), a pre-rendered WebP 3D miniature sprite pipeline + Isometric 2.5D depth-sorted Canvas renderer (`src/render/`), Web Audio procedural SFX (`src/audio/`), versioned `localStorage` auto-save with Base64 export/import (`src/storage/`), and a portrait-first iPhone dark-bronze/gold DOM HUD (`src/ui/`). Bundled with Vite (`base: './'`) into a precached Service Worker PWA (`dist/`) plus a self-contained single HTML build (`dist-single/vuong-trieu-sat-offline.html`).

**Tech Stack:** TypeScript, Vite 6, Vitest, HTML5 Canvas 2D (Isometric 2.5D), Web Audio API, Service Worker (Cache-First precache), Python 3 + Pillow (offline sprite normalization & contact-sheet QA).

**Spec:** [2026-12-14-vuong-trieu-sat-design.md](file:///home/antigravity/vuong-trieu-sat/docs/superpowers/specs/2026-12-14-vuong-trieu-sat-design.md)

## Global Constraints
- **100% Vietnamese UI copy** — natural, concise mobile Vietnamese; zero English labels in gameplay UI.
- **100% Offline** — zero external CDN requests (no external fonts, images, or audio); all WebP/PNG sprites bundled locally and precached by `sw.js`.
- **Relative PWA paths (`base: './'`)** — `manifest.webmanifest` (`start_url: "./"`, `scope: "./"`) and `sw.js` work cleanly on GitHub Pages subpaths as well as root domains.
- **Greenfield `localStorage` schema `v1`** — auto-save after every player action + Base64 export/import backup.
- **iPhone Portrait-First (`375–430pt`)** — `env(safe-area-inset-top/bottom)`, all touch targets `>= 44px`, `touch-action: none` on canvas, `reduceShake` accessibility toggle.
- **Deterministic combat math** — exact formulas from Spec §5.1–§5.7; indirect damage (Watchtower, War Fortress, Meteor, Royal Arrow Storm) **cannot kill a Commander** (1-HP floor).
- **Project-local skills reference:** Consult `.agents/skills/create-game-assets/`, `game-ai/`, `game-feel/`, `game-ui-ux/`, and `pwa-development/` during their respective tasks.

## Review Focus
1. **Isometric diamond hit-testing with elevation offsets:** Tapping an elevated Hill/Mountain tile or zoomed/panned map on iPhone `390×844` must select the exact visual tile under the finger without off-by-one drift. → *Pinned in Task 8 (`tests/render/isoMath.test.ts`).*
2. **Friendly unit standing on a Barricade when attacked or hit by Meteor:** Direct enemy attack must hit the defending unit first (applying Barricade `+15%/+25% DEF`), while attacking an empty Barricade damages the Barricade, and Meteor damages both (with Commander 1-HP floor). → *Pinned in Task 3 (`tests/engine/combat.test.ts` & `tests/engine/spells.test.ts`).*
3. **6-structure cap & Dismantle without soft-lock:** `barricade + watchtower + field_forge` cap at 6 per faction, `stone_wall` does NOT count toward the cap and expires after 3 turns, and dismantling an empty own structure immediately restores build capacity. → *Pinned in Task 2 (`tests/engine/construction.test.ts`).*
4. **Royal Guard (`Đội Cận Vệ`) protection on defeat & old-mission replay:** Losing/retrying a mission or replaying an already-cleared earlier mission to farm Medals must NEVER wipe or downgrade the player's current Campaign Royal Guard roster. → *Pinned in Task 4 (`tests/engine/battle.test.ts`).*
5. **Corrupted or tampered Base64 save import & Safari mid-battle reload:** Invalid Base64/JSON import must fail cleanly without corrupting active `localStorage`, and reloading mid-battle must restore exact unit positions, structures, cooldowns, Mana, Morale, and turn phase. → *Pinned in Task 6 (`tests/storage/saveManager.test.ts`).*

---

### Task 1: Project Scaffolding, Build Configs & Core Engine Types/Constants

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vite.single.config.ts`, `index.html`, `.gitignore`
- Create: `src/engine/types.ts`, `src/engine/constants.ts`
- Test: `tests/engine/constants.test.ts`

**Interfaces:**
- Consumes: none (foundation task).
- Produces:
  - `src/engine/types.ts`: `Faction`, `TileType`, `StructureType`, `UnitType`, `SpellId`, `CommanderSkillId`, `Difficulty`, `SkirmishBiome`, `ArmoryBranch`, `ArmoryState`, `Coord`, `TileState`, `StructureState`, `UnitState`, `BattleState`, `VeteranRecord`, `CampaignProgress`, `UserSettings`, `SaveData`, `CombatPreview`, `TurnStartEvent`, `AiAction`.
  - `src/engine/constants.ts`: `TERRAIN_CONFIG`, `UNIT_CONFIG`, `STRUCTURE_CONFIG`, `SPELL_CONFIG`, `COMMANDER_SKILL_CONFIG`, `ARMORY_CONFIG`, `COMMANDER_XP_THRESHOLDS`, `MAX_MANA = 150`, `MAX_FIELD_STRUCTURES = 6`, `getMatchupMultiplier(attacker: UnitType, defender: UnitType): number`.

- [ ] **Step 1: Scaffold Vite + TypeScript + Vitest workspace & `.gitignore`**
  Initialize `package.json` (`vite`, `typescript`, `vitest`, `vite-plugin-singlefile`), `tsconfig.json` (strict mode), `vite.config.ts` (`base: './'`, `outDir: 'dist'`), `vite.single.config.ts` (`vite-plugin-singlefile`, `outDir: 'dist-single'`), `index.html` (with iOS PWA meta tags `viewport-fit=cover`, `apple-mobile-web-app-capable`), and `.gitignore` (`node_modules`, `dist`, `dist-single`, `.tools`). Run `npm install`.

- [ ] **Step 2: Write the failing test in `tests/engine/constants.test.ts`**
  ```ts
  import { describe, it, expect } from 'vitest';
  import {
    UNIT_CONFIG, TERRAIN_CONFIG, STRUCTURE_CONFIG, SPELL_CONFIG,
    ARMORY_CONFIG, COMMANDER_XP_THRESHOLDS, getMatchupMultiplier,
  } from '../../src/engine/constants';

  describe('Core Spec Constants', () => {
    it('defines all 7 unit classes with exact spec base stats', () => {
      expect(Object.keys(UNIT_CONFIG)).toHaveLength(7);
      expect(UNIT_CONFIG.commander).toMatchObject({ cost: 0, hp: 12, atk: 7, def: 4, move: 4, minRange: 1, maxRange: 1, canCapture: true });
      expect(UNIT_CONFIG.swordsman).toMatchObject({ cost: 150, hp: 10, atk: 5, def: 3, move: 3, canCapture: true });
      expect(UNIT_CONFIG.catapult).toMatchObject({ cost: 500, atk: 9, minRange: 2, maxRange: 4, canMoveAndAttack: false, canCounter: false });
    });

    it('matches exact weapon triangle and counter multipliers', () => {
      expect(getMatchupMultiplier('swordsman', 'spearman')).toBe(1.35);
      expect(getMatchupMultiplier('spearman', 'swordsman')).toBe(0.80);
      expect(getMatchupMultiplier('spearman', 'cavalry')).toBe(1.45);
      expect(getMatchupMultiplier('cavalry', 'spearman')).toBe(0.70);
      expect(getMatchupMultiplier('cavalry', 'archer')).toBe(1.30);
      expect(getMatchupMultiplier('cavalry', 'swordsman')).toBe(1.20);
      expect(getMatchupMultiplier('archer', 'swordsman')).toBe(1.15);
    });

    it('defines all 13 tile types, 5 spells, 5 armory branches (30/70/130) and 9 XP thresholds', () => {
      expect(Object.keys(TERRAIN_CONFIG)).toHaveLength(13);
      expect(TERRAIN_CONFIG.citadel.capturePoints).toBe(30);
      expect(TERRAIN_CONFIG.crystal_shrine.manaIncome).toBe(25);
      expect(Object.keys(SPELL_CONFIG)).toHaveLength(5);
      expect(Object.keys(STRUCTURE_CONFIG)).toHaveLength(4);
      expect(Object.keys(ARMORY_CONFIG)).toHaveLength(5);
      expect(ARMORY_CONFIG.infantry.costs).toEqual([30, 70, 130]);
      expect(COMMANDER_XP_THRESHOLDS).toEqual([100, 220, 360, 520, 700, 900, 1120, 1360, 1620]);
    });
  });
  ```

- [ ] **Step 3: Run test to verify it fails**
  Run: `npx vitest run tests/engine/constants.test.ts`
  Expected: FAIL (modules not found).

- [ ] **Step 4: Implement `src/engine/types.ts` and `src/engine/constants.ts`**
  Define all pure data structures and exact numeric constants copied verbatim from Spec §5.2–§5.7 (with Vietnamese display names and tooltips for every terrain, unit, structure, spell, skill, and armory tier).

- [ ] **Step 5: Run tests and commit**
  Run: `npx vitest run tests/engine/constants.test.ts`
  Expected: PASS. Commit: `feat: scaffold Vite PWA workspace and core engine types/constants`.

---

### Task 2: Pathfinding, Reachability, Capture & Live Map Construction Engine

**Files:**
- Create: `src/engine/pathfinding.ts`, `src/engine/construction.ts`
- Test: `tests/engine/pathfinding.test.ts`, `tests/engine/construction.test.ts`

**Interfaces:**
- Consumes: `src/engine/types.ts`, `src/engine/constants.ts`.
- Produces:
  - `src/engine/pathfinding.ts`: `getMoveCost(tile, unit, armory): number`, `getReachableTiles(state: BattleState, unitId: string): Map<string, number>`, `findShortestPath(state: BattleState, unitId: string, dest: Coord): Coord[] | null`, `getAttackableCoords(state: BattleState, unit: UnitState, fromPos?: Coord): Coord[]`, `manhattan(a: Coord, b: Coord): number`, `coordKey(c: Coord): string`.
  - `src/engine/construction.ts`: `getBuildableOptions(state: BattleState, unitId: string): BuildOption[]`, `executeBuild(state: BattleState, unitId: string, option: BuildAction): BattleState`, `canCaptureTile(state: BattleState, unitId: string): boolean`, `executeCapture(state: BattleState, unitId: string): { state: BattleState; captured: boolean; remainingCp: number }`, `executeDismantle(state: BattleState, coord: Coord): BattleState`, `countFieldStructures(state: BattleState, faction: Faction): number`.

- [ ] **Step 1: Write failing tests in `tests/engine/pathfinding.test.ts` and `tests/engine/construction.test.ts`**
  Test assertions:
  - Cavalry forest cost is `3` at Armory Cavalry tier 0 and `2` at tier `>= 2`; Cavalry cannot enter Mountain or River.
  - Enemy units block their own tile only (no ZoC halting on adjacent tiles).
  - Friendly units can pass through AND stop on a friendly `barricade`, while enemy units are blocked by `barricade`, `watchtower`, `field_forge`, and `stone_wall`; neither side can enter `watchtower`, `field_forge`, or `stone_wall`.
  - Capture reduces CP by `unit.hp + (armory.infantry >= 2 ? 2 : 0)`; leaving resets CP to original 20/30; capturing enemy Citadel sets `winner`.
  - Building `barricade` (80g, 64g with Armory Infantry tier 2), `watchtower` (160g), `field_forge` (200g), `wood_bridge` (120g converting River→Bridge), upgrading `village → fortified_village` (180g) and `barracks → war_fortress` (240g + 30 Mana).
  - **Review Focus #3:** Enforces `MAX_FIELD_STRUCTURES = 6` (`barricade + watchtower + field_forge`), `stone_wall` does NOT count toward the 6 cap, and `executeDismantle` on an empty own structure reduces count to 5 and allows building again.

- [ ] **Step 2: Run tests to verify failure**
  Run: `npx vitest run tests/engine/pathfinding.test.ts tests/engine/construction.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/engine/pathfinding.ts` and `src/engine/construction.ts`**
  Dijkstra for weighted move reachability + A* for shortest animated path; pure state-transition functions for build, upgrade, capture, and dismantle.

- [ ] **Step 4: Run tests and commit**
  Run: `npx vitest run tests/engine/pathfinding.test.ts tests/engine/construction.test.ts`
  Expected: PASS. Commit: `feat: add weighted pathfinding, capture, and live map construction`.

---

### Task 3: Combat, Counterattack, Morale/Supply & Battlefield Spells Engine

**Files:**
- Create: `src/engine/morale.ts`, `src/engine/combat.ts`, `src/engine/spells.ts`
- Test: `tests/engine/morale.test.ts`, `tests/engine/combat.test.ts`, `tests/engine/spells.test.ts`

**Interfaces:**
- Consumes: `src/engine/types.ts`, `src/engine/constants.ts`, `src/engine/pathfinding.ts`.
- Produces:
  - `src/engine/morale.ts`: `getMoraleModifiers(morale: number): { atkMult: number; defBonus: number; tier: 'high' | 'normal' | 'panic' }`, `applyMoraleDelta(unit: UnitState, delta: number): UnitState`, `isEncircled(state: BattleState, unit: UnitState): boolean`, `isInSupply(state: BattleState, unit: UnitState): boolean`, `processTurnStart(state: BattleState): { state: BattleState; events: TurnStartEvent[] }`.
  - `src/engine/combat.ts`: `previewCombat(state: BattleState, attackerId: string, targetCoord: Coord, attackerPos?: Coord): CombatPreview`, `executeAttack(state: BattleState, attackerId: string, targetCoord: Coord): { state: BattleState; preview: CombatPreview; killedUnit: boolean; destroyedStructure: boolean; promoted: boolean }`.
  - `src/engine/spells.ts`: `getSpellCost(spellId: SpellId, armory: ArmoryState): number`, `getValidSpellTargets(state: BattleState, spellId: SpellId, faction: Faction): Coord[]`, `castSpell(state: BattleState, spellId: SpellId, target: Coord): { state: BattleState; affectedCoords: Coord[] }`, `castCommanderSkill(state: BattleState, skillId: CommanderSkillId, target?: Coord): { state: BattleState; affectedCoords: Coord[] }`.

- [ ] **Step 1: Write failing tests in `tests/engine/morale.test.ts`, `tests/engine/combat.test.ts`, `tests/engine/spells.test.ts`**
  Test assertions:
  - Exact combat formula: `hpFactor`, matchup multipliers, Mage 50% DEF & terrain pierce, Catapult `×1.50` vs field structures & cannot attack after moving & never counters, Archer no counter at range 1, 75% counterattack based on surviving HP, Flanking `+10%`, Commander aura `+10%/+15%`, Hill bonus `+15%/+25%`, Field Forge aura `+15% ATK/+15% DEF` within radius 2, Veterancy `100 XP → ★ (+2 HP)` / `250 XP → ★★ (+3 HP)`.
  - **Review Focus #2:** Enemy attacking a tile with BOTH a friendly unit and a `barricade` hits the defending unit first with Barricade DEF (`+15%`, or `+25%` at Armory Infantry tier 3); attacking an empty `barricade` damages the Barricade; `meteor_rain` hits BOTH unit and Barricade on the same tile.
  - Morale tiers (`>=85` high, `40-84` normal, `<40` panic), encirclement (`-15`), out-of-supply (`>5` Manhattan tiles from own buildings & not near Commander/Forge: `-6`), kill/capture ripples (`+15` self, `+8` adjacent allies, `-12` adjacent enemies).
  - `processTurnStart`: Gold + Mana income capped at `150`, building/Forge healing, Watchtower auto-fire (`3 DMG`, range `2–3`), War Fortress auto-fire (`3 DMG`, range `1–2`), `stone_wall` 3-turn expiration, and **1-HP Commander floor** for all indirect damage (Watchtower, War Fortress, `meteor_rain`, `royal_arrow_storm`).
  - All 5 spells enforce 1-spell/turn limit, exact Mana costs (minus 10 at Armory Magic tier 2), and `stone_wall` rejects Rivers, Mountains, occupied tiles, and captureable buildings.

- [ ] **Step 2: Run tests to verify failure**
  Run: `npx vitest run tests/engine/morale.test.ts tests/engine/combat.test.ts tests/engine/spells.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/engine/morale.ts`, `src/engine/combat.ts`, and `src/engine/spells.ts`**
  Implement exact spec formulas as pure immutable transitions returning rich event metadata for Canvas VFX and audio playback.

- [ ] **Step 4: Run tests and commit**
  Run: `npx vitest run tests/engine/morale.test.ts tests/engine/combat.test.ts tests/engine/spells.test.ts`
  Expected: PASS. Commit: `feat: implement combat, morale/supply, turn-start auto-fire, and spells engine`.

---

### Task 4: 10 Campaign Missions, Symmetric Skirmish Generator & Battle Orchestrator

**Files:**
- Create: `src/engine/maps/campaignMaps.ts`, `src/engine/maps/skirmishGenerator.ts`, `src/engine/battle.ts`
- Test: `tests/engine/maps.test.ts`, `tests/engine/battle.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3 (`types.ts`, `constants.ts`, `pathfinding.ts`, `construction.ts`, `morale.ts`, `combat.ts`, `spells.ts`).
- Produces:
  - `src/engine/maps/campaignMaps.ts`: `CAMPAIGN_MISSIONS: CampaignMissionDef[]` (10 missions), `getMissionUnlocks(missionIndex: number): MissionUnlockConfig`.
  - `src/engine/maps/skirmishGenerator.ts`: `generateSkirmishMap(size: 8 | 10 | 12, biome: SkirmishBiome, seed: number): GeneratedMap`.
  - `src/engine/battle.ts`: `createCampaignBattle(missionIndex: number, progress: CampaignProgress): BattleState`, `createSkirmishBattle(config: SkirmishConfig, progress: CampaignProgress): BattleState`, `moveUnit(state: BattleState, unitId: string, dest: Coord): BattleState`, `undoLastMove(state: BattleState): BattleState`, `waitUnit(state: BattleState, unitId: string): BattleState`, `recruitUnit(state: BattleState, tileCoord: Coord, unitType: UnitType): BattleState`, `endTurn(state: BattleState): { state: BattleState; events: TurnStartEvent[] }`, `resolveBattleOutcome(state: BattleState, progress: CampaignProgress): { updatedProgress: CampaignProgress; rewardSummary: BattleRewardSummary }`.

- [ ] **Step 1: Write failing tests in `tests/engine/maps.test.ts` and `tests/engine/battle.test.ts`**
  Test assertions:
  - All 10 Campaign missions exist with exact dimensions (`8×8` through `12×12`), each has exactly 1 Player Citadel, 1 Enemy Citadel, 1 Player Commander, 1 Enemy Commander, ≥1 Crystal Shrine, and passes BFS walkability check connecting both Citadels and all Villages/Shrines.
  - `generateSkirmishMap` produces 180° point-symmetric maps across all 3 sizes (`8, 10, 12`) and all 4 biomes (`plains`, `mountain`, `river`, `mixed`), passing BFS connectivity across 20 seeds.
  - Recruiting on a `war_fortress` spawns a unit with `40 XP` and `85 Morale`; new units start acted (`acted: true`); `undoLastMove` reverts position cleanly before attack/capture/build.
  - Skirmish AI upgrade scaling: Easy `0%`, Medium `50%` (floored), Hard `100%` of player Armory levels.
  - **Review Focus #4:** Royal Guard (`Đội Cận Vệ`) replaces up to 3 starting slots on Mission 2+; losing/retrying preserves pre-battle Royal Guards; replaying an already-cleared earlier mission awards replay Medals (`30–60`) WITHOUT overwriting the current Campaign Royal Guard roster; clearing the frontier mission updates Royal Guards to the top 3 surviving non-Commander units by XP.

- [ ] **Step 2: Run tests to verify failure**
  Run: `npx vitest run tests/engine/maps.test.ts tests/engine/battle.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `campaignMaps.ts`, `skirmishGenerator.ts`, and `battle.ts`**
  Author all 10 distinct tactical Campaign maps (concise 2-line Vietnamese briefings, strategic bridges/hills/shrines/barracks, progressive AI Layer-3 unlock flags), seeded symmetric Skirmish generator with BFS repair fallback, and the complete pure `BattleState` reducer/orchestrator.

- [ ] **Step 4: Run tests and commit**
  Run: `npx vitest run tests/engine/maps.test.ts tests/engine/battle.test.ts`
  Expected: PASS. Commit: `feat: add 10 campaign maps, symmetric skirmish generator, and battle orchestrator`.

---

### Task 5: Layer-3 Aware Tactical Utility AI

**Files:**
- Create: `src/engine/ai.ts`
- Test: `tests/engine/ai.test.ts`

**Interfaces:**
- Consumes: Tasks 1–4 (`types.ts`, `constants.ts`, `pathfinding.ts`, `construction.ts`, `combat.ts`, `spells.ts`, `battle.ts`).
- Produces:
  - `src/engine/ai.ts`: `planNextAiAction(state: BattleState): AiAction | null` (step-by-step action planner so UI can animate each AI move/build/spell/attack cleanly at 1×/2× speed!), `executeAiAction(state: BattleState, action: AiAction): { state: BattleState; log: string }`, `runFullAiTurn(state: BattleState): { state: BattleState; actions: AiAction[] }`.

- [ ] **Step 1: Write failing tests in `tests/engine/ai.test.ts`**
  Test assertions:
  - AI casts `meteor_rain` when ≥2 player units/structures are clustered in a 3×3 zone and AI has ≥70 Mana (when unlocked).
  - AI purchases `spearman` preferentially when player army is heavily `cavalry`, and avoids recruiting if Citadel is under immediate threat when blocking tile is needed.
  - AI prioritizes capturing adjacent undefended Crystal Shrines / Villages / Player Citadel over aimless wandering, builds `barricade`/`watchtower` when permitted and gold allows, and retreats its Commander toward healing buildings when Commander HP `< 50%`.
  - 20-turn AI-vs-AI simulation on Campaign Mission 5 and `10×10` Hard Skirmish completes with zero exceptions, zero infinite loops, and average turn planning time `< 180ms`.

- [ ] **Step 2: Run test to verify failure**
  Run: `npx vitest run tests/engine/ai.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/engine/ai.ts`**
  Follow `.agents/skills/game-ai/SKILL.md` (clean perceive → utility-score → path → single-action emission): Phase 1 Spells & Commander Skills, Phase 2 Recruit & Upgrade, Phase 3 Unit utility evaluation (lethal/citadel capture, Commander safety threat-map, favorable damage trades, structure targeting, strategic Barricade/Watchtower/Forge placement, Morale clustering).

- [ ] **Step 4: Run tests and commit**
  Run: `npx vitest run tests/engine/ai.test.ts`
  Expected: PASS. Commit: `feat: implement Layer-3 tactical Utility AI with step-by-step playback`.

---

### Task 6: Offline Storage, Auto-Save & Base64 Backup

**Files:**
- Create: `src/storage/saveManager.ts`
- Test: `tests/storage/saveManager.test.ts`

**Interfaces:**
- Consumes: `src/engine/types.ts`, `src/engine/constants.ts`.
- Produces:
  - `src/storage/saveManager.ts`: `STORAGE_KEY = 'vts_save_v1'`, `createDefaultSaveData(): SaveData`, `loadSaveData(storage?: Storage): SaveData`, `persistSaveData(data: SaveData, storage?: Storage): void`, `saveActiveBattle(battle: BattleState | null, storage?: Storage): void`, `purchaseArmoryUpgrade(data: SaveData, branch: ArmoryBranch): { ok: boolean; data: SaveData }`, `exportSaveCode(data: SaveData): string`, `importSaveCode(code: string): { ok: true; data: SaveData } | { ok: false; error: string }`.

- [ ] **Step 1: Write failing tests in `tests/storage/saveManager.test.ts`**
  Test assertions:
  - `loadSaveData` returns clean defaults when storage is empty or corrupted JSON.
  - Roundtrip `persistSaveData` + `loadSaveData` preserves full mid-battle `activeBattle` (units, HP, XP, Morale, structures, Mana, Gold, turn number, spellUsedThisTurn) and meta-progression.
  - `purchaseArmoryUpgrade` deducts exact `30 / 70 / 130` Medals, blocks insufficient Medals or max tier 3.
  - **Review Focus #5:** `exportSaveCode` → `importSaveCode` roundtrip succeeds; malformed Base64, wrong schema version, or missing required fields return `{ ok: false, error }` without throwing or mutating existing `localStorage`.

- [ ] **Step 2: Run test to verify failure**
  Run: `npx vitest run tests/storage/saveManager.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/storage/saveManager.ts`**
  UTF-8 safe Base64 encoding/decoding (handles Vietnamese mission/unit strings cleanly), runtime schema validator, atomic `localStorage` writes with try/catch quota guard.

- [ ] **Step 4: Run tests and commit**
  Run: `npx vitest run tests/storage/saveManager.test.ts`
  Expected: PASS. Commit: `feat: add versioned offline auto-save and Base64 backup manager`.

---

### Task 7: War-Table 3D Miniature Pre-Rendered Sprite Pipeline & Asset Pack

**Files:**
- Create: `scripts/process_sprites.py`, `public/assets/sprites/*.webp`, `public/assets/portraits/*.webp`, `public/icons/icon-180.png`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `src/render/spriteAtlas.ts`
- Test: `tests/render/spriteAtlas.test.ts`

**Interfaces:**
- Consumes: `src/engine/types.ts`, approved Style 3 reference (`style_c_3d_miniature_diorama_1797260878417.jpg`), `.agents/skills/create-game-assets/SKILL.md`.
- Produces:
  - `src/render/spriteAtlas.ts`: `SPRITE_MANIFEST: Record<SpriteKey, string>`, `SpriteAtlas` class (`loadAll(): Promise<void>`, `get(key: SpriteKey): HTMLImageElement | null`, `isReady(): boolean`).
  - Normalized transparent `160×160` WebP sprites for all 14 unit miniatures (7 classes × 2 factions), 18 isometric 3D terrain/building/field-structure assets, 2 Commander portraits (`256×256` WebP), and 3 iOS/PWA PNG icons (`180/192/512`).

- [ ] **Step 1: Generate cohesive Style-3 3D Miniature Sprite Sheets & Portraits**
  Use `generate_image` (referencing our approved Style 3 mockup to lock lighting, specular metallic shading, circular miniature bases, and isometric 3/4 view) in coherent grid sheets on clean solid chroma-key / white studio background:
  - Sheet 1: 7 Royal Blue unit miniatures (Commander on white warhorse, Swordsman, Spearman, Archer, Cavalry, Arcane Mage, Catapult) on blue-brass circular bases.
  - Sheet 2: 7 Crimson Iron unit miniatures (matching exact silhouettes in dark iron + crimson cloaks on red-iron circular bases).
  - Sheet 3: Core isometric 3D landmarks & terrain props (Pine Forest, Rocky Hill, Snow Mountain, Village, Fortified Village, Barracks, War Fortress, Blue Citadel, Red Citadel).
  - Sheet 4: Layer-3 structures & portraits (Glowing Blue Crystal Shrine, Wooden Barricade, Stone Watchtower, Field Forge with glowing embers, Summoned Stone Wall, Royal Commander portrait, Iron Emperor portrait, iOS App Icon crest).

- [ ] **Step 2: Write `scripts/process_sprites.py` & normalize + QA via Contact Sheet**
  Slice sheets accurately, perform edge-safe flood-fill background transparency removal (anti-halo alpha cleanup so no white fringes appear on grass!), bottom-center align every miniature/building, resize with Lanczos to crisp `160×160` WebP (quality 86, ~15–35KB each), generate iOS PNG icons (`180/192/512`), and render a labelled **Contact Sheet** PNG (`scratch/sprite_contact_sheet.png`) using `.agents/skills/create-game-assets/scripts/build_preview_sheet.py` (or integrated check). Visually inspect the Contact Sheet via `view_file` and fix/re-cut any misaligned or haloed sprite before proceeding!

- [ ] **Step 3: Write failing test in `tests/render/spriteAtlas.test.ts`**
  Verify every `UnitType × Faction`, every renderable `TileType`/`StructureType`, and both portraits exist in `SPRITE_MANIFEST` AND that every referenced file actually exists on disk under `public/` with total sprite directory size `< 3.5 MB`.

- [ ] **Step 4: Implement `src/render/spriteAtlas.ts`, run tests and commit**
  Run: `npx vitest run tests/render/spriteAtlas.test.ts`
  Expected: PASS. Commit: `feat: add normalized Style-3 3D miniature WebP sprite pack and SpriteAtlas`.

---

### Task 8: Isometric 2.5D War-Table Canvas Renderer, Touch Camera & VFX/Audio

**Files:**
- Create: `src/render/isoMath.ts`, `src/render/particles.ts`, `src/render/boardRenderer.ts`, `src/audio/sfx.ts`
- Test: `tests/render/isoMath.test.ts`

**Interfaces:**
- Consumes: `src/engine/types.ts`, `src/engine/constants.ts`, `src/render/spriteAtlas.ts`, `.agents/skills/game-feel/SKILL.md`.
- Produces:
  - `src/render/isoMath.ts`: `TILE_W = 88`, `TILE_H = 44`, `getTileElevation(tile: TileState): number`, `gridToIso(col, row, elev?): { x: number; y: number }`, `screenToGrid(sx, sy, camera, tiles, width, height): Coord | null`.
  - `src/render/boardRenderer.ts`: `BoardRenderer` class (`setState`, `setHighlights`, `triggerVfx`, `animateUnitPath`, `centerCamera`, `zoomBy`, `destroy`, event callbacks `onTileTap(coord)`).
  - `src/audio/sfx.ts`: `SfxPlayer` (`play(name: SfxType)`, `setEnabled(enabled: boolean)` — Web Audio procedural SFX unlocked on first iOS touch).

- [ ] **Step 1: Write failing tests in `tests/render/isoMath.test.ts`**
  Test assertions:
  - **Review Focus #1:** `gridToIso` → `screenToGrid` roundtrip returns the exact `(col, row)` for every tile on a `12×12` mixed-elevation board (including elevated Hills `+10px`, Mountains `+18px`, sunken Rivers `-4px`, arbitrary pan offsets, and zoom levels `0.65`, `1.0`, `1.6`), and clicks outside the diamond slab return `null`.

- [ ] **Step 2: Run test to verify failure**
  Run: `npx vitest run tests/render/isoMath.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `isoMath.ts`, `particles.ts`, `boardRenderer.ts`, and `sfx.ts`**
  - Render carved dark oak war-table background & sculpted earthen board thickness slab.
  - Depth-sort tiles `(col + row)` drawing beveled isometric diamond tiles (textured grass, stone cliffs for hills/mountains, animated shimmering translucent river with foam, arched stone bridges, glowing cyan/red tactical overlays, curved arrow path).
  - Draw 3D miniature sprites from `SpriteAtlas` with soft oval drop-shadows, high-morale golden base aura, panic indicator, jewel-like HP badges, ★/★★ stars, capture progress bar, faction flags, and dimmed filter for acted units.
  - Implement tiered VFX (`slash`, `arrow`, `fireball`, `boulder`, `meteor`, `frost`, `heal`, `build_dust`, `level_up`, floating damage/morale popups, trauma screen-shake disabled when `reduceShake: true`).
  - Implement smooth 1-finger drag pan + 2-finger pinch zoom + tap-vs-drag threshold (`10px`) for shaky bus/plane rides.

- [ ] **Step 4: Run tests and commit**
  Run: `npx vitest run tests/render/isoMath.test.ts`
  Expected: PASS. Commit: `feat: implement Isometric 2.5D War-Table renderer, VFX, and Web Audio SFX`.

---

### Task 9: Portrait-First iPhone UI, War-Table HUD & Game Screens

**Files:**
- Create: `src/styles/main.css`
- Create: `src/ui/screens/MainMenu.ts`, `src/ui/screens/CampaignScreen.ts`, `src/ui/screens/SkirmishScreen.ts`, `src/ui/screens/ArmoryScreen.ts`, `src/ui/screens/BattleScreen.ts`
- Create: `src/ui/components/CombatPreview.ts`, `src/ui/components/BuildDrawer.ts`, `src/ui/components/SpellDrawer.ts`, `src/ui/components/RecruitDrawer.ts`, `src/ui/components/Modals.ts`
- Create: `src/main.ts`

**Interfaces:**
- Consumes: All engine modules (Tasks 1–5), `saveManager.ts` (Task 6), `SpriteAtlas` + `BoardRenderer` + `SfxPlayer` (Tasks 7–8), `.agents/skills/game-ui-ux/SKILL.md`.
- Produces: Complete playable mobile-first application mounted to `#app` with stacked screens (Main Menu → Campaign / Skirmish / Armory / Battle + Quick Reference / Settings / Victory-Defeat overlays).

- [ ] **Step 1: Style dark bronze/slate/gold War-Table theme in `src/styles/main.css`**
  Implement `100dvh` full-bleed mobile viewport, `env(safe-area-inset-top/bottom)`, `≥44px` touch targets, embossed circular gold **Kết Thúc Lượt** button, sapphire Mana meter, Morale gauge, crisp Vietnamese typography using system iOS SF Pro / system-ui stack (zero external fonts).

- [ ] **Step 2: Build Meta Screens (`MainMenu`, `CampaignScreen`, `SkirmishScreen`, `ArmoryScreen`, `Modals`)**
  - `MainMenu`: Hero artwork banner, prominent **"Tiếp Tục Trận Đang Đánh"** when `activeBattle` exists, Chiến Dịch, Đánh Tự Do, Xưởng Rèn & Tướng, Cài Đặt / Hướng Dẫn.
  - `CampaignScreen`: 10 mission cards showing unlock status, stars, briefing, unlocks preview, and current **Đội Cận Vệ** badges.
  - `SkirmishScreen`: Size (`8×8`/`10×10`/`12×12`), Biome (4), Difficulty (`Dễ`/`Vừa`/`Khó`), random/custom seed, instant launch.
  - `ArmoryScreen`: Commander Level/XP bar + 3 Rage Skills + 5 upgradeable Armory branches (`30/70/130 Huy Hiệu`) with instant visual feedback.
  - `Modals`: Quick Counter Reference (`Kiếm > Thương > Kỵ > Cung`, Phép & Công trình), Settings (Sound toggle, Reduce Shake toggle, AI Speed 1×/2×, Base64 Save Export/Import, Reset Save with confirm).

- [ ] **Step 3: Build Interactive `BattleScreen` & Context Drawers**
  Wire `BoardRenderer` + `BattleState` + `planNextAiAction` animated loop + auto-save on every action:
  - Top HUD: Commander portrait + Turn # | `💰 Gold (+inc)` | `💎 Mana (+inc)` | AI Speed `1×/2×` | Sound | Menu/Guide.
  - Floating map controls: `+`, `-`, `🎯 Căn giữa`, `↩ Hoàn tác` (enabled only when undo snapshot available).
  - Bottom Dock: Selected Unit/Tile card (HP, ATK/DEF, Morale bar + status, terrain def) + Action buttons (**Tấn Công**, **Chiếm**, **Xây Dựng**, **Tháo Dỡ**, **Kỹ Năng Tướng**, **Chờ**), **🔮 Phép Chiến Trường** drawer, **Chiêu Mộ** drawer on empty owned Barracks/War Fortress/Citadel, **Combat Preview** confirmation card before striking, and embossed gold **Kết Thúc Lượt** button (gently warns/cycles if idle units remain).
  - Victory/Defeat modal displaying Medals earned, Stars, Commander XP progress, updated Royal Guard, and next mission / rematch / Armory buttons.

- [ ] **Step 4: Type-check & build check, then commit**
  Run: `npx tsc --noEmit && npm run build`
  Expected: Zero TypeScript errors and clean Vite build. Commit: `feat: build portrait iPhone War-Table HUD, drawers, and all game screens`.

---

### Task 10: Offline-First PWA Service Worker, Single-File HTML Build & Live Verification

**Files:**
- Create: `public/manifest.webmanifest`, `public/sw.js`, `scripts/generate-sw-precache.mjs`, `scripts/build-singlefile.mjs`
- Modify: `src/main.ts` (Service Worker registration + offline-ready indicator)
- Test: `tests/pwa/manifest.test.ts`

**Interfaces:**
- Consumes: Built `dist/` assets, `.agents/skills/pwa-development/SKILL.md`.
- Produces:
  - Production offline-first PWA in `dist/` with auto-generated precache manifest covering 100% of JS/CSS/WebP sprites/icons (`sw.js`).
  - Self-contained fallback single HTML file at `dist-single/vuong-trieu-sat-offline.html`.

- [ ] **Step 1: Write failing test in `tests/pwa/manifest.test.ts`**
  Verify `public/manifest.webmanifest` is valid JSON with Vietnamese `name`/`short_name`, `display: "standalone"`, relative `start_url: "./"`, `scope: "./"`, `orientation: "portrait"`, and valid 192 & 512 icon paths that exist in `public/icons/`.

- [ ] **Step 2: Implement PWA Manifest, Cache-First Service Worker, Precache Builder & Single-File Bundler**
  - `scripts/generate-sw-precache.mjs` runs post-build to inject the exact list of every file in `dist/` (JS, CSS, HTML, icons, every `.webp` sprite/portrait) and a content-hash cache version into `dist/sw.js`.
  - `scripts/build-singlefile.mjs` builds `dist-single/vuong-trieu-sat-offline.html` with all WebP sprites inlined as data URIs so it runs with zero external files.
  - Register `./sw.js` cleanly in `src/main.ts` (gracefully no-op when running from `file://` or `dist-single`).

- [ ] **Step 3: Run full test suite & both production builds**
  Run: `npx vitest run && npm run build:all`
  Expected: 100% unit tests PASS; `dist/` and `dist-single/vuong-trieu-sat-offline.html` both built cleanly; verify `dist/sw.js` precaches every sprite and asset.

- [ ] **Step 4: Live Interactive Browser Verification at iPhone `390×844` Viewport**
  Start local preview server (`npx vite preview --port 4173`) and dispatch the `browser` subagent at `390×844` mobile viewport to verify:
  - Main menu renders cleanly in Vietnamese with zero console errors / zero 404s.
  - Launch Campaign Mission 1: War-Table 3D Isometric board & miniatures render crisply, tap selects unit, move + build Barricade + cast Spell + attack with Combat Preview + End Turn triggers AI turn smoothly.
  - Reload page mid-battle → "Tiếp Tục Trận Đang Đánh" restores exact mid-battle state!
  - Open Armory & Skirmish screens → clean layout with zero overflow or clipped buttons.

- [ ] **Step 5: Final commit**
  Commit: `feat: finalize offline-first iOS PWA precaching and single-file HTML build`.
