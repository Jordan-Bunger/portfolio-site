/**
 * Per-Group Vite Dynamic Import Loader for Bespoke 3D Data & AI Topic Renderers (P9.1)
 *
 * Each group's custom Three.js topic renderers are code-split into their own chunk
 * and loaded strictly on demand when entering a DataAITopicScene.
 */

const GROUP_RENDERER_LOADERS = {
  'sql-query-internals': async () => {
    const [joins, win, cte, idx, part, cost] = await Promise.all([
      import('./sql-query-internals/joinsExecutionPlansRenderer.js'),
      import('./sql-query-internals/windowFunctionsFramesRenderer.js'),
      import('./sql-query-internals/recursiveCtesUnnestingRenderer.js'),
      import('./sql-query-internals/btreeLsmColumnarRenderer.js'),
      import('./sql-query-internals/partitioningClusteringRenderer.js'),
      import('./sql-query-internals/queryCostCardinalityRenderer.js'),
    ]);
    return {
      'joins-execution-plans': joins.createJoinsExecutionPlansRenderer,
      'window-functions-frames': win.createWindowFunctionsRenderer,
      'recursive-ctes-unnesting': cte.createRecursiveCtesRenderer,
      'btree-lsm-columnar-indexes': idx.createBtreeLsmColumnarRenderer,
      'partitioning-clustering-pushdown': part.createPartitioningClusteringRenderer,
      'query-cost-cardinality': cost.createQueryCostCardinalityRenderer,
    };
  },
  'data-modeling-warehousing': async () => {
    const [star, scd, fact, med, ice, dv] = await Promise.all([
      import('./data-modeling-warehousing/starVsSnowflakeRenderer.js'),
      import('./data-modeling-warehousing/slowlyChangingDimensionsRenderer.js'),
      import('./data-modeling-warehousing/factGranularityConformedRenderer.js'),
      import('./data-modeling-warehousing/medallionLakehouseRenderer.js'),
      import('./data-modeling-warehousing/icebergDeltaSnapshotsRenderer.js'),
      import('./data-modeling-warehousing/dataVaultTradeoffsRenderer.js'),
    ]);
    return {
      'star-vs-snowflake-schemas': star.createStarVsSnowflakeRenderer,
      'slowly-changing-dimensions': scd.createScdRenderer,
      'fact-granularity-conformed': fact.createFactGranularityRenderer,
      'medallion-lakehouse': med.createMedallionLakehouseRenderer,
      'iceberg-delta-snapshots': ice.createIcebergDeltaRenderer,
      'data-vault-tradeoffs': dv.createDataVaultRenderer,
    };
  },
  'distributed-compute': async () => {
    const [mr, dag, shuf, skew, bhj, aqe] = await Promise.all([
      import('./distributed-compute/mapreduceCombinerRenderer.js'),
      import('./distributed-compute/sparkDagsRenderer.js'),
      import('./distributed-compute/narrowVsWideShufflesRenderer.js'),
      import('./distributed-compute/dataSkewSaltingRenderer.js'),
      import('./distributed-compute/broadcastVsSortMergeRenderer.js'),
      import('./distributed-compute/spillMemoryAqeRenderer.js'),
    ]);
    return {
      'mapreduce-combiner-mechanics': mr.createMapReduceCombinerRenderer,
      'spark-logical-physical-dags': dag.createSparkDagsRenderer,
      'narrow-vs-wide-shuffles': shuf.createNarrowVsWideRenderer,
      'data-skew-salting': skew.createDataSkewRenderer,
      'broadcast-vs-sort-merge': bhj.createBroadcastVsSmjRenderer,
      'spill-memory-aqe': aqe.createSpillMemoryAqeRenderer,
    };
  },
  'streaming-pipelines': async () => {
    const [kafka, cg, wm, win, eos, cdc] = await Promise.all([
      import('./streaming-pipelines/kafkaPartitionsOffsetsRenderer.js'),
      import('./streaming-pipelines/consumerGroupsRebalancingRenderer.js'),
      import('./streaming-pipelines/eventTimeWatermarksRenderer.js'),
      import('./streaming-pipelines/windowsLateDataRenderer.js'),
      import('./streaming-pipelines/exactlyOnceIdempotenceRenderer.js'),
      import('./streaming-pipelines/cdcOutboxPatternRenderer.js'),
    ]);
    return {
      'kafka-partitions-offsets': kafka.createKafkaPartitionsRenderer,
      'consumer-groups-rebalancing': cg.createConsumerGroupsRenderer,
      'event-time-watermarks': wm.createEventTimeWatermarksRenderer,
      'windows-late-data': win.createWindowsLateDataRenderer,
      'exactly-once-idempotence': eos.createExactlyOnceRenderer,
      'cdc-outbox-pattern': cdc.createCdcOutboxRenderer,
    };
  },
  'orchestration-quality': async () => {
    const [dag, wap, bf, dc, lin, brk] = await Promise.all([
      import('./orchestration-quality/dagSchedulingRenderer.js'),
      import('./orchestration-quality/idempotencyAtomicSwapsRenderer.js'),
      import('./orchestration-quality/backfillsPartitionRerunsRenderer.js'),
      import('./orchestration-quality/dataContractsSchemasRenderer.js'),
      import('./orchestration-quality/columnLineageImpactRenderer.js'),
      import('./orchestration-quality/freshnessSlasBreakersRenderer.js'),
    ]);
    return {
      'dag-scheduling-dynamic-tasks': dag.createDagSchedulingRenderer,
      'idempotency-atomic-swaps': wap.createIdempotencyWapRenderer,
      'backfills-partition-reruns': bf.createBackfillsRenderer,
      'data-contracts-schemas': dc.createDataContractsRenderer,
      'column-lineage-impact': lin.createColumnLineageRenderer,
      'freshness-slas-breakers': brk.createFreshnessBreakersRenderer,
    };
  },
  'classical-ml': async () => {
    const [lin, dt, rf, gbdt, bv, pca] = await Promise.all([
      import('./classical-ml/linearLogisticGeometryRenderer.js'),
      import('./classical-ml/decisionTreesSplittingRenderer.js'),
      import('./classical-ml/baggingRandomForestsRenderer.js'),
      import('./classical-ml/gradientBoostedTreesRenderer.js'),
      import('./classical-ml/biasVarianceRegularizationRenderer.js'),
      import('./classical-ml/pcaUmapClusteringRenderer.js'),
    ]);
    return {
      'linear-logistic-geometry': lin.createLinearLogisticRenderer,
      'decision-trees-splitting': dt.createDecisionTreesRenderer,
      'bagging-random-forests': rf.createBaggingForestsRenderer,
      'gradient-boosted-trees': gbdt.createGbdtRenderer,
      'bias-variance-regularization': bv.createBiasVarianceRenderer,
      'pca-umap-clustering': pca.createPcaUmapRenderer,
    };
  },
  'optimization-evaluation': async () => {
    const [gd, adam, land, roc, cal, cv] = await Promise.all([
      import('./optimization-evaluation/gradientDescentSchedulesRenderer.js'),
      import('./optimization-evaluation/momentumRmspropAdamRenderer.js'),
      import('./optimization-evaluation/lossLandscapesConditioningRenderer.js'),
      import('./optimization-evaluation/rocPrThresholdTradeoffsRenderer.js'),
      import('./optimization-evaluation/calibrationBrierEceRenderer.js'),
      import('./optimization-evaluation/crossValidationLeakageRenderer.js'),
    ]);
    return {
      'gradient-descent-schedules': gd.createGradientSchedulesRenderer,
      'momentum-rmsprop-adam': adam.createMomentumAdamRenderer,
      'loss-landscapes-conditioning': land.createLossLandscapesRenderer,
      'roc-pr-threshold-tradeoffs': roc.createRocPrRenderer,
      'calibration-brier-ece': cal.createCalibrationRenderer,
      'cross-validation-leakage': cv.createCvLeakageRenderer,
    };
  },
  'deep-learning': async () => {
    const [bp, act, norm, res, conv, ssm] = await Promise.all([
      import('./deep-learning/backpropAutodiffRenderer.js'),
      import('./deep-learning/activationsGradientsInitRenderer.js'),
      import('./deep-learning/normBatchLayerRmsRenderer.js'),
      import('./deep-learning/residualSkipHighwaysRenderer.js'),
      import('./deep-learning/convolutionsReceptiveFieldsRenderer.js'),
      import('./deep-learning/recurrentSsmSequencesRenderer.js'),
    ]);
    return {
      'backprop-autodiff': bp.createBackpropAutodiffRenderer,
      'activations-gradients-init': act.createActivationsInitRenderer,
      'norm-batch-layer-rms': norm.createNormLayersRenderer,
      'residual-skip-highways': res.createResidualHighwaysRenderer,
      'convolutions-receptive-fields': conv.createConvolutionsRenderer,
      'recurrent-ssm-sequences': ssm.createRecurrentSsmRenderer,
    };
  },
  'transformers-attention': async () => {
    const [bpe, rope, attn, gqa, kv, flash] = await Promise.all([
      import('./transformers-attention/bpeUnigramTokenizationRenderer.js'),
      import('./transformers-attention/positionalRopeAlibiRenderer.js'),
      import('./transformers-attention/scaledDotProductAttentionRenderer.js'),
      import('./transformers-attention/causalMaskingGqaMqaRenderer.js'),
      import('./transformers-attention/kvCacheMemoryBottlenecksRenderer.js'),
      import('./transformers-attention/flashAttentionSramRenderer.js'),
    ]);
    return {
      'bpe-unigram-tokenization': bpe.createBpeTokenizationRenderer,
      'positional-rope-alibi': rope.createPositionalRopeRenderer,
      'scaled-dot-product-attention': attn.createScaledAttentionRenderer,
      'causal-masking-gqa-mqa': gqa.createCausalGqaRenderer,
      'kv-cache-memory-bottlenecks': kv.createKvCacheBottlenecksRenderer,
      'flash-attention-sram': flash.createFlashAttentionRenderer,
    };
  },
  'retrieval-rag': async () => {
    const [chunk, dense, hnsw, hybrid, cross, ground] = await Promise.all([
      import('./retrieval-rag/chunkingStrategiesRenderer.js'),
      import('./retrieval-rag/denseVsSparseRetrievalRenderer.js'),
      import('./retrieval-rag/hnswIvfVectorIndexesRenderer.js'),
      import('./retrieval-rag/hybridRagPipelineRenderer.js'),
      import('./retrieval-rag/crossEncoderRerankingRenderer.js'),
      import('./retrieval-rag/groundednessRagFailuresRenderer.js'),
    ]);
    return {
      'chunking-strategies': chunk.createChunkingStrategiesRenderer,
      'dense-vs-sparse-retrieval': dense.createDenseVsSparseRenderer,
      'hnsw-ivf-vector-indexes': hnsw.createHnswIvfRenderer,
      'hybrid-rag-pipeline': hybrid.createHybridRagRenderer,
      'cross-encoder-reranking': cross.createCrossEncoderRerankingRenderer,
      'groundedness-rag-failures': ground.createGroundednessRagRenderer,
    };
  },
  'agents-tool-use': async () => {
    const [react, struct, mem, ast, plan, multi] = await Promise.all([
      import('./agents-tool-use/reactLoopsRenderer.js'),
      import('./agents-tool-use/structuredOutputsToolsRenderer.js'),
      import('./agents-tool-use/agentMemoryArchitecturesRenderer.js'),
      import('./agents-tool-use/astPolicyGuardrailsRenderer.js'),
      import('./agents-tool-use/planningReflectionRenderer.js'),
      import('./agents-tool-use/multiAgentOrchestrationRenderer.js'),
    ]);
    return {
      'react-loops': react.createReactLoopsRenderer,
      'structured-outputs-tools': struct.createStructuredOutputsRenderer,
      'agent-memory-architectures': mem.createAgentMemoryRenderer,
      'ast-policy-guardrails': ast.createAstGuardrailsRenderer,
      'planning-reflection': plan.createPlanningReflectionRenderer,
      'multi-agent-orchestration': multi.createMultiAgentRenderer,
    };
  },
  'post-training-adaptation': async () => {
    const [sft, lora, qlora, rlhf, dpo, synth] = await Promise.all([
      import('./post-training-adaptation/sftInstructionFormattingRenderer.js'),
      import('./post-training-adaptation/loraGeometryRenderer.js'),
      import('./post-training-adaptation/qloraNf4Renderer.js'),
      import('./post-training-adaptation/rlhfRewardModelsRenderer.js'),
      import('./post-training-adaptation/dpoGrpoAlignmentRenderer.js'),
      import('./post-training-adaptation/syntheticDistillationRenderer.js'),
    ]);
    return {
      'sft-instruction-formatting': sft.createSftFormattingRenderer,
      'lora-geometry': lora.createLoraGeometryRenderer,
      'qlora-nf4': qlora.createQloraNf4Renderer,
      'rlhf-reward-models': rlhf.createRlhfRewardRenderer,
      'dpo-grpo-alignment': dpo.createDpoGrpoRenderer,
      'synthetic-distillation': synth.createSyntheticDistillationRenderer,
    };
  },
  'llm-inference-serving': async () => {
    const [pvd, quant, batch, paged, spec, route] = await Promise.all([
      import('./llm-inference-serving/prefillVsDecodeRenderer.js'),
      import('./llm-inference-serving/quantizationFp8Int4Renderer.js'),
      import('./llm-inference-serving/continuousBatchingRenderer.js'),
      import('./llm-inference-serving/pagedAttentionRenderer.js'),
      import('./llm-inference-serving/speculativeDecodingRenderer.js'),
      import('./llm-inference-serving/latencyThroughputRoutingRenderer.js'),
    ]);
    return {
      'prefill-vs-decode': pvd.createPrefillVsDecodeRenderer,
      'quantization-fp8-int4': quant.createQuantizationServingRenderer,
      'continuous-batching': batch.createContinuousBatchingRenderer,
      'paged-attention': paged.createPagedAttentionRenderer,
      'speculative-decoding': spec.createSpeculativeDecodingRenderer,
      'latency-throughput-routing': route.createLatencyThroughputRenderer,
    };
  },
  'production-mlops': async () => {
    const [ev, judge, pit, drift, canary, budget] = await Promise.all([
      import('./production-mlops/evalHarnessesRenderer.js'),
      import('./production-mlops/llmAsJudgeRenderer.js'),
      import('./production-mlops/featureStoresPitJoinsRenderer.js'),
      import('./production-mlops/driftDetectionRenderer.js'),
      import('./production-mlops/shadowCanaryRolloutsRenderer.js'),
      import('./production-mlops/tokenBudgetsCostGuardrailsRenderer.js'),
    ]);
    return {
      'eval-harnesses': ev.createEvalHarnessesRenderer,
      'llm-as-a-judge': judge.createLlmAsJudgeRenderer,
      'feature-stores-pit-joins': pit.createFeatureStoresPitRenderer,
      'drift-detection': drift.createDriftDetectionRenderer,
      'shadow-canary-rollouts': canary.createShadowCanaryRenderer,
      'token-budgets-cost-guardrails': budget.createTokenBudgetsRenderer,
    };
  },
};

const _cache = new Map();

export async function loadDataAITopicRendererFactory(groupId, topicId) {
  const g = String(groupId || '').trim().toLowerCase();
  const t = String(topicId || '').trim().toLowerCase();
  if (!GROUP_RENDERER_LOADERS[g]) return null;

  let map = _cache.get(g);
  if (!map) {
    map = await GROUP_RENDERER_LOADERS[g]();
    _cache.set(g, map);
  }
  return map?.[t] || null;
}
