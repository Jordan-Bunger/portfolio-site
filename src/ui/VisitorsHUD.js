import '../styles/visitors-hud.css';
import { subscribeLocale, t } from '../services/i18n.js';
import { SCENE_CLUSTERS } from '../services/visitorStream.js';

const NARROW_VIEWPORT_BREAKPOINT = 1080;

export const VISITORS_ARCH_STAGES = [
  {
    id: 'frontend',
    step: '01 · EMIT',
    name: 'Three.js Frontend',
    sub: 'SceneManager + ⌘K Agent',
    desc: 'Emits anonymized navigation events via visitorStream.recordLocalEvent(), renders Firestore onSnapshot pulses, and sends natural-language prompts from ⌘K to Cloud Run /chat.',
    hyperedges: ['Edge Ingest', 'Hot Path Loop', 'AI Analyst & Guardrails'],
    accent: '#38bdf8',
  },
  {
    id: 'fastapi',
    step: '02 · INGEST',
    name: 'FastAPI Producer',
    sub: 'Cloud Run',
    desc: 'Validates zero-PII ClickstreamEvent payloads and produces session-keyed records to Confluent Cloud Kafka.',
    hyperedges: ['Edge Ingest'],
    accent: '#60a5fa',
  },
  {
    id: 'kafka',
    step: '03 · BROKER',
    name: 'Confluent Kafka',
    shortLabel: 'Kafka',
    sub: 'P0 · P1 · P2',
    desc: 'Topic portfolio-clickstream partitioned across P0, P1, P2 keyed by anonymized session_id.',
    hyperedges: ['Edge Ingest', 'Stream Broker Core'],
    accent: '#fbbf24',
  },
  {
    id: 'scheduler',
    step: '03b · TRIGGER',
    name: 'Cloud Scheduler',
    shortLabel: 'Scheduler',
    sub: 'Cron → Cloud Run Job',
    desc: 'Triggers the bounded scale-to-zero Cloud Run consumer job on a recurring cron cadence—keeping idle compute at $0/month.',
    hyperedges: ['Scheduled Trigger'],
    accent: '#34d399',
  },
  {
    id: 'consumer',
    step: '04 · WORKER',
    name: 'Python Consumer',
    shortLabel: 'Consumer',
    sub: 'Cloud Run Job',
    desc: 'Scale-to-zero confluent-kafka worker triggered by Cloud Scheduler; updates live presence and fans out into Hot & Cold sinks.',
    hyperedges: ['Stream Broker Core', 'Scheduled Trigger', 'Hot Path Loop', 'Cold Path Archive'],
    accent: '#a78bfa',
  },
  {
    id: 'firestore',
    step: '05a · HOT PATH',
    name: 'Firestore',
    sub: 'Live Snapshot Store',
    desc: 'Low-latency snapshot store streaming live partition offsets & clickstream events via onSnapshot.',
    hyperedges: ['Hot Path Loop'],
    accent: '#22d3ee',
  },
  {
    id: 'bigquery',
    step: '05b · COLD PATH',
    name: 'BigQuery',
    sub: 'clickstream_events',
    desc: 'Partitioned analytical warehouse archiving historical clickstreams and serving AST-guarded read-only SQL queries from the ⌘K Gemini analyst.',
    hyperedges: ['Cold Path Archive', 'AI Analyst & Guardrails'],
    accent: '#f97316',
  },
  {
    id: 'geminiAgent',
    step: '06a · AI AGENT',
    name: 'Cloud Run Gemini /chat',
    shortLabel: 'Gemini /chat',
    sub: 'FastAPI · 15/m · 250/day',
    desc: 'Scale-to-zero Cloud Run FastAPI orchestrator calling Gemini Flash with grounded bio context, locale instructions, and 3D tool piloting.',
    hyperedges: ['AI Analyst & Guardrails'],
    accent: '#c084fc',
  },
  {
    id: 'sqlGuardrails',
    step: '06b · AST GUARD',
    name: 'sqlglot AST Guardrails',
    shortLabel: 'sqlglot AST',
    sub: 'SELECT-Only · 50 MB Cap',
    desc: 'Parses BigQuery Standard SQL via sqlglot AST to enforce single-SELECT/CTE read-only queries, strict table allowlist, timestamp partition filters, and a 50 MB billing cap.',
    hyperedges: ['AI Analyst & Guardrails'],
    accent: '#f472b6',
  },
];

export class VisitorsHUD {
  constructor(visitorStream, { onLayoutChange, onArchitectureToggle, onSelectStage } = {}) {
    this.visitorStream = visitorStream;
    this.onLayoutChange = typeof onLayoutChange === 'function' ? onLayoutChange : null;
    this.onArchitectureToggle =
      typeof onArchitectureToggle === 'function' ? onArchitectureToggle : null;
    this.onSelectStage = typeof onSelectStage === 'function' ? onSelectStage : null;

    this.visible = false;
    this.archOpen = false;
    this.collapsed = false;
    this._userToggledCollapse = false;
    this._refreshTimer = null;
    this._selectedStageId = null;
    this._cleanupFns = [];

    this._buildDOM();
    this._unsubLocale = subscribeLocale(() => {
      if (this.toggleArchBtn) {
        this.toggleArchBtn.textContent = this.archOpen
          ? t('wb.exitArchitecture', null, 'Exit 3D Architecture')
          : t('wb.viewArchitecture', null, 'View 3D Architecture');
      }
      if (!this._selectedStageId) {
        this.inspectStage(null);
      }
    });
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
            <span class="visitors-telemetry__label">Presence by Cluster (21 Scenes)</span>
            <div class="visitors-scene-counts">
              ${SCENE_CLUSTERS.map(
                (cluster) => `
                  <div class="visitors-scene-pill">
                    <span class="visitors-scene-pill__name">
                      <span class="visitors-scene-pill__dot" style="background:${cluster.accent};box-shadow:0 0 6px ${cluster.accent};"></span>
                      ${cluster.label}
                    </span>
                    <span class="visitors-scene-pill__count" data-cluster-count="${cluster.id}">0</span>
                  </div>`
              ).join('')}
            </div>
          </div>

          <div class="visitors-telemetry__section">
            <span class="visitors-telemetry__label">Active Sub-Routes</span>
            <div class="visitors-subroutes" data-subroutes-list>
              <span class="visitors-telemetry__label" style="opacity:0.7;">Waiting for traffic…</span>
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
            View 3D Architecture
          </button>
        </div>
      </aside>

      <!-- Non-blocking glassmorphic inspector for Embedded 3D Hypergraph Architecture -->
      <aside class="visitors-arch-inspector" data-arch-inspector hidden aria-label="Full-Site 3D Hypergraphical Architecture Inspector">
        <div class="visitors-arch-inspector__head">
          <div>
            <span class="visitors-arch-inspector__eyebrow" data-insp-eyebrow>${t('wb.archEyebrow', null, 'FULL-SITE 3D ARCHITECTURE · 9V · 6E')}</span>
            <h3 class="visitors-arch-inspector__title" data-insp-title>${t('wb.archPrompt', null, 'Click or hover any 3D system node')}</h3>
          </div>
          <button type="button" class="visitors-arch-close" data-action="close-arch" aria-label="Exit 3D Architecture">&times;</button>
        </div>
        <p class="visitors-arch-inspector__desc" data-insp-desc>
          ${t('wb.archSummary', null, '6 translucent 3D hyperedge envelopes unify both pipelines: Edge Ingest, Stream Broker Core, Scheduled Trigger, Hot Path Loop, Cold Path Archive, and the Cloud Run Gemini /chat + sqlglot AST Guardrails path.')}
        </p>
        <div class="visitors-arch-inspector__chips" data-insp-chips>
          ${VISITORS_ARCH_STAGES.map(
            (s) =>
              `<button type="button" class="visitors-arch-chip" data-stage-chip="${s.id}">${s.step.split(' ')[0]} ${s.shortLabel || s.name.split(' ')[0]}</button>`
          ).join('')}
        </div>
        <div class="visitors-schema-box">
          <strong>Schema:</strong> { session_id, from_scene, to_scene, sub_route, event_type, partition, offset, timestamp, is_self }
        </div>
      </aside>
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

    this.clusterCountEls = {};
    for (const cluster of SCENE_CLUSTERS) {
      this.clusterCountEls[cluster.id] = this.root.querySelector(
        `[data-cluster-count="${cluster.id}"]`
      );
    }
    this.subRoutesEl = this.root.querySelector('[data-subroutes-list]');

    this.toggleArchBtn = this.root.querySelector('[data-action="toggle-arch"]');
    this.closeArchBtn = this.root.querySelector('[data-action="close-arch"]');
    this.archInspectorEl = this.root.querySelector('[data-arch-inspector]');
    this.inspEyebrowEl = this.root.querySelector('[data-insp-eyebrow]');
    this.inspTitleEl = this.root.querySelector('[data-insp-title]');
    this.inspDescEl = this.root.querySelector('[data-insp-desc]');
    this.stageChips = Array.from(this.root.querySelectorAll('[data-stage-chip]'));
    this.legendOtherEl = this.root.querySelector('[data-legend-other]');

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

    this.stageChips.forEach((chip) => {
      bind(chip, 'click', (e) => {
        e.stopPropagation();
        const id = chip.dataset.stageChip;
        const nextId = this._selectedStageId === id ? null : id;
        this.inspectStage(nextId);
        this.onSelectStage?.(nextId);
      });
    });
  }

  inspectStage(stageId) {
    this._selectedStageId = stageId || null;
    const stage = VISITORS_ARCH_STAGES.find((s) => s.id === stageId);

    this.stageChips.forEach((chip) => {
      chip.classList.toggle('is-active', chip.dataset.stageChip === stageId);
    });

    if (!stage) {
      if (this.inspEyebrowEl) {
        this.inspEyebrowEl.textContent = t('wb.archEyebrow', null, 'FULL-SITE 3D ARCHITECTURE · 9V · 6E');
      }
      if (this.inspTitleEl) {
        this.inspTitleEl.textContent = t('wb.archPrompt', null, 'Click or hover any 3D system node');
      }
      if (this.inspDescEl) {
        this.inspDescEl.textContent = t(
          'wb.archSummary',
          null,
          '6 translucent 3D hyperedge envelopes unify both pipelines: Edge Ingest, Stream Broker Core, Scheduled Trigger, Hot Path Loop, Cold Path Archive, and the Cloud Run Gemini /chat + sqlglot AST Guardrails path.'
        );
      }
      return;
    }

    if (this.inspEyebrowEl) {
      this.inspEyebrowEl.textContent = `${stage.step} · HYPEREDGES: ${stage.hyperedges.join(' ∩ ')}`;
    }
    if (this.inspTitleEl) {
      this.inspTitleEl.textContent = `${stage.name} (${stage.sub})`;
    }
    if (this.inspDescEl) {
      this.inspDescEl.textContent = stage.desc;
    }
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

    if (changed && this.visible && this.onLayoutChange) {
      this.onLayoutChange(animateFraming);
    }
  }

  syncViewport(width = window.innerWidth) {
    if (!this._userToggledCollapse) {
      this.setCollapsed(width < NARROW_VIEWPORT_BREAKPOINT, false);
    }
  }

  getReservedRightWidth() {
    if (!this.visible || this.collapsed) return 0;
    const panelWidth = this.panelEl?.offsetWidth || 248;
    const rightGutter = window.innerWidth <= 780 ? 16 : 32;
    return panelWidth + rightGutter;
  }

  setArchitectureOpen(open) {
    const next = Boolean(open);
    if (next === this.archOpen) return;
    this.archOpen = next;
    this.archInspectorEl.hidden = !this.archOpen;
    this.toggleArchBtn.textContent = this.archOpen
      ? t('wb.exitArchitecture', null, 'Hide 3D Architecture')
      : t('wb.viewArchitecture', null, 'View 3D Architecture');

    if (!this.archOpen) {
      this.inspectStage(null);
    }
    this.onArchitectureToggle?.(this.archOpen);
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

  refresh() {
    if (!this.visible || !this.visitorStream) return;
    const telemetry = this.visitorStream.getTelemetry();
    const isLive = telemetry.mode === 'live';

    if (this.legendOtherEl) {
      this.legendOtherEl.textContent = isLive ? 'Live Traffic' : 'Synthetic';
    }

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

    const byScene = telemetry.activeByScene || {};
    for (const cluster of SCENE_CLUSTERS) {
      const el = this.clusterCountEls[cluster.id];
      if (!el) continue;
      let sum = 0;
      for (const sc of cluster.scenes) {
        sum += Number(byScene[sc] || 0);
      }
      el.textContent = String(sum);
    }

    if (this.subRoutesEl) {
      const routes = (telemetry.topSubRoutes || []).slice(0, 4);
      if (routes.length === 0) {
        this.subRoutesEl.innerHTML = `<span class="visitors-telemetry__label" style="opacity:0.65;">Full-site stream active</span>`;
      } else {
        this.subRoutesEl.innerHTML = routes
          .map(
            (r) =>
              `<div class="visitors-scene-pill" style="font-size:0.68rem;">
                <span class="visitors-scene-pill__name" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:168px;" title="${String(r.sub_route).replace(/"/g, '&quot;')}">${String(r.sub_route).replace(/</g, '&lt;')}</span>
                <span class="visitors-scene-pill__count">${Number(r.count) || 0}</span>
              </div>`
          )
          .join('');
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
