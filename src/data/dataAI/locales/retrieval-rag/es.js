export default {
  'hybrid-rag-pipeline': {
    title: 'Recuperación Híbrida y Pipeline RAG',
    summary:
      'Combina búsqueda vectorial HNSW y BM25 disperso mediante Reciprocal Rank Fusion (RRF), activa reranking Cross-Encoder y equilibra Recall@k, latencia y tokens en 3D.',
    params: {
      alpha: { label: 'Peso Denso (α)' },
      rrfK: { label: 'Constante RRF (k)' },
      topK: { label: 'Top-K de Contexto' },
      efSearch: { label: 'HNSW efSearch' },
      rerankOn: {
        label: 'Rerank Cross-Encoder',
        options: { 1: 'Activado', 0: 'Desactivado' },
      },
    },
    architecture: {
      title: 'Arquitectura RAG Híbrida en Producción',
      nodes: {
        encoder: { label: 'Codificador Dual', role: 'Embedding denso + analizador léxico' },
        dense: { label: 'Índice Vectorial HNSW', role: 'Recorrido semántico ANN' },
        sparse: { label: 'Índice Invertido BM25', role: 'Códigos exactos y entidades' },
        fusion: { label: 'Reciprocal Rank Fusion', role: 'Fusión sin escala α/(k+r)' },
        rerank: { label: 'Reranker Cross-Encoder', role: 'Refinamiento conjunto Q-D' },
        llm: { label: 'LLM Generador Anclado', role: 'Respuesta citada bajo tope de tokens' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Los vectores densos capturan intención semántica mientras BM25 detecta códigos exactos. RRF fusiona ambas listas ordenadas sin calibración frágil.',
        codeLines: [
          '# Recuperación híbrida Densa + BM25 con Reciprocal Rank Fusion',
          'q_vec, q_terms = embed(query), tokenize_bm25(query)',
          'dense_hits = hnsw_index.search(q_vec, ef=ef_search)',
          'sparse_hits = bm25_index.search(q_terms)',
          'rrf[d] = alpha/(k + r_dense[d]) + (1-alpha)/(k + r_bm25[d])',
          'ranked = cross_encoder.rerank(query, top_n(rrf)) if rerank else top_k(rrf)',
          'answer = llm.generate(query, context=ranked[:top_k])',
        ],
        challenge: {
          prompt:
            'Un usuario busca el código exacto "EXACT_ERR_429". ¿Por qué la búsqueda densa pura (α = 1.0) suele posicionarlo peor que RRF híbrido?',
          choices: {
            lexical: 'Los embeddings densos suavizan IDs literales raros, mientras BM25 premia coincidencias exactas con alto IDF',
            tokens: 'Los embeddings densos solo pueden guardar 100 documentos',
            causal: 'Las máscaras causales ocultan números dentro de consultas',
          },
          successFeedback:
            '¡Exacto! Combinar precisión léxica BM25 con recall semántico denso resuelve fallos de identificadores raros.',
          hintFeedback:
            'Mueve α a 1.0 frente a 0.50 con Rerank OFF y observa qué pasa con D2 (EXACT_ERR_429).',
        },
      },
      intermediate: {
        summary:
          'La recuperación en dos etapas une alta cobertura rápida (HNSW + BM25 + RRF) con un Cross-Encoder preciso de atención conjunta consulta-pasaje.',
        codeLines: [
          '# Recuperación en dos etapas: fusión de alto recall + rerank preciso',
          'q_vec, q_terms = dual_encode(query)',
          'dense_ranks = rank_map(hnsw.query(q_vec, ef_search=ef_search))',
          'sparse_ranks = rank_map(bm25.query(q_terms))',
          'fused = rrf_merge(dense_ranks, sparse_ranks, alpha=alpha, k=rrf_k)',
          'top_docs = rerank_cross_encoder(query, fused[:8]) if rerank_on else fused',
          'return build_cited_prompt(query, top_docs[:top_k])',
        ],
        challenge: {
          prompt:
            'Repara el Pipeline: ¡La búsqueda densa sin Rerank pierde documentos exactos! Ajusta α, efSearch y Rerank para 100% Recall@4 y 100% Prec@4.',
          successFeedback:
            '¡100% Recall@4 y Precision@4 logrados! La fusión híbrida + cross-encoder eliminó ambos distractores.',
          hintFeedback:
            'Mantén Top-K = 4, α alrededor de 0.45–0.65, efSearch >= 48 y activa Cross-Encoder Rerank.',
        },
      },
      advanced: {
        summary:
          'RAG en producción es una frontera de Pareto entre Recall@k, Precision@k, latencia p95 (efSearch + rerank) y presupuesto de tokens.',
        codeLines: [
          '# Router RAG Híbrido con presupuesto de latencia y tokens',
          'q_vec, q_terms = encode_with_cache(query)',
          'dense = hnsw.search(q_vec, ef_search=ef_search)   # O(ef * log N)',
          'sparse = bm25.search(q_terms, top_n=24)',
          'fused = rrf(dense, sparse, alpha=alpha, k=rrf_k)',
          'reranked = cross_encoder.batch_score(query, fused) if rerank_on else fused',
          'assert total_tokens(reranked[:top_k]) <= 900 and latency_ms <= 95',
        ],
        challenge: {
          prompt:
            'Reto SLA de Producción: Logra simultáneamente Recall@K = 100%, Prec@K = 100%, Context Toks <= 860 y Est. Latency <= 85 ms.',
          successFeedback:
            '¡SLA de producción cumplido! α equilibrado, efSearch (48–64), Top-K=4 y rerank lograron 100% en <= 85 ms.',
          hintFeedback:
            'Usa Top-K = 4, Rerank ON, α cercano a 0.5 y efSearch en 48–64 para mantener latencia <= 85 ms.',
        },
      },
    },
  },
  'chunking-strategies': {
    title: 'Estrategias de Chunking y Solapamiento',
    summary:
      'Divide cintas de documentos 3D en fragmentos hijos bajo marcos Padre, observa la dilución de 1,024 tokens y activa cabeceras contextuales.',
    params: {
      strategy: {
        label: 'Estrategia de Chunking',
        options: { 0: 'Carácter Fijo (¡Cortes en Frases!)', 1: 'Recursivo Markdown/Código', 2: 'Jerárquico Documento Padre' },
      },
      chunkSize: { label: 'Tamaño Fragmento Hijo (tok)' },
      overlapPct: { label: 'Solapamiento Deslizante (%)' },
      headerInject: {
        label: 'Cabeceras Contextuales',
        options: { 0: 'Fragmentos Crudos (Sin Cabecera)', 1: 'Breadcrumb + Cabecera Contextual' },
      },
    },
    architecture: {
      title: 'Chunking Jerárquico Small-to-Big y Recuperación Contextual',
      nodes: {
        parse: { label: 'Parser AST / Markdown', role: 'Conserva títulos, tablas y bloques de código' },
        split: { label: 'Divisor Hijo (256–512)', role: 'Solapamiento 10–20% conecta bordes' },
        header: { label: 'Cabecera Contextual', role: 'Antepone título y sección a cada fragmento' },
        parent: { label: 'Almacén Doc Padre', role: 'Busca hijo preciso → devuelve sección padre' },
        eval: { label: 'Compuerta Recall 98%', role: '0% cortes de frase y vectores nítidos' },
      },
    },
    tiers: {
      basic: {
        summary:
          'La calidad de RAG nace antes de los embeddings: cortes fijos rompen frases y tablas, mientras bloques enormes diluyen vectores. División estructural + solapamiento corrigen ambos.',
        codeLines: [
          '# Chunking Documento Padre (Small-to-Big) + Cabecera Contextual',
          'for parent in split_markdown_sections(doc, max_tokens=1500):',
          '    for child in recursive_split(parent, size=256, overlap=40):',
          '        ctx = f"[{doc.title} > {parent.heading}]\\n{child.text}"',
          '        vector_db.upsert(id=child.id, vec=embed(ctx), parent_id=parent.id)',
          '# ¡Recupera hijo preciso de 256 tok -> entrega sección padre al LLM!',
        ],
        challenge: {
          prompt:
            '¿Por qué el chunking de Documento Padre (Small-to-Big) supera incrustar bloques de 1,024 tokens directamente en un solo vector?',
          choices: {
            small_to_big: 'Los fragmentos hijos pequeños (128–256 tok) dan foco semántico nítido al embedding, mientras devolver la sección padre preserva el contexto completo',
            less_ram: 'El chunking de Documento Padre elimina el texto original del almacenamiento',
            no_vectors: 'El chunking de Documento Padre evita calcular embeddings por completo',
          },
          successFeedback: '¡Exacto! Separar la unidad de búsqueda de la unidad de contexto resuelve precisión vs. contexto!',
          hintFeedback: 'Compara Carácter Fijo en 1,024 tokens (EMBED DILUTION!) con Documento Padre en 256–512 tokens!',
        },
      },
      intermediate: {
        summary:
          'Carácter Fijo de 1,024 tokens sin solapamiento rompe 68% de bordes y hunde Recall@5 a 37%. Cambia a chunking estructural con solapamiento y cabeceras.',
        codeLines: [
          '# Corregir Dilución: Divisor Recursivo + Solapamiento + Cabeceras',
          'splitter = RecursiveCharacterTextSplitter(',
          '    separators=["\\n## ", "\\n\\n", "\\n", ". "],',
          '    chunk_size=384, chunk_overlap=60  # ¡~15% solapamiento!',
          ')',
          'chunks = [f"{doc_title}: {c}" for c in splitter.split_text(body)]',
        ],
        challenge: {
          prompt:
            'Corrige la Dilución: Carácter Fijo 1,024 rompió 68% bordes (37% Recall). Logra Mid-Cuts <= 10% y Recall@5 >= 85%.',
          successFeedback: '¡Bordes limpios y vectores precisos! División estructural + solapamiento + cabeceras superaron 85% Recall@5.',
          hintFeedback: 'Usa Recursivo o Documento Padre, tamaño <= 512, solapamiento 10–20% y Cabeceras ON.',
        },
      },
      advanced: {
        summary:
          'La Recuperación Contextual combina Documento Padre Jerárquico (0% cortes), hijos enfocados (256–512), solapamiento 10–20% y Cabeceras Breadcrumb para 98% Recall@5.',
        codeLines: [
          '# Pipeline Staff Contextual Parent-Document (estilo Anthropic)',
          'child_chunks = hierarchical_split(doc, child_tok=256, overlap_pct=15)',
          'enriched = [prepend_context_header(c, doc.summary) for c in child_chunks]',
          'hits = index.search(embed(query), top_k=5)',
          'parents = doc_store.mget([h.parent_id for h in hits])',
          '# ¡0% cortes de frase · 98% Recall@5 · Contexto de sección completo!',
        ],
        challenge: {
          prompt:
            'Staff Contextual Retrieval: Mejora Carácter Fijo 1,024 a CONTEXTUAL OPTIMAL (0% Mid-Cuts, Recall@5 >= 95%, Solapamiento 10–20%)!',
          successFeedback: '¡Contextual Retrieval óptimo! Documento Padre + Cabeceras + Solapamiento lograron 98% Recall@5 con 0% cortes.',
          hintFeedback: 'Elige Jerárquico Documento Padre, tamaño <= 512, solapamiento 10–20% y Cabecera Contextual ON.',
        },
      },
    },
  },
  'dense-vs-sparse-retrieval': {
    title: 'Bi-Encoders Densos vs. BM25/SPLADE',
    summary:
      'Contrasta una hiperesfera Densa 3D con torres invertidas BM25 IDF: ve a Denso perder ERR_429, a BM25 perder sinónimos y a Híbrido + Coseno L2 unir ambos.',
    params: {
      retrieverMode: {
        label: 'Arquitectura del Recuperador',
        options: { 0: 'Solo BM25 Léxico', 1: 'Solo Bi-Encoder Denso', 2: 'Disperso Aprendido (SPLADE)', 3: 'Híbrido Denso + BM25' },
      },
      queryProfile: {
        label: 'Tipo de Consulta',
        options: { 0: 'Conceptual / Paráfrasis', 1: 'Código de Error / SKU Exacto', 2: 'Consultas Mixtas Empresariales' },
      },
      bm25K1: { label: 'Saturación TF BM25 (k₁)' },
      normCosine: {
        label: 'Normalización Vectorial',
        options: { 0: 'Producto Punto Crudo', 1: 'Coseno Normalizado L2' },
      },
    },
    architecture: {
      title: 'Recuperación Dual: Hiperesfera Densa L2 + Índice Invertido BM25/SPLADE',
      nodes: {
        encode: { label: 'Codificador Dual', role: 'Proyecta a ℝ^1536 + términos léxicos' },
        dense: { label: 'Hiperesfera Densa L2', role: 'Captura paráfrasis e intención semántica' },
        sparse: { label: 'Índice BM25 / SPLADE', role: 'Coincidencia IDF exacta en SKUs y códigos' },
        fuse: { label: 'Fusión RRF', role: 'Combina rankings sin depender de escalas' },
        eval: { label: 'Compuerta NDCG 0.96', role: 'Domina consultas conceptuales y exactas' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Los Bi-Encoders Densos brillan en paráfrasis mientras BM25/IDF domina códigos exactos (ERR_429, SKUs). La búsqueda Híbrida o SPLADE une ambos mundos.',
        codeLines: [
          '# Recuperación Dual: Coseno L2 Denso + BM25 Léxico',
          'q_vec = F.normalize(bi_encoder.encode(query), p=2, dim=-1)',
          'dense_hits = vec_index.search(q_vec, top_k=20)    # Recall conceptual',
          'sparse_hits = bm25_index.search(query, k1=1.2)    # ERR_429 exacto',
          'fused = reciprocal_rank_fusion(dense_hits, sparse_hits, k=60)',
          '# ¡Captura tanto sinónimos COMO identificadores raros exactos!',
        ],
        challenge: {
          prompt:
            '¿Por qué fallan a menudo los Bi-Encoders Densos puros en consultas con códigos de error exactos, referencias o siglas (p. ej. ERR_429_QUOTA)?',
          choices: {
            lexical_gap: 'Los vectores densos comprimen el significado en vecindarios suaves y pierden coincidencias léxicas exactas que BM25/IDF captura sin esfuerzo',
            too_long: 'Los Bi-Encoders no pueden codificar cadenas de más de 10 caracteres',
            no_gpu: 'Los embeddings densos solo funcionan en CPU e ignoran las mayúsculas',
          },
          successFeedback: '¡Exacto! Los embeddings suavizan identificadores raros, haciendo indispensable BM25/SPLADE en producción!',
          hintFeedback: 'Elige Solo Bi-Encoder Denso en Código de Error / SKU y ve caer Exact SKU a 44%!',
        },
      },
      intermediate: {
        summary:
          'En consultas de SKU exacto, Denso puro cae a 44% de acierto. Añade coincidencia léxica (BM25, SPLADE o Híbrido) y Coseno L2.',
        codeLines: [
          '# Corregir fallo de SKU exacto: emparejar BM25 / SPLADE con Denso L2',
          'def bm25_tf(tf, dl, avgdl, k1=1.2, b=0.75):',
          '    return (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * dl / avgdl))',
          '# ¡El código raro ERR_429 recibe enorme peso IDF -> puesto #1!',
          'cos_sim = np.dot(q_norm, d_norm)  # Coseno L2 elimina sesgo de longitud',
          '# ¡Exact SKU sube de 44% -> 96%+!',
        ],
        challenge: {
          prompt:
            'Corrige Exact SKU Miss: En Código de Error / SKU, Denso puro cayó a 44%. Logra Exact SKU >= 90% y NDCG@10 >= 0.88.',
          successFeedback: '¡Coincidencia exacta restaurada! IDF léxico / Híbrido superó 90% en SKU.',
          hintFeedback: 'Mantén Código de Error / SKU; elige BM25, SPLADE o Híbrido + Coseno L2.',
        },
      },
      advanced: {
        summary:
          'Las consultas mixtas empresariales exigen paráfrasis Y SKUs exactos. Corrige BM25 puro + Punto Crudo a Híbrido Denso + BM25 + Coseno L2.',
        codeLines: [
          '# Staff Recuperador Dual: Híbrido Denso (L2) + BM25 (k1=1.2)',
          'q_dense = F.normalize(embed_model(q), dim=-1)  # Hiperesfera unitaria',
          'r_dense = hnsw.search(q_dense, k=50)',
          'r_bm25 = opensearch.bm25(q, k1=1.2, b=0.75, k=50)',
          'ranked = rrf_merge(r_dense, r_bm25, k=60)',
          '# Empresarial Mixto: 96% Semántico · 97% SKU · 0.96 NDCG@10!',
        ],
        challenge: {
          prompt:
            'Búsqueda Staff Empresarial: Mantén Consultas Mixtas y alcanza HYBRID OPTIMAL (Coseno L2, Exact SKU >= 95%, NDCG@10 >= 0.93)!',
          successFeedback: '¡Búsqueda empresarial dominada! Híbrido Denso (L2) + BM25 logró 96% semántico, 97% SKU y 0.96 NDCG@10.',
          hintFeedback: 'Mantén Consultas Mixtas; elige Híbrido Denso + BM25, Coseno Normalizado L2 y k₁ cerca de 1.2.',
        },
      },
    },
  },
  'hnsw-ivf-vector-indexes': {
    title: 'Índices Vectoriales HNSW e IVF-PQ',
    summary:
      'Desciende un grafo skip-list 3D HNSW frente a celdas Voronoi IVF, equilibra latencia vs recall con efSearch y encaja 50M vectores en 128 GB vía SQ8.',
    params: {
      indexType: {
        label: 'Familia de Índice ANN',
        options: { 0: 'Fuerza Bruta Flat (O(N))', 1: 'IVF (Particiones Voronoi)', 2: 'Grafo Multicapa HNSW' },
      },
      efOrNprobe: { label: 'Beam efSearch / nprobe' },
      quantType: {
        label: 'Cuantización Vectorial',
        options: { 0: 'FP32 Crudo (4B/dim)', 1: 'SQ8 Escalar (4×)', 2: 'PQ8×8 Subespacio (64×)' },
      },
      corpusM: { label: 'Tamaño Corpus (M Vectores)' },
    },
    architecture: {
      title: 'Grafo Skip-List Multicapa HNSW y Motor Vectorial Cuantizado SQ8',
      nodes: {
        quant: { label: 'Cuantizador SQ8 (1B)', role: 'Comprime 50M×1536d 4× bajo 95 GB' },
        coarse: { label: 'HNSW Capa 2 → 1', role: 'Saltos expresos O(log N) en el espacio' },
        fine: { label: 'Beam Capa-0 (ef=64)', role: 'Explora la vecindad local exacta' },
        pareto: { label: 'SLA Recall / Latencia', role: '95% Recall@10 en ~15 ms p95' },
        eval: { label: 'Compuerta ANN 128 GB', role: 'Búsqueda <25 ms sobre 50M docs' },
      },
    },
    tiers: {
      basic: {
        summary:
          'La búsqueda lineal escanea O(N) vectores. HNSW construye una skip-list jerárquica de grafos para consultas O(log N) en <20 ms; SQ8 recorta RAM 4×.',
        codeLines: [
          '# HNSW + Cuantización Escalar SQ8 (Qdrant / pgvector / FAISS)',
          'import faiss',
          'index = faiss.IndexHNSWSQ(1536, faiss.ScalarQuantizer.QT_8bit, 16)',
          'index.hnsw.efConstruction = 200',
          'index.hnsw.efSearch = 64  # Equilibra Recall@10 (~95%) vs ~15 ms',
          'D, I = index.search(q_vec, k=10)',
        ],
        challenge: {
          prompt:
            '¿Cómo encuentra un índice HNSW los vecinos más cercanos entre 50 millones de vectores en ~15 ms?',
          choices: {
            skip_layers: 'Como una skip-list 3D de grafos de proximidad, la búsqueda da saltos largos en capas superiores dispersas antes de afinar en la capa 0',
            sort_all: 'Ordena secuencialmente los 50 millones de vectores en cada consulta',
            hash_exact: 'Convierte cada embedding en una clave hash MD5 exacta',
          },
          successFeedback: '¡Exacto! Las capas expresas jerárquicas reducen escaneos O(N) a recorridos O(log N)!',
          hintFeedback: 'Alterna entre Fuerza Bruta Flat (285+ ms) y Grafo Multicapa HNSW (<20 ms)!',
        },
      },
      intermediate: {
        summary:
          'Fuerza Bruta tarda 285 ms en 10M vectores. Cambia a HNSW (o IVF ajustado) para bajar de 25 ms manteniendo Recall@10 >= 92%.',
        codeLines: [
          '# Reemplazar escaneo O(N) Flat por índice HNSW (<25 ms SLA)',
          'index = faiss.IndexHNSWFlat(1536, 32)',
          'index.hnsw.efSearch = 48  # Recorrido rápido con 94%+ Recall@10',
          'D, I = index.search(queries, k=10)',
          '# 10M vectores: 285 ms -> ~11 ms (¡25x más rápido!) en 128 GB RAM',
          'assert latency_ms <= 25 and recall_at_10 >= 92',
        ],
        challenge: {
          prompt:
            'Rompe el muro O(N): Flat tardó 285 ms en 10M. Mantén Corpus >= 10M y logra p95 Lat <= 25 ms, Recall@10 >= 92% y RAM <= 128 GB.',
          successFeedback: '¡ANN bajo 25 ms logrado! HNSW redujo 285 ms a ~12 ms con >= 92% recall.',
          hintFeedback: 'Mantén Corpus >= 10M; elige Grafo Multicapa HNSW y ajusta efSearch ~40–64.',
        },
      },
      advanced: {
        summary:
          'Con 50M × 1536d en un nodo de 128 GB, FP32 desborda (323 GB) y PQ8×8 degrada el recall (<85%). Combina HNSW + SQ8 + efSearch ~56–84!',
        codeLines: [
          '# Staff Índice 50M en Nodo 128 GB: HNSW + SQ8 (92.8 GB RAM)',
          'index = faiss.IndexHNSWSQ(1536, faiss.ScalarQuantizer.QT_8bit, 16)',
          'index.train(sample_vectors); index.add(corpus_50m)',
          'index.hnsw.efSearch = 64  # ~15.6 ms p95 · 95% Recall@10!',
          '# ¡Cabe en 92.8 GB <= 128 GB (vs 323 GB FP32 OOM) sin distorsión PQ!',
          'assert ram_gb <= 128 and recall_at_10 >= 94 and latency_ms <= 25',
        ],
        challenge: {
          prompt:
            'Índice Staff 50M: Mantén Corpus = 50M y logra HNSW-SQ8 OPTIMAL (RAM <= 128 GB, Recall@10 >= 94%, p95 Lat <= 25 ms)!',
          successFeedback: '¡50M ANN dominado! HNSW + SQ8 alojó 50M vectores en 92.8 GB con 95% Recall en ~15.6 ms!',
          hintFeedback: 'Mantén Corpus = 50M; selecciona Grafo Multicapa HNSW, SQ8 Escalar y efSearch ~56–84.',
        },
      },
    },
  },
  'cross-encoder-reranking': {
    title: 'Reranking Cross-Encoder y Compresión',
    summary:
      'Canaliza candidatos Etapa-1 por un prisma Cross-Encoder 3D, cura el efecto Lost-in-the-Middle con orden Edges-First y mantén < 75 ms SLA.',
    params: {
      rerankStage: {
        label: 'Reranker Etapa-2',
        options: { 0: 'Desactivado (Solo Bi-Encoder)', 1: 'Cross-Encoder Atención Conjunta' },
      },
      candPoolN: { label: 'Pool Candidatos Etapa-1 (N)' },
      reorderCtx: {
        label: 'Ensamblado del Prompt',
        options: { 0: 'Orden Ingenuo (¡Lost-in-Middle!)', 1: 'Edges-First + Compresión' },
      },
      topKOut: { label: 'Docs Finales en Contexto (K)' },
    },
    architecture: {
      title: 'Pipeline de Dos Etapas Retrieve-Then-Rerank y Protección Lost-in-the-Middle',
      nodes: {
        stage1: { label: 'Pool Etapa-1 (N=40)', role: 'ANN veloz recupera los 40 mejores' },
        cross: { label: 'Cross-Encoder [Q; D]', role: 'Atención conjunta eleva MRR → 0.94' },
        compress: { label: 'Edges-First + Poda', role: 'Coloca mejores docs al inicio y final' },
        prompt: { label: 'Prompt Ligero (<1K)', role: 'Alta señal-ruido para el LLM' },
        eval: { label: 'Compuerta 75ms / 94%', role: 'Latencia y precisión de producción' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Los Bi-Encoders codifican Query y Doc por separado. Un Cross-Encoder Etapa-2 aplica atención conjunta sobre [Q; D] en los top-40 candidatos, disparando el MRR.',
        codeLines: [
          '# Retrieve-Then-Rerank en Dos Etapas + Orden Edges-First',
          'cands = hybrid_retrieve(query, top_n=40)       # Etapa-1 veloz (~10 ms)',
          'pairs = [(query, d.text) for d in cands]',
          'scores = cross_encoder.predict(pairs)          # ¡Atención conjunta [Q; D]!',
          'top_k = sort_by_score(cands, scores)[:5]',
          'prompt_docs = edges_first_reorder(compress(top_k))  # ¡Vence Lost-in-Middle!',
        ],
        challenge: {
          prompt:
            '¿Por qué un Cross-Encoder es mucho más preciso que un Bi-Encoder, pero siempre corre como reranker Etapa-2 sobre top-N y no sobre 10M documentos?',
          choices: {
            two_stage: 'Ejecuta autoatención conjunta token a token entre [Query; Doc], por lo que no puede pre-indexar vectores y solo corre online sobre top-N',
            smaller_vec: 'Los Cross-Encoders generan vectores 2D incompatibles con HNSW',
            exact_only: 'Los Cross-Encoders solo coinciden palabras clave exactas como BM25',
          },
          successFeedback: '¡Exacto! Al interactuar Q y D en cada capa no hay pre-cálculo posible: de ahí el embudo en dos etapas!',
          hintFeedback: 'Sube el Pool N a 200 y observa cómo Rerank Lat salta a 198 ms (RERANK TOO SLOW!)!',
        },
      },
      intermediate: {
        summary:
          'Sin reranking Etapa-2, el MRR del Bi-Encoder se estanca en 0.64. Activa Cross-Encoder en un pool compacto (30–60) bajo 75 ms.',
        codeLines: [
          '# Añadir Reranking Cross-Encoder Etapa-2 bajo 75 ms',
          'from sentence_transformers import CrossEncoder',
          'reranker = CrossEncoder("BAAI/bge-reranker-v2-m3", device="cuda")',
          'scores = reranker.predict([(q, c.text) for c in cands[:40]])',
          'top_docs = [c for _, c in sorted(zip(scores, cands[:40]), reverse=True)][:5]',
          '# ¡MRR@10 sube de 0.64 -> 0.94 en ~46 ms!',
        ],
        challenge: {
          prompt:
            'Mejora Precisión de Ranking: Bi-Encoder puro quedó en MRR = 0.64. Activa Cross-Encoder para MRR@10 >= 0.88 y Lat <= 75 ms.',
          successFeedback: '¡Precisión potenciada! El Cross-Encoder superó 0.88 MRR bajo 75 ms.',
          hintFeedback: 'Activa Cross-Encoder Atención Conjunta y ajusta Pool N entre 30 y 60.',
        },
      },
      advanced: {
        summary:
          'Evaluar N = 200 rompe el SLA (198 ms) y volcar K = 12 docs crudos dispara Lost-in-the-Middle (3,360 tokens). Ajusta N a 40–60, K a 4–6 y activa Edges-First + Compresión.',
        codeLines: [
          '# Staff Rerank + LongContextReorder + Compresión Contextual',
          'top_5 = cross_encoder_rerank(query, stage1_cands[:50])[:5]  # ~55 ms',
          'compressed = [extract_relevant_sentences(query, d) for d in top_5]',
          '# Edges-First: [puesto#1, puesto#3, puesto#5, puesto#4, puesto#2]!',
          'ordered = [compressed[0], compressed[2], compressed[4], compressed[3], compressed[1]]',
          '# ¡MRR 0.95 · 55 ms · 750 tokens · 95% precisión de respuesta LLM!',
        ],
        challenge: {
          prompt:
            'SLA Staff Rerank: Cura 198 ms y Lost-in-the-Middle a RERANK OPTIMAL (MRR >= 0.90, Lat <= 75 ms, Prompt <= 1,000 tok, Acc >= 92%)!',
          successFeedback: '¡Pipeline Rerank óptimo! Pool equilibrado + Edges-First logró >= 92% precisión bajo 75 ms y 1K tokens!',
          hintFeedback: 'Mantén Cross-Encoder ON, Pool N en 40–60, Edges-First + Compresión ON y Docs Finales K en 4–6.',
        },
      },
    },
  },
  'groundedness-rag-failures': {
    title: 'Fundamentación y Fallos de RAG',
    summary:
      'Audita la Tríada RAG 3D (Context Recall, Fidelidad, Precisión de Citas), separa fallos de recuperación de alucinaciones y blinda respuestas con NLI + Abstención.',
    params: {
      abstainGate: {
        label: 'Umbral de Abstención',
        options: { 0: 'Responder Siempre (¡Adivina!)', 1: 'Compuerta de Abstención' },
      },
      citationVerify: {
        label: 'Auditoría de Afirmaciones',
        options: { 0: 'Desactivado (¡Sin Verificar!)', 1: 'Entailment NLI + Citas' },
      },
      freshnessCheck: {
        label: 'Vigencia y Conflictos',
        options: { 0: 'Ignorar Fechas (¡Obsoletos!)', 1: 'Recencia + Guardia Conflictos' },
      },
      ctxRecallPct: { label: 'Context Recall (%)' },
    },
    architecture: {
      title: 'Defensa RAG en Profundidad: Abstención, Recencia y Auditoría NLI',
      nodes: {
        recall: { label: 'Auditor Context Recall', role: 'Separa fallos de búsqueda vs síntesis' },
        abstain: { label: 'Compuerta Abstención', role: 'Rechaza si score recuperado < τ_min' },
        fresh: { label: 'Vigencia y Conflictos', role: 'Descarta políticas antiguas obsoletas' },
        nli: { label: 'Guardia NLI Entailment', role: 'Verifica cada afirmación contra [doc_id]' },
        eval: { label: 'Salida 99% Fiel', role: 'Respuesta citada, auditable y sin inventos' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Todo fallo RAG cae en dos cubos: Fallos de Recuperación (faltó evidencia) o Alucinaciones de Síntesis (la evidencia estaba, pero el LLM la ignoró o inventó).',
        codeLines: [
          '# Defensa RAG Fundamentada: Abstención + Recencia + Verificación NLI',
          'docs = filter_latest_versions(retrieve(query))',
          'if max(d.rerank_score for d in docs) < 0.65:',
          '    return "Evidencia verificada insuficiente en el corpus."',
          'draft = llm.generate_with_inline_citations(query, docs)',
          'return nli_verify_claims(draft, docs)  # ¡99% fiel, 97% citas!',
        ],
        challenge: {
          prompt:
            'En la Tríada RAG, si Context Recall es 95% (se recuperó el documento correcto) pero la Fidelidad es solo 58%, ¿dónde ocurre el fallo?',
          choices: {
            synth_halluc: 'Alucinación de síntesis — el recuperador halló la evidencia, pero el generador la ignoró o extrapoló más allá sin verificación NLI',
            bad_chunk: 'El índice vectorial no devolvió ningún documento en absoluto',
            bpe_bug: 'El tokenizador eliminó todos los espacios del prompt',
          },
          successFeedback: '¡Exacto! Separar Context Recall de Fidelidad revela al instante si corregir recuperación o generación!',
          hintFeedback: 'Pon Context Recall = 90% con Verificación OFF y ve cómo la Fidelidad sigue baja!',
        },
      },
      intermediate: {
        summary:
          'Context Recall bajó a 50% sin Abstención, generando 47% de alucinaciones ciegas. Repara Recall (>= 80%) y activa Abstención / NLI para <= 15%.',
        codeLines: [
          '# Detener Alucinaciones Ciegas: Compuerta Abstención + NLI',
          'if top_score < MIN_CONFIDENCE_TAU:',
          '    return abstain_response(reason="low_retrieval_recall")',
          'claims = decompose_claims(answer)',
          'supported = [c for c in claims if nli_entails(context, c) > 0.8]',
          '# ¡Reduce alucinaciones de 47% -> <5%!',
        ],
        challenge: {
          prompt:
            'Detén Alucinaciones Ciegas: La tasa alcanzó 47%. Logra Fidelidad >= 85% y Halluc Rate <= 15%.',
          successFeedback: '¡Alucinaciones aplastadas! Abstención + verificación NLI elevaron la fidelidad sobre 85%.',
          hintFeedback: 'Sube Context Recall >= 80%, activa Abstención y activa Entailment NLI + Citas.',
        },
      },
      advanced: {
        summary:
          'RAG empresarial exige triple defensa: Abstención, Entailment NLI + Citas Y Recencia + Conflictos para alcanzar 99% de Fidelidad.',
        codeLines: [
          '# Auditoría Staff Tríada RAG Cero-Alucinaciones',
          'fresh_ctx = resolve_policy_conflicts(retrieved, prefer="newest")',
          'assert max_score(fresh_ctx) >= TAU_ABSTAIN',
          'answer = generate_cited_answer(query, fresh_ctx)',
          'audit = run_nli_entailment_guard(answer, fresh_ctx)',
          'assert audit.faithfulness >= 0.95 and audit.citation_prec >= 0.95',
        ],
        challenge: {
          prompt:
            'Fundamentación Staff Empresarial: Blinda los tres modos de fallo hasta GROUNDED OPTIMAL (Fidelidad >= 95%, Citas >= 95%, Halluc <= 5%)!',
          successFeedback: '¡RAG empresarial sin inventos! Abstención + Vigencia + NLI lograron 99% fidelidad y 97% citas.',
          hintFeedback: 'Mantén Context Recall >= 80% y activa Abstención, NLI + Citas Y Recencia + Guardia Conflictos.',
        },
      },
    },
  },
};
