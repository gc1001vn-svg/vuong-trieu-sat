import {
  computeDangerZone,
  computeEnemyIntents,
  executeAiAction,
  planNextAiAction,
} from '../../engine/ai';
import {
  canRecruitOnTile,
  endTurn,
  moveUnit,
  recruitUnit,
  resolveBattleOutcome,
  undoLastMove,
  waitUnit,
} from '../../engine/battle';
import { executeAttack, previewCombat } from '../../engine/combat';
import { MAX_MANA, STRUCTURE_CONFIG, TERRAIN_CONFIG, UNIT_CONFIG } from '../../engine/constants';
import {
  canCaptureTile,
  executeBuild,
  executeCapture,
  executeDismantle,
  getBuildableOptions,
} from '../../engine/construction';
import { computeFactionIncome, countEnemyForts, getMoraleModifiers } from '../../engine/morale';
import {
  coordKey,
  findShortestPath,
  getAttackableCoords,
  getReachableTiles,
  getStructureAt,
  getUnitAt,
  manhattan,
} from '../../engine/pathfinding';
import { castCommanderSkill, castSpell, getValidSpellTargets } from '../../engine/spells';
import type {
  BattleRewardSummary,
  BattleState,
  BuildOption,
  CommanderSkillId,
  Coord,
  EnemyIntent,
  SaveData,
  SpellId,
  TurnStartEvent,
  UserSettings,
} from '../../engine/types';
import { SfxPlayer } from '../../audio/sfx';
import { BoardRenderer } from '../../render/dioramaRenderer';
import type { SpriteAtlas } from '../../render/spriteAtlas';
import { renderBuildDrawer } from '../components/BuildDrawer';
import { renderCombatPreviewModal } from '../components/CombatPreview';
import {
  renderCommanderSkillModal,
  renderOutcomeModal,
  renderQuickRefModal,
  renderSettingsModal,
} from '../components/Modals';
import { renderRecruitDrawer } from '../components/RecruitDrawer';
import { renderSpellDrawer } from '../components/SpellDrawer';
import { escapeHtml } from '../escapeHtml';

export interface BattleScreenController {
  element: HTMLElement;
  destroy: () => void;
}

type TargetMode =
  | { kind: 'none' }
  | { kind: 'build'; unitId: string; option: BuildOption }
  | { kind: 'spell'; spellId: SpellId; validKeys: Set<string> }
  | { kind: 'skill'; skillId: CommanderSkillId; validKeys: Set<string> };

export function mountBattleScreen(params: {
  initialBattle: BattleState;
  getSaveData: () => SaveData;
  onSaveBattle: (battle: BattleState | null) => void;
  onOutcomeResolved: (updatedSave: SaveData) => void;
  onUpdateSettings: (settings: UserSettings) => void;
  onImportSave: (data: SaveData) => void;
  onResetSave: () => void;
  onExitToMenu: () => void;
  onStartNextMission: (missionIndex: number) => void;
  onRematch: () => void;
  onGoArmory: () => void;
  atlas: SpriteAtlas;
  sfx: SfxPlayer;
}): BattleScreenController {
  let state: BattleState = structuredClone(params.initialBattle);
  let selectedCoord: Coord | null = null;
  let selectedUnitId: string | null = null;
  let targetMode: TargetMode = { kind: 'none' };
  let isBusyAnimating = false;
  let destroyed = false;
  let activeModal: HTMLElement | null = null;
  let outcomeShown = false;
  let showDangerZone = false;
  let cachedEnemyIntents: EnemyIntent[] =
    state.currentFaction === 'player' ? computeEnemyIntents(state) : [];

  const root = document.createElement('div');
  root.className = 'battle-screen';

  root.innerHTML = `
    <header class="battle-top-hud">
      <div class="hud-commander">
        <img class="hud-portrait" src="./assets/portraits/portrait_player.webp" alt="Tướng" />
        <div class="hud-turn-meta">
          <div class="hud-turn-num" id="hud-turn">Lượt 1</div>
          <div class="hud-faction" id="hud-faction">Lượt Quân Ta</div>
        </div>
      </div>
      <div class="hud-resources">
        <span class="res-chip" id="hud-gold">💰 0</span>
        <span class="res-chip mana" id="hud-mana">💎 0</span>
        <span class="res-chip rage" id="hud-rage">🔥 0</span>
      </div>
      <div class="hud-objective" id="hud-objective">🎯 Mục tiêu: Chiếm Thành Chính</div>
      <div class="hud-tools">
        <button type="button" class="hud-icon-btn" id="btn-ai-speed" aria-label="Tốc độ AI">1×</button>
        <button type="button" class="hud-icon-btn" id="btn-sound" aria-label="Âm thanh">🔊</button>
        <button type="button" class="hud-icon-btn" id="btn-battle-menu" aria-label="Menu">☰</button>
      </div>
    </header>

    <div class="canvas-wrap">
      <canvas id="war-canvas"></canvas>
      <div class="map-floating-controls">
        <button type="button" class="map-ctrl-btn" id="btn-zoom-in" aria-label="Phóng to">+</button>
        <button type="button" class="map-ctrl-btn" id="btn-zoom-out" aria-label="Thu nhỏ">−</button>
        <button type="button" class="map-ctrl-btn" id="btn-rotate" aria-label="Xoay góc nhìn">↻</button>
        <button type="button" class="map-ctrl-btn" id="btn-center" aria-label="Căn giữa">🎯</button>
        <button type="button" class="map-ctrl-btn" id="btn-danger-zone" aria-label="Vùng nguy hiểm">⚠️</button>
        <button type="button" class="map-ctrl-btn" id="btn-undo" aria-label="Hoàn tác" disabled>↩</button>
      </div>
      <div class="ai-banner" id="ai-banner" style="display:none;">Đế Chế Sắt đang điều quân...</div>
      <div class="target-mode-banner" id="target-banner" style="display:none;">
        <span id="target-banner-text"></span>
        <button type="button" class="btn-bronze" id="btn-cancel-target" style="min-height:44px;padding:4px 12px;font-size:13px;">Hủy</button>
      </div>
    </div>

    <footer class="battle-dock">
      <div class="dock-row">
        <div class="dock-info" id="dock-info"></div>
        <button type="button" class="end-turn-btn" id="btn-end-turn">Kết<br/>Lượt</button>
      </div>
      <div class="dock-actions" id="dock-actions"></div>
    </footer>
  `;

  const canvas = root.querySelector('#war-canvas') as HTMLCanvasElement;
  const renderer = new BoardRenderer(canvas, params.atlas);
  renderer.setReduceShake(params.getSaveData().settings.reduceShake);
  renderer.setState(state, true);

  const hudTurn = root.querySelector('#hud-turn') as HTMLElement;
  const hudFaction = root.querySelector('#hud-faction') as HTMLElement;
  const hudGold = root.querySelector('#hud-gold') as HTMLElement;
  const hudMana = root.querySelector('#hud-mana') as HTMLElement;
  const hudRage = root.querySelector('#hud-rage') as HTMLElement;
  const hudObjective = root.querySelector('#hud-objective') as HTMLElement;
  const btnSpeed = root.querySelector('#btn-ai-speed') as HTMLButtonElement;
  const btnSound = root.querySelector('#btn-sound') as HTMLButtonElement;
  const btnDangerZone = root.querySelector('#btn-danger-zone') as HTMLButtonElement;
  const btnUndo = root.querySelector('#btn-undo') as HTMLButtonElement;
  const aiBanner = root.querySelector('#ai-banner') as HTMLElement;
  const targetBanner = root.querySelector('#target-banner') as HTMLElement;
  const targetBannerText = root.querySelector('#target-banner-text') as HTMLElement;
  const dockInfo = root.querySelector('#dock-info') as HTMLElement;
  const dockActions = root.querySelector('#dock-actions') as HTMLElement;
  const btnEndTurn = root.querySelector('#btn-end-turn') as HTMLButtonElement;

  const closeModal = () => {
    if (activeModal) {
      activeModal.remove();
      activeModal = null;
    }
  };

  const showModal = (modal: HTMLElement) => {
    closeModal();
    activeModal = modal;
    root.appendChild(modal);
  };

  const getSelectedUnit = () =>
    selectedUnitId ? state.units.find((u) => u.id === selectedUnitId && u.hp > 0) ?? null : null;

  const syncHighlights = () => {
    const moveCoords = new Set<string>();
    const attackCoords = new Set<string>();
    const spellCoords = new Set<string>();
    const buildCoords = new Set<string>();
    const critTargets = new Set<string>();

    if (targetMode.kind === 'spell') {
      targetMode.validKeys.forEach((k) => spellCoords.add(k));
    } else if (targetMode.kind === 'skill') {
      targetMode.validKeys.forEach((k) => spellCoords.add(k));
    } else if (targetMode.kind === 'build') {
      targetMode.option.targets.forEach((c) => buildCoords.add(coordKey(c)));
    } else {
      const unit = getSelectedUnit();
      if (unit && unit.faction === 'player' && state.currentFaction === 'player' && !unit.acted) {
        if (!unit.moved) {
          const reach = getReachableTiles(state, unit.id);
          reach.forEach((_, k) => {
            if (k !== coordKey(unit)) moveCoords.add(k);
          });
        }
        const atks = getAttackableCoords(state, unit);
        atks.forEach((c) => {
          const k = coordKey(c);
          attackCoords.add(k);
          const p = previewCombat(state, unit.id, c);
          if (p.isCrit) critTargets.add(k);
        });
      }
    }

    const dangerCoords = showDangerZone ? computeDangerZone(state, 'enemy') : undefined;

    renderer.setHighlights({
      selectedCoord,
      moveCoords,
      attackCoords,
      spellCoords,
      buildCoords,
      movePath: [],
      dangerCoords,
      enemyIntents: state.currentFaction === 'player' ? cachedEnemyIntents : [],
      critTargets,
    });
  };

  const commitState = (next: BattleState, save = true) => {
    state = next;
    cachedEnemyIntents =
      state.currentFaction === 'player' && !state.winner ? computeEnemyIntents(state) : [];
    renderer.setState(state, false);
    if (save) {
      params.onSaveBattle(state.winner ? null : state);
    }
    syncHighlights();
    renderHud();
    if (state.winner && !outcomeShown) {
      handleBattleEnd();
    }
  };

  const handleBattleEnd = () => {
    outcomeShown = true;
    closeModal();
    const curSave = params.getSaveData();
    const { updatedProgress, rewardSummary } = resolveBattleOutcome(state, curSave.progress);
    const nextSave: SaveData = {
      ...curSave,
      progress: updatedProgress,
      activeBattle: null,
    };
    params.onOutcomeResolved(nextSave);
    params.sfx.play(rewardSummary.won ? 'victory' : 'defeat');

    const hasNext =
      state.mode === 'campaign' &&
      state.missionIndex !== null &&
      rewardSummary.won &&
      state.missionIndex < 9;
    const nextMissionIdx = hasNext ? state.missionIndex! + 1 : -1;

    showOutcome(rewardSummary, nextSave, nextMissionIdx);
  };

  const showOutcome = (summary: BattleRewardSummary, updatedSave: SaveData, nextIdx: number) => {
    showModal(
      renderOutcomeModal(
        state,
        summary,
        updatedSave,
        nextIdx >= 0 ? () => params.onStartNextMission(nextIdx) : null,
        params.onRematch,
        params.onGoArmory,
        params.onExitToMenu,
      ),
    );
  };

  const playTurnStartVfx = (events: TurnStartEvent[]) => {
    for (const ev of events) {
      if (ev.type === 'tower_fire') {
        renderer.triggerProjectileVfx(
          { col: ev.fromCol, row: ev.fromRow },
          { col: ev.toCol, row: ev.toRow },
          'arrow',
          'arrow',
          `-${ev.damage}`,
          '#fb923c',
        );
      } else if (ev.type === 'heal') {
        renderer.triggerVfx('heal', { col: ev.col, row: ev.row }, `+${ev.amount} HP`, '#4ade80');
      } else if (ev.type === 'morale' && Math.abs(ev.delta) >= 10) {
        renderer.triggerVfx(
          ev.delta > 0 ? 'heal' : 'build_dust',
          { col: ev.col, row: ev.row },
          `${ev.delta > 0 ? '+' : ''}${ev.delta} SK`,
          ev.delta > 0 ? '#fde047' : '#f87171',
        );
      } else if (ev.type === 'hazard_burn') {
        renderer.triggerVfx('fireball', { col: ev.col, row: ev.row }, `🔥 -${ev.damage}`, '#fb923c');
      } else if (ev.type === 'reinforcement') {
        params.sfx.play('horn');
        renderer.triggerVfx('build_dust', { col: ev.col, row: ev.row }, '⚔️ Viện Quân!', '#c084fc');
      } else if (ev.type === 'chest_collected') {
        params.sfx.play('chest');
        renderer.triggerVfx('level_up', { col: ev.col, row: ev.row }, `🎁 +${ev.amount}`, '#fde047');
      }
    }
  };

  const renderHud = () => {
    const settings = params.getSaveData().settings;
    const income = computeFactionIncome(state, 'player');
    hudTurn.textContent = `Lượt ${state.turn}`;
    hudFaction.textContent =
      state.currentFaction === 'player' ? 'Lượt Quân Ta' : 'Lượt Đế Chế Sắt';
    hudFaction.style.color = state.currentFaction === 'player' ? '#93c5fd' : '#fca5a5';
    hudGold.textContent = `💰 ${state.gold.player} (+${income.gold})`;
    hudMana.textContent = `💎 ${state.mana.player}/${MAX_MANA} (+${income.mana})`;
    hudRage.textContent = `🔥 ${state.rage.player}`;

    const obj = state.objective;
    if (!obj || obj.type === 'conquer') {
      hudObjective.textContent = `🎯 ${obj?.label ?? 'Chiếm Thành Chính hoặc hạ Tướng địch'}`;
    } else if (obj.type === 'survive' && obj.surviveTurns) {
      hudObjective.textContent = `🛡️ ${obj.label} (${Math.min(state.turn, obj.surviveTurns)}/${obj.surviveTurns} lượt)`;
    } else if (obj.type === 'hold_points') {
      const held = obj.holdCounter ?? 0;
      const req = obj.holdTurnsRequired ?? 2;
      hudObjective.textContent = `🚩 ${obj.label} (${held}/${req} lượt)`;
    } else if (obj.type === 'destroy_forts') {
      const enemyForts = countEnemyForts(state);
      hudObjective.textContent = `🏰 ${obj.label} (còn ${enemyForts} pháo đài)`;
    } else {
      hudObjective.textContent = `🎯 ${obj.label}`;
    }

    btnSpeed.textContent = `${settings.aiSpeed}×`;
    btnSound.textContent = settings.soundEnabled ? '🔊' : '🔇';
    btnDangerZone.classList.toggle('active', showDangerZone);
    btnUndo.disabled =
      isBusyAnimating || state.currentFaction !== 'player' || state.undoSnapshot === null;

    aiBanner.style.display = state.currentFaction === 'enemy' ? 'block' : 'none';

    if (targetMode.kind === 'build') {
      targetBanner.style.display = 'flex';
      targetBannerText.textContent = `Chạm ô vàng để dựng ${targetMode.option.label}`;
    } else if (targetMode.kind === 'spell') {
      targetBanner.style.display = 'flex';
      targetBannerText.textContent = 'Chạm ô tím để giáng Phép Chiến Trường';
    } else if (targetMode.kind === 'skill') {
      targetBanner.style.display = 'flex';
      targetBannerText.textContent = 'Chạm ô tím trong tầm 5 ô để bắn Bão Tên';
    } else {
      targetBanner.style.display = 'none';
    }

    // End turn button state & active unit count cue
    const idlePlayerUnits = state.units.filter((u) => u.hp > 0 && u.faction === 'player' && !u.acted).length;
    btnEndTurn.disabled = isBusyAnimating || state.currentFaction !== 'player' || !!state.winner;
    btnEndTurn.classList.toggle('ready-glow', state.currentFaction === 'player' && idlePlayerUnits === 0);
    btnEndTurn.innerHTML =
      idlePlayerUnits > 0
        ? `Kết Lượt<br/><span style="font-size:10px;opacity:0.9;">(${idlePlayerUnits})</span>`
        : 'Kết<br/>Lượt';

    // Bottom Dock Context Info & Actions
    dockActions.innerHTML = '';
    const unit = getSelectedUnit();
    if (unit) {
      const cfg = UNIT_CONFIG[unit.type];
      const tile = state.tiles[unit.row][unit.col];
      const tCfg = TERRAIN_CONFIG[tile.type];
      const moraleInfo = getMoraleModifiers(unit.morale);
      const moraleColor =
        moraleInfo.tier === 'high' ? '#facc15' : moraleInfo.tier === 'panic' ? '#ef4444' : '#38bdf8';
      const stars = unit.rank === 2 ? '★★' : unit.rank === 1 ? '★' : '';

      dockInfo.innerHTML = `
        <div class="dock-title">${cfg.name} ${stars} · HP ${unit.hp}/${unit.maxHp} ${unit.faction === 'enemy' ? '(Địch)' : ''}</div>
        <div class="dock-sub">Công ${unit.atk} · Giáp ${unit.def} · ĐH ${tCfg.name} (${tCfg.defBonus >= 0 ? '+' : ''}${Math.round(tCfg.defBonus * 100)}%)</div>
        <div class="morale-bar-wrap">
          <span>Sĩ khí ${unit.morale}</span>
          <div class="morale-track"><div class="morale-fill" style="width:${unit.morale}%;background:${moraleColor};"></div></div>
          <span>${unit.xp} XP</span>
        </div>
      `;

      if (unit.faction === 'player' && state.currentFaction === 'player' && !unit.acted && !isBusyAnimating) {
        const atks = getAttackableCoords(state, unit);
        if (atks.length > 0) {
          const atkBtn = document.createElement('button');
          atkBtn.type = 'button';
          atkBtn.className = 'btn-danger';
          atkBtn.textContent = `⚔️ Đánh (${atks.length})`;
          atkBtn.addEventListener('click', () => {
            if (atks.length === 1) {
              openCombatConfirm(unit.id, atks[0]);
            } else {
              renderer.focusOnCoord(atks[0]);
            }
          });
          dockActions.appendChild(atkBtn);
        }

        if (canCaptureTile(state, unit.id)) {
          const capBtn = document.createElement('button');
          capBtn.type = 'button';
          capBtn.className = 'btn-gold';
          capBtn.textContent = `🚩 Chiếm (${tile.capturePoints} CP)`;
          capBtn.addEventListener('click', () => {
            const res = executeCapture(state, unit.id);
            params.sfx.play('capture');
            renderer.triggerVfx(
              res.captured ? 'level_up' : 'build_dust',
              { col: unit.col, row: unit.row },
              res.captured ? 'ĐÃ CHIẾM!' : `-${unit.hp} CP`,
              '#fde047',
            );
            selectedUnitId = null;
            commitState(res.state);
          });
          dockActions.appendChild(capBtn);
        }

        const buildOpts = getBuildableOptions(state, unit.id);
        if (buildOpts.length > 0) {
          const bBtn = document.createElement('button');
          bBtn.type = 'button';
          bBtn.className = 'btn-bronze';
          bBtn.textContent = '🏗️ Xây';
          bBtn.addEventListener('click', () => {
            showModal(
              renderBuildDrawer(
                state,
                buildOpts,
                (opt) => {
                  closeModal();
                  if (opt.kind === 'upgrade_village' || opt.kind === 'upgrade_barracks') {
                    const builtState = executeBuild(state, unit.id, {
                      kind: opt.kind,
                      target: opt.targets[0],
                    });
                    params.sfx.play('build');
                    renderer.triggerVfx('level_up', opt.targets[0], opt.label, '#facc15');
                    selectedUnitId = null;
                    commitState(builtState);
                  } else {
                    targetMode = { kind: 'build', unitId: unit.id, option: opt };
                    syncHighlights();
                    renderHud();
                  }
                },
                closeModal,
              ),
            );
          });
          dockActions.appendChild(bBtn);
        }

        if (unit.type === 'commander') {
          const skBtn = document.createElement('button');
          skBtn.type = 'button';
          skBtn.className = 'btn-bronze';
          skBtn.textContent = `🔥 Kỹ Năng (${state.rage.player})`;
          skBtn.addEventListener('click', () => {
            showModal(
              renderCommanderSkillModal(
                state,
                (skillId) => {
                  closeModal();
                  if (skillId === 'royal_arrow_storm') {
                    const validKeys = new Set<string>();
                    for (let r = 0; r < state.height; r++) {
                      for (let c = 0; c < state.width; c++) {
                        if (manhattan(unit, { col: c, row: r }) <= 5) {
                          validKeys.add(coordKey({ col: c, row: r }));
                        }
                      }
                    }
                    targetMode = { kind: 'skill', skillId, validKeys };
                    syncHighlights();
                    renderHud();
                  } else {
                    const res = castCommanderSkill(state, skillId);
                    params.sfx.play('horn');
                    res.affectedCoords.forEach((c) =>
                      renderer.triggerVfx(skillId === 'rally_ranks' ? 'heal' : 'level_up', c),
                    );
                    commitState(res.state);
                  }
                },
                closeModal,
              ),
            );
          });
          dockActions.appendChild(skBtn);
        }

        const waitBtn = document.createElement('button');
        waitBtn.type = 'button';
        waitBtn.className = 'btn-bronze';
        waitBtn.textContent = '⏸️ Chờ';
        waitBtn.addEventListener('click', () => {
          params.sfx.play('tap');
          const next = waitUnit(state, unit.id);
          selectedUnitId = null;
          commitState(next);
        });
        dockActions.appendChild(waitBtn);
      }
    } else if (selectedCoord) {
      const tile = state.tiles[selectedCoord.row][selectedCoord.col];
      const tCfg = TERRAIN_CONFIG[tile.type];
      const struct = getStructureAt(state, selectedCoord.col, selectedCoord.row);
      dockInfo.innerHTML = `
        <div class="dock-title">${tCfg.name}${struct ? ` + ${STRUCTURE_CONFIG[struct.type].name}` : ''}</div>
        <div class="dock-sub">${struct ? `${STRUCTURE_CONFIG[struct.type].description} (${struct.hp}/${struct.maxHp} HP)` : tCfg.description}</div>
      `;

      if (
        state.currentFaction === 'player' &&
        !isBusyAnimating &&
        canRecruitOnTile(state, selectedCoord)
      ) {
        const recBtn = document.createElement('button');
        recBtn.type = 'button';
        recBtn.className = 'btn-gold';
        recBtn.textContent = '🛡️ Chiêu Mộ Quân';
        recBtn.addEventListener('click', () => openRecruit(selectedCoord!));
        dockActions.appendChild(recBtn);
      }

      if (
        state.currentFaction === 'player' &&
        !isBusyAnimating &&
        struct &&
        struct.owner === 'player' &&
        struct.type !== 'stone_wall' &&
        !getUnitAt(state, selectedCoord.col, selectedCoord.row)
      ) {
        const disBtn = document.createElement('button');
        disBtn.type = 'button';
        disBtn.className = 'btn-danger';
        disBtn.textContent = '🔨 Tháo Dỡ (Miễn phí)';
        disBtn.addEventListener('click', () => {
          params.sfx.play('build');
          renderer.triggerVfx('build_dust', selectedCoord!, 'Đã tháo', '#cbd5e1');
          commitState(executeDismantle(state, selectedCoord!));
        });
        dockActions.appendChild(disBtn);
      }
    } else {
      dockInfo.innerHTML = `
        <div class="dock-title">${escapeHtml(state.title)}</div>
        <div class="dock-sub">Chạm vào quân ta để di chuyển/xây, hoặc chạm Thành/Doanh Trại để chiêu mộ.</div>
      `;
    }

    // Always offer Battlefield Spell button on player turn
    if (state.currentFaction === 'player' && !isBusyAnimating) {
      const spBtn = document.createElement('button');
      spBtn.type = 'button';
      spBtn.className = 'btn-mana';
      spBtn.textContent = `🔮 Phép (${state.mana.player}💎)`;
      spBtn.addEventListener('click', openSpellDrawer);
      dockActions.appendChild(spBtn);
    }
  };

  const openRecruit = (coord: Coord) => {
    showModal(
      renderRecruitDrawer(
        state,
        coord,
        (unitType) => {
          closeModal();
          const next = recruitUnit(state, coord, unitType);
          params.sfx.play('build');
          renderer.triggerVfx('build_dust', coord, UNIT_CONFIG[unitType].shortName, '#93c5fd');
          commitState(next);
        },
        closeModal,
      ),
    );
  };

  const openSpellDrawer = () => {
    showModal(
      renderSpellDrawer(
        state,
        (spellId) => {
          closeModal();
          if (spellId === 'revival_horn') {
            const res = castSpell(state, spellId, { col: 0, row: 0 });
            params.sfx.play('horn');
            res.affectedCoords.forEach((c) => renderer.triggerVfx('heal', c, '+4 HP', '#4ade80'));
            commitState(res.state);
          } else {
            const valid = getValidSpellTargets(state, spellId, 'player');
            targetMode = {
              kind: 'spell',
              spellId,
              validKeys: new Set(valid.map(coordKey)),
            };
            syncHighlights();
            renderHud();
          }
        },
        closeModal,
      ),
    );
  };

  const openCombatConfirm = (attackerId: string, target: Coord) => {
    const attacker = state.units.find((u) => u.id === attackerId);
    if (!attacker) return;
    const prev = previewCombat(state, attackerId, target);
    showModal(
      renderCombatPreviewModal(
        state,
        prev,
        () => {
          closeModal();
          const res = executeAttack(state, attackerId, target);
          const sfxType = prev.isCrit
            ? 'crit'
            : attacker.type === 'archer'
              ? 'arrow'
              : attacker.type === 'mage'
                ? 'magic'
                : attacker.type === 'catapult'
                  ? 'catapult'
                  : 'sword';
          params.sfx.play(sfxType);
          if (prev.knockback) {
            setTimeout(() => {
              if (!destroyed) params.sfx.play('knockback');
            }, 110);
          }

          const knockbackLabel = prev.knockback
            ? prev.knockback.outcome === 'wall_slam'
              ? `💥 Đập tường +${prev.knockback.bonusDamage}`
              : prev.knockback.outcome === 'unit_slam'
                ? `💥 Đụng đồng đội +${prev.knockback.bonusDamage}`
                : prev.knockback.outcome === 'hazard_slam'
                  ? `🌊 Đẩy xuống hiểm địa +${prev.knockback.bonusDamage}`
                  : '💨 Đẩy lùi'
            : null;

          renderer.triggerCombatFx(
            { col: attacker.col, row: attacker.row },
            target,
            attacker.type,
            prev.attackerDamage,
            prev.targetHpAfter <= 0,
            {
              isCrit: prev.isCrit,
              pincerDamage: prev.pincerDamage,
              knockbackLabel,
            },
          );

          if (res.preview.canCounter && res.preview.counterDamage > 0) {
            setTimeout(() => {
              if (!destroyed) {
                renderer.triggerVfx(
                  'slash',
                  { col: attacker.col, row: attacker.row },
                  `-${res.preview.counterDamage}`,
                  '#fb923c',
                );
              }
            }, 210);
          }
          selectedUnitId = null;
          commitState(res.state);
        },
        closeModal,
      ),
    );
  };

  const runAiTurnAnimated = async () => {
    isBusyAnimating = true;
    renderHud();

    try {
      const maxSteps = Math.max(12, state.units.length * 3 + 10);
      for (let step = 0; step < maxSteps && !destroyed && !state.winner; step++) {
        const action = planNextAiAction(state);
        if (!action) break;

        const delay = params.getSaveData().settings.aiSpeed === 2 ? 120 : 280;
        await new Promise((r) => setTimeout(r, delay));
        if (destroyed) return;

        if (
          action.kind === 'move_attack' ||
          action.kind === 'move_capture' ||
          action.kind === 'move_build' ||
          action.kind === 'move_wait'
        ) {
          const u = state.units.find((x) => x.id === action.unitId);
          if (u && (u.col !== action.dest.col || u.row !== action.dest.row)) {
            const path = findShortestPath(state, u.id, action.dest) ?? [
              { col: u.col, row: u.row },
              action.dest,
            ];
            await renderer.animateUnitPath(
              u.id,
              path,
              params.getSaveData().settings.aiSpeed === 2 ? 120 : 220,
            );
            if (destroyed) return;
          }
        }

        const prevState = state;
        const res = executeAiAction(state, action);
        state = res.state;
        renderer.setState(state, false);

        if (action.kind === 'spell') {
          params.sfx.play('magic');
          renderer.triggerVfx(
            action.spellId === 'meteor_rain'
              ? 'meteor'
              : action.spellId === 'frost_storm'
                ? 'frost'
                : 'heal',
            action.target,
          );
        } else if (action.kind === 'move_attack') {
          const atkUnit = prevState.units.find((x) => x.id === action.unitId);
          const dmgPrev = atkUnit
            ? previewCombat(prevState, atkUnit.id, action.target, action.dest)
            : null;
          params.sfx.play(dmgPrev?.isCrit ? 'crit' : 'sword');
          if (atkUnit && dmgPrev) {
            renderer.triggerCombatFx(
              action.dest,
              action.target,
              atkUnit.type,
              dmgPrev.attackerDamage,
              dmgPrev.targetHpAfter <= 0,
              { isCrit: dmgPrev.isCrit, pincerDamage: dmgPrev.pincerDamage },
            );
          } else {
            renderer.triggerVfx('slash', action.target);
          }
        } else if (action.kind === 'move_build') {
          params.sfx.play('build');
          renderer.triggerVfx('build_dust', action.build.target);
        } else if (action.kind === 'recruit') {
          params.sfx.play('build');
          renderer.triggerVfx('build_dust', action.coord);
        }

        // Guard stalled step
        if (state === prevState) {
          if ('unitId' in action) {
            state = waitUnit(state, action.unitId);
          } else {
            break;
          }
        }

        if (state.winner) {
          isBusyAnimating = false;
          commitState(state);
          return;
        }
      }

      if (destroyed) return;
      const nextTurn = endTurn(state);
      isBusyAnimating = false;
      selectedCoord = null;
      selectedUnitId = null;
      commitState(nextTurn.state);
      playTurnStartVfx(nextTurn.events);
    } finally {
      isBusyAnimating = false;
      if (!destroyed) {
        renderHud();
      }
    }
  };

  renderer.onTileTap(async (coord) => {
    params.sfx.unlock();
    if (isBusyAnimating || state.winner || state.currentFaction !== 'player') return;
    if (!coord) {
      if (targetMode.kind !== 'none') {
        targetMode = { kind: 'none' };
      } else {
        selectedCoord = null;
        selectedUnitId = null;
      }
      syncHighlights();
      renderHud();
      return;
    }

    const k = coordKey(coord);

    // 1. Active targeting mode (Build / Spell / Commander Skill)
    if (targetMode.kind === 'build') {
      const valid = targetMode.option.targets.some((t) => t.col === coord.col && t.row === coord.row);
      if (valid) {
        const next = executeBuild(state, targetMode.unitId, {
          kind: targetMode.option.kind,
          target: coord,
        });
        params.sfx.play('build');
        renderer.triggerVfx('build_dust', coord, targetMode.option.label, '#fde047');
        targetMode = { kind: 'none' };
        selectedUnitId = null;
        commitState(next);
        return;
      }
      targetMode = { kind: 'none' };
      syncHighlights();
      renderHud();
      return;
    }

    if (targetMode.kind === 'spell') {
      if (targetMode.validKeys.has(k)) {
        const spellId = targetMode.spellId;
        const res = castSpell(state, spellId, coord);
        params.sfx.play(spellId === 'meteor_rain' ? 'catapult' : 'magic');
        const vfxKind =
          spellId === 'meteor_rain'
            ? 'meteor'
            : spellId === 'frost_storm'
              ? 'frost'
              : spellId === 'stone_wall'
                ? 'build_dust'
                : 'heal';
        renderer.triggerVfx(vfxKind, coord);
        targetMode = { kind: 'none' };
        commitState(res.state);
        return;
      }
      targetMode = { kind: 'none' };
      syncHighlights();
      renderHud();
      return;
    }

    if (targetMode.kind === 'skill') {
      if (targetMode.validKeys.has(k)) {
        const res = castCommanderSkill(state, targetMode.skillId, coord);
        params.sfx.play('arrow');
        renderer.triggerVfx('arrow', coord, 'Bão Tên!', '#fde047');
        targetMode = { kind: 'none' };
        commitState(res.state);
        return;
      }
      targetMode = { kind: 'none' };
      syncHighlights();
      renderHud();
      return;
    }

    // 2. Selected friendly unit action (attack red target or move to cyan tile)
    const activeUnit = getSelectedUnit();
    if (activeUnit && activeUnit.faction === 'player' && !activeUnit.acted) {
      const atkCoords = getAttackableCoords(state, activeUnit);
      if (atkCoords.some((c) => c.col === coord.col && c.row === coord.row)) {
        openCombatConfirm(activeUnit.id, coord);
        return;
      }

      if (!activeUnit.moved) {
        const reach = getReachableTiles(state, activeUnit.id);
        if (reach.has(k) && k !== coordKey(activeUnit)) {
          const path = findShortestPath(state, activeUnit.id, coord) ?? [
            { col: activeUnit.col, row: activeUnit.row },
            coord,
          ];
          params.sfx.play('move');
          isBusyAnimating = true;
          await renderer.animateUnitPath(activeUnit.id, path, 220);
          isBusyAnimating = false;
          if (destroyed) return;
          const chestHit = state.supplyChests?.find(
            (ch) => ch.col === coord.col && ch.row === coord.row,
          );
          const moved = moveUnit(state, activeUnit.id, coord);
          selectedCoord = coord;
          commitState(moved);
          if (chestHit) {
            params.sfx.play('chest');
            const label =
              chestHit.rewardType === 'gold'
                ? `+${chestHit.amount} Vàng`
                : chestHit.rewardType === 'mana'
                  ? `+${chestHit.amount} Mana`
                  : `+${chestHit.amount} HP & SK`;
            renderer.triggerVfx('level_up', coord, `🎁 ${label}`, '#fde047');
          }
          return;
        }
      }
    }

    // 3. Normal tile/unit selection
    params.sfx.play('tap');
    selectedCoord = coord;
    const tappedUnit = getUnitAt(state, coord.col, coord.row);
    if (tappedUnit) {
      selectedUnitId = tappedUnit.id;
    } else {
      selectedUnitId = null;
      if (canRecruitOnTile(state, coord)) {
        openRecruit(coord);
      }
    }
    syncHighlights();
    renderHud();
  });

  // Floating controls & HUD buttons
  root.querySelector('#btn-zoom-in')?.addEventListener('click', () => renderer.zoomBy(1.18));
  root.querySelector('#btn-zoom-out')?.addEventListener('click', () => renderer.zoomBy(0.84));
  root.querySelector('#btn-rotate')?.addEventListener('click', () => {
    params.sfx.play('tap');
    renderer.rotateCameraStep();
  });
  root.querySelector('#btn-center')?.addEventListener('click', () => renderer.centerCamera());
  btnDangerZone.addEventListener('click', () => {
    params.sfx.play('tap');
    showDangerZone = !showDangerZone;
    syncHighlights();
    renderHud();
  });
  root.querySelector('#btn-undo')?.addEventListener('click', () => {
    if (!state.undoSnapshot || isBusyAnimating) return;
    params.sfx.play('tap');
    const reverted = undoLastMove(state);
    if (reverted.units.find((u) => u.id === selectedUnitId)) {
      const u = reverted.units.find((x) => x.id === selectedUnitId)!;
      selectedCoord = { col: u.col, row: u.row };
    }
    commitState(reverted);
  });

  root.querySelector('#btn-cancel-target')?.addEventListener('click', () => {
    targetMode = { kind: 'none' };
    syncHighlights();
    renderHud();
  });

  root.querySelector('#btn-ai-speed')?.addEventListener('click', () => {
    const cur = params.getSaveData().settings;
    params.onUpdateSettings({ ...cur, aiSpeed: cur.aiSpeed === 1 ? 2 : 1 });
    renderHud();
  });

  root.querySelector('#btn-sound')?.addEventListener('click', () => {
    const cur = params.getSaveData().settings;
    const next = { ...cur, soundEnabled: !cur.soundEnabled };
    params.sfx.setEnabled(next.soundEnabled);
    params.onUpdateSettings(next);
    renderHud();
  });

  root.querySelector('#btn-battle-menu')?.addEventListener('click', () => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop center';
    backdrop.innerHTML = `
      <div class="drawer-sheet">
        <div class="drawer-head">
          <h3>☰ Tùy Chọn Trận Đấu</h3>
          <button type="button" class="btn-bronze" data-act="close" style="padding:4px 12px;">Đóng</button>
        </div>
        <div class="dock-sub">${escapeHtml(state.briefing)}</div>
        <button type="button" class="btn-bronze" data-act="bgm">🥁 Nhạc Trống Trận: ${params.sfx.isBgmEnabled() ? 'Đang Bật' : 'Đang Tắt'}</button>
        <button type="button" class="btn-bronze" data-act="guide">📖 Cẩm Nang Khắc Chế & Luật</button>
        <button type="button" class="btn-bronze" data-act="settings">⚙️ Cài Đặt & Mã Sao Lưu</button>
        <button type="button" class="btn-bronze" data-act="rematch">🔄 Đánh Lại Từ Đầu</button>
        <button type="button" class="btn-gold" data-act="menu">💾 Lưu & Về Trang Chính</button>
      </div>
    `;
    backdrop.querySelector('[data-act="close"]')?.addEventListener('click', closeModal);
    backdrop.querySelector('[data-act="bgm"]')?.addEventListener('click', (ev) => {
      const nextBgm = !params.sfx.isBgmEnabled();
      params.sfx.setBgmEnabled(nextBgm);
      params.sfx.play('tap');
      const btn = ev.currentTarget as HTMLButtonElement;
      btn.textContent = `🥁 Nhạc Trống Trận: ${nextBgm ? 'Đang Bật' : 'Đang Tắt'}`;
    });
    backdrop.querySelector('[data-act="guide"]')?.addEventListener('click', () => {
      showModal(renderQuickRefModal(closeModal));
    });
    backdrop.querySelector('[data-act="settings"]')?.addEventListener('click', () => {
      showModal(
        renderSettingsModal(
          params.getSaveData(),
          (nextSettings) => {
            params.sfx.setEnabled(nextSettings.soundEnabled);
            renderer.setReduceShake(nextSettings.reduceShake);
            params.onUpdateSettings(nextSettings);
            renderHud();
          },
          (imported) => {
            params.onImportSave(imported);
          },
          params.onResetSave,
          closeModal,
        ),
      );
    });
    backdrop.querySelector('[data-act="rematch"]')?.addEventListener('click', () => {
      closeModal();
      params.onRematch();
    });
    backdrop.querySelector('[data-act="menu"]')?.addEventListener('click', () => {
      params.onSaveBattle(state);
      params.onExitToMenu();
    });
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });
    showModal(backdrop);
  });

  btnEndTurn.addEventListener('click', () => {
    if (isBusyAnimating || state.currentFaction !== 'player' || state.winner) return;
    params.sfx.play('tap');
    targetMode = { kind: 'none' };
    selectedUnitId = null;
    selectedCoord = null;
    const res = endTurn(state);
    commitState(res.state);
    playTurnStartVfx(res.events);
    if (!res.state.winner && res.state.currentFaction === 'enemy') {
      void runAiTurnAnimated();
    }
  });

  syncHighlights();
  renderHud();

  // Resume battle drums if enabled across missions/rematches
  if (params.sfx.isBgmEnabled()) {
    params.sfx.startBattleDrums();
  }

  // If loaded mid-enemy-turn from save, resume AI turn automatically
  if (!state.winner && state.currentFaction === 'enemy') {
    void runAiTurnAnimated();
  }

  return {
    element: root,
    destroy: () => {
      destroyed = true;
      params.sfx.stopBattleDrums();
      renderer.destroy();
    },
  };
}
