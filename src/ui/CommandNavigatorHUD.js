/**
 * CommandNavigatorHUD — ⌘K / Ctrl+K Natural-Language & Agentic Navigator Modal
 *
 * Features:
 * - Default zero-API-key Cloud Run Live Agent (Gemini + Read-Only BigQuery Analyst
 *   + Grounded Bio + 3D Piloting), with graceful fallback to Local Symbolic offline
 * - Instant zero-API LocalSymbolicAgent intent compiler with live ranked preview
 * - Optional experimental Gemini API (BYOK, sessionStorage-only)
 * - 3 Recruiter-ready 1-click starter prompts + mathematical/audio examples
 * - Crisp "Tool called: <name>()" transparency pills with collapsible SQL inspector
 * - One-click Persona Guided Tours & Autonomous Counterexample Hunter
 */

import '../styles/command-navigator.css';
import {
  compileNaturalLanguagePrompt,
  HUNTER_GOALS,
  PERSONA_TOURS,
} from '../math/nlNavigator.js';
import { navigatorTools } from '../services/navigatorTools.js';
import { createFocusTrap } from '../services/a11yService.js';
import { subscribeLocale, t } from '../services/i18n.js';
import { speechNarrator } from '../services/speechNarrator.js';
import { sanitizeCaptionText } from '../math/holographicAgentState.js';

export const RECRUITER_STARTER_PROMPTS = [
  {
    labelKey: 'cmd.starterSql',
    label: 'Summarize live BigQuery traffic',
    prompt: 'Summarize live BigQuery traffic',
    badge: 'SQL',
  },
  {
    labelKey: 'cmd.starterBio',
    label: "Show Jordan's Data & AI stack",
    prompt: "Show Jordan's Data & AI stack",
    badge: 'BIO',
  },
  {
    labelKey: 'cmd.starterFly',
    label: 'Fly to Visitors',
    prompt: 'Fly to Visitors',
    badge: '3D',
  },
];

const EXAMPLE_PROMPTS = [
  { label: 'Explain what I’m looking at', prompt: 'explain what I am looking at' },
  { label: '🎓 Start 3D Tutor Quiz', prompt: 'quiz me' },
  { label: '3D Hall of Achievements (/achievements)', prompt: 'open hall of achievements' },
  { label: 'Switch Aesthetic: Risograph / Blueprint', prompt: 'switch aesthetic to blueprint' },
  { label: 'Steer 3D DJ Deck: Neon Synthwave 118 BPM', prompt: 'make the music neon synthwave 118 bpm' },
  { label: 'NOT Helly AND |Aut(H)| >= 6', prompt: 'NOT Helly AND |Aut(H)| >= 6' },
];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatInlineMarkdown(text) {
  let safe = escapeHtml(text);
  safe = safe.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  safe = safe.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  return safe.replace(/\n/g, '<br>');
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function renderToolTransparencyPillsHtml(toolTraces = []) {
  if (!Array.isArray(toolTraces) || toolTraces.length === 0) return '';

  return `
    <div class="cmd-nav-tool-pills" data-tool-pills>
      ${toolTraces
        .map((trace) => {
          const toolName = escapeHtml(trace.tool || 'tool');
          const statusClass = trace.ok === false ? 'is-err' : 'is-ok';
          const latencyTag =
            Number.isFinite(trace.latency_ms) && trace.latency_ms >= 0
              ? `<span class="cmd-nav-tool-meta">${Math.round(trace.latency_ms)}ms</span>`
              : '';
          const rowsTag =
            Number.isFinite(trace.row_count)
              ? `<span class="cmd-nav-tool-meta">${trace.row_count} ${trace.row_count === 1 ? 'row' : 'rows'}</span>`
              : '';
          const bytesTag =
            Number.isFinite(trace.bytes_billed)
              ? `<span class="cmd-nav-tool-meta">${escapeHtml(formatBytes(trace.bytes_billed))}</span>`
              : '';
          const sqlTag = trace.sql
            ? '<span class="cmd-nav-tool-sql-badge">SQL</span>'
            : '';

          const argsJson =
            trace.args && Object.keys(trace.args).length > 0
              ? JSON.stringify(trace.args, null, 2)
              : '';

          const detailParts = [];
          if (trace.sql) {
            detailParts.push(`
              <div class="cmd-nav-inspector-block">
                <div class="cmd-nav-inspector-label">${escapeHtml(t('cmd.sqlLabel', null, 'READ-ONLY BIGQUERY STANDARD SQL'))}</div>
                <pre class="cmd-nav-sql-pre"><code>${escapeHtml(trace.sql)}</code></pre>
              </div>
            `);
          }
          if (argsJson) {
            detailParts.push(`
              <div class="cmd-nav-inspector-block">
                <div class="cmd-nav-inspector-label">${escapeHtml(t('cmd.argsLabel', null, 'ARGUMENTS'))}</div>
                <pre class="cmd-nav-sql-pre"><code>${escapeHtml(argsJson)}</code></pre>
              </div>
            `);
          }
          if (trace.summary) {
            detailParts.push(
              `<div class="cmd-nav-inspector-summary">${escapeHtml(trace.summary)}</div>`
            );
          }

          const calledPrefix = escapeHtml(t('cmd.toolCalled', null, 'Tool called:'));
          if (detailParts.length === 0) {
            return `
              <div class="cmd-nav-tool-pill ${statusClass}">
                <span class="cmd-nav-tool-pill__title">${calledPrefix} <code>${toolName}()</code></span>
                ${latencyTag}${rowsTag}
              </div>
            `;
          }

          return `
            <details class="cmd-nav-tool-pill ${statusClass}">
              <summary class="cmd-nav-tool-pill__summary">
                <span class="cmd-nav-tool-pill__title">${calledPrefix} <code>${toolName}()</code></span>
                <span class="cmd-nav-tool-pill__badges">${sqlTag}${rowsTag}${bytesTag}${latencyTag}</span>
              </summary>
              <div class="cmd-nav-tool-pill__body">
                ${detailParts.join('')}
              </div>
            </details>
          `;
        })
        .join('')}
    </div>
  `;
}

export class CommandNavigatorHUD {
  constructor({ onExecuted } = {}) {
    this.onExecuted = typeof onExecuted === 'function' ? onExecuted : null;
    this._open = false;
    this._busy = false;
    this._selectedIdx = 0;
    this._compiledPlans = [];
    this._statusMsg = null; // { ok: boolean, text: string }
    this._lastResponse = null; // Last structured agent answer + toolTraces

    this._buildDOM();
    this._focusTrap = createFocusTrap(this.modalEl, {
      onEscape: () => this.close(),
      returnFocusEl: document.getElementById('command-nav-toggle'),
    });
    this._unsubscribe = navigatorTools.subscribe(() => {
      if (this._open) {
        this._syncModeUI();
        this._renderTraces();
      }
    });
    this._unsubLocale = subscribeLocale(() => {
      this._syncLocalizedLabels();
      if (this._open) {
        this._syncModeUI();
        this._renderAnswer();
        this._renderSuggestions();
        this._renderTraces();
      }
    });
    this._syncLocalizedLabels();
  }

  _syncLocalizedLabels() {
    if (!this.backdropEl) return;
    const setText = (sel, key, fallback) => {
      const el = this.backdropEl.querySelector(sel);
      if (el) el.textContent = t(key, null, fallback);
    };
    setText('.cmd-nav-eyebrow', 'cmd.eyebrow', '✦ PORTFOLIO AGENT & NAVIGATOR');
    setText('[data-mode="live"]', 'cmd.modeLive', '☁ Live Agent');
    setText('[data-mode="local"]', 'cmd.modeLocal', '⚡ Local Symbolic');
    setText('[data-mode="gemini"]', 'cmd.modeGemini', '✦ Gemini BYOK');
    setText('[data-byok-save]', 'cmd.byokSave', 'Save');
    setText('[data-byok-clear]', 'cmd.byokClear', 'Clear');
    setText('[data-tours-heading]', 'cmd.toursHeading', 'AUTONOMOUS PERSONA TOURS (4-STOP 3D FLIGHT)');
    setText('[data-hunter-heading]', 'cmd.hunterHeading', 'COUNTEREXAMPLE HUNTER (LIVE EVOLUTIONARY SEARCH)');
    if (this.byokInputEl) {
      this.byokInputEl.placeholder = t(
        'cmd.byokPlaceholder',
        null,
        'Paste Gemini API key (sessionStorage only — cleared when tab closes)…'
      );
    }
  }

  isOpen() {
    return this._open;
  }

  open() {
    if (this._open) return;
    this._open = true;
    this.backdropEl.hidden = false;
    navigatorTools.setListening(true);
    this._syncModeUI();
    this._renderAnswer();
    this._renderSuggestions();
    this._renderTraces();
    this._focusTrap?.activate(document.getElementById('command-nav-toggle'));
    requestAnimationFrame(() => {
      this.inputEl?.focus();
      this.inputEl?.select();
    });
  }

  close() {
    if (!this._open) return;
    this._open = false;
    this.backdropEl.hidden = true;
    navigatorTools.setListening(false);
    this.inputEl?.blur();
    this._focusTrap?.deactivate({ restoreFocus: true });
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
            <span class="cmd-nav-eyebrow">✦ PORTFOLIO AGENT &amp; NAVIGATOR</span>
            <span class="cmd-nav-kbd">⌘K / ESC</span>
          </div>
          <div class="cmd-nav-mode-switch" role="group" aria-label="Agent Provider Mode">
            <button type="button" class="cmd-nav-mode-btn is-active" data-mode="live" title="Zero-API-key Cloud Run Gemini Agent + Read-Only BigQuery Analyst (falls back gracefully to Local Symbolic offline)">☁ Live Agent</button>
            <button type="button" class="cmd-nav-mode-btn" data-mode="local" title="Zero-API deterministic symbolic compiler (instant)">⚡ Local Symbolic</button>
            <button type="button" class="cmd-nav-mode-btn" data-mode="gemini" title="Experimental Gemini API function calling (sessionStorage BYOK key)">✦ Gemini BYOK</button>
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
            placeholder="Ask about BigQuery traffic, Jordan's stack, or pilot 3D scenes (e.g. 'Summarize live BigQuery traffic', 'Fly to Visitors')…"
          />
          <button type="submit" class="cmd-nav-submit" data-cmd-submit>Ask Agent ↵</button>
        </form>

        <div class="cmd-nav-status" data-cmd-status hidden></div>

        <div class="cmd-nav-answer" data-cmd-answer hidden></div>

        <div class="cmd-nav-results" data-cmd-results></div>

        <div class="cmd-nav-quick-grid">
          <div class="cmd-nav-section">
            <div class="cmd-nav-section-label" data-tours-heading>AUTONOMOUS PERSONA TOURS (4-STOP 3D FLIGHT)</div>
            <div class="cmd-nav-chip-row" data-tours-row></div>
          </div>
          <div class="cmd-nav-section">
            <div class="cmd-nav-section-label" data-hunter-heading>COUNTEREXAMPLE HUNTER (LIVE EVOLUTIONARY SEARCH)</div>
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
    this.answerEl = this.backdropEl.querySelector('[data-cmd-answer]');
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
    const isLive = mode === 'live';
    this.byokBarEl.hidden = !isGemini;
    const hasKey = Boolean(navigatorTools.getSessionGeminiKey());
    this.byokStatusEl.textContent = hasKey
      ? t('cmd.byokActive', null, 'Key Active (Session)')
      : t('cmd.byokNone', null, 'No Key Set');
    this.byokStatusEl.classList.toggle('is-ready', hasKey);

    if (isLive) {
      this.inputEl.placeholder = t(
        'cmd.placeholderLive',
        null,
        "Ask about BigQuery traffic, Jordan's stack, or pilot 3D scenes…"
      );
    } else if (isGemini) {
      this.inputEl.placeholder = t(
        'cmd.placeholderGemini',
        null,
        'Ask Gemini BYOK to pilot 3D scenes, run Boolean sieves, or compute invariants…'
      );
    } else {
      this.inputEl.placeholder = t(
        'cmd.placeholderLocal',
        null,
        "Jump, sieve, compose, or hunt: e.g. 'NOT Helly AND |Aut(H)| >= 6', '5:4 Lissajous'…"
      );
    }

    this.submitBtn.textContent = this._busy
      ? t('cmd.thinking', null, 'Thinking…')
      : isLive
      ? t('cmd.submitLive', null, 'Ask Agent ↵')
      : isGemini
      ? t('cmd.submitGemini', null, 'Ask Gemini ↵')
      : t('cmd.submitLocal', null, 'Run ↵');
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

  openWithTutorQuiz(domain = 'auto') {
    this._quizFeedback = null;
    navigatorTools.startQuiz({ domain });
    this._lastResponse = {
      ok: true,
      provider: 'local',
      answer: '',
      message: 'Interactive 3D Tutor Quiz active — pick an answer below to illuminate live 3D cues.',
      toolTraces: [{ tool: 'start_tutor_quiz', ok: true, args: { domain } }],
      keepOpen: true,
    };
    this.open();
    this._renderAnswer();
  }

  _renderAnswer() {
    const resp = this._lastResponse;
    const quiz = navigatorTools.getActiveQuiz?.() || null;
    if (!resp && !quiz) {
      this.answerEl.hidden = true;
      this.answerEl.innerHTML = '';
      return;
    }

    const tracesHtml = renderToolTransparencyPillsHtml(resp?.toolTraces || []);
    const providerLabel = resp?.fallback
      ? '⚡ Offline Fallback · Local Symbolic'
      : resp?.provider === 'live'
      ? `☁ Cloud Run · ${resp.model || 'gemini-flash-latest'}`
      : resp?.provider === 'gemini'
      ? `✦ Gemini BYOK · ${resp.model || 'gemini-flash-latest'}`
      : '⚡ Local Symbolic';
    const latencyStr = Number.isFinite(resp?.latencyMs) ? `${Math.round(resp.latencyMs)}ms` : '';
    const historyCount = navigatorTools.getChatHistory().length;
    const answerText = resp?.answer || resp?.message || '';

    let quizHtml = '';
    if (quiz) {
      if (quiz.finished) {
        quizHtml = `
          <div class="cmd-nav-quiz" style="margin-top:10px;padding:12px;border-radius:12px;border:1px solid rgba(52,211,153,0.45);background:rgba(16,185,129,0.1);">
            <div style="font-weight:700;font-size:0.86rem;margin-bottom:4px;">🎓 ${escapeHtml(quiz.title)} — Complete!</div>
            <div style="font-size:0.8rem;opacity:0.92;margin-bottom:8px;">Score: <strong>${quiz.score} / ${quiz.questions.length}</strong> · <em>Socratic Scholar</em> achievement unlocked!</div>
            ${this._quizFeedback ? `<div style="font-size:0.76rem;opacity:0.9;margin-bottom:8px;">${escapeHtml(this._quizFeedback)}</div>` : ''}
            <button type="button" class="cmd-nav-answer__reset" data-quiz-close>Close Quiz</button>
          </div>
        `;
      } else {
        const q = quiz.questions[quiz.currentIndex];
        quizHtml = `
          <div class="cmd-nav-quiz" style="margin-top:10px;padding:12px;border-radius:12px;border:1px solid rgba(56,189,248,0.4);background:rgba(15,23,42,0.52);">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
              <strong style="font-size:0.8rem;color:#38bdf8;">🎓 ${escapeHtml(quiz.title)} (${quiz.currentIndex + 1}/${quiz.questions.length})</strong>
              <button type="button" class="cmd-nav-answer__reset" data-quiz-close>Exit Quiz</button>
            </div>
            ${this._quizFeedback ? `<div style="font-size:0.75rem;padding:6px 8px;margin-bottom:8px;border-radius:8px;background:rgba(56,189,248,0.12);border:1px solid rgba(56,189,248,0.28);">${escapeHtml(this._quizFeedback)}</div>` : ''}
            <div style="font-size:0.83rem;font-weight:600;margin-bottom:8px;line-height:1.4;">${escapeHtml(q.prompt)}</div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${q.choices
                .map(
                  (c, idx) => `
                <button type="button" class="cmd-nav-answer__reset" data-quiz-choice="${escapeHtml(c.id)}" style="text-align:left;padding:7px 10px;width:100%;">
                  <strong>${String.fromCharCode(65 + idx)}.</strong> ${escapeHtml(c.label)}
                </button>`
                )
                .join('')}
            </div>
          </div>
        `;
      }
    }

    this.answerEl.hidden = false;
    this.answerEl.innerHTML = `
      <div class="cmd-nav-answer__header">
        <div class="cmd-nav-answer__meta">
          <span class="cmd-nav-answer__badge ${resp?.fallback ? 'is-fallback' : ''}">${escapeHtml(providerLabel)}</span>
          ${latencyStr ? `<span class="cmd-nav-answer__latency">${escapeHtml(latencyStr)}</span>` : ''}
          ${resp?.fallbackReason ? `<span class="cmd-nav-answer__note">${escapeHtml(resp.fallbackReason)}</span>` : ''}
        </div>
        <div class="cmd-nav-answer__actions">
          ${historyCount > 0 ? `<button type="button" class="cmd-nav-answer__reset" data-action="reset-chat" title="Clear multi-turn conversation memory">${escapeHtml(t('cmd.newChat', null, 'New chat'))}</button>` : ''}
          <button type="button" class="cmd-nav-answer__reset" data-action="dismiss-answer" title="Hide response">${escapeHtml(t('cmd.clear', null, 'Clear'))}</button>
        </div>
      </div>
      ${answerText ? `<div class="cmd-nav-answer__body">${formatInlineMarkdown(answerText)}</div>` : ''}
      ${quizHtml}
      ${tracesHtml}
    `;

    this.answerEl.querySelectorAll('[data-quiz-choice]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const choiceId = btn.dataset.quizChoice;
        const outcome = navigatorTools.answerQuiz(choiceId);
        if (outcome) {
          this._quizFeedback = `${outcome.correct ? '✓ Correct!' : '✕ Not quite.'} ${outcome.explanation}`;
          this._renderAnswer();
        }
      });
    });

    this.answerEl.querySelector('[data-quiz-close]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._quizFeedback = null;
      navigatorTools.clearQuiz();
      this._renderAnswer();
    });

    this.answerEl.querySelector('[data-action="reset-chat"]')?.addEventListener('click', () => {
      navigatorTools.clearChatHistory();
      navigatorTools.clearQuiz();
      this._quizFeedback = null;
      this._lastResponse = null;
      this._setStatus(true, 'Cleared conversation history.');
      this._renderAnswer();
    });

    this.answerEl.querySelector('[data-action="dismiss-answer"]')?.addEventListener('click', () => {
      navigatorTools.clearQuiz();
      this._quizFeedback = null;
      this._lastResponse = null;
      this._renderAnswer();
    });
  }

  _executeLocalPlan(plan, rawPrompt) {
    const results = navigatorTools.runPlan(plan, {
      goal: rawPrompt || plan.title,
      provider: 'local',
    });
    const latestTrace = navigatorTools.getAgentTraces().slice(-1)[0];
    const summary = results.map((r) => r.summary).join(' · ');
    const navigated = results.some((r) => r.ok && r.tool !== 'compute_invariants');
    this.onExecuted?.();

    this._lastResponse = {
      ok: true,
      provider: 'local',
      fallback: false,
      answer: summary || plan.title,
      message: summary || plan.title,
      toolTraces: latestTrace?.toolTraces || [],
      latencyMs: latestTrace?.latencyMs ?? 0,
    };
    this._renderAnswer();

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
    const mode = navigatorTools.mode;
    this._setStatus(
      true,
      mode === 'live'
        ? 'Calling Cloud Run Live Agent (Gemini + BigQuery)…'
        : mode === 'gemini'
        ? 'Calling Gemini API tool runtime…'
        : 'Running…'
    );
    this._syncModeUI();

    const res = await navigatorTools.runPrompt(text);
    this._busy = false;
    this._syncModeUI();

    if (res.ok) {
      this._lastResponse = res;
      this._renderAnswer();
      const spokenReply = sanitizeCaptionText(res.answer || res.message || '');
      if (spokenReply && speechNarrator.isEnabled()) {
        speechNarrator.speak(spokenReply);
      }
      this._setStatus(
        true,
        res.fallback
          ? `${res.fallbackReason} — ${res.message}`
          : res.navigated && res.keepOpen
          ? `Executed 3D action & returned agent response (${res.toolTraces?.length || 0} tool trace${res.toolTraces?.length === 1 ? '' : 's'}).`
          : null
      );
      this._renderTraces();
      this.onExecuted?.();

      if (res.navigated && !res.keepOpen) {
        this._setStatus(true, res.message);
        setTimeout(() => {
          if (this._open) this.close();
        }, 550);
      }
    } else {
      if (res.toolTraces?.length) {
        this._lastResponse = res;
        this._renderAnswer();
      }
      this._setStatus(false, res.message);
      this._renderTraces();
    }
  }

  _renderSuggestions() {
    const query = this.inputEl.value.trim();

    if (!query) {
      this._compiledPlans = [];
      const liveConfigured = navigatorTools.isLiveBackendConfigured();
      const modeHint =
        navigatorTools.mode === 'live'
          ? liveConfigured
            ? t('cmd.modeHintLive', null, 'Zero-API-key Cloud Run Gemini + read-only BigQuery SQL (50 MB cap)')
            : t('cmd.modeHintOffline', null, 'Local/offline preview — Cloud Run URL unset, falls back gracefully to Local Symbolic')
          : navigatorTools.mode === 'gemini'
          ? t('cmd.modeHintGemini', null, 'SessionStorage BYOK Gemini API')
          : t('cmd.modeHintLocal', null, 'Sub-millisecond deterministic Local Symbolic compiler');

      this.resultsEl.innerHTML = `
        <div class="cmd-nav-examples-label">${escapeHtml(t('cmd.starterHeading', null, 'RECRUITER STARTER PROMPTS'))} · <span class="cmd-nav-mode-sub">${escapeHtml(modeHint)}</span></div>
        <div class="cmd-nav-starter-row">
          ${RECRUITER_STARTER_PROMPTS.map((st) => {
            const locLabel = st.labelKey ? t(st.labelKey, null, st.label) : st.label;
            return `
              <button type="button" class="cmd-nav-starter-pill" data-starter="${escapeHtml(locLabel)}">
                <span class="cmd-nav-starter-badge">${escapeHtml(st.badge)}</span>
                <span>${escapeHtml(locLabel)}</span>
              </button>
            `;
          }).join('')}
        </div>
        <div class="cmd-nav-examples-label cmd-nav-examples-label--sub">${escapeHtml(t('cmd.examplesHeading', null, 'WORKBENCH COMMANDS & BOOLEAN SIEVES'))}</div>
        <div class="cmd-nav-example-pills">
          ${EXAMPLE_PROMPTS.map(
            (ex) =>
              `<button type="button" class="cmd-nav-example-pill" data-example="${escapeHtml(ex.prompt)}">${escapeHtml(ex.label)}</button>`
          ).join('')}
        </div>
      `;

      this.resultsEl.querySelectorAll('[data-starter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const prompt = btn.dataset.starter;
          this.inputEl.value = prompt;
          this._selectedIdx = 0;
          this._executeFreePrompt(prompt);
        });
      });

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

    if (navigatorTools.mode === 'live') {
      this._compiledPlans = [];
      const liveConfigured = navigatorTools.isLiveBackendConfigured();
      this.resultsEl.innerHTML = `
        <div class="cmd-nav-gemini-hint">
          Press <strong>Enter</strong> to ask the <strong>Cloud Run Live Agent</strong>
          (<code>query_bigquery_stats</code>, <code>query_clickstream_sql</code>, <code>get_profile_context</code>,
          plus all 7 grounded 3D portfolio tools).
          ${liveConfigured ? '' : '<br><em>Note: <code>VITE_AGENT_API_URL</code> is unset locally — submitting will fall back gracefully to Local Symbolic.</em>'}
        </div>
      `;
      return;
    }

    if (navigatorTools.mode === 'gemini') {
      this._compiledPlans = [];
      this.resultsEl.innerHTML = `
        <div class="cmd-nav-gemini-hint">
          Press <strong>Enter</strong> to send this prompt to <code>gemini-flash-latest</code> with 7 grounded 3D portfolio tool declarations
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
          Boolean sieve (<code>NOT Helly AND tau &gt; nu</code>), <code>5:4 Lissajous</code>, or switch to <strong>☁ Live Agent</strong>.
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
      <span class="cmd-nav-traces-label">${escapeHtml(t('cmd.recentTraces', null, 'RECENT AGENT TRACES:'))}</span>
      ${traces
        .map((tr) => {
          const toolTag = tr.tools?.length ? ` · ${tr.tools.join('→')}()` : '';
          const sceneTag = tr.scenes?.length ? ` · ${tr.scenes.join('→')}` : '';
          return `<span class="cmd-nav-trace-pill">[${escapeHtml(tr.provider)}] ${escapeHtml(
            tr.goal.slice(0, 30)
          )}${escapeHtml(toolTag)}${escapeHtml(sceneTag)}</span>`;
        })
        .join('')}
    `;
  }

  dispose() {
    this._unsubscribe?.();
    this._unsubLocale?.();
    this._focusTrap?.deactivate({ restoreFocus: false });
    if (this.backdropEl?.parentNode) {
      this.backdropEl.parentNode.removeChild(this.backdropEl);
    }
  }
}
