/**
 * Wave 3 — LLM Inference & Serving: PagedAttention & Block Tables (`paged-attention`)
 */

export function simulatePagedAttention(rawParams = {}, tier = 'basic') {
  const kvAllocMode = Math.max(0, Math.min(1, Math.round(Number(rawParams.kvAllocMode ?? 1))));
  const blockSizeTok = Math.max(0, Math.min(1, Math.round(Number(rawParams.blockSizeTok ?? 0))));
  const prefixCow = Math.max(0, Math.min(1, Math.round(Number(rawParams.prefixCow ?? 1))));
  const concurrentReqs = Math.max(8, Math.min(128, Math.round(Number(rawParams.concurrentReqs ?? 64))));

  const fragWastePct = kvAllocMode === 0 ? 68.0 : blockSizeTok === 0 ? 3.5 : 24.0;
  const prefixSavingsPct = kvAllocMode === 1 && prefixCow === 1 ? 42 : 0;
  const maxSupportedBatch =
    kvAllocMode === 0 ? 22 : Math.round((blockSizeTok === 0 ? 84 : 58) * (prefixCow ? 1.45 : 1.0));
  const kvOom = concurrentReqs > maxSupportedBatch;

  const statusLabel = kvOom
    ? 'KV FRAG OOM!'
    : kvAllocMode === 0
    ? 'CONTIGUOUS WASTE!'
    : blockSizeTok === 1
    ? 'INTERNAL FRAG!'
    : kvAllocMode === 1 && blockSizeTok === 0 && prefixCow === 1 && !kvOom
    ? 'PAGED OPTIMAL'
    : 'PAGING TUNING';

  const steps = [
    {
      index: 0,
      id: 'logical',
      label: `Receive ${concurrentReqs} Concurrent Sequences (Unknown Final Lengths)`,
      codeLine: 1,
      archNodeId: 'logical',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.74,
      durationMult: 0.9,
      visualPhase: 'logical',
      detail: 'Because output length is unknown upfront, naive allocators must reserve worst-case max_seq_len per request!',
    },
    {
      index: 1,
      id: 'table',
      label: kvAllocMode
        ? 'Map Logical KV Blocks → Non-Contiguous Physical HBM Pages via Block Table'
        : `Reserve Contiguous Max-Len Slabs (${fragWastePct}% Memory Fragmentation!)`,
      codeLine: 2,
      archNodeId: 'table',
      soundEvent: kvAllocMode ? 'index' : 'spill',
      activeChannels: [0, 1],
      intensity: kvAllocMode ? 0.82 : 0.96,
      durationMult: 0.95,
      visualPhase: 'table',
      detail: kvAllocMode
        ? 'Just like OS virtual memory, logical KV indices stay contiguous while physical blocks scatter anywhere in free HBM.'
        : 'Contiguous reservation strands 68% of KV VRAM in unused reserved tails and external fragmentation gaps!',
    },
    {
      index: 2,
      id: 'pool',
      label:
        blockSizeTok === 0
          ? `Allocate Fixed 16-Token Pages On-Demand (${fragWastePct}% Internal Waste)`
          : `Oversized 256-Token Pages (${fragWastePct}% Tail Waste Inside Last Page!)`,
      codeLine: 3,
      archNodeId: 'pool',
      soundEvent: blockSizeTok === 0 && kvAllocMode ? 'transform' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'pool',
      detail:
        blockSizeTok === 0
          ? '16-token blocks keep internal fragmentation under 4% while preserving coalesced GPU memory reads.'
          : '256-token blocks waste half a page per sequence on average, shrinking max batch capacity!',
    },
    {
      index: 3,
      id: 'cow',
      label:
        kvAllocMode && prefixCow
          ? `Share System Prompt Pages via Copy-on-Write (${prefixSavingsPct}% KV Saved)`
          : 'Duplicate Identical System Prompt KV Across Every Request (0% Shared)',
      codeLine: 4,
      archNodeId: 'cow',
      soundEvent: kvAllocMode && prefixCow ? 'attention' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.86,
      durationMult: 1.0,
      visualPhase: 'cow',
      detail:
        kvAllocMode && prefixCow
          ? 'Multiple requests point their logical page 0..k entries at the exact same physical prefix blocks with ref-counts.'
          : 'Without CoW prefix sharing, 96 agents duplicate the same 4K system prompt 96 times in VRAM!',
    },
    {
      index: 4,
      id: 'eval',
      label: `KV Memory Pool: ${concurrentReqs}/${maxSupportedBatch} Reqs · ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'PAGED OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `Frag Waste = ${fragWastePct}% · Max Batch = ${maxSupportedBatch} · Prefix Saved = ${prefixSavingsPct}%.`,
    },
  ];

  return {
    kvAllocMode,
    blockSizeTok,
    prefixCow,
    concurrentReqs,
    fragWastePct,
    prefixSavingsPct,
    maxSupportedBatch,
    kvOom,
    statusLabel,
    audioChannels: ['Logical KV', 'Block Table', '16-Tok Pool', 'Prefix CoW', 'Batch Gate'],
    metrics: [
      { id: 'frag', label: 'KV Frag Waste', value: `${fragWastePct}%` },
      { id: 'cap', label: 'Max Batch', value: `${maxSupportedBatch}` },
      { id: 'cow', label: 'Prefix Saved', value: `${prefixSavingsPct}%` },
      { id: 'oom', label: 'KV Pool', value: kvOom ? 'OOM!' : 'Healthy' },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const PAGED_ATTENTION_TOPIC = {
  id: 'paged-attention',
  groupId: 'llm-inference-serving',
  wave: 3,
  accent: '#f59e0b',
  codeLang: 'python',
  fallbackTitle: 'PagedAttention & Block Tables',
  fallbackSummary:
    'Watch an OS-style 3D Virtual Block Table scatter non-contiguous 16-token KV pages across HBM, slashing 68% fragmentation waste to 3.5% and sharing prefixes via Copy-on-Write.',
  params: [
    {
      id: 'kvAllocMode',
      label: 'KV-Cache Allocator',
      kind: 'enum',
      options: [
        { value: 0, label: 'Contiguous Max-Len (68% Waste!)' },
        { value: 1, label: 'PagedAttention Virtual Blocks' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'blockSizeTok',
      label: 'KV Page Block Size',
      kind: 'enum',
      options: [
        { value: 0, label: '16 Tokens / Page (3.5% Waste)' },
        { value: 1, label: '256 Tokens / Page (24% Waste)' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 1 },
    },
    {
      id: 'prefixCow',
      label: 'Copy-on-Write Prefix Sharing',
      kind: 'enum',
      options: [
        { value: 0, label: 'Off (Duplicate Prompts)' },
        { value: 1, label: 'On (Ref-Counted Shared Pages)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'concurrentReqs',
      label: 'Concurrent Active Requests',
      kind: 'range',
      min: 8,
      max: 128,
      step: 8,
      default: 64,
      tierDefaults: { basic: 64, intermediate: 32, advanced: 96 },
    },
  ],
  architecture: {
    title: 'vLLM PagedAttention: Logical KV Blocks → Block Table → Non-Contiguous Physical HBM + CoW',
    nodes: [
      { id: 'logical', label: 'Logical KV Views', role: 'Contiguous per-request token index space', pos: [-2.8, 0.35, 0], accent: '#38bdf8' },
      { id: 'table', label: 'Per-Seq Block Table', role: 'Maps logical page i → physical HBM frame', pos: [-1.4, -0.35, 0.2], accent: '#fbbf24' },
      { id: 'pool', label: '16-Tok Physical Pool', role: 'On-demand allocation · 3.5% internal waste', pos: [0, 0.45, -0.15], accent: '#a78bfa' },
      { id: 'cow', label: 'Prefix Copy-on-Write', role: 'Ref-counted shared system prompt frames', pos: [1.4, -0.35, 0.2], accent: '#f59e0b' },
      { id: 'eval', label: '122 Max Batch (5.5×)', role: 'Zero external frag · 42% prefix savings', pos: [2.8, 0.3, 0], accent: '#34d399' },
    ],
    edges: [
      ['logical', 'table'],
      ['table', 'pool'],
      ['pool', 'cow'],
      ['cow', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'PagedAttention borrows OS virtual memory paging: it splits each request’s KV-cache into fixed 16-token blocks stored non-contiguously in HBM, cutting memory waste from 68% to <4%.',
      codeLines: [
        '# PagedAttention: OS virtual paging + Copy-on-Write prefix blocks',
        'block_table[req_id] = [phys_shared_p0, phys_shared_p1, alloc_free_block()]',
        'for logical_blk, phys_id in enumerate(block_table[req_id]):',
        '    k_blk, v_blk = physical_kv_pool[phys_id]  # Non-contiguous gather!',
        '    attn_out = paged_attention_kernel(q, k_blk, v_blk)',
        '# Slashes KV fragmentation 68% -> 3.5% and unlocks 5.5x larger batches!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'How does PagedAttention eliminate the ~68% KV-cache memory waste of contiguous pre-allocation?',
        choices: [
          {
            id: 'virtual_pages',
            label: 'It partitions KV-cache into small fixed-size pages allocated on demand via a logical-to-physical block table, removing reserved-tail & external fragmentation',
          },
          {
            id: 'shrink_heads',
            label: 'It deletes 70% of the transformer attention heads before serving',
          },
          {
            id: 'disk_swap',
            label: 'It writes every token’s KV vectors directly to an SSD drive instead of GPU HBM',
          },
        ],
        correctChoiceId: 'virtual_pages',
        successFeedback: 'Bullseye! Virtual block tables eliminate external fragmentation AND enable Copy-on-Write prefix sharing!',
        hintFeedback: 'Compare Contiguous Max-Len (68% Waste!) vs PagedAttention Virtual Blocks (3.5% Waste)!',
      },
    },
    intermediate: {
      summary:
        'Contiguous pre-allocation caps max batch at 22 and OOMs on 32 concurrent requests! Switch to PagedAttention Virtual Blocks (16-tok pages) to reach Healthy pool & Waste <= 5%.',
      codeLines: [
        '# Switch from Contiguous Pre-Allocation -> PagedAttention (16-tok pages)',
        'kv_mgr = PagedBlockManager(block_size=16, num_gpu_blocks=4096)',
        'for req in active_32_reqs:',
        '    kv_mgr.allocate_on_demand(req)  # Allocates only needed 16-tok frames',
        'assert not kv_oom and frag_waste_pct <= 5.0',
        '# Lifts max batch 22 -> 84+ on the exact same GPU VRAM!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Cure Contiguous KV OOM: 32 requests overflowed a 22-slot contiguous pool! Enable PagedAttention for Healthy KV Pool and Waste <= 5%.',
        check: (params, sim) => params.kvAllocMode === 1 && !sim.kvOom && sim.fragWastePct <= 5,
        successFeedback: 'KV fragmentation solved! Paged 16-token frames absorbed all 32 requests with only 3.5% waste.',
        hintFeedback: 'Switch KV-Cache Allocator to PagedAttention Virtual Blocks (keep 16 Tokens / Page).',
      },
    },
    advanced: {
      summary:
        '96 concurrent agent requests OOM contiguous allocation AND oversized 256-token pages! Keep Concurrent >= 96 and enable PagedAttention + 16-Tok Pages + Copy-on-Write Prefix Sharing for PAGED OPTIMAL.',
      codeLines: [
        '# Staff 96-Agent High-Concurrency KV Pool (16-Tok Pages + Prefix CoW)',
        'cfg = CacheConfig(block_size=16, enable_prefix_caching=True)',
        'pool = PagedKVPool(cfg)  # Ref-counts shared 4K system prompt pages',
        'assert concurrent_reqs >= 96 and max_batch >= 120 and frag_waste <= 4.0',
        '# 122 Max Batch · 3.5% Frag Waste · 42% Prefix Saved · PAGED OPTIMAL!',
        'assert status == "PAGED OPTIMAL"',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff 96-Agent Concurrency: Keep Concurrent >= 96 and reach PAGED OPTIMAL (Healthy KV Pool, Frag Waste <= 4%)!',
        check: (params, sim) =>
          sim.statusLabel === 'PAGED OPTIMAL' && !sim.kvOom && sim.concurrentReqs >= 96 && sim.fragWastePct <= 4,
        successFeedback: 'PagedAttention mastered! 16-token virtual frames + CoW prefix sharing support 122 concurrent agents cleanly!',
        hintFeedback: 'Keep Concurrent >= 96; enable PagedAttention, 16 Tokens / Page, and Copy-on-Write Prefix Sharing.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'seq_lens = [130, 210, 88, 305]\nmax_len, blk = 2048, 16',
    runnableCode: `contig_waste = (1 - sum(seq_lens) / (max_len * len(seq_lens))) * 100
paged_alloc = sum(((n + blk - 1) // blk) * blk for n in seq_lens)
paged_waste = (1 - sum(seq_lens) / paged_alloc) * 100
print(f"Contiguous waste={contig_waste:.1f}% vs Paged-16 waste={paged_waste:.1f}%")`,
    expectedCheck: 'Paged-16 waste=',
  },
  simulate: simulatePagedAttention,
};
