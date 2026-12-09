/**
 * Wave 3 — Agents & Tool Use: ReAct Reasoning & Action Loops (`react-loops`)
 */

export function simulateReactLoops(rawParams = {}, tier = 'basic') {
  const loopMode = Math.max(0, Math.min(2, Math.round(Number(rawParams.loopMode ?? 2))));
  const maxSteps = Math.max(2, Math.min(20, Math.round(Number(rawParams.maxSteps ?? 6))));
  const toolErrorRetry = Math.max(0, Math.min(1, Math.round(Number(rawParams.toolErrorRetry ?? 1))));
  const obsTruncate = Math.max(0, Math.min(1, Math.round(Number(rawParams.obsTruncate ?? 1))));

  const runawaySpin = loopMode === 1 && toolErrorRetry === 0;
  const stepsUsed =
    loopMode === 0
      ? 1
      : loopMode === 1
      ? toolErrorRetry
        ? 9
        : 20
      : Math.min(maxSteps, toolErrorRetry ? 4 : maxSteps);

  const tokenCostK = Number((stepsUsed * (obsTruncate ? 1.4 : 6.8)).toFixed(1));
  const taskSuccessPct =
    loopMode === 0
      ? 42
      : Math.max(
          25,
          Math.min(
            97,
            Math.round(
              52 +
                (toolErrorRetry ? 24 : -12) +
                (obsTruncate ? 12 : 0) +
                (stepsUsed >= 4 && stepsUsed <= 8 ? 9 : stepsUsed < 4 ? -15 : -8)
            )
          )
        );

  const statusLabel =
    loopMode === 0
      ? 'NO LIVE TOOLS!'
      : runawaySpin
      ? 'INFINITE SPIN!'
      : tokenCostK > 20
      ? 'TOKEN BLOAT!'
      : loopMode === 2 && maxSteps <= 8 && toolErrorRetry === 1 && obsTruncate === 1 && taskSuccessPct >= 92
      ? 'REACT OPTIMAL'
      : 'LOOP TUNING';

  const steps = [
    {
      index: 0,
      id: 'thought',
      label: loopMode === 0 ? 'Zero-Shot Parametric Guess (Skips Tool Use!)' : 'Emit Explicit Reasoning Thought (Plan Next Tool)',
      codeLine: 1,
      archNodeId: 'thought',
      soundEvent: loopMode === 0 ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: 0.72,
      durationMult: 0.9,
      visualPhase: 'thought',
      detail:
        loopMode === 0
          ? 'Without external tool observations, multi-hop factual accuracy stalls at 42%!'
          : 'Interleaved reasoning decomposes the goal into verifiable tool calls.',
    },
    {
      index: 1,
      id: 'act',
      label: loopMode === 0 ? 'No Action Dispatched' : `Dispatch Tool Action (Step Budget: ${stepsUsed}/${loopMode === 2 ? maxSteps : '∞'})`,
      codeLine: 2,
      archNodeId: 'act',
      soundEvent: runawaySpin ? 'spill' : 'transform',
      activeChannels: [0, 1],
      intensity: runawaySpin ? 0.96 : 0.8,
      durationMult: 0.95,
      visualPhase: 'act',
      detail: runawaySpin
        ? 'Unbounded ReAct blindly retries failing tool calls for 20+ steps (98K+ tokens burned)!'
        : `Bounded execution completed in ${stepsUsed} tool step(s).`,
    },
    {
      index: 2,
      id: 'obs',
      label: obsTruncate ? `Ingest Schema-Trimmed Observation (${tokenCostK}K tok)` : `Dump Raw 40 KB Tool Payload (${tokenCostK}K tok Bloat!)`,
      codeLine: 3,
      archNodeId: 'obs',
      soundEvent: obsTruncate ? 'index' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'obs',
      detail: obsTruncate
        ? 'Extracting structured summary fields prevents observation token explosion across steps.'
        : 'Appending full raw HTML/JSON payloads bloats every subsequent turn quadratically!',
    },
    {
      index: 3,
      id: 'guard',
      label: toolErrorRetry ? 'Handle Tool Error via Structured Recovery + Stop Check' : 'Blind Repeat on Tool Error (Spin Risk!)',
      codeLine: 4,
      archNodeId: 'guard',
      soundEvent: toolErrorRetry ? 'attention' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.86,
      durationMult: 1.0,
      visualPhase: 'guard',
      detail: toolErrorRetry
        ? 'Actionable error payloads let the model self-correct arguments on the next turn.'
        : 'Opaque exceptions cause identical broken tool calls to repeat indefinitely.',
    },
    {
      index: 4,
      id: 'eval',
      label: `Agent Loop Status: ${statusLabel} (Success ${taskSuccessPct}%)`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'REACT OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `Task Success = ${taskSuccessPct}% · Steps = ${stepsUsed} · Tokens = ${tokenCostK}K.`,
    },
  ];

  return {
    loopMode,
    maxSteps,
    toolErrorRetry,
    obsTruncate,
    runawaySpin,
    stepsUsed,
    tokenCostK,
    taskSuccessPct,
    statusLabel,
    audioChannels: ['Thought', 'Tool Act', 'Observation', 'Stop Guard', 'Goal Gate'],
    metrics: [
      { id: 'acc', label: 'Success', value: `${taskSuccessPct}%` },
      { id: 'steps', label: 'Steps', value: `${stepsUsed}` },
      { id: 'tok', label: 'Tokens', value: `${tokenCostK}K` },
      { id: 'spin', label: 'Runaway', value: runawaySpin ? 'SPIN!' : 'Safe' },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const REACT_LOOPS_TOPIC = {
  id: 'react-loops',
  groupId: 'agents-tool-use',
  wave: 3,
  accent: '#fb7185',
  codeLang: 'python',
  fallbackTitle: 'ReAct Reasoning & Action Loops',
  fallbackSummary:
    'Watch an orbiting 3D Thought → Action → Observation ring: see unbounded loops spin on tool errors and raw payloads, then lock down step budgets + trimmed observations.',
  params: [
    {
      id: 'loopMode',
      label: 'Agent Loop Policy',
      kind: 'enum',
      options: [
        { value: 0, label: 'Zero-Shot (No Tools)' },
        { value: 1, label: 'Unbounded ReAct (Runaway!)' },
        { value: 2, label: 'Budgeted ReAct + Stop Guard' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 1 },
    },
    {
      id: 'maxSteps',
      label: 'Max Step Budget',
      kind: 'range',
      min: 2,
      max: 20,
      step: 2,
      default: 6,
      tierDefaults: { basic: 6, intermediate: 6, advanced: 20 },
    },
    {
      id: 'toolErrorRetry',
      label: 'Tool Error Handling',
      kind: 'enum',
      options: [
        { value: 0, label: 'Blind Repeat (Spin Loop!)' },
        { value: 1, label: 'Structured Error + Backoff' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'obsTruncate',
      label: 'Observation Payload',
      kind: 'enum',
      options: [
        { value: 0, label: 'Raw 40 KB Tool Dump' },
        { value: 1, label: 'Schema-Trimmed Summary' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Budgeted ReAct Cycle: Thought → Action → Trimmed Observation → Stop Guard',
    nodes: [
      { id: 'thought', label: 'Reasoning Thought', role: 'Decomposes task & selects next tool', pos: [-2.6, 0.45, 0], accent: '#38bdf8' },
      { id: 'act', label: 'Bounded Tool Call', role: 'Executes external API / SQL / search', pos: [-1.15, -0.35, 0.4], accent: '#fb7185' },
      { id: 'obs', label: 'Trimmed Observation', role: 'Caps payload size to prevent bloat', pos: [0.1, 0.5, -0.3], accent: '#fbbf24' },
      { id: 'guard', label: 'Loop & Error Guard', role: 'Enforces max_steps <= 8 & backoff', pos: [1.4, -0.25, 0.35], accent: '#a78bfa' },
      { id: 'eval', label: '97% Grounded Goal', role: 'Terminates cleanly in ~4 steps / 5.6K tok', pos: [2.65, 0.35, 0], accent: '#34d399' },
    ],
    edges: [
      ['thought', 'act'],
      ['act', 'obs'],
      ['obs', 'guard'],
      ['guard', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'ReAct interleaves natural-language reasoning (Thought) with external tool calls (Action) and live results (Observation) so agents ground every step in real data.',
      codeLines: [
        '# Budgeted ReAct Agent Loop with Trimmed Observations',
        'for step in range(max_steps):  # Hard stop budget <= 8',
        '    msg = llm.generate(history, tools=TOOL_SCHEMAS)',
        '    if not msg.tool_calls: return msg.final_answer',
        '    obs = safe_exec_and_trim(msg.tool_calls, max_chars=2000)',
        '    history.append({"role": "tool", "content": obs})',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why does a ReAct loop dramatically outperform single-pass zero-shot prompting on multi-step operational tasks?',
        choices: [
          { id: 'interleave', label: 'Interleaving Thought → Tool Call → Observation grounds each next reasoning step in live external facts rather than parametric guessing' },
          { id: 'skip_llm', label: 'ReAct loops bypass the LLM completely and hard-code every branch' },
          { id: 'infinite', label: 'ReAct loops never need a stop condition or step budget' },
        ],
        correctChoiceId: 'interleave',
        successFeedback: 'Spot on! Live tool observations anchor every reasoning hop in verified external state!',
        hintFeedback: 'Compare Zero-Shot (No Tools: 42% success) against Budgeted ReAct (97% success)!',
      },
    },
    intermediate: {
      summary:
        'Zero-Shot guessing stalls at 42% success without live tools! Enable ReAct with Structured Error handling so Success >= 80% with zero runaway spin.',
      codeLines: [
        '# Upgrade Zero-Shot to Structured ReAct with Actionable Errors',
        'def run_tool_safe(call):',
        '    try: return trim_json(registry[call.name](**call.args))',
        '    except ToolError as e:',
        '        return {"error": str(e), "hint": "Verify arg schema & retry once"}',
        '# Lifts multi-step task accuracy from 42% -> 90%+ cleanly!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Enable Grounded Tool Use: Zero-Shot hit only 42% success! Switch to ReAct with Structured Error handling for Success >= 80% and Safe (no spin).',
        check: (params, sim) => !sim.runawaySpin && sim.taskSuccessPct >= 80,
        successFeedback: 'Grounded agent active! Interleaved tool calls + structured errors lifted success past 80%.',
        hintFeedback: 'Switch Loop Policy to Budgeted ReAct, keep Max Steps >= 4, and enable Structured Error + Backoff.',
      },
    },
    advanced: {
      summary:
        'Unbounded ReAct + blind error retries + 40 KB raw dumps spins 20 steps and burns 136K tokens! Enforce Budgeted ReAct (<= 8 steps), Structured Errors, and Schema-Trimmed Observations.',
      codeLines: [
        '# Staff Production ReAct Guardrails: Budget <= 8, Trimmed Obs <= 10K tok',
        'guard = LoopGuard(max_steps=6, max_identical_calls=1, max_tokens=10_000)',
        'while not guard.exceeded():',
        '    out = agent_step(state, trim_obs=True, structured_errors=True)',
        '    if out.done: return out.answer',
        '# 4 steps · 5.6K tokens · 97% success · Zero runaway risk!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Runaway Defense: Cure the 20-step 136K-token spin loop to REACT OPTIMAL (Budget <= 8, Tokens <= 10K, Success >= 92%)!',
        check: (params, sim) =>
          sim.loopMode === 2 &&
          sim.maxSteps <= 8 &&
          sim.toolErrorRetry === 1 &&
          sim.obsTruncate === 1 &&
          !sim.runawaySpin &&
          sim.tokenCostK <= 10 &&
          sim.taskSuccessPct >= 92 &&
          sim.statusLabel === 'REACT OPTIMAL',
        successFeedback: 'Runaway loop neutralized! Budgeted ReAct + trimmed observations + structured errors hit 97% in 5.6K tokens!',
        hintFeedback: 'Select Budgeted ReAct, set Max Steps 4–8, enable Structured Error + Backoff and Schema-Trimmed Summary.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'steps, max_steps = 0, 6\nobs = ["err: bad date", "2026-Q1 rev=$4.2M", "done"]',
    runnableCode: `for o in obs:
    steps += 1
    if o == "done" or steps >= max_steps: break
print(f"Terminated cleanly in {steps} steps (budget {max_steps})")`,
    expectedCheck: 'Terminated cleanly in',
  },
  simulate: simulateReactLoops,
};

export default REACT_LOOPS_TOPIC;
