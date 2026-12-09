/**
 * Pure-JS 3D-Reactive Interactive Tutor & Quiz Engine (P10.5)
 *
 * Powers contextual 3-question interactive quizzes launched from:
 *  - ⌘K CommandNavigatorHUD ("quiz me", `start_tutor_quiz` tool)
 *  - Compact "Quiz Me" quick-action chips inside DataAITopicHUD & HypergraphHUD
 *
 * Emits optional live 3D scene reactions (`highlightAction`) when revealing answers
 * (e.g., illuminating ν / τ / Helly / Aut 3D witnesses in HypergraphScene or
 * switching Trace ↔ Architecture view / stepping frames in DataAITopicScene).
 */

import { getHypergraphById } from './hypergraphs.js';
import { getInvariantsForHypergraph } from './hypergraphInvariants.js';
import { DATA_AI_GROUPS, getDataAIGroupById, getDataAITopicById } from '../data/dataAI/manifest.js';

function buildHypergraphQuiz(activeContext = {}) {
  const hgId = activeContext?.hypergraph?.id || 'e3-03';
  const hg = getHypergraphById(hgId) || getHypergraphById('e3-03');
  const inv = getInvariantsForHypergraph(hg);
  const name = hg?.name || 'Non-Helly Triangle';
  const nu = inv.matchingNumber?.value ?? 1;
  const tau = inv.transversalNumber?.value ?? 2;
  const isKonig = Boolean(inv.isKonig);
  const isHelly = Boolean(inv.helly?.isHelly);
  const autOrder = inv.automorphismGroup?.order ?? 1;

  const questions = [
    {
      id: 'hg-q1',
      prompt: `For ${name} (|V|=${hg.numVertices}, |E|=${hg.numEdges}), does Kőnig duality ν(H) = τ(H) hold?`,
      choices: [
        { id: 'yes', label: `Yes — ν = τ = ${nu} (zero integrality gap)` },
        { id: 'no', label: `No — strict gap ν=${nu} < τ=${tau}` },
        { id: 'undef', label: 'Undefined because hypergraphs have no matching number' },
      ],
      correctId: isKonig ? 'yes' : 'no',
      explanation: isKonig
        ? `Exact match! ν(H) = ${nu} equals the minimum hitting set τ(H) = ${tau}. Highlighting the τ witness in 3D.`
        : `Correct! Here ν(H) = ${nu} while τ(H) = ${tau}, creating a strict integrality gap (τ/ν = ${(tau / Math.max(nu, 1)).toFixed(2)}). Illuminating the gold τ hitting-set witness in 3D.`,
      highlightAction: {
        name: 'navigate',
        args: { canonicalQuery: `?scene=hypergraphs&id=${hg.id}&witness=tau` },
      },
    },
    {
      id: 'hg-q2',
      prompt: `Does ${name} satisfy the Helly property (every pairwise-intersecting subfamily shares a common vertex)?`,
      choices: [
        { id: 'helly', label: 'Yes — every pairwise-overlapping subfamily has a non-empty common intersection' },
        { id: 'non-helly', label: 'No — a pairwise-overlapping subfamily leaves a hollow core (Non-Helly)' },
        { id: 'only-dual', label: 'Only when |E| <= 2' },
      ],
      correctId: isHelly ? 'helly' : 'non-helly',
      explanation: isHelly
        ? `Spot on! ${name} is Helly (equivalently by Berge–Gilmore duality, its dual H* is conformal).`
        : `Exactly right! ${name} is a Non-Helly witness — pairwise intersections exist, yet the triple intersection is empty.`,
      highlightAction: {
        name: 'navigate',
        args: { canonicalQuery: `?scene=hypergraphs&id=${hg.id}&witness=${isHelly ? 'nu' : 'helly'}` },
      },
    },
    {
      id: 'hg-q3',
      prompt: `What is the exact automorphism symmetry group order |Aut(H)| of ${name}?`,
      choices: [
        { id: 'exact', label: `|Aut(H)| = ${autOrder}` },
        { id: 'alt1', label: `|Aut(H)| = ${autOrder === 1 ? 2 : autOrder + 2}` },
        { id: 'alt2', label: `|Aut(H)| = ${autOrder === 6 ? 12 : Math.max(1, autOrder * 2 + 1)}` },
      ],
      correctId: 'exact',
      explanation: `Verified via exact combinatorial solver: |Aut(H)| = ${autOrder}. Illuminating vertex symmetry orbits in 3D!`,
      highlightAction: {
        name: 'navigate',
        args: { canonicalQuery: `?scene=hypergraphs&id=${hg.id}&witness=aut` },
      },
    },
  ];

  return {
    id: `quiz-hg-${hg.id}`,
    domain: 'hypergraphs',
    title: `3D Hypergraph Tutor Quiz · ${name}`,
    subtitle: 'Answers dynamically illuminate live 3D extremal witnesses.',
    questions,
    currentIndex: 0,
    score: 0,
    answers: [],
    finished: false,
  };
}

function buildDataAIQuiz(activeContext = {}) {
  const groupId = activeContext?.dataAI?.groupId || 'sql-query-internals';
  const topicId = activeContext?.dataAI?.topicId || 'joins-execution-plans';
  const group = getDataAIGroupById(groupId) || DATA_AI_GROUPS[0];
  const topic = getDataAITopicById(topicId) || group?.topics?.[0];
  const topicTitle = topic?.fallbackTitle || topic?.title || 'SQL Joins & Execution Plans';
  const groupTitle = group?.fallbackTitle || group?.title || 'Data & AI Engineering';
  const runtimeLabel = topic?.sandboxRuntime === 'duckdb' ? 'DuckDB-WASM SQL' : 'Pyodide Python';

  const questions = [
    {
      id: 'dai-q1',
      prompt: `In ${topicTitle} (${groupTitle}), what is the primary engineering tradeoff senior engineers optimize first?`,
      choices: [
        { id: 'a', label: 'Balancing memory/compute bottlenecks, tail latency, and correctness under scale' },
        { id: 'b', label: 'Always maximizing batch size to infinity regardless of memory or SLA bounds' },
        { id: 'c', label: 'Disabling observability and schema validation to save CPU cycles' },
      ],
      correctId: 'a',
      explanation: `Exactly! ${topicTitle} centers on bounding memory/IO/latency tradeoffs while preserving correctness invariants. Stepping the 3D execution trace forward!`,
      highlightAction: {
        name: 'open_data_ai_topic',
        args: { groupId: group.id, topicId: topic.id, viewMode: 'trace', stepIndex: 1 },
      },
    },
    {
      id: 'dai-q2',
      prompt: `How does switching from 3D Execution Trace to the 3D System Architecture Blueprint view help debug ${topicTitle}?`,
      choices: [
        { id: 'a', label: 'It reveals upstream/downstream component boundaries, backpressure points & failure domains' },
        { id: 'b', label: 'It removes all network and storage boundaries so everything runs in one thread' },
        { id: 'c', label: 'It replaces deterministic simulation with random guesses' },
      ],
      correctId: 'a',
      explanation: `Right! The 3D Architecture Blueprint maps where state, caches, queues, and guardrails sit in production. Switching to Architecture Blueprint view now!`,
      highlightAction: {
        name: 'open_data_ai_topic',
        args: { groupId: group.id, topicId: topic.id, viewMode: 'arch' },
      },
    },
    {
      id: 'dai-q3',
      prompt: `Which zero-backend in-browser runtime can you trigger inside this lab's Run tab to execute live ${topicTitle} code?`,
      choices: [
        { id: 'a', label: `${runtimeLabel} (lazy-loaded strictly on opt-in click with 0 initial bundle bytes)` },
        { id: 'b', label: 'Requires provisioning a dedicated 8-GPU Kubernetes cluster first' },
        { id: 'c', label: 'Only static screenshots — code cannot be executed in this lab' },
      ],
      correctId: 'a',
      explanation: `Spot on! Every single one of the 84 Data & AI labs runs live in-browser via opt-in ${runtimeLabel} with zero initial WASM bloat.`,
      highlightAction: {
        name: 'open_data_ai_topic',
        args: { groupId: group.id, topicId: topic.id, tab: 'sandbox' },
      },
    },
  ];

  return {
    id: `quiz-dai-${topic?.id || 'general'}`,
    domain: 'data-ai',
    title: `3D Data & AI Tutor Quiz · ${topicTitle}`,
    subtitle: 'Answers live-drive the 3D Trace, Architecture Blueprint & Sandbox views.',
    questions,
    currentIndex: 0,
    score: 0,
    answers: [],
    finished: false,
  };
}

function buildPortfolioSystemsQuiz() {
  return {
    id: 'quiz-portfolio-systems',
    domain: 'systems',
    title: '3D Portfolio Systems & Architecture Quiz',
    subtitle: 'Tests your mastery of the live Kafka pipeline, 25 Structures hubs & AI Agent guardrails.',
    questions: [
      {
        id: 'sys-q1',
        prompt: 'How does the live Visitors clickstream pipeline stay at $0/month idle while preserving per-session Kafka ordering?',
        choices: [
          { id: 'a', label: 'Scale-to-zero Cloud Run Producer + Scheduler-triggered Consumer Job with session_id partition keys' },
          { id: 'b', label: 'Always-on 24/7 Spark cluster polling Firestore every millisecond' },
          { id: 'c', label: 'Writing raw browser emails directly to BigQuery from the frontend' },
        ],
        correctId: 'a',
        explanation: 'Correct! Session-keyed Confluent Kafka partitions + scale-to-zero Cloud Run Service/Job + dual Firestore/BigQuery sinks keep idle cost at $0/mo.',
        highlightAction: { name: 'navigate', args: { canonicalQuery: '?scene=visitors&arch=1' } },
      },
      {
        id: 'sys-q2',
        prompt: 'How does the Cloud Run Portfolio Agent enforce read-only safety on BigQuery Text-to-SQL queries?',
        choices: [
          { id: 'a', label: 'sqlglot BigQuery AST validation (single SELECT/CTE, table allowlist, timestamp partition filter, LIMIT<=100, 50 MB cap)' },
          { id: 'b', label: 'String-matching only for the word "DROP" and running with admin credentials' },
          { id: 'c', label: 'Allowing arbitrary DDL/DML mutations on user prompts' },
        ],
        correctId: 'a',
        explanation: 'Exact! sqlglot parses the SQL AST before BigQuery ever sees it, paired with a least-privilege IAM service account and 50 MB maximum_bytes_billed cap.',
        highlightAction: { name: 'navigate', args: { canonicalQuery: '?scene=visitors&arch=1' } },
      },
      {
        id: 'sys-q3',
        prompt: 'What unifying IR allows any of the 25 Structures hubs and 84 Data & AI labs to project into the 3D Acoustic Loom?',
        choices: [
          { id: 'a', label: 'Canonical Soundproof IR (normalized ratios/weights/durations supporting 90° M ↔ Mᵀ time–pitch transposition)' },
          { id: 'b', label: 'Pre-recorded copyrighted MP3 loops stored in git' },
          { id: 'c', label: 'Random white noise with no mathematical structure' },
        ],
        correctId: 'a',
        explanation: 'Spot on! Every structure and Data & AI simulator emits a pure-JS Canonical Soundproof IR playable directly in the 3D Acoustic Loom.',
        highlightAction: { name: 'navigate', args: { canonicalQuery: '?scene=soundproof' } },
      },
    ],
    currentIndex: 0,
    score: 0,
    answers: [],
    finished: false,
  };
}

/**
 * Creates a contextual 3-question interactive 3D quiz based on domain or activeContext.
 */
export function createTutorQuiz({ domain = 'auto', activeContext = null } = {}) {
  const ctx = activeContext || {};
  const scene = ctx.sceneName || 'Home';
  const resolvedDomain =
    domain && domain !== 'auto'
      ? domain
      : scene === 'DataAITopic' || scene === 'DataAIGroup' || scene === 'DataAIHub'
      ? 'data-ai'
      : scene === 'Hypergraphs' ||
        scene === 'Conjectures' ||
        scene === 'VisualProofs' ||
        scene === 'PropertyGallery'
      ? 'hypergraphs'
      : 'systems';

  if (resolvedDomain === 'hypergraphs') return buildHypergraphQuiz(ctx);
  if (resolvedDomain === 'data-ai') return buildDataAIQuiz(ctx);
  return buildPortfolioSystemsQuiz();
}

/**
 * Grades the current question in a quiz state, advancing the index cleanly.
 */
export function gradeTutorQuizAnswer(quiz, choiceId) {
  if (!quiz || quiz.finished) {
    return { quiz, correct: false, explanation: '', highlightAction: null, completedNow: false };
  }
  const q = quiz.questions[quiz.currentIndex];
  if (!q) {
    return { quiz, correct: false, explanation: '', highlightAction: null, completedNow: false };
  }

  const correct = choiceId === q.correctId;
  const nextScore = quiz.score + (correct ? 1 : 0);
  const nextAnswers = [
    ...quiz.answers,
    { questionId: q.id, choiceId, correct, correctId: q.correctId },
  ];
  const nextIndex = quiz.currentIndex + 1;
  const finished = nextIndex >= quiz.questions.length;

  const updatedQuiz = {
    ...quiz,
    score: nextScore,
    answers: nextAnswers,
    currentIndex: nextIndex,
    finished,
  };

  return {
    quiz: updatedQuiz,
    correct,
    explanation: q.explanation,
    highlightAction: q.highlightAction || null,
    completedNow: finished,
  };
}

/**
 * Generates a crisp zero-API contextual explanation of whatever 3D scene the visitor
 * is currently looking at (used by LocalSymbolicAgent & instant offline fallback).
 */
export function explainActiveContext(activeContext = {}) {
  const ctx = activeContext || {};
  const scene = ctx.sceneName || 'Home';

  if (scene === 'DataAITopic' && ctx.dataAI?.topicId) {
    const topic = getDataAITopicById(ctx.dataAI.topicId);
    const group = getDataAIGroupById(ctx.dataAI.groupId);
    return `You are inspecting **${topic?.fallbackTitle || topic?.title || ctx.dataAI.topicId}** inside the **${group?.fallbackTitle || group?.title || 'Data & AI'}** 3D Encyclopedia lab (track: \`${ctx.dataAI.tier || 'basic'}\`, view: \`${ctx.dataAI.viewMode || 'trace'}\`). Step through the code execution trace, flip to the 3D System Architecture Blueprint, run live code in the opt-in Sandbox tab, or click **Quiz Me** to test your intuition in 3D.`;
  }
  if (scene === 'DataAIGroup' && ctx.dataAI?.groupId) {
    const group = getDataAIGroupById(ctx.dataAI.groupId);
    return `You are viewing the **${group?.fallbackTitle || group?.title || ctx.dataAI.groupId}** 3D Topic Group (${group?.topics?.length || 6} bespoke interactive 3D labs). Click any topic crystal to launch its step-through simulator, architecture blueprint, and opt-in WASM sandbox.`;
  }
  if (scene === 'Structures') {
    const typeId = ctx.structure?.structureId;
    return typeId
      ? `You are exploring the **${typeId}** 3D audiovisualization lab inside the 25-hub Unified Data Structures Suite. Inspect invariants, run unary/binary operations in the **Ops** tab, project its Canonical Soundproof IR into the Acoustic Loom, or convert it across structures.`
      : `You are viewing the **25-Hub 3D Data Structures Constellation** spanning 8 mathematical and computer-science categories. Click any orbiting emblem to enter its 3D lab or filter by category.`;
  }
  if (scene === 'Hypergraphs') {
    const hgId = ctx.hypergraph?.id || 'e2-overlapping';
    const hg = getHypergraphById(hgId);
    return `You are inspecting **${hg?.name || hgId}** in the 3D T₀ Hypergraph Researcher Workbench. Toggle exact 3D extremal witnesses (ν, τ, Helly, Aut, Nerve), compare dual H*, play canonical Web Audio synthesis, or click **Quiz Me** for a live 3D witness challenge.`;
  }
  if (scene === 'About') {
    return `You are exploring Jordan Bunger's **Interactive 3D GeoJSON Career Globe**${ctx.about?.stopId ? ` (focused on \`${ctx.about.stopId}\`)` : ''}. Click any geographic pin or scrub the horizontal Career Timeline to trace great-circle legs across Bellingham, Bozeman, Berlin, Pittsburgh, Seattle, and the Bay Area.`;
  }
  if (scene === 'Contact') {
    return `You are viewing the **3D Orbital Signal Beacon / Parabolic Satellite Dish** in Contact. Move your cursor to steer the articulated gimbal, or click the dish / Copy Email to fire a directional RF transmission burst and expanding radio shockwaves.`;
  }
  if (scene === 'Visitors') {
    return `You are in **Visitors** — the full-site 21-scene live clickstream constellation grouped into 4 3D hyperedge clusters, backed by Confluent Kafka, scale-to-zero Cloud Run, Firestore, and BigQuery. Toggle **View 3D Architecture** to inspect the \`9V · 6E\` live systems hypergraph.`;
  }
  if (scene === 'AchievementsHall') {
    return `You are inside the **Circular 3D Hall of Achievements** (`/achievements`) housing all 50 milestones across 6 gallery arcs. Translucent wireframe beacons are locked milestones and luminous faceted sculptures are unlocked trophies — click any plinth to inspect or double-click to teleport straight to its unlock scene.`;
  }
  if (scene === 'History') {
    return `You are exploring your **Non-Destructive Branching 3D History DAG** — every scene you visit is preserved with floating scene labels, and navigating after stepping Back forks a visible secondary 3D branch instead of erasing earlier trails.`;
  }
  return `You are currently in **${scene}** (aesthetic: \`${ctx.aesthetic || 'midnight'}\`, locale: \`${ctx.locale || 'en'}\`). Ask me to navigate anywhere, switch aesthetics/languages, query live BigQuery telemetry, steer the 3D synth, or start a live 3D Tutor Quiz!`;
}
