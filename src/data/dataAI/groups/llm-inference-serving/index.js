import { PREFILL_VS_DECODE_TOPIC } from './prefillVsDecode.js';
import { QUANTIZATION_SERVING_TOPIC } from './quantizationFp8Int4.js';
import { CONTINUOUS_BATCHING_TOPIC } from './continuousBatching.js';
import { PAGED_ATTENTION_TOPIC } from './pagedAttention.js';
import { SPECULATIVE_DECODING_TOPIC } from './speculativeDecoding.js';
import { LATENCY_THROUGHPUT_ROUTING_TOPIC } from './latencyThroughputRouting.js';

export const GROUP_TOPICS = {
  'prefill-vs-decode': PREFILL_VS_DECODE_TOPIC,
  'quantization-fp8-int4': QUANTIZATION_SERVING_TOPIC,
  'continuous-batching': CONTINUOUS_BATCHING_TOPIC,
  'paged-attention': PAGED_ATTENTION_TOPIC,
  'speculative-decoding': SPECULATIVE_DECODING_TOPIC,
  'latency-throughput-routing': LATENCY_THROUGHPUT_ROUTING_TOPIC,
};

export default GROUP_TOPICS;
