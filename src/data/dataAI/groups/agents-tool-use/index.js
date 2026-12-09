/**
 * Wave 3 — Agents & Tool Use (`agents-tool-use`)
 * Lazy-loaded via Vite dynamic import() in `src/data/dataAI/groups/loader.js`.
 */
import { REACT_LOOPS_TOPIC } from './reactLoops.js';
import { STRUCTURED_OUTPUTS_TOOLS_TOPIC } from './structuredOutputsTools.js';
import { AGENT_MEMORY_ARCHITECTURES_TOPIC } from './agentMemoryArchitectures.js';
import { AST_POLICY_GUARDRAILS_TOPIC } from './astPolicyGuardrails.js';
import { PLANNING_REFLECTION_TOPIC } from './planningReflection.js';
import { MULTI_AGENT_ORCHESTRATION_TOPIC } from './multiAgentOrchestration.js';

export const GROUP_TOPICS = {
  'react-loops': REACT_LOOPS_TOPIC,
  'structured-outputs-tools': STRUCTURED_OUTPUTS_TOOLS_TOPIC,
  'agent-memory-architectures': AGENT_MEMORY_ARCHITECTURES_TOPIC,
  'ast-policy-guardrails': AST_POLICY_GUARDRAILS_TOPIC,
  'planning-reflection': PLANNING_REFLECTION_TOPIC,
  'multi-agent-orchestration': MULTI_AGENT_ORCHESTRATION_TOPIC,
};

export default GROUP_TOPICS;
