/**
 * Wave 3 — Agents & Tool Use: Structured Outputs & Function Calling (`structured-outputs-tools`)
 */

export function simulateStructuredOutputs(rawParams = {}, tier = 'basic') {
  const decodingMode = Math.max(0, Math.min(2, Math.round(Number(rawParams.decodingMode ?? 2))));
  const schemaStrict = Math.max(0, Math.min(1, Math.round(Number(rawParams.schemaStrict ?? 1))));
  const toolCount = Math.max(4, Math.min(48, Math.round(Number(rawParams.toolCount ?? 8))));

  const jsonValidPct = decodingMode === 2 ? 100 : decodingMode === 1 ? 94 : 74;
  const retryLatencyX = decodingMode === 2 ? 1.02 : decodingMode === 1 ? 2.3 : 1.8;
  const toolSelectionAccPct = Math.min(
    98,
    Math.max(45, Math.round(92 + (schemaStrict ? 6 : -10) - Math.max(0, toolCount - 12) * 0.85))
  );
  const schemaTokOvh = toolCount * (schemaStrict ? 95 : 140);

  const statusLabel =
    jsonValidPct < 90
      ? 'JSON PARSE FAIL!'
      : toolCount > 20
      ? 'TOOL CONFUSION!'
      : decodingMode === 2 && schemaStrict === 1 && toolCount <= 12 && toolSelectionAccPct >= 95
      ? 'FSM GUARANTEED'
      : 'CONSTRAINED';

  const steps = [
    {
      index: 0,
      id: 'schema',
      label: schemaStrict ? `Compile Strict JSON Schema (${toolCount} Scoped Tools)` : `Loose Unconstrained Schema (${toolCount} Tools)`,
      codeLine: 1,
      archNodeId: 'schema',
      soundEvent: toolCount > 20 ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: 0.72,
      durationMult: 0.9,
      visualPhase: 'schema',
      detail:
        toolCount > 20
          ? `Injecting ${toolCount} tool schemas (${schemaTokOvh} tok) degrades tool-selection accuracy to ${toolSelectionAccPct}%!`
          : `Scoped catalog of ${toolCount} tools keeps selection precision crisp (${toolSelectionAccPct}%).`,
    },
    {
      index: 1,
      id: 'fsm',
      label: decodingMode === 2 ? 'Compile Schema → Finite-State Machine (FSM / CFG)' : decodingMode === 1 ? 'Skip FSM (Post-Hoc Regex Retry Loop)' : 'Prompt-Only ("Please Output Valid JSON")',
      codeLine: 2,
      archNodeId: 'fsm',
      soundEvent: decodingMode === 2 ? 'index' : 'spill',
      activeChannels: [0, 1],
      intensity: 0.8,
      durationMult: 0.95,
      visualPhase: 'fsm',
      detail:
        decodingMode === 2
          ? 'Pre-computes allowed token bitmasks for every grammar state in microseconds.'
          : 'Unconstrained sampling leaks markdown fences, trailing commas, and hallucinated keys!',
    },
    {
      index: 2,
      id: 'mask',
      label: decodingMode === 2 ? 'Mask Disallowed Next-Token Logits to -∞ Before Softmax' : `Sample Unconstrained Logits (${100 - jsonValidPct}% Parse Errors!)`,
      codeLine: 3,
      archNodeId: 'mask',
      soundEvent: decodingMode === 2 ? 'attention' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.86,
      durationMult: 1.0,
      visualPhase: 'mask',
      detail:
        decodingMode === 2
          ? 'Zero probability mass assigned to syntax-breaking tokens — 100% valid JSON in 1 pass!'
          : `Failed JSON parses trigger expensive ${retryLatencyX}× retry latency!`,
    },
    {
      index: 3,
      id: 'validate',
      label: `Pydantic Validation & Tool Dispatch (Valid ${jsonValidPct}% · Acc ${toolSelectionAccPct}%)`,
      codeLine: 4,
      archNodeId: 'pydantic',
      soundEvent: jsonValidPct === 100 ? 'transform' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'validate',
      detail: `Typed arguments bound deterministically to Python/SQL tool handler.`,
    },
    {
      index: 4,
      id: 'eval',
      label: `Structured Output Status: ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'FSM GUARANTEED' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `JSON Valid = ${jsonValidPct}% · Tool Acc = ${toolSelectionAccPct}% · Latency = ${retryLatencyX}×.`,
    },
  ];

  return {
    decodingMode,
    schemaStrict,
    toolCount,
    jsonValidPct,
    retryLatencyX,
    toolSelectionAccPct,
    schemaTokOvh,
    statusLabel,
    audioChannels: ['JSON Schema', 'FSM State', 'Logits Mask', 'Pydantic', 'Tool Gate'],
    metrics: [
      { id: 'valid', label: 'JSON Valid', value: `${jsonValidPct}%` },
      { id: 'acc', label: 'Tool Acc', value: `${toolSelectionAccPct}%` },
      { id: 'lat', label: 'Retry Cost', value: `${retryLatencyX}×` },
      { id: 'tok', label: 'Schema Tok', value: `${schemaTokOvh}` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const STRUCTURED_OUTPUTS_TOOLS_TOPIC = {
  id: 'structured-outputs-tools',
  groupId: 'agents-tool-use',
  wave: 3,
  accent: '#fb7185',
  codeLang: 'python',
  fallbackTitle: 'Structured Outputs & Function Calling',
  fallbackSummary:
    'Watch an interactive 3D Grammar FSM gate mask invalid vocabulary logits to -∞ before sampling, guaranteeing 100% JSON Schema compliance without retry loops.',
  params: [
    {
      id: 'decodingMode',
      label: 'Decoding Engine',
      kind: 'enum',
      options: [
        { value: 0, label: 'Prompted JSON (74% Valid!)' },
        { value: 1, label: 'Post-Hoc Regex Retry (2.3×)' },
        { value: 2, label: 'FSM / CFG Logits Masking' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 0 },
    },
    {
      id: 'schemaStrict',
      label: 'Schema Strictness',
      kind: 'enum',
      options: [
        { value: 0, label: 'Loose Types (Any/Freeform)' },
        { value: 1, label: 'Strict Enums + Required Keys' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'toolCount',
      label: 'Loaded Tools in Prompt',
      kind: 'range',
      min: 4,
      max: 48,
      step: 4,
      default: 8,
      tierDefaults: { basic: 8, intermediate: 8, advanced: 40 },
    },
  ],
  architecture: {
    title: 'Constrained Decoding FSM Logits Masking & Deterministic Tool Boundary',
    nodes: [
      { id: 'schema', label: 'Strict Pydantic Schema', role: 'Defines enums, types & <= 12 scoped tools', pos: [-2.6, 0.5, 0], accent: '#38bdf8' },
      { id: 'fsm', label: 'Compiled Grammar FSM', role: 'Maps JSON grammar states → token bitmasks', pos: [-1.25, -0.3, 0.4], accent: '#fb7185' },
      { id: 'mask', label: 'Logit Mask (-∞)', role: 'Blocks invalid syntax tokens before softmax', pos: [0.05, 0.45, -0.3], accent: '#fbbf24' },
      { id: 'pydantic', label: 'Typed Boundary Gate', role: '100% parseable args in a single pass', pos: [1.35, -0.25, 0.35], accent: '#a78bfa' },
      { id: 'eval', label: 'Deterministic Tool', role: '98% tool selection · 0% parse crashes', pos: [2.65, 0.4, 0], accent: '#34d399' },
    ],
    edges: [
      ['schema', 'fsm'],
      ['fsm', 'mask'],
      ['mask', 'pydantic'],
      ['pydantic', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Asking an LLM to "reply in JSON" breaks ~26% of production calls. Constrained decoding compiles your JSON Schema into an FSM that masks illegal token logits to -∞.',
      codeLines: [
        '# Constrained Structured Output via Pydantic + Strict JSON Schema',
        'class QueryArgs(BaseModel):',
        '    metric: Literal["visits", "errors", "p95_ms"]',
        '    days: int = Field(ge=1, le=90)',
        'resp = client.responses.parse(model="gemini-2.5", text_format=QueryArgs)',
        '# FSM logits masking guarantees 100% valid JSON in 1 pass!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'How does Structured Output constrained decoding (Outlines / XGrammar / strict tool schemas) guarantee 100% valid JSON?',
        choices: [
          { id: 'logits_mask', label: 'Constrained decoding compiles the JSON Schema into a finite-state machine that masks invalid next-token logits to -∞ before sampling, guaranteeing 100% valid syntax in 1 pass' },
          { id: 'retrain', label: 'It retrains the LLM weights on every API request' },
          { id: 'regex_fix', label: 'It deletes any broken keys with a regex after the model finishes' },
        ],
        correctChoiceId: 'logits_mask',
        successFeedback: 'Spot on! Masking disallowed tokens before softmax enforces grammar compliance at ~1.02× latency!',
        hintFeedback: 'Compare Prompted JSON (74% Valid) vs Post-Hoc Retry (2.3×) vs FSM / CFG Logits Masking (100%, 1.02×)!',
      },
    },
    intermediate: {
      summary:
        'Prompted JSON fails 26% of parses and burns retry latency! Enable FSM / CFG Logits Masking to guarantee 100% valid JSON in a single pass (<= 1.1×).',
      codeLines: [
        '# Replace fragile JSON prompts with FSM-constrained decoding',
        'logits = model.forward(input_ids)[:, -1, :]',
        'allowed_mask = fsm.allowed_token_mask(current_state)',
        'logits = logits.masked_fill(~allowed_mask, float("-inf"))',
        'next_tok = sample(F.softmax(logits, dim=-1))',
        '# 100% parse validity · ~1.02x single-pass overhead!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Eliminate JSON Parse Crashes: Prompted JSON dropped to 74% valid! Achieve JSON Valid = 100% and Retry Cost <= 1.1×.',
        check: (params, sim) => sim.jsonValidPct === 100 && sim.retryLatencyX <= 1.1,
        successFeedback: '100% valid JSON guaranteed! FSM logits masking eliminated parse crashes in a single pass.',
        hintFeedback: 'Switch Decoding Engine to FSM / CFG Logits Masking.',
      },
    },
    advanced: {
      summary:
        'Stuffing 40 loose tools into a prompt causes severe tool-selection confusion (58% acc) and 5,600 schema tokens! Enable FSM Masking + Strict Enums + Dynamic Tool Retrieval (<= 12 tools).',
      codeLines: [
        '# Staff Dynamic Tool Retrieval + Strict FSM Constrained Decoding',
        'scoped_tools = tool_retriever.top_k(user_query, k=8)  # Keep <= 12!',
        'grammar = compile_cfg(scoped_tools, strict=True, additionalProperties=False)',
        'call = decode_with_xgrammar(model, prompt, grammar)',
        'assert call.valid_json and len(scoped_tools) <= 12',
        '# 100% JSON Valid · 98% Tool Selection · 760 Schema Tokens!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Tool-Calling Reliability: Fix 40 loose tools + Prompted JSON to FSM GUARANTEED (100% Valid, Tool Acc >= 95%, Loaded Tools <= 12)!',
        check: (params, sim) =>
          sim.decodingMode === 2 &&
          sim.schemaStrict === 1 &&
          sim.toolCount <= 12 &&
          sim.jsonValidPct === 100 &&
          sim.toolSelectionAccPct >= 95 &&
          sim.statusLabel === 'FSM GUARANTEED',
        successFeedback: 'Deterministic tool boundary mastered! FSM + Strict Enums + <= 12 scoped tools hit 100% valid & 98% selection.',
        hintFeedback: 'Select FSM / CFG Logits Masking, Strict Enums, and reduce Loaded Tools to <= 12.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'vocab = ["{", "}", "true", "err"]; allowed = {"{"}\nlogits = [1.2, 2.5, 0.9, 3.1]',
    runnableCode: `masked = [l if v in allowed else float("-inf") for v, l in zip(vocab, logits)]
print("FSM-valid next token:", vocab[masked.index(max(masked))])`,
    expectedCheck: 'FSM-valid next token: {',
  },
  simulate: simulateStructuredOutputs,
};

export default STRUCTURED_OUTPUTS_TOOLS_TOPIC;
