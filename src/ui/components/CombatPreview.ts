import { STRUCTURE_CONFIG, UNIT_CONFIG } from '../../engine/constants';
import type { BattleState, CombatPreview } from '../../engine/types';
import { getStructureSpriteKey, getUnitSpriteKey, SPRITE_MANIFEST } from '../../render/spriteAtlas';

function moraleLabel(tier: 'high' | 'normal' | 'panic'): string {
  if (tier === 'high') return '🔥 Hào Khí Cao';
  if (tier === 'panic') return '😰 Hoảng Loạn';
  return '⚖️ Ổn Định';
}

export function renderCombatPreviewModal(
  state: BattleState,
  preview: CombatPreview,
  onConfirm: () => void,
  onCancel: () => void,
): HTMLElement {
  const attacker = state.units.find((u) => u.id === preview.attackerId)!;
  const atkCfg = UNIT_CONFIG[attacker.type];
  const atkImg = SPRITE_MANIFEST[getUnitSpriteKey(attacker.faction, attacker.type)];

  let defName = '';
  let defImg = '';
  let defSub = '';
  if (preview.targetType === 'unit' && preview.targetUnitId) {
    const defUnit = state.units.find((u) => u.id === preview.targetUnitId)!;
    defName = UNIT_CONFIG[defUnit.type].name;
    defImg = SPRITE_MANIFEST[getUnitSpriteKey(defUnit.faction, defUnit.type)];
    defSub = `${moraleLabel(preview.defenderMoraleTier)} · Thủ ĐH ${preview.terrainDefPct >= 0 ? '+' : ''}${preview.terrainDefPct}%`;
  } else if (preview.targetStructureId) {
    const struct = state.structures.find((s) => s.id === preview.targetStructureId)!;
    defName = STRUCTURE_CONFIG[struct.type].name;
    defImg = SPRITE_MANIFEST[getStructureSpriteKey(struct.type)];
    defSub = `Công trình · Giáp ${struct.def}`;
  }

  const matchupBadge =
    preview.matchupLabel === 'advantage'
      ? `<span class="tag-good">▲ Khắc chế (×${preview.matchupMult.toFixed(2)})</span>`
      : preview.matchupLabel === 'disadvantage'
        ? `<span class="tag-bad">▼ Bất lợi (×${preview.matchupMult.toFixed(2)})</span>`
        : `<span>⚖️ Cân bằng (×1.00)</span>`;

  const synergyTags: string[] = [];
  if (preview.isCrit && preview.critReason) {
    synergyTags.push(`<span class="badge-pill" style="color:#fde047;border-color:#eab308;">⚡ ${preview.critReason}</span>`);
  }
  if (preview.pincerDamage && preview.pincerDamage > 0) {
    synergyTags.push(`<span class="badge-pill" style="color:#67e8f9;border-color:#06b6d4;">🤝 Đánh Bồi +${preview.pincerDamage}</span>`);
  }
  if (preview.knockback) {
    const kbText =
      preview.knockback.outcome === 'wall_slam'
        ? `💥 Va Tường +${preview.knockback.bonusDamage}`
        : preview.knockback.outcome === 'unit_slam'
          ? `💥 Va Quân +${preview.knockback.bonusDamage}`
          : preview.knockback.outcome === 'hazard_slam'
            ? `🌊 Đẩy Xuống Sông +${preview.knockback.bonusDamage}`
            : preview.knockback.bonusDamage > 0
              ? `🔥 Đẩy Vào Lửa +${preview.knockback.bonusDamage}`
              : '💨 Đẩy Lùi 1 ô';
    synergyTags.push(`<span class="badge-pill" style="color:#fed7aa;border-color:#f97316;">${kbText}</span>`);
  }

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="drawer-sheet">
      <div class="drawer-head">
        <h3>⚔️ Dự Báo Đối Đầu</h3>
        <span class="badge-pill">+${preview.attackerXpGain} XP</span>
      </div>
      <div class="combat-vs-grid">
        <div class="combat-side">
          <img src="${atkImg}" alt="${atkCfg.name}" />
          <strong>${atkCfg.name}</strong>
          <div class="combat-hp">${preview.attackerHpBefore} → <span class="${preview.attackerHpAfter <= 0 ? 'tag-bad' : 'tag-good'}">${preview.attackerHpAfter}</span> HP</div>
          <span class="dock-sub">${moraleLabel(preview.attackerMoraleTier)}</span>
        </div>
        <div style="text-align:center;font-size:13px;font-weight:800;">
          <div style="color:#facc15;font-size:18px;">VS</div>
          <div style="margin-top:4px;">Gây: <span class="tag-good">${preview.attackerDamage}</span></div>
          <div>Phản: <span class="${preview.canCounter ? 'tag-bad' : ''}">${preview.canCounter ? preview.counterDamage : 0}</span></div>
        </div>
        <div class="combat-side">
          <img src="${defImg}" alt="${defName}" />
          <strong>${defName}</strong>
          <div class="combat-hp">${preview.targetHpBefore} → <span class="${preview.targetHpAfter <= 0 ? 'tag-bad' : ''}">${preview.targetHpAfter}</span> HP</div>
          <span class="dock-sub">${defSub}</span>
        </div>
      </div>
      <div style="text-align:center;font-size:13px;">${matchupBadge}</div>
      ${synergyTags.length > 0 ? `<div style="display:flex;flex-wrap:wrap;justify-content:center;gap:5px;">${synergyTags.join('')}</div>` : ''}
      <div class="grid-2">
        <button type="button" class="btn-bronze" data-act="cancel">Hủy</button>
        <button type="button" class="btn-danger" data-act="confirm">⚔️ Xác Nhận Đánh</button>
      </div>
    </div>
  `;

  backdrop.querySelector('[data-act="cancel"]')?.addEventListener('click', onCancel);
  backdrop.querySelector('[data-act="confirm"]')?.addEventListener('click', onConfirm);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) onCancel();
  });

  return backdrop;
}
