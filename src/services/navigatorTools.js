/**
 * Deterministic Agentic Tool-Calling Boundary & Tri-Provider Registry
 *
 * Exposes a single JSON-Schema-documented tool interface that physically pilots
 * the 3D portfolio and queries exact pure-JS combinatorial solvers:
 *   - navigate(canonicalQuery)
 *   - run_boolean_sieve(query)
 *   - compute_invariants(wordOrId)
 *   - configure_audio(params)
 *   - configure_random_mode(config)
 *   - start_guided_tour(personaId)
 *   - hunt_counterexample(goalId)
 *
 * Supports switching seamlessly across three Agent Providers:
 *   1. 'live'   — Default zero-API-key Cloud Run Gemini Agent + Read-Only BigQuery Analyst
 *                 (gracefully falls back to Local Symbolic in offline/local mode)
 *   2. 'local'  — Zero-API, sub-millisecond LocalSymbolicAgent (nlNavigator.js)
 *   3. 'gemini' — Optional session-only BYOK Gemini API tool-calling agent
 */

import {
  createHypergraphRecord,
  getHypergraphById,
} from '../math/hypergraphs.js';
import { getInvariantsForHypergraph } from '../math/hypergraphInvariants.js';
import {
  compileNaturalLanguagePrompt,
} from '../math/nlNavigator.js';
import {
  normalizeCanonicalRouteInput,
  parseWordToMatrix,
  resolveInitialDeepLink,
} from './deepLinkRouter.js';
import { hypergraphAudio } from '../audio/hypergraphAudio.js';
import { ambientSoundtrack } from '../audio/ambientSoundtrack.js';
import {
  DECK_MODES,
  GROOVE_IDS,
  ARP_PATTERN_IDS,
  ROOT_NOTES,
  SCALE_IDS,
  validateSoundtrackPatch,
} from '../math/soundtrackPatch.js';
import { achievements } from './achievements.js';
import { getLocale, i18n, setLocale } from './i18n.js';
import {
  createTutorQuiz,
  explainActiveContext,
  gradeTutorQuizAnswer,
} from '../math/agentTutorQuiz.js';

const GEMINI_KEY_SESSION_STORAGE = 'portfolio_gemini_byok_session_v1';
const GEMINI_MODEL_DEFAULT = 'gemini-flash-latest';
const AGENT_FETCH_TIMEOUT_MS = 22000;
const MAX_CHAT_HISTORY_MESSAGES = 6;

export const AGENT_MODES = ['live', 'local', 'gemini'];

/**
 * Standard JSON-Schema tool declarations shared by LocalSymbolicAgent,
 * Cloud Run Live Agent, and Gemini BYOK API.
 */
export const NAVIGATOR_TOOL_DECLARATIONS = [
  {
    name: 'navigate',
    description:
      'Navigate the 3D portfolio directly to any scene, hypergraph, 3D witness, conjecture, visual proof, the Data & AI Encyclopedia ("/data-ai", "/data-ai/sql-query-internals/joins-execution-plans", "/data-ai/transformers-attention/scaled-dot-product-attention", "/data-ai/retrieval-rag/hybrid-rag-pipeline"), the Structures Suite ("/structures"), the Games Hub ("/games"), the 3D Puzzle Constellation ("/games/puzzles"), or the 3D Site Atlas using a 1:1 canonical URL query or clean path.',
    parameters: {
      type: 'OBJECT',
      properties: {
        canonicalQuery: {
          type: 'STRING',
          description: 'Canonical query string starting with ? (or empty string for Home).',
        },
      },
      required: ['canonicalQuery'],
    },
  },
  {
    name: 'run_boolean_sieve',
    description:
      'Execute a compound Boolean Query Sieve over the hypergraph catalog and spawn a custom 3D Property Grid (e.g. "Helly AND NOT Linear AND (tau > nu)", "|Aut(H)| >= 6", "NOT Helly AND (b1 > 0)").',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: {
          type: 'STRING',
          description: 'Boolean query expression over hypergraph properties and invariants.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'compute_invariants',
    description:
      'Compute exact extremal combinatorial invariants (nu, tau, nu*=tau*, Konig, Property B, conformality, balancedness, GYO acyclicity, VC-dim, |Aut(H)|, Nerve Betti numbers) for a catalog ID or formal bitstring word.',
    parameters: {
      type: 'OBJECT',
      properties: {
        wordOrId: {
          type: 'STRING',
          description: 'Catalog ID (e.g. "e3-03") or canonical formal word (e.g. "110|011|101").',
        },
      },
      required: ['wordOrId'],
    },
  },
  {
    name: 'configure_audio',
    description:
      'Configure live Web Audio hypergraph synthesizer parameters including scale, BPM, rhythmic spacing mode (regular, exponential, lognormal, pareto, accelerando, ritardando, sine-rubato, bouncing-ball, lissajous), and Lissajous a:b ratio.',
    parameters: {
      type: 'OBJECT',
      properties: {
        spacingMode: { type: 'STRING' },
        scaleType: { type: 'STRING' },
        bpm: { type: 'NUMBER' },
        lissajousA: { type: 'NUMBER' },
        lissajousB: { type: 'NUMBER' },
        startPlaying: { type: 'BOOLEAN' },
      },
    },
  },
  {
    name: 'configure_random_mode',
    description:
      'Start or configure Random Hypergraphs Mode (sampling with replacement) with a discrete repeat-count distribution for N (fixed, uniform, poisson, geometric, binomial, zipf).',
    parameters: {
      type: 'OBJECT',
      properties: {
        enabled: { type: 'BOOLEAN' },
        distType: { type: 'STRING' },
        fixedN: { type: 'NUMBER' },
        pool: { type: 'STRING' },
      },
    },
  },
  {
    name: 'start_guided_tour',
    description:
      'Start an autonomous 4-stop Persona Guided 3D Tour ("hiring-manager", "data-engineer", "mathematician", or "creative-tech").',
    parameters: {
      type: 'OBJECT',
      properties: {
        personaId: { type: 'STRING' },
      },
      required: ['personaId'],
    },
  },
  {
    name: 'hunt_counterexample',
    description:
      'Launch the autonomous evolutionary Counterexample Hunter inside Conjectures Lab ("max-gap", "helly-unbalanced", "non-konig-4e", or "non-2-colorable").',
    parameters: {
      type: 'OBJECT',
      properties: {
        goalId: { type: 'STRING' },
      },
      required: ['goalId'],
    },
  },
  {
    name: 'steer_soundtrack',
    description:
      'Steer the live procedural 3D Synthesizer / DJ Deck with copyright-safe bounded Web Audio DSP & music-theory parameters (ambient or rhythmic mode, key/scale, BPM 55-160, groove, arpPattern, filterCutoffHz 180-5200, filterQ 0.5-8.5, 4-stem mix). Zero copyrighted audio waveforms.',
    parameters: {
      type: 'OBJECT',
      properties: {
        mode: { type: 'STRING', enum: [...DECK_MODES] },
        followScene: { type: 'BOOLEAN' },
        rootNote: { type: 'STRING', enum: [...ROOT_NOTES] },
        scale: { type: 'STRING', enum: [...SCALE_IDS] },
        bpm: { type: 'NUMBER' },
        groove: { type: 'STRING', enum: [...GROOVE_IDS] },
        arpPattern: { type: 'STRING', enum: [...ARP_PATTERN_IDS] },
        swing: { type: 'NUMBER' },
        filterCutoffHz: { type: 'NUMBER' },
        filterQ: { type: 'NUMBER' },
        shimmerWet: { type: 'NUMBER' },
        drive: { type: 'NUMBER' },
        stems: {
          type: 'OBJECT',
          properties: {
            sub: { type: 'NUMBER' },
            pad: { type: 'NUMBER' },
            groove: { type: 'NUMBER' },
            shimmer: { type: 'NUMBER' },
          },
        },
        label: { type: 'STRING' },
        moodSummary: { type: 'STRING' },
        openDeck: { type: 'BOOLEAN' },
      },
      required: ['mode', 'rootNote', 'scale', 'bpm', 'groove', 'filterCutoffHz'],
    },
  },
];

function nowMs() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export class NavigatorToolRuntime {
  constructor() {
    this.sceneManager = null;
    this.sceneRegistry = {};
    this.tourAgent = null;
    this.agentTraces = []; // Logged hyperedges & tool transparency traces for HistoryScene & HUD
    this.chatHistory = []; // Rolling client-side multi-turn window (last 6 messages)
    this.mode = 'live'; // 'live' | 'local' | 'gemini'
    this._agentApiUrlOverride = null;
    this._thinking = false;
    this._listening = false;
    this._lastResponseText = '';
    this._lastResponseAt = 0;
    this.activeQuiz = null;
    this.listeners = new Set();
  }

  getActiveContext() {
    if (typeof this.sceneManager?.getActiveAgentContext === 'function') {
      return this.sceneManager.getActiveAgentContext();
    }
    return {
      sceneName: this.sceneManager?.activeScene?.sceneName || 'Home',
      locale: getLocale(),
    };
  }

  getActiveQuiz() {
    return this.activeQuiz;
  }

  startQuiz({ domain = 'auto' } = {}) {
    const ctx = this.getActiveContext();
    this.activeQuiz = createTutorQuiz({ domain, activeContext: ctx });
    this._notify();
    return this.activeQuiz;
  }

  answerQuiz(choiceId) {
    if (!this.activeQuiz) return null;
    const outcome = gradeTutorQuizAnswer(this.activeQuiz, choiceId);
    this.activeQuiz = outcome.quiz;
    if (outcome.highlightAction?.name) {
      this.executeToolCall(outcome.highlightAction.name, outcome.highlightAction.args || {});
    }
    if (outcome.completedNow) {
      achievements.recordAgentTutorQuizCompleted?.();
    }
    this._notify();
    return outcome;
  }

  clearQuiz() {
    this.activeQuiz = null;
    this._notify();
  }

  bind({ sceneManager, sceneRegistry, tourAgent }) {
    this.sceneManager = sceneManager;
    this.sceneRegistry = sceneRegistry || {};
    this.tourAgent = tourAgent || null;
  }

  getStateSnapshot() {
    return {
      mode: this.mode,
      thinking: this._thinking,
      listening: this._listening,
      traces: this.agentTraces.slice(-12),
      historyLength: this.chatHistory.length,
      lastResponseText: this._lastResponseText,
      lastResponseAt: this._lastResponseAt,
    };
  }

  setListening(listening) {
    const next = Boolean(listening);
    if (next === this._listening) return;
    this._listening = next;
    this._notify();
  }

  _setThinking(thinking) {
    const next = Boolean(thinking);
    if (next === this._thinking) return;
    this._thinking = next;
    this._notify();
  }

  _recordResponseText(text) {
    const clean = String(text || '').trim();
    if (!clean) return;
    this._lastResponseText = clean;
    this._lastResponseAt = Date.now();
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _notify() {
    const snap = this.getStateSnapshot();
    for (const fn of this.listeners) {
      try {
        fn(snap);
      } catch {
        // ignore listener errors
      }
    }
  }

  setMode(mode) {
    this.mode = AGENT_MODES.includes(mode) ? mode : 'live';
    this._notify();
  }

  getAgentApiUrl() {
    if (this._agentApiUrlOverride !== null) {
      return String(this._agentApiUrlOverride || '').trim().replace(/\/+$/, '');
    }
    const envUrl =
      typeof import.meta !== 'undefined' && import.meta.env
        ? import.meta.env.VITE_AGENT_API_URL
        : '';
    return String(envUrl || '').trim().replace(/\/+$/, '');
  }

  setAgentApiUrlOverride(url) {
    this._agentApiUrlOverride = url === null ? null : String(url || '');
  }

  isLiveBackendConfigured() {
    return Boolean(this.getAgentApiUrl());
  }

  getChatHistory() {
    return this.chatHistory.slice();
  }

  clearChatHistory() {
    this.chatHistory = [];
    this._notify();
  }

  _pushChatTurn(userPrompt, modelAnswer) {
    const cleanUser = String(userPrompt || '').trim();
    const cleanModel = String(modelAnswer || '').trim();
    if (cleanUser) {
      this.chatHistory.push({ role: 'user', text: cleanUser.slice(0, 1200) });
    }
    if (cleanModel) {
      this.chatHistory.push({ role: 'model', text: cleanModel.slice(0, 1200) });
    }
    if (this.chatHistory.length > MAX_CHAT_HISTORY_MESSAGES) {
      this.chatHistory = this.chatHistory.slice(-MAX_CHAT_HISTORY_MESSAGES);
    }
  }

  getSessionGeminiKey() {
    try {
      return typeof window !== 'undefined'
        ? window.sessionStorage?.getItem(GEMINI_KEY_SESSION_STORAGE) || ''
        : '';
    } catch {
      return '';
    }
  }

  setSessionGeminiKey(key) {
    try {
      const clean = String(key || '').trim();
      if (typeof window === 'undefined') return;
      if (clean) window.sessionStorage?.setItem(GEMINI_KEY_SESSION_STORAGE, clean);
      else window.sessionStorage?.removeItem(GEMINI_KEY_SESSION_STORAGE);
    } catch {
      // ignore storage errors
    }
  }

  getAgentTraces() {
    return this.agentTraces.slice();
  }

  _recordTrace({
    goal,
    provider,
    tools = [],
    scenes = [],
    toolTraces = [],
    latencyMs = 0,
    fallback = false,
  }) {
    this.agentTraces.push({
      id: `trace-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      goal,
      provider,
      tools,
      scenes: [...new Set(scenes.filter(Boolean))],
      toolTraces: Array.isArray(toolTraces) ? toolTraces.slice() : [],
      latencyMs: Number.isFinite(latencyMs) ? Math.round(latencyMs) : 0,
      fallback: Boolean(fallback),
      timestamp: Date.now(),
    });
    if (this.agentTraces.length > 20) this.agentTraces.shift();
    this._notify();
  }

  /**
   * Executes a single deterministic tool call and returns a structured result object.
   */
  executeToolCall(name, args = {}) {
    const reg = this.sceneRegistry;
    const sm = this.sceneManager;

    if (name === 'navigate') {
      const normalized = normalizeCanonicalRouteInput(args.canonicalQuery);
      const target = normalized ? resolveInitialDeepLink(normalized, reg) : reg.Home;
      if (target && sm) {
        sm.navigateTo(target);
        return { ok: true, sceneName: target.sceneName, summary: `Navigated to ${target.sceneName}` };
      }
      return { ok: false, summary: `Could not resolve route '${String(args.canonicalQuery || '')}'` };
    }

    if (name === 'run_boolean_sieve') {
      const pg = reg.PropertyGallery;
      if (pg && sm) {
        pg.setBooleanQuery(args.query || '');
        sm.navigateTo(pg);
        return {
          ok: true,
          sceneName: 'PropertyGallery',
          matchCount: pg.currentGallery?.members?.length ?? 0,
          summary: `Boolean Sieve "${args.query}" matched ${pg.currentGallery?.members?.length ?? 0} hypergraphs.`,
        };
      }
      return { ok: false, summary: 'PropertyGallery unavailable' };
    }

    if (name === 'compute_invariants') {
      const token = String(args.wordOrId || '').trim();
      let hg = null;
      const mat = parseWordToMatrix(token);
      if (mat) {
        hg = createHypergraphRecord({ id: `inv-${token}`, name: token, matrix: mat, canonicalize: false });
      } else {
        hg = getHypergraphById(token);
      }
      const inv = getInvariantsForHypergraph(hg);
      return {
        ok: true,
        sceneName: sm?.activeScene?.sceneName || 'Home',
        invariants: {
          name: hg.name,
          word: hg.word,
          nu: inv.nu,
          tau: inv.tau,
          nuStar: inv.lp.nuStarLabel,
          isKonig: inv.isKonig,
          hasPropertyB: inv.weakColoring.hasPropertyB,
          isHelly: inv.helly.isHelly,
          isConformal: inv.conformality.isConformal,
          isBalanced: inv.balancedness.isBalanced,
          isAlphaAcyclic: inv.gyo.isAlphaAcyclic,
          vc: inv.vc.value,
          autOrder: inv.aut.order,
          betti: inv.nerve.betti,
        },
        summary: `${hg.name}: ν=${inv.nu}, τ=${inv.tau}, ν*=τ*=${inv.lp.nuStarLabel}, |Aut|=${inv.aut.order}, β=(${inv.nerve.betti.join(',')})`,
      };
    }

    if (name === 'configure_audio') {
      const { startPlaying, ...patch } = args;
      hypergraphAudio.setParams(patch);
      const hgScene = reg.Hypergraphs;
      if (hgScene) {
        hgScene.hud.soundDrawerOpen = true;
        if (startPlaying) {
          hypergraphAudio.start(hgScene.currentHypergraph.matrix, { fromGesture: true });
        }
        hgScene.hud._renderBody?.();
      }
      return {
        ok: true,
        sceneName: sm?.activeScene?.sceneName || 'Hypergraphs',
        summary: `Updated audio (${patch.spacingMode || 'canonical'}).`,
      };
    }

    if (name === 'configure_random_mode') {
      const hgScene = reg.Hypergraphs;
      if (hgScene && sm) {
        if (sm.activeScene !== hgScene) sm.navigateTo(hgScene);
        hgScene.hud.randomDrawerOpen = true;
        hgScene.updateRandomConfig(args);
        if (args.enabled && !hgScene.randomConfig.enabled) {
          hgScene.toggleRandomMode();
        } else if (args.enabled) {
          hgScene.resampleRandomHypergraph({ startAudio: true });
        }
        hgScene.hud._renderBody?.();
        return {
          ok: true,
          sceneName: 'Hypergraphs',
          summary: `Random Mode active (N ~ ${args.distType || hgScene.randomConfig.distType}).`,
        };
      }
      return { ok: false, summary: 'HypergraphScene unavailable' };
    }

    if (name === 'start_guided_tour') {
      if (this.tourAgent) {
        const res = this.tourAgent.startTour(args.personaId || 'hiring-manager');
        return { ok: true, sceneName: res?.firstScene || 'About', summary: `Started ${res?.label || 'guided tour'}.` };
      }
      return { ok: false, summary: 'TourAgent unavailable' };
    }

    if (name === 'hunt_counterexample') {
      if (this.tourAgent) {
        const res = this.tourAgent.startCounterexampleHunt(args.goalId || 'max-gap');
        return { ok: true, sceneName: 'Conjectures', summary: res?.summary || 'Counterexample hunt launched.' };
      }
      return { ok: false, summary: 'TourAgent unavailable' };
    }

    if (name === 'steer_soundtrack') {
      const normalizedArgs = { ...(args || {}) };
      if (!normalizedArgs.stems && (normalizedArgs.sub !== undefined || normalizedArgs.pad !== undefined || normalizedArgs.grooveStem !== undefined || normalizedArgs.shimmer !== undefined)) {
        normalizedArgs.stems = {
          sub: normalizedArgs.sub,
          pad: normalizedArgs.pad,
          groove: normalizedArgs.grooveStem,
          shimmer: normalizedArgs.shimmer,
        };
      }
      const { patch, warnings, clamped } = ambientSoundtrack.applyPatch(normalizedArgs, {
        source: 'agent',
        autoPlay: true,
        prompt: normalizedArgs.label || normalizedArgs.moodSummary || '',
      });
      if (normalizedArgs.openDeck !== false) {
        sm?.openHarmonicResonator?.(true);
      }
      achievements.recordSynthDeckPlayed?.();
      achievements.recordAiMusicSteered?.();
      return {
        ok: true,
        sceneName: sm?.activeScene?.sceneName || 'Home',
        patch,
        warnings,
        clamped,
        summary: `Steered 3D Synth Deck → ${patch.label} (${patch.mode}, ${patch.rootNote} ${patch.scale}, ${patch.bpm} BPM).`,
      };
    }

    if (name === 'explain_context') {
      const ctx = this.getActiveContext();
      const explanation = explainActiveContext(ctx);
      return {
        ok: true,
        sceneName: ctx.sceneName || 'Home',
        keepOpen: true,
        summary: explanation,
      };
    }

    if (name === 'set_aesthetic') {
      const id = String(args.aestheticId || '').trim();
      if (sm?.aestheticEngine?.setAesthetic) {
        sm.aestheticEngine.setAesthetic(id);
        return {
          ok: true,
          sceneName: sm.activeScene?.sceneName || 'Home',
          summary: `Switched visual aesthetic to ${id}.`,
        };
      }
      return { ok: false, summary: 'Aesthetic engine unavailable' };
    }

    if (name === 'set_spacetime') {
      const st = sm?.spacetime;
      if (!st) return { ok: false, summary: 'Spacetime controls unavailable' };
      const changes = [];
      if (Number.isFinite(Number(args.timeScale))) {
        st.setTimeScale?.(Number(args.timeScale));
        changes.push(`timeScale=${Number(args.timeScale)}`);
      }
      if (typeof args.mode === 'string' && args.mode) {
        st.setMode?.(args.mode);
        changes.push(`mode=${args.mode}`);
      }
      if (args.resetCamera) {
        st.resetCamera?.(true);
        changes.push('camera reset');
      }
      return {
        ok: true,
        sceneName: sm.activeScene?.sceneName || 'Home',
        summary: `Updated Spacetime (${changes.join(', ') || 'synced'}).`,
      };
    }

    if (name === 'set_locale') {
      const next = setLocale(args.locale || 'en');
      return {
        ok: true,
        sceneName: sm?.activeScene?.sceneName || 'Home',
        summary: `Switched site language to ${next}.`,
      };
    }

    if (name === 'open_structure') {
      const params = new URLSearchParams();
      if (args.structureId) params.set('type', String(args.structureId));
      if (args.presetId) params.set('preset', String(args.presetId));
      if (args.tab) params.set('tab', String(args.tab));
      const query = params.toString() ? `/structures?${params.toString()}` : '/structures';
      return this.executeToolCall('navigate', { canonicalQuery: query });
    }

    if (name === 'open_data_ai_topic') {
      const g = args.groupId ? encodeURIComponent(String(args.groupId)) : '';
      const tp = args.topicId ? encodeURIComponent(String(args.topicId)) : '';
      let path = '/data-ai';
      if (g && tp) path = `/data-ai/${g}/${tp}`;
      else if (g) path = `/data-ai/${g}`;
      const p = new URLSearchParams();
      if (args.tier) p.set('tier', String(args.tier));
      if (args.viewMode === 'arch') p.set('mode', 'arch');
      if (args.tab) p.set('tab', String(args.tab));
      if (Number.isFinite(Number(args.stepIndex))) p.set('step', String(Number(args.stepIndex) + 1));
      const canonicalQuery = p.toString() ? `${path}?${p.toString()}` : path;
      return this.executeToolCall('navigate', { canonicalQuery });
    }

    if (name === 'jump_about_stop') {
      const stopId = encodeURIComponent(String(args.stopId || 'seattle'));
      return this.executeToolCall('navigate', { canonicalQuery: `?scene=about&stop=${stopId}` });
    }

    if (name === 'open_achievements') {
      const p = new URLSearchParams();
      if (args.category) p.set('category', String(args.category));
      if (args.achievementId) p.set('id', String(args.achievementId));
      const canonicalQuery = p.toString() ? `/achievements?${p.toString()}` : '/achievements';
      return this.executeToolCall('navigate', { canonicalQuery });
    }

    if (name === 'start_tutor_quiz') {
      const quiz = this.startQuiz({ domain: args.domain || 'auto' });
      return {
        ok: true,
        sceneName: sm?.activeScene?.sceneName || 'Home',
        keepOpen: true,
        quiz,
        summary: `Launched ${quiz.title} (3 live 3D-reactive questions).`,
      };
    }

    return { ok: false, summary: `Unknown tool: ${name}` };
  }

  /**
   * Runs a list of tool calls as one atomic agentic action and records the hypergraph trace.
   */
  runPlan(plan, { goal = '', provider = 'local', extraTraces = [], fallback = false, latencyMs } = {}) {
    const started = nowMs();
    const toolCalls = plan?.toolCalls || [];
    const results = [];
    const scenes = [];
    const tools = [];
    const clientTraces = [];

    for (const tc of toolCalls) {
      const t0 = nowMs();
      const r = this.executeToolCall(tc.name, tc.args || {});
      const dt = Math.max(0, Math.round(nowMs() - t0));
      results.push({ tool: tc.name, ...r });
      tools.push(tc.name);
      if (r.sceneName) scenes.push(r.sceneName);
      clientTraces.push({
        tool: tc.name,
        kind: 'client',
        ok: Boolean(r.ok),
        args: tc.args || {},
        sql: null,
        row_count: null,
        bytes_billed: null,
        latency_ms: dt,
        summary: r.summary || '',
      });
    }

    const totalMs = Number.isFinite(latencyMs) ? latencyMs : Math.round(nowMs() - started);
    const mergedTraces = [...extraTraces, ...clientTraces];
    const allToolNames = [...new Set([...mergedTraces.map((t) => t.tool), ...tools])];

    this._recordTrace({
      goal: goal || plan?.title || 'Navigation action',
      provider,
      tools: allToolNames,
      scenes,
      toolTraces: mergedTraces,
      latencyMs: totalMs,
      fallback,
    });
    achievements.recordAgenticNavigation?.();
    return results;
  }

  /**
   * Executes a free-text prompt via Cloud Run Live Agent, LocalSymbolicAgent, or Gemini BYOK.
   */
  async runPrompt(promptText) {
    const trimmed = String(promptText || '').trim();
    if (!trimmed) return { ok: false, message: 'Enter a prompt or command.', toolTraces: [], results: [] };

    this._setThinking(true);
    try {
      let res;
      if (this.mode === 'live') {
        res = await this._runCloudRunAgent(trimmed);
      } else if (this.mode === 'gemini') {
        const apiKey = this.getSessionGeminiKey();
        if (!apiKey) {
          res = {
            ok: false,
            provider: 'gemini',
            message: 'Paste a session Gemini API key above, or switch to Live Agent / Local Symbolic mode.',
            toolTraces: [],
            results: [],
          };
        } else {
          res = await this._runGeminiBYOK(trimmed, apiKey);
        }
      } else {
        res = this._runLocalSymbolic(trimmed, { fallback: false });
      }

      if (res?.answer || res?.message) {
        this._recordResponseText(res.answer || res.message);
      }
      return res;
    } finally {
      this._thinking = false;
      this._notify();
    }
  }

  _runLocalSymbolic(trimmed, { fallback = false, fallbackReason = '' } = {}) {
    const started = nowMs();
    const activeCtx = this.getActiveContext();
    const plans = compileNaturalLanguagePrompt(trimmed, activeCtx);
    if (plans.length === 0) {
      return {
        ok: false,
        provider: 'local',
        fallback,
        fallbackReason,
        message: fallback
          ? `${fallbackReason}. No local symbolic match—try a scene name, Boolean query, or switch to Gemini BYOK.`
          : 'No exact local match—try a scene name, Boolean query (e.g. "NOT Helly AND |Aut(H)| >= 6"), "Lissajous 5:4", or "start math tour".',
        toolTraces: [],
        results: [],
        navigated: false,
        keepOpen: true,
      };
    }

    const top = plans[0];
    const results = this.runPlan(top, {
      goal: trimmed,
      provider: fallback ? 'local-fallback' : 'local',
      fallback,
    });
    const latestTrace = this.agentTraces[this.agentTraces.length - 1];
    const wantsKeepOpen = results.some((r) => r.keepOpen);
    const navigated =
      !wantsKeepOpen &&
      results.some((r) => r.ok && r.tool !== 'compute_invariants' && r.tool !== 'explain_context' && r.tool !== 'start_tutor_quiz');
    const summary = results.map((r) => r.summary).join(' · ') || top.title;

    return {
      ok: true,
      provider: 'local',
      fallback,
      fallbackReason,
      answer: results.some((r) => r.tool === 'explain_context') ? summary : '',
      message: summary,
      toolTraces: latestTrace?.toolTraces || [],
      results,
      latencyMs: Math.round(nowMs() - started),
      navigated,
      keepOpen: wantsKeepOpen || !navigated,
    };
  }

  async _runCloudRunAgent(promptText) {
    const apiUrl = this.getAgentApiUrl();
    if (!apiUrl) {
      return this._runLocalSymbolic(promptText, {
        fallback: true,
        fallbackReason: 'Live Cloud Run endpoint not configured (local/offline mode)',
      });
    }

    const started = nowMs();
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller
      ? setTimeout(() => controller.abort(), AGENT_FETCH_TIMEOUT_MS)
      : null;

    try {
      const activeCtx = this.getActiveContext();
      const baseBody = {
        prompt: promptText,
        history: this.chatHistory.slice(-MAX_CHAT_HISTORY_MESSAGES),
        current_scene: this.sceneManager?.activeScene?.sceneName || null,
        locale: getLocale(),
      };
      let resp = await fetch(`${apiUrl}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller?.signal,
        body: JSON.stringify({ ...baseBody, active_context: activeCtx }),
      });

      // Rollout safety: if live Cloud Run Agent hasn't been redeployed with active_context yet (422), retry cleanly without it
      if (resp.status === 422) {
        resp = await fetch(`${apiUrl}/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller?.signal,
          body: JSON.stringify(baseBody),
        });
      }

      if (timeoutId) clearTimeout(timeoutId);

      if (resp.status === 429) {
        return {
          ok: false,
          provider: 'live',
          rateLimited: true,
          message: 'Cloud Run rate limit reached (15 requests/min per IP). Wait a moment or switch to Local Symbolic.',
          toolTraces: [],
          results: [],
          navigated: false,
          keepOpen: true,
        };
      }

      if (resp.status >= 500) {
        return this._runLocalSymbolic(promptText, {
          fallback: true,
          fallbackReason: `Cloud Run agent unavailable (HTTP ${resp.status})`,
        });
      }

      if (!resp.ok) {
        const errBody = await resp.text();
        return {
          ok: false,
          provider: 'live',
          message: `Agent HTTP ${resp.status}: ${errBody.slice(0, 140)}`,
          toolTraces: [],
          results: [],
          navigated: false,
          keepOpen: true,
        };
      }

      const data = await resp.json();
      const serverTraces = Array.isArray(data.tool_traces)
        ? data.tool_traces.filter((t) => t.kind !== 'client')
        : [];
      const clientActions = Array.isArray(data.client_actions) ? data.client_actions : [];
      const answer = String(data.answer || '').trim();
      const totalLatency = Number.isFinite(data.latency_ms)
        ? data.latency_ms
        : Math.round(nowMs() - started);

      let results = [];
      let mergedTraces = serverTraces.slice();
      if (clientActions.length > 0) {
        results = this.runPlan(
          { title: promptText, toolCalls: clientActions },
          {
            goal: promptText,
            provider: 'live',
            extraTraces: serverTraces,
            latencyMs: totalLatency,
          }
        );
        const latest = this.agentTraces[this.agentTraces.length - 1];
        mergedTraces = latest?.toolTraces || mergedTraces;
      } else {
        this._recordTrace({
          goal: promptText,
          provider: 'live',
          tools: serverTraces.map((t) => t.tool),
          scenes: this.sceneManager?.activeScene?.sceneName
            ? [this.sceneManager.activeScene.sceneName]
            : [],
          toolTraces: serverTraces,
          latencyMs: totalLatency,
          fallback: false,
        });
        achievements.recordAgenticNavigation?.();
      }

      this._pushChatTurn(promptText, answer || results.map((r) => r.summary).join(' · '));

      const navigated = results.some((r) => r.ok && r.tool !== 'compute_invariants');
      const isPureNavigation =
        serverTraces.length === 0 &&
        navigated &&
        (!answer || answer.startsWith('Executing 3D navigation intent:'));
      const summary =
        answer || results.map((r) => r.summary).filter(Boolean).join(' — ') || 'Live Agent completed.';

      return {
        ok: true,
        provider: 'live',
        model: data.model || GEMINI_MODEL_DEFAULT,
        answer,
        message: summary,
        toolTraces: mergedTraces,
        results,
        latencyMs: totalLatency,
        navigated,
        keepOpen: !isPureNavigation,
      };
    } catch (err) {
      if (timeoutId) clearTimeout(timeoutId);
      const reason =
        err?.name === 'AbortError'
          ? 'Cloud Run agent request timed out'
          : 'Cloud Run agent unreachable (offline/local fallback)';
      return this._runLocalSymbolic(promptText, {
        fallback: true,
        fallbackReason: reason,
      });
    }
  }

  async _runGeminiBYOK(promptText, apiKey) {
    const started = nowMs();
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL_DEFAULT}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const localeMeta = i18n.getMeta();
    const localeDirective =
      localeMeta.code !== 'en'
        ? ` Respond concisely in ${localeMeta.nativeName} (${localeMeta.code}) while preserving canonical mathematical symbols (ν, τ, Kőnig, Helly, T₀) and exact tool names.`
        : '';
    const systemText =
      'You are the 3D Hypergraph Portfolio Navigator for Jordan Bunger (jordanbunger.info). Use the provided tools to pilot the 3D scenes, run Boolean sieves, compute exact invariants, configure Lissajous/Random audio, start Persona Tours, or launch the Counterexample Hunter. Always prefer invoking 1-2 grounded tools over long text replies.' +
      localeDirective;

    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemText }] },
          contents: [{ role: 'user', parts: [{ text: promptText }] }],
          tools: [{ functionDeclarations: NAVIGATOR_TOOL_DECLARATIONS }],
        }),
      });

      if (!resp.ok) {
        const errBody = await resp.text();
        return {
          ok: false,
          provider: 'gemini',
          message: `Gemini API HTTP ${resp.status}: ${errBody.slice(0, 140)}`,
          toolTraces: [],
          results: [],
          navigated: false,
          keepOpen: true,
        };
      }

      const data = await resp.json();
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const calls = [];
      const textParts = [];

      for (const part of parts) {
        if (part.functionCall?.name) {
          calls.push({ name: part.functionCall.name, args: part.functionCall.args || {} });
        } else if (part.text) {
          textParts.push(part.text);
        }
      }

      const totalLatency = Math.round(nowMs() - started);
      let results = [];
      let toolTraces = [];
      if (calls.length > 0) {
        results = this.runPlan(
          { title: promptText, toolCalls: calls },
          { goal: promptText, provider: 'gemini', latencyMs: totalLatency }
        );
        toolTraces = this.agentTraces[this.agentTraces.length - 1]?.toolTraces || [];
      }

      const answer = textParts.join('\n\n').trim();
      const summary = [
        ...results.map((r) => r.summary),
        ...textParts,
      ]
        .filter(Boolean)
        .join(' — ');
      const navigated = results.some((r) => r.ok && r.tool !== 'compute_invariants');

      return {
        ok: true,
        provider: 'gemini',
        model: GEMINI_MODEL_DEFAULT,
        answer,
        message: summary || 'Gemini completed with no tool call.',
        toolTraces,
        results,
        latencyMs: totalLatency,
        navigated,
        keepOpen: Boolean(answer) || !navigated,
      };
    } catch (err) {
      return {
        ok: false,
        provider: 'gemini',
        message: `Network / Gemini error: ${err.message}`,
        toolTraces: [],
        results: [],
        navigated: false,
        keepOpen: true,
      };
    }
  }

  /**
   * P7.2 Copyright-Safe Natural-Language Soundtrack Steering.
   * Emits ONLY validated Web Audio DSP & music-theory parameter patches
   * via Cloud Run `/music-patch`, BYOK Gemini JSON schema, or instant local fallback.
   */
  async steerSoundtrack(promptText, { autoPlay = true } = {}) {
    const trimmed = String(promptText || '').trim();
    if (!trimmed) {
      return { ok: false, provider: 'local', message: 'Enter a mood or style prompt.' };
    }

    const started = nowMs();
    const currentPatch = ambientSoundtrack.getState().patch;
    this._setThinking(true);

    const finalize = ({ rawPatch, provider, fallback = false, warnings = [], clamped = false }) => {
      const applied = ambientSoundtrack.applyPatch(rawPatch, {
        source: provider,
        autoPlay,
        prompt: trimmed,
      });
      const mergedWarnings = [...new Set([...(warnings || []), ...(applied.warnings || [])])];
      const wasClamped = Boolean(clamped || applied.clamped);
      const totalMs = Math.round(nowMs() - started);
      const summary = `${applied.patch.label} (${applied.patch.mode}, ${applied.patch.rootNote} ${applied.patch.scale}, ${applied.patch.bpm} BPM)`;

      this._recordTrace({
        goal: trimmed,
        provider: fallback ? 'local-fallback' : provider,
        tools: ['steer_soundtrack'],
        scenes: this.sceneManager?.activeScene?.sceneName
          ? [this.sceneManager.activeScene.sceneName]
          : [],
        toolTraces: [
          {
            tool: 'steer_soundtrack',
            kind: provider === 'live' ? 'server' : 'client',
            ok: true,
            args: applied.patch,
            sql: null,
            row_count: null,
            bytes_billed: null,
            latency_ms: totalMs,
            summary: `DSP patch: ${summary}`,
          },
        ],
        latencyMs: totalMs,
        fallback,
      });
      this._recordResponseText(`Steered 3D Synth Deck to ${summary}. ${applied.patch.moodSummary || ''}`.trim());
      achievements.recordSynthDeckPlayed?.();
      achievements.recordAiMusicSteered?.();

      return {
        ok: true,
        provider,
        fallback,
        patch: applied.patch,
        warnings: mergedWarnings,
        clamped: wasClamped,
        latencyMs: totalMs,
        message: summary,
      };
    };

    try {
      if (this.mode === 'live') {
        const apiUrl = this.getAgentApiUrl();
        if (apiUrl) {
          const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
          const timeoutId = controller
            ? setTimeout(() => controller.abort(), AGENT_FETCH_TIMEOUT_MS)
            : null;
          try {
            const resp = await fetch(`${apiUrl}/music-patch`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller?.signal,
              body: JSON.stringify({
                prompt: trimmed,
                current_patch: currentPatch,
                locale: getLocale(),
              }),
            });
            if (timeoutId) clearTimeout(timeoutId);
            if (resp.ok) {
              const data = await resp.json();
              if (data?.patch && typeof data.patch === 'object') {
                return finalize({
                  rawPatch: data.patch,
                  provider: 'live',
                  warnings: data.warnings || [],
                  clamped: Boolean(data.clamped),
                });
              }
            }
          } catch {
            if (timeoutId) clearTimeout(timeoutId);
            // Fall through cleanly to local deterministic DSP patch compiler
          }
        }
        const local = ambientSoundtrack.applyLocalPrompt(trimmed, { autoPlay });
        return finalize({
          rawPatch: local.patch,
          provider: 'local',
          fallback: true,
          warnings: local.warnings,
          clamped: local.clamped,
        });
      }

      if (this.mode === 'gemini') {
        const apiKey = this.getSessionGeminiKey();
        if (apiKey) {
          try {
            const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL_DEFAULT}:generateContent?key=${encodeURIComponent(apiKey)}`;
            const resp = await fetch(endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                systemInstruction: {
                  parts: [
                    {
                      text: 'Output ONLY a valid JSON Web Audio DSP synthesizer patch object with keys: mode (ambient|rhythmic), followScene (boolean), rootNote (C..B), scale (ionian|dorian|phrygian|lydian|mixolydian|aeolian|pentatonic|harmonic), bpm (55..160), groove (none|pulse|four-on-floor|breakbeat|euclidean|arp-drive|halftime), arpPattern (off|up|down|updown|orbital|chord-stab), swing (0..0.45), filterCutoffHz (180..5200), filterQ (0.5..8.5), shimmerWet (0..0.45), drive (0..0.35), stems ({sub,pad,groove,shimmer} in 0..1), label (<=48 chars), moodSummary (<=140 chars). Zero copyrighted audio or lyrics.',
                    },
                  ],
                },
                contents: [{ role: 'user', parts: [{ text: trimmed }] }],
                generationConfig: {
                  temperature: 0.35,
                  maxOutputTokens: 380,
                  responseMimeType: 'application/json',
                },
              }),
            });
            if (resp.ok) {
              const data = await resp.json();
              const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
              const parsed = JSON.parse(text.replace(/^```json\s*/i, '').replace(/```$/, '').trim());
              const validated = validateSoundtrackPatch(parsed, currentPatch);
              return finalize({
                rawPatch: validated.patch,
                provider: 'gemini',
                warnings: validated.warnings,
                clamped: validated.clamped,
              });
            }
          } catch {
            // Fall through cleanly to local deterministic DSP patch compiler
          }
        }
      }

      const local = ambientSoundtrack.applyLocalPrompt(trimmed, { autoPlay });
      return finalize({
        rawPatch: local.patch,
        provider: 'local',
        fallback: this.mode !== 'local',
        warnings: local.warnings,
        clamped: local.clamped,
      });
    } finally {
      this._thinking = false;
      this._notify();
    }
  }
}

export const navigatorTools = new NavigatorToolRuntime();
