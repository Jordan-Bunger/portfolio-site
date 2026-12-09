import { EVAL_HARNESSES_TOPIC } from './evalHarnesses.js';
import { LLM_AS_JUDGE_TOPIC } from './llmAsJudge.js';
import { FEATURE_STORES_PIT_TOPIC } from './featureStoresPitJoins.js';
import { DRIFT_DETECTION_TOPIC } from './driftDetection.js';
import { SHADOW_CANARY_ROLLOUTS_TOPIC } from './shadowCanaryRollouts.js';
import { TOKEN_BUDGETS_GUARDRAILS_TOPIC } from './tokenBudgetsCostGuardrails.js';

export const GROUP_TOPICS = {
  'eval-harnesses': EVAL_HARNESSES_TOPIC,
  'llm-as-a-judge': LLM_AS_JUDGE_TOPIC,
  'feature-stores-pit-joins': FEATURE_STORES_PIT_TOPIC,
  'drift-detection': DRIFT_DETECTION_TOPIC,
  'shadow-canary-rollouts': SHADOW_CANARY_ROLLOUTS_TOPIC,
  'token-budgets-cost-guardrails': TOKEN_BUDGETS_GUARDRAILS_TOPIC,
};

export default GROUP_TOPICS;
