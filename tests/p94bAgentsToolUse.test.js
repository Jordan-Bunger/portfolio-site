import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DATA_AI_TIERS,
  getDataAIGroupById,
} from '../src/data/dataAI/manifest.js';
import { loadDataAIGroupModule } from '../src/data/dataAI/groups/loader.js';
import { loadDataAITopicRendererFactory } from '../src/scenes/dataAI/rendererLoader.js';
import {
  DATA_AI_NON_EN_LOCALES,
  loadDataAIGroupLocalePack,
  resolveLocalizedTopic,
} from '../src/data/dataAI/locales/loader.js';
import {
  buildDataAISoundproofSpec,
  evaluateTopicChallenge,
  getDefaultTopicParams,
  validateDataAITopicModule,
} from '../src/data/dataAI/engineSchema.js';
import { transposeSoundproofSpec } from '../src/math/structureRegistry.js';
import { compileNaturalLanguagePrompt } from '../src/math/nlNavigator.js';

const EXPECTED_AGENT_TOPICS = [
  'react-loops',
  'structured-outputs-tools',
  'agent-memory-architectures',
  'ast-policy-guardrails',
  'planning-reflection',
  'multi-agent-orchestration',
];

test('P9.4b agents-tool-use group is 6/6 LIVE with valid schemas, Pyodide sandboxes, Soundproof IR & 3D renderer contracts', async () => {
  const group = getDataAIGroupById('agents-tool-use');
  assert.ok(group);
  assert.equal(group.status, 'live');
  assert.equal(group.liveCount, 6);
  assert.equal(group.totalCount, 6);

  const topics = await loadDataAIGroupModule('agents-tool-use');
  assert.ok(topics);

  for (const id of EXPECTED_AGENT_TOPICS) {
    const topic = topics[id];
    assert.ok(topic, `Missing agents-tool-use topic: ${id}`);
    const v = validateDataAITopicModule(topic);
    assert.equal(v.valid, true, `Schema errors for ${id}: ${v.errors.join('; ')}`);
    assert.equal(topic.sandbox?.runtime, 'pyodide');

    for (const tier of DATA_AI_TIERS) {
      const defaults = getDefaultTopicParams(topic, tier);
      const sim = topic.simulate(defaults, tier);
      assert.ok(Array.isArray(sim.steps) && sim.steps.length >= 5);
      assert.ok(Array.isArray(sim.metrics) && sim.metrics.length >= 5);

      const sp = buildDataAISoundproofSpec(topic, sim, { tier });
      assert.ok(sp.incidenceMatrix.length >= 5);
      const tr = transposeSoundproofSpec(sp);
      assert.equal(tr.incidenceMatrix.length, sp.incidenceMatrix[0].length);
    }

    // Verify bespoke 3D renderer contract: factory() -> { group, sync, update, dispose }
    const rendererFactory = await loadDataAITopicRendererFactory('agents-tool-use', id);
    assert.equal(typeof rendererFactory, 'function', `Missing renderer factory for ${id}`);
    const inst = rendererFactory();
    assert.ok(inst?.group, `Renderer missing group for ${id}`);
    assert.equal(typeof inst.sync, 'function', `Renderer missing sync() for ${id}`);
    assert.equal(typeof inst.update, 'function', `Renderer missing update() for ${id}`);
    assert.equal(typeof inst.dispose, 'function', `Renderer missing dispose() for ${id}`);
    const defaultSim = topic.simulate(getDefaultTopicParams(topic, 'basic'), 'basic');
    inst.sync(defaultSim, 0);
    inst.update(1.25, false);
    inst.dispose();
  }
});

test('P9.4b All 6 Agents & Tool Use simulators model accurate domain physics and pass Predict/Fix challenges', async () => {
  const topics = await loadDataAIGroupModule('agents-tool-use');

  // 1. ReAct Loops: Unbounded + blind retries + raw dump spins (20 steps, >100K tok); Budgeted + structured errors + trim hits REACT OPTIMAL
  const react = topics['react-loops'];
  const badReact = react.simulate({ loopMode: 1, maxSteps: 20, toolErrorRetry: 0, obsTruncate: 0 }, 'advanced');
  assert.equal(badReact.runawaySpin, true);
  assert.ok(badReact.tokenCostK > 100);
  const optReactParams = { loopMode: 2, maxSteps: 6, toolErrorRetry: 1, obsTruncate: 1 };
  const optReactSim = react.simulate(optReactParams, 'advanced');
  assert.equal(optReactSim.runawaySpin, false);
  assert.ok(optReactSim.tokenCostK <= 10 && optReactSim.taskSuccessPct >= 92);
  assert.equal(optReactSim.statusLabel, 'REACT OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(react.tiers.advanced.challenge, { params: optReactParams, simResult: optReactSim }).correct,
    true
  );

  // 2. Structured Outputs & Tools: Prompt-JSON + 40 loose tools drops to 74% valid & <70% tool acc; FSM + Strict + 8 tools hits FSM GUARANTEED
  const so = topics['structured-outputs-tools'];
  const badSo = so.simulate({ decodingMode: 0, schemaStrict: 0, toolCount: 40 }, 'advanced');
  assert.equal(badSo.jsonValidPct, 74);
  assert.ok(badSo.toolSelectionAccPct < 70);
  const optSoParams = { decodingMode: 2, schemaStrict: 1, toolCount: 8 };
  const optSoSim = so.simulate(optSoParams, 'advanced');
  assert.equal(optSoSim.jsonValidPct, 100);
  assert.ok(optSoSim.toolSelectionAccPct >= 95);
  assert.equal(optSoSim.statusLabel, 'FSM GUARANTEED');
  assert.equal(
    evaluateTopicChallenge(so.tiers.advanced.challenge, { params: optSoParams, simResult: optSoSim }).correct,
    true
  );

  // 3. Agent Memory Architectures: Raw 100 turns overflows context & <30% cross-session recall; 3 tiers hit MEMORY OPTIMAL
  const mem = topics['agent-memory-architectures'];
  const badMem = mem.simulate({ workingMode: 0, episodicStore: 0, profileMemory: 0, turns: 100 }, 'advanced');
  assert.equal(badMem.ctxOverflow, true);
  assert.ok(badMem.crossSessionRecallPct < 30);
  const optMemParams = { workingMode: 1, episodicStore: 1, profileMemory: 1, turns: 100 };
  const optMemSim = mem.simulate(optMemParams, 'advanced');
  assert.equal(optMemSim.ctxOverflow, false);
  assert.ok(optMemSim.ctxTokensK <= 32 && optMemSim.crossSessionRecallPct >= 90);
  assert.equal(optMemSim.statusLabel, 'MEMORY OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(mem.tiers.advanced.challenge, { params: optMemParams, simResult: optMemSim }).correct,
    true
  );

  // 4. AST, Policy & Permission Guardrails: All off leaves 62% SQLi bypass & <25% safety; All 4 layers hit ZERO-TRUST OPTIMAL
  const ast = topics['ast-policy-guardrails'];
  const badAst = ast.simulate({ sqlGuard: 0, injectionFence: 0, permScope: 0, costCapOn: 0 }, 'advanced');
  assert.equal(badAst.sqliBypassPct, 62);
  assert.ok(badAst.safetyScorePct < 25);
  const optAstParams = { sqlGuard: 1, injectionFence: 1, permScope: 1, costCapOn: 1 };
  const optAstSim = ast.simulate(optAstParams, 'advanced');
  assert.equal(optAstSim.sqliBypassPct, 0);
  assert.equal(optAstSim.safetyScorePct, 100);
  assert.equal(optAstSim.statusLabel, 'ZERO-TRUST OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(ast.tiers.advanced.challenge, { params: optAstParams, simResult: optAstSim }).correct,
    true
  );

  // 5. Planning & Reflection: Self-critique + 6 retries hits sycophancy trap & >3.5x cost; External oracle + 2 retries hits VERIFIED OPTIMAL
  const plan = topics['planning-reflection'];
  const badPlan = plan.simulate({ planArch: 2, verifierType: 0, maxReflect: 6 }, 'advanced');
  assert.equal(badPlan.sycophancyTrap, true);
  assert.equal(badPlan.infiniteLoopRisk, true);
  assert.ok(badPlan.costMultX > 3.5);
  const optPlanParams = { planArch: 2, verifierType: 1, maxReflect: 2 };
  const optPlanSim = plan.simulate(optPlanParams, 'advanced');
  assert.ok(optPlanSim.solveRatePct >= 92 && optPlanSim.costMultX <= 2.8);
  assert.equal(optPlanSim.statusLabel, 'VERIFIED OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(plan.tiers.advanced.challenge, { params: optPlanParams, simResult: optPlanSim }).correct,
    true
  );

  // 6. Multi-Agent Orchestration: 9-agent peer chat + raw transcript + no breaker loops & >10x bloat; Supervisor + Typed State + 4 agents + Breaker hits SWARM OPTIMAL
  const ma = topics['multi-agent-orchestration'];
  const badMa = ma.simulate({ topology: 1, handoffPayload: 0, numAgents: 9, circuitBreaker: 0 }, 'advanced');
  assert.equal(badMa.loopRisk, true);
  assert.ok(badMa.contextBloatX > 10 && badMa.reliabilityPct < 45);
  const optMaParams = { topology: 2, handoffPayload: 1, numAgents: 4, circuitBreaker: 1 };
  const optMaSim = ma.simulate(optMaParams, 'advanced');
  assert.ok(optMaSim.reliabilityPct >= 93 && optMaSim.contextBloatX <= 2.0);
  assert.equal(optMaSim.statusLabel, 'SWARM OPTIMAL');
  assert.equal(
    evaluateTopicChallenge(ma.tiers.advanced.challenge, { params: optMaParams, simResult: optMaSim }).correct,
    true
  );
});

test('P9.4b All 7 non-EN lazy locale packs have 100% parity across all 6 agents-tool-use topics', async () => {
  const topics = await loadDataAIGroupModule('agents-tool-use');

  for (const locale of DATA_AI_NON_EN_LOCALES) {
    const pack = await loadDataAIGroupLocalePack('agents-tool-use', locale);
    assert.ok(pack, `Missing locale pack ${locale}`);

    for (const id of EXPECTED_AGENT_TOPICS) {
      const base = topics[id];
      assert.ok(pack[id], `Missing ${id} in agents-tool-use/${locale}.js`);
      const loc = resolveLocalizedTopic(base, pack);
      assert.ok(loc.title && loc.summary);
      assert.equal(loc.params.length, base.params.length);
      assert.equal(loc.architecture.nodes.length, base.architecture.nodes.length);

      for (const tier of DATA_AI_TIERS) {
        const bT = base.tiers[tier];
        const lT = loc.tiers[tier];
        assert.ok(lT.summary && lT.summary.length > 15, `Empty ${locale} summary for ${id}:${tier}`);
        assert.equal(lT.codeLines.length, bT.codeLines.length, `codeLines mismatch ${locale}:${id}:${tier}`);
        assert.ok(lT.challenge.prompt && lT.challenge.successFeedback && lT.challenge.hintFeedback);
        if (bT.challenge.type === 'predict') {
          for (const ch of lT.challenge.choices) {
            assert.ok(ch.label && ch.label.length > 8, `Empty choice label in ${locale}:${id}:${tier}`);
          }
        }
      }
    }
  }
});

test('P9.4b ⌘K NL Navigator routes directly to all 6 Agents & Tool Use topics', () => {
  const checks = [
    ['react loop thought action observation agent loop budget', '/data-ai/agents-tool-use/react-loops'],
    ['structured outputs constrained decoding logits masking json schema fsm', '/data-ai/agents-tool-use/structured-outputs-tools'],
    ['episodic memory agent memory working memory compaction forgetting curve', '/data-ai/agents-tool-use/agent-memory-architectures'],
    ['sqlglot ast guardrail prompt injection least-privilege agent', '/data-ai/agents-tool-use/ast-policy-guardrails'],
    ['plan-and-execute verifier-guided reflection sycophancy trap external oracle', '/data-ai/agents-tool-use/planning-reflection'],
    ['multi-agent supervisor swarm agent handoff scoped state contract', '/data-ai/agents-tool-use/multi-agent-orchestration'],
  ];
  for (const [prompt, expectedPath] of checks) {
    const res = compileNaturalLanguagePrompt(prompt);
    assert.equal(res[0].toolCalls[0].args.canonicalQuery, expectedPath, `NL route mismatch for "${prompt}"`);
  }
});
