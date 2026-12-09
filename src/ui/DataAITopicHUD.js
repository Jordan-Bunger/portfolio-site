/**
 * DataAITopicHUD — Collapsible Tabbed Drawer (Code · Params · Challenge · Links)
 * + Thin Persistent Floating Transport Bar for /data-ai/<group>/<topic> (P9.1)
 */

import '../styles/data-ai-hud.css';
import { DATA_AI_TIERS } from '../data/dataAI/manifest.js';
import { dataAIMastery } from '../data/dataAI/masteryStore.js';
import { getSandboxRuntimeMeta } from '../services/dataAISandboxHelpers.js';
import { subscribeLocale, t } from '../services/i18n.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class DataAITopicHUD {
  constructor({
    onBackGroup,
    onSetTier,
    onSetViewMode,
    onStepDelta,
    onTogglePlay,
    onParamChange,
    onTabChange,
    onVerifyChallenge,
    onRunSandbox,
    onResetSandbox,
    onSandboxCodeInput,
    onOpenLoom,
    onTogglePortals,
    onNavigateQuery,
  } = {}) {
    this.onBackGroup = onBackGroup;
    this.onSetTier = onSetTier;
    this.onSetViewMode = onSetViewMode;
    this.onStepDelta = onStepDelta;
    this.onTogglePlay = onTogglePlay;
    this.onParamChange = onParamChange;
    this.onTabChange = onTabChange;
    this.onVerifyChallenge = onVerifyChallenge;
    this.onRunSandbox = onRunSandbox;
    this.onResetSandbox = onResetSandbox;
    this.onSandboxCodeInput = onSandboxCodeInput;
    this.onOpenLoom = onOpenLoom;
    this.onTogglePortals = onTogglePortals;
    this.onNavigateQuery = onNavigateQuery;

    this.visible = false;
    this.collapsed = typeof window !== 'undefined' && window.innerWidth <= 860;
    this.pickedChoiceId = null;
    this.challengeFeedback = null;
    this.state = null;

    // 1. Floating Transport Strip
    this.transportEl = document.createElement('div');
    this.transportEl.className = 'data-ai-transport';
    this.transportEl.hidden = true;
    this.transportEl.setAttribute('role', 'toolbar');
    this.transportEl.setAttribute('aria-label', 'Topic Execution Transport Controls');
    this.transportEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    document.body.appendChild(this.transportEl);

    // 2. Collapsible Tabbed Inspector Drawer
    this.drawerEl = document.createElement('aside');
    this.drawerEl.className = 'data-ai-hud';
    this.drawerEl.hidden = true;
    this.drawerEl.setAttribute('aria-label', 'Data & AI Topic Inspector');
    this.drawerEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.drawerEl.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    document.body.appendChild(this.drawerEl);

    this.transportEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-act="back-group"]')) this.onBackGroup?.();
      else if (e.target.closest('[data-act="prev-step"]')) this.onStepDelta?.(-1);
      else if (e.target.closest('[data-act="next-step"]')) this.onStepDelta?.(1);
      else if (e.target.closest('[data-act="toggle-play"]')) this.onTogglePlay?.();
      else if (e.target.closest('[data-act="open-loom"]')) this.onOpenLoom?.();
      else if (e.target.closest('[data-act="quiz-me"]')) {
        window.dispatchEvent(new CustomEvent('portfolio:open-tutor-quiz', { detail: { domain: 'data-ai' } }));
      }
      else if (e.target.closest('[data-act="toggle-portals"]')) this.onTogglePortals?.();
      else if (e.target.closest('[data-view-mode]')) {
        this.onSetViewMode?.(e.target.closest('[data-view-mode]').dataset.viewMode);
      } else if (e.target.closest('[data-tier-btn]')) {
        this.pickedChoiceId = null;
        this.challengeFeedback = null;
        this.onSetTier?.(e.target.closest('[data-tier-btn]').dataset.tierBtn);
      }
    });

    this.drawerEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-act="toggle-collapse"]')) {
        this.collapsed = !this.collapsed;
        this.render();
        return;
      }
      const tabBtn = e.target.closest('[data-tab]');
      if (tabBtn) {
        this.onTabChange?.(tabBtn.dataset.tab);
        return;
      }
      const choiceBtn = e.target.closest('[data-choice-id]');
      if (choiceBtn) {
        this.pickedChoiceId = choiceBtn.dataset.choiceId;
        this.render();
        return;
      }
      if (e.target.closest('[data-act="verify-challenge"]')) {
        const res = this.onVerifyChallenge?.({ choiceId: this.pickedChoiceId });
        if (res) {
          this.challengeFeedback = res;
          this.render();
        }
        return;
      }
      if (e.target.closest('[data-act="run-sandbox"]')) {
        const editor = this.drawerEl.querySelector('[data-sandbox-editor]');
        this.onRunSandbox?.(editor ? editor.value : null);
        return;
      }
      if (e.target.closest('[data-act="reset-sandbox"]')) {
        this.onResetSandbox?.();
        return;
      }
      const jumpBtn = e.target.closest('[data-nav-query]');
      if (jumpBtn) {
        this.onNavigateQuery?.(jumpBtn.dataset.navQuery);
      }
    });

    this.drawerEl.addEventListener('keydown', (e) => {
      if (e.target.closest('[data-sandbox-editor]')) {
        e.stopPropagation();
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          const editor = e.target.closest('[data-sandbox-editor]');
          this.onRunSandbox?.(editor.value);
        }
      }
    });

    this.drawerEl.addEventListener('input', (e) => {
      const editor = e.target.closest('[data-sandbox-editor]');
      if (editor) {
        this.onSandboxCodeInput?.(editor.value);
        return;
      }
      const range = e.target.closest('[data-param-id]');
      if (range && range.tagName === 'INPUT') {
        this.onParamChange?.(range.dataset.paramId, Number(range.value));
      }
    });

    this.drawerEl.addEventListener('change', (e) => {
      const sel = e.target.closest('[data-param-id]');
      if (sel && sel.tagName === 'SELECT') {
        this.onParamChange?.(sel.dataset.paramId, Number(sel.value));
      }
    });

    this._unsubLocale = subscribeLocale(() => {
      if (this.visible) this.render();
    });
    this._unsubMastery = dataAIMastery.subscribe(() => {
      if (this.visible) this.render();
    });
  }

  show(state) {
    this.visible = true;
    this.state = state;
    this.pickedChoiceId = null;
    this.challengeFeedback = null;
    this.transportEl.hidden = false;
    this.drawerEl.hidden = false;
    this.render();
  }

  hide() {
    this.visible = false;
    this.transportEl.hidden = true;
    this.drawerEl.hidden = true;
  }

  setState(nextState) {
    this.state = nextState;
    if (this.visible) this.render();
  }

  render() {
    if (!this.state) return;
    const {
      manifestTopic,
      topic,
      tier = 'basic',
      viewMode = 'trace',
      tab = 'code',
      stepIndex = 0,
      isPlaying = false,
      showPortals = true,
      params = {},
      sim = null,
      relatedPortals = [],
      loading = false,
      sandboxState = null,
    } = this.state;

    const isLive = Boolean(topic && sim);
    const title = topic?.title || topic?.fallbackTitle || manifestTopic?.fallbackTitle || 'Data & AI Topic';
    const steps = sim?.steps || [];
    const activeStep = steps[stepIndex] || steps[0] || null;
    const tierData = topic?.tiers?.[tier] || null;
    const mastery = manifestTopic
      ? dataAIMastery.getTopicMastery(manifestTopic.groupId, manifestTopic.id)
      : null;
    const isTierSolved = Boolean(
      manifestTopic && dataAIMastery.isTierSolved(manifestTopic.groupId, manifestTopic.id, tier)
    );

    // 1. Render Floating Transport Strip
    this.transportEl.innerHTML = `
      <button type="button" class="data-ai-pill" data-act="back-group">${esc(t('dataAI.topic.backGroup'))}</button>
      ${
        isLive
          ? `
        <span class="data-ai-transport__sep"></span>
        <button type="button" class="data-ai-pill" data-act="prev-step">${esc(t('dataAI.topic.prevStep'))}</button>
        <button type="button" class="data-ai-pill ${isPlaying ? 'is-active' : ''}" data-act="toggle-play">
          ${esc(isPlaying ? t('dataAI.topic.pause') : t('dataAI.topic.play'))}
        </button>
        <button type="button" class="data-ai-pill" data-act="next-step">${esc(t('dataAI.topic.nextStep'))}</button>
        <span class="data-ai-transport__sep"></span>
        ${DATA_AI_TIERS.map(
          (tk) => `
          <button type="button" class="data-ai-pill ${tier === tk ? 'is-active' : ''}" data-tier-btn="${tk}">
            ${esc(t(`dataAI.tier.${tk}`))}
          </button>`
        ).join('')}
        <span class="data-ai-transport__sep"></span>
        <button type="button" class="data-ai-pill ${viewMode === 'trace' ? 'is-active' : ''}" data-view-mode="trace">${esc(t('dataAI.topic.traceView'))}</button>
        <button type="button" class="data-ai-pill ${viewMode === 'arch' ? 'is-active' : ''}" data-view-mode="arch">${esc(t('dataAI.topic.archView'))}</button>
        <button type="button" class="data-ai-pill data-ai-pill--accent" data-act="open-loom">${esc(t('dataAI.topic.loomBtn'))}</button>
        <button type="button" class="data-ai-pill data-ai-pill--accent" data-act="quiz-me" title="Launch contextual 3-question 3D Tutor Quiz via ⌘K">🎓 Quiz Me</button>
        <button type="button" class="data-ai-pill ${showPortals ? 'is-active' : ''}" data-act="toggle-portals">${esc(t('dataAI.topic.portalsToggle'))}</button>
      `
          : ''
      }
    `;

    // 2. Render Collapsible Tabbed Inspector Drawer
    this.drawerEl.classList.toggle('is-collapsed', this.collapsed);

    let tabBody = '';
    if (loading) {
      tabBody = `<p class="data-ai-desc">Loading bespoke 3D module & locale pack…</p>`;
    } else if (!isLive) {
      tabBody = `
        <div class="data-ai-card">
          <div class="data-ai-card__head">
            <strong>${esc(title)}</strong>
            <span class="data-ai-badge data-ai-badge--planned">
              ${esc(t('dataAI.group.comingSoon', { wave: manifestTopic?.wave || 1 }))}
            </span>
          </div>
          <p class="data-ai-desc">${esc(manifestTopic?.fallbackSummary || '')}</p>
        </div>
        ${this._renderLinksSection(relatedPortals)}
      `;
    } else if (tab === 'code') {
      const codeLines = tierData?.codeLines || [];
      const activeLineIdx = activeStep?.codeLine ?? 0;
      tabBody = `
        <p class="data-ai-desc">${esc(tierData?.summary || topic.summary || '')}</p>
        <div class="data-ai-stat-strip">
          ${(sim.metrics || [])
            .map(
              (m) => `
            <div class="data-ai-metric">
              <span class="data-ai-metric__label">${esc(m.label)}</span>
              <span class="data-ai-metric__val">${esc(m.value)}</span>
            </div>`
            )
            .join('')}
        </div>
        ${
          activeStep
            ? `
          <div class="data-ai-card">
            <div class="data-ai-card__head">
              <strong>Step ${stepIndex + 1}/${steps.length} · ${esc(activeStep.label)}</strong>
              ${
                topic.sandbox
                  ? `<button type="button" class="data-ai-badge data-ai-badge--action" data-tab="sandbox">${esc(
                      t('dataAI.topic.sandboxBadge', { runtime: topic.sandbox.runtime.toUpperCase() })
                    )}</button>`
                  : ''
              }
            </div>
            <p class="data-ai-desc">${esc(activeStep.detail || '')}</p>
          </div>`
            : ''
        }
        <pre class="data-ai-code">${codeLines
          .map(
            (line, i) =>
              `<div class="data-ai-code-line ${i === activeLineIdx ? 'is-active' : ''}"><span class="data-ai-code-line__num">${i + 1}</span><span>${esc(line)}</span></div>`
          )
          .join('')}</pre>
      `;
    } else if (tab === 'params') {
      tabBody = `
        <div class="data-ai-stat-strip">
          ${(sim.metrics || [])
            .map(
              (m) => `
            <div class="data-ai-metric">
              <span class="data-ai-metric__label">${esc(m.label)}</span>
              <span class="data-ai-metric__val">${esc(m.value)}</span>
            </div>`
            )
            .join('')}
        </div>
        <div class="data-ai-card">
          ${(topic.params || [])
            .map((p) => {
              const curVal = params[p.id] ?? p.default;
              if (p.kind === 'enum') {
                return `
                  <label class="data-ai-param">
                    <span class="data-ai-param__top"><span>${esc(p.label)}</span></span>
                    <select data-param-id="${esc(p.id)}">
                      ${(p.options || [])
                        .map(
                          (opt) =>
                            `<option value="${opt.value}" ${Number(curVal) === Number(opt.value) ? 'selected' : ''}>${esc(opt.label)}</option>`
                        )
                        .join('')}
                    </select>
                  </label>`;
              }
              return `
                <label class="data-ai-param">
                  <span class="data-ai-param__top"><span>${esc(p.label)}</span><strong>${curVal}</strong></span>
                  <input type="range" data-param-id="${esc(p.id)}" min="${p.min}" max="${p.max}" step="${p.step}" value="${curVal}" />
                </label>`;
            })
            .join('')}
        </div>
      `;
    } else if (tab === 'challenge') {
      const ch = tierData?.challenge;
      tabBody = `
        <div class="data-ai-card">
          <div class="data-ai-card__head">
            <span class="data-ai-badge ${ch?.type === 'fix' ? 'data-ai-badge--warn' : ''}">
              ${esc(ch?.type === 'fix' ? t('dataAI.topic.fixBadge') : t('dataAI.topic.predictBadge'))}
            </span>
            ${isTierSolved ? `<span class="data-ai-badge">${esc(t('dataAI.topic.masteredBadge'))}</span>` : ''}
          </div>
          <p class="data-ai-desc">${esc(ch?.prompt || '')}</p>
          ${
            ch?.type === 'predict'
              ? `
            <div class="data-ai-list">
              ${(ch.choices || [])
                .map(
                  (c) => `
                <button type="button" class="data-ai-choice ${this.pickedChoiceId === c.id ? 'is-picked' : ''}" data-choice-id="${esc(c.id)}">
                  ${esc(c.label)}
                </button>`
                )
                .join('')}
            </div>`
              : `
            <div class="data-ai-stat-strip">
              ${(sim.metrics || [])
                .slice(0, 4)
                .map(
                  (m) => `
                <div class="data-ai-metric">
                  <span class="data-ai-metric__label">${esc(m.label)}</span>
                  <span class="data-ai-metric__val">${esc(m.value)}</span>
                </div>`
                )
                .join('')}
            </div>`
          }
          <button type="button" class="data-ai-btn" data-act="verify-challenge">
            ${esc(t('dataAI.topic.checkAnswer'))}
          </button>
          ${
            this.challengeFeedback
              ? `<div class="data-ai-feedback ${this.challengeFeedback.correct ? 'is-ok' : 'is-err'}">${esc(this.challengeFeedback.feedback)}</div>`
              : ''
          }
        </div>
      `;
    } else if (tab === 'sandbox') {
      tabBody = this._renderSandboxSection(topic, sandboxState);
    } else {
      tabBody = this._renderLinksSection(relatedPortals);
    }

    const tabs = [
      { id: 'code', label: t('dataAI.topic.tabCode') },
      { id: 'params', label: t('dataAI.topic.tabParams') },
      { id: 'challenge', label: t('dataAI.topic.tabChallenge') },
      ...(topic?.sandbox ? [{ id: 'sandbox', label: t('dataAI.topic.tabSandbox') }] : []),
      { id: 'links', label: t('dataAI.topic.tabLinks') },
    ];

    this.drawerEl.innerHTML = `
      <div class="data-ai-hud__head">
        <div class="data-ai-hud__title-wrap">
          <span class="data-ai-hud__eyebrow">${esc(t(`dataAI.tier.${tier}`))} · ${mastery ? `${mastery.solvedCount}/3 ★` : ''}</span>
          <h2 class="data-ai-hud__title">${esc(title)}</h2>
        </div>
        <button type="button" class="data-ai-hud__collapse" data-act="toggle-collapse">
          ${this.collapsed ? '＋' : '—'}
        </button>
      </div>
      <div class="data-ai-hud__body">
        ${
          isLive
            ? `
          <div class="data-ai-pills">
            ${tabs
              .map(
                (tb) => `
              <button type="button" class="data-ai-pill ${tab === tb.id ? 'is-active' : ''}" data-tab="${tb.id}">
                ${esc(tb.label)}
              </button>`
              )
              .join('')}
          </div>`
            : ''
        }
        ${tabBody}
      </div>
    `;
  }

  _renderSandboxSection(topic, sandboxState) {
    const sb = topic?.sandbox;
    if (!sb) return '';
    const meta = getSandboxRuntimeMeta(sb.runtime);
    const runtimeLabel = meta?.label || sb.runtime.toUpperCase();
    const sizeHint = meta?.approxSizeMb || '~15 MB';
    const runtimeReady = Boolean(sandboxState?.runtimeReady);
    const runtimeLoading = Boolean(sandboxState?.runtimeLoading);
    const running = Boolean(sandboxState?.running);
    const busy = runtimeLoading || running;
    const code = sandboxState?.code ?? sb.runnableCode ?? '';
    const result = sandboxState?.result || null;

    const runBtnLabel = runtimeLoading
      ? t('dataAI.topic.sandboxLoading', { runtime: runtimeLabel })
      : running
      ? t('dataAI.topic.sandboxRunning')
      : runtimeReady
      ? t('dataAI.topic.sandboxRunHot')
      : t('dataAI.topic.sandboxLoadAndRun', { runtime: runtimeLabel });

    let outputHtml = '';
    if (result) {
      const checkBadge = result.ok
        ? result.checkPassed
          ? `<span class="data-ai-badge">${esc(t('dataAI.topic.sandboxCheckPass'))}</span>`
          : `<span class="data-ai-badge data-ai-badge--planned">${esc(
              t('dataAI.topic.sandboxCheckExpected', { token: result.expectedCheck })
            )}</span>`
        : `<span class="data-ai-badge data-ai-badge--warn">${esc(t('dataAI.topic.sandboxError'))}</span>`;

      const tableHtml =
        result.columns?.length > 0
          ? `
            <div class="data-ai-sandbox-table-wrap">
              <table class="data-ai-sandbox-table">
                <thead>
                  <tr>${result.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>
                </thead>
                <tbody>
                  ${result.rows
                    .map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`)
                    .join('')}
                </tbody>
              </table>
            </div>`
          : '';

      const stdoutHtml =
        result.stdout && (!result.columns?.length || result.runtime === 'pyodide')
          ? `<pre class="data-ai-sandbox-out">${esc(result.stdout)}</pre>`
          : result.stdout
          ? `<div class="data-ai-row-btn__sub">${esc(result.stdout)}</div>`
          : '';

      const errHtml = result.error
        ? `<pre class="data-ai-sandbox-err">${esc(result.error)}</pre>`
        : result.stderr
        ? `<pre class="data-ai-sandbox-err">${esc(result.stderr)}</pre>`
        : '';

      outputHtml = `
        <div class="data-ai-card data-ai-sandbox-result">
          <div class="data-ai-card__head">
            <strong>${esc(
              result.ok
                ? t('dataAI.topic.sandboxExecutedMs', { ms: result.elapsedMs })
                : t('dataAI.topic.sandboxFailed')
            )}</strong>
            ${checkBadge}
          </div>
          ${tableHtml}
          ${stdoutHtml}
          ${errHtml}
        </div>
      `;
    }

    return `
      <div class="data-ai-card">
        <div class="data-ai-card__head">
          <span class="data-ai-badge ${runtimeReady ? '' : 'data-ai-badge--planned'}">${esc(runtimeLabel)}</span>
          <span class="data-ai-row-btn__sub" style="margin:0;">${esc(
            runtimeReady
              ? t('dataAI.topic.sandboxWarm')
              : t('dataAI.topic.sandboxOptInSize', { size: sizeHint })
          )}</span>
        </div>
        ${
          !runtimeReady
            ? `<p class="data-ai-desc">${esc(
                t('dataAI.topic.sandboxConsent', { runtime: runtimeLabel, size: sizeHint })
              )}</p>`
            : ''
        }
        ${
          sb.seedData
            ? `
          <details class="data-ai-sandbox-seed">
            <summary>${esc(t('dataAI.topic.sandboxSeedLabel'))}</summary>
            <pre class="data-ai-code">${esc(sb.seedData)}</pre>
          </details>`
            : ''
        }
        <label class="data-ai-param">
          <span class="data-ai-param__top">
            <span>${esc(t('dataAI.topic.sandboxEditorLabel', { lang: meta?.langLabel || sb.runtime }))}</span>
            <span>Ctrl/⌘+↵</span>
          </span>
          <textarea class="data-ai-sandbox-editor" data-sandbox-editor rows="6" spellcheck="false">${esc(code)}</textarea>
        </label>
        <div class="data-ai-sandbox-actions">
          <button type="button" class="data-ai-btn" data-act="run-sandbox" ${busy ? 'disabled' : ''}>
            ${esc(runBtnLabel)}
          </button>
          <button type="button" class="data-ai-btn data-ai-btn--ghost" data-act="reset-sandbox" ${busy ? 'disabled' : ''}>
            ${esc(t('dataAI.topic.sandboxReset'))}
          </button>
        </div>
      </div>
      ${outputHtml}
    `;
  }

  _renderLinksSection(relatedPortals = []) {
    const topicPortals = relatedPortals.filter((p) => !p.isStructureLink);
    const structPortals = relatedPortals.filter((p) => p.isStructureLink);

    return `
      <div>
        <div class="data-ai-hud__eyebrow" style="margin-bottom:0.35rem;">${esc(t('dataAI.topic.relatedPortals'))}</div>
        <div class="data-ai-list">
          ${topicPortals
            .map(
              (p) => `
            <button type="button" class="data-ai-row-btn" data-nav-query="${esc(p.query)}">
              <span>
                <strong>${esc(p.glyph)} ${esc(p.title)}</strong>
                <span class="data-ai-row-btn__sub">${esc(p.relationLabel)} · W${p.wave}</span>
              </span>
              <span class="data-ai-badge ${p.status === 'live' ? '' : 'data-ai-badge--planned'}">${p.status === 'live' ? 'LIVE →' : `W${p.wave}`}</span>
            </button>`
            )
            .join('')}
        </div>
      </div>
      ${
        structPortals.length > 0
          ? `
        <div>
          <div class="data-ai-hud__eyebrow" style="margin-bottom:0.35rem;">${esc(t('dataAI.topic.mathFoundations'))}</div>
          <div class="data-ai-list">
            ${structPortals
              .map(
                (p) => `
              <button type="button" class="data-ai-row-btn" data-nav-query="${esc(p.query)}">
                <span>
                  <strong>⬡ ${esc(p.title)}</strong>
                  <span class="data-ai-row-btn__sub">/structures math foundation</span>
                </span>
                <span class="data-ai-badge">OPEN →</span>
              </button>`
              )
              .join('')}
          </div>
        </div>`
          : ''
      }
    `;
  }
}
