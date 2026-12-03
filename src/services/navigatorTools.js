/**
 * Deterministic Agentic Tool-Calling Boundary & Dual Provider Registry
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
 * Supports switching seamlessly between two Agent Providers for experimentation:
 *   1. 'local'  — Zero-API, sub-millisecond LocalSymbolicAgent (nlNavigator.js)
 *   2. 'gemini' — Optional session-only BYOK Gemini API tool-calling agent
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
  parseWordToMatrix,
  resolveInitialDeepLink,
} from './deepLinkRouter.js';
import { hypergraphAudio } from '../audio/hypergraphAudio.js';
import { achievements } from './achievements.js';

const GEMINI_KEY_SESSION_STORAGE = 'portfolio_gemini_byok_session_v1';
const GEMINI_MODEL_DEFAULT = 'gemini-2.5-flash';

/**
 * Standard JSON-Schema tool declarations shared by LocalSymbolicAgent and Gemini API.
 */
export const NAVIGATOR_TOOL_DECLARATIONS = [
  {
    name: 'navigate',
    description:
      'Navigate the 3D portfolio directly to any scene, hypergraph, 3D witness, conjecture, or visual proof using a 1:1 canonical URL query string (e.g. "?scene=visitors", "?scene=hypergraphs&id=e3-03&witness=tau", "?scene=proofs&proof=berge-gilmore&step=1", "?scene=conjectures&conjecture=frankl&preset=bench-fano", "?gallery=non-helly&overlay=tertiary").',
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
];

export class NavigatorToolRuntime {
  constructor() {
    this.sceneManager = null;
    this.sceneRegistry = {};
    this.tourAgent = null;
    this.agentTraces = []; // Logged hyperedges of agentic actions for HistoryScene
    this.mode = 'local'; // 'local' | 'gemini'
    this.listeners = new Set();
  }

  bind({ sceneManager, sceneRegistry, tourAgent }) {
    this.sceneManager = sceneManager;
    this.sceneRegistry = sceneRegistry || {};
    this.tourAgent = tourAgent || null;
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _notify() {
    for (const fn of this.listeners) {
      try {
        fn({ mode: this.mode, traces: this.agentTraces.slice(-12) });
      } catch {
        // ignore
      }
    }
  }

  setMode(mode) {
    this.mode = mode === 'gemini' ? 'gemini' : 'local';
    this._notify();
  }

  getSessionGeminiKey() {
    try {
      return window.sessionStorage?.getItem(GEMINI_KEY_SESSION_STORAGE) || '';
    } catch {
      return '';
    }
  }

  setSessionGeminiKey(key) {
    try {
      const clean = String(key || '').trim();
      if (clean) window.sessionStorage?.setItem(GEMINI_KEY_SESSION_STORAGE, clean);
      else window.sessionStorage?.removeItem(GEMINI_KEY_SESSION_STORAGE);
    } catch {
      // ignore storage errors
    }
  }

  getAgentTraces() {
    return this.agentTraces.slice();
  }

  _recordTrace({ goal, provider, tools, scenes }) {
    this.agentTraces.push({
      id: `trace-${Date.now()}`,
      goal,
      provider,
      tools,
      scenes: [...new Set(scenes.filter(Boolean))],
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
      const q = String(args.canonicalQuery || '');
      const target = q
        ? resolveInitialDeepLink(q.startsWith('?') ? q : `?${q}`, reg)
        : reg.Home;
      if (target && sm) {
        sm.navigateTo(target);
        return { ok: true, sceneName: target.sceneName, summary: `Navigated to ${target.sceneName}` };
      }
      return { ok: false, summary: `Could not resolve route '${q}'` };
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

    return { ok: false, summary: `Unknown tool: ${name}` };
  }

  /**
   * Runs a list of tool calls as one atomic agentic action and records the hypergraph trace.
   */
  runPlan(plan, { goal = '', provider = 'local' } = {}) {
    const toolCalls = plan?.toolCalls || [];
    const results = [];
    const scenes = [];
    const tools = [];

    for (const tc of toolCalls) {
      const r = this.executeToolCall(tc.name, tc.args || {});
      results.push({ tool: tc.name, ...r });
      tools.push(tc.name);
      if (r.sceneName) scenes.push(r.sceneName);
    }

    this._recordTrace({
      goal: goal || plan?.title || 'Navigation action',
      provider,
      tools,
      scenes,
    });
    achievements.recordAgenticNavigation?.();
    return results;
  }

  /**
   * Executes a free-text prompt via either LocalSymbolicAgent or optional Gemini BYOK API.
   */
  async runPrompt(promptText) {
    const trimmed = String(promptText || '').trim();
    if (!trimmed) return { ok: false, message: 'Enter a prompt or command.' };

    if (this.mode === 'gemini') {
      const apiKey = this.getSessionGeminiKey();
      if (!apiKey) {
        return {
          ok: false,
          message: 'Paste a session Gemini API key above, or switch back to Local Symbolic mode.',
        };
      }
      return this._runGeminiBYOK(trimmed, apiKey);
    }

    // LocalSymbolicAgent (zero-API, deterministic)
    const plans = compileNaturalLanguagePrompt(trimmed);
    if (plans.length === 0) {
      return {
        ok: false,
        message: 'No exact local match—try a scene name, Boolean query (e.g. "NOT Helly AND |Aut(H)| >= 6"), "Lissajous 5:4", or "start math tour".',
      };
    }
    const top = plans[0];
    const results = this.runPlan(top, { goal: trimmed, provider: 'local' });
    return {
      ok: true,
      provider: 'local',
      message: results.map((r) => r.summary).join(' · ') || top.title,
      results,
    };
  }

  async _runGeminiBYOK(promptText, apiKey) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL_DEFAULT}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const systemText =
      'You are the 3D Hypergraph Portfolio Navigator for Jordan Bunger (jordanbunger.info). Use the provided tools to pilot the 3D scenes, run Boolean sieves, compute exact invariants, configure Lissajous/Random audio, start Persona Tours, or launch the Counterexample Hunter. Always prefer invoking 1-2 grounded tools over long text replies.';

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

      let results = [];
      if (calls.length > 0) {
        results = this.runPlan({ title: promptText, toolCalls: calls }, { goal: promptText, provider: 'gemini' });
      }

      const summary = [
        ...results.map((r) => r.summary),
        ...textParts,
      ]
        .filter(Boolean)
        .join(' — ');

      return {
        ok: true,
        provider: 'gemini',
        message: summary || 'Gemini completed with no tool call.',
        results,
      };
    } catch (err) {
      return {
        ok: false,
        provider: 'gemini',
        message: `Network / Gemini error: ${err.message}`,
      };
    }
  }
}

export const navigatorTools = new NavigatorToolRuntime();
