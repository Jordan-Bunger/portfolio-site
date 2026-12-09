/**
 * Wave 2 — Transformers & Attention: FlashAttention Tiling & SRAM (`flash-attention-sram`)
 */

const TILE_SRAM_KB = [48, 144, 384]; // H100 SM SRAM budget = 192 KB

export function simulateFlashAttentionSram(rawParams = {}, tier = 'basic') {
  const kernelType = Math.max(0, Math.min(1, Math.round(Number(rawParams.kernelType ?? 1))));
  const tileSize = Math.max(0, Math.min(2, Math.round(Number(rawParams.tileSize ?? 1))));
  const seqLenK = Math.max(2, Math.min(32, Math.round(Number(rawParams.seqLenK ?? 8))));
  const causalSkip = Math.max(0, Math.min(1, Math.round(Number(rawParams.causalSkip ?? 1))));

  const N = seqLenK * 1024;
  // Standard Attention writes N*N S & P matrices across 32 heads in FP16 (128 * N^2 bytes)
  const stdHbmGb = Number(((N * N * 32 * 2 * 2) / 1e9).toFixed(1));
  // FlashAttention only stores O(N) Q, K, V, O + logsumexp stats
  const flashHbmGb = Number(((N * 4096 * 4 * 2) / 1e9).toFixed(2));
  const attnHbmGb = kernelType === 1 ? flashHbmGb : stdHbmGb;

  const sramKb = kernelType === 1 ? TILE_SRAM_KB[tileSize] : 16;
  const sramSpill = kernelType === 1 && sramKb > 192;
  const hbmOom = attnHbmGb > 24.0;
  const memSavingsX = Math.max(1, Math.round(stdHbmGb / Math.max(0.05, attnHbmGb)));

  let speedupX;
  if (kernelType === 0) {
    speedupX = hbmOom ? 0.0 : 1.0;
  } else {
    const tileFactor = tileSize === 1 ? 3.8 : tileSize === 0 ? 2.4 : 1.5;
    speedupX = Number((tileFactor * (causalSkip ? 1.85 : 1.0)).toFixed(1));
  }

  const statusLabel =
    kernelType === 0 && hbmOom
      ? 'HBM N² OOM!'
      : kernelType === 0
      ? 'HBM IO BOUND'
      : sramSpill
      ? 'SRAM SPILL!'
      : kernelType === 1 && tileSize === 1 && causalSkip === 1
      ? 'FLASH-2 OPTIMAL'
      : 'SRAM TILED';

  const steps = [
    {
      index: 0,
      id: 'hbm-load',
      label: kernelType === 1 ? `Stream Q/K/V Tiles into On-Chip SRAM (${sramKb} / 192 KB)` : `Allocate Dense ${seqLenK}K×${seqLenK}K Matrix in HBM (${attnHbmGb} GB!)`,
      codeLine: 1,
      archNodeId: 'hbm',
      soundEvent: kernelType === 0 || sramSpill ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: kernelType === 0 || sramSpill ? 0.96 : 0.72,
      durationMult: 0.95,
      visualPhase: 'hbm-load',
      detail:
        kernelType === 0
          ? `Standard attention writes O(N²) = ${attnHbmGb} GB of score/softmax intermediates to slow HBM!`
          : sramSpill
          ? `256×256 tile needs ${sramKb} KB > 192 KB SM SRAM — spills registers back to HBM!`
          : `128×64 tile fits cleanly inside 192 KB on-chip SRAM (~19 TB/s bandwidth!).`,
    },
    {
      index: 1,
      id: 'causal-skip',
      label: causalSkip && kernelType === 1 ? 'Skip Upper-Triangular Future Tiles (50% Fewer Blocks!)' : 'Compute Full Dense Block Grid',
      codeLine: 2,
      archNodeId: 'sram',
      soundEvent: causalSkip && kernelType === 1 ? 'index' : 'transform',
      activeChannels: [0, 1],
      intensity: 0.78,
      durationMult: 0.95,
      visualPhase: 'causal-skip',
      detail:
        causalSkip && kernelType === 1
          ? 'FlashAttention-2 skips all upper-right masked tiles completely — ~1.85× extra speedup!'
          : 'Computing masked upper tiles wastes ~50% of block FLOPs.',
    },
    {
      index: 2,
      id: 'online-softmax',
      label: kernelType === 1 ? 'Online Safe-Softmax Rescaling (m_new, l_new)' : 'Global 2-Pass HBM Softmax Read/Write',
      codeLine: 3,
      archNodeId: 'softmax',
      soundEvent: 'attention',
      activeChannels: [1, 2],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'online-softmax',
      detail:
        kernelType === 1
          ? 'Tracks running row max mᵢ & normalizer lᵢ per tile → mathematically 100% exact attention!'
          : 'Requires multiple round-trips of the full N×N matrix across HBM.',
    },
    {
      index: 3,
      id: 'write-o',
      label: `Write Fused Output O (HBM: ${attnHbmGb} GB · ${memSavingsX}× Leaner)`,
      codeLine: 4,
      archNodeId: 'out',
      soundEvent: !hbmOom && !sramSpill ? 'transform' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'write-o',
      detail: `Exact attention output accumulated in SRAM registers before a single O(N) HBM write.`,
    },
    {
      index: 4,
      id: 'eval',
      label: `Kernel Status: ${statusLabel} (${speedupX}× Speedup)`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'FLASH-2 OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `HBM = ${attnHbmGb} GB · SRAM = ${sramKb} KB · Speedup = ${speedupX}× · Exact Math = YES.`,
    },
  ];

  return {
    kernelType,
    tileSize,
    seqLenK,
    causalSkip,
    attnHbmGb,
    stdHbmGb,
    sramKb,
    sramSpill,
    hbmOom,
    memSavingsX,
    speedupX,
    exactMath: true,
    statusLabel,
    audioChannels: ['HBM DMA', 'SRAM Tile', 'Online Softmax', 'O Accum', 'Kernel Speed'],
    metrics: [
      { id: 'hbm', label: 'Attn HBM', value: `${attnHbmGb} GB` },
      { id: 'sram', label: 'SRAM Tile', value: `${sramKb} KB` },
      { id: 'spd', label: 'Speedup', value: `${speedupX}×` },
      { id: 'sav', label: 'HBM Saved', value: `${memSavingsX}×` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const FLASH_ATTENTION_SRAM_TOPIC = {
  id: 'flash-attention-sram',
  groupId: 'transformers-attention',
  wave: 2,
  accent: '#e879f9',
  codeLang: 'python',
  fallbackTitle: 'FlashAttention Tiling & SRAM',
  fallbackSummary:
    'Watch Q/K/V tiles stream from slow HBM into an elevated 3D on-chip SRAM compute stage with online safe-softmax rescaling, eliminating O(N²) HBM OOM at 32K context.',
  params: [
    {
      id: 'kernelType',
      label: 'Attention Kernel',
      kind: 'enum',
      options: [
        { value: 0, label: 'Standard (HBM N×N!)' },
        { value: 1, label: 'FlashAttention-2 (SRAM Tiled)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'tileSize',
      label: 'SRAM Block Tile',
      kind: 'enum',
      options: [
        { value: 0, label: 'Tiny (32×32 · 48 KB)' },
        { value: 1, label: 'Optimal (128×64 · 144 KB)' },
        { value: 2, label: 'Oversized (256×256 · Spill!)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 2 },
    },
    {
      id: 'seqLenK',
      label: 'Sequence Length (K)',
      kind: 'range',
      min: 2,
      max: 32,
      step: 2,
      default: 8,
      tierDefaults: { basic: 8, intermediate: 16, advanced: 32 },
    },
    {
      id: 'causalSkip',
      label: 'Causal Tile Skip',
      kind: 'enum',
      options: [
        { value: 0, label: 'Dense Full Grid' },
        { value: 1, label: 'Causal Block Skip (~2×)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
  ],
  architecture: {
    title: 'IO-Aware FlashAttention-2: HBM ↔ On-Chip SRAM Tiling & Online Softmax',
    nodes: [
      { id: 'hbm', label: 'HBM3 (3.35 TB/s)', role: 'Holds O(N) Q, K, V — never N×N!', pos: [-2.6, -0.35, 0], accent: '#fb7185' },
      { id: 'sram', label: 'SM SRAM (19 TB/s)', role: '128×64 tiles fit inside 192 KB budget', pos: [-1.15, 0.55, 0.35], accent: '#38bdf8' },
      { id: 'softmax', label: 'Online Softmax (m, l)', role: 'Exact streaming rescaling across K/V blocks', pos: [0.1, 0.2, -0.3], accent: '#e879f9' },
      { id: 'out', label: 'Fused O Accumulator', role: 'Single O(N) write-back to HBM', pos: [1.4, 0.5, 0.3], accent: '#fbbf24' },
      { id: 'eval', label: '32K IO-Aware Gate', role: '7× faster & 128× less HBM memory', pos: [2.65, 0.1, 0], accent: '#34d399' },
    ],
    edges: [
      ['hbm', 'sram'],
      ['sram', 'softmax'],
      ['softmax', 'out'],
      ['out', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Standard attention writes huge N×N matrices to slow HBM. FlashAttention fuses tiling + online safe-softmax inside fast on-chip SRAM, computing exact attention in O(N) memory.',
      codeLines: [
        '# FlashAttention-2 Online Safe-Softmax Tiling Loop (Concept)',
        'for k_blk, v_blk in tile_kv(K, V, block_n=64):   # Load into SRAM',
        '    s_ij = (q_blk @ k_blk.T) / math.sqrt(d_k)    # Never leaves SRAM!',
        '    m_new = torch.maximum(m_i, s_ij.max(-1).values)',
        '    o_i = o_i * torch.exp(m_i - m_new) + torch.exp(s_ij - m_new) @ v_blk',
        '    l_i, m_i = l_i * torch.exp(m_i - m_new) + p_sum, m_new',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'How does FlashAttention eliminate the O(N²) HBM memory bottleneck without approximating standard attention?',
        choices: [
          { id: 'online_tile', label: 'It tiles Q, K, V blocks into fast on-chip SRAM and uses online safe-softmax rescaling (tracking running max m and sum l) so the N×N matrix is never written to HBM' },
          { id: 'drop_tokens', label: 'It randomly drops 90% of Key tokens before computing dot products' },
          { id: 'int2_approx', label: 'It approximates softmax using a linear ReLU layer without normalization' },
        ],
        correctChoiceId: 'online_tile',
        successFeedback: 'Spot on! Online safe-softmax rescaling makes block-tiled SRAM attention 100% mathematically exact in O(N) HBM!',
        hintFeedback: 'Toggle between Standard (HBM N×N!) and FlashAttention-2 (SRAM Tiled) at 16K–32K and watch Attn HBM drop 100×!',
      },
    },
    intermediate: {
      summary:
        'Standard Attention at 16K context materializes 34.4 GB of N×N score matrices in HBM! Enable FlashAttention-2 with Optimal 128×64 SRAM tiling to drop HBM below 1 GB.',
      codeLines: [
        '# PyTorch 2+ SDPA automatically dispatches FlashAttention-2 kernel',
        'from torch.nn.attention import SDPBackend, sdpa_kernel',
        'with sdpa_kernel(SDPBackend.FLASH_ATTENTION):',
        '    out = F.scaled_dot_product_attention(q, k, v, is_causal=True)',
        '# 16K Attn HBM: 34.4 GB -> 0.54 GB (64x leaner & 3.8x+ faster)!',
        'assert out.shape == q.shape',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Cure 16K HBM OOM: Standard Attention hit 34.4 GB at Seq = 16K! Keep Seq >= 16K and achieve Attn HBM <= 1.0 GB, Zero SRAM Spill, and Speedup >= 3.5×.',
        check: (params, sim) =>
          sim.seqLenK >= 16 &&
          sim.kernelType === 1 &&
          !sim.sramSpill &&
          sim.attnHbmGb <= 1.0 &&
          sim.speedupX >= 3.5,
        successFeedback: 'HBM OOM eliminated! FlashAttention-2 compressed 34.4 GB down to 0.54 GB with zero approximation.',
        hintFeedback: 'Keep Sequence >= 16K; switch Kernel to FlashAttention-2 with Optimal (128×64) tile size.',
      },
    },
    advanced: {
      summary:
        'At 32K context, Standard Attention blows up to 137.4 GB while oversized 256×256 tiles spill out of 192 KB SM SRAM. Combine FlashAttention-2 + Optimal 128×64 Tile + Causal Block Skip!',
      codeLines: [
        '# Staff 32K FlashAttention-2: 128x64 SRAM Tile + Causal Block Skip',
        'from flash_attn import flash_attn_func',
        '# Optimal 128x64 block fits 144 KB <= 192 KB H100 SM SRAM (0 spill)',
        'out = flash_attn_func(q, k, v, causal=True)  # Skips upper 50% blocks!',
        '# 32K Context: 137.4 GB -> 1.07 GB (128x leaner) & 7.0x speedup!',
        'assert not sram_spill and speedup >= 6.5',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff 32K Kernel Tuning: Keep Seq = 32K and fix HBM OOM + SRAM Spill to FLASH-2 OPTIMAL (Attn HBM <= 1.5 GB, Speedup >= 6.5×)!',
        check: (params, sim) =>
          sim.seqLenK >= 32 &&
          sim.kernelType === 1 &&
          sim.tileSize === 1 &&
          sim.causalSkip === 1 &&
          !sim.sramSpill &&
          sim.attnHbmGb <= 1.5 &&
          sim.speedupX >= 6.5,
        successFeedback: 'Flash-2 optimal! 128×64 SRAM tiling + Causal Block Skip achieved 128× memory savings and 7.0× speedup at 32K!',
        hintFeedback: 'Keep Sequence = 32K; enable FlashAttention-2, Optimal (128×64) Tile, and Causal Block Skip.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'import math\nscores = [2.0, 5.0, 1.0, 4.0]\n# Online softmax across two 2-element tiles',
    runnableCode: `m1 = max(scores[:2]); l1 = sum(math.exp(x-m1) for x in scores[:2])
m2 = max(m1, max(scores[2:]))
l2 = l1*math.exp(m1-m2) + sum(math.exp(x-m2) for x in scores[2:])
exact = sum(math.exp(x-max(scores)) for x in scores)
print("Online == Exact:", round(l2, 6) == round(exact, 6))`,
    expectedCheck: 'Online == Exact: True',
  },
  simulate: simulateFlashAttentionSram,
};

export default FLASH_ATTENTION_SRAM_TOPIC;
