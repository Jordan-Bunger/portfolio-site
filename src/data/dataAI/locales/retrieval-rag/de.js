export default {
  'hybrid-rag-pipeline': {
    title: 'Hybrid-Retrieval & RAG-Pipeline',
    summary:
      'Kombiniere Dense-HNSW-Vektorsuche und Sparse-BM25 per Reciprocal Rank Fusion (RRF), schalte Cross-Encoder-Reranking um und balanciere Recall@k, Latenz und Tokenbudget in 3D.',
    params: {
      alpha: { label: 'Dense-Gewicht (α)' },
      rrfK: { label: 'RRF-Konstante (k)' },
      topK: { label: 'Kontext Top-K' },
      efSearch: { label: 'HNSW efSearch' },
      rerankOn: {
        label: 'Cross-Encoder-Rerank',
        options: { 1: 'Aktiviert', 0: 'Deaktiviert' },
      },
    },
    architecture: {
      title: 'Produktions-Hybrid-RAG-Architektur',
      nodes: {
        encoder: { label: 'Dual-Query-Encoder', role: 'Dense-Embedding + lexikalischer Analyzer' },
        dense: { label: 'HNSW-Vektorindex', role: 'Semantische ANN-Graphensuche' },
        sparse: { label: 'BM25-Invertierter Index', role: 'Exakte Fehlercodes & Entitäten' },
        fusion: { label: 'Reciprocal Rank Fusion', role: 'Skalenfreie Rangfusion α/(k+r)' },
        rerank: { label: 'Cross-Encoder-Reranker', role: 'Gemeinsame Q-D-Präzisionsverfeinerung' },
        llm: { label: 'Grounded Generator LLM', role: 'Belegte Antwort im Token-Limit' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Dense-Vektoren erfassen paraphrasierte Absichten, während BM25 exakte Fehlercodes und IDs findet. RRF fusioniert beide Ranglisten ohne fragile Score-Kalibrierung.',
        codeLines: [
          '# Hybrides Dense + BM25 Retrieval mit Reciprocal Rank Fusion',
          'q_vec, q_terms = embed(query), tokenize_bm25(query)',
          'dense_hits = hnsw_index.search(q_vec, ef=ef_search)',
          'sparse_hits = bm25_index.search(q_terms)',
          'rrf[d] = alpha/(k + r_dense[d]) + (1-alpha)/(k + r_bm25[d])',
          'ranked = cross_encoder.rerank(query, top_n(rrf)) if rerank else top_k(rrf)',
          'answer = llm.generate(query, context=ranked[:top_k])',
        ],
        challenge: {
          prompt:
            'Ein Nutzer sucht nach dem exakten Code "EXACT_ERR_429". Warum rankt reine Dense-Suche (α = 1,0) ihn oft schlechter als Hybrid-RRF?',
          choices: {
            lexical: 'Dense-Embeddings glätten seltene wörtliche IDs, während BM25 exakten Treffern hohen IDF verleiht',
            tokens: 'Dense-Embeddings können höchstens 100 Dokumente speichern',
            causal: 'Kausalmasken verbergen Zahlen in Suchanfragen',
          },
          successFeedback:
            'Genau richtig! Die Kombination aus BM25-Präzision und semantischem Dense-Recall löst das klassische ID-Fehlermuster.',
          hintFeedback:
            'Stelle α = 1,0 vs. 0,50 bei ausgeschaltetem Rerank ein und beobachte Dokument D2 (EXACT_ERR_429)!',
        },
      },
      intermediate: {
        summary:
          'Zweistufiges Retrieval verbindet schnellen Recall (HNSW + BM25 + RRF) mit einem präzisen Cross-Encoder, der Query und Passage gemeinsam beachtet.',
        codeLines: [
          '# Zweistufiges Retrieval: High-Recall-Fusion + High-Precision-Rerank',
          'q_vec, q_terms = dual_encode(query)',
          'dense_ranks = rank_map(hnsw.query(q_vec, ef_search=ef_search))',
          'sparse_ranks = rank_map(bm25.query(q_terms))',
          'fused = rrf_merge(dense_ranks, sparse_ranks, alpha=alpha, k=rrf_k)',
          'top_docs = rerank_cross_encoder(query, fused[:8]) if rerank_on else fused',
          'return build_cited_prompt(query, top_docs[:top_k])',
        ],
        challenge: {
          prompt:
            'Pipeline reparieren: Reine Dense-Suche ohne Rerank verpasst exakte Treffer! Stimme α, efSearch und Rerank auf 100 % Recall@4 UND 100 % Prec@4 ab.',
          successFeedback:
            'Perfekte 100 % Recall@4 und Precision@4! Hybrid-Fusion plus Cross-Encoder entfernte beide Stör-Dokumente.',
          hintFeedback:
            'Halte Top-K = 4, balanciere α um 0,45–0,65, setze efSearch >= 48 und aktiviere Cross-Encoder-Rerank.',
        },
      },
      advanced: {
        summary:
          'Produktions-RAG ist ein Pareto-Problem über Recall@k, Precision@k, p95-Latenz (efSearch + Rerank) und Kontext-Tokenbudget.',
        codeLines: [
          '# Latenz- und Token-budgetierter Hybrid-RAG-Router',
          'q_vec, q_terms = encode_with_cache(query)',
          'dense = hnsw.search(q_vec, ef_search=ef_search)   # O(ef * log N)',
          'sparse = bm25.search(q_terms, top_n=24)',
          'fused = rrf(dense, sparse, alpha=alpha, k=rrf_k)',
          'reranked = cross_encoder.batch_score(query, fused) if rerank_on else fused',
          'assert total_tokens(reranked[:top_k]) <= 900 and latency_ms <= 95',
        ],
        challenge: {
          prompt:
            'Produktions-SLA-Challenge: Erreiche gleichzeitig Recall@K = 100 %, Prec@K = 100 %, Context Toks <= 860 UND Est. Latency <= 85 ms!',
          successFeedback:
            'Produktions-SLA erfüllt! Balanciertes α, efSearch (48–64), Top-K=4 und Reranking treffen 100 % unter 85 ms.',
          hintFeedback:
            'Nutze Top-K = 4, Rerank AN, ausgewogenes α (~0,5) und efSearch im Sweet Spot (48–64) für Latenz <= 85 ms.',
        },
      },
    },
  },
  'chunking-strategies': {
    title: 'Chunking-Strategien & Overlap',
    summary:
      'Schneide 3D-Dokumentbänder in Kind-Chunks unter Parent-Document-Rahmen, sieh 1.024-Token-Verwässerung und aktiviere kontextuelle Header.',
    params: {
      strategy: {
        label: 'Chunking-Strategie',
        options: { 0: 'Feste Zeichen (Satzbrüche!)', 1: 'Rekursiv Markdown/Code', 2: 'Parent-Doc Hierarchisch' },
      },
      chunkSize: { label: 'Kind-Chunk-Größe (Tok)' },
      overlapPct: { label: 'Gleitender Overlap (%)' },
      headerInject: {
        label: 'Kontext-Header',
        options: { 0: 'Rohe Chunks (Ohne Header)', 1: 'Breadcrumb + Kontext-Header' },
      },
    },
    architecture: {
      title: 'Small-to-Big Parent-Document Chunking & Contextual Retrieval Pipeline',
      nodes: {
        parse: { label: 'AST / Markdown Parser', role: 'Erhält Überschriften, Tabellen & Code' },
        split: { label: 'Kind-Splitter (256–512)', role: '10–20 % Overlap überbrückt Schnittstellen' },
        header: { label: 'Kontext-Header', role: 'Stellt Dokumenttitel + Abschnitt voran' },
        parent: { label: 'Parent-Doc Store', role: 'Sucht scharfes Kind → liefert Eltern-Abschnitt' },
        eval: { label: '98 % Recall-Gate', role: '0 % Satzbrüche & scharfe Vektoren' },
      },
    },
    tiers: {
      basic: {
        summary:
          'RAG-Qualität beginnt vor dem Embedding: blinde Zeichen-Schnitte zerschneiden Sätze, während zu große Chunks Vektoren verwässern. Struktur-Splits + Overlap lösen beides.',
        codeLines: [
          '# Parent-Document (Small-to-Big) + Kontext-Header Chunking',
          'for parent in split_markdown_sections(doc, max_tokens=1500):',
          '    for child in recursive_split(parent, size=256, overlap=40):',
          '        ctx = f"[{doc.title} > {parent.heading}]\\n{child.text}"',
          '        vector_db.upsert(id=child.id, vec=embed(ctx), parent_id=parent.id)',
          '# Scharfes 256-Tok-Kind suchen -> vollen Eltern-Abschnitt ans LLM!',
        ],
        challenge: {
          prompt:
            'Warum schlägt Parent-Document (Small-to-Big) Chunking das direkte Einbetten großer 1.024-Token-Blöcke?',
          choices: {
            small_to_big: 'Kleine 128–256-Token-Kind-Chunks liefern scharfe Suchvektoren, während die Rückgabe des Eltern-Abschnitts dem LLM vollen Kontext bewahrt',
            less_ram: 'Parent-Document Chunking löscht den Originaltext des Dokuments aus dem Speicher',
            no_vectors: 'Parent-Document Chunking kommt vollständig ohne Vektor-Embeddings aus',
          },
          successFeedback: 'Genau! Entkopplung von kleiner Sucheinheit und großer Kontexteinheit löst den Präzisions-Kontext-Konflikt!',
          hintFeedback: 'Vergleiche Feste Zeichen bei 1.024 Tokens (EMBED DILUTION!) mit Parent-Doc bei 256–512 Tokens!',
        },
      },
      intermediate: {
        summary:
          'Feste 1.024-Token-Schnitte ohne Overlap brechen 68 % der Grenzen und drücken Recall@5 auf 37 %. Wechsle auf struktur-bewusstes Chunking mit Overlap + Headern.',
        codeLines: [
          '# Verwässerung beheben: Rekursiver Splitter + Overlap + Header',
          'splitter = RecursiveCharacterTextSplitter(',
          '    separators=["\\n## ", "\\n\\n", "\\n", ". "],',
          '    chunk_size=384, chunk_overlap=60  # ~15 % Overlap!',
          ')',
          'chunks = [f"{doc_title}: {c}" for c in splitter.split_text(body)]',
        ],
        challenge: {
          prompt:
            'Chunk-Verwässerung beheben: Feste 1.024 brachen 68 % Grenzen (37 % Recall)! Erreiche Mid-Cuts <= 10 % und Recall@5 >= 85 %.',
          successFeedback: 'Saubere Grenzen & scharfe Vektoren! Struktur-Splits + Overlap + Header hoben Recall@5 über 85 %.',
          hintFeedback: 'Wähle Rekursiv oder Parent-Doc, Größe <= 512, Overlap 10–20 % und Kontext-Header AN.',
        },
      },
      advanced: {
        summary:
          'Produktives Contextual Retrieval vereint Parent-Doc Hierarchisch (0 % Brüche), Kind-Chunks (256–512), 10–20 % Overlap und Breadcrumb-Header für 98 % Recall@5.',
        codeLines: [
          '# Staff Contextual Parent-Document Pipeline (Anthropic-Stil)',
          'child_chunks = hierarchical_split(doc, child_tok=256, overlap_pct=15)',
          'enriched = [prepend_context_header(c, doc.summary) for c in child_chunks]',
          'hits = index.search(embed(query), top_k=5)',
          'parents = doc_store.mget([h.parent_id for h in hits])',
          '# 0 % Satzbrüche · 98 % Recall@5 · Voller Abschnittskontext!',
        ],
        challenge: {
          prompt:
            'Staff Contextual Retrieval: Upgrade Feste 1.024 auf CONTEXTUAL OPTIMAL (0 % Mid-Cuts, Recall@5 >= 95 %, Overlap 10–20 %)!',
          successFeedback: 'Contextual Retrieval optimal! Parent-Doc + Header + Overlap erreichten 98 % Recall@5 bei 0 % Brüchen.',
          hintFeedback: 'Wähle Parent-Doc Hierarchisch, Kind-Größe <= 512, Overlap 10–20 % und Breadcrumb + Kontext-Header AN.',
        },
      },
    },
  },
  'dense-vs-sparse-retrieval': {
    title: 'Dense Bi-Encoder vs. BM25/SPLADE',
    summary:
      'Vergleiche eine 3D-Dense-Hypersphäre mit spärlichen BM25-IDF-Türmen: sieh Dense bei ERR_429 scheitern, BM25 Synonyme verpassen und Hybrid + L2-Kosinus beide vereinen.',
    params: {
      retrieverMode: {
        label: 'Retriever-Architektur',
        options: { 0: 'Nur BM25 Lexikalisch', 1: 'Nur Dense Bi-Encoder', 2: 'Learned Sparse (SPLADE)', 3: 'Hybrid Dense + BM25' },
      },
      queryProfile: {
        label: 'Anfrage-Typ',
        options: { 0: 'Konzeptuell / Paraphrase', 1: 'Exakter Fehlercode / SKU', 2: 'Gemischte Enterprise-Anfragen' },
      },
      bm25K1: { label: 'BM25 TF-Sättigung (k₁)' },
      normCosine: {
        label: 'Vektor-Normierung',
        options: { 0: 'Rohes Skalarprodukt', 1: 'L2-Normierter Kosinus' },
      },
    },
    architecture: {
      title: 'Dual-Space Retrieval: Dense L2-Hypersphäre + Spärlicher BM25/SPLADE-Index',
      nodes: {
        encode: { label: 'Dual-Query-Encoder', role: 'Projiziert nach ℝ^1536 + Lexikon-Terms' },
        dense: { label: 'Dense L2-Hypersphäre', role: 'Erfasst Paraphrasen & semantische Absicht' },
        sparse: { label: 'BM25 / SPLADE Index', role: 'Exaktes IDF-Matching für SKUs & Codes' },
        fuse: { label: 'Reciprocal Rank Fuse', role: 'Skalenfreie Rangfusion beider Räume' },
        eval: { label: '0.96 NDCG@10 Gate', role: 'Gewinnt konzeptuelle & exakte Anfragen' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Dense Bi-Encoder glänzen bei Paraphrasen, während BM25/IDF exakte Codes (ERR_429, SKUs) dominiert. Hybrid-Retrieval oder SPLADE vereinen beide Welten.',
        codeLines: [
          '# Dual-Space Dense L2-Kosinus + BM25 Lexikalisches Retrieval',
          'q_vec = F.normalize(bi_encoder.encode(query), p=2, dim=-1)',
          'dense_hits = vec_index.search(q_vec, top_k=20)    # Konzept-Recall',
          'sparse_hits = bm25_index.search(query, k1=1.2)    # Exakter ERR_429',
          'fused = reciprocal_rank_fusion(dense_hits, sparse_hits, k=60)',
          '# Findet sowohl Synonyme ALS AUCH seltene exakte Kennungen!',
        ],
        challenge: {
          prompt:
            'Warum scheitern reine Dense Bi-Encoder oft bei Enterprise-Anfragen mit exakten Fehlercodes, Teilenummern oder Akronymen (z. B. ERR_429_QUOTA)?',
          choices: {
            lexical_gap: 'Dense-Vektoren komprimieren Bedeutung in glatte Nachbarschaften und verlieren seltene exakte Treffer, die BM25/IDF mühelos findet',
            too_long: 'Bi-Encoder können keine Zeichenketten länger als 10 Zeichen kodieren',
            no_gpu: 'Dense-Embeddings laufen nur auf CPUs und ignorieren Großbuchstaben',
          },
          successFeedback: 'Genau! Dense-Vektoren glätten seltene Bezeichner weg — daher ist BM25/SPLADE im Enterprise unverzichtbar!',
          hintFeedback: 'Wähle Nur Dense Bi-Encoder bei Exakter Fehlercode / SKU und sieh Exact SKU auf 44 % stürzen!',
        },
      },
      intermediate: {
        summary:
          'Bei exakten Fehlercodes fällt Nur-Dense auf 44 % Exact-SKU-Recall ab! Ergänze lexikalisches Matching (BM25, SPLADE oder Hybrid) und L2-Kosinus.',
        codeLines: [
          '# Exact SKU Miss lösen: BM25 / SPLADE mit L2-Dense kombinieren',
          'def bm25_tf(tf, dl, avgdl, k1=1.2, b=0.75):',
          '    return (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * dl / avgdl))',
          '# Seltener Code ERR_429 erhält hohes IDF-Gewicht -> Rang #1!',
          'cos_sim = np.dot(q_norm, d_norm)  # L2-Kosinus entfernt Längenbias',
          '# Exact-SKU-Recall springt von 44 % -> 96 %+!',
        ],
        challenge: {
          prompt:
            'Exact SKU Miss beheben: Bei Exakter Fehlercode / SKU fiel Dense-only auf 44 %! Erreiche Exact SKU >= 90 % und NDCG@10 >= 0.88.',
          successFeedback: 'Exakttreffer wiederhergestellt! Lexikalisches IDF / Hybrid hob SKU-Recall über 90 %.',
          hintFeedback: 'Behalte Exakter Fehlercode / SKU; wähle BM25, SPLADE oder Hybrid + L2-Kosinus.',
        },
      },
      advanced: {
        summary:
          'Gemischte Enterprise-Workloads brauchen Paraphrasen UND exakte SKUs. Korrigiere BM25-only + Rohes Skalarprodukt auf Hybrid Dense + BM25 + L2-Kosinus.',
        codeLines: [
          '# Staff Enterprise Dual-Retriever: Hybrid Dense (L2) + BM25 (k1=1.2)',
          'q_dense = F.normalize(embed_model(q), dim=-1)  # Einheitssphäre',
          'r_dense = hnsw.search(q_dense, k=50)',
          'r_bm25 = opensearch.bm25(q, k1=1.2, b=0.75, k=50)',
          'ranked = rrf_merge(r_dense, r_bm25, k=60)',
          '# Mixed Enterprise: 96 % Semantik · 97 % SKU · 0.96 NDCG@10!',
        ],
        challenge: {
          prompt:
            'Staff Mixed Enterprise Search: Behalte Gemischte Enterprise-Anfragen und erreiche HYBRID OPTIMAL (L2-Kosinus, Exact SKU >= 95 %, NDCG@10 >= 0.93)!',
          successFeedback: 'Enterprise-Suche gemeistert! Hybrid Dense (L2) + BM25 erreichte 96 % Semantik, 97 % SKU und 0.96 NDCG@10.',
          hintFeedback: 'Behalte Gemischte Anfragen; wähle Hybrid Dense + BM25, L2-Normierter Kosinus und k₁ nahe 1.2.',
        },
      },
    },
  },
  'hnsw-ivf-vector-indexes': {
    title: 'HNSW & IVF-PQ Vektorindizes',
    summary:
      'Steige einen 3D-HNSW-Skip-List-Graphen vs. IVF-Voronoi-Zellen hinab, balanciere efSearch-Latenz vs. Recall und passe 50M Vektoren per SQ8 in 128 GB RAM.',
    params: {
      indexType: {
        label: 'ANN-Indexfamilie',
        options: { 0: 'Flat Brute-Force (O(N))', 1: 'IVF (Voronoi-Zellen)', 2: 'HNSW Multi-Layer-Graph' },
      },
      efOrNprobe: { label: 'Beam efSearch / nprobe' },
      quantType: {
        label: 'Vektor-Quantisierung',
        options: { 0: 'FP32 Roh (4B/Dim)', 1: 'SQ8 Skalar-Quant (4×)', 2: 'PQ8×8 Subspace (64×)' },
      },
      corpusM: { label: 'Korpusgröße (M Vektoren)' },
    },
    architecture: {
      title: 'HNSW Multi-Layer Skip-List-Graph & SQ8 Skalar-Quantisierte Vektor-Engine',
      nodes: {
        quant: { label: 'SQ8 Quantizer (1B)', role: 'Komprimiert 50M×1536d 4× unter 95 GB' },
        coarse: { label: 'HNSW Ebene 2 → 1', role: 'O(log N) Express-Sprünge über den Raum' },
        fine: { label: 'Ebene-0 Beam (ef=64)', role: 'Durchsucht lokale Nachbarschaft präzise' },
        pareto: { label: 'Recall / Latenz SLA', role: '95 % Recall@10 in ~15 ms p95' },
        eval: { label: '128 GB ANN-Gate', role: 'Unter-25-ms-Suche über 50M Dokumente' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Brute-Force scannt O(N) Vektoren linear. HNSW baut eine hierarchische Skip-List aus Nachbarschaftsgraphen für O(log N) Suchen unter 20 ms; SQ8 spart 4× RAM.',
        codeLines: [
          '# HNSW + SQ8 Skalar-Quantisierung (Qdrant / pgvector / FAISS)',
          'import faiss',
          'index = faiss.IndexHNSWSQ(1536, faiss.ScalarQuantizer.QT_8bit, 16)',
          'index.hnsw.efConstruction = 200',
          'index.hnsw.efSearch = 64  # Balanciert Recall@10 (~95 %) vs ~15 ms',
          'D, I = index.search(q_vec, k=10)',
        ],
        challenge: {
          prompt:
            'Wie findet ein HNSW-Index (Hierarchical Navigable Small World) die Top-K-Nachbarn unter 50 Millionen Vektoren in ~15 ms?',
          choices: {
            skip_layers: 'Wie eine 3D-Skip-List aus Graphen macht die gierige Suche weite Sprünge in dünnen oberen Ebenen, bevor sie in Ebene 0 fein sucht',
            sort_all: 'Er sortiert bei jeder einzelnen Anfrage alle 50 Millionen Vektoren sequenziell',
            hash_exact: 'Er wandelt jedes Embedding in einen exakten MD5-Hashschlüssel um',
          },
          successFeedback: 'Genau! Hierarchische Express-Ebenen reduzieren O(N)-Scans auf O(log N)-Sprünge!',
          hintFeedback: 'Vergleiche Flat Brute-Force (285+ ms) mit HNSW Multi-Layer-Graph (<20 ms)!',
        },
      },
      intermediate: {
        summary:
          'Flat Brute-Force braucht 285 ms auf 10M Vektoren! Wechsle auf HNSW (oder getuntes IVF) für <= 25 ms bei >= 92 % Recall@10.',
        codeLines: [
          '# O(N) Flat-Scan durch HNSW-Graph-Index ersetzen (< 25 ms SLA)',
          'index = faiss.IndexHNSWFlat(1536, 32)',
          'index.hnsw.efSearch = 48  # Schneller Beam-Walk mit 94 %+ Recall@10',
          'D, I = index.search(queries, k=10)',
          '# 10M Vektoren: 285 ms -> ~11 ms (25x schneller!) in 128 GB RAM',
          'assert latency_ms <= 25 and recall_at_10 >= 92',
        ],
        challenge: {
          prompt:
            'O(N)-Scan-Mauer brechen: Flat brauchte 285 ms bei 10M! Behalte Korpus >= 10M und erreiche p95 Lat <= 25 ms, Recall@10 >= 92 %, RAM <= 128 GB.',
          successFeedback: 'Unter-25-ms ANN erreicht! HNSW senkte die Latenz von 285 ms auf ~12 ms bei >= 92 % Recall.',
          hintFeedback: 'Behalte Korpus >= 10M; wähle HNSW Multi-Layer-Graph und efSearch ~40–64.',
        },
      },
      advanced: {
        summary:
          'Bei 50M × 1536d auf 128 GB sprengt FP32 den RAM (323 GB) und PQ8×8 drückt Recall (<85 %). Kombiniere HNSW + SQ8 + efSearch ~56–84!',
        codeLines: [
          '# Staff 50M-Vektor-Index auf 128 GB Node: HNSW + SQ8 (92.8 GB RAM)',
          'index = faiss.IndexHNSWSQ(1536, faiss.ScalarQuantizer.QT_8bit, 16)',
          'index.train(sample_vectors); index.add(corpus_50m)',
          'index.hnsw.efSearch = 64  # ~15.6 ms p95 · 95 % Recall@10!',
          '# Passt in 92.8 GB <= 128 GB (statt 323 GB FP32 OOM) ohne PQ-Verlust!',
          'assert ram_gb <= 128 and recall_at_10 >= 94 and latency_ms <= 25',
        ],
        challenge: {
          prompt:
            'Staff 50M Vektorindex: Behalte Korpus = 50M und erreiche HNSW-SQ8 OPTIMAL (RAM <= 128 GB, Recall@10 >= 94 %, p95 Lat <= 25 ms)!',
          successFeedback: '50M ANN gemeistert! HNSW + SQ8 passte 50M Vektoren in 92.8 GB bei 95 % Recall in ~15.6 ms!',
          hintFeedback: 'Behalte Korpus = 50M; wähle HNSW Multi-Layer-Graph, SQ8 Skalar-Quant und efSearch ~56–84.',
        },
      },
    },
  },
  'cross-encoder-reranking': {
    title: 'Cross-Encoder Reranking & Kompression',
    summary:
      'Leite Stage-1-Kandidaten durch ein 3D Cross-Encoder-Prisma, heile Lost-in-the-Middle per Edges-First-Sortierung und bleibe unter 75 ms SLA.',
    params: {
      rerankStage: {
        label: 'Stage-2 Reranker',
        options: { 0: 'Aus (Nur Bi-Encoder)', 1: 'Cross-Encoder Joint Attn' },
      },
      candPoolN: { label: 'Stage-1 Kandidaten-Pool (N)' },
      reorderCtx: {
        label: 'Prompt-Anordnung',
        options: { 0: 'Naiv (Lost-in-Middle!)', 1: 'Edges-First + Kompression' },
      },
      topKOut: { label: 'Finale Kontext-Docs (K)' },
    },
    architecture: {
      title: 'Zweistufiges Retrieve-Then-Rerank & Lost-in-the-Middle-Schutz',
      nodes: {
        stage1: { label: 'Stage-1 Pool (N=40)', role: 'Schneller ANN-Recall holt Top-40 Docs' },
        cross: { label: 'Cross-Encoder [Q; D]', role: 'Volle Joint-Attention hebt MRR → 0.94' },
        compress: { label: 'Edges-First + Pruner', role: 'Platziert Top-Docs an Anfang & Ende' },
        prompt: { label: 'Schlanker Prompt (<1K)', role: 'Hohes Signal-Rausch-Verhältnis fürs LLM' },
        eval: { label: '75 ms / 94 % Acc Gate', role: 'Produktive Rerank-Latenz & Güte' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Bi-Encoder kodieren Query und Doc getrennt. Ein Stage-2 Cross-Encoder rechnet volle Joint-Attention über [Query; Doc] für Top-40 Kandidaten und steigert MRR massiv.',
        codeLines: [
          '# Zweistufiges Retrieve-Then-Rerank + Edges-First Prompt-Sortierung',
          'cands = hybrid_retrieve(query, top_n=40)       # Schnelles Stage-1 (~10 ms)',
          'pairs = [(query, d.text) for d in cands]',
          'scores = cross_encoder.predict(pairs)          # Joint [Q; D] Attention!',
          'top_k = sort_by_score(cands, scores)[:5]',
          'prompt_docs = edges_first_reorder(compress(top_k))  # Gegen Lost-in-Middle!',
        ],
        challenge: {
          prompt:
            'Warum ist ein Cross-Encoder deutlich präziser als ein Bi-Encoder, läuft aber immer nur als Stage-2-Reranker auf Top-N statt auf 10M Dokumenten?',
          choices: {
            two_stage: 'Ein Cross-Encoder rechnet volle Token-zu-Token-Attention über [Query; Doc], kann Dokumentvektoren nicht vorab indexieren und läuft nur auf Top-N',
            smaller_vec: 'Cross-Encoder erzeugen zu kleine 2D-Vektoren für HNSW-Indizes',
            exact_only: 'Cross-Encoder vergleichen nur exakte Stichwörter wie BM25',
          },
          successFeedback: 'Genau! Da Q und D in jeder Schicht interagieren, gibt es keine Vorberechnung — daher das Zwei-Stufen-Design!',
          hintFeedback: 'Erhöhe Kandidaten-Pool N auf 200 und sieh Rerank Lat auf 198 ms springen (RERANK TOO SLOW!)!',
        },
      },
      intermediate: {
        summary:
          'Ohne Stage-2-Reranking stagniert Bi-Encoder-MRR bei 0.64! Aktiviere Cross-Encoder Joint Attention auf einem schlanken Pool (30–60) unter 75 ms.',
        codeLines: [
          '# Stage-2 Cross-Encoder Reranking unter 75-ms-Budget ergänzen',
          'from sentence_transformers import CrossEncoder',
          'reranker = CrossEncoder("BAAI/bge-reranker-v2-m3", device="cuda")',
          'scores = reranker.predict([(q, c.text) for c in cands[:40]])',
          'top_docs = [c for _, c in sorted(zip(scores, cands[:40]), reverse=True)][:5]',
          '# MRR@10 steigt von 0.64 -> 0.94 in ~46 ms!',
        ],
        challenge: {
          prompt:
            'Ranking-Präzision heben: Bi-Encoder-only blieb bei MRR = 0.64! Aktiviere Cross-Encoder für MRR@10 >= 0.88 und Rerank Lat <= 75 ms.',
          successFeedback: 'Präzision gesteigert! Stage-2 Cross-Encoder erreichte >= 0.88 MRR sauber unter 75 ms.',
          hintFeedback: 'Aktiviere Cross-Encoder Joint Attn und halte Pool N bei ~30–60.',
        },
      },
      advanced: {
        summary:
          'N = 200 reißt die Latenz (198 ms), und K = 12 rohe Docs lösen Lost-in-the-Middle aus (3.360 Tokens)! Verenge N auf 40–60, K auf 4–6 und nutze Edges-First + Kompression.',
        codeLines: [
          '# Staff Rerank + LongContextReorder + Kontext-Kompression',
          'top_5 = cross_encoder_rerank(query, stage1_cands[:50])[:5]  # ~55 ms',
          'compressed = [extract_relevant_sentences(query, d) for d in top_5]',
          '# Edges-First: [Rang#1, Rang#3, Rang#5, Rang#4, Rang#2]!',
          'ordered = [compressed[0], compressed[2], compressed[4], compressed[3], compressed[1]]',
          '# MRR 0.95 · 55 ms · 750 Prompt-Tokens · 95 % LLM-Antwortgüte!',
        ],
        challenge: {
          prompt:
            'Staff Rerank-SLA: Heile 198 ms Latenz & Lost-in-the-Middle auf RERANK OPTIMAL (MRR >= 0.90, Lat <= 75 ms, Prompt <= 1.000 Tok, Acc >= 92 %)!',
          successFeedback: 'Rerank-Pipeline optimal! Schlanker Pool N + Edges-First erreichten >= 92 % Güte unter 75 ms & 1K Tokens!',
          hintFeedback: 'Halte Cross-Encoder AN, Pool N auf 40–60, Edges-First + Kompression AN und Finale Docs K auf 4–6.',
        },
      },
    },
  },
  'groundedness-rag-failures': {
    title: 'Groundedness & RAG-Fehlermodi',
    summary:
      'Prüfe die 3D-RAG-Triade (Context Recall, Faithfulness, Citation Precision), trenne Retrieval-Misses von Halluzinationen und sichere Aussagen per NLI + Enthaltung.',
    params: {
      abstainGate: {
        label: 'Enthaltungs-Schwelle',
        options: { 0: 'Immer Antworten (Rät!)', 1: 'Min-Score Enthaltungs-Gate' },
      },
      citationVerify: {
        label: 'Aussagen- & Zitat-Audit',
        options: { 0: 'Aus (Ungeprüfte Aussagen!)', 1: 'NLI Entailment + Zitate' },
      },
      freshnessCheck: {
        label: 'Aktualität & Konflikte',
        options: { 0: 'Daten ignorieren (Veraltet!)', 1: 'Aktualitäts- & Konfliktschutz' },
      },
      ctxRecallPct: { label: 'Context Recall (%)' },
    },
    architecture: {
      title: 'Grounded RAG Defense-in-Depth: Enthaltung, Aktualität & NLI-Aussagen-Audit',
      nodes: {
        recall: { label: 'Context-Recall-Audit', role: 'Trennt Retrieval- von Synthesefehlern' },
        abstain: { label: 'Enthaltungs-Gate (τ)', role: 'Lehnt bei Score < τ_min sauber ab' },
        fresh: { label: 'Aktualität & Konflikt', role: 'Verwirft veraltete Policy-Versionen' },
        nli: { label: 'NLI Entailment-Guard', role: 'Prüft jede Aussage gegen [doc_id]' },
        eval: { label: '99 % Treue Antwort', role: 'Zitierte, auditierbare Antwort ohne Raten' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Jeder RAG-Fehler gehört in eine von zwei Kategorien: Retrieval-Misses (Evidenz fehlt) oder Synthese-Halluzinationen (Evidenz war da, aber das LLM ignorierte sie).',
        codeLines: [
          '# Grounded RAG Defense: Enthaltung + Aktualität + NLI-Prüfung',
          'docs = filter_latest_versions(retrieve(query))',
          'if max(d.rerank_score for d in docs) < 0.65:',
          '    return "Keine verifizierte Evidenz im indexierten Korpus."',
          'draft = llm.generate_with_inline_citations(query, docs)',
          'return nli_verify_claims(draft, docs)  # 99 % treu, 97 % Zitat-Präz.!',
        ],
        challenge: {
          prompt:
            'Wenn in der RAG-Triade Context Recall bei 95 % liegt (richtiges Dokument gefunden), aber Faithfulness nur 58 % beträgt — wo liegt der Fehler?',
          choices: {
            synth_halluc: 'Synthese-Halluzination — der Retriever fand die Evidenz, aber der Generator ignorierte oder erfand Fakten über sie hinaus',
            bad_chunk: 'Der Vektorindex hat überhaupt keine Dokumente zurückgegeben',
            bpe_bug: 'Der Tokenizer hat alle Leerzeichen aus dem Prompt gelöscht',
          },
          successFeedback: 'Genau! Die Trennung von Context Recall und Faithfulness zeigt sofort, ob Retrieval oder Generation schuld ist!',
          hintFeedback: 'Setze Context Recall = 90 % bei ausgeschalteter Aussagen-Prüfung und sieh Faithfulness niedrig bleiben!',
        },
      },
      intermediate: {
        summary:
          'Context Recall fiel auf 50 % ohne Enthaltungs-Gate — 47 % blinde Halluzinationen! Hebe Recall (>= 80 %) und aktiviere Enthaltung / NLI-Prüfung für <= 15 % Halluzinationen.',
        codeLines: [
          '# Blinde Halluzinationen stoppen: Enthaltungs-Gate + NLI-Prüfung',
          'if top_score < MIN_CONFIDENCE_TAU:',
          '    return abstain_response(reason="low_retrieval_recall")',
          'claims = decompose_claims(answer)',
          'supported = [c for c in claims if nli_entails(context, c) > 0.8]',
          '# Drückt Halluzinationsrate von 47 % -> < 5 %!',
        ],
        challenge: {
          prompt:
            'Blinde Halluzinationen stoppen: Halluzinationsrate lag bei 47 %! Erreiche Faithfulness >= 85 % und Halluc Rate <= 15 %.',
          successFeedback: 'Halluzinationen eingedämmt! Enthaltung + NLI-Prüfung hoben Faithfulness über 85 %.',
          hintFeedback: 'Hebe Context Recall >= 80 %, aktiviere Enthaltungs-Gate und NLI Entailment + Zitate.',
        },
      },
      advanced: {
        summary:
          'Enterprise-RAG verlangt dreifache Absicherung: Enthaltungs-Gate, NLI Entailment + Zitate UND Aktualitäts-/Konfliktschutz für 99 % Faithfulness.',
        codeLines: [
          '# Staff Zero-Hallucination RAG-Triaden-Audit',
          'fresh_ctx = resolve_policy_conflicts(retrieved, prefer="newest")',
          'assert max_score(fresh_ctx) >= TAU_ABSTAIN',
          'answer = generate_cited_answer(query, fresh_ctx)',
          'audit = run_nli_entailment_guard(answer, fresh_ctx)',
          'assert audit.faithfulness >= 0.95 and audit.citation_prec >= 0.95',
        ],
        challenge: {
          prompt:
            'Staff Enterprise Groundedness: Schließe alle drei Fehlermodi zu GROUNDED OPTIMAL (Faithfulness >= 95 %, Cite Prec >= 95 %, Halluc <= 5 %)!',
          successFeedback: 'Enterprise-RAG abgesichert! Enthaltung + Aktualität + NLI erreichten 99 % Treue & 97 % Zitat-Präzision.',
          hintFeedback: 'Behalte Context Recall >= 80 % und aktiviere Enthaltung, NLI + Zitate UND Aktualitäts- & Konfliktschutz.',
        },
      },
    },
  },
};
