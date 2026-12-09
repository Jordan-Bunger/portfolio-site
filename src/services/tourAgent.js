/**
 * Autonomous Persona-Aware Tour Agent & Evolutionary Counterexample Hunter
 *
 * 1. Persona Guided Tours: orchestrates a 4-stop curated 3D flight across the
 *    portfolio with a sleek non-intrusive bottom narration pill (Pause / Next / Take Over).
 * 2. Autonomous Counterexample Hunter: pure-JS evolutionary + combinatorial ops search
 *    using exact invariants (`hypergraphInvariants.js`), flashing top candidates live
 *    in 3D inside `ConjecturesScene` before locking onto the winning extremal specimen!
 */

import {
  HYPERGRAPH_CATALOG,
  canonicalSignature,
  createHypergraphRecord,
  reduceMatrixT0,
} from '../math/hypergraphs.js';
import { getInvariantsForHypergraph } from '../math/hypergraphInvariants.js';
import { combineHypergraphs } from '../math/hypergraphOps.js';
import { CONJECTURE_BENCHMARKS } from '../math/conjectures.js';
import { getN4SliceGallery } from '../math/hypergraphSlices4.js';
import { HUNTER_GOALS, PERSONA_TOURS } from '../math/nlNavigator.js';
import { SPOKEN_FULL_SITE_TOUR } from '../data/a11yDirectory.js';
import { resolveInitialDeepLink } from './deepLinkRouter.js';
import { speechNarrator } from './speechNarrator.js';
import { a11yService } from './a11yService.js';
import { subscribeLocale, t } from './i18n.js';
import { achievements } from './achievements.js';

/**
 * Pure-JS synchronous Counterexample Hunter (deterministic & testable in Node!).
 * Evolves candidate hypergraphs via catalog seeds, n=4 slices, ops combinations, and
 * controlled bit-flip mutations to optimize the target combinatorial objective.
 */
export function runCounterexampleHuntSync(goalId = 'max-gap', { maxCandidates = 42 } = {}) {
  const goal = HUNTER_GOALS.find((g) => g.id === goalId) || HUNTER_GOALS[0];

  const seedPool = [
    ...HYPERGRAPH_CATALOG.filter((h) => h.numEdges >= 2),
    ...CONJECTURE_BENCHMARKS.map((b) => b.record),
    ...(getN4SliceGallery('n4-non-konig')?.members?.slice(0, 10) || []),
    ...(getN4SliceGallery('n4-3uniform')?.members?.slice(0, 8) || []),
  ];

  // Add a few deterministic algebraic mutations via hypergraphOps (amalgamation & aligned union)
  const mutated = [];
  const tri = HYPERGRAPH_CATALOG.find((h) => h.id === 'e3-03');
  const overlap = HYPERGRAPH_CATALOG.find((h) => h.id === 'e2-overlapping');
  if (tri && overlap) {
    mutated.push(combineHypergraphs([tri, overlap], 'vertex-amalgamation', { reduceT0: true }).result);
    mutated.push(combineHypergraphs([tri, tri], 'direct-sum', { reduceT0: true }).result);
  }

  // Deterministic single-bit flip perturbations on the Non-Helly Triangle & K_4^(3)
  const baseMat = [
    [1, 1, 0, 1],
    [0, 1, 1, 1],
    [1, 0, 1, 1],
    [1, 1, 1, 0],
  ];
  for (let r = 0; r < baseMat.length; r += 1) {
    const clone = baseMat.map((row) => row.slice());
    clone[r][r % 4] = clone[r][r % 4] ? 0 : 1;
    const red = reduceMatrixT0(clone, { stripEmpty: true, dedupeEdges: true, collapseTwins: true }).matrix;
    if (red.length >= 3 && (red[0]?.length || 0) >= 3) {
      mutated.push(
        createHypergraphRecord({
          id: `hunt-mut-${r + 1}`,
          name: `Evolved Candidate #${r + 1}`,
          matrix: red,
          source: 'hunter',
          canonicalize: false,
        })
      );
    }
  }

  const allCandidates = [];
  const seen = new Set();
  for (const h of [...seedPool, ...mutated]) {
    if (!h?.matrix?.length) continue;
    const sig = h.signature || canonicalSignature(h.matrix).signature;
    if (seen.has(sig)) continue;
    seen.add(sig);
    allCandidates.push(h);
    if (allCandidates.length >= maxCandidates) break;
  }

  const scoreCandidate = (hg, inv) => {
    if (goal.id === 'max-gap') {
      return inv.integralityGap * 10 + (inv.isKonig ? 0 : 5) - hg.numVertices * 0.1;
    }
    if (goal.id === 'helly-unbalanced') {
      const match = inv.helly.isHelly && !inv.balancedness.isBalanced;
      return (match ? 100 : 0) + (inv.helly.isHelly ? 10 : 0) + (!inv.balancedness.isBalanced ? 10 : 0) - hg.numEdges;
    }
    if (goal.id === 'non-konig-4e') {
      const match = hg.numEdges === 4 && !inv.isKonig;
      return (match ? 100 : 0) + inv.integralityGap * 15 - hg.numVertices;
    }
    if (goal.id === 'non-2-colorable') {
      const noSingletons = !inv.weakColoring.hasSingletonEdge;
      const match = noSingletons && !inv.weakColoring.hasPropertyB;
      return (match ? 100 : 0) + (inv.weakColoring.value || 0) * 10 - hg.numEdges * 0.5;
    }
    return inv.integralityGap;
  };

  let best = null;
  let bestScore = -Infinity;
  const milestones = [];

  for (const hg of allCandidates) {
    const inv = getInvariantsForHypergraph(hg);
    const sc = scoreCandidate(hg, inv);
    if (sc > bestScore) {
      bestScore = sc;
      best = { hg, inv, score: Number(sc.toFixed(2)) };
      milestones.push(best);
    }
  }

  const recommendedTab =
    goal.id === 'non-2-colorable'
      ? 'property-b'
      : goal.id === 'helly-unbalanced'
      ? 'sunflower'
      : 'ryser';

  return {
    goal,
    evaluatedCount: allCandidates.length,
    best,
    milestones: milestones.slice(-5),
    recommendedTab,
    summary: best
      ? `Evaluated ${allCandidates.length} candidates → Winner: ${best.hg.name} (ν=${best.inv.nu}, τ=${best.inv.tau}, gap=${best.inv.integralityGapLabel}, Helly=${best.inv.helly.isHelly}, Bal=${best.inv.balancedness.isBalanced}).`
      : 'No matching candidate found.',
  };
}

export class TourAndHunterAgent {
  constructor() {
    this.sceneManager = null;
    this.sceneRegistry = {};

    this.activeTour = null;
    this.tourIndex = 0;
    this.tourPaused = false;
    this.tourSpoken = false;
    this._tourTimer = null;

    this._huntTimer = null;
    this._isHunting = false;
    this._activeCaption = '';
    this._listeners = new Set();
    this.bannerEl = null;

    this._unsubLocale = subscribeLocale(() => {
      if (this.activeTour) {
        this._renderTourBanner();
        this._emit();
      }
    });
  }

  getState() {
    return {
      activeTour: this.activeTour ? { id: this.activeTour.id, label: this.activeTour.label } : null,
      tourIndex: this.tourIndex,
      tourPaused: this.tourPaused,
      tourSpoken: this.tourSpoken,
      isHunting: this._isHunting,
      activeCaption: this._activeCaption,
    };
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _emit() {
    const snap = this.getState();
    for (const fn of this._listeners) {
      try {
        fn(snap);
      } catch {
        // isolate subscriber errors
      }
    }
  }

  bind({ sceneManager, sceneRegistry }) {
    this.sceneManager = sceneManager;
    this.sceneRegistry = sceneRegistry || {};
  }

  _ensureBanner() {
    if (this.bannerEl) return this.bannerEl;
    const el = document.createElement('div');
    el.className = 'agent-tour-banner';
    el.hidden = true;
    document.body.appendChild(el);
    this.bannerEl = el;
    return el;
  }

  _hideBanner() {
    if (this.bannerEl) this.bannerEl.hidden = true;
  }

  stopAll() {
    clearTimeout(this._tourTimer);
    clearTimeout(this._huntTimer);
    this._tourTimer = null;
    this._huntTimer = null;
    this.activeTour = null;
    this.tourPaused = false;
    this.tourSpoken = false;
    this._isHunting = false;
    this._activeCaption = '';
    speechNarrator.stop();
    this._hideBanner();
    this._emit();
  }

  _resolveStopCaption(tour, idx) {
    const stop = tour?.stops?.[idx];
    if (!stop) return '';
    if (tour.id === 'hiring-manager') {
      return t(`tour.stop.hiring.${idx}`, null, stop.caption);
    }
    return stop.caption;
  }

  startTour(personaId = 'hiring-manager', { spoken = null } = {}) {
    this.stopAll();
    const tour =
      personaId === 'spoken-full'
        ? SPOKEN_FULL_SITE_TOUR
        : PERSONA_TOURS.find((tr) => tr.id === personaId) || PERSONA_TOURS[0];
    this.activeTour = tour;
    this.tourIndex = 0;
    this.tourPaused = false;
    this.tourSpoken = spoken === null ? speechNarrator.isEnabled() : Boolean(spoken);
    if (this.tourSpoken) {
      speechNarrator.setEnabled(true, { fromGesture: true, persist: false });
      achievements.recordSpokenTour?.();
    }
    this._goToTourStop(0);
    return { label: tour.label, firstScene: tour.stops[0]?.query || '', spoken: this.tourSpoken };
  }

  _scheduleNextStop(delayMs) {
    clearTimeout(this._tourTimer);
    if (!this.activeTour || this.tourPaused) return;
    if (this.tourIndex >= this.activeTour.stops.length - 1) return;
    this._tourTimer = setTimeout(() => {
      if (this.activeTour && !this.tourPaused) {
        this._goToTourStop(this.tourIndex + 1);
      }
    }, delayMs);
  }

  _goToTourStop(idx) {
    if (!this.activeTour || !this.sceneManager) return;
    const stops = this.activeTour.stops;
    if (idx < 0 || idx >= stops.length) {
      this.stopAll();
      return;
    }
    this.tourIndex = idx;
    const stop = stops[idx];
    const targetScene = resolveInitialDeepLink(stop.query, this.sceneRegistry);
    if (targetScene) {
      this.sceneManager.navigateTo(targetScene);
    }

    const caption = this._resolveStopCaption(this.activeTour, idx);
    this._activeCaption = caption;
    a11yService.announce(caption);
    this._renderTourBanner();
    this._emit();
    clearTimeout(this._tourTimer);
    speechNarrator.stop();

    if (this.tourPaused) return;

    if (this.tourSpoken) {
      const started = speechNarrator.speak(caption, {
        force: true,
        onEnd: () => {
          if (this.activeTour && !this.tourPaused && this.tourIndex === idx) {
            this._scheduleNextStop(1600);
          }
        },
      });
      if (!started) {
        this._scheduleNextStop(6800);
      }
    } else {
      this._scheduleNextStop(6500);
    }
  }

  _renderTourBanner() {
    if (!this.activeTour) return;
    const banner = this._ensureBanner();
    const caption = this._resolveStopCaption(this.activeTour, this.tourIndex);
    const isLast = this.tourIndex >= this.activeTour.stops.length - 1;
    const eyebrowText = t(
      'tour.eyebrow',
      { label: this.activeTour.shortLabel.toUpperCase() },
      `AGENT TOUR · ${this.activeTour.shortLabel.toUpperCase()}`
    );

    banner.hidden = false;
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', eyebrowText);
    banner.innerHTML = `
      <div class="agent-tour-banner__body">
        <span class="agent-tour-banner__eyebrow" style="color:${this.activeTour.accent};">✦ ${eyebrowText}${this.tourSpoken ? ` · ${t('tour.spokenBadge', null, 'VOICE')}` : ''}</span>
        <span class="agent-tour-banner__caption">${caption}</span>
      </div>
      <div class="agent-tour-banner__controls">
        <button type="button" class="hg-pill ${this.tourSpoken ? 'is-active' : ''}" data-tour-act="toggle-voice">${this.tourSpoken ? t('tour.muteVoice', null, 'Mute Voice') : t('tour.speakVoice', null, 'Speak')}</button>
        ${this.tourSpoken ? `<button type="button" class="hg-pill" data-tour-act="replay">${t('tour.replay', null, 'Replay')}</button>` : ''}
        <button type="button" class="hg-pill" data-tour-act="toggle-pause">${this.tourPaused ? t('tour.resume', null, '▶ Resume') : t('tour.pause', null, '❚❚ Pause')}</button>
        ${!isLast ? `<button type="button" class="hg-pill is-active" data-tour-act="next">${t('tour.next', null, 'Next →')}</button>` : ''}
        <button type="button" class="hg-pill" data-tour-act="stop">${t('tour.takeOver', null, 'Take Over ×')}</button>
      </div>
    `;

    banner.querySelector('[data-tour-act="toggle-voice"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.tourSpoken = !this.tourSpoken;
      if (this.tourSpoken) {
        speechNarrator.setEnabled(true, { fromGesture: true, persist: false });
        achievements.recordSpokenTour?.();
        const curCap = this._resolveStopCaption(this.activeTour, this.tourIndex);
        speechNarrator.speak(curCap, { force: true });
      } else {
        speechNarrator.stop();
      }
      this._renderTourBanner();
    });
    banner.querySelector('[data-tour-act="replay"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const curCap = this._resolveStopCaption(this.activeTour, this.tourIndex);
      speechNarrator.speak(curCap, { force: true });
    });
    banner.querySelector('[data-tour-act="toggle-pause"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.tourPaused = !this.tourPaused;
      clearTimeout(this._tourTimer);
      if (this.tourPaused) {
        speechNarrator.stop();
      }
      this._renderTourBanner();
      if (!this.tourPaused && this.tourIndex < this.activeTour.stops.length - 1) {
        this._scheduleNextStop(4500);
      }
    });
    banner.querySelector('[data-tour-act="next"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._goToTourStop(this.tourIndex + 1);
    });
    banner.querySelector('[data-tour-act="stop"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.stopAll();
    });
  }

  startCounterexampleHunt(goalId = 'max-gap') {
    this.stopAll();
    const result = runCounterexampleHuntSync(goalId);
    const conjScene = this.sceneRegistry.Conjectures;
    if (!conjScene || !this.sceneManager) return result;

    if (this.sceneManager.activeScene !== conjScene) {
      this.sceneManager.navigateTo(conjScene);
    }

    const banner = this._ensureBanner();
    banner.hidden = false;
    this._isHunting = true;
    this._emit();

    const milestones = result.milestones;
    let step = 0;

    const showNextMilestone = () => {
      const m = milestones[step];
      if (!m) return;
      const isFinal = step === milestones.length - 1;
      conjScene.setHypergraph(m.hg, { conjectureId: result.recommendedTab, twinMode: false });
      this._isHunting = !isFinal;
      this._activeCaption = isFinal
        ? result.summary
        : `Scanning ${result.evaluatedCount} structures… Best so far: ${m.hg.name} (score ${m.score})`;
      this._emit();

      banner.innerHTML = `
        <div class="agent-tour-banner__body">
          <span class="agent-tour-banner__eyebrow" style="color:#fbbf24;">✦ COUNTEREXAMPLE HUNTER · ${result.goal.label}</span>
          <span class="agent-tour-banner__caption">${isFinal ? result.summary : `Scanning ${result.evaluatedCount} structures… Best so far: ${m.hg.name} (score ${m.score})`}</span>
        </div>
        <div class="agent-tour-banner__controls">
          <button type="button" class="hg-pill" data-hunt-close>${isFinal ? 'Done ✓' : 'Stop'}</button>
        </div>
      `;
      banner.querySelector('[data-hunt-close]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.stopAll();
      });

      if (!isFinal) {
        step += 1;
        this._huntTimer = setTimeout(showNextMilestone, 420);
      }
    };

    showNextMilestone();
    return result;
  }
}

export const tourAgent = new TourAndHunterAgent();
