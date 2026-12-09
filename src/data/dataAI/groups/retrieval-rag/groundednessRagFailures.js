/**
 * Wave 3 — Retrieval & RAG: Groundedness & RAG Failure Modes (`groundedness-rag-failures`)
 */

export function simulateGroundednessRag(rawParams = {}, tier = 'basic') {
  const abstainGate = Math.max(0, Math.min(1, Math.round(Number(rawParams.abstainGate ?? 1))));
  const citationVerify = Math.max(0, Math.min(1, Math.round(Number(rawParams.citationVerify ?? 1))));
  const freshnessCheck = Math.max(0, Math.min(1, Math.round(Number(rawParams.freshnessCheck ?? 1))));
  const ctxRecallPct = Math.max(40, Math.min(100, Math.round(Number(rawParams.ctxRecallPct ?? 90))));

  const faithfulnessPct = Math.max(
    30,
    Math.min(
      99,
      Math.round(
        54 +
          (abstainGate ? 14 : 0) +
          (citationVerify ? 18 : 0) +
          (freshnessCheck ? 9 : 0) +
          (ctxRecallPct >= 80 ? 4 : -10)
      )
    )
  );
  const hallucinationPct = Math.max(1, 100 - faithfulnessPct);
  const citationPrecPct = citationVerify ? (freshnessCheck ? 97 : 86) : 48;
  const ragTriadScore = Number(
    (Math.cbrt((ctxRecallPct / 100) * (faithfulnessPct / 100) * (citationPrecPct / 100)) * 100).toFixed(1)
  );

  const statusLabel =
    ctxRecallPct < 70 && !abstainGate
      ? 'BLIND HALLUCINATION!'
      : !citationVerify
      ? 'UNVERIFIED CLAIMS!'
      : !freshnessCheck
      ? 'STALE CONFLICT!'
      : faithfulnessPct >= 95 && citationPrecPct >= 95 && ctxRecallPct >= 80
      ? 'GROUNDED OPTIMAL'
      : 'PARTIAL GUARD';

  const steps = [
    {
      index: 0,
      id: 'recall',
      label: `Audit Stage-1 Context Recall: ${ctxRecallPct}%`,
      codeLine: 1,
      archNodeId: 'recall',
      soundEvent: ctxRecallPct < 70 ? 'spill' : 'scan',
      activeChannels: [0],
      intensity: ctxRecallPct < 70 ? 0.94 : 0.72,
      durationMult: 0.9,
      visualPhase: 'recall',
      detail:
        ctxRecallPct < 70
          ? `Retrieval missed key facts (${ctxRecallPct}% recall) — generator is flying blind without abstention!`
          : `${ctxRecallPct}% of required answer facts are present in retrieved context.`,
    },
    {
      index: 1,
      id: 'abstain',
      label: abstainGate ? 'Evaluate Min-Score Abstention Gate ("I Don\'t Know" Guard)' : 'NO ABSTENTION: Force Answer Even on Empty Evidence!',
      codeLine: 2,
      archNodeId: 'abstain',
      soundEvent: abstainGate ? 'index' : 'spill',
      activeChannels: [0, 1],
      intensity: abstainGate ? 0.78 : 0.95,
      durationMult: 0.95,
      visualPhase: 'abstain',
      detail: abstainGate
        ? 'Refuses gracefully when top reranker score < τ_min, eliminating blind parametric guesses.'
        : 'Forcing generation on missing evidence causes confident hallucinations!',
    },
    {
      index: 2,
      id: 'fresh',
      label: freshnessCheck ? 'Resolve Timestamp Conflicts (Prefer Latest Authoritative Doc)' : 'IGNORE TIMESTAMPS: Mix 2021 & 2026 Policies!',
      codeLine: 3,
      archNodeId: 'fresh',
      soundEvent: freshnessCheck ? 'transform' : 'spill',
      activeChannels: [1, 2],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'fresh',
      detail: freshnessCheck
        ? 'Metadata recency filter suppresses outdated/superseded versions before synthesis.'
        : 'Contradictory stale chunks poison the prompt and yield outdated answers!',
    },
    {
      index: 3,
      id: 'nli',
      label: citationVerify ? `NLI Entailment Check & Inline Citations (Prec ${citationPrecPct}%)` : 'NO CLAIM CHECK: Unverified Free-Form Claims!',
      codeLine: 4,
      archNodeId: 'nli',
      soundEvent: citationVerify ? 'attention' : 'spill',
      activeChannels: [2, 3],
      intensity: 0.86,
      durationMult: 1.05,
      visualPhase: 'nli',
      detail: citationVerify
        ? 'Decomposes output into atomic claims and verifies entailment against exact [doc_id] spans.'
        : 'Unchecked generation fabricates plausible-sounding citations (48% citation precision!).',
    },
    {
      index: 4,
      id: 'eval',
      label: `RAG Triad Status: ${statusLabel} (Faithful ${faithfulnessPct}%)`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: statusLabel === 'GROUNDED OPTIMAL' ? 'emit' : 'spill',
      activeChannels: [3, 4],
      intensity: 0.9,
      durationMult: 1.1,
      visualPhase: 'eval',
      detail: `Faithfulness = ${faithfulnessPct}% · Hallucination = ${hallucinationPct}% · Triad = ${ragTriadScore}.`,
    },
  ];

  return {
    abstainGate,
    citationVerify,
    freshnessCheck,
    ctxRecallPct,
    faithfulnessPct,
    hallucinationPct,
    citationPrecPct,
    ragTriadScore,
    statusLabel,
    audioChannels: ['Ctx Recall', 'Abstain Gate', 'Freshness', 'NLI Verify', 'Triad Score'],
    metrics: [
      { id: 'faith', label: 'Faithfulness', value: `${faithfulnessPct}%` },
      { id: 'halluc', label: 'Halluc Rate', value: `${hallucinationPct}%` },
      { id: 'cite', label: 'Cite Prec', value: `${citationPrecPct}%` },
      { id: 'triad', label: 'RAG Triad', value: `${ragTriadScore}` },
      { id: 'status', label: 'Status', value: statusLabel },
    ],
    steps,
  };
}

export const GROUNDEDNESS_RAG_FAILURES_TOPIC = {
  id: 'groundedness-rag-failures',
  groupId: 'retrieval-rag',
  wave: 3,
  accent: '#f472b6',
  codeLang: 'python',
  fallbackTitle: 'Groundedness & RAG Failure Modes',
  fallbackSummary:
    'Inspect the 3D RAG Triad (Context Recall, Faithfulness, Citation Precision), separate retrieval misses from synthesis hallucinations, and lock down claims with NLI + Abstention.',
  params: [
    {
      id: 'abstainGate',
      label: 'Abstention Threshold',
      kind: 'enum',
      options: [
        { value: 0, label: 'Always Answer (Guesses!)' },
        { value: 1, label: 'Min-Score Abstention Gate' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'citationVerify',
      label: 'Claim & Citation Audit',
      kind: 'enum',
      options: [
        { value: 0, label: 'Off (Unverified Claims!)' },
        { value: 1, label: 'NLI Entailment + Citations' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'freshnessCheck',
      label: 'Freshness & Conflicts',
      kind: 'enum',
      options: [
        { value: 0, label: 'Ignore Dates (Stale Docs!)' },
        { value: 1, label: 'Recency + Conflict Guard' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 0 },
    },
    {
      id: 'ctxRecallPct',
      label: 'Context Recall (%)',
      kind: 'range',
      min: 40,
      max: 100,
      step: 10,
      default: 90,
      tierDefaults: { basic: 90, intermediate: 50, advanced: 90 },
    },
  ],
  architecture: {
    title: 'Grounded RAG Defense-in-Depth: Abstention, Recency Guard & NLI Claim Audit',
    nodes: [
      { id: 'recall', label: 'Context Recall Audit', role: 'Separates retrieval vs synthesis bugs', pos: [-2.6, 0.5, 0], accent: '#38bdf8' },
      { id: 'abstain', label: 'Abstention Gate (τ)', role: 'Refuses when retrieved score < τ_min', pos: [-1.25, -0.3, 0.4], accent: '#fbbf24' },
      { id: 'fresh', label: 'Freshness & Conflict', role: 'Drops superseded stale policy versions', pos: [0.05, 0.45, -0.3], accent: '#a78bfa' },
      { id: 'nli', label: 'NLI Entailment Guard', role: 'Verifies every claim against [doc_id]', pos: [1.35, -0.25, 0.35], accent: '#f472b6' },
      { id: 'eval', label: '99% Faithful Output', role: 'Cited, auditable, zero-guess answer', pos: [2.65, 0.4, 0], accent: '#34d399' },
    ],
    edges: [
      ['recall', 'abstain'],
      ['abstain', 'fresh'],
      ['fresh', 'nli'],
      ['nli', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'Every RAG bug falls into two buckets: Retrieval Misses (evidence wasn\'t fetched) or Synthesis Hallucinations (evidence was fetched, but the LLM ignored or extrapolated past it).',
      codeLines: [
        '# Grounded RAG Defense: Abstain + Recency Filter + NLI Claim Check',
        'docs = filter_latest_versions(retrieve(query))',
        'if max(d.rerank_score for d in docs) < 0.65:',
        '    return "Insufficient verified evidence in indexed corpus."',
        'draft = llm.generate_with_inline_citations(query, docs)',
        'return nli_verify_claims(draft, docs)  # 99% faithful, 97% cite prec!',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'In the RAG Triad diagnostic framework, if Context Recall is 95% (the right document was retrieved) but Faithfulness is only 58%, where is the failure occurring?',
        choices: [
          { id: 'synth_halluc', label: 'Synthesis hallucination — the retriever found the evidence, but the generator ignored or extrapolated beyond the retrieved chunks without NLI claim verification' },
          { id: 'bad_chunk', label: 'The vector index failed to return any documents at all' },
          { id: 'bpe_bug', label: 'The tokenizer deleted all whitespace from the prompt' },
        ],
        correctChoiceId: 'synth_halluc',
        successFeedback: 'Spot on! Separating Context Recall from Faithfulness tells you immediately whether to fix retrieval or generation!',
        hintFeedback: 'Set Context Recall = 90% with Claim Verification OFF and watch Faithfulness stay low despite great retrieval!',
      },
    },
    intermediate: {
      summary:
        'Context Recall fell to 50% and Abstention is OFF, driving a 47% blind hallucination rate! Repair recall (>= 80%) and enable abstention / claim verification to cut hallucinations <= 15%.',
      codeLines: [
        '# Stop Blind Hallucinations: Abstention Gate + Claim Verification',
        'if top_score < MIN_CONFIDENCE_TAU:',
        '    return abstain_response(reason="low_retrieval_recall")',
        'claims = decompose_claims(answer)',
        'supported = [c for c in claims if nli_entails(context, c) > 0.8]',
        '# Drops hallucination rate from 47% -> <5%!',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Stop Blind Hallucinations: Hallucination rate hit 47%! Achieve Faithfulness >= 85% and Halluc Rate <= 15%.',
        check: (params, sim) => sim.faithfulnessPct >= 85 && sim.hallucinationPct <= 15,
        successFeedback: 'Hallucinations crushed! Abstention + NLI claim checking pushed faithfulness above 85%.',
        hintFeedback: 'Raise Context Recall >= 80%, enable Min-Score Abstention Gate, and enable NLI Entailment + Citations.',
      },
    },
    advanced: {
      summary:
        'Enterprise RAG requires defense-in-depth even when retrieval is strong (90% recall): turn ON Abstention, NLI Entailment + Inline Citations, AND Recency + Conflict Guard for 99% Faithfulness.',
      codeLines: [
        '# Staff Zero-Hallucination RAG Triad Audit',
        'fresh_ctx = resolve_policy_conflicts(retrieved, prefer="newest")',
        'assert max_score(fresh_ctx) >= TAU_ABSTAIN',
        'answer = generate_cited_answer(query, fresh_ctx)',
        'audit = run_nli_entailment_guard(answer, fresh_ctx)',
        'assert audit.faithfulness >= 0.95 and audit.citation_prec >= 0.95',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Enterprise Groundedness: Lock down all three failure modes to GROUNDED OPTIMAL (Faithfulness >= 95%, Cite Prec >= 95%, Halluc <= 5%)!',
        check: (params, sim) =>
          sim.ctxRecallPct >= 80 &&
          sim.abstainGate === 1 &&
          sim.citationVerify === 1 &&
          sim.freshnessCheck === 1 &&
          sim.faithfulnessPct >= 95 &&
          sim.citationPrecPct >= 95 &&
          sim.hallucinationPct <= 5 &&
          sim.statusLabel === 'GROUNDED OPTIMAL',
        successFeedback: 'Zero-guess enterprise RAG! Abstention + Freshness Guard + NLI Claim Verification achieved 99% faithfulness & 97% citation precision.',
        hintFeedback: 'Keep Context Recall >= 80% and enable Abstention Gate, NLI Entailment + Citations, AND Recency + Conflict Guard.',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: 'recall, faith, cite = 0.90, 0.99, 0.97',
    runnableCode: `triad = (recall * faith * cite) ** (1/3) * 100
print(f"RAG Triad geometric mean: {triad:.1f}")`,
    expectedCheck: 'RAG Triad geometric mean:',
  },
  simulate: simulateGroundednessRag,
};

export default GROUNDEDNESS_RAG_FAILURES_TOPIC;
