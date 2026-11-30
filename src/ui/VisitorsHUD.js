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
    this._hoveredStage = null;
    this._hoveredSink = null;
    this._pinnedStage = null;
    this._pinnedSink = null;
    this._cleanupFns = [];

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

          <div class="visitors-arch-diagram" aria-label="End-to-end Pipeline Flow Diagram">
            <svg
              class="visitors-arch-svg"
              viewBox="0 0 820 236"
              width="100%"
              preserveAspectRatio="xMidYMid meet"
              role="img"
              aria-label="Animated dual-sink pipeline diagram from Three.js through FastAPI, Confluent Kafka, and Python Consumer fanning out into Firestore Hot Path and BigQuery Cold Path"
            >
              <defs>
                <filter id="arch-glow-cyan" x="-60%" y="-60%" width="220%" height="220%">
                  <feGaussianBlur stdDeviation="2.6" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <filter id="arch-glow-gold" x="-60%" y="-60%" width="220%" height="220%">
                  <feGaussianBlur stdDeviation="2.6" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <marker id="arch-arrow-cyan" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                  <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#22d3ee" />
                </marker>
                <marker id="arch-arrow-gold" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                  <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#fbbf24" />
                </marker>

                <!-- Motion paths for glowing telemetry pulses -->
                <path id="arch-motion-hot" d="M 88 46 L 725 46 L 725 102 C 725 122 425 112 425 188 L 332 188 Q 270 218 110 188" />
                <path id="arch-motion-cold" d="M 725 46 L 725 104 C 725 124 712 126 712 188" />
              </defs>

              <!-- Static base connector tracks -->
              <g class="arch-edges-base">
                <path class="arch-edge arch-edge--base" data-edge-stages="1,2" d="M 164 46 L 206 46" />
                <path class="arch-edge arch-edge--base" data-edge-stages="2,3" d="M 372 46 L 414 46" />
                <path class="arch-edge arch-edge--base" data-edge-stages="3,4" d="M 594 46 L 636 46" />
                <path class="arch-edge arch-edge--base" data-edge-stages="4,5" data-edge-sink="hot" d="M 725 78 L 725 102 C 725 122 425 112 425 150" />
                <path class="arch-edge arch-edge--cold-base" data-edge-stages="4,5" data-edge-sink="cold" d="M 725 78 L 725 104 C 725 124 712 126 712 150" />
                <path class="arch-edge arch-edge--base" data-edge-stages="5,6" data-edge-sink="hot" d="M 332 188 Q 270 218 214 188" />
              </g>

              <!-- Animated dashed flow overlays with directional arrows -->
              <g class="arch-edges-flow">
                <path class="arch-edge arch-edge--flow-cyan" data-edge-stages="1,2" d="M 164 46 L 206 46" marker-end="url(#arch-arrow-cyan)" />
                <path class="arch-edge arch-edge--flow-cyan" data-edge-stages="2,3" d="M 372 46 L 414 46" marker-end="url(#arch-arrow-cyan)" />
                <path class="arch-edge arch-edge--flow-cyan" data-edge-stages="3,4" d="M 594 46 L 636 46" marker-end="url(#arch-arrow-cyan)" />
                <path class="arch-edge arch-edge--flow-cyan" data-edge-stages="4,5" data-edge-sink="hot" d="M 725 78 L 725 102 C 725 122 425 112 425 150" marker-end="url(#arch-arrow-cyan)" />
                <path class="arch-edge arch-edge--flow-gold" data-edge-stages="4,5" data-edge-sink="cold" d="M 725 78 L 725 104 C 725 124 712 126 712 150" marker-end="url(#arch-arrow-gold)" />
                <path class="arch-edge arch-edge--flow-return" data-edge-stages="5,6" data-edge-sink="hot" d="M 332 188 Q 270 218 214 188" marker-end="url(#arch-arrow-cyan)" />
              </g>

              <!-- Fan-out junction point below Python Consumer -->
              <circle cx="725" cy="102" r="3.4" fill="#e2f6ff" opacity="0.88" />

              <!-- Traveling glowing data particles (rendered behind node boxes so text stays unobstructed) -->
              <g class="arch-pulses" aria-hidden="true">
                <circle class="arch-pulse-dot" r="3.6" fill="#67e8f9" filter="url(#arch-glow-cyan)">
                  <animateMotion dur="5.2s" repeatCount="indefinite" begin="0s">
                    <mpath href="#arch-motion-hot" />
                  </animateMotion>
                </circle>
                <circle class="arch-pulse-dot" r="3.2" fill="#22d3ee" opacity="0.9" filter="url(#arch-glow-cyan)">
                  <animateMotion dur="5.2s" repeatCount="indefinite" begin="2.6s">
                    <mpath href="#arch-motion-hot" />
                  </animateMotion>
                </circle>
                <circle class="arch-pulse-dot" r="3.6" fill="#fde68a" filter="url(#arch-glow-gold)">
                  <animateMotion dur="2.5s" repeatCount="indefinite" begin="0.5s">
                    <mpath href="#arch-motion-cold" />
                  </animateMotion>
                </circle>
                <circle class="arch-pulse-dot" r="3.1" fill="#fbbf24" opacity="0.9" filter="url(#arch-glow-gold)">
                  <animateMotion dur="2.5s" repeatCount="indefinite" begin="1.75s">
                    <mpath href="#arch-motion-cold" />
                  </animateMotion>
                </circle>
              </g>

              <!-- Path annotation pills -->
              <g class="arch-pills" pointer-events="none">
                <rect class="arch-pill-bg arch-pill-bg--hot" x="492" y="103" width="84" height="19" rx="9.5" />
                <text class="arch-pill-text arch-pill-text--hot" x="534" y="115.5" text-anchor="middle">HOT PATH</text>

                <rect class="arch-pill-bg arch-pill-bg--cold" x="673" y="110" width="88" height="19" rx="9.5" />
                <text class="arch-pill-text arch-pill-text--cold" x="717" y="122.5" text-anchor="middle">COLD PATH</text>

                <rect class="arch-pill-bg arch-pill-bg--hot" x="228" y="164" width="84" height="19" rx="9.5" />
                <text class="arch-pill-text arch-pill-text--hot" x="270" y="176.5" text-anchor="middle">onSnapshot</text>
              </g>

              <!-- Interactive Pipeline Stage Nodes -->
              <g class="arch-nodes">
                <g class="arch-node" data-stage="1" role="button" tabindex="0" aria-label="Stage 01: Three.js Frontend">
                  <rect class="arch-node__box" x="12" y="14" width="152" height="64" rx="10" />
                  <text class="arch-node__step" x="88" y="32" text-anchor="middle">01 &middot; EMIT</text>
                  <text class="arch-node__title" x="88" y="50" text-anchor="middle">Three.js</text>
                  <text class="arch-node__sub" x="88" y="66" text-anchor="middle">Frontend Client</text>
                </g>

                <g class="arch-node" data-stage="2" role="button" tabindex="0" aria-label="Stage 02: FastAPI Producer on Cloud Run">
                  <rect class="arch-node__box" x="212" y="14" width="160" height="64" rx="10" />
                  <text class="arch-node__step" x="292" y="32" text-anchor="middle">02 &middot; INGEST</text>
                  <text class="arch-node__title" x="292" y="50" text-anchor="middle">FastAPI</text>
                  <text class="arch-node__sub" x="292" y="66" text-anchor="middle">Cloud Run</text>
                </g>

                <g class="arch-node arch-node--kafka" data-stage="3" role="button" tabindex="0" aria-label="Stage 03: Confluent Kafka Broker, Partitions P0, P1, P2">
                  <rect class="arch-node__box" x="420" y="14" width="174" height="64" rx="10" />
                  <text class="arch-node__step" x="507" y="32" text-anchor="middle">03 &middot; BROKER</text>
                  <text class="arch-node__title" x="507" y="50" text-anchor="middle">Confluent Kafka</text>
                  <text class="arch-node__sub" x="507" y="66" text-anchor="middle">P0 &middot; P1 &middot; P2</text>
                </g>

                <g class="arch-node" data-stage="4" role="button" tabindex="0" aria-label="Stage 04: Python Consumer on Cloud Run Job">
                  <rect class="arch-node__box" x="642" y="14" width="166" height="64" rx="10" />
                  <text class="arch-node__step" x="725" y="32" text-anchor="middle">04 &middot; WORKER</text>
                  <text class="arch-node__title" x="725" y="50" text-anchor="middle">Python Consumer</text>
                  <text class="arch-node__sub" x="725" y="66" text-anchor="middle">Cloud Run Job</text>
                </g>

                <g class="arch-node arch-node--hot" data-stage="5" data-sink="hot" role="button" tabindex="0" aria-label="Stage 05a: Firestore Hot Path">
                  <rect class="arch-node__box" x="332" y="156" width="186" height="64" rx="10" />
                  <text class="arch-node__step" x="425" y="174" text-anchor="middle">05a &middot; HOT PATH</text>
                  <text class="arch-node__title" x="425" y="192" text-anchor="middle">Firestore</text>
                  <text class="arch-node__sub" x="425" y="208" text-anchor="middle">Live Snapshot Store</text>
                </g>

                <g class="arch-node arch-node--cold" data-stage="5" data-sink="cold" role="button" tabindex="0" aria-label="Stage 05b: BigQuery Cold Path clickstream_events">
                  <rect class="arch-node__box" x="616" y="156" width="192" height="64" rx="10" />
                  <text class="arch-node__step" x="712" y="174" text-anchor="middle">05b &middot; COLD PATH</text>
                  <text class="arch-node__title" x="712" y="192" text-anchor="middle">BigQuery</text>
                  <text class="arch-node__sub" x="712" y="208" text-anchor="middle">clickstream_events</text>
                </g>

                <g class="arch-node arch-node--hot" data-stage="6" role="button" tabindex="0" aria-label="Stage 06: VisitorsScene onSnapshot 3D Visualization">
                  <rect class="arch-node__box" x="12" y="156" width="196" height="64" rx="10" />
                  <text class="arch-node__step" x="110" y="174" text-anchor="middle">06 &middot; LIVE UI</text>
                  <text class="arch-node__title" x="110" y="192" text-anchor="middle">VisitorsScene</text>
                  <text class="arch-node__sub" x="110" y="208" text-anchor="middle">onSnapshot &middot; WebGL</text>
                </g>
              </g>
            </svg>

            <div class="arch-diagram-legend">
              <div class="arch-diagram-legend__paths">
                <span class="arch-diagram-legend__item">
                  <span class="arch-diagram-legend__dot arch-diagram-legend__dot--hot" aria-hidden="true"></span>
                  <span>Hot Path &rarr; Firestore &rarr; onSnapshot</span>
                </span>
                <span class="arch-diagram-legend__item">
                  <span class="arch-diagram-legend__dot arch-diagram-legend__dot--cold" aria-hidden="true"></span>
                  <span>Cold Path &rarr; BigQuery Archive</span>
                </span>
              </div>
              <span class="arch-diagram-legend__hint">Hover or click any node to inspect</span>
            </div>
          </div>

          <div class="visitors-pipeline">
            <div class="visitors-stage" data-stage-card="1" tabindex="0">
              <span class="visitors-stage__step">01 · Client Emit</span>
              <span class="visitors-stage__name">Three.js Frontend</span>
              <span class="visitors-stage__desc">
                SceneManager emits navigation transitions via <code>visitorStream.recordLocalEvent()</code>.
              </span>
            </div>

            <div class="visitors-stage" data-stage-card="2" tabindex="0">
              <span class="visitors-stage__step">02 · Edge Ingest</span>
              <span class="visitors-stage__name">FastAPI Producer (Cloud Run)</span>
              <span class="visitors-stage__desc">
                Validates clickstream events and produces keyed messages to Confluent Cloud.
              </span>
            </div>

            <div class="visitors-stage visitors-stage--kafka" data-stage-card="3" tabindex="0">
              <span class="visitors-stage__step">03 · Event Broker</span>
              <span class="visitors-stage__name">Confluent Cloud Kafka</span>
              <span class="visitors-stage__desc">
                Topic <code>portfolio-clickstream</code> across 3 partitions (P0, P1, P2) keyed by <code>session_id</code>.
              </span>
            </div>

            <div class="visitors-stage" data-stage-card="4" tabindex="0">
              <span class="visitors-stage__step">04 · Stream Worker</span>
              <span class="visitors-stage__name">Python confluent-kafka Consumer</span>
              <span class="visitors-stage__desc">
                Scale-to-zero Cloud Run Job triggered automatically on a schedule via Cloud Scheduler; consumes partition offsets, updates active scene presence, and fans out downstream writes.
              </span>
            </div>

            <div class="visitors-stage" data-stage-card="5" tabindex="0">
              <span class="visitors-stage__step">05 · Live + Analytical Store</span>
              <span class="visitors-stage__name">Firestore + BigQuery</span>
              <span class="visitors-stage__desc">
                Firestore pushes low-latency live snapshots; BigQuery archives historical clickstreams.
              </span>
            </div>

            <div class="visitors-stage" data-stage-card="6" tabindex="0">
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
    this.archDialog = this.root.querySelector('.visitors-arch-dialog');
    this.archTitleEl = this.root.querySelector('[data-arch-title]');
    this.archSubtitleEl = this.root.querySelector('[data-arch-subtitle]');
    this.legendOtherEl = this.root.querySelector('[data-legend-other]');

    this.archNodes = Array.from(this.root.querySelectorAll('.arch-node[data-stage]'));
    this.archEdges = Array.from(this.root.querySelectorAll('.arch-edge[data-edge-stages]'));
    this.stageCards = Array.from(this.root.querySelectorAll('[data-stage-card]'));

    const bind = (el, eventName, handler) => {
      if (!el) return;
      el.addEventListener(eventName, handler);
      this._cleanupFns.push(() => el.removeEventListener(eventName, handler));
    };

    bind(this.toggleCollapseBtn, 'click', (e) => {
      e.stopPropagation();
      this._userToggledCollapse = true;
      this.setCollapsed(!this.collapsed, true);
    });

    bind(this.toggleArchBtn, 'click', (e) => {
      e.stopPropagation();
      this.setArchitectureOpen(!this.archOpen);
    });

    bind(this.closeArchBtn, 'click', (e) => {
      e.stopPropagation();
      this.setArchitectureOpen(false);
    });

    bind(this.archModal, 'click', (e) => {
      e.stopPropagation();
      if (e.target === this.archModal) {
        this.setArchitectureOpen(false);
      }
    });

    // Clicking empty space inside the dialog clears any pinned stage selection
    bind(this.archDialog, 'click', (e) => {
      if (
        !e.target.closest('.arch-node[data-stage]') &&
        !e.target.closest('[data-stage-card]')
      ) {
        this._clearPinnedStage();
      }
    });

    this._bindArchitectureCrossHighlight(bind);
  }

  _bindArchitectureCrossHighlight(bind) {
    this.archNodes.forEach((nodeEl) => {
      const stage = nodeEl.dataset.stage;
      const sink = nodeEl.dataset.sink || null;

      bind(nodeEl, 'mouseenter', () => {
        this._hoveredStage = stage;
        this._hoveredSink = sink;
        this._syncArchitectureHighlight();
      });

      bind(nodeEl, 'mouseleave', () => {
        if (this._hoveredStage === stage && this._hoveredSink === sink) {
          this._hoveredStage = null;
          this._hoveredSink = null;
          this._syncArchitectureHighlight();
        }
      });

      bind(nodeEl, 'focus', () => {
        this._hoveredStage = stage;
        this._hoveredSink = sink;
        this._syncArchitectureHighlight();
      });

      bind(nodeEl, 'blur', () => {
        if (this._hoveredStage === stage && this._hoveredSink === sink) {
          this._hoveredStage = null;
          this._hoveredSink = null;
          this._syncArchitectureHighlight();
        }
      });

      const togglePin = (e) => {
        e.stopPropagation();
        if (this._pinnedStage === stage && this._pinnedSink === sink) {
          this._pinnedStage = null;
          this._pinnedSink = null;
        } else {
          this._pinnedStage = stage;
          this._pinnedSink = sink;
        }
        this._syncArchitectureHighlight();
      };

      bind(nodeEl, 'click', togglePin);
      bind(nodeEl, 'keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          togglePin(e);
        }
      });
    });

    this.stageCards.forEach((cardEl) => {
      const stage = cardEl.dataset.stageCard;

      bind(cardEl, 'mouseenter', () => {
        this._hoveredStage = stage;
        this._hoveredSink = null;
        this._syncArchitectureHighlight();
      });

      bind(cardEl, 'mouseleave', () => {
        if (this._hoveredStage === stage && this._hoveredSink === null) {
          this._hoveredStage = null;
          this._syncArchitectureHighlight();
        }
      });

      bind(cardEl, 'focus', () => {
        this._hoveredStage = stage;
        this._hoveredSink = null;
        this._syncArchitectureHighlight();
      });

      bind(cardEl, 'blur', () => {
        if (this._hoveredStage === stage && this._hoveredSink === null) {
          this._hoveredStage = null;
          this._syncArchitectureHighlight();
        }
      });

      const togglePin = (e) => {
        e.stopPropagation();
        if (this._pinnedStage === stage && this._pinnedSink === null) {
          this._pinnedStage = null;
          this._pinnedSink = null;
        } else {
          this._pinnedStage = stage;
          this._pinnedSink = null;
        }
        this._syncArchitectureHighlight();
      };

      bind(cardEl, 'click', togglePin);
      bind(cardEl, 'keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          togglePin(e);
        }
      });
    });
  }

  _clearPinnedStage() {
    if (this._pinnedStage === null && this._hoveredStage === null) return;
    this._pinnedStage = null;
    this._pinnedSink = null;
    this._hoveredStage = null;
    this._hoveredSink = null;
    this._syncArchitectureHighlight();
  }

  _syncArchitectureHighlight() {
    const activeStage = this._hoveredStage ?? this._pinnedStage;
    const activeSink =
      this._hoveredStage !== null ? this._hoveredSink : this._pinnedSink;
    const hasActive = activeStage !== null;

    this.archNodes.forEach((nodeEl) => {
      const nodeStage = nodeEl.dataset.stage;
      const nodeSink = nodeEl.dataset.sink || null;
      const matchesStage = hasActive && nodeStage === activeStage;
      const matchesSink = !activeSink || !nodeSink || nodeSink === activeSink;
      const highlighted = matchesStage && matchesSink;

      nodeEl.classList.toggle('is-highlighted', highlighted);
      nodeEl.classList.toggle('is-dimmed', hasActive && !highlighted);
    });

    this.archEdges.forEach((edgeEl) => {
      const stages = (edgeEl.dataset.edgeStages || '').split(',');
      const edgeSink = edgeEl.dataset.edgeSink || null;
      const touchesStage = hasActive && stages.includes(activeStage);
      const matchesSink = !activeSink || !edgeSink || edgeSink === activeSink;
      const highlighted = touchesStage && matchesSink;

      edgeEl.classList.toggle('is-highlighted', highlighted);
      edgeEl.classList.toggle('is-dimmed', hasActive && !highlighted);
    });

    this.stageCards.forEach((cardEl) => {
      const cardStage = cardEl.dataset.stageCard;
      const highlighted = hasActive && cardStage === activeStage;
      const coldAccent = highlighted && cardStage === '5' && activeSink === 'cold';

      cardEl.classList.toggle('is-highlighted', highlighted);
      cardEl.classList.toggle('is-dimmed', hasActive && !highlighted);
      cardEl.classList.toggle('visitors-stage--cold-highlight', coldAccent);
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
    this.root.classList.toggle('is-modal-open', this.archOpen);
    this.toggleArchBtn.textContent = this.archOpen
      ? 'Hide Architecture'
      : 'View Architecture';

    if (this.archOpen) {
      document.body.style.cursor = 'default';
    } else {
      this._clearPinnedStage();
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
  }
}
