/**
 * ArcadeHUD — Glassmorphic Interactive Controls for Math & CS Mini-Games & Daily Gauntlet (P11.2)
 */

import '../styles/arcade-hud.css';
import {
  CELLULAR_STAGES,
  DFA_STAGES,
  NASH_STAGES,
  arcadeStore,
  countLiveCells,
} from '../math/arcade/arcadeEngines.js';
import { subscribeLocale, t } from '../services/i18n.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatMs(ms) {
  const sec = Math.max(0, ms / 1000);
  const mins = Math.floor(sec / 60);
  const rem = (sec - mins * 60).toFixed(1).padStart(4, '0');
  return `${String(mins).padStart(2, '0')}:${rem}`;
}

export class ArcadeHUD {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.root = null;
    this._mounted = false;
    this.collapsed = typeof window !== 'undefined' ? window.innerWidth <= 860 : false;
    this._userToggledCollapse = false;
    this.state = null;
    this._unsubLocale = null;
    this._unsubStore = null;
  }

  mount() {
    if (this._mounted) return;
    if (!this._userToggledCollapse && typeof window !== 'undefined') {
      this.collapsed = window.innerWidth <= 860;
    }
    this.root = document.createElement('aside');
    this.root.className = 'arcade-hud';
    this.root.setAttribute('aria-label', 'Math and CS Arcade Controls');
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.root.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    this.root.addEventListener('click', (e) => {
      e.stopPropagation();
      this._handleClick(e);
    });
    this.root.addEventListener('change', (e) => {
      e.stopPropagation();
      this._handleChange(e);
    });
    this.root.addEventListener('input', (e) => {
      e.stopPropagation();
      if (e.target.matches('[data-nash-prob]')) {
        const val = Number(e.target.value) / 100;
        const readout = this.root?.querySelector('[data-nash-prob-val]');
        if (readout) readout.textContent = `${Math.round(val * 100)}%`;
        this.cb.onNashProbChange?.(val);
      }
    });
    document.body.appendChild(this.root);
    this._mounted = true;

    this._unsubLocale = subscribeLocale(() => this.render());
    this._unsubStore = arcadeStore.subscribe(() => this.render());
    this.render();
  }

  unmount() {
    this._unsubLocale?.();
    this._unsubLocale = null;
    this._unsubStore?.();
    this._unsubStore = null;
    if (this.root && this.root.parentNode) this.root.parentNode.removeChild(this.root);
    this.root = null;
    this._mounted = false;
  }

  dispose() {
    this.unmount();
  }

  setState(nextState) {
    this.state = nextState;
    if (this._mounted) this.render();
  }

  updateTimerDisplay(elapsedMs) {
    const el = this.root?.querySelector('[data-gauntlet-timer]');
    if (el) el.textContent = formatMs(elapsedMs);
  }

  getReservedRightWidth(viewportWidth = window.innerWidth) {
    if (!this._mounted || this.collapsed || viewportWidth <= 860) return 0;
    return Math.min(440, viewportWidth * 0.4) + 28;
  }

  _handleClick(e) {
    if (e.target.closest('[data-arc-collapse]')) {
      this._userToggledCollapse = true;
      this.collapsed = !this.collapsed;
      this.render();
      this.cb.onLayoutChange?.(true);
      return;
    }
    if (e.target.closest('[data-arc-back]')) {
      this.cb.onBackGames?.();
      return;
    }
    const stageBtn = e.target.closest('[data-arc-stage]');
    if (stageBtn) {
      this.cb.onSelectStage?.(Number(stageBtn.dataset.arcStage));
      return;
    }
    const acceptBtn = e.target.closest('[data-dfa-accept]');
    if (acceptBtn) {
      this.cb.onToggleDfaAccept?.(Number(acceptBtn.dataset.dfaAccept));
      return;
    }
    if (e.target.closest('[data-dfa-add-state]')) {
      this.cb.onAddDfaState?.();
      return;
    }
    if (e.target.closest('[data-dfa-verify]')) {
      this.cb.onVerify?.();
      return;
    }
    if (e.target.closest('[data-arc-reset]')) {
      this.cb.onReset?.();
      return;
    }
    if (e.target.closest('[data-arc-next]')) {
      this.cb.onNextStage?.();
      return;
    }
    const cellBtn = e.target.closest('[data-life-cell]');
    if (cellBtn) {
      this.cb.onToggleLifeCell?.(Number(cellBtn.dataset.r), Number(cellBtn.dataset.c));
      return;
    }
    const nashBtn = e.target.closest('[data-nash-cell]');
    if (nashBtn) {
      this.cb.onSelectNashCell?.(Number(nashBtn.dataset.r), Number(nashBtn.dataset.c));
      return;
    }
    if (e.target.closest('[data-arc-hint]')) {
      this.cb.onToggleHint?.();
    }
  }

  _handleChange(e) {
    const sel = e.target.closest('[data-dfa-trans]');
    if (sel) {
      const stateId = Number(sel.dataset.stateId);
      const sym = sel.dataset.sym;
      this.cb.onSetDfaTransition?.(stateId, sym, Number(sel.value));
    }
  }

  render() {
    if (!this._mounted || !this.root || !this.state) return;
    const s = this.state;
    const snap = arcadeStore.getSnapshot();
    const activeEngine = s.activeEngine; // 'dfa-builder' | 'cellular-challenges' | 'nash-duel'
    const isDaily = s.mode === 'daily-challenge';

    const modeTitle = isDaily
      ? t('p11.arcade.dailyTitle', null, 'Daily Timed Gauntlet')
      : activeEngine === 'dfa-builder'
        ? t('p11.arcade.dfaTitle', null, 'DFA Builder')
        : activeEngine === 'cellular-challenges'
          ? t('p11.arcade.cellularTitle', null, 'Game of Life Challenges')
          : t('p11.arcade.nashTitle', null, 'Nash Equilibrium Duel');

    if (this.collapsed) {
      this.root.innerHTML = `
        <div class="arcade-panel is-collapsed">
          <div class="arcade-topbar">
            <span class="arcade-eyebrow">${esc(modeTitle)}</span>
            <button type="button" class="arcade-btn" data-arc-collapse>Expand +</button>
          </div>
        </div>
      `;
      return;
    }

    const stagesList =
      activeEngine === 'dfa-builder'
        ? DFA_STAGES
        : activeEngine === 'cellular-challenges'
          ? CELLULAR_STAGES
          : NASH_STAGES;
    const solvedIds = new Set(snap.solvedByMode[activeEngine] || []);

    let workspaceHtml = '';
    if (activeEngine === 'dfa-builder' && s.dfa) {
      const states = s.dfa.states || [];
      workspaceHtml = `
        <table class="arcade-dfa-table">
          <thead>
            <tr><th>State</th><th>Accept</th><th>On 0</th><th>On 1</th></tr>
          </thead>
          <tbody>
            ${states
              .map(
                (st) => `
              <tr>
                <td><strong>${esc(st.label)}${st.id === s.dfa.start ? ' ▶' : ''}</strong></td>
                <td>
                  <button type="button" class="arcade-pill ${st.accept ? 'is-solved' : ''}" data-dfa-accept="${st.id}">
                    ${st.accept ? '✓ ACCEPT' : '○ REJECT'}
                  </button>
                </td>
                <td>
                  <select data-dfa-trans data-state-id="${st.id}" data-sym="0">
                    ${states.map((tSt) => `<option value="${tSt.id}" ${st.on0 === tSt.id ? 'selected' : ''}>${esc(tSt.label)}</option>`).join('')}
                  </select>
                </td>
                <td>
                  <select data-dfa-trans data-state-id="${st.id}" data-sym="1">
                    ${states.map((tSt) => `<option value="${tSt.id}" ${st.on1 === tSt.id ? 'selected' : ''}>${esc(tSt.label)}</option>`).join('')}
                  </select>
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
        <div class="arcade-actions">
          <button type="button" class="arcade-btn arcade-btn--primary" data-dfa-verify>▶ ${esc(t('p11.arcade.verify', null, 'Verify & Run Tape'))}</button>
          ${states.length < (s.stage?.maxStates || 4) ? `<button type="button" class="arcade-btn" data-dfa-add-state>+ State</button>` : ''}
          <button type="button" class="arcade-btn" data-arc-reset>↺ Reset</button>
        </div>
        ${
          s.evalResult?.results
            ? `
          <div class="arcade-tests">
            ${s.evalResult.results
              .map(
                (r) => `
              <span class="arcade-test-chip ${r.passed ? 'is-pass' : 'is-fail'}">
                "${esc(r.input || 'ε')}" ${r.expect ? '✓' : '✕'}
              </span>
            `
              )
              .join('')}
          </div>
        `
            : ''
        }
      `;
    } else if (activeEngine === 'cellular-challenges' && s.lifeGrid) {
      const stage = s.stage;
      const beaconSet = new Set((stage?.beacons || []).map(([r, c]) => `${r},${c}`));
      const seedCount = countLiveCells(s.lifeGrid);
      const cells = [];
      for (let r = 0; r < s.lifeGrid.length; r += 1) {
        for (let c = 0; c < s.lifeGrid[r].length; c += 1) {
          const alive = Boolean(s.lifeGrid[r][c]);
          const isBeacon = beaconSet.has(`${r},${c}`);
          const inZone = stage?.seedZone ? r <= stage.seedZone.maxRow && c <= stage.seedZone.maxCol : false;
          cells.push(
            `<button type="button" class="arcade-life-cell ${alive ? 'is-alive' : ''} ${isBeacon ? 'is-beacon' : ''} ${inZone ? 'is-zone' : ''}" data-life-cell data-r="${r}" data-c="${c}" title="Row ${r}, Col ${c}"></button>`
          );
        }
      }
      workspaceHtml = `
        <div class="arcade-eyebrow">SEED BUDGET: ${seedCount} / ${stage?.maxSeedCells || 6} · CLICK 3D BOARD OR GRID</div>
        <div class="arcade-life-grid">${cells.join('')}</div>
        <div class="arcade-actions">
          <button type="button" class="arcade-btn arcade-btn--primary" data-dfa-verify>▶ ${esc(t('p11.arcade.simulate', null, 'Simulate & Verify'))}</button>
          <button type="button" class="arcade-btn" data-arc-reset>↺ Clear</button>
        </div>
      `;
    } else if (activeEngine === 'nash-duel' && s.stage) {
      const st = s.stage;
      const isMixed = st.kind === 'mixed';
      workspaceHtml = `
        <table class="arcade-nash-table">
          <thead>
            <tr>
              <th>Row \\ Col</th>
              ${st.colLabels.map((c) => `<th>${esc(c)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${st.rowLabels
              .map(
                (rLab, r) => `
              <tr>
                <th>${esc(rLab)}</th>
                ${st.colLabels
                  .map((_, c) => {
                    const pair = st.payoffs[r][c];
                    const selected = !isMixed && s.nashRow === r && s.nashCol === c;
                    return `
                      <td>
                        <button type="button" class="arcade-nash-cell ${selected ? 'is-selected' : ''}" data-nash-cell data-r="${r}" data-c="${c}">
                          (${pair[0]}, ${pair[1]})
                        </button>
                      </td>
                    `;
                  })
                  .join('')}
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
        ${
          isMixed
            ? `
          <div>
            <div class="arcade-eyebrow">ROW MIXED PROBABILITY p(${esc(st.rowLabels[0])}): <span data-nash-prob-val>${Math.round((s.nashProb ?? 0.5) * 100)}%</span></div>
            <input type="range" min="0" max="100" step="2" value="${Math.round((s.nashProb ?? 0.5) * 100)}" data-nash-prob style="width:100%;" />
          </div>
        `
            : ''
        }
        <div class="arcade-actions">
          <button type="button" class="arcade-btn arcade-btn--primary" data-dfa-verify>✓ ${esc(t('p11.arcade.lockEquilibrium', null, 'Lock Equilibrium'))}</button>
          <button type="button" class="arcade-btn" data-arc-reset>↺ Reset</button>
        </div>
      `;
    }

    const dailyBanner = isDaily
      ? `
      <div class="arcade-gauntlet-bar">
        <span>⚡ DAILY ${esc(s.dailyDateKey)} · LEG ${s.dailyLegIndex + 1}/3</span>
        <span data-gauntlet-timer>${formatMs(s.dailyElapsedMs || 0)}</span>
      </div>
    `
      : `
      <div class="arcade-stage-pills">
        ${stagesList
          .map(
            (st, idx) => `
          <button type="button" class="arcade-pill ${idx === s.stageIndex ? 'is-active' : ''} ${solvedIds.has(st.id) ? 'is-solved' : ''}" data-arc-stage="${idx}">
            ${solvedIds.has(st.id) ? '✓ ' : ''}0${idx + 1}
          </button>
        `
          )
          .join('')}
      </div>
    `;

    const victoryBanner = s.dailyComplete
      ? `
      <div class="arcade-status is-solved">
        <strong>🏆 DAILY GAUNTLET CLEARED!</strong><br/>
        Time: ${formatMs(s.dailyResult?.elapsedMs || 0)} · Score: ${s.dailyResult?.totalScore || 0} · Streak: 🔥 ${s.dailyResult?.streak || 1} day(s)
      </div>
    `
      : '';

    this.root.innerHTML = `
      <div class="arcade-panel">
        <div class="arcade-topbar">
          <button type="button" class="arcade-btn" data-arc-back>← ${esc(t('p11.arcade.backGames', null, 'Games Hub'))}</button>
          <button type="button" class="arcade-btn" data-arc-collapse>Minimize −</button>
        </div>
        <div class="arcade-body">
          <div>
            <div class="arcade-eyebrow">${esc(modeTitle)}</div>
            <h2 class="arcade-title">${esc(s.stage?.title || '')}</h2>
            <p class="arcade-goal">${esc(s.stage?.goal || '')}</p>
          </div>
          ${dailyBanner}
          ${victoryBanner}
          ${workspaceHtml}
          ${
            s.statusText
              ? `<div class="arcade-status ${s.solved ? 'is-solved' : ''}">${esc(s.statusText)}</div>`
              : ''
          }
          <div class="arcade-actions">
            <button type="button" class="arcade-btn" data-arc-hint>${s.showHint ? 'Hide Hint' : '💡 Hint'}</button>
            ${
              s.solved && !s.dailyComplete
                ? `<button type="button" class="arcade-btn arcade-btn--primary" data-arc-next>${isDaily ? 'Next Gauntlet Leg →' : 'Next Stage →'}</button>`
                : ''
            }
          </div>
          ${s.showHint && s.stage?.hint ? `<div class="arcade-hint">💡 ${esc(s.stage.hint)}</div>` : ''}
        </div>
      </div>
    `;
  }
}
