import {
  ARMORY_CONFIG,
  COMMANDER_SKILL_CONFIG,
  COMMANDER_XP_THRESHOLDS,
  getCommanderBonusStats,
} from '../../engine/constants';
import type { ArmoryBranch, CommanderSkillId, SaveData } from '../../engine/types';

export function renderArmoryScreen(
  saveData: SaveData,
  onUpgradeBranch: (branch: ArmoryBranch) => void,
  onBack: () => void,
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'screen';

  const { progress } = saveData;
  const cmdBonus = getCommanderBonusStats(progress.commanderLevel);
  const nextThreshold =
    progress.commanderLevel >= 10
      ? COMMANDER_XP_THRESHOLDS[8]
      : COMMANDER_XP_THRESHOLDS[progress.commanderLevel - 1];

  wrap.innerHTML = `
    <div class="top-nav">
      <button type="button" class="btn-bronze" data-act="back" style="min-height:40px;padding:6px 12px;">← Về</button>
      <h2>⚒️ Xưởng Rèn & Tướng</h2>
      <span class="badge-pill">🎖️ ${progress.medals}</span>
    </div>
    <div class="scroll-body">
      <div class="panel-card" style="display:flex;gap:12px;align-items:center;">
        <img src="./assets/portraits/portrait_player.webp" alt="Tướng Chỉ Huy" style="width:64px;height:64px;border-radius:50%;border:2px solid #d8ae58;object-fit:cover;flex-shrink:0;" />
        <div style="flex:1;min-width:0;">
          <div class="option-item-title">👑 Tướng Chỉ Huy — Cấp ${progress.commanderLevel}/10</div>
          <div class="dock-sub">Thưởng cộng thêm: <strong>+${cmdBonus.bonusAtk} Công</strong> · <strong>+${cmdBonus.bonusHp} HP tối đa</strong></div>
          <div class="dock-sub">XP Tích Lũy: ${progress.commanderXp} / ${nextThreshold} ${progress.commanderLevel >= 10 ? '(Tối đa)' : ''}</div>
          <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;">
            ${(Object.keys(COMMANDER_SKILL_CONFIG) as CommanderSkillId[])
              .map((id) => {
                const sk = COMMANDER_SKILL_CONFIG[id];
                const ok = progress.commanderLevel >= sk.unlockLevel;
                return `<span class="badge-pill" style="opacity:${ok ? 1 : 0.5};">${ok ? '🔥' : '🔒'} ${sk.name} (Cấp ${sk.unlockLevel})</span>`;
              })
              .join('')}
          </div>
        </div>
      </div>

      <div id="armory-branches" style="display:flex;flex-direction:column;gap:10px;"></div>
    </div>
  `;

  wrap.querySelector('[data-act="back"]')?.addEventListener('click', onBack);

  const container = wrap.querySelector('#armory-branches')!;
  (Object.keys(ARMORY_CONFIG) as ArmoryBranch[]).forEach((branchId) => {
    const cfg = ARMORY_CONFIG[branchId];
    const level = progress.armory[branchId];
    const maxed = level >= 3;
    const nextCost = maxed ? 0 : cfg.costs[level];
    const canBuy = !maxed && progress.medals >= nextCost;

    const card = document.createElement('div');
    card.className = 'panel-card';
    card.innerHTML = `
      <div class="dock-row">
        <div>
          <div class="option-item-title">${cfg.icon} ${cfg.name} <span class="badge-pill">Bậc ${level}/3</span></div>
        </div>
        <button type="button" class="${canBuy ? 'btn-gold' : 'btn-bronze'}" ${canBuy ? '' : 'disabled'} data-branch="${branchId}">
          ${maxed ? '✓ Tối Đa' : `Nâng (${nextCost} 🎖️)`}
        </button>
      </div>
      <div class="pip-row">
        <div class="pip ${level >= 1 ? 'filled' : ''}"></div>
        <div class="pip ${level >= 2 ? 'filled' : ''}"></div>
        <div class="pip ${level >= 3 ? 'filled' : ''}"></div>
      </div>
      <div style="display:flex;flex-direction:column;gap:3px;">
        ${cfg.tiers
          .map(
            (desc, i) =>
              `<div class="dock-sub" style="color:${level >= i + 1 ? '#fde047' : '#a6b0c3'};">${level >= i + 1 ? '✓' : `${i + 1}.`} ${desc}</div>`,
          )
          .join('')}
      </div>
    `;

    card.querySelector(`[data-branch="${branchId}"]`)?.addEventListener('click', () => {
      onUpgradeBranch(branchId);
    });
    container.appendChild(card);
  });

  return wrap;
}
