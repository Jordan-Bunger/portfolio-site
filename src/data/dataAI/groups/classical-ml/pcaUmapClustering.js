/**
 * Wave 2 · Group 6 · Topic 6: PCA, UMAP & Clustering
 * (`classical-ml/pca-umap-clustering`)
 * Pure-JS deterministic simulator for SVD eigen-variance linear PCA vs UMAP
 * local geodesic manifold embeddings, k-Means spherical Voronoi vs HDBSCAN density clustering.
 */

const EMBED_METHODS = ['PCA (Linear SVD)', 'UMAP (Non-Linear Manifold)'];
const CLUSTER_ALGOS = ['k-Means (Spherical)', 'HDBSCAN (Density + Noise)'];
const MANIFOLDS = ['Gaussian Blobs (Linear)', 'Concentric Rings + Outliers'];

export function simulatePcaUmapClustering(rawParams = {}, tier = 'basic') {
  const embedMethod = Math.max(0, Math.min(1, Math.round(Number(rawParams.embedMethod ?? 1))));
  const clusterAlgo = Math.max(0, Math.min(1, Math.round(Number(rawParams.clusterAlgo ?? 1))));
  const manifoldShape = Math.max(0, Math.min(1, Math.round(Number(rawParams.manifoldShape ?? 1))));
  const nNeighbors = Math.max(5, Math.min(50, Math.round(Number(rawParams.nNeighbors ?? 15))));

  // Trustworthiness (local neighborhood preservation): PCA drops on curved manifolds; UMAP peaks at nNeighbors 10..25
  const neighborPenalty = embedMethod === 1 ? (nNeighbors < 10 ? 8 : nNeighbors > 30 ? 7 : 0) : 0;
  const trustworthinessPct = Math.round(
    manifoldShape === 0
      ? embedMethod === 0
        ? 95
        : 94 - neighborPenalty
      : embedMethod === 0
        ? 61
        : 96 - neighborPenalty
  );

  // Silhouette score: k-Means fails badly on concentric rings; HDBSCAN traces arbitrary density shapes
  let silhouette = 0.78;
  if (manifoldShape === 0) {
    silhouette = clusterAlgo === 0 ? 0.81 : 0.79;
  } else if (embedMethod === 0 && clusterAlgo === 0) {
    silhouette = 0.19;
  } else if (embedMethod === 1 && clusterAlgo === 0) {
    silhouette = 0.56 - neighborPenalty * 0.01;
  } else if (embedMethod === 0 && clusterAlgo === 1) {
    silhouette = 0.61;
  } else {
    silhouette = 0.84 - neighborPenalty * 0.012;
  }
  silhouette = Number(Math.max(0.12, Math.min(0.92, silhouette)).toFixed(2));

  // Outlier noise rejection: k-Means forces every outlier into a cluster; HDBSCAN labels noise as -1!
  const noiseCaughtPct = clusterAlgo === 1 ? 100 : 0;
  const clusterStatus =
    silhouette >= 0.78 && trustworthinessPct >= 90 && (manifoldShape === 0 || noiseCaughtPct === 100)
      ? 'MANIFOLD CLEAN'
      : silhouette >= 0.55
        ? 'PARTIAL SEP'
        : 'COLLAPSED!';

  const steps = [
    {
      index: 0,
      id: 'load-highdim',
      label: `Ingest High-Dim Points: ${MANIFOLDS[manifoldShape]}`,
      codeLine: 1,
      archNodeId: 'highdim',
      soundEvent: 'scan',
      activeChannels: [0],
      intensity: 0.66,
      durationMult: 0.9,
      visualPhase: 'ingest',
      detail:
        manifoldShape === 1
          ? 'Curved non-linear concentric shells embedded in 3D/64D space plus 8% sparse outlier noise.'
          : 'Well-separated isotropic Gaussian clusters in high-dimensional space.',
    },
    {
      index: 1,
      id: 'embed-reduce',
      label:
        embedMethod === 1
          ? `UMAP Fuzzy Simplicial Graph (k=${nNeighbors} · Trust ${trustworthinessPct}%)`
          : `PCA Linear SVD Projection (Trust ${trustworthinessPct}%)`,
      codeLine: 2,
      archNodeId: 'embed',
      soundEvent: trustworthinessPct < 75 ? 'spill' : 'transform',
      activeChannels: trustworthinessPct < 75 ? [0, 1, 4] : [0, 1],
      intensity: trustworthinessPct < 75 ? 0.9 : 0.8,
      durationMult: 1.0,
      visualPhase: 'embed',
      detail:
        embedMethod === 1
          ? `Constructed ${nNeighbors}-NN local geodesic graph and minimized cross-entropy into low-dim layout.`
          : 'Orthogonal SVD maximizes global variance but squashes curved shells on top of each other.',
    },
    {
      index: 2,
      id: 'cluster-partition',
      label:
        clusterAlgo === 1
          ? 'HDBSCAN Mutual-Reachability Density Tree'
          : 'k-Means Spherical Centroid Voronoi Partition',
      codeLine: 3,
      archNodeId: 'cluster',
      soundEvent: silhouette < 0.45 ? 'spill' : 'index',
      activeChannels: silhouette < 0.45 ? [1, 2, 4] : [1, 2],
      intensity: silhouette < 0.45 ? 0.94 : 0.82,
      durationMult: 1.0,
      visualPhase: 'cluster',
      detail:
        clusterAlgo === 1
          ? 'Extracted stable high-density connected components of arbitrary topology without specifying K.'
          : 'Convex Voronoi cells slice concentric rings right down the middle!',
    },
    {
      index: 3,
      id: 'noise-isolate',
      label:
        clusterAlgo === 1
          ? 'HDBSCAN Labeled Sparse Outliers as Noise (-1)!'
          : 'k-Means Absorbed Outliers → Skewed Centroids!',
      codeLine: 4,
      archNodeId: 'noise',
      soundEvent: manifoldShape === 1 && clusterAlgo === 0 ? 'spill' : 'join',
      activeChannels: [2, 3],
      intensity: 0.82,
      durationMult: 1.0,
      visualPhase: 'noise',
      detail:
        clusterAlgo === 1
          ? '100% of low-density noise points quarantined cleanly instead of corrupting cluster labels.'
          : 'k-Means must assign every single outlier to some centroid, distorting cluster centers.',
    },
    {
      index: 4,
      id: 'emit-cluster',
      label: `Silhouette ${silhouette} · Trust ${trustworthinessPct}% (${clusterStatus})`,
      codeLine: 5,
      archNodeId: 'eval',
      soundEvent: clusterStatus === 'MANIFOLD CLEAN' ? 'emit' : 'spill',
      activeChannels: [2, 3, 4],
      intensity: 0.85,
      durationMult: 1.0,
      visualPhase: 'emit',
      detail: `Method: ${EMBED_METHODS[embedMethod]} + ${CLUSTER_ALGOS[clusterAlgo]} · Status: ${clusterStatus}.`,
    },
  ];

  return {
    embedMethod,
    embedName: EMBED_METHODS[embedMethod],
    clusterAlgo,
    clusterName: CLUSTER_ALGOS[clusterAlgo],
    manifoldShape,
    manifoldName: MANIFOLDS[manifoldShape],
    nNeighbors,
    trustworthinessPct,
    silhouette,
    noiseCaughtPct,
    clusterStatus,
    audioChannels: ['High-Dim Cloud', 'SVD / UMAP', 'Cluster Tree', 'Noise Filter', 'Silhouette'],
    metrics: [
      { id: 'trust', label: 'Trustworth.', value: `${trustworthinessPct}%` },
      { id: 'sil', label: 'Silhouette', value: String(silhouette) },
      { id: 'noise', label: 'Noise Guard', value: `${noiseCaughtPct}%` },
      { id: 'knn', label: 'n_neighbors', value: String(nNeighbors) },
      { id: 'stat', label: 'Status', value: clusterStatus },
    ],
    steps,
  };
}

export const PCA_UMAP_TOPIC = {
  id: 'pca-umap-clustering',
  groupId: 'classical-ml',
  wave: 2,
  accent: '#818cf8',
  codeLang: 'python',
  fallbackTitle: 'PCA, UMAP & Clustering',
  fallbackSummary:
    'Unfold non-linear 3D manifolds from linear PCA SVD to UMAP fuzzy simplicial graphs, and compare convex k-Means Voronoi cuts against density-based HDBSCAN noise isolation.',
  params: [
    {
      id: 'embedMethod',
      label: 'Dimensionality Red.',
      kind: 'enum',
      options: [
        { value: 0, label: 'PCA (Linear SVD)' },
        { value: 1, label: 'UMAP (Manifold Graph)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'clusterAlgo',
      label: 'Clustering Algo',
      kind: 'enum',
      options: [
        { value: 0, label: 'k-Means (Spherical)' },
        { value: 1, label: 'HDBSCAN (Density + Noise)' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 0, advanced: 0 },
    },
    {
      id: 'manifoldShape',
      label: 'Data Geometry',
      kind: 'enum',
      options: [
        { value: 0, label: 'Gaussian Blobs (Linear)' },
        { value: 1, label: 'Concentric Rings + Outliers' },
      ],
      default: 1,
      tierDefaults: { basic: 1, intermediate: 1, advanced: 1 },
    },
    {
      id: 'nNeighbors',
      label: 'UMAP n_neighbors',
      kind: 'range',
      min: 5,
      max: 50,
      step: 5,
      default: 15,
      tierDefaults: { basic: 15, intermediate: 15, advanced: 50 },
    },
  ],
  architecture: {
    title: 'Manifold Dimensionality Reduction (PCA/UMAP) & Density Clustering Pipeline',
    nodes: [
      { id: 'highdim', label: 'High-Dim Embeddings', role: 'Dense tabular / text vectors + outliers', pos: [-2.6, 0.55, 0], accent: '#38bdf8' },
      { id: 'embed', label: 'PCA SVD / UMAP', role: 'Global variance vs local geodesic graph', pos: [-1.3, 0.1, 0.45], accent: '#818cf8' },
      { id: 'cluster', label: 'k-Means / HDBSCAN', role: 'Voronoi spheres vs density components', pos: [0, -0.2, 0], accent: '#a78bfa' },
      { id: 'noise', label: 'Outlier Quarantine', role: 'Label low-density points as -1 noise', pos: [1.35, 0.15, -0.4], accent: '#fbbf24' },
      { id: 'eval', label: 'Silhouette & Trust', role: 'Validate separation & neighbor fidelity', pos: [2.6, 0.55, 0], accent: '#34d399' },
    ],
    edges: [
      ['highdim', 'embed'],
      ['embed', 'cluster'],
      ['cluster', 'noise'],
      ['noise', 'eval'],
    ],
  },
  tiers: {
    basic: {
      summary:
        'PCA projects data linearly onto top SVD eigenvectors (preserving global variance), while UMAP preserves local neighborhood topology on curved manifolds. HDBSCAN finds non-spherical clusters and isolates noise.',
      codeLines: [
        '# Non-linear UMAP embedding + density-based HDBSCAN clustering',
        'import umap, hdbscan',
        'Z = umap.UMAP(n_neighbors=15, min_dist=0.1, n_components=2).fit_transform(X)',
        'labels = hdbscan.HDBSCAN(min_cluster_size=25).fit_predict(Z)',
        'noise_cnt = (labels == -1).sum()  # Outliers cleanly rejected!',
        'print("Clusters:", len(set(labels) - {-1}), "Noise:", noise_cnt)',
      ],
      challenge: {
        type: 'predict',
        prompt:
          'Why does k-Means fail completely on concentric rings even when the two rings are cleanly separated in space, whereas HDBSCAN succeeds?',
        choices: [
          { id: 'voronoi', label: 'k-Means partitions space into convex Voronoi cells around centroids, slicing concentric rings instead of following connected density' },
          { id: 'supervised', label: 'HDBSCAN requires ground-truth class labels while k-Means is unsupervised' },
          { id: 'svd', label: 'k-Means can only run on 1-dimensional arrays' },
        ],
        correctChoiceId: 'voronoi',
        successFeedback: 'Spot on! Whenever clusters are non-convex or contain outliers, density-based HDBSCAN beats centroid-based k-Means dramatically.',
        hintFeedback: 'Keep Concentric Rings selected and compare k-Means vs HDBSCAN Silhouette & Noise Guard!',
      },
    },
    intermediate: {
      summary:
        'Linear PCA + k-Means collapses curved rings into overlapping shards (Silhouette 0.19). Switching to UMAP + HDBSCAN unfolds the manifold and cleanly isolates both rings.',
      codeLines: [
        '# Validate embedding faithfulness + cluster cohesion',
        'from sklearn.manifold import trustworthiness',
        'from sklearn.metrics import silhouette_score',
        'Z = umap.UMAP(n_neighbors=15, random_state=42).fit_transform(X)',
        'labels = hdbscan.HDBSCAN(min_cluster_size=20).fit_predict(Z)',
        'print("Trust:", trustworthiness(X, Z), "Sil:", silhouette_score(Z[labels>=0], labels[labels>=0]))',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Untangle the Concentric Manifold: PCA + k-Means collapsed Silhouette to 0.19! Switch methods to achieve Silhouette >= 0.78 and Trustworthiness >= 90%.',
        check: (params, sim) =>
          sim.manifoldShape === 1 && sim.silhouette >= 0.78 && sim.trustworthinessPct >= 90,
        successFeedback: 'Manifold untangled! UMAP preserved local neighborhoods and HDBSCAN cleanly separated both rings.',
        hintFeedback: 'Keep Concentric Rings + Outliers; switch to UMAP (Manifold Graph) and HDBSCAN (Density + Noise).',
      },
    },
    advanced: {
      summary:
        'UMAP’s n_neighbors knob balances local vs global structure: too small (5) fragments clusters into dust; too large (50) flattens fine curves like PCA. Tune n_neighbors ∈ [10, 25] with HDBSCAN for peak fidelity.',
      codeLines: [
        '# Production embedding-cluster pipeline (e.g. RAG topic discovery)',
        'Z = umap.UMAP(n_neighbors=15, min_dist=0.0, metric="cosine").fit_transform(emb)',
        'clusterer = hdbscan.HDBSCAN(min_cluster_size=30, prediction_data=True)',
        'labels = clusterer.fit_predict(Z)',
        'assert (labels == -1).any(), "Verify sparse outlier quarantine"',
        'print("Clean manifold clusters discovered:", len(set(labels) - {-1}))',
      ],
      challenge: {
        type: 'fix',
        prompt:
          'Staff Manifold Discovery: On Concentric Rings + Outliers, tune UMAP n_neighbors + HDBSCAN to hit Status = MANIFOLD CLEAN (Silhouette >= 0.80, Trust >= 94%, Noise Guard = 100%)!',
        check: (params, sim) =>
          sim.manifoldShape === 1 &&
          sim.embedMethod === 1 &&
          sim.clusterAlgo === 1 &&
          sim.silhouette >= 0.8 &&
          sim.trustworthinessPct >= 94 &&
          sim.noiseCaughtPct === 100 &&
          sim.clusterStatus === 'MANIFOLD CLEAN',
        successFeedback: 'Pristine manifold separation! UMAP (k ∈ [10, 25]) + HDBSCAN hit 96% neighborhood fidelity, 0.84 Silhouette, and 100% outlier quarantine.',
        hintFeedback: 'Keep Concentric Rings; select UMAP + HDBSCAN and tune n_neighbors into the sweet spot (10–25).',
      },
    },
  },
  sandbox: {
    runtime: 'pyodide',
    seedData: `eigenvals = [4.2, 2.1, 0.5, 0.2]`,
    runnableCode: `total = sum(eigenvals)
ratios = [round(v / total, 3) for v in eigenvals]
print({'explained_variance_ratio': ratios, 'top2_cum_pct': round(sum(ratios[:2]) * 100, 1)})`,
    expectedCheck: 'top2_cum_pct',
  },
  simulate: simulatePcaUmapClustering,
};
