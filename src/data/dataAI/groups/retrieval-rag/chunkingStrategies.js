/**
 * Wave 3 — Retrieval & RAG: Chunking Strategies & Overlap (`chunking-strategies`)
 */

const STRAT_NAMES = ['Fixed-Char (Mid-Sentence Cuts!)', 'Recursive Markdown/Code', 'Parent-Document Hierarchical'];

export function simulateChunkingStrategies(rawParams = {}, tier = 'basic') {
  const strategy = Math.max(0, Math.min(2, Math.round(Number(rawParams.strategy ?? 1))));
  const chunkSize = Math.max(128, Math.min(1024, Math.round(Number(rawParams.chunkSize ?? 512))));
  const overlapPct = Math.max(0, Math.min(30, Math.round(Number(rawParams.overlapPct ?? 15))));
  const headerInject = Math.max(0, Math.min(1, Math.round(Number(rawParams.headerInject ?? 1))));

  const boundaryBreaks =
    strategy === 2 ? 0 : strategy === 1 ? (overlapPct >= 10 ? 4 : 10) : overlapPct >= 10 ? 34 : 68;

  const baseRecall = strategy === 2 ? 84 : strategy === 1 ? 76 : 58;
  const sizeAdj =
    strategy === 2
      ? chunkSize <= 512
        ? 4
        : -4
      : chunkSize <= 384
      ? 6
      : chunkSize >= 896
      ? -14
      : 0;
  const overlapAdj = overlapPct >= 10 && overlapPct <= 20 ? 5 : overlapPct === 0 ? -7 : 1;
  const hdrAdj = headerInject ? 9 : 0;
  const retrievalRecallPct = Math.max(35, Math.min(98, baseRecall + sizeAdj + overlapAdj + hdrAdj));

  const indexOverheadPct = overlapPct + (headerInject ? 4 : 0);

  const statusLabel =
    boundaryBreaks >= 50
      ? 'MID-SENTENCE CUTS!'
      : retrievalRecallPct < 65
      ? 'EMBED DILUTION!'
      : strategy === 2 && headerInject === 1 && overlapPct >= 10 && overlapPct <= 20 && retrievalRecallPct >= 95
      ? 'CONTEXTUAL OPTIMAL'
      : retrievalRecallPct >= 85
      ? 'STRUCTURE AWARE'
      : 'SUBOPTIMAL';

  const steps = [
    {
      index: 0,
      id: 'parse',
      label: strategy === 0 ? 'Blind Fixed-Window Slice (Ignores Structure!)' : `Parse AST / Markdown Sections (${STRAT_NAMES[strategy]})`,
      codeLine: 1,
      archNodeId: 'parse',
      soundEvent: strategy === 0 ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: strategy === 0 ? 0.94 : 0.7,
      durationMult: 0.9,
      visualPhase: 'parse',
      detail:
        boundaryBreaks >= 50
          ? `${boundaryBreaks}% of chunks sliced right through sentences, tables, or code blocks!`
          : `Structure-aware boundaries cut mid-sentence splits to ${boundaryBreaks}%.`,
    },
    {
      index: 1,
      id: 'split',
      label: `Split Child Chunks (${chunkSize} tok · ${overlapPct}% Overlap)`,
      codeLine: 2,
      archNodeId: 'split',
      soundEvent: overlapPct === 0 ? 'spill' : 'transform',
      activeChannels: [0, 1],
      intensity: 0.78,
      durationMult: 0.95,
      visualPhase: 'split',
      detail:
        overlapPct === 0
          ? '0% overlap drops cross-boundary facts between adjacent chunks!'
          : `${overlapPct}% sliding overlap preserves boundary continuity (+${indexOverheadPct}% index size).`,
    },
    {
      index: 2,
      id: 'header',
      label: headerInject ? 'Prepend Document + Section Contextual Header' : 'Raw Chunks (Orphaned Pronouns!)',
      codeLine: 3,
      archNodeId: 'header',
      soundEvent: headerInject ? 'index' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'header',
      detail: headerInject
        ? 'Contextual headers anchor every chunk with doc title + section breadcrumb (+9% Recall).'
        : 'Without section headers, chunks like "Revenue grew 14%" lose which company or quarter they describe!',
    },
    {
      index: 3,
      id: 'parent',
      label: strategy === 2 ? 'Index Small Child Vector → Return Full Parent Section' : 'Single-Granularity Embed & Return',
      codeLine: 4,
      archNodeId: 'parent',
      soundEvent: strategy === 2 ? 'attention' : 'transform',
      activeChannels: [2, 3],
      intensity: 0.86,
      durationMult: 1.05,
      visualPhase: 'parent',
      detail:
        strategy === 2
          ? 'Small-to-Big retrieval gives sharp child embeddings AND rich parent context for the LLM!'
          : chunkSize >= 896
          ? 'Large 1,024-token chunks dilute a single embedding across multiple unrelated topics!'
          : `Single-tier retrieval at ${chunkSize} tokens.`,
    },
    {
      index: 4,
      id: 'eval',
      label: `Chunking Status: ${statusLabel} (Recall ${retrievalRecallPct}%)`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'CONTEXTUAL OPTIMAL' || statusLabel === 'STRUCTURE AWARE' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.88,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `Recall@5 = ${retrievalRecallPct}% · Boundary Breaks = ${boundaryBreaks}% · Overhead = +${indexOverheadPct}%.`,
    },
  ];

  return {
    strategy,
    chunkSize,
    overlapPct,
    headerInject,
    boundaryBreaks,
    retrievalRecallPct,
    indexOverheadPct,
    statusLabel,
    audioChannels: ['Doc Parser', 'Chunk Split', 'Context Header', 'Parent Link', 'Recall Gate'],
    metrics: [
      { id: 'recall', label: 'Recall@5', value: `${retrievalRecallPct}%` },
      { id: 'breaks', label: 'Mid-Cuts', value: `${boundaryBreaks}%` },
      { id: 'size', label: 'Chunk Toks', value: `${chunkSize}` },
      { id: 'ovh', label: 'Idx Overhd', value: `+${indexOverheadPct}%` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const CHUNKING_STRATEGIES_TOPIC = {
  id: 'chunking-strategies',
  groupId: 'retrieval-rag',
  wave: 3,
  accent: '#f472b6',
  codeLang: 'python',
  fallbackTitle: 'Chunking Strategies & Overlap',
  fallbackSummary:
    'Slice 3D document ribbons into child chunks vs elevated Parent-Document frames, see 1,024-token embedding dilution, and enable contextual header injection.',
  params: [
    {
      id: 'strategy',
      label: 'Chunking Strategy',
      kind: 'enum',
      options: [
        { value: 0, label: 'Fixed-Char (Mid-Cuts!)' },
        { value: 1, label: 'Recursive Markdown/Code' },
        { value: 2, label: 'Parent-Doc Hierarchical' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'chunkSize',
      label: 'Child Chunk Size (tok)',
      kind: 'range',
      min: 128,
      max: 1024,
      step: 128,
      default: 512,
      tierDefaults: { basic: 512, intermediate: 1024, advanced: 1024 },
    },
    {
      id: 'overlapPct',
      label: 'Sliding Overlap (%)',
      kind: 'range',
      min: 0,
      max: 30,
      step: 5,
      default: 15,
      tierDefaults: { basic: 15, intermediate: 0, advanced: 0 },
    },
    {
      id: 'headerInject',
      label: 'Contextual Headers',
      kind: 'enum',
      options: [
        { value: 0, label: 'Raw Chunks (No Header)' },
        { value: 1, label: 'Breadcrumb + Context Header' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
  ],
  architecture: {
    title: 'Small-to-Big Parent-Document Chunking & Contextual Retrieval Pipeline',
    nodes: [
      { id: 'parse', label: 'AST / Markdown Parser', role: 'Preserves headings, tables & code', pos: [-2.6, 0.5, 0], accent: '#38bdf8' },
      { id: 'split', label: 'Child Splitter (256–512)', role: '10–20% sliding overlap bridges edges', pos: [-1.25, -0.3, 0.4], accent: '#f472b6' },
      { id: 'header', label: 'Contextual Header', role: 'Prepends doc title + section summary', pos: [0.05, 0.45, -0.3], accent: '#fbbf24' },
      { id: 'parent', label: 'Parent-Doc Store', role: 'Matches sharp child → returns parent', pos: [1.35, -0.25, 0.35], accent: '#a78bfa' },
      { id: 'eval', label: '98% Recall Gate', role: '0% mid-sentence cuts & crisp vectors', pos: [2.65, 0.4, 0], accent: '#34d399' },
    ],
    edges: [
      ['parse', 'split'],
      ['split', 'header'],
      ['header', 'parent'],
      ['parent', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'RAG quality starts before embeddings: bad fixed-character cuts sever tables and sentences, while huge chunks dilute vectors. Structure-aware splits + overlap fix both.',
      codeLines: [
        '# Parent-Document (Small-to-Big) + Contextual Header Chunking',
        'for parent in split_markdown_sections(doc, max_tokens=1500):',
        '    for child in recursive_split(parent, size=256, overlap=40):',
        '        ctx = f"[{doc.title} > {parent.heading}]\\n{child.text}"',
        '        vector_db.upsert(id=child.id, vec=embed(ctx), parent_id=parent.id)',
        '# Retrieve crisp 256-tok child -> feed rich parent section to LLM!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why does Parent-Document (Small-to-Big) chunking outperform stuffing 1,024-token blocks directly into a single embedding?',
        choices: [
          { id: 'small_to_big', label: 'Small 128–256 token child chunks give dense embeddings sharp semantic focus for retrieval, while returning the parent section preserves full context for the LLM' },
          { id: 'less_ram', label: 'Parent-Document chunking deletes the original document text from storage' },
          { id: 'no_vectors', label: 'Parent-Document chunking avoids computing embeddings altogether' },
        ],
        correctChoiceId: 'small_to_big',
        successFeedback: 'Spot on! Decoupling small retrieval units from larger generation units solves the precision-vs-context tradeoff!',
        hintFeedback: 'Compare Fixed-Char at 1,024 tokens (EMBED DILUTION!) against Parent-Doc at 256–512 tokens!',
      },
    },
    intermediate: {
      summary:
        'Fixed-Char 1,024-token splitting with 0% overlap breaks 68% of boundaries and sinks Recall@5 to 37%! Switch to structure-aware chunking with overlap + headers.',
      codeLines: [
        '# Fix Fixed-Char Dilution: Recursive Splitter + Overlap + Headers',
        'splitter = RecursiveCharacterTextSplitter(',
        '    separators=["\\n## ", "\\n\\n", "\\n", ". "],',
        '    chunk_size=384, chunk_overlap=60  # ~15% overlap!',
        ')',
        'chunks = [f"{doc_title}: {c}" for c in splitter.split_text(body)]',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Fix Chunk Dilution: Fixed-Char 1,024 hit 68% Mid-Cuts and 37% Recall! Achieve Mid-Cuts <= 10% and Recall@5 >= 85%.',
        check: (params, sim) => sim.boundaryBreaks <= 10 && sim.retrievalRecallPct >= 85,
        successFeedback: 'Clean boundaries & sharp vectors! Structure-aware splitting + overlap + headers lifted Recall@5 above 85%.',
        hintFeedback: 'Switch Strategy to Recursive or Parent-Doc, lower Chunk Size <= 512, add 10–20% Overlap, and enable Contextual Headers.',
      },
    },
    advanced: {
      summary:
        'Production Contextual Retrieval combines Parent-Document Hierarchical chunking (0% cuts), focused child chunks (256–512 tok), 10–20% overlap, and Breadcrumb Headers for 98% Recall@5.',
      codeLines: [
        '# Staff Contextual Parent-Document Pipeline (Anthropic-style)',
        'child_chunks = hierarchical_split(doc, child_tok=256, overlap_pct=15)',
        'enriched = [prepend_context_header(c, doc.summary) for c in child_chunks]',
        'hits = index.search(embed(query), top_k=5)',
        'parents = doc_store.mget([h.parent_id for h in hits])',
        '# 0% mid-sentence cuts · 98% Recall@5 · Full section context!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Contextual Retrieval: Upgrade Fixed-Char 1,024 to CONTEXTUAL OPTIMAL (0% Mid-Cuts, Recall@5 >= 95%, Overlap 10–20%)!',
        check: (params, sim) =>
          sim.strategy === 2 &&
          sim.headerInject === 1 &&
          sim.overlapPct >= 10 &&
          sim.overlapPct <= 20 &&
          sim.boundaryBreaks === 0 &&
          sim.retrievalRecallPct >= 95 &&
          sim.statusLabel === 'CONTEXTUAL OPTIMAL',
        successFeedback: 'Contextual Retrieval optimal! Parent-Doc + Breadcrumb Headers + 10–20% overlap hit 98% Recall@5 with 0% breaks.',
        hintFeedback: 'Select Parent-Doc Hierarchical, Child Size <= 512, Overlap 10–20%, and Breadcrumb + Context Header ON.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'words = [f"w{i}" for i in range(100)]',
    runnableCode: `size, overlap = 30, 6
chunks = [words[i:i+size] for i in range(0, len(words), size - overlap)]
print("Chunks:", len(chunks), "Step:", size - overlap)`,
    expectedCheck: 'Chunks:',
  },
  simulate: simulateChunkingStrategies,
};

export default CHUNKING_STRATEGIES_TOPIC;
