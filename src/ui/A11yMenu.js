/**
 * A11yMenu — Unified WCAG Accessibility, Reduced Motion, Spoken Audio Tour
 * & Semantic 3D Portal Jump List Popover (P5.2 + P6.3)
 */

import '../styles/a11y.css';
import { a11yService, createFocusTrap } from '../services/a11yService.js';
import { speechNarrator } from '../services/speechNarrator.js';
import { subscribeLocale, t } from '../services/i18n.js';

export const SEMANTIC_PORTALS = Object.freeze([
  { sceneName: 'Home', labelKey: 'crumb.home', fallback: 'Home', query: '', glyph: '△', accent: '#38bdf8' },
  { sceneName: 'About', labelKey: 'crumb.about', fallback: 'About', query: '?scene=about', glyph: '□', accent: '#ec4899' },
  { sceneName: 'Contact', labelKey: 'crumb.contact', fallback: 'Contact', query: '?scene=contact', glyph: '◇', accent: '#818cf8' },
  { sceneName: 'Visitors', labelKey: 'crumb.visitors', fallback: 'Visitors', query: '?scene=visitors', glyph: '⬡', accent: '#22d3ee' },
  { sceneName: 'VisitorsArch', labelKey: 'crumb.visitorsArch', fallback: '3D Architecture', query: '?scene=visitors&arch=1', glyph: '⬢', accent: '#34d399' },
  { sceneName: 'Games', labelKey: 'crumb.games', fallback: 'Games Hub', query: '/games', glyph: '◆', accent: '#34d399' },
  { sceneName: 'PuzzleHub', labelKey: 'crumb.puzzleHub', fallback: 'Puzzle Hub', query: '/games/puzzles', glyph: '❖', accent: '#22d3ee' },
  { sceneName: 'Structures', labelKey: 'crumb.structures', fallback: 'Structures', query: '/structures', glyph: '⬡', accent: '#38bdf8' },
  { sceneName: 'DataAIHub', labelKey: 'crumb.dataAI', fallback: 'Data & AI', query: '/data-ai', glyph: '✦', accent: '#e879f9' },
  { sceneName: 'Hypergraphs', labelKey: 'crumb.hypergraphs', fallback: 'Hypergraphs', query: '?scene=hypergraphs', glyph: '◉', accent: '#ff2a5f' },
  { sceneName: 'SoundProof', labelKey: 'crumb.soundProof', fallback: 'Sound Proof', query: '?scene=soundproof', glyph: '♪', accent: '#00b4ff' },
  { sceneName: 'HypergraphOps', labelKey: 'crumb.ops', fallback: 'Operations', query: '?scene=ops', glyph: '⊕', accent: '#34d399' },
  { sceneName: 'RelationCube', labelKey: 'crumb.relationCube', fallback: 'Relation Cube', query: '?scene=cube', glyph: '⊞', accent: '#00b4ff' },
  { sceneName: 'PropertyGallery', labelKey: 'crumb.propertyGallery', fallback: 'Property Grid', query: '?scene=gallery', glyph: '▦', accent: '#38bdf8' },
  { sceneName: 'Conjectures', labelKey: 'crumb.conjectures', fallback: 'Conjectures', query: '?scene=conjectures', glyph: '⌖', accent: '#fbbf24' },
  { sceneName: 'VisualProofs', labelKey: 'crumb.visualProofs', fallback: 'Visual Proofs', query: '?scene=proofs', glyph: '⊤', accent: '#c084fc' },
  { sceneName: 'Favorites', labelKey: 'crumb.favorites', fallback: 'Favorites', query: '?scene=favorites', glyph: '★', accent: '#fbbf24' },
  { sceneName: 'History', labelKey: 'crumb.history', fallback: 'History', query: '?scene=history', glyph: '⇄', accent: '#a78bfa' },
  { sceneName: 'SiteAtlas', labelKey: 'crumb.siteAtlas', fallback: 'Site Atlas', query: '?scene=atlas', glyph: '?', accent: '#38bdf8' },
]);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class A11yMenu {
  constructor({ onOpen, onNavigateQuery, onStartAudioTour } = {}) {
    this.onOpen = typeof onOpen === 'function' ? onOpen : null;
    this.onNavigateQuery = typeof onNavigateQuery === 'function' ? onNavigateQuery : null;
    this.onStartAudioTour = typeof onStartAudioTour === 'function' ? onStartAudioTour : null;
    this.isOpen = false;
    this.activeSceneName = 'Home';

    this.toggleBtn = document.getElementById('a11y-toggle');
    this._buildDOM();
    this._focusTrap = createFocusTrap(this.popoverEl, {
      onEscape: () => this.setOpen(false),
      returnFocusEl: this.toggleBtn,
    });

    this.toggleBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setOpen(!this.isOpen);
    });

    this._onDocPointerDown = (e) => {
      if (!this.isOpen) return;
      if (this.popoverEl.contains(e.target) || this.toggleBtn?.contains(e.target)) return;
      this.setOpen(false);
    };
    window.addEventListener('pointerdown', this._onDocPointerDown);

    this._unsubA11y = a11yService.subscribe(() => this.render());
    this._unsubSpeech = speechNarrator.subscribe(() => this.render());
    this._unsubLocale = subscribeLocale(() => this.render());
    this.render();
  }

  _buildDOM() {
    this.popoverEl = document.createElement('div');
    this.popoverEl.id = 'a11y-popover';
    this.popoverEl.className = 'a11y-popover';
    this.popoverEl.setAttribute('role', 'dialog');
    this.popoverEl.setAttribute('aria-modal', 'true');
    this.popoverEl.setAttribute('aria-label', 'Accessibility and Semantic Site Navigation');
    this.popoverEl.hidden = true;
    document.body.appendChild(this.popoverEl);
  }

  setActiveScene(sceneName) {
    this.activeSceneName = sceneName || 'Home';
    if (this.isOpen) this.render();
  }

  setOpen(open) {
    const next = Boolean(open);
    if (next === this.isOpen) return;
    this.isOpen = next;
    this.popoverEl.hidden = !next;
    if (this.toggleBtn) {
      this.toggleBtn.setAttribute('aria-expanded', String(next));
      this.toggleBtn.setAttribute('aria-pressed', String(next));
    }
    if (next) {
      this.onOpen?.();
      this.render();
      this._focusTrap.activate(this.toggleBtn);
    } else {
      this._focusTrap.deactivate({ restoreFocus: true });
    }
  }

  render() {
    const a11y = a11yService.getState();
    const speech = speechNarrator.getState();

    if (this.toggleBtn) {
      const hasSpecialState = a11y.reducedMotion || !a11y.singleKeyShortcuts || speech.enabled;
      this.toggleBtn.classList.toggle('is-a11y-active', hasSpecialState);
      this.toggleBtn.dataset.tooltip = t('hud.a11yTooltip', null, 'Accessibility & Spoken Tour');
      this.toggleBtn.setAttribute('aria-label', t('hud.a11yTooltip', null, 'Accessibility & Spoken Tour'));
    }

    this.popoverEl.setAttribute(
      'aria-label',
      t('a11y.title', null, 'Accessibility & Spoken Guide')
    );

    const portalsHtml = SEMANTIC_PORTALS.map((p) => {
      const isCur = p.sceneName === this.activeSceneName;
      const label = t(p.labelKey, null, p.fallback);
      return `
        <button
          type="button"
          class="a11y-portal-link"
          style="--portal-accent:${escapeHtml(p.accent)};"
          data-portal-query="${escapeHtml(p.query)}"
          ${isCur ? 'aria-current="page"' : ''}
        >
          <span class="a11y-portal-glyph" aria-hidden="true">${escapeHtml(p.glyph)}</span>
          <span>${escapeHtml(label)}</span>
        </button>
      `;
    }).join('');

    this.popoverEl.innerHTML = `
      <div class="a11y-popover__head">
        <div>
          <span class="a11y-popover__eyebrow">${escapeHtml(t('a11y.eyebrow', null, 'WCAG // INCLUSIVE 3D'))}</span>
          <h2 class="a11y-popover__title">${escapeHtml(t('a11y.title', null, 'Accessibility & Spoken Guide'))}</h2>
        </div>
        <button type="button" class="a11y-popover__close" data-a11y-close aria-label="${escapeHtml(
          t('a11y.close', null, 'Close')
        )}">&times;</button>
      </div>

      <section class="a11y-section">
        <span class="a11y-section__label">${escapeHtml(t('a11y.motionLabel', null, '3D Motion & Animation'))}</span>
        <div class="a11y-seg" role="group" aria-label="${escapeHtml(t('a11y.motionLabel', null, '3D Motion & Animation'))}">
          <button type="button" class="a11y-btn ${a11y.motionMode === 'auto' ? 'is-active' : ''}" data-motion="auto" aria-pressed="${a11y.motionMode === 'auto'}">${escapeHtml(t('a11y.motionAuto', null, 'Auto'))}</button>
          <button type="button" class="a11y-btn ${a11y.motionMode === 'reduce' ? 'is-active' : ''}" data-motion="reduce" aria-pressed="${a11y.motionMode === 'reduce'}">${escapeHtml(t('a11y.motionReduce', null, 'Reduced'))}</button>
          <button type="button" class="a11y-btn ${a11y.motionMode === 'full' ? 'is-active' : ''}" data-motion="full" aria-pressed="${a11y.motionMode === 'full'}">${escapeHtml(t('a11y.motionFull', null, 'Full'))}</button>
        </div>
        <p class="a11y-section__hint">${escapeHtml(
          a11y.reducedMotion
            ? t('a11y.motionActiveHint', null, 'Reduced motion active: camera swoops, Droste dive loops & bloom pulses are calmed.')
            : t('a11y.motionHint', null, 'Respects OS prefers-reduced-motion automatically or via manual override.')
        )}</p>
      </section>

      <section class="a11y-section">
        <span class="a11y-section__label">${escapeHtml(t('a11y.shortcutsLabel', null, 'Single-Key Shortcuts (WCAG 2.1.4)'))}</span>
        <div class="a11y-seg a11y-seg--2" role="group" aria-label="${escapeHtml(t('a11y.shortcutsLabel', null, 'Single-Key Shortcuts (WCAG 2.1.4)'))}">
          <button type="button" class="a11y-btn ${a11y.singleKeyShortcuts ? 'is-active' : ''}" data-shortcuts="on" aria-pressed="${a11y.singleKeyShortcuts}">${escapeHtml(t('a11y.on', null, 'On'))}</button>
          <button type="button" class="a11y-btn ${!a11y.singleKeyShortcuts ? 'is-active' : ''}" data-shortcuts="off" aria-pressed="${!a11y.singleKeyShortcuts}">${escapeHtml(t('a11y.off', null, 'Off'))}</button>
        </div>
        <p class="a11y-section__hint">${escapeHtml(
          t('a11y.shortcutsHint', null, 'Disable bare V/T/K/M/?/WASD keys while keeping ⌘K, Alt+←/→ & Esc active.')
        )}</p>
      </section>

      <section class="a11y-section">
        <span class="a11y-section__label">${escapeHtml(t('a11y.speechLabel', null, 'Spoken Accessibility & Audio Tour'))}</span>
        <div class="a11y-seg a11y-seg--2" role="group" aria-label="${escapeHtml(t('a11y.speechLabel', null, 'Spoken Accessibility & Audio Tour'))}">
          <button type="button" class="a11y-btn ${speech.enabled ? 'is-active' : ''}" data-speech="on" aria-pressed="${speech.enabled}">${escapeHtml(t('a11y.speechOn', null, 'Voice On'))}</button>
          <button type="button" class="a11y-btn ${!speech.enabled ? 'is-active' : ''}" data-speech="off" aria-pressed="${!speech.enabled}">${escapeHtml(t('a11y.speechOff', null, 'Voice Off'))}</button>
        </div>
        <button type="button" class="a11y-btn a11y-btn--cta" data-start-audio-tour>
          <span aria-hidden="true">▶</span>
          <span>${escapeHtml(t('a11y.startAudioTour', null, 'Start 2-Min Spoken Tour'))}</span>
        </button>
        <p class="a11y-section__hint">${escapeHtml(
          speech.supported
            ? t('a11y.speechHint', null, 'Speaks in your active locale and automatically ducks the ambient soundtrack.')
            : t('a11y.speechUnsupported', null, 'Web Speech synthesis is unavailable in this browser; captions remain active.')
        )}</p>
      </section>

      <nav class="a11y-section" aria-label="${escapeHtml(t('a11y.portalsLabel', null, '3D Scene Portals (Keyboard Mirror)'))}">
        <span class="a11y-section__label">${escapeHtml(t('a11y.portalsLabel', null, '3D Scene Portals (Keyboard Mirror)'))}</span>
        <div class="a11y-portal-grid">${portalsHtml}</div>
      </nav>
    `;

    this.popoverEl.querySelector('[data-a11y-close]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setOpen(false);
    });

    this.popoverEl.querySelectorAll('[data-motion]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        a11yService.setMotionMode(btn.dataset.motion);
      });
    });

    this.popoverEl.querySelectorAll('[data-shortcuts]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        a11yService.setSingleKeyShortcuts(btn.dataset.shortcuts === 'on');
      });
    });

    this.popoverEl.querySelectorAll('[data-speech]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const enable = btn.dataset.speech === 'on';
        speechNarrator.setEnabled(enable, { fromGesture: true });
        if (enable) {
          speechNarrator.announceScene(this.activeSceneName);
        }
      });
    });

    this.popoverEl.querySelector('[data-start-audio-tour]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setOpen(false);
      this.onStartAudioTour?.();
    });

    this.popoverEl.querySelectorAll('[data-portal-query]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const q = btn.dataset.portalQuery || '';
        this.setOpen(false);
        this.onNavigateQuery?.(q);
      });
    });
  }

  dispose() {
    this._focusTrap.deactivate({ restoreFocus: false });
    window.removeEventListener('pointerdown', this._onDocPointerDown);
    this._unsubA11y?.();
    this._unsubSpeech?.();
    this._unsubLocale?.();
    this.popoverEl?.remove();
  }
}
