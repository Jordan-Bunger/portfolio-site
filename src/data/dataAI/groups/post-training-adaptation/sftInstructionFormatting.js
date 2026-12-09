/**
 * Wave 3 — Post-Training & Adaptation: Supervised Fine-Tuning (SFT) (`sft-instruction-formatting`)
 */

export function simulateSftFormatting(rawParams = {}, tier = 'basic') {
  const promptLossMask = Math.max(0, Math.min(1, Math.round(Number(rawParams.promptLossMask ?? 1))));
  const seqPacking = Math.max(0, Math.min(1, Math.round(Number(rawParams.seqPacking ?? 1))));
  const epochs = Math.max(1, Math.min(10, Math.round(Number(rawParams.epochs ?? 3))));
  const dataQuality = Math.max(0, Math.min(1, Math.round(Number(rawParams.dataQuality ?? 1))));

  const gpuUtilPct = seqPacking ? 94 : 38;
  const forgettingPct = Math.min(
    72,
    Math.max(
      3,
      Math.round((epochs > 3 ? (epochs - 3) * 9 : 4) + (dataQuality ? 0 : 14) + (promptLossMask ? 0 : 12))
    )
  );
  const instructAccPct = Math.min(
    96,
    Math.max(
      35,
      Math.round(
        54 +
          (promptLossMask ? 16 : -10) +
          (dataQuality ? 18 : 0) +
          (epochs >= 2 && epochs <= 3 ? 8 : epochs === 1 ? -10 : -Math.min(24, (epochs - 3) * 5))
      )
    )
  );
  const wasteTokensPct = promptLossMask ? (seqPacking ? 4 : 62) : seqPacking ? 46 : 82;

  const statusLabel = !promptLossMask
    ? 'PROMPT LEAKAGE!'
    : forgettingPct >= 30
    ? 'CATASTROPHIC FORGET!'
    : !seqPacking
    ? 'PAD WASTE!'
    : promptLossMask === 1 && seqPacking === 1 && dataQuality === 1 && epochs >= 2 && epochs <= 3 && instructAccPct >= 92
    ? 'SFT OPTIMAL'
    : 'SFT TUNING';

  const steps = [
    {
      index: 0,
      id: 'tmpl',
      label: dataQuality ? 'Format 10K Curated Gold Chat Turns (ChatML / Role Tags)' : 'Ingest Noisy 500K Web Scrape (High Label Noise!)',
      codeLine: 1,
      archNodeId: 'tmpl',
      soundEvent: dataQuality ? 'scan' : 'spill',
      activeChannels: [0],
      intensity: 0.72,
      durationMult: 0.9,
      visualPhase: 'tmpl',
      detail: dataQuality
        ? 'LIMA principle: a small, diverse, high-craft dataset beats massive noisy dumps for instruction alignment.'
        : 'Noisy scrapes inject conflicting styles and degrade general reasoning.',
    },
    {
      index: 1,
      id: 'mask',
      label: promptLossMask ? 'Mask Prompt Tokens to -100 (Loss on Assistant Tokens Only)' : 'Unmasked Prompt Loss (Wasting Gradients on User Inputs!)',
      codeLine: 2,
      archNodeId: 'mask',
      soundEvent: promptLossMask ? 'index' : 'spill',
      activeChannels: [0, 1],
      intensity: promptLossMask ? 0.8 : 0.96,
      durationMult: 0.95,
      visualPhase: 'mask',
      detail: promptLossMask
        ? 'Setting labels[prompt_span] = -100 ensures cross-entropy trains solely on assistant completions.'
        : 'Computing loss over user prompts forces the model to memorize questions and echo user text!',
    },
    {
      index: 2,
      id: 'pack',
      label: seqPacking ? `Pack Sequences with Block-Diagonal Mask (${gpuUtilPct}% GPU Util)` : `Zero-Pad Batches (${gpuUtilPct}% Util · ${wasteTokensPct}% Wasted!)`,
      codeLine: 3,
      archNodeId: 'pack',
      soundEvent: seqPacking ? 'transform' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.84,
      durationMult: 1.0,
      visualPhase: 'pack',
      detail: seqPacking
        ? 'Concatenating short turns to 4K context with block-diagonal attention eliminates cross-document bleed and padding waste.'
        : 'Naive right-padding wastes over 60% of FLOPs multiplying zeros.',
    },
    {
      index: 3,
      id: 'step',
      label: `Run ${epochs} Epoch(s) (Forgetting Drift: ${forgettingPct}%)`,
      codeLine: 4,
      archNodeId: 'step',
      soundEvent: forgettingPct >= 30 ? 'spill' : 'attention',
      activeChannels: [2, 3],
      intensity: 0.86,
      durationMult: 1.0,
      visualPhase: 'step',
      detail:
        epochs > 3
          ? 'Over-iterating (> 3 epochs) memorizes training phrasings and erodes base pretraining knowledge!'
          : '2–3 cosine-decayed epochs adapt formatting cleanly while preserving broad world knowledge.',
    },
    {
      index: 4,
      id: 'eval',
      label: `SFT Evaluation: ${statusLabel} (Instruct ${instructAccPct}%)`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'SFT OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `Instruct Acc = ${instructAccPct}% · GPU Util = ${gpuUtilPct}% · Forgetting = ${forgettingPct}%.`,
    },
  ];

  return {
    promptLossMask,
    seqPacking,
    epochs,
    dataQuality,
    gpuUtilPct,
    forgettingPct,
    instructAccPct,
    wasteTokensPct,
    statusLabel,
    audioChannels: ['Chat Template', 'Loss Mask', 'Seq Packing', 'Epoch Drift', 'Eval Gate'],
    metrics: [
      { id: 'acc', label: 'Instruct Acc', value: `${instructAccPct}%` },
      { id: 'util', label: 'GPU Util', value: `${gpuUtilPct}%` },
      { id: 'forget', label: 'Forgetting', value: `${forgettingPct}%` },
      { id: 'waste', label: 'Wasted Tok', value: `${wasteTokensPct}%` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const SFT_FORMATTING_TOPIC = {
  id: 'sft-instruction-formatting',
  groupId: 'post-training-adaptation',
  wave: 3,
  accent: '#fbbf24',
  codeLang: 'python',
  fallbackTitle: 'Supervised Fine-Tuning (SFT)',
  fallbackSummary:
    'Inspect 3D chat token streams: mask user prompt tokens to -100, pack variable-length turns with block-diagonal attention, and stop before catastrophic forgetting sets in.',
  params: [
    {
      id: 'promptLossMask',
      label: 'Prompt Loss Masking',
      kind: 'enum',
      options: [
        { value: 0, label: 'Unmasked (Train on Prompt!)' },
        { value: 1, label: 'Assistant-Only Loss Mask' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'seqPacking',
      label: 'Sequence Packing',
      kind: 'enum',
      options: [
        { value: 0, label: 'Padded Batches (38% Util)' },
        { value: 1, label: 'Packed + Block-Diag Mask' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'epochs',
      label: 'SFT Epochs',
      kind: 'range',
      min: 1,
      max: 10,
      step: 1,
      default: 3,
      tierDefaults: { basic: 3, intermediate: 3, advanced: 9 },
    },
    {
      id: 'dataQuality',
      label: 'Dataset Curation',
      kind: 'enum',
      options: [
        { value: 0, label: 'Noisy 500K Web Scrape' },
        { value: 1, label: 'Curated 10K Gold (LIMA)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Production SFT Pipeline: Assistant Loss Mask (-100) + Block-Diagonal Sequence Packing',
    nodes: [
      { id: 'tmpl', label: 'Curated ChatML Turns', role: '10K diverse, verified instruction pairs', pos: [-2.8, 0.35, 0], accent: '#38bdf8' },
      { id: 'mask', label: 'Prompt Mask (-100)', role: 'Zeroes loss over system/user prompts', pos: [-1.4, -0.35, 0.2], accent: '#fbbf24' },
      { id: 'pack', label: 'Block-Diag Packing', role: '94% GPU util with zero cross-doc bleed', pos: [0, 0.45, -0.15], accent: '#a78bfa' },
      { id: 'step', label: '2–3 Cosine Epochs', role: 'Avoids memorization & forgetting drift', pos: [1.4, -0.35, 0.2], accent: '#f59e0b' },
      { id: 'eval', label: '96% Aligned SFT', role: 'High instruct quality · <= 4% forgetting', pos: [2.8, 0.3, 0], accent: '#34d399' },
    ],
    edges: [
      ['tmpl', 'mask'],
      ['mask', 'pack'],
      ['pack', 'step'],
      ['step', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Supervised Fine-Tuning aligns a pretrained base LLM to chat templates by computing cross-entropy loss ONLY on assistant response tokens (masking prompt tokens to -100).',
      defaultParams: { promptLossMask: 1, seqPacking: 1, epochs: 3, dataQuality: 1 },
      codeLines: [
        '# Supervised Fine-Tuning with assistant-only loss masking (-100)',
        'tokens = tokenizer.apply_chat_template(messages, tokenize=True)',
        'labels = tokens.clone()',
        'labels[:assistant_start_idx] = -100  # Ignore prompt tokens in CE loss!',
        'loss = F.cross_entropy(logits[:, :-1], labels[:, 1:], ignore_index=-100)',
        '# Trains response style & format without memorizing user inputs!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why do production SFT pipelines mask user/system prompt tokens with `ignore_index = -100` in the cross-entropy loss?',
        choices: [
          {
            id: 'assistant_mask',
            label: 'So gradient updates teach the model how to generate assistant answers rather than wasting capacity predicting user prompts',
          },
          {
            id: 'more_epochs',
            label: 'Because masking prompt tokens allows training for 50 epochs without overfitting',
          },
          {
            id: 'zero_pad',
            label: 'Because transformers cannot compute attention over tokens with label -100',
          },
        ],
        correctChoiceId: 'assistant_mask',
        successFeedback: 'Spot on! Prompt tokens stay visible in attention context, while loss gradients focus 100% on assistant completions!',
        hintFeedback: 'Compare Unmasked (PROMPT LEAKAGE!) vs Assistant-Only Loss Mask in the 3D token stream!',
      },
    },
    intermediate: {
      summary:
        'Unmasked prompts and zero-padded batches waste 82% of token compute and stall GPU utilization at 38%! Enable Assistant-Only Loss Mask and Packed + Block-Diag Mask.',
      defaultParams: { promptLossMask: 0, seqPacking: 0, epochs: 3, dataQuality: 1 },
      codeLines: [
        '# Eliminate 62% padding waste with FlashAttention varlen sequence packing',
        'packed_ids, cu_seqlens = pack_samples_to_max_len(dataset, max_len=4096)',
        'out = flash_attn_varlen_func(q, k, v, cu_seqlens, causal=True)',
        '# Block-diagonal cu_seqlens prevents cross-sample attention leakage!',
        'loss = masked_assistant_ce_loss(out, packed_labels, ignore_index=-100)',
        '# Boosts GPU FLOP utilization from 38% -> 94% with clean gradients!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix SFT Efficiency: Unmasked + Padded batches hit only 38% GPU util! Enable Assistant Loss Mask and Sequence Packing to reach GPU Util >= 90% and Instruct Acc >= 90%.',
        check: (params, sim) =>
          params.promptLossMask === 1 &&
          params.seqPacking === 1 &&
          sim.gpuUtilPct >= 90 &&
          sim.instructAccPct >= 90,
        successFeedback: 'Clean packed SFT active! 94% GPU utilization with zero prompt-loss leakage.',
        hintFeedback: 'Switch Prompt Loss Masking to Assistant-Only and Sequence Packing to Packed + Block-Diag Mask.',
      },
    },
    advanced: {
      summary:
        'A noisy 500K scrape trained for 9 epochs without masking or packing causes 68% catastrophic forgetting! Curate to 10K Gold, mask prompts, pack batches, and cap at 2–3 epochs.',
      defaultParams: { promptLossMask: 0, seqPacking: 0, epochs: 9, dataQuality: 0 },
      codeLines: [
        '# Staff SFT Recipe (LIMA Quality + Varlen Packing + Early Cosine Stop)',
        'ds = filter_dedupe_gold_sft(raw_500k, target_n=10_000)',
        'cfg = SFTConfig(packing=True, assistant_only_loss=True, num_epochs=3)',
        'trainer = SFTTrainer(model, train_dataset=ds, args=cfg, lr=2e-5)',
        'assert metrics.gpu_util >= 90 and metrics.forgetting_pct <= 8',
        '# 96% Instruct Acc · 94% GPU Util · 4% Forgetting · SFT OPTIMAL!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff SFT Rescue: Fix the 9-epoch noisy forgetting disaster to SFT OPTIMAL (Instruct Acc >= 92%, Forgetting <= 8%, GPU Util >= 90%)!',
        check: (params, sim) =>
          sim.statusLabel === 'SFT OPTIMAL' &&
          sim.instructAccPct >= 92 &&
          sim.forgettingPct <= 8 &&
          sim.gpuUtilPct >= 90,
        successFeedback: 'SFT mastered! Curated gold data + assistant masking + block-diag packing + 2–3 epochs hit 96% accuracy & 4% forgetting!',
        hintFeedback: 'Enable Assistant-Only Mask, Packed + Block-Diag Mask, Curated 10K Gold, and lower Epochs to 2–3.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'prompt_len, total_len = 128, 384\nlabels = [-100]*prompt_len + list(range(total_len - prompt_len))',
    runnableCode: `masked = sum(1 for x in labels if x == -100)
active = len(labels) - masked
print(f"Prompt masked={masked}, Assistant active={active}")`,
    expectedCheck: 'Assistant active=256',
  },
  simulate: simulateSftFormatting,
};
