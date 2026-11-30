import '../styles/visitors-hud.css';

const SCENE_COLORS = {
  Home: '#88ccff',
  About: '#cc66bb',
  Contact: '#4499ff',
  Visitors: '#00e5ff',
};

const NARROW_VIEWPORT_BREAKPOINT = 1080;

export class VisitorsHUD {
  constructor(visitorStream, { onLayoutChange } = {}) {
    this.visitorStream = visitorStream;
    this.onLayoutChange = typeof onLayoutChange === 'function' ? onLayoutChange : null;
    this.visible = false;
    this.archOpen = false;
    this.collapsed = false;
    this._userToggledCollapse = false;
    this._refreshTimer = null;

    this._buildDOM();
  }

  _buildDOM() {
    this.root = document.createElement('div');
    this.root.id = 'visitors-hud';
    this.root.className = 'visitors-hud';
    this.root.hidden = true;

    this.root.innerHTML = `
      <aside class="visitors-telemetry" data-telemetry-panel aria-label="Visitors Stream Telemetry">
        <div class="visitors-telemetry__header">
          <span class="visitors-telemetry__status">
            <span class="visitors-telemetry__pulse"></span>
            <span data-status-label>Live Telemetry</span>
            <span class="visitors-telemetry__pill-eps" data-pill-eps hidden>0.0 ev/s</span>
          </span>
          <div class="visitors-telemetry__header-controls">
            <span class="visitors-telemetry__phase" data-phase-badge>Phase 1</span>
            <button
              type="button"
              class="visitors-telemetry__collapse-btn"
              data-action="toggle-collapse"
              aria-expanded="true"
              aria-label="Minimize Telemetry"
              title="Minimize Telemetry"
            >&minus;</button>
          </div>
        </div>

        <div class="visitors-telemetry__body" data-telemetry-body>
          <div class="visitors-telemetry__topic-row">
            <span class="visitors-telemetry__label">Kafka Topic</span>
            <span class="visitors-telemetry__topic" data-field="topic">portfolio-clickstream</span>
          </div>

          <div class="visitors-telemetry__section">
            <span class="visitors-telemetry__label">Partition Offsets (keyed by session_id)</span>
            <div class="visitors-partitions">
              <div class="visitors-partition-card" data-partition-card="0">
                <div class="visitors-partition-card__id">P0 <span data-self-tag="0"></span></div>
                <div class="visitors-partition-card__offset" data-offset="0">0</div>
              </div>
              <div class="visitors-partition-card" data-partition-card="1">
                <div class="visitors-partition-card__id">P1 <span data-self-tag="1"></span></div>
                <div class="visitors-partition-card__offset" data-offset="1">0</div>
              </div>
              <div class="visitors-partition-card" data-partition-card="2">
                <div class="visitors-partition-card__id">P2 <span data-self-tag="2"></span></div>
                <div class="visitors-partition-card__offset" data-offset="2">0</div>
              </div>
            </div>
          </div>

          <div class="visitors-metrics-row">
            <div class="visitors-metric">
              <span class="visitors-telemetry__label">Throughput</span>
              <span class="visitors-metric__value"><span data-field="eps">0.0</span> ev/s</span>
            </div>
            <div class="visitors-metric visitors-metric--right">
              <span class="visitors-telemetry__label">Active Sessions</span>
              <span class="visitors-metric__value" data-field="totalSessions">0</span>
            </div>
          </div>

          <div class="visitors-telemetry__section">
            <span class="visitors-telemetry__label">Presence by Space</span>
            <div class="visitors-scene-counts">
              ${Object.entries(SCENE_COLORS)
                .map(
                  ([name, color]) => `
                  <div class="visitors-scene-pill">
                    <span class="visitors-scene-pill__name">
                      <span class="visitors-scene-pill__dot" style="background:${color};box-shadow:0 0 6px ${color};"></span>
                      ${name}
                    </span>
                    <span class="visitors-scene-pill__count" data-scene-count="${name}">0</span>
                  </div>`
                )
                .join('')}
            </div>
          </div>

          <div class="visitors-legend">
            <span class="visitors-legend__item">
              <span class="visitors-legend__swatch visitors-legend__swatch--cyan"></span>
              <span data-legend-other>Synthetic</span>
            </span>
            <span class="visitors-legend__item">
              <span class="visitors-legend__swatch visitors-legend__swatch--gold"></span>
              Your Session
            </span>
          </div>

          <button type="button" class="visitors-arch-btn" data-action="toggle-arch">
            View Architecture
          </button>
        </div>
      </aside>

      <div class="visitors-arch-modal" data-arch-modal hidden role="dialog" aria-modal="true" aria-labelledby="visitors-arch-title">
        <div class="visitors-arch-dialog">
          <div class="visitors-arch-dialog__header">
            <div>
              <h2 id="visitors-arch-title" class="visitors-arch-dialog__title" data-arch-title>
                Live Clickstream Pipeline Architecture
              </h2>
              <p class="visitors-arch-dialog__subtitle" data-arch-subtitle>
                Real-time clickstream events flow from this Three.js frontend through a Cloud Run FastAPI producer into Confluent Cloud Kafka (3 partitions), consumed by a Python worker into Firestore for live updates and BigQuery for historical analytics.
              </p>
            </div>
            <button type="button" class="visitors-arch-close" data-action="close-arch" aria-label="Close Architecture Overlay">&times;</button>
          </div>

          <div class="visitors-flow-strip" aria-label="End-to-end Pipeline Flow">
            <span>Three.js Frontend</span>
            <span class="visitors-flow-arrow">&rarr;</span>
            <span>FastAPI Producer (Cloud Run)</span>
            <span class="visitors-flow-arrow">&rarr;</span>
            <span>Confluent Cloud Kafka (3 partitions)</span>
            <span class="visitors-flow-arrow">&rarr;</span>
            <span>Python confluent-kafka Consumer</span>
            <span class="visitors-flow-arrow">&rarr;</span>
            <span>Firestore + BigQuery</span>
            <span class="visitors-flow-arrow">&rarr;</span>
            <span>VisitorsScene</span>
          </div>

          <div class="visitors-pipeline">
            <div class="visitors-stage">
              <span class="visitors-stage__step">01 · Client Emit</span>
              <span class="visitors-stage__name">Three.js Frontend</span>
              <span class="visitors-stage__desc">
                SceneManager emits navigation transitions via <code>visitorStream.recordLocalEvent()</code>.
              </span>
            </div>

            <div class="visitors-stage">
              <span class="visitors-stage__step">02 · Edge Ingest</span>
              <span class="visitors-stage__name">FastAPI Producer (Cloud Run)</span>
              <span class="visitors-stage__desc">
                Validates clickstream events and produces keyed messages to Confluent Cloud.
              </span>
            </div>

            <div class="visitors-stage visitors-stage--kafka">
              <span class="visitors-stage__step">03 · Event Broker</span>
              <span class="visitors-stage__name">Confluent Cloud Kafka</span>
              <span class="visitors-stage__desc">
                Topic <code>portfolio-clickstream</code> across 3 partitions (P0, P1, P2) keyed by <code>session_id</code>.
              </span>
            </div>

            <div class="visitors-stage">
              <span class="visitors-stage__step">04 · Stream Worker</span>
              <span class="visitors-stage__name">Python confluent-kafka Consumer</span>
              <span class="visitors-stage__desc">
                Consumes partition offsets, updates active scene presence, and fans out downstream writes.
              </span>
            </div>

            <div class="visitors-stage">
              <span class="visitors-stage__step">05 · Live + Analytical Store</span>
              <span class="visitors-stage__name">Firestore + BigQuery</span>
              <span class="visitors-stage__desc">
                Firestore pushes low-latency live snapshots; BigQuery archives historical clickstreams.
              </span>
            </div>

            <div class="visitors-stage">
              <span class="visitors-stage__step">06 · 3D Visualization</span>
              <span class="visitors-stage__name">VisitorsScene</span>
              <span class="visitors-stage__desc">
                Subscribes via <code>visitorStream.subscribe()</code> to render cyan traffic arcs and gold self-session pulses.
              </span>
            </div>
          </div>

          <div class="visitors-schema-box">
            <strong>Event Schema:</strong>
            { session_id, from_scene, to_scene, event_type, partition, offset, timestamp, is_self }
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(this.root);

    this.panelEl = this.root.querySelector('[data-telemetry-panel]');
    this.bodyEl = this.root.querySelector('[data-telemetry-body]');
    this.statusLabelEl = this.root.querySelector('[data-status-label]');
    this.pillEpsEl = this.root.querySelector('[data-pill-eps]');
    this.phaseBadgeEl = this.root.querySelector('[data-phase-badge]');
    this.toggleCollapseBtn = this.root.querySelector('[data-action="toggle-collapse"]');

    this.topicEl = this.root.querySelector('[data-field="topic"]');
    this.epsEl = this.root.querySelector('[data-field="eps"]');
    this.totalSessionsEl = this.root.querySelector('[data-field="totalSessions"]');

    this.partitionCards = [0, 1, 2].map((p) =>
      this.root.querySelector(`[data-partition-card="${p}"]`)
    );
    this.partitionOffsets = [0, 1, 2].map((p) =>
      this.root.querySelector(`[data-offset="${p}"]`)
    );
    this.selfTags = [0, 1, 2].map((p) =>
      this.root.querySelector(`[data-self-tag="${p}"]`)
    );

    this.sceneCountEls = {};
    for (const sceneName of Object.keys(SCENE_COLORS)) {
      this.sceneCountEls[sceneName] = this.root.querySelector(
        `[data-scene-count="${sceneName}"]`
      );
    }

    this.toggleArchBtn = this.root.querySelector('[data-action="toggle-arch"]');
    this.closeArchBtn = this.root.querySelector('[data-action="close-arch"]');
    this.archModal = this.root.querySelector('[data-arch-modal]');
    this.archTitleEl = this.root.querySelector('[data-arch-title]');
    this.archSubtitleEl = this.root.querySelector('[data-arch-subtitle]');
    this.legendOtherEl = this.root.querySelector('[data-legend-other]');

    this.toggleCollapseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this._userToggledCollapse = true;
      this.setCollapsed(!this.collapsed, true);
    });

    this.toggleArchBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setArchitectureOpen(!this.archOpen);
    });

    this.closeArchBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setArchitectureOpen(false);
    });

    this.archModal.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.target === this.archModal) {
        this.setArchitectureOpen(false);
      }
    });
  }

  isArchitectureOpen() {
    return this.archOpen;
  }

  isCollapsed() {
    return this.collapsed;
  }

  setCollapsed(collapsed, animateFraming = true) {
    const next = Boolean(collapsed);
    const changed = next !== this.collapsed;
    this.collapsed = next;

    this.panelEl.classList.toggle('visitors-telemetry--collapsed', this.collapsed);
    this.bodyEl.hidden = this.collapsed;
    this.pillEpsEl.hidden = !this.collapsed;
    this.phaseBadgeEl.hidden = this.collapsed;
    this.statusLabelEl.textContent = this.collapsed ? 'Live' : 'Live Telemetry';

    this.toggleCollapseBtn.innerHTML = this.collapsed ? 'Telemetry &#9662;' : '&minus;';
    this.toggleCollapseBtn.setAttribute('aria-expanded', String(!this.collapsed));
    this.toggleCollapseBtn.setAttribute(
      'aria-label',
      this.collapsed ? 'Expand Telemetry' : 'Minimize Telemetry'
    );
    this.toggleCollapseBtn.title = this.collapsed
      ? 'Expand Telemetry'
      : 'Minimize Telemetry';

    if (changed && this.visible && this.onLayoutChange) {
      this.onLayoutChange(animateFraming);
    }
  }

  /**
   * Auto-collapses on narrow viewports unless the user has explicitly toggled state.
   */
  syncViewport(width = window.innerWidth) {
    if (!this._userToggledCollapse) {
      this.setCollapsed(width < NARROW_VIEWPORT_BREAKPOINT, false);
    }
  }

  /**
   * Returns horizontal pixels reserved on the right side by the expanded HUD,
   * or 0 when hidden or minimized.
   */
  getReservedRightWidth() {
    if (!this.visible || this.collapsed) return 0;
    const panelWidth = this.panelEl?.offsetWidth || 248;
    const rightGutter = window.innerWidth <= 780 ? 16 : 32;
    return panelWidth + rightGutter;
  }

  setArchitectureOpen(open) {
    this.archOpen = Boolean(open);
    this.archModal.hidden = !this.archOpen;
    this.toggleArchBtn.textContent = this.archOpen
      ? 'Hide Architecture'
      : 'View Architecture';

    if (this.archOpen) {
      document.body.style.cursor = 'default';
    }
  }

  show() {
    if (this.visible) return;
    this.visible = true;
    this.root.hidden = false;
    this.syncViewport(window.innerWidth);
    this.refresh();

    if (this._refreshTimer === null) {
      this._refreshTimer = setInterval(() => this.refresh(), 500);
    }
  }

  hide() {
    if (!this.visible) return;
    this.visible = false;
    this.setArchitectureOpen(false);
    this.root.hidden = true;

    if (this._refreshTimer !== null) {
      clearInterval(this._refreshTimer);
      this._refreshTimer = null;
    }
  }

  _syncArchitectureCopy(isLive) {
    if (this.archTitleEl) {
      this.archTitleEl.textContent = isLive
        ? 'Live Clickstream Pipeline Architecture'
        : 'Clickstream Pipeline Architecture (Mock Mode)';
    }
    if (this.archSubtitleEl) {
      this.archSubtitleEl.textContent = isLive
        ? 'Real-time clickstream events flow from this Three.js frontend through a Cloud Run FastAPI producer into Confluent Cloud Kafka (3 partitions), consumed by a Python worker into Firestore for live updates and BigQuery for historical analytics.'
        : 'Currently running in local mock fallback mode matching the exact Kafka payload and subscriber contract of the live Cloud Run \u2192 Confluent Cloud Kafka \u2192 Firestore + BigQuery pipeline.';
    }
    if (this.legendOtherEl) {
      this.legendOtherEl.textContent = isLive ? 'Live Traffic' : 'Synthetic';
    }
  }

  refresh() {
    if (!this.visible || !this.visitorStream) return;
    const telemetry = this.visitorStream.getTelemetry();
    const isLive = telemetry.mode === 'live';

    this._syncArchitectureCopy(isLive);

    const epsText = telemetry.eventsPerSec.toFixed(1);
    if (this.phaseBadgeEl) {
      this.phaseBadgeEl.textContent = isLive ? 'Live' : 'Mock';
    }
    this.topicEl.textContent = telemetry.topic;
    this.epsEl.textContent = epsText;
    this.pillEpsEl.textContent = `${epsText} ev/s`;
    this.totalSessionsEl.textContent = String(telemetry.totalActiveSessions);

    telemetry.offsets.forEach((offset, idx) => {
      if (this.partitionOffsets[idx]) {
        this.partitionOffsets[idx].textContent = String(offset);
      }
      const isSelfPartition = idx === telemetry.localPartition;
      this.partitionCards[idx]?.classList.toggle(
        'visitors-partition-card--self',
        isSelfPartition
      );
      if (this.selfTags[idx]) {
        this.selfTags[idx].textContent = isSelfPartition ? '★' : '';
      }
    });

    for (const [sceneName, count] of Object.entries(telemetry.activeByScene)) {
      if (this.sceneCountEls[sceneName]) {
        this.sceneCountEls[sceneName].textContent = String(count);
      }
    }
  }

  dispose() {
    this.hide();
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
  }
}
