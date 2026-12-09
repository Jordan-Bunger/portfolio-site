/**
 * Unified 3D Data Structures Laboratory HUD (P8.1 + P8.2 Interactive Expansion)
 *
 * Progressive-disclosure right drawer hosting:
 *   - Plain-text & Boolean structure search + instant Number Hub jump ("51", "poset AND NOT modular")
 *   - Registered live structure plugins + P8.3–P8.4 roadmap pack slots
 *   - Inspect tab: Curated presets, rich parametric controls (select, range, number, live text,
 *     code upload/editor, toggle, action-buttons), live telemetry readout (Clock/Stopwatch/Timer),
 *     clickable invariants/witnesses, and Workbench deep links
 *   - Soundproof tab: Canonical Soundproof IR axis/theorem readout, Play/Pause, Audition Duality,
 *     audio parameters, and 3D Acoustic Loom jump
 *   - Interop tab: Universal Import, Universal + Plugin-native Export, and live Cross-Structure Conversions
 */

import '../styles/structures-hud.css';
import {
  ROOT_PITCHES,
  SCALE_MODES,
  TIMBRE_PRESETS,
  hypergraphAudio,
} from '../audio/hypergraphAudio.js';
import {
  copyTextToClipboard,
  downloadTextFile,
  getExportFilename,
} from '../math/hypergraphExport.js';
import {
  exportStructureToAdjacencyCSV,
  exportStructureToCSV,
  exportStructureToEnvelopeJSON,
  exportStructureToIncidenceWord,
  parseUniversalStructureImport,
} from '../math/structureInterop.js';
import { searchRegisteredStructures } from '../math/structureSearch.js';
import {
  BINARY_OPERATIONS,
  RELATION_KINDS,
  UNARY_OPERATIONS,
  listRelationsForStructure,
} from '../math/structureOperations.js';
import {
  ROADMAP_STRUCTURE_PACKS,
  STRUCTURE_CATEGORIES,
  structureRegistry,
} from '../math/structures/index.js';
import { subscribeLocale, t } from '../services/i18n.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class StructuresHUD {
  constructor({
    onEnterHub,
    onEnterTypeHub,
    onSelectStructure,
    onSelectPreset,
    onParamChange,
    onPluginAction,
    onSelectWitness,
    onToggleAudio,
    onAuditionDuality,
    onOpenSoundProof,
    onLaunchWorkbench,
    onNavigateQuery,
    onImportInstance,
    onConvertStructure,
    onApplyUnaryOp,
    onApplyBinaryOp,
    onFollowRelation,
    onTabChange,
    onLayoutChange,
  } = {}) {
    this.onEnterHub = onEnterHub;
    this.onEnterTypeHub = onEnterTypeHub;
    this.onSelectStructure = onSelectStructure;
    this.onSelectPreset = onSelectPreset;
    this.onParamChange = onParamChange;
    this.onPluginAction = onPluginAction;
    this.onSelectWitness = onSelectWitness;
    this.onToggleAudio = onToggleAudio;
    this.onAuditionDuality = onAuditionDuality;
    this.onOpenSoundProof = onOpenSoundProof;
    this.onLaunchWorkbench = onLaunchWorkbench;
    this.onNavigateQuery = onNavigateQuery;
    this.onImportInstance = onImportInstance;
    this.onConvertStructure = onConvertStructure;
    this.onApplyUnaryOp = onApplyUnaryOp;
    this.onApplyBinaryOp = onApplyBinaryOp;
    this.onFollowRelation = onFollowRelation;
    this.onTabChange = onTabChange;
    this.onLayoutChange = onLayoutChange;

    this.root = null;
    this._mounted = false;
    this.activeTab = 'inspect'; // 'inspect' | 'soundproof' | 'ops' | 'interop'
    this.collapsed = typeof window !== 'undefined' ? window.innerWidth <= 860 : false;
    this._userToggledCollapse = false;

    this.viewMode = 'hub';
    this.plugin = null;
    this.instance = null;
    this.params = {};
    this.activeWitnessKey = null;
    this.soundproofSpec = null;
    this.isPlaying = false;
    this.auditionPhase = null;
    this._searchQuery = '';
    this._importText = '';
    this._statusMsg = null; // { text, isError }
    this._opsStatus = null; // { formula, summary, isError }
    this._binaryOpId = 'cartesian-product';
    this._binaryTargetId = 'algebra-groups';
    this._selectedCategory = 'all';

    this._unsubAudioState = null;
    this._unsubAudioParams = null;
    this._unsubLocale = null;
    this._unsubRegistry = null;
  }

  mount() {
    if (this._mounted) return;
    if (!this._userToggledCollapse && typeof window !== 'undefined') {
      this.collapsed = window.innerWidth <= 860;
    }

    this.root = document.createElement('div');
    this.root.id = 'structures-hud';
    this.root.className = 'structures-hud';
    document.body.appendChild(this.root);
    this._mounted = true;

    this._unsubAudioState = hypergraphAudio.subscribeState(({ isPlaying, auditionPhase }) => {
      this.isPlaying = Boolean(isPlaying);
      this.auditionPhase = auditionPhase || null;
      this.render();
    });
    this._unsubAudioParams = hypergraphAudio.subscribeParams((params) => {
      if (document.activeElement?.dataset?.stBpm !== undefined) {
        const valEl = this.root?.querySelector('[data-st-bpm-val]');
        if (valEl && params?.bpm !== undefined) valEl.textContent = String(params.bpm);
        return;
      }
      this.render();
    });
    this._unsubLocale = subscribeLocale(() => this.render());
    this._unsubRegistry = structureRegistry.subscribe(() => this.render());

    this.render();
  }

  unmount() {
    this._unsubAudioState?.();
    this._unsubAudioState = null;
    this._unsubAudioParams?.();
    this._unsubAudioParams = null;
    this._unsubLocale?.();
    this._unsubLocale = null;
    this._unsubRegistry?.();
    this._unsubRegistry = null;
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
    this.root = null;
    this._mounted = false;
  }

  dispose() {
    this.unmount();
  }

  getReservedRightWidth(viewportWidth = window.innerWidth) {
    if (!this._mounted || this.collapsed || viewportWidth <= 860) return 0;
    return Math.min(448, viewportWidth * 0.4);
  }

  setTab(tab) {
    const valid = ['inspect', 'soundproof', 'ops', 'interop'];
    const next = valid.includes(tab) ? tab : 'inspect';
    if (next === this.activeTab) return;
    this.activeTab = next;
    this.onTabChange?.(next);
    if (this._mounted) this.render();
  }

  setOpsStatus(info) {
    this._opsStatus = info || null;
    if (this._mounted) this.render();
  }

  setState({ viewMode, plugin, instance, params, activeWitnessKey, soundproofSpec, tab, preserveFocus = false } = {}) {
    if (viewMode !== undefined) this.viewMode = viewMode;
    if (plugin !== undefined) this.plugin = plugin;
    if (instance !== undefined) this.instance = instance;
    if (params !== undefined) this.params = { ...params };
    if (activeWitnessKey !== undefined) this.activeWitnessKey = activeWitnessKey;
    if (soundproofSpec !== undefined) this.soundproofSpec = soundproofSpec;
    if (tab && ['inspect', 'soundproof', 'ops', 'interop'].includes(tab)) {
      this.activeTab = tab;
    }
    this.isPlaying = hypergraphAudio.isPlaying;
    if (!this._mounted) return;
    if (preserveFocus && this._updateInvariantsAndHeroInPlace()) {
      return;
    }
    this.render();
  }

  /**
   * Fast DOM-patching update for live ticking Clock / Stopwatch / Timer readouts
   * without tearing down inputs or buttons!
   */
  updateLiveReadout(readout) {
    if (!this._mounted || !this.root || !readout) return;
    const big = this.root.querySelector('[data-live-readout-big]');
    const sub = this.root.querySelector('[data-live-readout-sub]');
    const extra = this.root.querySelector('[data-live-readout-extra]');
    if (big && readout.primary !== undefined) big.textContent = readout.primary;
    if (sub && readout.secondary !== undefined) sub.textContent = readout.secondary;
    if (extra && readout.extra !== undefined) extra.textContent = readout.extra;
  }

  _updateInvariantsAndHeroInPlace() {
    if (!this.root || !this.plugin || !this.instance) return false;
    const titleEl = this.root.querySelector('[data-hero-title]');
    const invGrid = this.root.querySelector('[data-inv-grid]');
    if (!titleEl || !invGrid) return false;
    titleEl.textContent = this.instance.name;
    invGrid.innerHTML = this._buildInvariantsHTML();
    this._bindWitnessButtons();
    return true;
  }

  _setStatus(text, isError = false) {
    this._statusMsg = text ? { text, isError } : null;
    if (this._mounted) this.render();
  }

  _buildExportPayload(formatId) {
    if (!this.instance || !this.plugin) return { content: '', ext: 'txt', mime: 'text/plain' };
    switch (formatId) {
      case 'suite-json':
        return {
          content: exportStructureToEnvelopeJSON(this.instance, this.plugin, { includeInvariants: true }),
          ext: 'json',
          mime: 'application/json;charset=utf-8',
        };
      case 'csv':
        return {
          content: exportStructureToCSV(this.instance, this.plugin),
          ext: 'csv',
          mime: 'text/csv;charset=utf-8',
        };
      case 'adjacency-csv':
        return {
          content: exportStructureToAdjacencyCSV(this.instance, this.plugin),
          ext: 'csv',
          mime: 'text/csv;charset=utf-8',
        };
      case 'incidence-word':
        return {
          content: exportStructureToIncidenceWord(this.instance, this.plugin),
          ext: 'txt',
          mime: 'text/plain;charset=utf-8',
        };
      default: {
        const meta = (this.plugin.exportFormats || []).find((f) => f.id === formatId);
        const content = this.plugin.serialize ? this.plugin.serialize(this.instance, formatId) : '';
        return {
          content,
          ext: meta?.ext || 'txt',
          mime: meta?.mime || 'text/plain;charset=utf-8',
        };
      }
    }
  }

  _renderPackRail() {
    const livePlugins = structureRegistry.list({ status: 'live' });
    const liveCats = new Set(livePlugins.map((p) => p.category));
    const filteredPlugins =
      this._selectedCategory && this._selectedCategory !== 'all'
        ? livePlugins.filter((p) => p.category === this._selectedCategory)
        : livePlugins;

    const catChips = [
      `<button type="button" class="structures-cat-chip ${this._selectedCategory === 'all' ? 'is-active' : ''}" data-filter-category="all">${escapeHtml(t('structures.allCategories', null, 'All'))} (${livePlugins.length})</button>`,
      ...STRUCTURE_CATEGORIES.map((cat) => {
        const count = livePlugins.filter((p) => p.category === cat.id).length;
        if (count === 0) return '';
        const isActive = this._selectedCategory === cat.id;
        return `<button type="button" class="structures-cat-chip ${isActive ? 'is-active' : ''}" style="--cat-accent:${escapeHtml(cat.accent)}" data-filter-category="${escapeHtml(cat.id)}" title="${escapeHtml(cat.label)}">${escapeHtml(cat.symbol)} ${escapeHtml(cat.shortLabel)} <span class="structures-cat-chip__n">${count}</span></button>`;
      }),
    ].join('');

    const typeHubPill =
      this.viewMode !== 'hub' && this.plugin
        ? `
      <button
        type="button"
        class="structures-pack-pill"
        style="--pack-accent:${escapeHtml(this.plugin.accent || '#38bdf8')}"
        data-enter-type-hub="${escapeHtml(this.plugin.id)}"
        title="Open ${escapeHtml(this.plugin.name)} 3D Type Hub"
      >
        <span>◈</span>
        <span>${escapeHtml(this.plugin.shortName || this.plugin.name)} Hub</span>
      </button>`
        : '';

    const hubPill = `
      <button
        type="button"
        class="structures-pack-pill ${this.viewMode === 'hub' ? 'is-active' : ''}"
        style="--pack-accent:#38bdf8"
        data-enter-hub
        title="Return to the 3D Structures Hub Portal Constellation"
      >
        <span>✦</span>
        <span>3D Hub</span>
        <span class="structures-pack-pill__badge">${livePlugins.length}</span>
      </button>${typeHubPill}`;

    const livePills = filteredPlugins
      .map((p) => {
        const active = this.viewMode !== 'hub' && this.plugin?.id === p.id;
        return `
          <button
            type="button"
            class="structures-pack-pill ${active ? 'is-active' : ''}"
            style="--pack-accent:${escapeHtml(p.accent)}"
            data-select-structure="${escapeHtml(p.id)}"
            title="${escapeHtml(p.summary)}"
          >
            <span>${escapeHtml(p.symbol || '◇')}</span>
            <span>${escapeHtml(p.shortName || p.name)}</span>
            <span class="structures-pack-pill__badge">${escapeHtml(t('structures.liveBadge', null, 'LIVE'))}</span>
          </button>`;
      })
      .join('');

    const plannedPills = ROADMAP_STRUCTURE_PACKS.filter((slot) => !liveCats.has(slot.category))
      .map(
        (slot) => `
          <span
            class="structures-pack-pill is-planned"
            style="--pack-accent:${escapeHtml(slot.accent)}"
            title="${escapeHtml(`${slot.phase}: ${slot.summary}`)}"
          >
            <span>${escapeHtml(slot.symbol)}</span>
            <span>${escapeHtml(slot.name.split('&')[0].trim())}</span>
            <span class="structures-pack-pill__badge">${escapeHtml(slot.phase)}</span>
          </span>`
      )
      .join('');

    return `
      <div class="structures-cat-bar" role="tablist" aria-label="Structure Categories">${catChips}</div>
      <div class="structures-rail" role="group" aria-label="${escapeHtml(t('structures.packsLabel', null, 'Registered Data Structures'))}">${hubPill}${livePills}${plannedPills}</div>`;
  }

  _renderSearchBox() {
    const { results, numberShortcut } = this._searchQuery
      ? searchRegisteredStructures(structureRegistry, this._searchQuery, { limit: 8 })
      : { results: [], numberShortcut: null };

    const hitsHtml = [];
    if (numberShortcut) {
      hitsHtml.push(`
        <button type="button" class="structures-search-hit structures-search-hit--number" data-search-number="${escapeHtml(this._searchQuery.trim())}">
          <span>🔢 ${escapeHtml(numberShortcut.label)}</span>
          <span class="structures-pack-pill__badge">${escapeHtml(numberShortcut.badge)}</span>
        </button>`);
    }
    for (const hit of results) {
      hitsHtml.push(`
        <button type="button" class="structures-search-hit" data-search-structure="${escapeHtml(hit.structureId)}" data-search-preset="${escapeHtml(hit.presetId)}">
          <span>${escapeHtml(hit.symbol)} ${escapeHtml(hit.label)}</span>
          <span class="structures-pack-pill__badge">${escapeHtml(hit.structureName)}</span>
        </button>`);
    }

    return `
      <div class="structures-search-box">
        <input
          type="search"
          class="structures-input"
          placeholder="Search structures, Boolean (e.g. poset AND NOT modular), or enter a number (51, 3/4, 2+3i)…"
          value="${escapeHtml(this._searchQuery)}"
          data-structure-search
          aria-label="Search data structures or enter a number"
        />
        <div class="structures-search-results" data-search-results ${hitsHtml.length === 0 ? 'hidden' : ''}>
          ${hitsHtml.join('')}
        </div>
      </div>`;
  }

  _buildInvariantsHTML() {
    if (!this.plugin || !this.instance) return '';
    const invResult = this.plugin.computeInvariants(this.instance) || { items: [] };
    const invItems = Array.isArray(invResult) ? invResult : invResult.items || [];
    return invItems
      .map((item) => {
        const clickable = Boolean(item.witnessKey);
        const active = clickable && this.activeWitnessKey === item.witnessKey;
        const tag = clickable ? 'button' : 'div';
        const attrs = clickable
          ? `type="button" data-witness-key="${escapeHtml(item.witnessKey)}" aria-pressed="${String(active)}"`
          : '';
        return `
          <${tag}
            class="structures-inv-card ${clickable ? 'is-clickable' : ''} ${active ? 'is-witness-active' : ''}"
            data-tone="${escapeHtml(item.tone || 'neutral')}"
            title="${escapeHtml(item.detail || '')}"
            ${attrs}
          >
            <span class="structures-inv-card__k">${escapeHtml(item.label)}</span>
            <span class="structures-inv-card__v">${escapeHtml(item.value)}</span>
            ${item.badge ? `<span class="structures-inv-card__badge">${escapeHtml(item.badge)}</span>` : ''}
          </${tag}>`;
      })
      .join('');
  }

  _renderParamControls() {
    const schema =
      typeof this.plugin?.getParamSchema === 'function'
        ? this.plugin.getParamSchema(this.instance, this.params)
        : this.plugin?.paramSchema || [];
    if (!Array.isArray(schema) || schema.length === 0) return '';

    return schema
      .map((param) => {
        const rawVal = this.params?.[param.id];
        const currentVal =
          param.type === 'select' && (rawVal === '' || rawVal === null || rawVal === undefined)
            ? param.defaultValue
            : rawVal ?? param.defaultValue;
        const fullClass = param.half ? '' : 'structures-field--full';

        if (param.type === 'select') {
          const opts = (param.options || [])
            .map(
              (o) =>
                `<option value="${escapeHtml(o.value)}" ${String(o.value) === String(currentVal) ? 'selected' : ''}>${escapeHtml(o.label)}</option>`
            )
            .join('');
          return `
            <div class="structures-field ${fullClass}">
              <label for="st-param-${escapeHtml(param.id)}">${escapeHtml(param.label)}</label>
              <select id="st-param-${escapeHtml(param.id)}" class="structures-select" data-param-select="${escapeHtml(param.id)}">${opts}</select>
            </div>`;
        }

        if (param.type === 'range') {
          const displayVal = typeof param.format === 'function' ? param.format(currentVal) : currentVal;
          return `
            <div class="structures-field ${fullClass}">
              <label for="st-param-${escapeHtml(param.id)}">${escapeHtml(param.label)} · <span data-param-val="${escapeHtml(param.id)}">${escapeHtml(displayVal)}</span></label>
              <input id="st-param-${escapeHtml(param.id)}" type="range" min="${param.min ?? 1}" max="${param.max ?? 10}" step="${param.step ?? 1}" value="${escapeHtml(currentVal)}" data-param-range="${escapeHtml(param.id)}" />
            </div>`;
        }

        if (param.type === 'number') {
          return `
            <div class="structures-field ${fullClass}">
              <label for="st-param-${escapeHtml(param.id)}">${escapeHtml(param.label)}</label>
              <input id="st-param-${escapeHtml(param.id)}" class="structures-input" type="number" min="${param.min ?? ''}" max="${param.max ?? ''}" step="${param.step ?? 1}" value="${escapeHtml(currentVal)}" data-param-number="${escapeHtml(param.id)}" />
            </div>`;
        }

        if (param.type === 'text') {
          return `
            <div class="structures-field ${fullClass}">
              <label for="st-param-${escapeHtml(param.id)}">${escapeHtml(param.label)}</label>
              <input id="st-param-${escapeHtml(param.id)}" class="structures-input" type="text" placeholder="${escapeHtml(param.placeholder || '')}" value="${escapeHtml(currentVal)}" data-param-text="${escapeHtml(param.id)}" />
            </div>`;
        }

        if (param.type === 'textarea') {
          return `
            <div class="structures-field ${fullClass}">
              <label for="st-param-${escapeHtml(param.id)}">${escapeHtml(param.label)}</label>
              <textarea id="st-param-${escapeHtml(param.id)}" class="structures-textarea" placeholder="${escapeHtml(param.placeholder || '')}" data-param-textarea="${escapeHtml(param.id)}">${escapeHtml(currentVal)}</textarea>
            </div>`;
        }

        if (param.type === 'toggle') {
          const checked = Boolean(currentVal);
          return `
            <label class="structures-toggle-row ${fullClass}">
              <span>${escapeHtml(param.label)}</span>
              <input type="checkbox" ${checked ? 'checked' : ''} data-param-toggle="${escapeHtml(param.id)}" />
            </label>`;
        }

        if (param.type === 'code-upload') {
          return `
            <div class="structures-field ${fullClass}">
              <label class="structures-btn" style="cursor:pointer;">
                📂 ${escapeHtml(param.label || 'Upload Code Script (.js/.py/.sql)')}
                <input type="file" accept="${escapeHtml(param.accept || '.js,.mjs,.ts,.py,.sql,.json,.txt')}" hidden data-param-file="${escapeHtml(param.id)}" />
              </label>
            </div>`;
        }

        if (param.type === 'actions') {
          const btns = (param.buttons || [])
            .map(
              (b) =>
                `<button type="button" class="structures-mini-action ${b.active ? 'is-active' : ''}" data-plugin-action="${escapeHtml(b.action)}" data-action-arg="${escapeHtml(b.arg ?? '')}">${escapeHtml(b.label)}</button>`
            )
            .join('');
          return `
            <div class="structures-field ${fullClass}">
              ${param.label ? `<label>${escapeHtml(param.label)}</label>` : ''}
              <div class="structures-action-row">${btns}</div>
            </div>`;
        }

        return '';
      })
      .join('');
  }

  _renderInspectTab() {
    if (!this.plugin || !this.instance) return '';

    const presetOptions = (this.plugin.presets || [])
      .map((p) => {
        const selected = this.instance.presetId === p.id || this.instance.id === p.id;
        return `<option value="${escapeHtml(p.id)}" ${selected ? 'selected' : ''}>${escapeHtml(p.name)}</option>`;
      })
      .join('');

    const liveReadout =
      typeof this.plugin.getLiveReadout === 'function'
        ? this.plugin.getLiveReadout(this.instance, this.params)
        : null;

    const liveReadoutHtml = liveReadout
      ? `<div class="structures-live-readout">
          <div class="structures-live-readout__big" data-live-readout-big>${escapeHtml(liveReadout.primary || '')}</div>
          <div class="structures-live-readout__sub" data-live-readout-sub>${escapeHtml(liveReadout.secondary || '')}</div>
          ${liveReadout.extra ? `<div class="structures-live-readout__sub" data-live-readout-extra>${escapeHtml(liveReadout.extra)}</div>` : ''}
        </div>`
      : '';

    const paramControls = this._renderParamControls();
    const invCards = this._buildInvariantsHTML();

    const workbenchBtn = this.plugin.workbenchQuery
      ? `<button type="button" class="structures-btn structures-btn--workbench" data-action="launch-workbench">
          ${escapeHtml(t('structures.openWorkbench', null, 'Open Full T₀ Workbench →'))}
        </button>`
      : '';

    const relatedLinks = (this.plugin.relatedScenes || [])
      .map(
        (rel) => `
          <button type="button" class="structures-link-chip" data-nav-query="${escapeHtml(rel.canonicalQuery)}">
            <span>${escapeHtml(rel.icon || '→')}</span>
            <span>${escapeHtml(rel.label)}</span>
          </button>`
      )
      .join('');

    return `
      ${this._renderSearchBox()}

      <div class="structures-hero">
        <div class="structures-hero__top">
          <h2 class="structures-hero__title" data-hero-title>${escapeHtml(this.instance.name)}</h2>
          <span class="structures-pack-pill__badge">${escapeHtml(this.plugin.symbol)} ${escapeHtml(this.plugin.shortName || this.plugin.name)}</span>
        </div>
        <p class="structures-hero__summary">${escapeHtml(this.plugin.summary)}</p>
      </div>

      ${liveReadoutHtml}

      <div class="structures-cta-row">
        <button type="button" class="structures-btn structures-btn--primary ${this.isPlaying ? 'is-active' : ''}" data-action="toggle-audio">
          ${this.isPlaying ? escapeHtml(t('structures.pauseSound', null, '■ Pause Canonical Sound')) : escapeHtml(t('structures.playSound', null, '▶ Play Canonical Sound'))}
        </button>
        ${workbenchBtn}
      </div>

      <div class="structures-section">
        <label class="structures-label" for="st-preset-select">${escapeHtml(t('structures.curatedPreset', null, 'Curated Preset'))} (${this.plugin.presets.length})</label>
        <select id="st-preset-select" class="structures-select" data-preset-select>${presetOptions}</select>
        ${paramControls ? `<div class="structures-form-grid">${paramControls}</div>` : ''}
      </div>

      <div class="structures-section">
        <span class="structures-label">${escapeHtml(t('structures.invariantsHeading', null, 'Canonical Invariants & 3D Witnesses'))}</span>
        <div class="structures-inv-grid" data-inv-grid>${invCards}</div>
      </div>

      ${
        relatedLinks
          ? `<details class="structures-details">
              <summary>${escapeHtml(t('structures.workbenchSuite', null, 'Researcher Workbench Scenes'))} (${this.plugin.relatedScenes.length})</summary>
              <div class="structures-link-grid">${relatedLinks}</div>
            </details>`
          : ''
      }
    `;
  }

  _renderSoundproofTab() {
    const spec = this.soundproofSpec;
    const params = hypergraphAudio.getParams();

    const scaleOpts = Object.values(SCALE_MODES)
      .map((s) => `<option value="${escapeHtml(s.id)}" ${s.id === params.scaleType ? 'selected' : ''}>${escapeHtml(s.label)}</option>`)
      .join('');
    const rootOpts = ROOT_PITCHES.map(
      (r) => `<option value="${r.freq}" ${Math.abs(r.freq - params.rootFreq) < 0.5 ? 'selected' : ''}>${escapeHtml(r.label)}</option>`
    ).join('');
    const timbreOpts = Object.values(TIMBRE_PRESETS)
      .map((tp) => `<option value="${escapeHtml(tp.id)}" ${tp.id === params.timbre ? 'selected' : ''}>${escapeHtml(tp.label)}</option>`)
      .join('');

    return `
      <div class="structures-ir-card">
        <span class="structures-label">${escapeHtml(t('structures.soundproofIR', null, 'Canonical Soundproof IR'))}</span>
        <div>${escapeHtml(spec?.dualityTheorem || '90° transpose swaps rhythmic time steps with pitch channels.')}</div>
        <div class="structures-ir-axes">
          <span>Y · ${escapeHtml(spec?.axisTimeLabel || 'Steps')} (${spec?.steps?.length ?? 0})</span>
          <span>X · ${escapeHtml(spec?.axisPitchLabel || 'Pitch')} (${spec?.channels?.length ?? 0})</span>
        </div>
      </div>

      <div class="structures-cta-row">
        <button type="button" class="structures-btn structures-btn--primary ${this.isPlaying ? 'is-active' : ''}" data-action="toggle-audio">
          ${this.isPlaying ? '■ Pause' : '▶ Play Soundproof'}
        </button>
        <button type="button" class="structures-btn" data-action="audition-dual">
          ${this.auditionPhase ? `♫ Auditioning ${escapeHtml(this.auditionPhase)}` : '⇄ Audition Dual'}
        </button>
      </div>

      <button type="button" class="structures-btn structures-btn--workbench" data-action="open-soundproof">
        ${escapeHtml(t('structures.openLoom', null, 'Open 3D Acoustic Loom (M ↔ Mᵀ) →'))}
      </button>

      <div class="structures-form-grid">
        <div class="structures-field">
          <label for="st-scale">${escapeHtml(t('structures.scaleLabel', null, 'Scale / Mode'))}</label>
          <select id="st-scale" class="structures-select" data-st-scale>${scaleOpts}</select>
        </div>
        <div class="structures-field">
          <label for="st-root">${escapeHtml(t('structures.rootLabel', null, 'Root Pitch'))}</label>
          <select id="st-root" class="structures-select" data-st-root>${rootOpts}</select>
        </div>
        <div class="structures-field">
          <label for="st-timbre">${escapeHtml(t('structures.timbreLabel', null, 'Timbre'))}</label>
          <select id="st-timbre" class="structures-select" data-st-timbre>${timbreOpts}</select>
        </div>
        <div class="structures-field">
          <label for="st-legato">${escapeHtml(t('structures.articulationLabel', null, 'Articulation'))}</label>
          <select id="st-legato" class="structures-select" data-st-legato>
            <option value="true" ${params.legatoSustain ? 'selected' : ''}>Legato Tie</option>
            <option value="false" ${!params.legatoSustain ? 'selected' : ''}>Percussive</option>
          </select>
        </div>
        <div class="structures-field structures-field--full">
          <label for="st-bpm">Tempo · <span data-st-bpm-val>${params.bpm}</span> BPM</label>
          <input id="st-bpm" type="range" min="45" max="160" value="${params.bpm}" data-st-bpm />
        </div>
      </div>
    `;
  }

  _renderOpsTab() {
    if (!this.plugin || !this.instance) return '';
    const livePlugins = structureRegistry.list({ status: 'live' });
    const unaryBtns = UNARY_OPERATIONS.map(
      (op) => `
        <button
          type="button"
          class="structures-op-btn"
          data-unary-op="${escapeHtml(op.id)}"
          title="${escapeHtml(op.description)}"
        >
          <span class="structures-op-btn__top">
            <span class="structures-op-btn__sym">${escapeHtml(op.symbol)}</span>
            <span>${escapeHtml(op.shortLabel)}</span>
          </span>
          <span class="structures-op-btn__formula">${escapeHtml(op.formula)}</span>
        </button>`
    ).join('');

    const binOpOpts = BINARY_OPERATIONS.map(
      (op) =>
        `<option value="${escapeHtml(op.id)}" ${op.id === this._binaryOpId ? 'selected' : ''}>${escapeHtml(`${op.symbol} ${op.label}`)}</option>`
    ).join('');

    const operandBOpts = livePlugins
      .map(
        (p) =>
          `<option value="${escapeHtml(p.id)}" ${p.id === this._binaryTargetId ? 'selected' : ''}>${escapeHtml(`${p.symbol} ${p.shortName || p.name}`)}</option>`
      )
      .join('');

    const rels = listRelationsForStructure(this.plugin.id);
    const relCards = rels.all
      .map((rel) => {
        const isOut = rel.from === this.plugin.id;
        const peerId = isOut ? rel.to : rel.from;
        const peer = structureRegistry.get(peerId);
        const kindMeta = RELATION_KINDS[rel.kind] || RELATION_KINDS.functor;
        return `
          <div class="structures-rel-card" style="--rel-color:${escapeHtml(kindMeta.color)}">
            <div class="structures-rel-card__meta">
              <span class="structures-rel-badge">${escapeHtml(kindMeta.symbol)} ${escapeHtml(kindMeta.label)}</span>
              <span class="structures-rel-dir">${isOut ? 'OUT →' : '← IN'}</span>
            </div>
            <div class="structures-rel-card__title">${escapeHtml(rel.label)}</div>
            <div class="structures-rel-card__formula">${escapeHtml(rel.formula)}</div>
            <button
              type="button"
              class="structures-mini-action"
              data-follow-relation="${escapeHtml(peerId)}"
              data-relation-dir="${isOut ? 'out' : 'in'}"
            >
              ${isOut ? 'Apply / Jump →' : 'Open Source →'} ${escapeHtml(peer?.shortName || peerId)}
            </button>
          </div>`;
      })
      .join('');

    return `
      <div class="structures-hero">
        <div class="structures-hero__top">
          <h2 class="structures-hero__title">${escapeHtml(t('structures.opsTitle', null, 'Operations & Relations'))}</h2>
          <span class="structures-pack-pill__badge">${escapeHtml(this.plugin.symbol)} ${escapeHtml(this.plugin.shortName || this.plugin.name)}</span>
        </div>
        <p class="structures-hero__summary">
          Apply unary structural transforms, binary cross-structure compositions, or traverse typed mathematical relations live in 3D.
        </p>
      </div>

      ${
        this._opsStatus
          ? `<div class="structures-status-msg ${this._opsStatus.isError ? 'is-error' : ''}" role="status">
              <strong>${escapeHtml(this._opsStatus.formula || '')}</strong>
              ${this._opsStatus.summary ? ` · ${escapeHtml(this._opsStatus.summary)}` : ''}
            </div>`
          : ''
      }

      <div class="structures-section">
        <span class="structures-label">${escapeHtml(t('structures.opsUnary', null, 'Unary Operations on Active Specimen'))}</span>
        <div class="structures-ops-grid">${unaryBtns}</div>
      </div>

      <div class="structures-section">
        <span class="structures-label">${escapeHtml(t('structures.opsBinary', null, 'Binary Cross-Structure Operation (A ★ B)'))}</span>
        <div class="structures-form-grid">
          <div class="structures-field structures-field--full">
            <label for="st-bin-op">Operation</label>
            <select id="st-bin-op" class="structures-select" data-binary-op-select>${binOpOpts}</select>
          </div>
          <div class="structures-field structures-field--full">
            <label for="st-bin-target">Operand B Structure</label>
            <select id="st-bin-target" class="structures-select" data-binary-target-select>${operandBOpts}</select>
          </div>
        </div>
        <button type="button" class="structures-btn structures-btn--primary" data-action="run-binary-op">
          ✦ Compute A ★ B &amp; Visualize in 3D
        </button>
      </div>

      <div class="structures-section">
        <span class="structures-label">${escapeHtml(t('structures.opsRelations', null, 'Typed Relation Graph'))} (${rels.all.length})</span>
        <div class="structures-rel-list">${relCards || '<span class="structures-label">No direct relations registered.</span>'}</div>
      </div>
    `;
  }

  _renderInteropTab() {
    const targets = this.plugin ? structureRegistry.listConversionTargets(this.plugin.id) : [];
    const formats = this.plugin?.exportFormats || [
      { id: 'suite-json', label: 'Suite JSON (v1)' },
      { id: 'csv', label: 'CSV' },
      { id: 'adjacency-csv', label: 'Adjacency CSV' },
    ];

    const exportBtns = formats
      .map(
        (fmt) => `
          <div style="display:flex;gap:0.2rem;">
            <button type="button" class="structures-btn" style="flex:1;" data-export-copy="${escapeHtml(fmt.id)}" title="Copy ${escapeHtml(fmt.label)}">
              📋 ${escapeHtml(fmt.label)}
            </button>
            <button type="button" class="structures-btn" style="flex:0 0 auto;padding:0.44rem 0.5rem;" data-export-dl="${escapeHtml(fmt.id)}" title="Download ${escapeHtml(fmt.label)}">
              ↓
            </button>
          </div>`
      )
      .join('');

    const convertBlock =
      targets.length > 0
        ? `<div class="structures-section">
            <span class="structures-label">${escapeHtml(t('structures.crossConvert', null, 'Cross-Structure Conversion'))}</span>
            <div class="structures-cta-row">
              ${targets
                .map(
                  (tgt) =>
                    `<button type="button" class="structures-btn" data-convert-target="${escapeHtml(tgt.targetId)}">⇄ ${escapeHtml(tgt.targetName)}</button>`
                )
                .join('')}
            </div>
          </div>`
        : '';

    return `
      <div class="structures-section">
        <span class="structures-label">${escapeHtml(t('structures.universalExport', null, 'Universal & Research Export'))}</span>
        <div class="structures-export-grid">${exportBtns}</div>
      </div>

      ${convertBlock}

      <div class="structures-section">
        <label class="structures-label" for="st-import-text">${escapeHtml(t('structures.universalImport', null, 'Universal Import (JSON · CSV · Code · Intervals · Word)'))}</label>
        <textarea
          id="st-import-text"
          class="structures-textarea"
          placeholder="Paste Suite JSON v1, CSV, JS/Python/SQL code, Poset relations (a < b), Intervals (Task,0,4), or formal word..."
          data-import-textarea
        >${escapeHtml(this._importText)}</textarea>
        <div class="structures-cta-row">
          <button type="button" class="structures-btn structures-btn--primary" data-action="run-import">
            ${escapeHtml(t('structures.importAction', null, 'Parse & Visualize in 3D'))}
          </button>
          <label class="structures-btn" style="cursor:pointer;">
            ${escapeHtml(t('structures.uploadFile', null, 'Upload File'))}
            <input type="file" accept=".json,.csv,.tsv,.txt,.hgr,.nt,.nq,.js,.py,.sql" hidden data-import-file />
          </label>
        </div>
      </div>

      ${
        this._statusMsg
          ? `<div class="structures-status-msg ${this._statusMsg.isError ? 'is-error' : ''}" role="status">${escapeHtml(this._statusMsg.text)}</div>`
          : ''
      }
    `;
  }

  _renderHubOverview() {
    const livePlugins = structureRegistry.list({ status: 'live' });
    const cards = livePlugins
      .map(
        (p) => `
          <button
            type="button"
            class="structures-inv-card is-clickable"
            style="border-color:color-mix(in srgb, ${escapeHtml(p.accent)} 45%, transparent)"
            data-select-structure="${escapeHtml(p.id)}"
            title="${escapeHtml(p.summary)}"
          >
            <span class="structures-inv-card__k">${escapeHtml(p.symbol)} ${escapeHtml(p.phase || 'LIVE')}</span>
            <span class="structures-inv-card__v">${escapeHtml(p.shortName || p.name)}</span>
            <span class="structures-inv-card__badge">${escapeHtml(`${p.presets?.length || 0} presets →`)}</span>
          </button>`
      )
      .join('');

    return `
      ${this._renderSearchBox()}
      <div class="structures-hero">
        <div class="structures-hero__top">
          <h2 class="structures-hero__title">3D Data Structures Hub</h2>
          <span class="structures-pack-pill__badge">✦ ${livePlugins.length} Live Hubs</span>
        </div>
        <p class="structures-hero__summary">
          Click any floating 3D portal in the constellation—or select a hub below—to explore interactive mathematical audiovisualizations, Canonical Soundproofs, and live cross-structure conversions.
        </p>
      </div>
      <div class="structures-inv-grid">${cards}</div>
      <div class="structures-actions">
        <button type="button" class="structures-btn structures-btn--workbench" data-action="launch-workbench">
          ${escapeHtml(t('structures.openWorkbench', null, 'Open Full T₀ Hypergraph Workbench →'))}
        </button>
      </div>
    `;
  }

  render() {
    if (!this._mounted || !this.root) return;
    const titleSummary =
      this.viewMode === 'hub'
        ? '3D Structures Hub'
        : this.instance?.name || this.plugin?.name || 'Structures';

    const bodyHtml = this.collapsed
      ? ''
      : `
        <div class="structures-body">
          ${this._renderPackRail()}
          ${
            this.viewMode === 'hub'
              ? this._renderHubOverview()
              : this.activeTab === 'soundproof'
              ? this._renderSoundproofTab()
              : this.activeTab === 'ops'
              ? this._renderOpsTab()
              : this.activeTab === 'interop'
              ? this._renderInteropTab()
              : this._renderInspectTab()
          }
        </div>`;

    this.root.innerHTML = `
      <aside class="structures-panel ${this.collapsed ? 'is-collapsed' : ''}" aria-label="${escapeHtml(t('structures.panelAria', null, 'Data Structures Laboratory Controls'))}">
        <div class="structures-topbar">
          ${
            this.collapsed
              ? `<span class="structures-collapsed-chip">${escapeHtml(this.plugin?.symbol || '⬡')} ${escapeHtml(titleSummary)}</span>`
              : `<div class="structures-tabs" role="tablist">
                  <button type="button" role="tab" aria-selected="${String(this.activeTab === 'inspect')}" class="structures-tab-btn ${this.activeTab === 'inspect' ? 'is-active' : ''}" data-tab="inspect">${escapeHtml(t('structures.tabInspect', null, 'Inspect'))}</button>
                  <button type="button" role="tab" aria-selected="${String(this.activeTab === 'soundproof')}" class="structures-tab-btn ${this.activeTab === 'soundproof' ? 'is-active' : ''}" data-tab="soundproof">${escapeHtml(t('structures.tabSoundproof', null, 'Soundproof'))}</button>
                  <button type="button" role="tab" aria-selected="${String(this.activeTab === 'ops')}" class="structures-tab-btn ${this.activeTab === 'ops' ? 'is-active' : ''}" data-tab="ops">${escapeHtml(t('structures.tabOps', null, 'Ops'))}</button>
                  <button type="button" role="tab" aria-selected="${String(this.activeTab === 'interop')}" class="structures-tab-btn ${this.activeTab === 'interop' ? 'is-active' : ''}" data-tab="interop">${escapeHtml(t('structures.tabInterop', null, 'Interop'))}</button>
                </div>`
          }
          <div class="structures-topbar-actions">
            ${
              this.collapsed
                ? `<button type="button" class="hypergraph-mini-btn" data-action="toggle-audio" title="Play / Pause">${this.isPlaying ? '■' : '▶'}</button>`
                : ''
            }
            <button type="button" class="hypergraph-mini-btn" data-action="toggle-collapse" aria-expanded="${String(!this.collapsed)}" title="${this.collapsed ? 'Expand Panel' : 'Collapse Panel'}">${this.collapsed ? '+' : '−'}</button>
          </div>
        </div>
        ${bodyHtml}
      </aside>
    `;

    this._bindEvents();
  }

  _bindWitnessButtons() {
    this.root?.querySelectorAll('[data-witness-key]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onSelectWitness?.(btn.dataset.witnessKey);
      });
    });
  }

  _bindSearchHitButtons() {
    this.root?.querySelectorAll('[data-search-number]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = btn.dataset.searchNumber;
        this._searchQuery = '';
        this.onSelectStructure?.('numbers', { presetId: 'number-line-hub', params: { focusValue: val } });
      });
    });
    this.root?.querySelectorAll('[data-search-structure]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const sId = btn.dataset.searchStructure;
        const pId = btn.dataset.searchPreset;
        this._searchQuery = '';
        this.onSelectStructure?.(sId, { presetId: pId });
      });
    });
  }

  _bindEvents() {
    if (!this.root) return;

    this.root.querySelector('[data-action="toggle-collapse"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._userToggledCollapse = true;
      this.collapsed = !this.collapsed;
      this.render();
      this.onLayoutChange?.(true);
    });

    this.root.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.setTab(btn.dataset.tab);
      });
    });

    // Live plain-text / Boolean / number search without losing input focus!
    const searchInput = this.root.querySelector('[data-structure-search]');
    searchInput?.addEventListener('input', (e) => {
      this._searchQuery = e.target.value;
      const resultsBox = this.root?.querySelector('[data-search-results]');
      if (!resultsBox) return;
      const { results, numberShortcut } = this._searchQuery
        ? searchRegisteredStructures(structureRegistry, this._searchQuery, { limit: 8 })
        : { results: [], numberShortcut: null };
      const hitsHtml = [];
      if (numberShortcut) {
        hitsHtml.push(`
          <button type="button" class="structures-search-hit structures-search-hit--number" data-search-number="${escapeHtml(this._searchQuery.trim())}">
            <span>🔢 ${escapeHtml(numberShortcut.label)}</span>
            <span class="structures-pack-pill__badge">${escapeHtml(numberShortcut.badge)}</span>
          </button>`);
      }
      for (const hit of results) {
        hitsHtml.push(`
          <button type="button" class="structures-search-hit" data-search-structure="${escapeHtml(hit.structureId)}" data-search-preset="${escapeHtml(hit.presetId)}">
            <span>${escapeHtml(hit.symbol)} ${escapeHtml(hit.label)}</span>
            <span class="structures-pack-pill__badge">${escapeHtml(hit.structureName)}</span>
          </button>`);
      }
      resultsBox.innerHTML = hitsHtml.join('');
      resultsBox.hidden = hitsHtml.length === 0;
      this._bindSearchHitButtons();
    });
    this._bindSearchHitButtons();

    this.root.querySelectorAll('[data-filter-category]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._selectedCategory = btn.dataset.filterCategory || 'all';
        this.render();
      });
    });

    this.root.querySelector('[data-enter-hub]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onEnterHub?.();
    });

    this.root.querySelector('[data-enter-type-hub]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onEnterTypeHub?.(e.currentTarget?.dataset?.enterTypeHub || this.plugin?.id);
    });

    this.root.querySelectorAll('[data-select-structure]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onSelectStructure?.(btn.dataset.selectStructure);
      });
    });

    this.root.querySelector('[data-preset-select]')?.addEventListener('change', (e) => {
      e.stopPropagation();
      this.onSelectPreset?.(e.target.value);
    });

    // Parametric controls (select, range, number, live text, textarea, toggle, code-upload, actions)
    this.root.querySelectorAll('[data-param-select]').forEach((el) => {
      el.addEventListener('change', (e) => {
        e.stopPropagation();
        this.onParamChange?.(el.dataset.paramSelect, e.target.value);
      });
    });

    this.root.querySelectorAll('[data-param-range]').forEach((el) => {
      el.addEventListener('input', (e) => {
        e.stopPropagation();
        const v = Number(e.target.value);
        const span = this.root?.querySelector(`[data-param-val="${el.dataset.paramRange}"]`);
        if (span) span.textContent = String(v);
        this.onParamChange?.(el.dataset.paramRange, v, { live: true });
      });
      el.addEventListener('change', (e) => {
        e.stopPropagation();
        this.onParamChange?.(el.dataset.paramRange, Number(e.target.value), { live: false });
      });
    });

    this.root.querySelectorAll('[data-param-number]').forEach((el) => {
      el.addEventListener('input', (e) => {
        e.stopPropagation();
        const raw = e.target.value;
        if (raw === '' || raw === '-') return;
        const v = Number(raw);
        if (Number.isFinite(v)) {
          this.onParamChange?.(el.dataset.paramNumber, v, { live: true });
        }
      });
      el.addEventListener('change', (e) => {
        e.stopPropagation();
        const v = Number(e.target.value);
        if (Number.isFinite(v)) {
          this.onParamChange?.(el.dataset.paramNumber, v, { live: false });
        }
      });
    });

    this.root.querySelectorAll('[data-param-text]').forEach((el) => {
      el.addEventListener('input', (e) => {
        e.stopPropagation();
        this.onParamChange?.(el.dataset.paramText, e.target.value, { live: true });
      });
    });

    this.root.querySelectorAll('[data-param-textarea]').forEach((el) => {
      el.addEventListener('input', (e) => {
        e.stopPropagation();
        this.onParamChange?.(el.dataset.paramTextarea, e.target.value, { live: true });
      });
    });

    this.root.querySelectorAll('[data-param-toggle]').forEach((el) => {
      el.addEventListener('change', (e) => {
        e.stopPropagation();
        this.onParamChange?.(el.dataset.paramToggle, Boolean(e.target.checked));
      });
    });

    this.root.querySelectorAll('[data-param-file]').forEach((el) => {
      el.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          this.onPluginAction?.('upload-code', {
            paramId: el.dataset.paramFile,
            filename: file.name,
            content: String(reader.result || ''),
          });
        };
        reader.readAsText(file);
      });
    });

    this.root.querySelectorAll('[data-plugin-action]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onPluginAction?.(btn.dataset.pluginAction, btn.dataset.actionArg);
      });
    });

    this._bindWitnessButtons();

    this.root.querySelectorAll('[data-action="toggle-audio"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onToggleAudio?.();
      });
    });

    this.root.querySelector('[data-action="audition-dual"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onAuditionDuality?.();
    });

    this.root.querySelector('[data-action="open-soundproof"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onOpenSoundProof?.();
    });

    this.root.querySelector('[data-action="launch-workbench"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onLaunchWorkbench?.();
    });

    this.root.querySelectorAll('[data-nav-query]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onNavigateQuery?.(btn.dataset.navQuery);
      });
    });

    // Soundproof audio controls
    this.root.querySelector('[data-st-scale]')?.addEventListener('change', (e) => {
      e.stopPropagation();
      hypergraphAudio.setParams({ scaleType: e.target.value });
    });
    this.root.querySelector('[data-st-root]')?.addEventListener('change', (e) => {
      e.stopPropagation();
      hypergraphAudio.setParams({ rootFreq: Number(e.target.value) });
    });
    this.root.querySelector('[data-st-timbre]')?.addEventListener('change', (e) => {
      e.stopPropagation();
      hypergraphAudio.setParams({ timbre: e.target.value });
    });
    this.root.querySelector('[data-st-legato]')?.addEventListener('change', (e) => {
      e.stopPropagation();
      hypergraphAudio.setParams({ legatoSustain: e.target.value === 'true' });
    });
    this.root.querySelector('[data-st-bpm]')?.addEventListener('input', (e) => {
      e.stopPropagation();
      const v = Number(e.target.value);
      hypergraphAudio.setParams({ bpm: v });
      const sp = this.root?.querySelector('[data-st-bpm-val]');
      if (sp) sp.textContent = String(v);
    });

    // Interop export buttons
    this.root.querySelectorAll('[data-export-copy]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const { content } = this._buildExportPayload(btn.dataset.exportCopy);
        const ok = await copyTextToClipboard(content);
        this._setStatus(ok ? `Copied ${btn.dataset.exportCopy} to clipboard.` : 'Copy failed.', !ok);
      });
    });
    this.root.querySelectorAll('[data-export-dl]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const { content, ext, mime } = this._buildExportPayload(btn.dataset.exportDl);
        const name = getExportFilename(this.instance, ext);
        const ok = downloadTextFile(name, content, mime);
        this._setStatus(ok ? `Downloaded ${name}.` : 'Download unavailable.', !ok);
      });
    });

    // Ops tab: Unary operations, Binary composer & Typed Relation Graph jumps
    this.root.querySelectorAll('[data-unary-op]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onApplyUnaryOp?.(btn.dataset.unaryOp);
      });
    });

    this.root.querySelector('[data-binary-op-select]')?.addEventListener('change', (e) => {
      e.stopPropagation();
      this._binaryOpId = e.target.value;
    });

    this.root.querySelector('[data-binary-target-select]')?.addEventListener('change', (e) => {
      e.stopPropagation();
      this._binaryTargetId = e.target.value;
    });

    this.root.querySelector('[data-action="run-binary-op"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onApplyBinaryOp?.(this._binaryOpId, this._binaryTargetId);
    });

    this.root.querySelectorAll('[data-follow-relation]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onFollowRelation?.(btn.dataset.followRelation, btn.dataset.relationDir === 'out');
      });
    });

    // Interop cross-structure convert buttons
    this.root.querySelectorAll('[data-convert-target]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onConvertStructure?.(btn.dataset.convertTarget);
      });
    });

    // Interop import textarea & file upload
    const ta = this.root.querySelector('[data-import-textarea]');
    ta?.addEventListener('input', (e) => {
      this._importText = e.target.value;
    });

    const runImportText = (text, filename = '') => {
      try {
        const res = parseUniversalStructureImport(text, {
          filename,
          preferredStructureId: this.plugin?.id,
          registry: structureRegistry,
        });
        this._statusMsg = { text: `Loaded via ${res.format}: ${res.instance.name}`, isError: false };
        this.onImportInstance?.(res.instance);
      } catch (err) {
        this._setStatus(err?.message || 'Import failed.', true);
      }
    };

    this.root.querySelector('[data-action="run-import"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      runImportText(this._importText);
    });

    this.root.querySelector('[data-import-file]')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        this._importText = String(reader.result || '');
        runImportText(this._importText, file.name);
      };
      reader.readAsText(file);
    });
  }
}
