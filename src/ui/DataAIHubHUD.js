/**
 * DataAIHubHUD — Progressive-disclosure inspector for /data-ai (P9.1)
 */

import '../styles/data-ai-hud.css';
import { DATA_AI_GROUPS, getDataAIStats, getLiveDataAITopics } from '../data/dataAI/manifest.js';
import { dataAIMastery } from '../data/dataAI/masteryStore.js';
import { subscribeLocale, t } from '../services/i18n.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class DataAIHubHUD {
  constructor({ onFilterWave, onSelectGroup, onOpenGroup, onOpenTopic } = {}) {
    this.onFilterWave = onFilterWave;
    this.onSelectGroup = onSelectGroup;
    this.onOpenGroup = onOpenGroup;
    this.onOpenTopic = onOpenTopic;

    this.visible = false;
    this.collapsed = typeof window !== 'undefined' && window.innerWidth <= 860;
    this.waveFilter = 'all';
    this.selectedGroupId = 'sql-query-internals';

    this.rootEl = document.createElement('aside');
    this.rootEl.className = 'data-ai-hud';
    this.rootEl.hidden = true;
    this.rootEl.setAttribute('aria-label', 'Data & AI Encyclopedia Hub Controls');
    this.rootEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.rootEl.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    document.body.appendChild(this.rootEl);

    this.rootEl.addEventListener('click', (e) => {
      const collapseBtn = e.target.closest('[data-action="toggle-collapse"]');
      if (collapseBtn) {
        this.collapsed = !this.collapsed;
        this.render();
        return;
      }
      const waveBtn = e.target.closest('[data-wave-filter]');
      if (waveBtn) {
        const w = waveBtn.dataset.waveFilter;
        this.waveFilter = w === 'all' ? 'all' : Number(w);
        this.onFilterWave?.(this.waveFilter);
        this.render();
        return;
      }
      const openGroupBtn = e.target.closest('[data-open-group]');
      if (openGroupBtn) {
        this.onOpenGroup?.(openGroupBtn.dataset.openGroup);
        return;
      }
      const selectGroupBtn = e.target.closest('[data-select-group]');
      if (selectGroupBtn) {
        this.selectedGroupId = selectGroupBtn.dataset.selectGroup;
        this.onSelectGroup?.(this.selectedGroupId);
        this.render();
        return;
      }
      const topicBtn = e.target.closest('[data-open-topic]');
      if (topicBtn) {
        const [gId, tId] = topicBtn.dataset.openTopic.split('/');
        this.onOpenTopic?.(gId, tId);
      }
    });

    this._unsubLocale = subscribeLocale(() => {
      if (this.visible) this.render();
    });
    this._unsubMastery = dataAIMastery.subscribe(() => {
      if (this.visible) this.render();
    });
  }

  show({ waveFilter = 'all', selectedGroupId = 'sql-query-internals' } = {}) {
    this.visible = true;
    this.waveFilter = waveFilter;
    this.selectedGroupId = selectedGroupId || this.selectedGroupId;
    this.rootEl.hidden = false;
    this.render();
  }

  hide() {
    this.visible = false;
    this.rootEl.hidden = true;
  }

  setState({ waveFilter, selectedGroupId } = {}) {
    if (waveFilter !== undefined) this.waveFilter = waveFilter;
    if (selectedGroupId) this.selectedGroupId = selectedGroupId;
    if (this.visible) this.render();
  }

  render() {
    const masterySnap = dataAIMastery.getSnapshot();
    const stats = getDataAIStats(masterySnap);
    const liveTopics = getLiveDataAITopics();
    const visibleGroups =
      this.waveFilter === 'all'
        ? DATA_AI_GROUPS
        : DATA_AI_GROUPS.filter((g) => g.wave === Number(this.waveFilter));
    const selectedGroup =
      DATA_AI_GROUPS.find((g) => g.id === this.selectedGroupId) || visibleGroups[0] || DATA_AI_GROUPS[0];
    const gMastery = dataAIMastery.getGroupMastery(selectedGroup.id);

    this.rootEl.classList.toggle('is-collapsed', this.collapsed);

    const waveTabs = [
      { id: 'all', label: t('dataAI.hub.allWaves') },
      { id: 1, label: t('dataAI.hub.wave1') },
      { id: 2, label: t('dataAI.hub.wave2') },
      { id: 3, label: t('dataAI.hub.wave3') },
    ];

    this.rootEl.innerHTML = `
      <div class="data-ai-hud__head">
        <div class="data-ai-hud__title-wrap">
          <span class="data-ai-hud__eyebrow">${esc(
            t('dataAI.hub.masteryStat', {
              mastered: stats.masteredTopics,
              live: stats.liveTopics,
              total: stats.totalTopics,
            })
          )}</span>
          <h2 class="data-ai-hud__title">${esc(t('dataAI.hub.title'))}</h2>
        </div>
        <button type="button" class="data-ai-hud__collapse" data-action="toggle-collapse">
          ${this.collapsed ? '＋' : '—'}
        </button>
      </div>
      <div class="data-ai-hud__body">
        <div class="data-ai-pills">
          ${waveTabs
            .map(
              (w) => `
            <button type="button" class="data-ai-pill ${String(this.waveFilter) === String(w.id) ? 'is-active' : ''}" data-wave-filter="${w.id}">
              ${esc(w.label)}
            </button>`
            )
            .join('')}
        </div>

        <div class="data-ai-card">
          <div class="data-ai-card__head">
            <strong>${esc(selectedGroup.symbol)} ${esc(t(selectedGroup.titleKey, null, selectedGroup.fallbackTitle))}</strong>
            <span class="data-ai-badge ${selectedGroup.liveCount > 0 ? '' : 'data-ai-badge--planned'}">
              ${esc(
                selectedGroup.liveCount > 0
                  ? t('dataAI.hub.liveFlagship')
                  : t('dataAI.hub.comingWave', { wave: selectedGroup.wave })
              )}
            </span>
          </div>
          <p class="data-ai-desc">${esc(t(selectedGroup.subtitleKey, null, selectedGroup.fallbackSubtitle))}</p>
          <div class="data-ai-stat-strip">
            <div class="data-ai-metric">
              <span class="data-ai-metric__label">Wave</span>
              <span class="data-ai-metric__val">W${selectedGroup.wave}</span>
            </div>
            <div class="data-ai-metric">
              <span class="data-ai-metric__label">Live</span>
              <span class="data-ai-metric__val">${selectedGroup.liveCount}/${selectedGroup.totalCount}</span>
            </div>
            <div class="data-ai-metric">
              <span class="data-ai-metric__label">Mastered</span>
              <span class="data-ai-metric__val">${gMastery.masteredTopics}/${Math.max(1, selectedGroup.liveCount || selectedGroup.totalCount)}</span>
            </div>
          </div>
          <button type="button" class="data-ai-btn" data-open-group="${esc(selectedGroup.id)}">
            ${esc(t('dataAI.hub.enterGroup'))}
          </button>
        </div>

        <div>
          <div class="data-ai-hud__eyebrow" style="margin-bottom:0.35rem;">${esc(t('dataAI.hub.flagshipJump'))}</div>
          <div class="data-ai-list">
            ${liveTopics
              .map((topic) => {
                const tm = dataAIMastery.getTopicMastery(topic.groupId, topic.id);
                return `
                  <button type="button" class="data-ai-row-btn" data-open-topic="${esc(topic.groupId)}/${esc(topic.id)}">
                    <span>
                      <strong>${esc(topic.fallbackTitle)}</strong>
                      <span class="data-ai-row-btn__sub">W${topic.wave} · ${esc(topic.codeLang.toUpperCase())} · ${tm.solvedCount}/3</span>
                    </span>
                    <span class="data-ai-badge">${tm.mastered ? '✓' : 'LIVE →'}</span>
                  </button>`;
              })
              .join('')}
          </div>
        </div>

        <div>
          <div class="data-ai-hud__eyebrow" style="margin-bottom:0.35rem;">14 Domain Groups (${visibleGroups.length})</div>
          <div class="data-ai-list">
            ${visibleGroups
              .map(
                (g) => `
              <button type="button" class="data-ai-row-btn ${g.id === selectedGroup.id ? 'is-selected' : ''}" data-select-group="${esc(g.id)}">
                <span>
                  <strong>${esc(g.symbol)} ${esc(t(g.titleKey, null, g.fallbackTitle))}</strong>
                  <span class="data-ai-row-btn__sub">W${g.wave} · ${g.liveCount}/${g.totalCount} live</span>
                </span>
                <span class="data-ai-badge ${g.liveCount > 0 ? '' : 'data-ai-badge--planned'}">W${g.wave}</span>
              </button>`
              )
              .join('')}
          </div>
        </div>
      </div>
    `;
  }
}
