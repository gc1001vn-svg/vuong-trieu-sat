import { SPELL_CONFIG } from '../../engine/constants';
import { getSpellCost } from '../../engine/spells';
import type { BattleState, SpellId } from '../../engine/types';

export function renderSpellDrawer(
  state: BattleState,
  onSelectSpell: (spellId: SpellId) => void,
  onClose: () => void,
): HTMLElement {
  const faction = state.currentFaction;
  const mana = state.mana[faction];
  const usedTurn = state.spellUsedThisTurn[faction];
  const armory = state.armory[faction];

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';

  const sheet = document.createElement('div');
  sheet.className = 'drawer-sheet';

  sheet.innerHTML = `
    <div class="drawer-head">
      <h3>🔮 Phép Chiến Trường</h3>
      <span class="badge-pill" style="color:#a5f3fc;border-color:#22d3ee;">💎 ${mana}/150</span>
    </div>
    <div class="dock-sub">${usedTurn ? '<span class="tag-bad">Đã tung 1 phép trong lượt này.</span>' : 'Tối đa 1 phép mỗi lượt. Chọn phép để chỉ định mục tiêu.'}</div>
  `;

  for (const spellId of state.unlocks.spells) {
    const cfg = SPELL_CONFIG[spellId];
    const cost = getSpellCost(spellId, armory);
    const canCast = !usedTurn && mana >= cost;

    const row = document.createElement('div');
    row.className = 'option-item';
    row.innerHTML = `
      <div class="option-item-meta">
        <div class="option-item-title">${cfg.name} <span class="badge-pill" style="color:#a5f3fc;">💎 ${cost}</span></div>
        <div class="option-item-desc">${cfg.description}</div>
      </div>
    `;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = canCast ? 'btn-mana' : 'btn-bronze';
    btn.disabled = !canCast;
    btn.textContent = cfg.needsTargetTile ? 'Chọn Ô' : 'Thi Triển';
    btn.addEventListener('click', () => onSelectSpell(spellId));
    row.appendChild(btn);
    sheet.appendChild(row);
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn-bronze';
  closeBtn.textContent = 'Đóng';
  closeBtn.addEventListener('click', onClose);
  sheet.appendChild(closeBtn);

  backdrop.appendChild(sheet);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) onClose();
  });
  return backdrop;
}
