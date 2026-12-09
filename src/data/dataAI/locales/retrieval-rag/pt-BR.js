export default {
  'hybrid-rag-pipeline': {
    title: 'Recuperação Híbrida e Pipeline RAG',
    summary:
      'Combine busca vetorial HNSW e BM25 esparso via Reciprocal Rank Fusion (RRF), alterne reranking Cross-Encoder e equilibre Recall@k, latência e tokens em 3D.',
    params: {
      alpha: { label: 'Peso Denso (α)' },
      rrfK: { label: 'Constante RRF (k)' },
      topK: { label: 'Top-K de Contexto' },
      efSearch: { label: 'HNSW efSearch' },
      rerankOn: {
        label: 'Rerank Cross-Encoder',
        options: { 1: 'Ativado', 0: 'Desativado' },
      },
    },
    architecture: {
      title: 'Arquitetura RAG Híbrida em Produção',
      nodes: {
        encoder: { label: 'Codificador Dual', role: 'Embedding denso + analisador léxico' },
        dense: { label: 'Índice Vetorial HNSW', role: 'Busca semântica em grafo ANN' },
        sparse: { label: 'Índice Invertido BM25', role: 'Códigos exatos e entidades' },
        fusion: { label: 'Reciprocal Rank Fusion', role: 'Fusão sem escala α/(k+r)' },
        rerank: { label: 'Reranker Cross-Encoder', role: 'Refinamento conjunto Q-D' },
        llm: { label: 'LLM Gerador Fundamentado', role: 'Resposta citada dentro do limite' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Vetores densos capturam intenção semântica enquanto BM25 captura códigos exatos. RRF combina ambas listas de ranking sem calibração frágil.',
        codeLines: [
          '# Recuperação híbrida Densa + BM25 com Reciprocal Rank Fusion',
          'q_vec, q_terms = embed(query), tokenize_bm25(query)',
          'dense_hits = hnsw_index.search(q_vec, ef=ef_search)',
          'sparse_hits = bm25_index.search(q_terms)',
          'rrf[d] = alpha/(k + r_dense[d]) + (1-alpha)/(k + r_bm25[d])',
          'ranked = cross_encoder.rerank(query, top_n(rrf)) if rerank else top_k(rrf)',
          'answer = llm.generate(query, context=ranked[:top_k])',
        ],
        challenge: {
          prompt:
            'Um usuário busca o código exato "EXACT_ERR_429". Por que a busca densa pura (α = 1.0) costuma ranqueá-lo pior que RRF híbrido?',
          choices: {
            lexical: 'Embeddings densos suavizam IDs literais raros, enquanto BM25 dá alto IDF a correspondências exatas',
            tokens: 'Embeddings densos suportam no máximo 100 documentos',
            causal: 'Máscaras causais ocultam números em consultas',
          },
          successFeedback:
            'Exato! Combinar precisão léxica BM25 com recall semântico denso resolve falhas com códigos raros.',
          hintFeedback:
            'Ajuste α para 1.0 vs 0.50 com Rerank desligado e veja o que ocorre com D2 (EXACT_ERR_429)!',
        },
      },
      intermediate: {
        summary:
          'A recuperação em dois estágios junta recall rápido (HNSW + BM25 + RRF) com um Cross-Encoder de atenção conjunta entre consulta e passagem.',
        codeLines: [
          '# Dois estágios: fusão de alto recall + rerank de alta precisão',
          'q_vec, q_terms = dual_encode(query)',
          'dense_ranks = rank_map(hnsw.query(q_vec, ef_search=ef_search))',
          'sparse_ranks = rank_map(bm25.query(q_terms))',
          'fused = rrf_merge(dense_ranks, sparse_ranks, alpha=alpha, k=rrf_k)',
          'top_docs = rerank_cross_encoder(query, fused[:8]) if rerank_on else fused',
          'return build_cited_prompt(query, top_docs[:top_k])',
        ],
        challenge: {
          prompt:
            'Corrija o Pipeline: busca densa sem Rerank está perdendo docs exatos! Ajuste α, efSearch e Rerank para 100% Recall@4 e 100% Prec@4.',
          successFeedback:
            '100% Recall@4 e Precision@4! A fusão híbrida + cross-encoder removeu ambos os distratores.',
          hintFeedback:
            'Mantenha Top-K = 4, α entre 0.45–0.65, efSearch >= 48 e ative Cross-Encoder Rerank.',
        },
      },
      advanced: {
        summary:
          'RAG em produção é um trade-off de Pareto entre Recall@k, Precision@k, latência p95 (efSearch + rerank) e orçamento de tokens.',
        codeLines: [
          '# Roteador RAG Híbrido com orçamento de latência e tokens',
          'q_vec, q_terms = encode_with_cache(query)',
          'dense = hnsw.search(q_vec, ef_search=ef_search)   # O(ef * log N)',
          'sparse = bm25.search(q_terms, top_n=24)',
          'fused = rrf(dense, sparse, alpha=alpha, k=rrf_k)',
          'reranked = cross_encoder.batch_score(query, fused) if rerank_on else fused',
          'assert total_tokens(reranked[:top_k]) <= 900 and latency_ms <= 95',
        ],
        challenge: {
          prompt:
            'Desafio SLA Produção: Atingir Recall@K = 100%, Prec@K = 100%, Context Toks <= 860 e Est. Latency <= 85 ms ao mesmo tempo!',
          successFeedback:
            'SLA atingido! α equilibrado, efSearch (48–64), Top-K=4 e rerank garantiram 100% abaixo de 85 ms.',
          hintFeedback:
            'Use Top-K = 4, Rerank Ativado, α ~ 0.5 e efSearch entre 48–64 para manter latência <= 85 ms.',
        },
      },
    },
  },
  'chunking-strategies': {
    title: 'Estratégias de Chunking & Sobreposição',
    summary:
      'Fatie fitas de documentos 3D em blocos filhos sob molduras Pai, veja a diluição de 1.024 tokens e ative cabeçalhos contextuais.',
    params: {
      strategy: {
        label: 'Estratégia de Chunking',
        options: { 0: 'Caractere Fixo (Cortes no Meio!)', 1: 'Recursivo Markdown/Código', 2: 'Hierárquico Documento-Pai' },
      },
      chunkSize: { label: 'Tamanho Bloco Filho (tok)' },
      overlapPct: { label: 'Sobreposição Deslizante (%)' },
      headerInject: {
        label: 'Cabeçalhos Contextuais',
        options: { 0: 'Blocos Crus (Sem Cabeçalho)', 1: 'Breadcrumb + Cabeçalho Contextual' },
      },
    },
    architecture: {
      title: 'Chunking Hierárquico Small-to-Big & Recuperação Contextual',
      nodes: {
        parse: { label: 'Parser AST / Markdown', role: 'Preserva títulos, tabelas e código' },
        split: { label: 'Divisor Filho (256–512)', role: 'Sobreposição 10–20% conecta bordas' },
        header: { label: 'Cabeçalho Contextual', role: 'Antecipa título + seção em cada bloco' },
        parent: { label: 'Store Documento-Pai', role: 'Busca filho preciso → devolve seção pai' },
        eval: { label: 'Portão Recall 98%', role: '0% cortes de frase & vetores nítidos' },
      },
    },
    tiers: {
      basic: {
        summary:
          'A qualidade do RAG começa antes dos embeddings: cortes fixos rasgam frases e blocos enormes diluem vetores. Divisão estrutural + sobreposição resolvem ambos.',
        codeLines: [
          '# Chunking Documento-Pai (Small-to-Big) + Cabeçalho Contextual',
          'for parent in split_markdown_sections(doc, max_tokens=1500):',
          '    for child in recursive_split(parent, size=256, overlap=40):',
          '        ctx = f"[{doc.title} > {parent.heading}]\\n{child.text}"',
          '        vector_db.upsert(id=child.id, vec=embed(ctx), parent_id=parent.id)',
          '# Recupere filho focado de 256 tok -> entregue seção pai ao LLM!',
        ],
        challenge: {
          prompt:
            'Por que o chunking Documento-Pai (Small-to-Big) supera embutir blocos de 1.024 tokens diretamente em um único embedding?',
          choices: {
            small_to_big: 'Blocos filhos pequenos (128–256 tok) dão foco semântico preciso ao vetor, enquanto devolver a seção pai preserva o contexto completo ao LLM',
            less_ram: 'O chunking Documento-Pai apaga o texto original do documento do armazenamento',
            no_vectors: 'O chunking Documento-Pai dispensa completamente o cálculo de embeddings',
          },
          successFeedback: 'Exato! Separar a unidade de busca da unidade de contexto resolve precisão vs. contexto!',
          hintFeedback: 'Compare Caractere Fixo em 1.024 tokens (EMBED DILUTION!) com Documento-Pai em 256–512 tokens!',
        },
      },
      intermediate: {
        summary:
          'Caractere Fixo de 1.024 tokens sem sobreposição quebra 68% das bordas e derruba Recall@5 para 37%! Mude para chunking estrutural com overlap e cabeçalhos.',
        codeLines: [
          '# Corrigir Diluição: Divisor Recursivo + Sobreposição + Cabeçalhos',
          'splitter = RecursiveCharacterTextSplitter(',
          '    separators=["\\n## ", "\\n\\n", "\\n", ". "],',
          '    chunk_size=384, chunk_overlap=60  # ~15% sobreposição!',
          ')',
          'chunks = [f"{doc_title}: {c}" for c in splitter.split_text(body)]',
        ],
        challenge: {
          prompt:
            'Corrija Diluição: Caractere Fixo 1.024 gerou 68% Mid-Cuts e 37% Recall! Alcance Mid-Cuts <= 10% e Recall@5 >= 85%.',
          successFeedback: 'Bordas limpas e vetores nítidos! Divisão estrutural + overlap + cabeçalhos passaram de 85% Recall@5.',
          hintFeedback: 'Escolha Recursivo ou Documento-Pai, tamanho <= 512, sobreposição 10–20% e Cabeçalhos ON.',
        },
      },
      advanced: {
        summary:
          'Contextual Retrieval combina Documento-Pai Hierárquico (0% cortes), filhos 256–512, overlap 10–20% e Cabeçalhos Breadcrumb para 98% Recall@5.',
        codeLines: [
          '# Pipeline Staff Contextual Parent-Document (estilo Anthropic)',
          'child_chunks = hierarchical_split(doc, child_tok=256, overlap_pct=15)',
          'enriched = [prepend_context_header(c, doc.summary) for c in child_chunks]',
          'hits = index.search(embed(query), top_k=5)',
          'parents = doc_store.mget([h.parent_id for h in hits])',
          '# 0% cortes de frase · 98% Recall@5 · Contexto de seção completo!',
        ],
        challenge: {
          prompt:
            'Staff Contextual Retrieval: Atualize Caractere Fixo 1.024 para CONTEXTUAL OPTIMAL (0% Mid-Cuts, Recall@5 >= 95%, Overlap 10–20%)!',
          successFeedback: 'Contextual Retrieval ótimo! Documento-Pai + Cabeçalhos + Overlap atingiram 98% Recall@5 com 0% quebras.',
          hintFeedback: 'Escolha Hierárquico Documento-Pai, tamanho <= 512, overlap 10–20% e Cabeçalho Contextual ON.',
        },
      },
    },
  },
  'dense-vs-sparse-retrieval': {
    title: 'Bi-Encoders Densos vs. BM25/SPLADE',
    summary:
      'Contraste uma hiperesfera Densa 3D com torres invertidas BM25 IDF: veja Denso perder ERR_429, BM25 perder sinônimos e Híbrido + Cosseno L2 unir ambos.',
    params: {
      retrieverMode: {
        label: 'Arquitetura do Recuperador',
        options: { 0: 'Apenas BM25 Léxico', 1: 'Apenas Bi-Encoder Denso', 2: 'Esparso Aprendido (SPLADE)', 3: 'Híbrido Denso + BM25' },
      },
      queryProfile: {
        label: 'Perfil de Consulta',
        options: { 0: 'Conceitual / Paráfrase', 1: 'Código de Erro / SKU Exato', 2: 'Consultas Mistas Corporativas' },
      },
      bm25K1: { label: 'Saturação TF BM25 (k₁)' },
      normCosine: {
        label: 'Normalização Vetorial',
        options: { 0: 'Produto Escalar Cru', 1: 'Cosseno Normalizado L2' },
      },
    },
    architecture: {
      title: 'Busca Dual: Hiperesfera Densa L2 + Índice Invertido BM25/SPLADE',
      nodes: {
        encode: { label: 'Codificador Dual', role: 'Projeta em ℝ^1536 + termos léxicos' },
        dense: { label: 'Hiperesfera Densa L2', role: 'Captura paráfrases e intenção semântica' },
        sparse: { label: 'Índice BM25 / SPLADE', role: 'Match IDF exato em SKUs e códigos' },
        fuse: { label: 'Fusão RRF', role: 'Mescla rankings independente de escalas' },
        eval: { label: 'Portão NDCG 0.96', role: 'Vence consultas conceituais e exatas' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Bi-Encoders Densos brilham em paráfrases enquanto BM25/IDF domina códigos exatos (ERR_429, SKUs). Busca Híbrida ou SPLADE conecta ambos os espaços.',
        codeLines: [
          '# Busca Dual: Cosseno L2 Denso + BM25 Léxico',
          'q_vec = F.normalize(bi_encoder.encode(query), p=2, dim=-1)',
          'dense_hits = vec_index.search(q_vec, top_k=20)    # Recall conceitual',
          'sparse_hits = bm25_index.search(query, k1=1.2)    # ERR_429 exato',
          'fused = reciprocal_rank_fusion(dense_hits, sparse_hits, k=60)',
          '# Captura tanto sinônimos QUANTO identificadores raros exatos!',
        ],
        challenge: {
          prompt:
            'Por que Bi-Encoders Densos puros frequentemente falham em consultas com códigos de erro exatos, SKUs ou siglas (ex.: ERR_429_QUOTA)?',
          choices: {
            lexical_gap: 'Vetores densos comprimem o significado em vizinhanças suaves e perdem correspondências léxicas exatas que BM25/IDF encontra com precisão',
            too_long: 'Bi-Encoders não conseguem codificar strings com mais de 10 caracteres',
            no_gpu: 'Embeddings densos rodam apenas em CPU e ignoram letras maiúsculas',
          },
          successFeedback: 'Exato! Embeddings suavizam identificadores raros, tornando BM25/SPLADE essencial em produção!',
          hintFeedback: 'Escolha Apenas Bi-Encoder Denso em Código de Erro / SKU e veja Exact SKU cair para 44%!',
        },
      },
      intermediate: {
        summary:
          'Em consultas de SKU exato, Denso puro despenca para 44%! Adicione busca léxica (BM25, SPLADE ou Híbrido) e Cosseno L2.',
        codeLines: [
          '# Corrigir falha de SKU exato: combinar BM25 / SPLADE com Denso L2',
          'def bm25_tf(tf, dl, avgdl, k1=1.2, b=0.75):',
          '    return (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * dl / avgdl))',
          '# O código raro ERR_429 recebe peso IDF altíssimo -> rank #1!',
          'cos_sim = np.dot(q_norm, d_norm)  # Cosseno L2 remove viés de norma',
          '# Recall SKU exato salta de 44% -> 96%+!',
        ],
        challenge: {
          prompt:
            'Corrija Exact SKU Miss: Em Código de Erro / SKU, Denso puro caiu para 44%! Alcance Exact SKU >= 90% e NDCG@10 >= 0.88.',
          successFeedback: 'Match exato restaurado! IDF léxico / Híbrido elevou o recall de SKU acima de 90%.',
          hintFeedback: 'Mantenha Código de Erro / SKU; escolha BM25, SPLADE ou Híbrido + Cosseno L2.',
        },
      },
      advanced: {
        summary:
          'Consultas mistas corporativas exigem paráfrases E SKUs exatos. Corrija BM25 puro + Cru para Híbrido Denso + BM25 + Cosseno L2.',
        codeLines: [
          '# Staff Busca Dual Corporativa: Híbrido Denso (L2) + BM25 (k1=1.2)',
          'q_dense = F.normalize(embed_model(q), dim=-1)  # Hiperesfera unitária',
          'r_dense = hnsw.search(q_dense, k=50)',
          'r_bm25 = opensearch.bm25(q, k1=1.2, b=0.75, k=50)',
          'ranked = rrf_merge(r_dense, r_bm25, k=60)',
          '# Misto Corporativo: 96% Semântico · 97% SKU · 0.96 NDCG@10!',
        ],
        challenge: {
          prompt:
            'Busca Staff Corporativa: Mantenha Consultas Mistas e alcance HYBRID OPTIMAL (Cosseno L2, Exact SKU >= 95%, NDCG@10 >= 0.93)!',
          successFeedback: 'Busca corporativa dominada! Híbrido Denso (L2) + BM25 atingiu 96% semântico, 97% SKU e 0.96 NDCG@10.',
          hintFeedback: 'Mantenha Consultas Mistas; escolha Híbrido Denso + BM25, Cosseno Normalizado L2 e k₁ próximo de 1.2.',
        },
      },
    },
  },
  'hnsw-ivf-vector-indexes': {
    title: 'Índices Vetoriais HNSW & IVF-PQ',
    summary:
      'Desça um grafo skip-list 3D HNSW vs células Voronoi IVF, balanceie latência e recall via efSearch e caiba 50M vetores em 128 GB com SQ8.',
    params: {
      indexType: {
        label: 'Família de Índice ANN',
        options: { 0: 'Força Bruta Flat (O(N))', 1: 'IVF (Células Voronoi)', 2: 'Grafo Multicamada HNSW' },
      },
      efOrNprobe: { label: 'Feixe efSearch / nprobe' },
      quantType: {
        label: 'Quantização Vetorial',
        options: { 0: 'FP32 Cru (4B/dim)', 1: 'SQ8 Escalar (4×)', 2: 'PQ8×8 Subespaço (64×)' },
      },
      corpusM: { label: 'Tamanho Corpus (M Vetores)' },
    },
    architecture: {
      title: 'Grafo Skip-List Multicamada HNSW & Motor Vetorial SQ8',
      nodes: {
        quant: { label: 'Quantizador SQ8 (1B)', role: 'Comprime 50M×1536d 4× abaixo de 95 GB' },
        coarse: { label: 'HNSW Camada 2 → 1', role: 'Saltos expressos O(log N) no espaço' },
        fine: { label: 'Beam Camada-0 (ef=64)', role: 'Explora vizinhança local com precisão' },
        pareto: { label: 'SLA Recall / Latência', role: '95% Recall@10 em ~15 ms p95' },
        eval: { label: 'Portão ANN 128 GB', role: 'Busca <25 ms em 50M documentos' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Força bruta varre O(N) vetores. HNSW constrói uma skip-list hierárquica de grafos para buscas O(log N) em <20 ms; SQ8 reduz RAM 4×.',
        codeLines: [
          '# HNSW + Quantização Escalar SQ8 (Qdrant / pgvector / FAISS)',
          'import faiss',
          'index = faiss.IndexHNSWSQ(1536, faiss.ScalarQuantizer.QT_8bit, 16)',
          'index.hnsw.efConstruction = 200',
          'index.hnsw.efSearch = 64  # Ajusta Recall@10 (~95%) vs ~15 ms',
          'D, I = index.search(q_vec, k=10)',
        ],
        challenge: {
          prompt:
            'Como um índice HNSW encontra vizinhos mais próximos entre 50 milhões de vetores em ~15 ms?',
          choices: {
            skip_layers: 'Como uma skip-list 3D de grafos de proximidade, a busca gulosa dá saltos longos em camadas superiores esparsas antes de refinar na camada 0',
            sort_all: 'Ordena sequencialmente todos os 50 milhões de vetores em cada consulta',
            hash_exact: 'Converte cada embedding em uma chave hash MD5 exata',
          },
          successFeedback: 'Exato! Camadas expressas hierárquicas colapsam varreduras O(N) em saltos O(log N)!',
          hintFeedback: 'Compare Força Bruta Flat (285+ ms) com Grafo Multicamada HNSW (<20 ms)!',
        },
      },
      intermediate: {
        summary:
          'Força Bruta leva 285 ms em 10M vetores! Troque para HNSW (ou IVF ajustado) para cair abaixo de 25 ms mantendo Recall@10 >= 92%.',
        codeLines: [
          '# Trocar varredura O(N) Flat por índice HNSW (SLA < 25 ms)',
          'index = faiss.IndexHNSWFlat(1536, 32)',
          'index.hnsw.efSearch = 48  # Busca veloz com 94%+ Recall@10',
          'D, I = index.search(queries, k=10)',
          '# 10M vetores: 285 ms -> ~11 ms (25x mais rápido!) em 128 GB RAM',
          'assert latency_ms <= 25 and recall_at_10 >= 92',
        ],
        challenge: {
          prompt:
            'Quebre o muro O(N): Flat levou 285 ms em 10M! Mantenha Corpus >= 10M e atinja p95 Lat <= 25 ms, Recall@10 >= 92% e RAM <= 128 GB.',
          successFeedback: 'ANN abaixo de 25 ms conquistado! HNSW reduziu 285 ms para ~12 ms com >= 92% recall.',
          hintFeedback: 'Mantenha Corpus >= 10M; escolha Grafo Multicamada HNSW e ajuste efSearch ~40–64.',
        },
      },
      advanced: {
        summary:
          'Em 50M × 1536d num servidor de 128 GB, FP32 estoura (323 GB) e PQ8×8 degrada recall (<85%). Combine HNSW + SQ8 + efSearch ~56–84!',
        codeLines: [
          '# Staff Índice 50M em Nó 128 GB: HNSW + SQ8 (92.8 GB RAM)',
          'index = faiss.IndexHNSWSQ(1536, faiss.ScalarQuantizer.QT_8bit, 16)',
          'index.train(sample_vectors); index.add(corpus_50m)',
          'index.hnsw.efSearch = 64  # ~15.6 ms p95 · 95% Recall@10!',
          '# Cabe em 92.8 GB <= 128 GB (vs 323 GB FP32 OOM) sem distorção PQ!',
          'assert ram_gb <= 128 and recall_at_10 >= 94 and latency_ms <= 25',
        ],
        challenge: {
          prompt:
            'Índice Staff 50M: Mantenha Corpus = 50M e alcance HNSW-SQ8 OPTIMAL (RAM <= 128 GB, Recall@10 >= 94%, p95 Lat <= 25 ms)!',
          successFeedback: '50M ANN dominado! HNSW + SQ8 coube 50M vetores em 92.8 GB com 95% Recall em ~15.6 ms!',
          hintFeedback: 'Mantenha Corpus = 50M; selecione Grafo Multicamada HNSW, SQ8 Escalar e efSearch ~56–84.',
        },
      },
    },
  },
  'cross-encoder-reranking': {
    title: 'Reranking Cross-Encoder & Compressão',
    summary:
      'Funil de candidatos Etapa-1 por um prisma Cross-Encoder 3D, cura do Lost-in-the-Middle via Edges-First e SLA abaixo de 75 ms.',
    params: {
      rerankStage: {
        label: 'Reranker Etapa-2',
        options: { 0: 'Desligado (Apenas Bi-Encoder)', 1: 'Cross-Encoder Atenção Conjunta' },
      },
      candPoolN: { label: 'Pool Candidatos Etapa-1 (N)' },
      reorderCtx: {
        label: 'Montagem do Prompt',
        options: { 0: 'Ordem Ingênua (Lost-in-Middle!)', 1: 'Edges-First + Compressão' },
      },
      topKOut: { label: 'Docs Finais no Contexto (K)' },
    },
    architecture: {
      title: 'Pipeline Retrieve-Then-Rerank em 2 Etapas & Guarda Lost-in-the-Middle',
      nodes: {
        stage1: { label: 'Pool Etapa-1 (N=40)', role: 'ANN rápido busca top-40 passagens' },
        cross: { label: 'Cross-Encoder [Q; D]', role: 'Atenção conjunta eleva MRR → 0.94' },
        compress: { label: 'Edges-First + Poda', role: 'Coloca melhores docs no início e fim' },
        prompt: { label: 'Prompt Enxuto (<1K)', role: 'Alto sinal-ruído para o gerador LLM' },
        eval: { label: 'Portão 75 ms / 94%', role: 'Latência e acurácia de produção' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Bi-Encoders codificam Query e Doc separadamente. Um Cross-Encoder Etapa-2 faz atenção conjunta sobre [Q; D] nos top-40 candidatos, elevando muito o MRR.',
        codeLines: [
          '# Retrieve-Then-Rerank em Duas Etapas + Ordenação Edges-First',
          'cands = hybrid_retrieve(query, top_n=40)       # Etapa-1 rápida (~10 ms)',
          'pairs = [(query, d.text) for d in cands]',
          'scores = cross_encoder.predict(pairs)          # Atenção conjunta [Q; D]!',
          'top_k = sort_by_score(cands, scores)[:5]',
          'prompt_docs = edges_first_reorder(compress(top_k))  # Vence Lost-in-Middle!',
        ],
        challenge: {
          prompt:
            'Por que um Cross-Encoder é muito mais preciso que um Bi-Encoder, mas sempre roda como reranker Etapa-2 em top-N em vez de nos 10M documentos?',
          choices: {
            two_stage: 'Ele executa autoatenção conjunta token a token entre [Query; Doc], não podendo pré-indexar vetores e rodando apenas online sobre top-N',
            smaller_vec: 'Cross-Encoders geram vetores 2D pequenos demais para HNSW',
            exact_only: 'Cross-Encoders só combinam palavras-chave exatas como o BM25',
          },
          successFeedback: 'Exato! Como Q e D interagem em cada camada, não existe pré-cálculo — daí o funil em duas etapas!',
          hintFeedback: 'Suba Pool N para 200 e veja Rerank Lat disparar para 198 ms (RERANK TOO SLOW!)!',
        },
      },
      intermediate: {
        summary:
          'Sem reranking Etapa-2, o MRR trava em 0.64! Ative o Cross-Encoder com um pool enxuto (30–60) abaixo de 75 ms.',
        codeLines: [
          '# Adicionar Reranking Cross-Encoder Etapa-2 abaixo de 75 ms',
          'from sentence_transformers import CrossEncoder',
          'reranker = CrossEncoder("BAAI/bge-reranker-v2-m3", device="cuda")',
          'scores = reranker.predict([(q, c.text) for c in cands[:40]])',
          'top_docs = [c for _, c in sorted(zip(scores, cands[:40]), reverse=True)][:5]',
          '# MRR@10 salta de 0.64 -> 0.94 em ~46 ms!',
        ],
        challenge: {
          prompt:
            'Eleve a Precisão: Bi-Encoder puro travou em MRR = 0.64! Ative Cross-Encoder para MRR@10 >= 0.88 e Lat <= 75 ms.',
          successFeedback: 'Precisão turbinada! O Cross-Encoder superou 0.88 MRR abaixo de 75 ms.',
          hintFeedback: 'Ative Cross-Encoder Atenção Conjunta e mantenha Pool N entre 30 e 60.',
        },
      },
      advanced: {
        summary:
          'Pontuar N = 200 estoura o SLA (198 ms) e despejar K = 12 docs crus causa Lost-in-the-Middle (3.360 tok)! Reduza N para 40–60, K para 4–6 e ative Edges-First + Compressão.',
        codeLines: [
          '# Staff Rerank + LongContextReorder + Compressão Contextual',
          'top_5 = cross_encoder_rerank(query, stage1_cands[:50])[:5]  # ~55 ms',
          'compressed = [extract_relevant_sentences(query, d) for d in top_5]',
          '# Edges-First: [rank#1, rank#3, rank#5, rank#4, rank#2]!',
          'ordered = [compressed[0], compressed[2], compressed[4], compressed[3], compressed[1]]',
          '# MRR 0.95 · 55 ms · 750 tokens · 95% acurácia de resposta LLM!',
        ],
        challenge: {
          prompt:
            'SLA Staff Rerank: Cure 198 ms & Lost-in-the-Middle para RERANK OPTIMAL (MRR >= 0.90, Lat <= 75 ms, Prompt <= 1.000 tok, Acc >= 92%)!',
          successFeedback: 'Pipeline Rerank ótimo! Pool equilibrado + Edges-First atingiu >= 92% sob 75 ms e 1K tokens!',
          hintFeedback: 'Mantenha Cross-Encoder ON, Pool N em 40–60, Edges-First + Compressão ON e Docs Finais K em 4–6.',
        },
      },
    },
  },
  'groundedness-rag-failures': {
    title: 'Embasamento & Modos de Falha RAG',
    summary:
      'Inspecione a Tríade RAG 3D (Context Recall, Fidelidade, Precisão de Citações), separe falhas de busca de alucinações e proteja com NLI + Abstenção.',
    params: {
      abstainGate: {
        label: 'Limiar de Abstenção',
        options: { 0: 'Responder Sempre (Chuta!)', 1: 'Portão de Abstenção Min-Score' },
      },
      citationVerify: {
        label: 'Auditoria de Afirmações',
        options: { 0: 'Desligado (Sem Verificação!)', 1: 'Entailment NLI + Citações' },
      },
      freshnessCheck: {
        label: 'Atualidade & Conflitos',
        options: { 0: 'Ignorar Datas (Obsoletos!)', 1: 'Recência + Guarda Conflitos' },
      },
      ctxRecallPct: { label: 'Context Recall (%)' },
    },
    architecture: {
      title: 'Defesa RAG em Profundidade: Abstenção, Recência & Auditoria NLI',
      nodes: {
        recall: { label: 'Auditor Context Recall', role: 'Separa falhas de busca vs síntese' },
        abstain: { label: 'Portão Abstenção (τ)', role: 'Recusa quando score < τ_min' },
        fresh: { label: 'Recência & Conflito', role: 'Descarta políticas antigas obsoletas' },
        nli: { label: 'Guarda NLI Entailment', role: 'Checa cada afirmação contra [doc_id]' },
        eval: { label: 'Saída 99% Fiel', role: 'Resposta citada, auditável e sem chutes' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Toda falha de RAG cai em dois baldes: Falha de Recuperação (evidência ausente) ou Alucinação de Síntese (evidência presente, mas ignorada ou extrapolada pelo LLM).',
        codeLines: [
          '# Defesa RAG Embasada: Abstenção + Recência + Verificação NLI',
          'docs = filter_latest_versions(retrieve(query))',
          'if max(d.rerank_score for d in docs) < 0.65:',
          '    return "Evidência verificada insuficiente no corpus."',
          'draft = llm.generate_with_inline_citations(query, docs)',
          'return nli_verify_claims(draft, docs)  # 99% fiel, 97% citações!',
        ],
        challenge: {
          prompt:
            'Na Tríade RAG, se Context Recall é 95% (documento certo recuperado) mas a Fidelidade é apenas 58%, onde está ocorrendo a falha?',
          choices: {
            synth_halluc: 'Alucinação de síntese — o recuperador trouxe a evidência, mas o gerador ignorou ou extrapolou sem verificação NLI',
            bad_chunk: 'O índice vetorial não retornou nenhum documento',
            bpe_bug: 'O tokenizador apagou todos os espaços do prompt',
          },
          successFeedback: 'Exato! Separar Context Recall de Fidelidade aponta na hora se o ajuste é na busca ou na geração!',
          hintFeedback: 'Deixe Context Recall = 90% com Verificação OFF e observe a Fidelidade continuar baixa!',
        },
      },
      intermediate: {
        summary:
          'Context Recall caiu para 50% sem Abstenção, gerando 47% de alucinações cegas! Recupere Recall (>= 80%) e ative Abstenção / NLI para <= 15%.',
        codeLines: [
          '# Parar Alucinações Cegas: Portão Abstenção + NLI',
          'if top_score < MIN_CONFIDENCE_TAU:',
          '    return abstain_response(reason="low_retrieval_recall")',
          'claims = decompose_claims(answer)',
          'supported = [c for c in claims if nli_entails(context, c) > 0.8]',
          '# Reduz alucinações de 47% -> <5%!',
        ],
        challenge: {
          prompt:
            'Pare Alucinações Cegas: A taxa bateu 47%! Alcance Fidelidade >= 85% e Halluc Rate <= 15%.',
          successFeedback: 'Alucinações contidas! Abstenção + verificação NLI elevaram a fidelidade acima de 85%.',
          hintFeedback: 'Suba Context Recall >= 80%, ative Portão de Abstenção e Entailment NLI + Citações.',
        },
      },
      advanced: {
        summary:
          'RAG corporativo exige tripla defesa: Abstenção, Entailment NLI + Citações E Recência + Conflitos para 99% de Fidelidade.',
        codeLines: [
          '# Auditoria Staff Tríade RAG Zero-Alucinação',
          'fresh_ctx = resolve_policy_conflicts(retrieved, prefer="newest")',
          'assert max_score(fresh_ctx) >= TAU_ABSTAIN',
          'answer = generate_cited_answer(query, fresh_ctx)',
          'audit = run_nli_entailment_guard(answer, fresh_ctx)',
          'assert audit.faithfulness >= 0.95 and audit.citation_prec >= 0.95',
        ],
        challenge: {
          prompt:
            'Embasamento Staff Corporativo: Feche os três modos de falha para GROUNDED OPTIMAL (Fidelidade >= 95%, Citações >= 95%, Halluc <= 5%)!',
          successFeedback: 'RAG corporativo blindado! Abstenção + Recência + NLI entregaram 99% fidelidade e 97% citações.',
          hintFeedback: 'Mantenha Context Recall >= 80% e ative Abstenção, NLI + Citações E Recência + Guarda Conflitos.',
        },
      },
    },
  },
};
