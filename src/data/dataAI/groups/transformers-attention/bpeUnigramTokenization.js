/**
 * Wave 2 — Transformers & Attention: BPE & Unigram Tokenization (`bpe-unigram-tokenization`)
 */

const ALGO_NAMES = ['Char-Level (No Merges)', 'Word-Level (OOV <unk>!)', 'Byte-Level BPE (GPT/Llama)'];

export function simulateBpeTokenization(rawParams = {}, tier = 'basic') {
  const algo = Math.max(0, Math.min(2, Math.round(Number(rawParams.algo ?? 2))));
  const vocabK = Math.max(16, Math.min(128, Math.round(Number(rawParams.vocabK ?? 64))));
  const langMix = Math.max(0, Math.min(1, Math.round(Number(rawParams.langMix ?? 0))));
  const digitSplit = Math.max(0, Math.min(1, Math.round(Number(rawParams.digitSplit ?? 1))));

  const oovPct = algo === 1 ? (langMix ? 34.0 : 8.5) : 0.0;

  let fertility;
  if (algo === 0) {
    fertility = langMix ? 6.8 : 5.4;
  } else if (algo === 1) {
    fertility = langMix ? 1.15 : 1.05;
  } else {
    // Byte-Level BPE fertility drops smoothly with larger vocab
    const logFactor = Math.log2(vocabK / 16) / 3; // 0 at 16K, 1 at 128K
    fertility = langMix
      ? Number((2.85 - logFactor * 1.47).toFixed(2))
      : Number((1.58 - logFactor * 0.36).toFixed(2));
  }

  const ctxCostX = Number(Math.pow(fertility / 1.25, 2).toFixed(1));
  const arithAccPct = digitSplit === 1 ? 96 : algo === 0 ? 89 : 61;
  const mergesK = algo === 2 ? Math.max(15, vocabK - 1) : 0;

  const statusLabel =
    oovPct > 0
      ? 'OOV <UNK>!'
      : algo === 0
      ? 'SEQ BLOAT!'
      : algo === 2 && vocabK >= 128 && digitSplit === 1
      ? 'LLAMA-3 OPTIMAL'
      : algo === 2 && fertility <= 1.9
      ? 'BPE BALANCED'
      : 'HIGH FERTILITY';

  const steps = [
    {
      index: 0,
      id: 'pretok',
      label: digitSplit ? 'Regex Pre-Tokenize + Single-Digit Split' : 'Greedy Multi-Digit Pre-Tokenize',
      codeLine: 1,
      archNodeId: 'pretok',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.65,
      durationMult: 0.9,
      visualPhase: 'pretok',
      detail: digitSplit
        ? 'Splitting 0–9 into individual digits aligns arithmetic place values (96% carry accuracy).'
        : 'Greedy digit chunks ("2026" → "202"+"6") misalign place values (61% arithmetic accuracy)!',
    },
    {
      index: 1,
      id: 'bytes',
      label: algo === 1 ? 'Word Dictionary Lookup (OOV Risk!)' : 'UTF-8 Byte-Level Base Alphabet (256 Bytes)',
      codeLine: 2,
      archNodeId: 'bytes',
      soundEvent: oovPct > 0 ? 'spill' : 'index',
      activeChannels: [0, 1],
      intensity: oovPct > 0 ? 0.95 : 0.72,
      durationMult: 0.95,
      visualPhase: 'bytes',
      detail:
        oovPct > 0
          ? `${oovPct}% of tokens fell out-of-vocabulary into destructive <unk> placeholders!`
          : '256 UTF-8 byte base guarantees 0% <unk> on any language, code snippet, or emoji.',
    },
    {
      index: 2,
      id: 'merge',
      label: algo === 2 ? `Apply ${mergesK}K Greedy BPE Pair Merges` : `${ALGO_NAMES[algo]} (0 Subword Merges)`,
      codeLine: 3,
      archNodeId: 'merge',
      soundEvent: 'transform',
      activeChannels: [1, 2],
      intensity: 0.82,
      durationMult: 1.05,
      visualPhase: 'merge',
      detail: `Resulting fertility = ${fertility} tokens/word on ${langMix ? 'Multilingual + Code + Emoji' : 'English Prose'}.`,
    },
    {
      index: 3,
      id: 'fertility',
      label: `Sequence Attention Cost: ${ctxCostX}× Baseline`,
      codeLine: 4,
      archNodeId: 'embed',
      soundEvent: ctxCostX > 4 ? 'spill' : 'attention',
      activeChannels: [2, 3],
      intensity: ctxCostX > 4 ? 0.94 : 0.78,
      durationMult: 1.0,
      visualPhase: 'fertility',
      detail: `Quadratic attention scales as fertility² → ${ctxCostX}× compute & KV-cache footprint vs 128K BPE.`,
    },
    {
      index: 4,
      id: 'eval',
      label: `Tokenizer Status: ${statusLabel}`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'LLAMA-3 OPTIMAL' || statusLabel === 'BPE BALANCED' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.88,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `OOV = ${oovPct}% · Fertility = ${fertility} tok/word · Arithmetic Alignment = ${arithAccPct}%.`,
    },
  ];

  return {
    algo,
    vocabK,
    langMix,
    digitSplit,
    oovPct,
    fertility,
    ctxCostX,
    arithAccPct,
    mergesK,
    statusLabel,
    audioChannels: ['Pre-Tok', 'UTF-8 Bytes', 'BPE Merges', 'Fertility', 'Token Stream'],
    metrics: [
      { id: 'fertility', label: 'Fertility', value: `${fertility} tok/w` },
      { id: 'oov', label: 'OOV <unk>', value: `${oovPct}%` },
      { id: 'cost', label: 'Attn Cost', value: `${ctxCostX}×` },
      { id: 'arith', label: 'Digit Align', value: `${arithAccPct}%` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const BPE_TOKENIZATION_TOPIC = {
  id: 'bpe-unigram-tokenization',
  groupId: 'transformers-attention',
  wave: 2,
  accent: '#e879f9',
  codeLang: 'python',
  fallbackTitle: 'BPE & Unigram Tokenization',
  fallbackSummary:
    'Watch UTF-8 bytes merge upward into a 3D BPE subword pyramid, compare OOV collapse vs character bloat, and tune 128K multilingual vocabulary + single-digit splitting.',
  params: [
    {
      id: 'algo',
      label: 'Tokenizer Strategy',
      kind: 'enum',
      options: [
        { value: 0, label: 'Char-Level (No Merges)' },
        { value: 1, label: 'Word-Level (OOV <unk>!)' },
        { value: 2, label: 'Byte-Level BPE (GPT/Llama)' },
      ],
      default: 2,
      tierDefaults: { basic: 2, intermediate: 0, advanced: 1 },
    },
    {
      id: 'vocabK',
      label: 'Vocab Size (K)',
      kind: 'range',
      min: 16,
      max: 128,
      step: 16,
      default: 64,
      tierDefaults: { basic: 64, intermediate: 16, advanced: 32 },
    },
    {
      id: 'langMix',
      label: 'Text Corpus',
      kind: 'enum',
      options: [
        { value: 0, label: 'English Prose' },
        { value: 1, label: 'Multilingual + Code + Emoji' },
      ],
      default: 0,
      tierDefaults: { basic: 0, intermediate: 0, advanced: 1 },
    },
    {
      id: 'digitSplit',
      label: 'Number Splitting',
      kind: 'enum',
      options: [
        { value: 0, label: 'Greedy Digits (1234→123+4)' },
        { value: 1, label: 'Single-Digit Split (Llama-3)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Byte-Level BPE Pre-Tokenizer, Merge Pyramid & Embedding Table',
    nodes: [
      { id: 'pretok', label: 'Regex Pre-Tokenizer', role: 'Splits whitespace & single digits', pos: [-2.6, 0.5, 0], accent: '#38bdf8' },
      { id: 'bytes', label: '256 UTF-8 Byte Base', role: 'Guarantees 0% <unk> on any input', pos: [-1.25, -0.3, 0.4], accent: '#34d399' },
      { id: 'merge', label: '128K BPE Merge Table', role: 'Compresses subwords across languages', pos: [0.05, 0.45, -0.3], accent: '#e879f9' },
      { id: 'embed', label: 'Embed Matrix [V×D]', role: 'Trades vocab RAM vs sequence length²', pos: [1.35, -0.25, 0.35], accent: '#fbbf24' },
      { id: 'eval', label: 'Token ID Stream', role: 'Compact, OOV-free LLM input', pos: [2.65, 0.4, 0], accent: '#a78bfa' },
    ],
    edges: [
      ['pretok', 'bytes'],
      ['bytes', 'merge'],
      ['merge', 'embed'],
      ['embed', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Byte-Level BPE starts from 256 UTF-8 bytes (0% <unk>) and greedily merges frequent pairs into subwords — avoiding both Word-Level OOV and Character-Level bloat.',
      codeLines: [
        '# tiktoken / Llama-3 Byte-Level BPE with single-digit regex',
        'import tiktoken',
        'enc = tiktoken.get_encoding("o200k_base")  # 200K multilingual BPE',
        'ids = enc.encode("Transformer 2026 🚀 日本語")  # 0% <unk>!',
        'fertility = len(ids) / 4  # Compact subwords across scripts',
        'assert enc.decode(ids) == "Transformer 2026 🚀 日本語"',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why do modern LLMs (GPT-4, Llama 3, Qwen) use Byte-Level BPE instead of Word-Level or pure Character-Level tokenization?',
        choices: [
          { id: 'byte_bpe', label: 'Byte-Level BPE guarantees 0% <unk> via UTF-8 byte fallback while merging frequent subwords to keep sequence lengths compact' },
          { id: 'fixed_len', label: 'Word-Level tokenization cannot process English spaces or punctuation' },
          { id: 'no_embed', label: 'Byte-Level BPE removes the need for an embedding table altogether' },
        ],
        correctChoiceId: 'byte_bpe',
        successFeedback: 'Exactly! UTF-8 byte fallback eliminates <unk> forever while subword merges keep attention sequences short!',
        hintFeedback: 'Compare Word-Level (OOV <unk>!) and Char-Level (5.4+ tok/w SEQ BLOAT!) against Byte-Level BPE!',
      },
    },
    intermediate: {
      summary:
        'Character-level encoding explodes fertility to 5.4 tokens/word (~18.7× quadratic attention cost!). Switch to Byte-Level BPE with Vocab >= 64K.',
      codeLines: [
        '# Replace Char-Level bloat with Byte-Level BPE (64K–128K vocab)',
        'from tokenizers import Tokenizer, models, trainers, pre_tokenizers',
        'tok = Tokenizer(models.BPE())',
        'tok.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)',
        'tok.train(files, trainers.BpeTrainer(vocab_size=65536))',
        '# Slashes sequence length ~4x -> ~16x less quadratic attention!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Eliminate Sequence Bloat: Char-Level hit 5.4 tok/w (18.7× cost)! Achieve OOV = 0% and Fertility <= 1.45 tok/w.',
        check: (params, sim) => sim.oovPct === 0 && sim.fertility <= 1.45,
        successFeedback: 'Sequence compressed! Byte-Level BPE cut fertility below 1.45 tok/w with zero <unk>.',
        hintFeedback: 'Switch Strategy to Byte-Level BPE and raise Vocab Size to >= 64K.',
      },
    },
    advanced: {
      summary:
        'On Multilingual + Code + Emoji corpora, 32K vocab inflates non-English fertility (>2.3 tok/w) and greedy digits break arithmetic. Upgrade to 128K Byte-BPE + Single-Digit Split.',
      codeLines: [
        '# Llama-3 / Qwen 128K Multilingual Byte-BPE + Single-Digit Split',
        'PAT_STR = r"(?i:\'s|\'t|\'re|\'ve|\'m|\'ll|\'d)|[^\\r\\n\\p{L}\\p{N}]?\\p{L}+|\\p{N}{1}|..."',
        '# \\p{N}{1} forces 1 digit = 1 token -> consistent carry alignment!',
        'vocab_size = 128_256  # Drops CJK/Code fertility from 2.5 -> 1.38 tok/w',
        'tokens = bpe_encode(multilingual_code_prompt, pat=PAT_STR)',
        '# 0% <unk> · 1.38 tok/w · 96% digit place-value alignment!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Multilingual Tokenizer: On Multilingual + Code + Emoji, fix Word-Level + Greedy Digits to LLAMA-3 OPTIMAL (0% OOV, Fertility <= 1.45, Digit Align >= 95%)!',
        check: (params, sim) =>
          sim.langMix === 1 &&
          sim.algo === 2 &&
          sim.vocabK >= 128 &&
          sim.digitSplit === 1 &&
          sim.oovPct === 0 &&
          sim.fertility <= 1.45 &&
          sim.arithAccPct >= 95,
        successFeedback: 'Llama-3 grade tokenizer! 128K Byte-Level BPE + single-digit splitting achieved 0% OOV, 1.38 tok/w, and 96% alignment.',
        hintFeedback: 'Keep Corpus = Multilingual + Code + Emoji; select Byte-Level BPE, Vocab = 128K, and Single-Digit Split.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'text = "aaabdaaabac"\npairs = {}\nfor a, b in zip(text, text[1:]): pairs[(a,b)] = pairs.get((a,b), 0) + 1',
    runnableCode: `top = max(pairs, key=pairs.get)
print("Top BPE merge:", top, "count:", pairs[top])`,
    expectedCheck: 'Top BPE merge:',
  },
  simulate: simulateBpeTokenization,
};

export default BPE_TOKENIZATION_TOPIC;
