import { SPELL_CONFIG, UNIT_CONFIG } from '../../engine/constants';
import { CAMPAIGN_MISSIONS } from '../../engine/maps/campaignMaps';
import type { CampaignProgress } from '../../engine/types';

export function renderCampaignScreen(
  progress: CampaignProgress,
  onStartMission: (missionIndex: number) => void,
  onBack: () => void,
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'screen';

  const guardHtml =
    progress.royalGuard.length > 0
      ? progress.royalGuard
          .map(
            (g) =>
              `<span class="badge-pill">✦ ${UNIT_CONFIG[g.type].shortName} ${g.rank === 2 ? '★★' : g.rank === 1 ? '★' : ''} (${g.xp} XP)</span>`,
          )
          .join(' ')
      : '<span class="dock-sub">Chưa có — vượt Màn 1 để mang tối đa 3 lính tinh nhuệ sang màn sau!</span>';

  wrap.innerHTML = `
    <div class="top-nav">
      <button type="button" class="btn-bronze" data-act="back" style="min-height:40px;padding:6px 12px;">← Về</button>
      <h2>📜 Chiến Dịch</h2>
      <span class="badge-pill">🎖️ ${progress.medals}</span>
    </div>
    <div class="scroll-body">
      <div class="panel-card">
        <div class="option-item-title">👑 Đội Cận Vệ Hiện Tại (${progress.royalGuard.length}/3)</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">${guardHtml}</div>
      </div>
      <div id="campaign-list" style="display:flex;flex-direction:column;gap:10px;"></div>
    </div>
  `;

  wrap.querySelector('[data-act="back"]')?.addEventListener('click', onBack);

  const list = wrap.querySelector('#campaign-list')!;
  for (const m of CAMPAIGN_MISSIONS) {
    const unlocked = m.index <= progress.highestUnlockedMission;
    const stars = progress.missionStars[m.index] ?? 0;
    const starsStr = stars > 0 ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '☆☆☆';
    const spellNames = m.unlocks.spells.map((s) => SPELL_CONFIG[s].name).slice(-1)[0];

    const card = document.createElement('div');
    card.className = 'panel-card';
    card.style.opacity = unlocked ? '1' : '0.58';

    card.innerHTML = `
      <div class="dock-row">
        <div>
          <div class="option-item-title">${unlocked ? '⚔️' : '🔒'} ${m.title}</div>
          <div class="dock-sub" style="margin-top:2px;">Bản đồ ${m.width}×${m.height} · Mục tiêu ≤${m.parTurns} lượt · <span style="color:#fde047;">${starsStr}</span></div>
        </div>
        <button type="button" class="${unlocked ? 'btn-gold' : 'btn-bronze'}" ${unlocked ? '' : 'disabled'} data-mission="${m.index}">
          ${unlocked ? 'Xuất Quân' : 'Khóa'}
        </button>
      </div>
      <div class="dock-sub" style="margin-top:8px;white-space:pre-line;">${m.briefing}</div>
      <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:8px;">
        <span class="badge-pill">Phép mới: ${spellNames}</span>
        <span class="badge-pill">Độ khó: ${m.difficulty === 'easy' ? 'Vừa phải' : m.difficulty === 'medium' ? 'Căng thẳng' : 'Khắc nghiệt'}</span>
      </div>
    `;

    card.querySelector(`[data-mission="${m.index}"]`)?.addEventListener('click', () => {
      onStartMission(m.index);
    });
    list.appendChild(card);
  }

  return wrap;
}
