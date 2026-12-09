/**
 * GamesHUD — Collapsible Glassmorphic Overlay for the 5-Node 3D Games Hub (/games) (P11.2)
 *
 * Presents all 5 playable projects + live Daily Timed Gauntlet telemetry:
 *  01. Hypergraph Puzzles (/games/puzzles)
 *  02. Silicate / Underfluid (/games/silicate-underfluid) — publicly unveiled with Level 0!
 *  03. DFA Builder (/games/dfa-builder)
 *  04. Game of Life Challenges (/games/cellular-challenges)
 *  05. Nash Equilibrium Duel (/games/nash-duel)
 *  ⚡ Daily Timed Gauntlet (/games/daily-challenge) — streak, score & best-time telemetry
 */

import { PRIVATE_PROTOTYPE_ENABLED } from 'virtual:private-prototype';
import { getPuzzleProgressSnapshot } from '../data/puzzleLadder.js';
import { arcadeStore } from '../math/arcade/arcadeEngines.js';
import { subscribeLocale, t } from '../services/i18n.js';

function formatBestTime(ms) {
  if (!Number.isFinite(ms)) return '—';
  const sec = ms / 1000;
  const mins = Math.floor(sec / 60);
  const rem = (sec - mins * 60).toFixed(1).padStart(4, '0');
  return `${String(mins).padStart(2, '0')}:${rem}`;
}

export const GAMES_ROSTER = Object.freeze([
  {
    id: 'hypergraph-puzzles',
    idx: '01',
    titleKey: 'games.puzzlesTitle',
    titleFallback: 'Hypergraph Puzzles',
    shortFallback: '12-Stage 3D Constellation',
    descKey: 'games.puzzlesDesc',
    descFallback:
      'Construct target T₀ hypergraphs across 12 progressive stages grouped in 4 PCA 3D tier envelopes.',
    ctaKey: 'games.enterPuzzles',
    ctaFallback: 'Enter Puzzle Constellation →',
    route: '/games/puzzles',
    accent: '#34d399',
  },
  {
    id: 'silicate-underfluid',
    idx: '02',
    titleKey: 'p11.games.silicateTitle',
    titleFallback: 'Silicate // Underfluid',
    shortFallback: '3D Action RPG + Level 0',
    descKey: 'p11.games.silicateDesc',
    descFallback:
      'Command a non-humanoid silicate organism & 3-drone squad across Underfluid, Volcanic Atoll & Sky Spires — featuring a dedicated 15-step Level 0 Calibration Chamber.',
    ctaKey: 'p11.games.launchSilicate',
    ctaFallback: 'Launch Silicate // Underfluid →',
    route: '/games/silicate-underfluid',
    accent: '#22d3ee',
  },
  {
    id: 'dfa-builder',
    idx: '03',
    titleKey: 'p11.arcade.dfaTitle',
    titleFallback: 'DFA Builder',
    shortFallback: '6 Automata Stages',
    descKey: 'p11.games.dfaDesc',
    descFallback:
      'Wire deterministic finite-state machines in 3D space to accept formal binary languages with animated tape verification and par-state bonuses.',
    ctaKey: 'p11.games.playDfa',
    ctaFallback: 'Play DFA Builder →',
    route: '/games/dfa-builder',
    accent: '#38bdf8',
  },
  {
    id: 'cellular-challenges',
    idx: '04',
    titleKey: 'p11.arcade.cellularTitle',
    titleFallback: 'Game of Life Challenges',
    shortFallback: '6 Emergence Stages',
    descKey: 'p11.games.cellularDesc',
    descFallback:
      'Seed minimal 3D cellular automata boards to ignite target beacons, stabilize fortresses, launch gliders, and trigger population surges.',
    ctaKey: 'p11.games.playCellular',
    ctaFallback: 'Play Cellular Challenges →',
    route: '/games/cellular-challenges',
    accent: '#a78bfa',
  },
  {
    id: 'nash-duel',
    idx: '05',
    titleKey: 'p11.arcade.nashTitle',
    titleFallback: 'Nash Equilibrium Duel',
    shortFallback: '6 Game-Theory Stages',
    descKey: 'p11.games.nashDesc',
    descFallback:
      'Inspect 3D payoff landscapes to lock pure Nash equilibria, payoff-dominant coordinations, and exact mixed-strategy indifference probabilities.',
    ctaKey: 'p11.games.playNash',
    ctaFallback: 'Play Nash Duel →',
    route: '/games/nash-duel',
    accent: '#fb7185',
  },
]);

export class GamesHUD {
  constructor({
    onSelectProject,
    onEnterPuzzleHub,
    onLaunchSilicate,
    onLaunchArcade,
    onLaunchDailyGauntlet,
    onLaunchPrivatePrototype,
  } = {}) {
    this.callbacks = {
      onSelectProject: typeof onSelectProject === 'function' ? onSelectProject : null,
      onEnterPuzzleHub: typeof onEnterPuzzleHub === 'function' ? onEnterPuzzleHub : null,
      onLaunchSilicate: typeof onLaunchSilicate === 'function' ? onLaunchSilicate : null,
      onLaunchArcade: typeof onLaunchArcade === 'function' ? onLaunchArcade : null,
      onLaunchDailyGauntlet: typeof onLaunchDailyGauntlet === 'function' ? onLaunchDailyGauntlet : null,
      onLaunchPrivatePrototype:
        typeof onLaunchPrivatePrototype === 'function' ? onLaunchPrivatePrototype : null,
    };

    this.selectedProjectId = 'hypergraph-puzzles';
    this.progress = getPuzzleProgressSnapshot();
    this.arcadeSnap = arcadeStore.getSnapshot();
    this.collapsed = typeof window !== 'undefined' ? window.innerWidth <= 860 : false;
    this._userToggledCollapse = false;

    this._buildDOM();
    this._render();
    this._unsubLocale = subscribeLocale(() => this._render());
    this._unsubArcade = arcadeStore.subscribe((snap) => {
      this.arcadeSnap = snap;
      if (!this.root.hidden) this._render();
    });
  }

  _buildDOM() {
    this.root = document.createElement('aside');
    this.root.className = 'games-hud';
    this.root.hidden = true;
    this.root.setAttribute('aria-label', 'Games Hub Controls');

    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.root.addEventListener('click', (e) => e.stopPropagation());
    this.root.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });

    document.body.appendChild(this.root);
  }

  show() {
    this.progress = getPuzzleProgressSnapshot();
    this.arcadeSnap = arcadeStore.getSnapshot();
    if (!this._userToggledCollapse && typeof window !== 'undefined') {
      this.collapsed = window.innerWidth <= 860;
    }
    this.root.hidden = false;
    this._render();
  }

  hide() {
    this.root.hidden = true;
  }

  setSelectedProject(projectId) {
    if (!projectId) return;
    if (!GAMES_ROSTER.some((g) => g.id === projectId)) return;
    this.selectedProjectId = projectId;
    this._render();
  }

  setProgress(progressSnap) {
    this.progress = progressSnap || getPuzzleProgressSnapshot();
    if (!this.root.hidden) {
      this._render();
    }
  }

  _getSubtextForProject(proj) {
    const p = this.progress;
    const a = this.arcadeSnap;
    if (proj.id === 'hypergraph-puzzles') {
      return `${p.solvedCount}/${p.total} stages solved`;
    }
    if (proj.id === 'silicate-underfluid') {
      return 'Tri-Biome RPG · Level 0';
    }
    const c = a.counts?.[proj.id];
    if (c) return `${c.solved}/${c.total} stages solved`;
    return proj.shortFallback;
  }

  _getPercentForProject(proj) {
    if (proj.id === 'hypergraph-puzzles') return this.progress.percent;
    const c = this.arcadeSnap.counts?.[proj.id];
    if (c && c.total > 0) return Math.round((c.solved / c.total) * 100);
    return 100;
  }

  _render() {
    const p = this.progress;
    const a = this.arcadeSnap;
    const daily = a.daily;
    const activeProj =
      GAMES_ROSTER.find((g) => g.id === this.selectedProjectId) || GAMES_ROSTER[0];
    const pct = this._getPercentForProject(activeProj);

    this.root.classList.toggle('is-collapsed', this.collapsed);

    const devButtonMarkup = PRIVATE_PROTOTYPE_ENABLED
      ? `<button type="button" class="games-hud__btn games-hud__btn--dev" data-action="launch-dev-proto">[LOCAL DEV] Launch Private Build &rarr;</button>`
      : '';

    const rosterMarkup = GAMES_ROSTER.map((proj) => {
      const isSelected = proj.id === activeProj.id;
      return `
        <button
          type="button"
          class="games-hud__item ${isSelected ? 'is-active' : ''}"
          data-project="${proj.id}"
          role="tab"
          aria-selected="${String(isSelected)}"
        >
          <span class="games-hud__idx">${proj.idx}</span>
          <span class="games-hud__item-text">
            <strong>${t(proj.titleKey, null, proj.titleFallback)}</strong>
            <small>${this._getSubtextForProject(proj)}</small>
          </span>
          <span class="games-hud__dot games-hud__dot--live" style="background:${proj.accent}"></span>
        </button>
      `;
    }).join('');

    const detailMeta =
      activeProj.id === 'hypergraph-puzzles'
        ? t('games.solvedMeta', { solved: p.solvedCount, total: p.total, strict: p.strictCount })
        : this._getSubtextForProject(activeProj);

    this.root.innerHTML = `
      <div class="games-hud__header">
        <div>
          <span class="games-hud__eyebrow">${t('games.hubTitle')}</span>
          <h2 class="games-hud__title">${t('scene.Games.title')}</h2>
        </div>
        <button
          type="button"
          class="games-hud__collapse-btn"
          data-action="toggle-collapse"
          aria-expanded="${String(!this.collapsed)}"
          title="${this.collapsed ? 'Expand Games Hub panel' : 'Collapse Games Hub panel'}"
        >
          ${this.collapsed ? 'Expand +' : 'Minimize &minus;'}
        </button>
      </div>
      <div class="games-hud__body" ${this.collapsed ? 'hidden' : ''}>
        <div class="games-hud__detail" style="border-color:rgba(251,191,36,0.45);margin-bottom:0.5rem;">
          <div class="games-hud__detail-top">
            <span class="games-hud__badge games-hud__badge--live" style="color:#fbbf24;border-color:rgba(251,191,36,0.5);">⚡ DAILY GAUNTLET</span>
            <span class="games-hud__meta">${daily.todayKey} · 🔥 ${daily.currentStreak}d</span>
          </div>
          <p class="games-hud__detail-desc" style="margin:0.25rem 0 0.4rem;">
            3-Stage Timed Gauntlet (DFA → Cellular → Nash) · Best Score: <strong>${daily.bestScore || 0}</strong> · Best Time: <strong>${formatBestTime(daily.bestTimeMs)}</strong>
          </p>
          <button type="button" class="games-hud__btn games-hud__btn--primary" data-action="launch-daily">
            ${daily.completedToday ? '⚡ Replay Today’s Gauntlet →' : '⚡ Start Daily Timed Gauntlet →'}
          </button>
        </div>

        <div class="games-hud__roster" role="tablist" aria-label="Playable projects">
          ${rosterMarkup}
        </div>

        <div class="games-hud__detail">
          <div class="games-hud__detail-top">
            <span class="games-hud__badge games-hud__badge--live">${t('games.playable')}</span>
            <span class="games-hud__meta">${detailMeta}</span>
          </div>
          <h3 class="games-hud__detail-title">${t(activeProj.titleKey, null, activeProj.titleFallback)}</h3>
          <p class="games-hud__detail-desc">${t(activeProj.descKey, null, activeProj.descFallback)}</p>
          ${
            activeProj.id !== 'silicate-underfluid'
              ? `<div class="games-hud__progress-track" aria-hidden="true">
                  <div class="games-hud__progress-fill" style="width:${pct}%;"></div>
                </div>`
              : ''
          }
          <button type="button" class="games-hud__btn games-hud__btn--primary" data-action="launch-selected" data-target="${activeProj.id}">
            ${t(activeProj.ctaKey, null, activeProj.ctaFallback)}
          </button>
          ${devButtonMarkup}
        </div>
      </div>
    `;

    this.root.querySelector('[data-action="toggle-collapse"]')?.addEventListener('click', () => {
      this._userToggledCollapse = true;
      this.collapsed = !this.collapsed;
      this._render();
    });

    this.root.querySelectorAll('[data-project]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.project;
        this.selectedProjectId = id;
        this._render();
        this.callbacks.onSelectProject?.(id);
      });
    });

    this.root.querySelector('[data-action="launch-daily"]')?.addEventListener('click', () => {
      this.callbacks.onLaunchDailyGauntlet?.();
    });

    this.root.querySelector('[data-action="launch-selected"]')?.addEventListener('click', (e) => {
      const target = e.currentTarget?.dataset?.target || this.selectedProjectId;
      if (target === 'hypergraph-puzzles') {
        this.callbacks.onEnterPuzzleHub?.();
      } else if (target === 'silicate-underfluid') {
        this.callbacks.onLaunchSilicate?.();
      } else {
        this.callbacks.onLaunchArcade?.(target);
      }
    });

    this.root.querySelector('[data-action="launch-dev-proto"]')?.addEventListener('click', () => {
      this.callbacks.onLaunchPrivatePrototype?.();
    });
  }

  dispose() {
    this._unsubLocale?.();
    this._unsubArcade?.();
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
  }
}
