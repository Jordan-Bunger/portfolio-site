/**
 * Wave 3 — Agents & Tool Use: Multi-Agent Routing & Handoffs (`multi-agent-orchestration`)
 */

export function simulateMultiAgentOrchestration(rawParams = {}, tier = 'basic') {
  const topology = Math.max(0, Math.min(2, Math.round(Number(rawParams.topology ?? 2))));
  const handoffPayload = Math.max(0, Math.min(1, Math.round(Number(rawParams.handoffPayload ?? 1))));
  const numAgents = Math.max(2, Math.min(10, Math.round(Number(rawParams.numAgents ?? 4))));
  const circuitBreaker = Math.max(0, Math.min(1, Math.round(Number(rawParams.circuitBreaker ?? 1))));

  const loopRisk = topology === 1;
  const contextBloatX =
    handoffPayload === 0
      ? Number((numAgents * 1.45).toFixed(1))
      : Number((1.1 + numAgents * 0.12).toFixed(1));

  const reliabilityPct = Math.min(
    97,
    Math.max(
      32,
      Math.round(
        52 +
          (topology === 2 ? 22 : topology === 0 ? 6 : -14) +
          (handoffPayload ? 12 : -8) +
          (circuitBreaker ? 14 : -12) -
          Math.max(0, numAgents - 5) * 4
      )
    )
  );

  const statusLabel = loopRisk
    ? 'PEER PING-PONG!'
    : !circuitBreaker
    ? 'CASCADE FAILURE!'
    : contextBloatX > 3.0
    ? 'TRANSCRIPT BLOAT!'
    : topology === 2 && handoffPayload === 1 && circuitBreaker === 1 && numAgents >= 3 && numAgents <= 5 && reliabilityPct >= 93
    ? 'SWARM OPTIMAL'
    : 'ORCHESTRATING';

  const steps = [
    {
      index: 0,
      id: 'route',
      label:
        topology === 2
          ? `Supervisor Routes Task Across ${numAgents} Scoped Specialists`
          : topology === 1
          ? `UNBOUNDED PEER CHAT (${numAgents} Agents Ping-Ponging!)`
          : 'Single Monolith Agent (Overloaded Prompt!)',
      codeLine: 1,
      archNodeId: 'route',
      soundEvent: loopRisk ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: loopRisk ? 0.96 : 0.72,
      durationMult: 0.9,
      visualPhase: 'route',
      detail: loopRisk
        ? 'Unstructured peer-to-peer chat loops back and forth without a deterministic owner!'
        : topology === 2
        ? 'Central supervisor enforces DAG ordering, ownership, and clean termination.'
        : 'One giant prompt conflates SQL, retrieval, and coding instructions.',
    },
    {
      index: 1,
      id: 'handoff',
      label: handoffPayload ? `Typed Scoped State Handoff (${contextBloatX}× Lean)` : `RAW TRANSCRIPT FORWARD (${contextBloatX}× Token Bloat!)`,
      codeLine: 2,
      archNodeId: 'handoff',
      soundEvent: handoffPayload ? 'transform' : 'spill',
      activeChannels: [0, 1],
      intensity: 0.82,
      durationMult: 0.95,
      visualPhase: 'handoff',
      detail: handoffPayload
        ? 'Each specialist receives ONLY its typed input schema — zero cross-agent noise!'
        : `Forwarding full conversation logs scales tokens ${contextBloatX}× and leaks unrelated context!`,
    },
    {
      index: 2,
      id: 'fan',
      label: `Coordinate ${numAgents} Agents (Optimal Span: 3–5 Specialists)`,
      codeLine: 3,
      archNodeId: 'fan',
      soundEvent: numAgents > 6 ? 'spill' : 'index',
      activeChannels: [1, 2],
      intensity: 0.8,
      durationMult: 1.0,
      visualPhase: 'fan',
      detail:
        numAgents > 6
          ? `Splitting across ${numAgents} micro-agents adds coordination overhead & routing errors!`
          : `3–5 cohesive domain specialists maximize specialization without routing thrash.`,
    },
    {
      index: 3,
      id: 'breaker',
      label: circuitBreaker ? 'Per-Agent Timeout & Fallback Circuit Breaker Active' : 'NO CIRCUIT BREAKER: Single Agent Crash Cascades!',
      codeLine: 4,
      archNodeId: 'breaker',
      soundEvent: circuitBreaker ? 'attention' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.86,
      durationMult: 1.0,
      visualPhase: 'breaker',
      detail: circuitBreaker
        ? 'Failing specialist trips isolated breaker and degrades gracefully without hanging the swarm.'
        : 'One hung tool call stalls the entire multi-agent workflow!',
    },
    {
      index: 4,
      id: 'eval',
      label: `Swarm Status: ${statusLabel} (Reliability ${reliabilityPct}%)`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'SWARM OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `Reliability = ${reliabilityPct}% · Context Bloat = ${contextBloatX}× · Agents = ${numAgents}.`,
    },
  ];

  return {
    topology,
    handoffPayload,
    numAgents,
    circuitBreaker,
    loopRisk,
    contextBloatX,
    reliabilityPct,
    statusLabel,
    audioChannels: ['Supervisor', 'State Handoff', 'Specialists', 'Circuit Break', 'Swarm Gate'],
    metrics: [
      { id: 'rel', label: 'Reliability', value: `${reliabilityPct}%` },
      { id: 'bloat', label: 'Ctx Bloat', value: `${contextBloatX}×` },
      { id: 'agents', label: 'Agents', value: `${numAgents}` },
      { id: 'loop', label: 'Ping-Pong', value: loopRisk ? 'LOOP!' : 'Clean' },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const MULTI_AGENT_ORCHESTRATION_TOPIC = {
  id: 'multi-agent-orchestration',
  groupId: 'agents-tool-use',
  wave: 3,
  accent: '#fb7185',
  codeLang: 'python',
  fallbackTitle: 'Multi-Agent Routing & Handoffs',
  fallbackSummary:
    'Compare an unbounded peer-chat web against a 3D Supervisor + Scoped Specialists hub with typed state handoffs and per-agent circuit breakers.',
  params: [
    {
      id: 'topology',
      label: 'Agent Topology',
      kind: 'enum',
      options: [
        { value: 0, label: 'Single Monolith Agent' },
        { value: 1, label: 'Unbounded Peer Chat (Loops!)' },
        { value: 2, label: 'Supervisor + Specialists' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 1, advanced: 1 },
    },
    {
      id: 'handoffPayload',
      label: 'Handoff Context',
      kind: 'enum',
      options: [
        { value: 0, label: 'Full Raw Transcript (Bloat!)' },
        { value: 1, label: 'Typed Scoped State Contract' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'numAgents',
      label: 'Active Specialists',
      kind: 'range',
      min: 2,
      max: 10,
      step: 1,
      default: 4,
      tierDefaults: { basic: 4, intermediate: 4, advanced: 9 },
    },
    {
      id: 'circuitBreaker',
      label: 'Failure Containment',
      kind: 'enum',
      options: [
        { value: 0, label: 'Off (Cascade Failure!)' },
        { value: 1, label: 'Timeout + Fallback Breaker' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Supervisor Multi-Agent Hub: Typed State Contracts & Failure Containment',
    nodes: [
      { id: 'route', label: 'Supervisor Router', role: 'Deterministic DAG dispatch & stop owner', pos: [-2.6, 0.5, 0], accent: '#38bdf8' },
      { id: 'handoff', label: 'Typed State Contract', role: 'Passes minimal schema, never raw logs', pos: [-1.25, -0.3, 0.4], accent: '#fb7185' },
      { id: 'fan', label: '3–5 Domain Specialists', role: 'Focused SQL / RAG / Code / QA agents', pos: [0.05, 0.45, -0.3], accent: '#fbbf24' },
      { id: 'breaker', label: 'Isolated Breaker', role: 'Per-agent timeout & graceful fallback', pos: [1.35, -0.25, 0.35], accent: '#a78bfa' },
      { id: 'eval', label: '97% Reliable Swarm', role: 'Zero ping-pong · <= 1.7× context cost', pos: [2.65, 0.4, 0], accent: '#34d399' },
    ],
    edges: [
      ['route', 'handoff'],
      ['handoff', 'fan'],
      ['fan', 'breaker'],
      ['breaker', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Multi-agent systems shine when a deterministic Supervisor routes typed state contracts to 3–5 focused specialists with isolated failure containment — avoiding chaotic peer-chat loops.',
      codeLines: [
        '# Supervisor + Scoped Specialists with Typed State Handoffs',
        'state = WorkflowState(goal=user_goal, artifacts={})',
        'for step in supervisor.plan_route(state):',
        '    payload = step.build_scoped_input(state)  # Never full raw logs!',
        '    res = run_with_breaker(step.agent, payload, timeout_s=15)',
        '    state.merge_verified(step.name, res)',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why should multi-agent handoffs pass a typed, scoped state contract rather than forwarding the entire raw conversation transcript?',
        choices: [
          { id: 'scoped_contract', label: 'Passing a typed, minimal state contract prevents quadratic transcript bloat and prompt-injection cross-contamination across specialist agents' },
          { id: 'no_strings', label: 'Specialist agents cannot parse text strings in their prompts' },
          { id: 'slower_net', label: 'JSON contracts are always larger than full raw transcripts' },
        ],
        correctChoiceId: 'scoped_contract',
        successFeedback: 'Spot on! Scoped contracts keep token bloat near 1.5× and isolate every specialist cleanly!',
        hintFeedback: 'Compare Full Raw Transcript (up to 13× bloat!) against Typed Scoped State Contract (~1.6×)!',
      },
    },
    intermediate: {
      summary:
        'Unbounded Peer Chat with no circuit breaker ping-pongs endlessly and drops reliability below 40%! Switch to Supervisor + Specialists and enable Failure Containment.',
      codeLines: [
        '# Replace Unbounded Peer Chat with Supervisor + Circuit Breakers',
        'supervisor = StateGraph(WorkflowState)',
        'supervisor.add_node("sql_agent", with_timeout(sql_agent, 12.0))',
        'supervisor.add_node("rag_agent", with_timeout(rag_agent, 12.0))',
        'supervisor.add_conditional_edges("router", route_next, max_hops=6)',
        '# Eliminates peer ping-pong & isolates specialist failures!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Eliminate Peer Ping-Pong: Unbounded chat looped with < 40% reliability! Achieve Ping-Pong = Clean and Reliability >= 85%.',
        check: (params, sim) => !sim.loopRisk && sim.reliabilityPct >= 85,
        successFeedback: 'Swarm stabilized! Supervisor routing + circuit breakers eliminated loops and hit >= 85% reliability.',
        hintFeedback: 'Switch Topology to Supervisor + Specialists and enable Timeout + Fallback Breaker.',
      },
    },
    advanced: {
      summary:
        'A 9-agent peer swarm forwarding full raw transcripts with no breaker suffers 13× bloat, ping-pong loops, and cascade crashes! Consolidate to 3–5 Supervisor specialists with Typed Contracts + Breakers.',
      codeLines: [
        '# Staff Multi-Agent Architecture: 4 Specialists, Typed State, Breakers',
        'SPECIALISTS = ["retriever", "sql_analyst", "coder", "verifier"]',
        'assert 3 <= len(SPECIALISTS) <= 5  # Avoids routing thrash!',
        'out = run_supervisor_dag(SPECIALISTS, typed_handoff=True, breaker=True)',
        'assert out.reliability >= 0.93 and out.context_bloat_x <= 2.0',
        '# 97% Reliability · 1.6x Context Bloat · Zero Ping-Pong!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Swarm Architecture: Fix 9-agent peer chaos to SWARM OPTIMAL (3–5 Specialists, Typed State, Breaker ON, Reliability >= 93%, Bloat <= 2.0×)!',
        check: (params, sim) =>
          sim.topology === 2 &&
          sim.handoffPayload === 1 &&
          sim.circuitBreaker === 1 &&
          sim.numAgents >= 3 &&
          sim.numAgents <= 5 &&
          !sim.loopRisk &&
          sim.reliabilityPct >= 93 &&
          sim.contextBloatX <= 2.0 &&
          sim.statusLabel === 'SWARM OPTIMAL',
        successFeedback: 'Swarm optimal! 3–5 Supervisor specialists + Typed State + Breakers achieved 97% reliability at 1.6× bloat.',
        hintFeedback: 'Select Supervisor + Specialists, Typed Scoped State, Breaker ON, and consolidate Active Specialists to 3–5.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'agents = ["retriever", "sql", "coder", "qa"]',
    runnableCode: `bloat = round(1.1 + len(agents) * 0.12, 2)
print(f"Scoped {len(agents)}-agent swarm bloat: {bloat}x (vs {len(agents)*1.45:.1f}x raw)")`,
    expectedCheck: 'Scoped 4-agent swarm bloat:',
  },
  simulate: simulateMultiAgentOrchestration,
};

export default MULTI_AGENT_ORCHESTRATION_TOPIC;
