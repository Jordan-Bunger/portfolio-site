/**
 * DataAIGroupHUD — Progressive-disclosure inspector for /data-ai/<group> (P9.1)
 */

import '../styles/data-ai-hud.css';
import { DATA_AI_TIERS, getDataAIGroupById } from '../data/dataAI/manifest.js';
import { getRelatedPortalsForGroup } from '../data/dataAI/relatedHypergraph.js';
import { dataAIMastery } from '../data/dataAI/masteryStore.js';
import { subscribeLocale, t } from '../services/i18n.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class DataAIGroupHUD {
  constructor({ onBackHub, onFilterTier, onSelectTopic, onOpenTopic, onJumpGroup } = {}) {
    this.onBackHub = onBackHub;
    this.onFilterTier = onFilterTier;
    this.onSelectTopic = onSelectTopic;
    this.onOpenTopic = onOpenTopic;
    this.onJumpGroup = onJumpGroup;

    this.visible = false;
    this.collapsed = typeof window !== 'undefined' && window.innerWidth <= 860;
    this.groupId = 'sql-query-internals';
    this.tierFilter = 'all';
    this.selectedTopicId = null;

    this.rootEl = document.createElement('aside');
    this.rootEl.className = 'data-ai-hud';
    this.rootEl.hidden = true;
    this.rootEl.setAttribute('aria-label', 'Data & AI Topic Group Inspector');
    this.rootEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.rootEl.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    document.body.appendChild(this.rootEl);

    this.rootEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-action="toggle-collapse"]')) {
        this.collapsed = !this.collapsed;
        this.render();
        return;
      }
      if (e.target.closest('[data-action="back-hub"]')) {
        this.onBackHub?.();
        return;
      }
      const tierBtn = e.target.closest('[data-tier-filter]');
      if (tierBtn) {
        this.tierFilter = tierBtn.dataset.tierFilter;
        this.onFilterTier?.(this.tierFilter);
        this.render();
        return;
      }
      const openTopicBtn = e.target.closest('[data-open-topic]');
      if (openTopicBtn) {
        this.onOpenTopic?.(this.groupId, openTopicBtn.dataset.openTopic);
        return;
      }
      const selectTopicBtn = e.target.closest('[data-select-topic]');
      if (selectTopicBtn) {
        this.selectedTopicId = selectTopicBtn.dataset.selectTopic;
        this.onSelectTopic?.(this.selectedTopicId);
        this.render();
        return;
      }
      const jumpBtn = e.target.closest('[data-jump-group]');
      if (jumpBtn) {
        this.onJumpGroup?.(jumpBtn.dataset.jumpGroup);
      }
    });

    this._unsubLocale = subscribeLocale(() => {
      if (this.visible) this.render();
    });
    this._unsubMastery = dataAIMastery.subscribe(() => {
      if (this.visible) this.render();
    });
  }

  show({ groupId, tierFilter = 'all', selectedTopicId = null } = {}) {
    this.visible = true;
    if (groupId) this.groupId = groupId;
    this.tierFilter = tierFilter || 'all';
    this.selectedTopicId = selectedTopicId;
    this.rootEl.hidden = false;
    this.render();
  }

  hide() {
    this.visible = false;
    this.rootEl.hidden = true;
  }

  setState({ groupId, tierFilter, selectedTopicId } = {}) {
    if (groupId) this.groupId = groupId;
    if (tierFilter !== undefined) this.tierFilter = tierFilter;
    if (selectedTopicId !== undefined) this.selectedTopicId = selectedTopicId;
    if (this.visible) this.render();
  }

  render() {
    const group = getDataAIGroupById(this.groupId);
    if (!group) return;

    const visibleTopics =
      this.tierFilter === 'all'
        ? group.topics
        : group.topics.filter((topic) => topic.primaryTier === this.tierFilter);
    const selected =
      group.topics.find((topic) => topic.id === this.selectedTopicId) ||
      group.topics.find((topic) => topic.status === 'live') ||
      visibleTopics[0] ||
      group.topics[0];
    const selectedMastery = selected
      ? dataAIMastery.getTopicMastery(group.id, selected.id)
      : null;
    const relatedGroups = getRelatedPortalsForGroup(group.id);

    this.rootEl.classList.toggle('is-collapsed', this.collapsed);

    this.rootEl.innerHTML = `
      <div class="data-ai-hud__head">
        <div class="data-ai-hud__title-wrap">
          <span class="data-ai-hud__eyebrow">WAVE ${group.wave} · ${group.liveCount}/${group.totalCount} LIVE</span>
          <h2 class="data-ai-hud__title">${esc(group.symbol)} ${esc(t(group.titleKey, null, group.fallbackTitle))}</h2>
        </div>
        <button type="button" class="data-ai-hud__collapse" data-action="toggle-collapse">
          ${this.collapsed ? '＋' : '—'}
        </button>
      </div>
      <div class="data-ai-hud__body">
        <button type="button" class="data-ai-btn data-ai-btn--ghost" data-action="back-hub">
          ${esc(t('dataAI.group.backHub'))}
        </button>

        <p class="data-ai-desc">${esc(t(group.subtitleKey, null, group.fallbackSubtitle))}</p>

        <div class="data-ai-pills">
          <button type="button" class="data-ai-pill ${this.tierFilter === 'all' ? 'is-active' : ''}" data-tier-filter="all">
            ${esc(t('dataAI.group.allTiers'))}
          </button>
          ${DATA_AI_TIERS.map(
            (tier) => `
            <button type="button" class="data-ai-pill ${this.tierFilter === tier ? 'is-active' : ''}" data-tier-filter="${tier}">
              ${esc(t(`dataAI.tier.${tier}`))}
            </button>`
          ).join('')}
        </div>

        ${
          selected
            ? `
          <div class="data-ai-card">
            <div class="data-ai-card__head">
              <strong>${esc(selected.fallbackTitle)}</strong>
              <span class="data-ai-badge ${selected.status === 'live' ? '' : 'data-ai-badge--planned'}">
                ${
                  selected.status === 'live'
                    ? `${esc(t(`dataAI.tier.${selected.primaryTier}`))} · ${selectedMastery?.solvedCount || 0}/3`
                    : esc(t('dataAI.group.comingSoon', { wave: selected.wave }))
                }
              </span>
            </div>
            <p class="data-ai-desc">${esc(selected.fallbackSummary)}</p>
            <button type="button" class="data-ai-btn" data-open-topic="${esc(selected.id)}">
              ${esc(t('dataAI.group.openTopic'))}
            </button>
          </div>`
            : ''
        }

        <div class="data-ai-list">
          ${visibleTopics
            .map((topic) => {
              const tm = dataAIMastery.getTopicMastery(group.id, topic.id);
              return `
                <button type="button" class="data-ai-row-btn ${selected?.id === topic.id ? 'is-selected' : ''}" data-select-topic="${esc(topic.id)}">
                  <span>
                    <strong>${esc(topic.fallbackTitle)}</strong>
                    <span class="data-ai-row-btn__sub">${esc(t(`dataAI.tier.${topic.primaryTier}`))} · ${esc(topic.codeLang.toUpperCase())} ${tm.mastered ? '· ✓' : ''}</span>
                  </span>
                  <span class="data-ai-badge ${topic.status === 'live' ? '' : 'data-ai-badge--planned'}">
                    ${topic.status === 'live' ? 'LIVE' : `W${topic.wave}`}
                  </span>
                </button>`;
            })
            .join('')}
        </div>

        ${
          relatedGroups.length > 0
            ? `
          <div>
            <div class="data-ai-hud__eyebrow" style="margin-bottom:0.35rem;">${esc(t('dataAI.group.relatedGroups'))}</div>
            <div class="data-ai-pills">
              ${relatedGroups
                .map(
                  (rg) => `
                <button type="button" class="data-ai-pill" data-jump-group="${esc(rg.groupId)}">
                  ${esc(rg.glyph)} ${esc(t(`dataAI.group.${rg.groupId}.title`, null, rg.title))}
                </button>`
                )
                .join('')}
            </div>
          </div>`
            : ''
        }
      </div>
    `;
  }
}
