import '../styles/about-hud.css';
import {
  ABOUT_VISITED_PLACES,
  formatLatLon,
  getIncomingLegForStopIndex,
  getStopById,
} from '../data/aboutJourney.js';
import {
  NORTH_AMERICA_REGIONS_GEOJSON,
  getNorthAmericaCoverageStats,
} from '../data/northAmericaRegionsGeoJson.js';
import { subscribeLocale, t } from '../services/i18n.js';

const MOBILE_BREAKPOINT = 860;

export class AboutHUD {
  constructor(
    topics,
    stops = [],
    journeyData = { legs: [], totalKm: 0, totalMi: 0, completedKm: 0, completedMi: 0 },
    {
      onClose,
      onPrevStop,
      onNextStop,
      onSelectStop,
      onSelectTopic,
      onToggleAutoplay,
      onTimelineToggle,
      onSetLayerFilter,
      onToggleChoropleth,
      onToggleTripArcs,
      onSelectVisited,
    } = {}
  ) {
    this.topics = Array.isArray(topics) ? topics : [];
    this.stops = Array.isArray(stops) ? stops : [];
    this.journeyData = journeyData || { legs: [], totalKm: 0, totalMi: 0 };

    this.onClose = typeof onClose === 'function' ? onClose : null;
    this.onPrevStop = typeof onPrevStop === 'function' ? onPrevStop : null;
    this.onNextStop = typeof onNextStop === 'function' ? onNextStop : null;
    this.onSelectStop = typeof onSelectStop === 'function' ? onSelectStop : null;
    this.onSelectTopic = typeof onSelectTopic === 'function' ? onSelectTopic : null;
    this.onToggleAutoplay = typeof onToggleAutoplay === 'function' ? onToggleAutoplay : null;
    this.onTimelineToggle = typeof onTimelineToggle === 'function' ? onTimelineToggle : null;
    this.onSetLayerFilter = typeof onSetLayerFilter === 'function' ? onSetLayerFilter : null;
    this.onToggleChoropleth = typeof onToggleChoropleth === 'function' ? onToggleChoropleth : null;
    this.onToggleTripArcs = typeof onToggleTripArcs === 'function' ? onToggleTripArcs : null;
    this.onSelectVisited = typeof onSelectVisited === 'function' ? onSelectVisited : null;
    this._layerState = { pinFilter: 'all', showChoropleth: true, showTripArcs: false };
    this._coverageOpen = false;

    this.root = null;
    this.cardEl = null;
    this.eyebrowEl = null;
    this.titleEl = null;
    this.stopBannerEl = null;
    this.stopSummaryEl = null;
    this.listEl = null;
    this.bodyEl = null;
    this.topicButtons = [];
    this.dotButtons = [];

    this.timelineEl = null;
    this.timelinePlayBtn = null;
    this.timelineTelemetryEl = null;
    this.timelineCollapseBtn = null;
    this.timelineFillEl = null;
    this.timelineStopButtons = [];

    this._mounted = false;
    this._open = false;
    this._activeStopIndex = -1;
    this._activeTopicIndex = 0;
    this._autoplaying = false;
    this._timelineCollapsed = false;
    this._copyFeedbackTimer = null;
    this._cleanupFns = [];
  }

  isOpen() {
    return this._open;
  }

  isMobileLayout(width = window.innerWidth) {
    return width <= MOBILE_BREAKPOINT;
  }

  mount() {
    if (this._mounted) return;

    this._timelineCollapsed = false;
    this.root = document.createElement('div');
    this.root.id = 'about-hud';
    this.root.className = 'about-hud';

    const topicTabsMarkup = this.topics
      .map(
        (topic, idx) => `
          <button
            type="button"
            class="about-card__topic-btn"
            data-action="select-topic"
            data-topic-index="${idx}"
            aria-pressed="false"
          >
            <span class="about-card__topic-num">${topic.number}</span>
            <span>${topic.label}</span>
          </button>`
      )
      .join('');

    const dotsMarkup = this.stops
      .map(
        (stop, idx) => `
          <button
            type="button"
            class="about-card__dot ${stop.kind === 'hub' ? 'is-hub' : ''}"
            data-action="select-dot"
            data-stop-index="${idx}"
            aria-label="${stop.fullLabel}"
            title="${stop.number} · ${stop.fullLabel}"
          ></button>`
      )
      .join('');

    const timelinePillsMarkup = this.stops
      .map((stop, idx) => {
        const incoming = getIncomingLegForStopIndex(idx);
        const legAttr = incoming ? `${incoming.fromLabel} → ${incoming.toLabel} (${incoming.km.toLocaleString()} km)` : stop.fullLabel;
        return `
          <button
            type="button"
            class="about-timeline__stop ${stop.kind === 'hub' ? 'is-hub' : ''}"
            data-action="select-timeline-stop"
            data-stop-index="${idx}"
            title="${legAttr}"
            aria-current="false"
          >
            <span class="about-timeline__stop-dot" aria-hidden="true"></span>
            <span class="about-timeline__stop-num">${stop.number}</span>
            <span class="about-timeline__stop-label">${stop.shortLabel}</span>
          </button>`;
      })
      .join('');

    this.root.innerHTML = `
      <aside
        class="about-card"
        data-about-card
        role="region"
        aria-label="About profile and career stop details"
        aria-hidden="true"
      >
        <div class="about-card__header">
          <div class="about-card__heading-group">
            <span class="about-card__eyebrow" data-field="eyebrow"></span>
            <h2 class="about-card__title" data-field="title"></h2>
          </div>
          <div class="about-card__header-actions">
            <button
              type="button"
              class="about-card__share"
              data-action="copy-stop-link"
              aria-label="Copy stop deep-link"
              title="${t('aboutGlobe.shareStop', null, 'Copy stop link')}"
            >↗</button>
            <button
              type="button"
              class="about-card__close"
              data-action="close"
              aria-label="Close detail card"
              title="${t('about.closeTitle', null, 'Close (Esc)')}"
            >&times;</button>
          </div>
        </div>

        <div class="about-card__topics" role="tablist" aria-label="Profile topics">
          ${topicTabsMarkup}
        </div>

        <div class="about-card__body" data-card-body>
          <div class="about-stop-banner" data-stop-banner hidden></div>
          <p class="about-stop-summary" data-stop-summary hidden></p>
          <ul class="about-card__list" data-field="list"></ul>
        </div>

        <div class="about-card__footer">
          <button
            type="button"
            class="about-card__nav-btn"
            data-action="prev"
            aria-label="Previous career stop"
          >${t('about.prev', null, '← Prev')}</button>

          <div class="about-card__progress" role="group" aria-label="Career journey progress">
            ${dotsMarkup}
          </div>

          <button
            type="button"
            class="about-card__nav-btn"
            data-action="next"
            aria-label="Next career stop"
          >${t('about.next', null, 'Next →')}</button>
        </div>
      </aside>

      <section
        class="about-timeline"
        data-about-timeline
        role="region"
        aria-label="Career and life geographic timeline"
      >
        <div class="about-timeline__bar">
          <button
            type="button"
            class="about-timeline__play"
            data-action="toggle-autoplay"
            aria-pressed="false"
          >
            <span class="about-timeline__play-icon" aria-hidden="true">▶</span>
            <span data-field="play-label">${t('aboutGlobe.playJourney', null, 'Play Journey')}</span>
          </button>

          <div class="about-timeline__telemetry" data-field="telemetry"></div>

          <div class="about-timeline__layers" role="group" aria-label="Globe pin & map layers">
            <button type="button" class="about-layer-pill is-active" data-layer-filter="all">${t('p11.about.filterAll', null, 'All')}</button>
            <button type="button" class="about-layer-pill" data-layer-filter="lived">${t('p11.about.filterLived', null, 'Lived')}</button>
            <button type="button" class="about-layer-pill" data-layer-filter="visited">${t('p11.about.filterVisited', null, 'Visited')}</button>
            <button type="button" class="about-layer-pill" data-layer-filter="hub">${t('p11.about.filterHubs', null, 'Hubs')}</button>
            <button type="button" class="about-layer-pill is-active" data-action="toggle-choropleth" title="Toggle US States (37/50) & Canada (3/13) shading">US/CA 37·3</button>
            <button type="button" class="about-layer-pill" data-action="toggle-trip-arcs" title="Toggle chronological visited trip arcs">Trip Arcs</button>
            <button type="button" class="about-layer-pill" data-action="toggle-coverage-drawer" title="View visited vs unvisited US states & Canadian provinces">Atlas ▾</button>
          </div>

          <button
            type="button"
            class="about-timeline__collapse"
            data-action="toggle-timeline"
            aria-expanded="true"
            title="${t('aboutGlobe.toggleTimeline', null, 'Toggle timeline')}"
          >${t('aboutGlobe.hideTimeline', null, 'Hide')}</button>
        </div>

        <div class="about-region-toast" data-region-toast hidden></div>
        <div class="about-coverage-drawer" data-coverage-drawer hidden></div>

        <div class="about-timeline__track-wrap" data-timeline-body>
          <div class="about-timeline__rail" aria-hidden="true">
            <div class="about-timeline__rail-fill" data-timeline-fill></div>
          </div>
          <div class="about-timeline__stops" role="list">
            ${timelinePillsMarkup}
          </div>
        </div>
      </section>
    `;

    document.body.appendChild(this.root);

    this.cardEl = this.root.querySelector('[data-about-card]');
    this.eyebrowEl = this.root.querySelector('[data-field="eyebrow"]');
    this.titleEl = this.root.querySelector('[data-field="title"]');
    this.stopBannerEl = this.root.querySelector('[data-stop-banner]');
    this.stopSummaryEl = this.root.querySelector('[data-stop-summary]');
    this.listEl = this.root.querySelector('[data-field="list"]');
    this.bodyEl = this.root.querySelector('[data-card-body]');
    this.topicButtons = Array.from(this.root.querySelectorAll('[data-action="select-topic"]'));
    this.dotButtons = Array.from(this.root.querySelectorAll('[data-action="select-dot"]'));

    this.timelineEl = this.root.querySelector('[data-about-timeline]');
    this.timelinePlayBtn = this.root.querySelector('[data-action="toggle-autoplay"]');
    this.timelineTelemetryEl = this.root.querySelector('[data-field="telemetry"]');
    this.timelineCollapseBtn = this.root.querySelector('[data-action="toggle-timeline"]');
    this.timelineFillEl = this.root.querySelector('[data-timeline-fill]');
    this.timelineStopButtons = Array.from(
      this.root.querySelectorAll('[data-action="select-timeline-stop"]')
    );
    this.regionToastEl = this.root.querySelector('[data-region-toast]');
    this.coverageDrawerEl = this.root.querySelector('[data-coverage-drawer]');

    this.root.querySelectorAll('[data-layer-filter]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onSetLayerFilter?.(btn.dataset.layerFilter);
      });
    });
    this.root.querySelector('[data-action="toggle-choropleth"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onToggleChoropleth?.();
    });
    this.root.querySelector('[data-action="toggle-trip-arcs"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onToggleTripArcs?.();
    });
    this.root.querySelector('[data-action="toggle-coverage-drawer"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._coverageOpen = !this._coverageOpen;
      this._renderCoverageDrawer();
    });

    const closeBtn = this.root.querySelector('[data-action="close"]');
    const shareBtn = this.root.querySelector('[data-action="copy-stop-link"]');
    const prevBtn = this.root.querySelector('[data-action="prev"]');
    const nextBtn = this.root.querySelector('[data-action="next"]');

    const bind = (el, eventName, handler) => {
      if (!el) return;
      el.addEventListener(eventName, handler);
      this._cleanupFns.push(() => el.removeEventListener(eventName, handler));
    };

    bind(closeBtn, 'click', (e) => {
      e.stopPropagation();
      this.onClose?.();
    });

    bind(shareBtn, 'click', (e) => {
      e.stopPropagation();
      this._copyActiveStopLink(shareBtn);
    });

    bind(prevBtn, 'click', (e) => {
      e.stopPropagation();
      this.onPrevStop?.();
    });

    bind(nextBtn, 'click', (e) => {
      e.stopPropagation();
      this.onNextStop?.();
    });

    bind(this.timelinePlayBtn, 'click', (e) => {
      e.stopPropagation();
      this.onToggleAutoplay?.();
    });

    bind(this.timelineCollapseBtn, 'click', (e) => {
      e.stopPropagation();
      this._setTimelineCollapsed(!this._timelineCollapsed);
    });

    this.topicButtons.forEach((btn, idx) => {
      bind(btn, 'click', (e) => {
        e.stopPropagation();
        this.onSelectTopic?.(idx);
      });
    });

    this.dotButtons.forEach((btn, idx) => {
      bind(btn, 'click', (e) => {
        e.stopPropagation();
        this.onSelectStop?.(idx);
      });
    });

    this.timelineStopButtons.forEach((btn, idx) => {
      bind(btn, 'click', (e) => {
        e.stopPropagation();
        this.onSelectStop?.(idx);
      });
    });

    this._cleanupFns.push(
      subscribeLocale(() => {
        this._syncLocalizedText();
        if (this._open) {
          this._renderCardContent();
        }
        this._renderTimelineTelemetry();
      })
    );

    this._mounted = true;
    this._open = false;
    this._activeStopIndex = -1;
    this._autoplaying = false;
    this._syncLocalizedText();
    this._renderTimelineTelemetry();
  }

  _setTimelineCollapsed(collapsed) {
    this._timelineCollapsed = Boolean(collapsed);
    if (this.timelineEl) {
      this.timelineEl.classList.toggle('is-collapsed', this._timelineCollapsed);
    }
    if (this.timelineCollapseBtn) {
      this.timelineCollapseBtn.setAttribute('aria-expanded', String(!this._timelineCollapsed));
      this.timelineCollapseBtn.textContent = this._timelineCollapsed
        ? t('aboutGlobe.showTimeline', null, 'Timeline')
        : t('aboutGlobe.hideTimeline', null, 'Hide');
    }
    document.body.classList.toggle('about-timeline-collapsed', this._timelineCollapsed);
    this.onTimelineToggle?.(this._timelineCollapsed);
  }

  _copyActiveStopLink(btn) {
    const stop = this.stops[this._activeStopIndex];
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://jordanbunger.info';
    const url = stop ? `${origin}/?scene=about&stop=${encodeURIComponent(stop.id)}` : `${origin}/?scene=about`;
    try {
      navigator.clipboard?.writeText(url);
    } catch {
      // Ignore clipboard permission errors
    }
    if (!btn) return;
    btn.classList.add('is-copied');
    btn.textContent = '✓';
    btn.title = t('aboutGlobe.linkCopied', null, 'Copied link');
    clearTimeout(this._copyFeedbackTimer);
    this._copyFeedbackTimer = setTimeout(() => {
      if (btn) {
        btn.classList.remove('is-copied');
        btn.textContent = '↗';
        btn.title = t('aboutGlobe.shareStop', null, 'Copy stop link');
      }
    }, 1600);
  }

  _syncLocalizedText() {
    if (!this.root) return;
    const prevBtn = this.root.querySelector('[data-action="prev"]');
    const nextBtn = this.root.querySelector('[data-action="next"]');
    const closeBtn = this.root.querySelector('[data-action="close"]');
    const shareBtn = this.root.querySelector('[data-action="copy-stop-link"]');
    const playLabel = this.root.querySelector('[data-field="play-label"]');

    if (prevBtn) prevBtn.textContent = t('about.prev', null, '← Prev');
    if (nextBtn) nextBtn.textContent = t('about.next', null, 'Next →');
    if (closeBtn) closeBtn.title = t('about.closeTitle', null, 'Close (Esc)');
    if (shareBtn && !shareBtn.classList.contains('is-copied')) {
      shareBtn.title = t('aboutGlobe.shareStop', null, 'Copy stop link');
    }
    if (playLabel) {
      playLabel.textContent = this._autoplaying
        ? t('aboutGlobe.pauseJourney', null, 'Pause')
        : t('aboutGlobe.playJourney', null, 'Play Journey');
    }
    if (this.timelineCollapseBtn) {
      this.timelineCollapseBtn.textContent = this._timelineCollapsed
        ? t('aboutGlobe.showTimeline', null, 'Timeline')
        : t('aboutGlobe.hideTimeline', null, 'Hide');
    }
  }

  _renderTimelineTelemetry() {
    if (!this.timelineTelemetryEl) return;
    const stop = this.stops[this._activeStopIndex];
    const incoming = getIncomingLegForStopIndex(this._activeStopIndex);

    if (stop && incoming) {
      this.timelineTelemetryEl.innerHTML = `
        <span class="about-timeline__leg">${incoming.fromLabel} → ${incoming.toLabel}</span>
        <span class="about-timeline__dist">${incoming.km.toLocaleString()} km · ${incoming.mi.toLocaleString()} mi</span>
      `;
    } else if (stop) {
      const era = t(stop.eraKey, null, stop.eraFallback);
      this.timelineTelemetryEl.innerHTML = `
        <span class="about-timeline__leg">${stop.fullLabel}</span>
        <span class="about-timeline__dist">${era}</span>
      `;
    } else {
      const totalKm = (this.journeyData?.totalKm || 0).toLocaleString();
      const summary = t(
        'aboutGlobe.totalRoute',
        { stops: this.stops.length, km: totalKm },
        `${this.stops.length} stops · ${totalKm} km great-circle`
      );
      this.timelineTelemetryEl.innerHTML = `<span class="about-timeline__dist">${summary}</span>`;
    }
  }

  _renderCardContent() {
    const topic = this.topics[this._activeTopicIndex] || this.topics[0];
    const stop = this.stops[this._activeStopIndex] || null;
    if (!topic) return;

    if (this.eyebrowEl) {
      this.eyebrowEl.textContent = topic.eyebrow;
    }
    if (this.titleEl) {
      this.titleEl.textContent = topic.title;
    }

    if (this.stopBannerEl) {
      if (stop) {
        const isHub = stop.kind === 'hub';
        const kindBadge = isHub
          ? t('aboutGlobe.priorityHub', null, 'Priority Hub')
          : t('aboutGlobe.careerChapter', null, 'Career Chapter');
        const era = t(stop.eraKey, null, stop.eraFallback);
        const role = t(stop.roleKey, null, stop.roleFallback);
        const incoming = getIncomingLegForStopIndex(this._activeStopIndex);
        const legBadge = incoming
          ? `<span class="about-stop-banner__leg">${incoming.fromLabel} → ${incoming.toLabel} · ${incoming.km.toLocaleString()} km</span>`
          : `<span class="about-stop-banner__leg">${t('aboutGlobe.originPoint', null, 'Journey Origin')}</span>`;

        this.stopBannerEl.hidden = false;
        this.stopBannerEl.classList.toggle('is-hub', isHub);
        this.stopBannerEl.innerHTML = `
          <div class="about-stop-banner__top">
            <span class="about-stop-banner__place">${stop.number} · ${stop.fullLabel}</span>
            <span class="about-stop-banner__badge">${kindBadge}</span>
          </div>
          <div class="about-stop-banner__role">${era} — ${role}</div>
          <div class="about-stop-banner__meta">
            <span class="about-stop-banner__coords">${formatLatLon(stop.latDeg, stop.lonDeg)}</span>
            ${legBadge}
          </div>
        `;
      } else {
        this.stopBannerEl.hidden = true;
      }
    }

    if (this.stopSummaryEl) {
      if (stop) {
        this.stopSummaryEl.hidden = false;
        this.stopSummaryEl.textContent = t(stop.summaryKey, null, stop.summaryFallback);
      } else {
        this.stopSummaryEl.hidden = true;
      }
    }

    if (this.listEl) {
      this.listEl.innerHTML = topic.bullets
        .map(
          (bullet) =>
            `<li class="about-card__item"><strong>${bullet.lead}</strong> ${bullet.html}</li>`
        )
        .join('');
    }

    this.topicButtons.forEach((btn, idx) => {
      const active = idx === this._activeTopicIndex;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  _syncStopIndicators() {
    const idx = this._activeStopIndex;
    const total = Math.max(this.stops.length - 1, 1);

    this.dotButtons.forEach((dot, i) => {
      const active = i === idx;
      dot.classList.toggle('is-active', active);
      dot.setAttribute('aria-current', active ? 'step' : 'false');
    });

    this.timelineStopButtons.forEach((btn, i) => {
      const active = i === idx;
      const visited = idx >= 0 && i <= idx;
      btn.classList.toggle('is-active', active);
      btn.classList.toggle('is-passed', visited);
      btn.setAttribute('aria-current', active ? 'step' : 'false');
      if (active && typeof btn.scrollIntoView === 'function' && this.isMobileLayout()) {
        try {
          btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        } catch {
          // Ignore scroll issues
        }
      }
    });

    if (this.timelineFillEl) {
      const pct = idx <= 0 ? 0 : Math.min(100, (idx / total) * 100);
      this.timelineFillEl.style.width = `${pct.toFixed(1)}%`;
    }

    this._renderTimelineTelemetry();
  }

  setActiveStop(stopIndex) {
    this._activeStopIndex = Number.isInteger(stopIndex) ? stopIndex : -1;
    this._syncStopIndicators();
  }

  setAutoplaying(playing) {
    this._autoplaying = Boolean(playing);
    if (!this.timelinePlayBtn) return;
    this.timelinePlayBtn.classList.toggle('is-playing', this._autoplaying);
    this.timelinePlayBtn.setAttribute('aria-pressed', String(this._autoplaying));
    const icon = this.timelinePlayBtn.querySelector('.about-timeline__play-icon');
    const label = this.timelinePlayBtn.querySelector('[data-field="play-label"]');
    if (icon) icon.textContent = this._autoplaying ? '⏸' : '▶';
    if (label) {
      label.textContent = this._autoplaying
        ? t('aboutGlobe.pauseJourney', null, 'Pause')
        : t('aboutGlobe.playJourney', null, 'Play Journey');
    }
  }

  showStopAndTopic(stopIndex, topicIndex = 0) {
    if (!this._mounted) {
      this.mount();
    }

    this._activeStopIndex = Number.isInteger(stopIndex) ? stopIndex : -1;
    this._activeTopicIndex =
      Number.isInteger(topicIndex) && topicIndex >= 0 && topicIndex < this.topics.length
        ? topicIndex
        : 0;
    this._open = true;

    this._renderCardContent();
    this._syncStopIndicators();

    if (this.bodyEl) {
      this.bodyEl.scrollTop = 0;
    }

    if (this.cardEl) {
      this.cardEl.classList.add('is-open');
      this.cardEl.setAttribute('aria-hidden', 'false');
    }
    document.body.classList.add('about-card-open');
  }

  showTopic(topicIndex) {
    this.showStopAndTopic(this._activeStopIndex, topicIndex);
  }

  setLayerState(nextState = {}) {
    this._layerState = { ...this._layerState, ...nextState };
    if (!this.root) return;
    this.root.querySelectorAll('[data-layer-filter]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.layerFilter === this._layerState.pinFilter);
    });
    this.root
      .querySelector('[data-action="toggle-choropleth"]')
      ?.classList.toggle('is-active', Boolean(this._layerState.showChoropleth));
    this.root
      .querySelector('[data-action="toggle-trip-arcs"]')
      ?.classList.toggle('is-active', Boolean(this._layerState.showTripArcs));
  }

  showVisitedPlace(place) {
    if (!place) return;
    if (!this._mounted) this.mount();
    this._open = true;
    const anchor = getStopById(place.anchorStopId);
    if (this.stopBannerEl) {
      this.stopBannerEl.hidden = false;
      this.stopBannerEl.innerHTML = `
        <div class="about-stop-banner__top">
          <span class="about-stop-banner__badge" style="color:#34d399;border-color:rgba(52,211,153,0.5);">✦ VISITED · ${place.yearLabel}</span>
          <span class="about-stop-banner__coords">${formatLatLon(place.latDeg, place.lonDeg)}</span>
        </div>
        <div class="about-stop-banner__place">${place.fullLabel}</div>
        <div class="about-stop-banner__role">Trip from: ${anchor?.fullLabel || 'Home Base'}</div>
      `;
    }
    if (this.stopSummaryEl) {
      this.stopSummaryEl.hidden = false;
      this.stopSummaryEl.textContent = place.summary;
    }
    if (this.cardEl) {
      this.cardEl.classList.add('is-open');
      this.cardEl.setAttribute('aria-hidden', 'false');
    }
    document.body.classList.add('about-card-open');
  }

  showRegionStatus(props, stats = getNorthAmericaCoverageStats()) {
    if (!this.regionToastEl || !props) return;
    const badge =
      props.status === 'lived'
        ? 'LIVED'
        : props.status === 'visited'
          ? 'VISITED'
          : 'NOT YET VISITED';
    this.regionToastEl.hidden = false;
    this.regionToastEl.innerHTML = `
      <strong>${props.name} (${props.country})</strong> ·
      <span class="about-region-badge is-${props.status}">${badge}</span> ·
      <span>US ${stats.usVisited}/${stats.usTotal} · Canada ${stats.caVisited}/${stats.caTotal}</span>
    `;
  }

  _renderCoverageDrawer() {
    if (!this.coverageDrawerEl) return;
    this.coverageDrawerEl.hidden = !this._coverageOpen;
    if (!this._coverageOpen) return;
    const stats = getNorthAmericaCoverageStats();
    const feats = NORTH_AMERICA_REGIONS_GEOJSON.features;
    const usVisited = feats.filter((f) => f.properties.country === 'US' && f.properties.visited).map((f) => f.properties.code);
    const usUnvisited = feats.filter((f) => f.properties.country === 'US' && !f.properties.visited).map((f) => f.properties.code);
    const caVisited = feats.filter((f) => f.properties.country === 'CA' && f.properties.visited).map((f) => f.properties.name);
    const caUnvisited = feats.filter((f) => f.properties.country === 'CA' && !f.properties.visited).map((f) => f.properties.name);

    this.coverageDrawerEl.innerHTML = `
      <div class="about-cov-grid">
        <div>
          <div class="about-cov-head">🇺🇸 US States · ${stats.usVisited}/${stats.usTotal} Visited (${stats.usLived} Lived)</div>
          <div class="about-cov-row"><strong>Visited:</strong> ${usVisited.join(', ')}</div>
          <div class="about-cov-row is-dim"><strong>Not yet visited (${stats.usUnvisited}):</strong> ${usUnvisited.join(', ')}</div>
        </div>
        <div>
          <div class="about-cov-head">🇨🇦 Canada · ${stats.caVisited}/${stats.caTotal} Visited · 🌎 International (${ABOUT_VISITED_PLACES.length} pins)</div>
          <div class="about-cov-row"><strong>Visited Provinces:</strong> ${caVisited.join(', ')}</div>
          <div class="about-cov-row is-dim"><strong>Not yet visited (${stats.caUnvisited}):</strong> ${caUnvisited.join(', ')}</div>
          <div class="about-cov-trips">
            ${ABOUT_VISITED_PLACES.map(
              (pl) => `<button type="button" class="about-layer-pill" data-jump-visited="${pl.id}">✦ ${pl.shortLabel} (${pl.yearLabel})</button>`
            ).join('')}
          </div>
        </div>
      </div>
    `;

    this.coverageDrawerEl.querySelectorAll('[data-jump-visited]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onSelectVisited?.(btn.dataset.jumpVisited);
      });
    });
  }

  close() {
    this._open = false;
    this._activeStopIndex = -1;
    document.body.classList.remove('about-card-open');

    if (this.cardEl) {
      this.cardEl.classList.remove('is-open');
      this.cardEl.setAttribute('aria-hidden', 'true');
    }
    this._syncStopIndicators();
  }

  unmount() {
    clearTimeout(this._copyFeedbackTimer);
    document.body.classList.remove('about-card-open', 'about-timeline-collapsed');

    while (this._cleanupFns.length > 0) {
      const cleanup = this._cleanupFns.pop();
      try {
        cleanup();
      } catch {
        // Ignore teardown errors
      }
    }

    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }

    this.root = null;
    this.cardEl = null;
    this.eyebrowEl = null;
    this.titleEl = null;
    this.stopBannerEl = null;
    this.stopSummaryEl = null;
    this.listEl = null;
    this.bodyEl = null;
    this.topicButtons = [];
    this.dotButtons = [];
    this.timelineEl = null;
    this.timelinePlayBtn = null;
    this.timelineTelemetryEl = null;
    this.timelineCollapseBtn = null;
    this.timelineFillEl = null;
    this.timelineStopButtons = [];
    this._mounted = false;
    this._open = false;
    this._activeStopIndex = -1;
    this._autoplaying = false;
  }

  /**
   * Returns horizontal pixels reserved on the right side when the desktop card
   * is open, or 0 when closed or docked at the bottom on narrow viewports.
   */
  getReservedRightWidth(viewportWidth = window.innerWidth) {
    if (!this._mounted || !this._open || this.isMobileLayout(viewportWidth)) {
      return 0;
    }
    const cardWidth = this.cardEl?.offsetWidth || Math.min(430, viewportWidth * 0.38);
    return cardWidth + 32;
  }

  dispose() {
    this.unmount();
  }
}
