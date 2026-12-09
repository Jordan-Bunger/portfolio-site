export default {
  'hybrid-rag-pipeline': {
    title: 'Recherche Hybride & Pipeline RAG',
    summary:
      'Fusionnez recherche vectorielle HNSW et BM25 lexical via Reciprocal Rank Fusion (RRF), activez le reranking Cross-Encoder et équilibrez Recall@k, latence et tokens en 3D.',
    params: {
      alpha: { label: 'Poids Dense (α)' },
      rrfK: { label: 'Constante RRF (k)' },
      topK: { label: 'Top-K Contexte' },
      efSearch: { label: 'HNSW efSearch' },
      rerankOn: {
        label: 'Rerank Cross-Encoder',
        options: { 1: 'Activé', 0: 'Désactivé' },
      },
    },
    architecture: {
      title: 'Architecture RAG Hybride en Production',
      nodes: {
        encoder: { label: 'Double Encodeur Requête', role: 'Embedding dense + analyseur lexical' },
        dense: { label: 'Index Vectoriel HNSW', role: 'Parcours graphe ANN sémantique' },
        sparse: { label: 'Index Inversé BM25', role: 'Codes d’erreur exacts & entités' },
        fusion: { label: 'Reciprocal Rank Fusion', role: 'Fusion de rangs α/(k+r)' },
        rerank: { label: 'Reranker Cross-Encoder', role: 'Affinage conjoint requête-passage' },
        llm: { label: 'LLM Générateur Sourcé', role: 'Réponse citée sous plafond de tokens' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Les vecteurs denses saisissent le sens paraphrasé tandis que BM25 repère les codes exacts. RRF fusionne les deux classements sans calibrer des scores hétérogènes.',
        codeLines: [
          '# Recherche hybride Dense + BM25 avec Reciprocal Rank Fusion',
          'q_vec, q_terms = embed(query), tokenize_bm25(query)',
          'dense_hits = hnsw_index.search(q_vec, ef=ef_search)',
          'sparse_hits = bm25_index.search(q_terms)',
          'rrf[d] = alpha/(k + r_dense[d]) + (1-alpha)/(k + r_bm25[d])',
          'ranked = cross_encoder.rerank(query, top_n(rrf)) if rerank else top_k(rrf)',
          'answer = llm.generate(query, context=ranked[:top_k])',
        ],
        challenge: {
          prompt:
            'Un utilisateur cherche le code exact « EXACT_ERR_429 ». Pourquoi la recherche dense pure (α = 1,0) le classe-t-elle souvent mal face à RRF hybride ?',
          choices: {
            lexical: 'Les embeddings denses lissent les identifiants rares, tandis que BM25 donne un fort IDF aux correspondances exactes',
            tokens: 'Les embeddings denses sont limités à 100 documents',
            causal: 'Le masque causal cache les chiffres dans les requêtes',
          },
          successFeedback:
            'Exact ! Associer précision lexicale BM25 et rappel sémantique dense évite les échecs sur les identifiants rares.',
          hintFeedback:
            'Testez α = 1,0 face à 0,50 sans Rerank et observez le rang du document D2 (EXACT_ERR_429).',
        },
      },
      intermediate: {
        summary:
          'La recherche en deux étapes associe un fort rappel rapide (HNSW + BM25 + RRF) à un Cross-Encoder précis à attention conjointe.',
        codeLines: [
          '# Recherche en deux étapes : fusion rappel élevé + rerank haute précision',
          'q_vec, q_terms = dual_encode(query)',
          'dense_ranks = rank_map(hnsw.query(q_vec, ef_search=ef_search))',
          'sparse_ranks = rank_map(bm25.query(q_terms))',
          'fused = rrf_merge(dense_ranks, sparse_ranks, alpha=alpha, k=rrf_k)',
          'top_docs = rerank_cross_encoder(query, fused[:8]) if rerank_on else fused',
          'return build_cited_prompt(query, top_docs[:top_k])',
        ],
        challenge: {
          prompt:
            'Réparez le Pipeline : la recherche dense sans Rerank rate des documents exacts ! Réglez α, efSearch et Rerank pour 100 % Recall@4 ET 100 % Prec@4.',
          successFeedback:
            '100 % Recall@4 et Precision@4 ! La fusion hybride + cross-encoder a écarté tous les distracteurs.',
          hintFeedback:
            'Gardez Top-K = 4, α vers 0,45–0,65, efSearch >= 48 et activez le Rerank Cross-Encoder.',
        },
      },
      advanced: {
        summary:
          'En production, un RAG arbitre le front de Pareto entre Recall@k, Precision@k, latence p95 (efSearch + rerank) et budget de tokens.',
        codeLines: [
          '# Routeur RAG Hybride sous budget de latence et de tokens',
          'q_vec, q_terms = encode_with_cache(query)',
          'dense = hnsw.search(q_vec, ef_search=ef_search)   # O(ef * log N)',
          'sparse = bm25.search(q_terms, top_n=24)',
          'fused = rrf(dense, sparse, alpha=alpha, k=rrf_k)',
          'reranked = cross_encoder.batch_score(query, fused) if rerank_on else fused',
          'assert total_tokens(reranked[:top_k]) <= 900 and latency_ms <= 95',
        ],
        challenge: {
          prompt:
            'Défi SLA Production : Atteignez simultanément Recall@K = 100 %, Prec@K = 100 %, Context Toks <= 860 ET Est. Latency <= 85 ms !',
          successFeedback:
            'SLA tenu ! α équilibré, efSearch (48–64), Top-K=4 et reranking atteignent 100 % sous 85 ms.',
          hintFeedback:
            'Utilisez Top-K = 4, Rerank Activé, α ~ 0,5 et efSearch entre 48 et 64 pour rester <= 85 ms.',
        },
      },
    },
  },
  'chunking-strategies': {
    title: 'Stratégies de Chunking & Chevauchement',
    summary:
      'Découpez des rubans 3D en fragments enfants sous des cadres Parent, observez la dilution à 1 024 tokens et activez les en-têtes contextuels.',
    params: {
      strategy: {
        label: 'Stratégie de Découpage',
        options: { 0: 'Taille Fixe (Coupures Brutes !)', 1: 'Récursif Markdown/Code', 2: 'Hiérarchique Document Parent' },
      },
      chunkSize: { label: 'Taille Fragment Enfant (tok)' },
      overlapPct: { label: 'Chevauchement Glissant (%)' },
      headerInject: {
        label: 'En-têtes Contextuels',
        options: { 0: 'Fragments Bruts (Sans En-tête)', 1: 'Fil d’Ariane + En-tête Contextuel' },
      },
    },
    architecture: {
      title: 'Chunking Hiérarchique Small-to-Big & Contextual Retrieval',
      nodes: {
        parse: { label: 'Parseur AST / Markdown', role: 'Préserve titres, tableaux et code' },
        split: { label: 'Découpeur Enfant (256–512)', role: '10–20 % d’overlap relie les bordures' },
        header: { label: 'En-tête Contextuel', role: 'Préfixe titre + section à chaque chunk' },
        parent: { label: 'Store Document Parent', role: 'Cherche l’enfant précis → renvoie le parent' },
        eval: { label: 'Porte Rappel 98 %', role: '0 % coupures & vecteurs ultra-nets' },
      },
    },
    tiers: {
      basic: {
        summary:
          'La qualité RAG commence avant les embeddings : les coupures fixes brisent les phrases et les gros blocs diluent les vecteurs. Découpe structurée + overlap règlent les deux.',
        codeLines: [
          '# Chunking Document Parent (Small-to-Big) + En-tête Contextuel',
          'for parent in split_markdown_sections(doc, max_tokens=1500):',
          '    for child in recursive_split(parent, size=256, overlap=40):',
          '        ctx = f"[{doc.title} > {parent.heading}]\\n{child.text}"',
          '        vector_db.upsert(id=child.id, vec=embed(ctx), parent_id=parent.id)',
          '# Chercher l’enfant 256 tok -> fournir la section parente au LLM !',
        ],
        challenge: {
          prompt:
            'Pourquoi le chunking Document Parent (Small-to-Big) surpasse-t-il l’embedding direct de blocs de 1 024 tokens ?',
          choices: {
            small_to_big: 'Les petits enfants (128–256 tok) offrent un foyer sémantique précis à la recherche, tandis que renvoyer la section parente garde tout le contexte LLM',
            less_ram: 'Le chunking Document Parent efface le texte original du document',
            no_vectors: 'Le chunking Document Parent supprime totalement le besoin d’embeddings',
          },
          successFeedback: 'Exact ! Découpler l’unité de recherche de l’unité de génération résout le compromis précision/contexte !',
          hintFeedback: 'Comparez Taille Fixe à 1 024 tokens (EMBED DILUTION !) à Document Parent à 256–512 tokens !',
        },
      },
      intermediate: {
        summary:
          'La taille fixe 1 024 sans overlap casse 68 % des frontières et fait chuter Recall@5 à 37 %. Passez au découpage structuré avec overlap + en-têtes.',
        codeLines: [
          '# Corriger la Dilution : Découpeur Récursif + Overlap + En-têtes',
          'splitter = RecursiveCharacterTextSplitter(',
          '    separators=["\\n## ", "\\n\\n", "\\n", ". "],',
          '    chunk_size=384, chunk_overlap=60  # ~15 % chevauchement !',
          ')',
          'chunks = [f"{doc_title}: {c}" for c in splitter.split_text(body)]',
        ],
        challenge: {
          prompt:
            'Corrigez la Dilution : Taille Fixe 1 024 a cassé 68 % des bordures (37 % Rappel) ! Obtenez Mid-Cuts <= 10 % et Recall@5 >= 85 %.',
          successFeedback: 'Frontières propres & vecteurs nets ! Découpe structurée + overlap + en-têtes ont dépassé 85 % Recall@5.',
          hintFeedback: 'Choisissez Récursif ou Document Parent, taille <= 512, overlap 10–20 % et En-têtes ON.',
        },
      },
      advanced: {
        summary:
          'Le Contextual Retrieval associe Document Parent Hiérarchique (0 % coupures), enfants 256–512, overlap 10–20 % et En-têtes Fil d’Ariane pour 98 % Recall@5.',
        codeLines: [
          '# Pipeline Staff Contextual Parent-Document (style Anthropic)',
          'child_chunks = hierarchical_split(doc, child_tok=256, overlap_pct=15)',
          'enriched = [prepend_context_header(c, doc.summary) for c in child_chunks]',
          'hits = index.search(embed(query), top_k=5)',
          'parents = doc_store.mget([h.parent_id for h in hits])',
          '# 0 % coupures · 98 % Recall@5 · Contexte de section complet !',
        ],
        challenge: {
          prompt:
            'Staff Contextual Retrieval : Passez de Taille Fixe 1 024 à CONTEXTUAL OPTIMAL (0 % Mid-Cuts, Recall@5 >= 95 %, Overlap 10–20 %) !',
          successFeedback: 'Contextual Retrieval optimal ! Parent-Doc + En-têtes + Overlap ont atteint 98 % Recall@5 sans coupure.',
          hintFeedback: 'Choisissez Hiérarchique Document Parent, taille <= 512, overlap 10–20 % et En-tête Contextuel ON.',
        },
      },
    },
  },
  'dense-vs-sparse-retrieval': {
    title: 'Bi-Encodeurs Denses vs. BM25/SPLADE',
    summary:
      'Comparez une hypersphère Dense 3D aux tours inversées BM25 IDF : voyez le Dense rater ERR_429, BM25 rater les synonymes et l’Hybride + Cosinus L2 les unir.',
    params: {
      retrieverMode: {
        label: 'Architecture de Recherche',
        options: { 0: 'BM25 Lexical Seul', 1: 'Bi-Encodeur Dense Seul', 2: 'Clairsemé Appris (SPLADE)', 3: 'Hybride Dense + BM25' },
      },
      queryProfile: {
        label: 'Profil de Requête',
        options: { 0: 'Conceptuel / Paraphrase', 1: 'Code Erreur / SKU Exact', 2: 'Requêtes Mixtes Entreprise' },
      },
      bm25K1: { label: 'Saturation TF BM25 (k₁)' },
      normCosine: {
        label: 'Normalisation Vectorielle',
        options: { 0: 'Produit Scalaire Brut', 1: 'Cosinus Normalisé L2' },
      },
    },
    architecture: {
      title: 'Recherche Duale : Hypersphère Dense L2 + Index Inversé BM25/SPLADE',
      nodes: {
        encode: { label: 'Encodeur Dual', role: 'Projette dans ℝ^1536 + termes lexicaux' },
        dense: { label: 'Hypersphère Dense L2', role: 'Capte paraphrases & intention sémantique' },
        sparse: { label: 'Index BM25 / SPLADE', role: 'Match IDF exact sur SKUs & codes erreur' },
        fuse: { label: 'Fusion RRF', role: 'Fusionne les rangs sans biais d’échelle' },
        eval: { label: 'Porte NDCG 0,96', role: 'Performant en conceptuel et en exact' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Les Bi-Encodeurs Denses excellent sur les paraphrases tandis que BM25/IDF domine les identifiants exacts (ERR_429, SKU). L’Hybride ou SPLADE réunit les deux.',
        codeLines: [
          '# Recherche Duale : Cosinus L2 Dense + BM25 Lexical',
          'q_vec = F.normalize(bi_encoder.encode(query), p=2, dim=-1)',
          'dense_hits = vec_index.search(q_vec, top_k=20)    # Rappel conceptuel',
          'sparse_hits = bm25_index.search(query, k1=1.2)    # ERR_429 exact',
          'fused = reciprocal_rank_fusion(dense_hits, sparse_hits, k=60)',
          '# Capte à la fois les synonymes ET les identifiants rares exacts !',
        ],
        challenge: {
          prompt:
            'Pourquoi les Bi-Encodeurs Denses purs échouent-ils souvent sur des requêtes contenant des codes erreur exacts ou références (ex. ERR_429_QUOTA) ?',
          choices: {
            lexical_gap: 'Les vecteurs denses lissent le sens en voisinages continus et perdent les correspondances lexicales rares que BM25/IDF trouve aisément',
            too_long: 'Les Bi-Encodeurs ne peuvent pas encoder de chaînes de plus de 10 caractères',
            no_gpu: 'Les embeddings denses ne tournent que sur CPU et ignorent les majuscules',
          },
          successFeedback: 'Exact ! Les embeddings lissent les identifiants rares, rendant BM25/SPLADE indispensable en entreprise !',
          hintFeedback: 'Choisissez Bi-Encodeur Dense Seul sur Code Erreur / SKU et voyez Exact SKU chuter à 44 % !',
        },
      },
      intermediate: {
        summary:
          'Sur Code Erreur / SKU exact, le Dense seul chute à 44 % ! Ajoutez le matching lexical (BM25, SPLADE ou Hybride) et le Cosinus L2.',
        codeLines: [
          '# Corriger l’échec SKU exact : associer BM25 / SPLADE au Dense L2',
          'def bm25_tf(tf, dl, avgdl, k1=1.2, b=0.75):',
          '    return (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * dl / avgdl))',
          '# Le code rare ERR_429 obtient un fort poids IDF -> rang #1 !',
          'cos_sim = np.dot(q_norm, d_norm)  # Cosinus L2 supprime le biais de norme',
          '# Le rappel SKU exact bondit de 44 % -> 96 %+ !',
        ],
        challenge: {
          prompt:
            'Corrigez Exact SKU Miss : Sur Code Erreur / SKU, Dense seul tombe à 44 % ! Atteignez Exact SKU >= 90 % et NDCG@10 >= 0,88.',
          successFeedback: 'Match exact rétabli ! L’IDF lexical / Hybride a poussé le rappel SKU au-dessus de 90 %.',
          hintFeedback: 'Gardez Code Erreur / SKU ; choisissez BM25, SPLADE ou Hybride + Cosinus L2.',
        },
      },
      advanced: {
        summary:
          'Les charges mixtes entreprise exigent paraphrases ET SKUs exacts. Corrigez BM25 seul + Brut en Hybride Dense + BM25 + Cosinus L2.',
        codeLines: [
          '# Staff Recherche Duale : Hybride Dense (L2) + BM25 (k1=1.2)',
          'q_dense = F.normalize(embed_model(q), dim=-1)  # Sphère unitaire',
          'r_dense = hnsw.search(q_dense, k=50)',
          'r_bm25 = opensearch.bm25(q, k1=1.2, b=0.75, k=50)',
          'ranked = rrf_merge(r_dense, r_bm25, k=60)',
          '# Mixte Entreprise : 96 % Sémantique · 97 % SKU · 0,96 NDCG@10 !',
        ],
        challenge: {
          prompt:
            'Staff Recherche Mixte : Gardez Requêtes Mixtes Entreprise et atteignez HYBRID OPTIMAL (Cosinus L2, Exact SKU >= 95 %, NDCG@10 >= 0,93) !',
          successFeedback: 'Recherche entreprise maîtrisée ! Hybride Dense (L2) + BM25 obtient 96 % sémantique, 97 % SKU et 0,96 NDCG@10.',
          hintFeedback: 'Gardez Requêtes Mixtes ; choisissez Hybride Dense + BM25, Cosinus L2 et k₁ proche de 1,2.',
        },
      },
    },
  },
  'hnsw-ivf-vector-indexes': {
    title: 'Index Vectoriels HNSW & IVF-PQ',
    summary:
      'Descendez un graphe skip-list 3D HNSW vs cellules Voronoi IVF, équilibrez latence/rappel via efSearch et logez 50M vecteurs dans 128 Go en SQ8.',
    params: {
      indexType: {
        label: 'Famille d’Index ANN',
        options: { 0: 'Force Brute Flat (O(N))', 1: 'IVF (Cellules Voronoi)', 2: 'Graphe Multicouche HNSW' },
      },
      efOrNprobe: { label: 'Faisceau efSearch / nprobe' },
      quantType: {
        label: 'Quantification Vectorielle',
        options: { 0: 'FP32 Brut (4o/dim)', 1: 'SQ8 Scalaire (4×)', 2: 'PQ8×8 Sous-espace (64×)' },
      },
      corpusM: { label: 'Taille Corpus (M Vecteurs)' },
    },
    architecture: {
      title: 'Graphe Skip-List Multicouche HNSW & Moteur Vectoriel SQ8',
      nodes: {
        quant: { label: 'Quantifieur SQ8 (1o)', role: 'Compresse 50M×1536d 4× sous 95 Go' },
        coarse: { label: 'HNSW Couche 2 → 1', role: 'Sauts express O(log N) dans l’espace' },
        fine: { label: 'Beam Couche-0 (ef=64)', role: 'Explore le voisinage local précis' },
        pareto: { label: 'SLA Rappel / Latence', role: '95 % Recall@10 en ~15 ms p95' },
        eval: { label: 'Porte ANN 128 Go', role: 'Recherche <25 ms sur 50M docs' },
      },
    },
    tiers: {
      basic: {
        summary:
          'La force brute scanne O(N) vecteurs. HNSW bâtit une skip-list hiérarchique de graphes pour requêter en O(log N) (<20 ms) et SQ8 divise la RAM par 4.',
        codeLines: [
          '# HNSW + Quantification Scalaire SQ8 (Qdrant / pgvector / FAISS)',
          'import faiss',
          'index = faiss.IndexHNSWSQ(1536, faiss.ScalarQuantizer.QT_8bit, 16)',
          'index.hnsw.efConstruction = 200',
          'index.hnsw.efSearch = 64  # Règle Recall@10 (~95 %) vs ~15 ms',
          'D, I = index.search(q_vec, k=10)',
        ],
        challenge: {
          prompt:
            'Comment un index HNSW trouve-t-il les plus proches voisins parmi 50 millions de vecteurs en ~15 ms ?',
          choices: {
            skip_layers: 'Comme une skip-list 3D de graphes de proximité, la recherche gloutonne fait de grands sauts sur les couches hautes avant d’affiner en couche 0',
            sort_all: 'Il trie séquentiellement les 50 millions de vecteurs à chaque requête',
            hash_exact: 'Il convertit chaque embedding en une clé de hachage MD5 exacte',
          },
          successFeedback: 'Exact ! Les couches express hiérarchiques réduisent le scan O(N) en marche O(log N) !',
          hintFeedback: 'Comparez Force Brute Flat (285+ ms) et Graphe Multicouche HNSW (<20 ms) !',
        },
      },
      intermediate: {
        summary:
          'Force Brute prend 285 ms sur 10M vecteurs ! Passez à HNSW (ou IVF réglé) pour descendre sous 25 ms avec Recall@10 >= 92 %.',
        codeLines: [
          '# Remplacer scan O(N) Flat par index HNSW (SLA < 25 ms)',
          'index = faiss.IndexHNSWFlat(1536, 32)',
          'index.hnsw.efSearch = 48  # Marche rapide avec 94 %+ Recall@10',
          'D, I = index.search(queries, k=10)',
          '# 10M vecteurs : 285 ms -> ~11 ms (25x plus rapide !) dans 128 Go',
          'assert latency_ms <= 25 and recall_at_10 >= 92',
        ],
        challenge: {
          prompt:
            'Brisez le mur O(N) : Flat met 285 ms sur 10M ! Gardez Corpus >= 10M et obtenez p95 Lat <= 25 ms, Recall@10 >= 92 % et RAM <= 128 Go.',
          successFeedback: 'ANN < 25 ms atteint ! HNSW a divisé 285 ms à ~12 ms avec >= 92 % de rappel.',
          hintFeedback: 'Gardez Corpus >= 10M ; choisissez Graphe Multicouche HNSW et efSearch ~40–64.',
        },
      },
      advanced: {
        summary:
          'À 50M × 1536d sur 128 Go, FP32 déborde (323 Go) et PQ8×8 dégrade le rappel (<85 %). Combinez HNSW + SQ8 + efSearch ~56–84 !',
        codeLines: [
          '# Staff Index 50M sur Nœud 128 Go : HNSW + SQ8 (92,8 Go RAM)',
          'index = faiss.IndexHNSWSQ(1536, faiss.ScalarQuantizer.QT_8bit, 16)',
          'index.train(sample_vectors); index.add(corpus_50m)',
          'index.hnsw.efSearch = 64  # ~15,6 ms p95 · 95 % Recall@10 !',
          '# Tient dans 92,8 Go <= 128 Go (vs 323 Go FP32 OOM) sans distorsion PQ !',
          'assert ram_gb <= 128 and recall_at_10 >= 94 and latency_ms <= 25',
        ],
        challenge: {
          prompt:
            'Staff Index 50M : Gardez Corpus = 50M et atteignez HNSW-SQ8 OPTIMAL (RAM <= 128 Go, Recall@10 >= 94 %, p95 Lat <= 25 ms) !',
          successFeedback: '50M ANN maîtrisé ! HNSW + SQ8 loge 50M vecteurs dans 92,8 Go à 95 % Recall en ~15,6 ms !',
          hintFeedback: 'Gardez Corpus = 50M ; choisissez Graphe Multicouche HNSW, SQ8 Scalaire et efSearch ~56–84.',
        },
      },
    },
  },
  'cross-encoder-reranking': {
    title: 'Reranking Cross-Encoder & Compression',
    summary:
      'Entonnoir de candidats Étape-1 vers un prisme 3D Cross-Encoder, guérison du Lost-in-the-Middle par Edges-First et respect du SLA < 75 ms.',
    params: {
      rerankStage: {
        label: 'Reranker Étape-2',
        options: { 0: 'Désactivé (Bi-Encoder Seul)', 1: 'Cross-Encoder Attention Conjointe' },
      },
      candPoolN: { label: 'Pool Candidats Étape-1 (N)' },
      reorderCtx: {
        label: 'Assemblage du Prompt',
        options: { 0: 'Ordre Naïf (Lost-in-Middle !)', 1: 'Edges-First + Compression' },
      },
      topKOut: { label: 'Docs Finaux en Contexte (K)' },
    },
    architecture: {
      title: 'Pipeline Retrieve-Then-Rerank en Deux Étapes & Garde Lost-in-the-Middle',
      nodes: {
        stage1: { label: 'Pool Étape-1 (N=40)', role: 'ANN rapide extrait les 40 meilleurs' },
        cross: { label: 'Cross-Encoder [Q; D]', role: 'Attention conjointe porte MRR → 0,94' },
        compress: { label: 'Edges-First + Élagage', role: 'Place les meilleurs docs aux extrémités' },
        prompt: { label: 'Prompt Léger (<1K)', role: 'Fort rapport signal/bruit pour le LLM' },
        eval: { label: 'Porte 75 ms / 94 %', role: 'Latence et précision en production' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Les Bi-Encodeurs encodent Query et Doc séparément. Un Cross-Encoder Étape-2 applique une attention conjointe sur [Q; D] sur les top-40 candidats et booste le MRR.',
        codeLines: [
          '# Retrieve-Then-Rerank en Deux Étapes + Ordre Edges-First',
          'cands = hybrid_retrieve(query, top_n=40)       # Étape-1 rapide (~10 ms)',
          'pairs = [(query, d.text) for d in cands]',
          'scores = cross_encoder.predict(pairs)          # Attention conjointe [Q; D] !',
          'top_k = sort_by_score(cands, scores)[:5]',
          'prompt_docs = edges_first_reorder(compress(top_k))  # Contre Lost-in-Middle !',
        ],
        challenge: {
          prompt:
            'Pourquoi un Cross-Encoder est-il bien plus précis qu’un Bi-Encoder mais toujours exécuté en Étape-2 sur top-N plutôt que sur 10M documents ?',
          choices: {
            two_stage: 'Il exécute une self-attention conjointe token par token sur [Query; Doc], empêchant de pré-indexer les vecteurs : il ne tourne donc que sur top-N',
            smaller_vec: 'Les Cross-Encoders produisent des vecteurs 2D trop petits pour HNSW',
            exact_only: 'Les Cross-Encoders ne comparent que des mots-clés exacts comme BM25',
          },
          successFeedback: 'Exact ! Comme Q et D interagissent à chaque couche, aucun pré-calcul n’est possible — d’où les deux étapes !',
          hintFeedback: 'Montez le Pool N à 200 et voyez Rerank Lat grimper à 198 ms (RERANK TOO SLOW !) !',
        },
      },
      intermediate: {
        summary:
          'Sans reranking Étape-2, le MRR stagne à 0,64 ! Activez le Cross-Encoder sur un pool compact (30–60) sous 75 ms.',
        codeLines: [
          '# Ajouter Reranking Cross-Encoder Étape-2 sous 75 ms',
          'from sentence_transformers import CrossEncoder',
          'reranker = CrossEncoder("BAAI/bge-reranker-v2-m3", device="cuda")',
          'scores = reranker.predict([(q, c.text) for c in cands[:40]])',
          'top_docs = [c for _, c in sorted(zip(scores, cands[:40]), reverse=True)][:5]',
          '# MRR@10 passe de 0,64 -> 0,94 en ~46 ms !',
        ],
        challenge: {
          prompt:
            'Relevez la Précision : Bi-Encoder seul bloque à MRR = 0,64 ! Activez Cross-Encoder pour MRR@10 >= 0,88 et Lat <= 75 ms.',
          successFeedback: 'Précision accrue ! Le Cross-Encoder a dépassé 0,88 MRR sous 75 ms.',
          hintFeedback: 'Activez Cross-Encoder Attention Conjointe et gardez Pool N entre 30 et 60.',
        },
      },
      advanced: {
        summary:
          'N = 200 explose le SLA (198 ms) et K = 12 docs bruts provoque Lost-in-the-Middle (3 360 tok) ! Réglez N à 40–60, K à 4–6 et activez Edges-First + Compression.',
        codeLines: [
          '# Staff Rerank + LongContextReorder + Compression Contextuelle',
          'top_5 = cross_encoder_rerank(query, stage1_cands[:50])[:5]  # ~55 ms',
          'compressed = [extract_relevant_sentences(query, d) for d in top_5]',
          '# Edges-First : [rang#1, rang#3, rang#5, rang#4, rang#2] !',
          'ordered = [compressed[0], compressed[2], compressed[4], compressed[3], compressed[1]]',
          '# MRR 0,95 · 55 ms · 750 tokens · 95 % précision de réponse LLM !',
        ],
        challenge: {
          prompt:
            'SLA Staff Rerank : Corrigez 198 ms & Lost-in-the-Middle vers RERANK OPTIMAL (MRR >= 0,90, Lat <= 75 ms, Prompt <= 1 000 tok, Acc >= 92 %) !',
          successFeedback: 'Pipeline Rerank optimal ! Pool équilibré + Edges-First ont atteint >= 92 % sous 75 ms et 1K tokens !',
          hintFeedback: 'Gardez Cross-Encoder ON, Pool N à 40–60, Edges-First + Compression ON et Docs Finaux K à 4–6.',
        },
      },
    },
  },
  'groundedness-rag-failures': {
    title: 'Ancrage (Groundedness) & Pannes RAG',
    summary:
      'Auditez la Triade RAG 3D (Context Recall, Fidélité, Précision Citations), distinguez recherche manquée vs hallucination et verrouillez via NLI + Abstention.',
    params: {
      abstainGate: {
        label: 'Seuil d’Abstention',
        options: { 0: 'Toujours Répondre (Devine !)', 1: 'Porte d’Abstention Min-Score' },
      },
      citationVerify: {
        label: 'Audit des Affirmations',
        options: { 0: 'Désactivé (Non Vérifié !)', 1: 'Entailment NLI + Citations' },
      },
      freshnessCheck: {
        label: 'Fraîcheur & Conflits',
        options: { 0: 'Ignorer Dates (Obsolète !)', 1: 'Récence + Garde Conflits' },
      },
      ctxRecallPct: { label: 'Context Recall (%)' },
    },
    architecture: {
      title: 'Défense RAG en Profondeur : Abstention, Fraîcheur & Audit NLI',
      nodes: {
        recall: { label: 'Audit Context Recall', role: 'Sépare pannes recherche vs synthèse' },
        abstain: { label: 'Porte Abstention (τ)', role: 'Refuse si le score est < τ_min' },
        fresh: { label: 'Fraîcheur & Conflit', role: 'Écarte les versions obsolètes' },
        nli: { label: 'Garde NLI Entailment', role: 'Vérifie chaque fait contre [doc_id]' },
        eval: { label: 'Sortie Fidèle 99 %', role: 'Réponse citée, vérifiable, sans invention' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Tout échec RAG relève de deux catégories : Échec de Récupération (preuve absente) ou Hallucination de Synthèse (preuve présente mais ignorée ou extrapolée par le LLM).',
        codeLines: [
          '# Défense RAG Ancrée : Abstention + Fraîcheur + Vérification NLI',
          'docs = filter_latest_versions(retrieve(query))',
          'if max(d.rerank_score for d in docs) < 0.65:',
          '    return "Preuves vérifiées insuffisantes dans le corpus."',
          'draft = llm.generate_with_inline_citations(query, docs)',
          'return nli_verify_claims(draft, docs)  # 99 % fidèle, 97 % citations !',
        ],
        challenge: {
          prompt:
            'Dans la Triade RAG, si Context Recall vaut 95 % (bon document récupéré) mais la Fidélité seulement 58 %, où se situe le défaut ?',
          choices: {
            synth_halluc: 'Hallucination de synthèse — le moteur a trouvé la preuve, mais le générateur l’a ignorée ou extrapolée sans vérification NLI',
            bad_chunk: 'L’index vectoriel n’a renvoyé aucun document',
            bpe_bug: 'Le tokeniseur a effacé tous les espaces du prompt',
          },
          successFeedback: 'Exact ! Séparer Context Recall et Fidélité indique aussitôt s’il faut corriger la recherche ou la génération !',
          hintFeedback: 'Mettez Context Recall = 90 % avec Vérification OFF et observez la Fidélité rester basse !',
        },
      },
      intermediate: {
        summary:
          'Context Recall a chuté à 50 % sans Abstention, entraînant 47 % d’hallucinations aveugles ! Remontez Recall (>= 80 %) et activez Abstention / NLI pour <= 15 %.',
        codeLines: [
          '# Stopper les Hallucinations Aveugles : Abstention + NLI',
          'if top_score < MIN_CONFIDENCE_TAU:',
          '    return abstain_response(reason="low_retrieval_recall")',
          'claims = decompose_claims(answer)',
          'supported = [c for c in claims if nli_entails(context, c) > 0.8]',
          '# Réduit les hallucinations de 47 % -> < 5 % !',
        ],
        challenge: {
          prompt:
            'Stoppez les Hallucinations : Le taux atteint 47 % ! Obtenez Fidélité >= 85 % et Halluc Rate <= 15 %.',
          successFeedback: 'Hallucinations maîtrisées ! Abstention + vérification NLI ont hissé la fidélité au-dessus de 85 %.',
          hintFeedback: 'Montez Context Recall >= 80 %, activez Porte d’Abstention et Entailment NLI + Citations.',
        },
      },
      advanced: {
        summary:
          'Le RAG d’entreprise exige la triple garde : Abstention, Entailment NLI + Citations ET Fraîcheur + Conflits pour 99 % de Fidélité.',
        codeLines: [
          '# Audit Staff Triade RAG Zéro-Hallucination',
          'fresh_ctx = resolve_policy_conflicts(retrieved, prefer="newest")',
          'assert max_score(fresh_ctx) >= TAU_ABSTAIN',
          'answer = generate_cited_answer(query, fresh_ctx)',
          'audit = run_nli_entailment_guard(answer, fresh_ctx)',
          'assert audit.faithfulness >= 0.95 and audit.citation_prec >= 0.95',
        ],
        challenge: {
          prompt:
            'Ancrage Staff Entreprise : Verrouillez les trois pannes vers GROUNDED OPTIMAL (Fidélité >= 95 %, Citations >= 95 %, Halluc <= 5 %) !',
          successFeedback: 'RAG entreprise verrouillé ! Abstention + Fraîcheur + NLI ont atteint 99 % fidélité & 97 % citations.',
          hintFeedback: 'Gardez Context Recall >= 80 % et activez Abstention, NLI + Citations ET Récence + Garde Conflits.',
        },
      },
    },
  },
};
