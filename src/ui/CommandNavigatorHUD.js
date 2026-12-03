/**
 * CommandNavigatorHUD — ⌘K / Ctrl+K Natural-Language & Agentic Navigator Modal
 *
 * Features:
 * - Instant zero-API LocalSymbolicAgent intent compiler with live ranked preview
 * - Seamless mode switcher to experimental Gemini API (BYOK, sessionStorage-only)
 *   calling the exact same deterministic JSON-Schema tool boundary
 * - One-click Persona Guided Tours (4-stop autonomous 3D narrative flights)
 * - One-click Autonomous Counterexample Hunter (evolutionary extremal search)
 * - Live Agent Trace log showing recent tool calls & scene hyperedges
 */

import '../styles/command-navigator.css';
import {
  compileNaturalLanguagePrompt,
  HUNTER_GOALS,
  PERSONA_TOURS,
} from '../math/nlNavigator.js';
import { navigatorTools } from '../services/navigatorTools.js';

const EXAMPLE_PROMPTS = [
  { label: 'NOT Helly AND |Aut(H)| >= 6', prompt: 'NOT Helly AND |Aut(H)| >= 6' },
  { label: 'Play 5:4 Lissajous + Poisson', prompt: 'play 5:4 lissajous with poisson random mode' },
  { label: 'Hunt Helly + Non-Balanced', prompt: 'hunt for a helly unbalanced counterexample' },
  { label: 'Berge–Gilmore 3D Proof', prompt: 'berge gilmore duality proof' },
  { label: 'Inspect 110|011|101', prompt: '110|011|101' },
  { label: 'Kafka Clickstream', prompt: 'live kafka visitor stream' },
];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class CommandNavigatorHUD {
  constructor({ onExecuted } = {}) {
    this.onExecuted = typeof onExecuted === 'function' ? onExecuted : null;
    this._open = false;
    this._busy = false;
    this._selectedIdx = 0;
    this._compiledPlans = [];
    this._statusMsg = null; // { ok: boolean, text: string }

    this._buildDOM();
    this._unsubscribe = navigatorTools.subscribe(() => {
      if (this._open) this._renderTraces();
    });
  }

  isOpen() {
    return this._open;
  }

  open() {
    if (this._open) return;
    this._open = true;
    this.backdropEl.hidden = false;
    this._syncModeUI();
    this._renderSuggestions();
    this._renderTraces();
    requestAnimationFrame(() => {
      this.inputEl?.focus();
      this.inputEl?.select();
    });
  }

  close() {
    if (!this._open) return;
    this._open = false;
    this.backdropEl.hidden = true;
    this.inputEl?.blur();
  }

  toggle() {
    if (this._open) this.close();
    else this.open();
  }

  _buildDOM() {
    this.backdropEl = document.createElement('div');
    this.backdropEl.className = 'cmd-nav-backdrop';
    this.backdropEl.hidden = true;

    this.backdropEl.innerHTML = `
      <div class="cmd-nav-modal" role="dialog" aria-modal="true" aria-label="Hypergraph Command Navigator">
        <div class="cmd-nav-header">
          <div class="cmd-nav-title-wrap">
            <span class="cmd-nav-eyebrow">✦ HYPERGRAPH NAVIGATOR</span>
            <span class="cmd-nav-kbd">⌘K / ESC</span>
          </div>
          <div class="cmd-nav-mode-switch" role="group" aria-label="Agent Provider Mode">
            <button type="button" class="cmd-nav-mode-btn is-active" data-mode="local" title="Zero-API deterministic symbolic compiler (instant)">⚡ Local Symbolic</button>
            <button type="button" class="cmd-nav-mode-btn" data-mode="gemini" title="Experimental Gemini API function calling (sessionStorage BYOK key)">✦ Gemini API (BYOK)</button>
          </div>
          <button type="button" class="cmd-nav-close" data-action="close" aria-label="Close Navigator">&times;</button>
        </div>

        <div class="cmd-nav-byok-bar" data-byok-bar hidden>
          <input
            type="password"
            class="cmd-nav-byok-input"
            data-byok-input
            autocomplete="off"
            spellcheck="false"
            placeholder="Paste Gemini API key (sessionStorage only — cleared when tab closes)…"
          />
          <button type="button" class="cmd-nav-byok-btn" data-byok-save>Save</button>
          <button type="button" class="cmd-nav-byok-btn is-subtle" data-byok-clear>Clear</button>
          <span class="cmd-nav-byok-status" data-byok-status>No Key</span>
        </div>

        <form class="cmd-nav-form" data-cmd-form>
          <span class="cmd-nav-prompt-glyph" aria-hidden="true">▸</span>
          <input
            type="text"
            class="cmd-nav-input"
            data-cmd-input
            autocomplete="off"
            spellcheck="false"
            placeholder="Jump, sieve, compose, or hunt: e.g. 'NOT Helly AND |Aut(H)| >= 6', '5:4 Lissajous', 'start math tour'…"
          />
          <button type="submit" class="cmd-nav-submit" data-cmd-submit>Run ↵</button>
        </form>

        <div class="cmd-nav-status" data-cmd-status hidden></div>

        <div class="cmd-nav-results" data-cmd-results></div>

        <div class="cmd-nav-quick-grid">
          <div class="cmd-nav-section">
            <div class="cmd-nav-section-label">AUTONOMOUS PERSONA TOURS (4-STOP 3D FLIGHT)</div>
            <div class="cmd-nav-chip-row" data-tours-row></div>
          </div>
          <div class="cmd-nav-section">
            <div class="cmd-nav-section-label">COUNTEREXAMPLE HUNTER (LIVE EVOLUTIONARY SEARCH)</div>
            <div class="cmd-nav-chip-row" data-hunter-row></div>
          </div>
        </div>

        <div class="cmd-nav-traces" data-cmd-traces hidden></div>
      </div>
    `;

    this.modalEl = this.backdropEl.querySelector('.cmd-nav-modal');
    this.inputEl = this.backdropEl.querySelector('[data-cmd-input]');
    this.submitBtn = this.backdropEl.querySelector('[data-cmd-submit]');
    this.statusEl = this.backdropEl.querySelector('[data-cmd-status]');
    this.resultsEl = this.backdropEl.querySelector('[data-cmd-results]');
    this.byokBarEl = this.backdropEl.querySelector('[data-byok-bar]');
    this.byokInputEl = this.backdropEl.querySelector('[data-byok-input]');
    this.byokStatusEl = this.backdropEl.querySelector('[data-byok-status]');
    this.tracesEl = this.backdropEl.querySelector('[data-cmd-traces]');

    // Populate Persona Tours
    const toursRow = this.backdropEl.querySelector('[data-tours-row]');
    for (const tour of PERSONA_TOURS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cmd-nav-action-chip';
      btn.style.setProperty('--chip-accent', tour.accent);
      btn.title = tour.description;
      btn.textContent = `✦ ${tour.shortLabel}`;
      btn.addEventListener('click', () => {
        navigatorTools.runPlan(
          {
            title: tour.label,
            toolCalls: [{ name: 'start_guided_tour', args: { personaId: tour.id } }],
          },
          { goal: `Tour: ${tour.shortLabel}`, provider: 'local' }
        );
        this.onExecuted?.();
        this.close();
      });
      toursRow.appendChild(btn);
    }

    // Populate Counterexample Hunter goals
    const hunterRow = this.backdropEl.querySelector('[data-hunter-row]');
    for (const goal of HUNTER_GOALS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cmd-nav-action-chip is-hunter';
      btn.title = goal.description;
      btn.textContent = `⌖ ${goal.label}`;
      btn.addEventListener('click', () => {
        navigatorTools.runPlan(
          {
            title: goal.label,
            toolCalls: [{ name: 'hunt_counterexample', args: { goalId: goal.id } }],
          },
          { goal: `Hunt: ${goal.label}`, provider: 'local' }
        );
        this.onExecuted?.();
        this.close();
      });
      hunterRow.appendChild(btn);
    }

    // Backdrop click closes modal
    this.backdropEl.addEventListener('click', (e) => {
      if (e.target === this.backdropEl) this.close();
    });

    this.backdropEl.querySelector('[data-action="close"]')?.addEventListener('click', () => {
      this.close();
    });

    // Mode switch buttons
    this.backdropEl.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigatorTools.setMode(btn.dataset.mode);
        this._statusMsg = null;
        this._syncModeUI();
        this._renderSuggestions();
      });
    });

    // BYOK key controls (sessionStorage only)
    this.backdropEl.querySelector('[data-byok-save]')?.addEventListener('click', () => {
      const val = this.byokInputEl.value.trim();
      navigatorTools.setSessionGeminiKey(val);
      this.byokInputEl.value = '';
      this._syncModeUI();
      this._setStatus(true, val ? 'Gemini API key saved in sessionStorage for this tab.' : 'Cleared session API key.');
    });

    this.backdropEl.querySelector('[data-byok-clear]')?.addEventListener('click', () => {
      navigatorTools.setSessionGeminiKey('');
      this.byokInputEl.value = '';
      this._syncModeUI();
      this._setStatus(true, 'Cleared session Gemini API key.');
    });

    // Input live compilation & keyboard navigation
    this.inputEl.addEventListener('input', () => {
      this._selectedIdx = 0;
      this._renderSuggestions();
    });

    this.inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.close();
        return;
      }
      if (navigatorTools.mode === 'local' && this._compiledPlans.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          this._selectedIdx = (this._selectedIdx + 1) % this._compiledPlans.length;
          this._renderSuggestions();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          this._selectedIdx =
            (this._selectedIdx - 1 + this._compiledPlans.length) % this._compiledPlans.length;
          this._renderSuggestions();
        }
      }
    });

    // Form submission
    this.backdropEl.querySelector('[data-cmd-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (this._busy) return;
      const text = this.inputEl.value.trim();
      if (!text) return;

      if (navigatorTools.mode === 'local' && this._compiledPlans[this._selectedIdx]) {
        const plan = this._compiledPlans[this._selectedIdx];
        this._executeLocalPlan(plan, text);
        return;
      }

      await this._executeFreePrompt(text);
    });

    document.body.appendChild(this.backdropEl);
  }

  _syncModeUI() {
    const mode = navigatorTools.mode;
    this.backdropEl.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.mode === mode);
    });

    const isGemini = mode === 'gemini';
    this.byokBarEl.hidden = !isGemini;
    const hasKey = Boolean(navigatorTools.getSessionGeminiKey());
    this.byokStatusEl.textContent = hasKey ? 'Key Active (Session)' : 'No Key Set';
    this.byokStatusEl.classList.toggle('is-ready', hasKey);

    this.submitBtn.textContent = this._busy ? 'Thinking…' : isGemini ? 'Ask Gemini ↵' : 'Run ↵';
    this.submitBtn.disabled = this._busy;
    this._renderStatus();
  }

  _setStatus(ok, text) {
    this._statusMsg = text ? { ok: Boolean(ok), text: String(text) } : null;
    this._renderStatus();
  }

  _renderStatus() {
    if (!this._statusMsg) {
      this.statusEl.hidden = true;
      return;
    }
    this.statusEl.hidden = false;
    this.statusEl.className = `cmd-nav-status ${this._statusMsg.ok ? 'is-ok' : 'is-err'}`;
    this.statusEl.textContent = this._statusMsg.text;
  }

  _executeLocalPlan(plan, rawPrompt) {
    const results = navigatorTools.runPlan(plan, {
      goal: rawPrompt || plan.title,
      provider: 'local',
    });
    const summary = results.map((r) => r.summary).join(' · ');
    const navigated = results.some((r) => r.ok && r.tool !== 'compute_invariants');
    this.onExecuted?.();

    if (navigated) {
      this.inputEl.value = '';
      this._setStatus(true, summary);
      this.close();
    } else {
      this._setStatus(true, summary || plan.title);
      this._renderTraces();
    }
  }

  async _executeFreePrompt(text) {
    this._busy = true;
    this._setStatus(true, navigatorTools.mode === 'gemini' ? 'Calling Gemini API tool runtime…' : 'Running…');
    this._syncModeUI();

    const res = await navigatorTools.runPrompt(text);
    this._busy = false;
    this._syncModeUI();
    this._setStatus(res.ok, res.message);
    this._renderTraces();

    if (res.ok) {
      this.onExecuted?.();
      const navigated = (res.results || []).some((r) => r.ok && r.tool !== 'compute_invariants');
      if (navigated) {
        setTimeout(() => {
          if (this._open) this.close();
        }, 550);
      }
    }
  }

  _renderSuggestions() {
    const query = this.inputEl.value.trim();

    if (!query) {
      this._compiledPlans = [];
      this.resultsEl.innerHTML = `
        <div class="cmd-nav-examples-label">TRY A NATURAL-LANGUAGE COMMAND OR BOOLEAN SIEVE</div>
        <div class="cmd-nav-example-pills">
          ${EXAMPLE_PROMPTS.map(
            (ex) =>
              `<button type="button" class="cmd-nav-example-pill" data-example="${escapeHtml(ex.prompt)}">${escapeHtml(ex.label)}</button>`
          ).join('')}
        </div>
      `;
      this.resultsEl.querySelectorAll('[data-example]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.inputEl.value = btn.dataset.example;
          this._selectedIdx = 0;
          this._renderSuggestions();
          this.inputEl.focus();
        });
      });
      return;
    }

    if (navigatorTools.mode === 'gemini') {
      this._compiledPlans = [];
      this.resultsEl.innerHTML = `
        <div class="cmd-nav-gemini-hint">
          Press <strong>Enter</strong> to send this prompt to <code>gemini-2.5-flash</code> with 7 grounded 3D portfolio tool declarations
          (<code>navigate</code>, <code>run_boolean_sieve</code>, <code>compute_invariants</code>, <code>configure_audio</code>,
          <code>configure_random_mode</code>, <code>start_guided_tour</code>, <code>hunt_counterexample</code>).
        </div>
      `;
      return;
    }

    this._compiledPlans = compileNaturalLanguagePrompt(query);
    if (this._selectedIdx >= this._compiledPlans.length) this._selectedIdx = 0;

    if (this._compiledPlans.length === 0) {
      this.resultsEl.innerHTML = `
        <div class="cmd-nav-empty">
          No exact local symbolic match yet. Try a scene name, formal word (<code>110|011</code>),
          Boolean sieve (<code>NOT Helly AND tau &gt; nu</code>), <code>5:4 Lissajous</code>, or switch to <strong>Gemini API (BYOK)</strong>.
        </div>
      `;
      return;
    }

    this.resultsEl.innerHTML = this._compiledPlans
      .map((plan, idx) => {
        const toolsLabel = (plan.toolCalls || []).map((t) => t.name).join(' → ');
        return `
          <button type="button" class="cmd-nav-plan-row ${idx === this._selectedIdx ? 'is-selected' : ''}" data-plan-idx="${idx}">
            <div class="cmd-nav-plan-main">
              <span class="cmd-nav-plan-title">${escapeHtml(plan.title)}</span>
              <span class="cmd-nav-plan-sub">${escapeHtml(plan.subtitle)}</span>
            </div>
            <div class="cmd-nav-plan-meta">
              <span class="cmd-nav-plan-tool">${escapeHtml(toolsLabel)}</span>
              <span class="cmd-nav-plan-conf">${Math.round((plan.confidence || 0) * 100)}%</span>
            </div>
          </button>
        `;
      })
      .join('');

    this.resultsEl.querySelectorAll('[data-plan-idx]').forEach((btn) => {
      btn.addEventListener('mouseenter', () => {
        this._selectedIdx = Number(btn.dataset.planIdx);
        this.resultsEl.querySelectorAll('[data-plan-idx]').forEach((b, i) => {
          b.classList.toggle('is-selected', i === this._selectedIdx);
        });
      });
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.planIdx);
        const plan = this._compiledPlans[idx];
        if (plan) this._executeLocalPlan(plan, query);
      });
    });
  }

  _renderTraces() {
    const traces = navigatorTools.getAgentTraces().slice(-3).reverse();
    if (traces.length === 0) {
      this.tracesEl.hidden = true;
      return;
    }
    this.tracesEl.hidden = false;
    this.tracesEl.innerHTML = `
      <span class="cmd-nav-traces-label">RECENT AGENT TRACES:</span>
      ${traces
        .map(
          (tr) =>
            `<span class="cmd-nav-trace-pill">[${escapeHtml(tr.provider)}] ${escapeHtml(tr.goal.slice(0, 34))}${
              tr.scenes.length ? ` · ${escapeHtml(tr.scenes.join('→'))}` : ''
            }</span>`
        )
        .join('')}
    `;
  }

  dispose() {
    this._unsubscribe?.();
    if (this.backdropEl?.parentNode) {
      this.backdropEl.parentNode.removeChild(this.backdropEl);
    }
  }
}
