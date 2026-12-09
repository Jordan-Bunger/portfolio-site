/**
 * Lazy Per-(Group, Locale) Topic Pack Loader for 100% 8-Locale Parity (P9.1)
 *
 * English (`en`) lives canonically inside each lazy group module (`groups/<group>/index.js`).
 * Non-English locales (`de`, `es`, `fr`, `pt-BR`, `ja`, `zh-Hans`, `ko`) are dynamically
 * code-split per `(groupId, locale)` so only the active user's language for the active group
 * is fetched on demand, with deterministic schema merging & parity verification.
 */

export const DATA_AI_NON_EN_LOCALES = Object.freeze([
  'de',
  'es',
  'fr',
  'pt-BR',
  'ja',
  'zh-Hans',
  'ko',
]);

const LOCALE_PACK_LOADERS = {
  'sql-query-internals': {
    de: () => import('./sql-query-internals/de.js'),
    es: () => import('./sql-query-internals/es.js'),
    fr: () => import('./sql-query-internals/fr.js'),
    'pt-BR': () => import('./sql-query-internals/pt-BR.js'),
    ja: () => import('./sql-query-internals/ja.js'),
    'zh-Hans': () => import('./sql-query-internals/zh-Hans.js'),
    ko: () => import('./sql-query-internals/ko.js'),
  },
  'data-modeling-warehousing': {
    de: () => import('./data-modeling-warehousing/de.js'),
    es: () => import('./data-modeling-warehousing/es.js'),
    fr: () => import('./data-modeling-warehousing/fr.js'),
    'pt-BR': () => import('./data-modeling-warehousing/pt-BR.js'),
    ja: () => import('./data-modeling-warehousing/ja.js'),
    'zh-Hans': () => import('./data-modeling-warehousing/zh-Hans.js'),
    ko: () => import('./data-modeling-warehousing/ko.js'),
  },
  'distributed-compute': {
    de: () => import('./distributed-compute/de.js'),
    es: () => import('./distributed-compute/es.js'),
    fr: () => import('./distributed-compute/fr.js'),
    'pt-BR': () => import('./distributed-compute/pt-BR.js'),
    ja: () => import('./distributed-compute/ja.js'),
    'zh-Hans': () => import('./distributed-compute/zh-Hans.js'),
    ko: () => import('./distributed-compute/ko.js'),
  },
  'streaming-pipelines': {
    de: () => import('./streaming-pipelines/de.js'),
    es: () => import('./streaming-pipelines/es.js'),
    fr: () => import('./streaming-pipelines/fr.js'),
    'pt-BR': () => import('./streaming-pipelines/pt-BR.js'),
    ja: () => import('./streaming-pipelines/ja.js'),
    'zh-Hans': () => import('./streaming-pipelines/zh-Hans.js'),
    ko: () => import('./streaming-pipelines/ko.js'),
  },
  'orchestration-quality': {
    de: () => import('./orchestration-quality/de.js'),
    es: () => import('./orchestration-quality/es.js'),
    fr: () => import('./orchestration-quality/fr.js'),
    'pt-BR': () => import('./orchestration-quality/pt-BR.js'),
    ja: () => import('./orchestration-quality/ja.js'),
    'zh-Hans': () => import('./orchestration-quality/zh-Hans.js'),
    ko: () => import('./orchestration-quality/ko.js'),
  },
  'classical-ml': {
    de: () => import('./classical-ml/de.js'),
    es: () => import('./classical-ml/es.js'),
    fr: () => import('./classical-ml/fr.js'),
    'pt-BR': () => import('./classical-ml/pt-BR.js'),
    ja: () => import('./classical-ml/ja.js'),
    'zh-Hans': () => import('./classical-ml/zh-Hans.js'),
    ko: () => import('./classical-ml/ko.js'),
  },
  'optimization-evaluation': {
    de: () => import('./optimization-evaluation/de.js'),
    es: () => import('./optimization-evaluation/es.js'),
    fr: () => import('./optimization-evaluation/fr.js'),
    'pt-BR': () => import('./optimization-evaluation/pt-BR.js'),
    ja: () => import('./optimization-evaluation/ja.js'),
    'zh-Hans': () => import('./optimization-evaluation/zh-Hans.js'),
    ko: () => import('./optimization-evaluation/ko.js'),
  },
  'deep-learning': {
    de: () => import('./deep-learning/de.js'),
    es: () => import('./deep-learning/es.js'),
    fr: () => import('./deep-learning/fr.js'),
    'pt-BR': () => import('./deep-learning/pt-BR.js'),
    ja: () => import('./deep-learning/ja.js'),
    'zh-Hans': () => import('./deep-learning/zh-Hans.js'),
    ko: () => import('./deep-learning/ko.js'),
  },
  'transformers-attention': {
    de: () => import('./transformers-attention/de.js'),
    es: () => import('./transformers-attention/es.js'),
    fr: () => import('./transformers-attention/fr.js'),
    'pt-BR': () => import('./transformers-attention/pt-BR.js'),
    ja: () => import('./transformers-attention/ja.js'),
    'zh-Hans': () => import('./transformers-attention/zh-Hans.js'),
    ko: () => import('./transformers-attention/ko.js'),
  },
  'retrieval-rag': {
    de: () => import('./retrieval-rag/de.js'),
    es: () => import('./retrieval-rag/es.js'),
    fr: () => import('./retrieval-rag/fr.js'),
    'pt-BR': () => import('./retrieval-rag/pt-BR.js'),
    ja: () => import('./retrieval-rag/ja.js'),
    'zh-Hans': () => import('./retrieval-rag/zh-Hans.js'),
    ko: () => import('./retrieval-rag/ko.js'),
  },
  'agents-tool-use': {
    de: () => import('./agents-tool-use/de.js'),
    es: () => import('./agents-tool-use/es.js'),
    fr: () => import('./agents-tool-use/fr.js'),
    'pt-BR': () => import('./agents-tool-use/pt-BR.js'),
    ja: () => import('./agents-tool-use/ja.js'),
    'zh-Hans': () => import('./agents-tool-use/zh-Hans.js'),
    ko: () => import('./agents-tool-use/ko.js'),
  },
  'post-training-adaptation': {
    de: () => import('./post-training-adaptation/de.js'),
    es: () => import('./post-training-adaptation/es.js'),
    fr: () => import('./post-training-adaptation/fr.js'),
    'pt-BR': () => import('./post-training-adaptation/pt-BR.js'),
    ja: () => import('./post-training-adaptation/ja.js'),
    'zh-Hans': () => import('./post-training-adaptation/zh-Hans.js'),
    ko: () => import('./post-training-adaptation/ko.js'),
  },
  'llm-inference-serving': {
    de: () => import('./llm-inference-serving/de.js'),
    es: () => import('./llm-inference-serving/es.js'),
    fr: () => import('./llm-inference-serving/fr.js'),
    'pt-BR': () => import('./llm-inference-serving/pt-BR.js'),
    ja: () => import('./llm-inference-serving/ja.js'),
    'zh-Hans': () => import('./llm-inference-serving/zh-Hans.js'),
    ko: () => import('./llm-inference-serving/ko.js'),
  },
  'production-mlops': {
    de: () => import('./production-mlops/de.js'),
    es: () => import('./production-mlops/es.js'),
    fr: () => import('./production-mlops/fr.js'),
    'pt-BR': () => import('./production-mlops/pt-BR.js'),
    ja: () => import('./production-mlops/ja.js'),
    'zh-Hans': () => import('./production-mlops/zh-Hans.js'),
    ko: () => import('./production-mlops/ko.js'),
  },
};

const _cache = new Map();

export async function loadDataAIGroupLocalePack(groupId, locale) {
  const g = String(groupId || '').trim().toLowerCase();
  const loc = String(locale || 'en').trim();
  if (!g || loc === 'en') return null;

  const groupLoaders = LOCALE_PACK_LOADERS[g];
  const loader = groupLoaders?.[loc];
  if (!loader) return null;

  const cacheKey = `${g}::${loc}`;
  if (_cache.has(cacheKey)) return _cache.get(cacheKey);
  const mod = await loader();
  const pack = mod.default || mod.PACK || null;
  _cache.set(cacheKey, pack);
  return pack;
}

/**
 * Merges a localized topic overlay onto a canonical English topic object non-destructively.
 */
export function resolveLocalizedTopic(topic, groupPack) {
  if (!topic) return null;
  const loc = groupPack?.[topic.id];
  if (!loc) return topic;

  const mergedParams = (topic.params || []).map((p) => {
    const pLoc = loc.params?.[p.id];
    if (!pLoc) return p;
    return {
      ...p,
      label: pLoc.label || p.label,
      options: Array.isArray(p.options)
        ? p.options.map((opt) => ({
            ...opt,
            label: pLoc.options?.[String(opt.value)] || opt.label,
          }))
        : p.options,
    };
  });

  const mergedArch = topic.architecture
    ? {
        ...topic.architecture,
        title: loc.architecture?.title || topic.architecture.title,
        nodes: (topic.architecture.nodes || []).map((n) => {
          const nLoc = loc.architecture?.nodes?.[n.id];
          return nLoc
            ? { ...n, label: nLoc.label || n.label, role: nLoc.role || n.role }
            : n;
        }),
      }
    : topic.architecture;

  const mergedTiers = {};
  for (const tierKey of ['basic', 'intermediate', 'advanced']) {
    const baseT = topic.tiers?.[tierKey];
    const locT = loc.tiers?.[tierKey];
    if (!baseT) continue;
    if (!locT) {
      mergedTiers[tierKey] = baseT;
      continue;
    }
    const baseCh = baseT.challenge;
    const locCh = locT.challenge;
    mergedTiers[tierKey] = {
      ...baseT,
      summary: locT.summary || baseT.summary,
      codeLines:
        Array.isArray(locT.codeLines) && locT.codeLines.length === baseT.codeLines.length
          ? locT.codeLines
          : baseT.codeLines,
      challenge: baseCh
        ? {
            ...baseCh,
            prompt: locCh?.prompt || baseCh.prompt,
            successFeedback: locCh?.successFeedback || baseCh.successFeedback,
            hintFeedback: locCh?.hintFeedback || baseCh.hintFeedback,
            choices: Array.isArray(baseCh.choices)
              ? baseCh.choices.map((c) => ({
                  ...c,
                  label: locCh?.choices?.[c.id] || c.label,
                }))
              : baseCh.choices,
          }
        : baseCh,
    };
  }

  return {
    ...topic,
    title: loc.title || topic.fallbackTitle,
    summary: loc.summary || topic.fallbackSummary,
    params: mergedParams,
    architecture: mergedArch,
    tiers: mergedTiers,
    stepLabels: loc.stepLabels || null,
  };
}
