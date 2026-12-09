/**
 * Wave 3 — Agents & Tool Use: Short-Term & Episodic Memory (`agent-memory-architectures`)
 */

export function simulateAgentMemory(rawParams = {}, tier = 'basic') {
  const workingMode = Math.max(0, Math.min(1, Math.round(Number(rawParams.workingMode ?? 1))));
  const episodicStore = Math.max(0, Math.min(1, Math.round(Number(rawParams.episodicStore ?? 1))));
  const profileMemory = Math.max(0, Math.min(1, Math.round(Number(rawParams.profileMemory ?? 1))));
  const turns = Math.max(10, Math.min(120, Math.round(Number(rawParams.turns ?? 80))));

  const ctxTokensK =
    workingMode === 0
      ? Number((turns * 1.4).toFixed(1))
      : Number((8.5 + Math.log2(turns) * 1.8).toFixed(1));
  const ctxOverflow = ctxTokensK > 64.0;
  const crossSessionRecallPct = Math.min(
    97,
    Math.round(22 + (episodicStore ? 48 : 0) + (profileMemory ? 26 : 0))
  );
  const staleNoisePct = workingMode === 0 ? 44 : episodicStore ? 6 : 14;

  const statusLabel = ctxOverflow
    ? 'CONTEXT OVERFLOW!'
    : crossSessionRecallPct < 50
    ? 'SESSION AMNESIA!'
    : workingMode === 1 && episodicStore === 1 && profileMemory === 1 && ctxTokensK <= 32 && crossSessionRecallPct >= 90
    ? 'MEMORY OPTIMAL'
    : 'PARTIAL MEMORY';

  const steps = [
    {
      index: 0,
      id: 'working',
      label: workingMode ? `Compact Working Memory (${ctxTokensK}K / 64K tok)` : `Append All ${turns} Turns Raw (${ctxTokensK}K tok — Overflow!)`,
      codeLine: 1,
      archNodeId: 'working',
      soundEvent: ctxOverflow ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: ctxOverflow ? 0.96 : 0.72,
      durationMult: 0.9,
      visualPhase: 'working',
      detail: ctxOverflow
        ? `Raw transcript hit ${ctxTokensK}K > 64K context limit — crashes long sessions & balloons cost!`
        : `Rolling summary compaction holds ${turns} turns cleanly inside ${ctxTokensK}K tokens.`,
    },
    {
      index: 1,
      id: 'episodic',
      label: episodicStore ? 'Query Vector Episodic Memory (Similarity × Recency Decay)' : 'No Episodic Store (Forgets Past Tasks!)',
      codeLine: 2,
      archNodeId: 'episodic',
      soundEvent: episodicStore ? 'index' : 'spill',
      activeChannels: [0, 1],
      intensity: 0.8,
      durationMult: 0.95,
      visualPhase: 'episodic',
      detail: episodicStore
        ? 'Retrieves relevant prior outcomes weighted by cosine similarity × exponential forgetting curve.'
        : 'Every new session starts cold without learning from past mistakes or successes.',
    },
    {
      index: 2,
      id: 'semantic',
      label: profileMemory ? 'Load Structured Semantic Profile (Preferences & Constraints)' : 'No Semantic User Profile',
      codeLine: 3,
      archNodeId: 'semantic',
      soundEvent: profileMemory ? 'transform' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'semantic',
      detail: profileMemory
        ? 'Compact key-value facts (role, timezone, tools) persist across months in ~200 tokens.'
        : 'User must repeat preferences and project constraints every single conversation.',
    },
    {
      index: 3,
      id: 'assemble',
      label: `Assemble Tiered Prompt (Recall ${crossSessionRecallPct}% · Noise ${staleNoisePct}%)`,
      codeLine: 4,
      archNodeId: 'router',
      soundEvent: crossSessionRecallPct >= 90 && !ctxOverflow ? 'attention' : 'transform',
      activeChannels: [2, 3],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'assemble',
      detail: `Three-tier memory fusion balances fresh working state with long-term recall.`,
    },
    {
      index: 4,
      id: 'eval',
      label: `Memory Status: ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'MEMORY OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.88,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `Working = ${ctxTokensK}K tok · Cross-Session Recall = ${crossSessionRecallPct}% · Noise = ${staleNoisePct}%.`,
    },
  ];

  return {
    workingMode,
    episodicStore,
    profileMemory,
    turns,
    ctxTokensK,
    ctxOverflow,
    crossSessionRecallPct,
    staleNoisePct,
    statusLabel,
    audioChannels: ['Working Ctx', 'Episodic Vec', 'Semantic KV', 'Decay Rank', 'Recall Gate'],
    metrics: [
      { id: 'ctx', label: 'Working Tok', value: `${ctxTokensK}K` },
      { id: 'rec', label: 'Cross-Sess', value: `${crossSessionRecallPct}%` },
      { id: 'noise', label: 'Stale Noise', value: `${staleNoisePct}%` },
      { id: 'turns', label: 'Turns', value: `${turns}` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const AGENT_MEMORY_ARCHITECTURES_TOPIC = {
  id: 'agent-memory-architectures',
  groupId: 'agents-tool-use',
  wave: 3,
  accent: '#fb7185',
  codeLang: 'python',
  fallbackTitle: 'Short-Term & Episodic Memory',
  fallbackSummary:
    'Balance three 3D memory tiers — compacted Working Context, vector Episodic Recall with forgetting curves, and structured Semantic Profiles — across 100-turn sessions.',
  params: [
    {
      id: 'workingMode',
      label: 'Working Memory Policy',
      kind: 'enum',
      options: [
        { value: 0, label: 'Append Forever (Overflow!)' },
        { value: 1, label: 'Rolling Summary + Compaction' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'episodicStore',
      label: 'Episodic Vector Memory',
      kind: 'enum',
      options: [
        { value: 0, label: 'None (Session Amnesia!)' },
        { value: 1, label: 'Vector Store + Recency Decay' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'profileMemory',
      label: 'Semantic User Profile',
      kind: 'enum',
      options: [
        { value: 0, label: 'None' },
        { value: 1, label: 'Structured Semantic KV' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'turns',
      label: 'Session Length (Turns)',
      kind: 'range',
      min: 10,
      max: 120,
      step: 10,
      default: 80,
      tierDefaults: { basic: 80, intermediate: 80, advanced: 100 },
    },
  ],
  architecture: {
    title: 'Three-Tier Cognitive Agent Memory: Working, Episodic Vector & Semantic KV',
    nodes: [
      { id: 'working', label: 'Compacted Working Ctx', role: 'Summarizes old turns into <= 22K tok', pos: [-2.6, 0.5, 0], accent: '#38bdf8' },
      { id: 'episodic', label: 'Episodic Vector DB', role: 'Scores sim × exp(-λ·Δt) decay', pos: [-1.15, -0.4, 0.4], accent: '#fb7185' },
      { id: 'semantic', label: 'Semantic Profile KV', role: 'Durable user preferences & facts', pos: [0.1, 0.5, -0.3], accent: '#fbbf24' },
      { id: 'router', label: 'Memory Assembler', role: 'Injects high-signal memories on demand', pos: [1.35, -0.25, 0.35], accent: '#a78bfa' },
      { id: 'eval', label: '96% Recall / 20K Gate', role: 'Zero context overflow across 100 turns', pos: [2.65, 0.35, 0], accent: '#34d399' },
    ],
    edges: [
      ['working', 'router'],
      ['episodic', 'router'],
      ['semantic', 'router'],
      ['router', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Production agents mirror human memory in 3 tiers: compacted Working Memory (active window), Episodic Memory (past trajectories with recency decay), and Semantic Memory (durable facts).',
      codeLines: [
        '# Three-Tier Agent Memory Retrieval (Working + Episodic + Semantic)',
        'working = compact_history(messages, keep_last=8, max_tok=20_000)',
        'episodes = episodic_db.search(q_vec, score="cosine * exp(-0.05*days)")',
        'profile = semantic_kv.get(user_id)  # Compact durable preferences',
        'prompt = assemble_context(profile, episodes[:4], working)',
        '# High cross-session recall without ever overflowing context!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why do production AI agents separate Working, Episodic, and Semantic memory instead of stuffing every past conversation into the prompt?',
        choices: [
          { id: 'three_tiers', label: 'Working memory handles the active turn with compaction, episodic vector memory retrieves past experiences by similarity/recency, and semantic memory stores durable user facts' },
          { id: 'no_tokens', label: 'LLM APIs reject prompts that contain more than 3 messages' },
          { id: 'random_drop', label: 'Episodic memory randomly deletes user preferences on every turn' },
        ],
        correctChoiceId: 'three_tiers',
        successFeedback: 'Spot on! Tiering keeps working prompts lean (~20K tok) while preserving 96% long-term recall!',
        hintFeedback: 'Compare Append Forever at 100 turns (140K OVERFLOW!) against Rolling Compaction (20.5K tok)!',
      },
    },
    intermediate: {
      summary:
        'Appending 80 turns raw blows past the 64K context limit (112K tok)! Enable Rolling Summary + Compaction so Working Tok <= 32K with zero overflow.',
      codeLines: [
        '# Cure Context Overflow: Rolling Summary Compaction',
        'if token_count(history) > 24_000:',
        '    summary = summarize_turns(history[:-10])',
        '    history = [{"role": "system", "content": summary}] + history[-10:]',
        '# Keeps 80+ turn sessions smoothly inside ~20K tokens!',
        'assert token_count(history) <= 32_000',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Cure Context Overflow: 80 raw turns hit 112K tokens! Keep Turns >= 80 and achieve Working Tok <= 32K with zero overflow.',
        check: (params, sim) => sim.turns >= 80 && !sim.ctxOverflow && sim.ctxTokensK <= 32,
        successFeedback: 'Overflow cured! Rolling compaction compressed 80 turns down to ~20K tokens cleanly.',
        hintFeedback: 'Keep Turns >= 80 and switch Working Memory Policy to Rolling Summary + Compaction.',
      },
    },
    advanced: {
      summary:
        'A 100-turn multi-session assistant suffers both 140K overflow AND 22% session amnesia! Activate all 3 tiers (Compaction + Episodic Vector + Semantic KV) for MEMORY OPTIMAL.',
      codeLines: [
        '# Staff 100-Turn Multi-Session Memory Engine',
        'working = rolling_compact(turns_100)           # ~20.5K tok',
        'episodic = retrieve_with_forgetting_curve(q)   # +48% recall',
        'semantic = load_verified_user_profile(uid)     # +26% recall',
        'assert working.tokens <= 32_000 and cross_session_recall >= 0.90',
        '# 20.5K Working Tok · 96% Cross-Session Recall · 6% Stale Noise!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff 100-Turn Memory Architecture: Keep Turns >= 100 and hit MEMORY OPTIMAL (Working <= 32K, Cross-Session Recall >= 90%)!',
        check: (params, sim) =>
          sim.turns >= 100 &&
          sim.workingMode === 1 &&
          sim.episodicStore === 1 &&
          sim.profileMemory === 1 &&
          !sim.ctxOverflow &&
          sim.ctxTokensK <= 32 &&
          sim.crossSessionRecallPct >= 90 &&
          sim.statusLabel === 'MEMORY OPTIMAL',
        successFeedback: 'Three-tier memory mastered! 100 turns fit in ~20.5K tokens with 96% cross-session recall.',
        hintFeedback: 'Keep Turns >= 100; enable Rolling Summary + Compaction, Episodic Vector Store, and Structured Semantic KV.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'import math\nepisodes = [("old_bug", 0.92, 45), ("recent_fix", 0.88, 2)]',
    runnableCode: `scored = [(name, round(sim * math.exp(-0.04 * days), 3)) for name, sim, days in episodes]
print("Decay-ranked episodes:", sorted(scored, key=lambda x: -x[1]))`,
    expectedCheck: 'Decay-ranked episodes:',
  },
  simulate: simulateAgentMemory,
};

export default AGENT_MEMORY_ARCHITECTURES_TOPIC;
