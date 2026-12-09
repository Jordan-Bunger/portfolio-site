/**
 * Per-Group Vite Dynamic Import Loader for Data & AI Encyclopedia (P9.1)
 *
 * Ensures heavy topic simulators, 3-tier code definitions, and sandbox specs
 * are code-split cleanly per group and loaded strictly on demand.
 */

const GROUP_MODULE_LOADERS = {
  'sql-query-internals': () => import('./sql-query-internals/index.js'),
  'data-modeling-warehousing': () => import('./data-modeling-warehousing/index.js'),
  'distributed-compute': () => import('./distributed-compute/index.js'),
  'streaming-pipelines': () => import('./streaming-pipelines/index.js'),
  'orchestration-quality': () => import('./orchestration-quality/index.js'),
  'classical-ml': () => import('./classical-ml/index.js'),
  'optimization-evaluation': () => import('./optimization-evaluation/index.js'),
  'deep-learning': () => import('./deep-learning/index.js'),
  'transformers-attention': () => import('./transformers-attention/index.js'),
  'retrieval-rag': () => import('./retrieval-rag/index.js'),
  'agents-tool-use': () => import('./agents-tool-use/index.js'),
  'post-training-adaptation': () => import('./post-training-adaptation/index.js'),
  'llm-inference-serving': () => import('./llm-inference-serving/index.js'),
  'production-mlops': () => import('./production-mlops/index.js'),
};

const _groupCache = new Map();

export function hasLoadedGroupImplementation(groupId) {
  return Boolean(GROUP_MODULE_LOADERS[groupId]);
}

export async function loadDataAIGroupModule(groupId) {
  const key = String(groupId || '').trim().toLowerCase();
  if (!GROUP_MODULE_LOADERS[key]) return null;
  if (_groupCache.has(key)) return _groupCache.get(key);
  const mod = await GROUP_MODULE_LOADERS[key]();
  const topics = mod.GROUP_TOPICS || mod.default || {};
  _groupCache.set(key, topics);
  return topics;
}

export async function loadDataAITopicModule(groupId, topicId) {
  const groupTopics = await loadDataAIGroupModule(groupId);
  if (!groupTopics) return null;
  return groupTopics[String(topicId || '').trim().toLowerCase()] || null;
}
