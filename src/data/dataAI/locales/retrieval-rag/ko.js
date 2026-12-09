export default {
  'hybrid-rag-pipeline': {
    title: '하이브리드 검색 & RAG 파이프라인',
    summary:
      '밀집 HNSW 벡터 검색과 희소 BM25를 RRF로 융합하고 Cross-Encoder 리랭킹을 전환하며 Recall@k, 지연 시간, 토큰 예산을 3D로 최적화합니다.',
    params: {
      alpha: { label: '밀집 가중치 (α)' },
      rrfK: { label: 'RRF 상수 (k)' },
      topK: { label: '컨텍스트 Top-K' },
      efSearch: { label: 'HNSW efSearch' },
      rerankOn: {
        label: 'Cross-Encoder 리랭크',
        options: { 1: '활성화', 0: '비활성화' },
      },
    },
    architecture: {
      title: '프로덕션 하이브리드 RAG 서빙 아키텍처',
      nodes: {
        encoder: { label: '듀얼 쿼리 인코더', role: '밀집 임베딩 + 어휘 분석기' },
        dense: { label: 'HNSW 벡터 인덱스', role: '의미 기반 ANN 그래프 탐색' },
        sparse: { label: 'BM25 역인덱스', role: '정확한 오류 코드 및 엔티티 매칭' },
        fusion: { label: 'Reciprocal Rank Fusion', role: '스케일 무관 순위 병합 α/(k+r)' },
        rerank: { label: 'Cross-Encoder 리랭커', role: '질의-문서 결합 주의 정밀 재정렬' },
        llm: { label: '근거 기반 생성 LLM', role: '토큰 한도 내 출처 인용 답변' },
      },
    },
    tiers: {
      basic: {
        summary:
          '밀집 벡터는 의역된 의미를 포착하고 BM25는 정확한 오류 코드와 ID를 찾습니다. RRF는 점수 정규화 없이 두 순위 목록을 결합합니다.',
        codeLines: [
          '# Reciprocal Rank Fusion 기반 밀집 + BM25 하이브리드 검색',
          'q_vec, q_terms = embed(query), tokenize_bm25(query)',
          'dense_hits = hnsw_index.search(q_vec, ef=ef_search)',
          'sparse_hits = bm25_index.search(q_terms)',
          'rrf[d] = alpha/(k + r_dense[d]) + (1-alpha)/(k + r_bm25[d])',
          'ranked = cross_encoder.rerank(query, top_n(rrf)) if rerank else top_k(rrf)',
          'answer = llm.generate(query, context=ranked[:top_k])',
        ],
        challenge: {
          prompt:
            '사용자가 정확한 코드 "EXACT_ERR_429"를 검색할 때 순수 밀집 검색(α = 1.0)이 하이브리드 RRF보다 낮은 순위를 주는 이유는?',
          choices: {
            lexical: '밀집 임베딩은 희귀 리터럴 ID를 희석하지만 BM25는 정확한 토큰 일치에 높은 IDF를 부여하기 때문',
            tokens: '밀집 임베딩은 최대 100개 문서만 저장할 수 있기 때문',
            causal: '인과 마스크가 쿼리 내 숫자를 가리기 때문',
          },
          successFeedback:
            '정답입니다! BM25의 어휘 정밀도와 밀집 검색의 의미 재현율을 결합해 희귀 ID 누락 문제를 해결합니다.',
          hintFeedback:
            '리랭크를 끄고 α를 1.0과 0.50으로 비교하며 D2(EXACT_ERR_429)의 순위 변화를 확인해 보세요.',
        },
      },
      intermediate: {
        summary:
          '2단계 검색은 빠른 고재현율 융합(HNSW + BM25 + RRF) 뒤에 Cross-Encoder의 결합 어텐션으로 정밀도를 높입니다.',
        codeLines: [
          '# 2단계 검색: 고재현율 RRF 융합 + 고정밀 Cross-Encoder 리랭크',
          'q_vec, q_terms = dual_encode(query)',
          'dense_ranks = rank_map(hnsw.query(q_vec, ef_search=ef_search))',
          'sparse_ranks = rank_map(bm25.query(q_terms))',
          'fused = rrf_merge(dense_ranks, sparse_ranks, alpha=alpha, k=rrf_k)',
          'top_docs = rerank_cross_encoder(query, fused[:8]) if rerank_on else fused',
          'return build_cited_prompt(query, top_docs[:top_k])',
        ],
        challenge: {
          prompt:
            '파이프라인 수정: 리랭크 없는 밀집 검색이 정확 일치 문서를 놓쳤습니다! α, efSearch, 리랭크를 조정해 Recall@4 = 100% 및 Prec@4 = 100%를 달성하세요.',
          successFeedback:
            '완벽한 100% Recall@4 및 Precision@4! 하이브리드 융합과 Cross-Encoder로 오답 문서를 모두 제거했습니다.',
          hintFeedback:
            'Top-K = 4 유지, α를 0.45~0.65, efSearch >= 48로 올리고 Cross-Encoder 리랭크를 켜세요.',
        },
      },
      advanced: {
        summary:
          '프로덕션 RAG는 Recall@k, Precision@k, p95 지연 시간(efSearch + 리랭크), 컨텍스트 토큰 예산 간의 파레토 최적화 문제입니다.',
        codeLines: [
          '# 지연 시간 및 토큰 예산 제약 하이브리드 RAG 라우터',
          'q_vec, q_terms = encode_with_cache(query)',
          'dense = hnsw.search(q_vec, ef_search=ef_search)   # O(ef * log N)',
          'sparse = bm25.search(q_terms, top_n=24)',
          'fused = rrf(dense, sparse, alpha=alpha, k=rrf_k)',
          'reranked = cross_encoder.batch_score(query, fused) if rerank_on else fused',
          'assert total_tokens(reranked[:top_k]) <= 900 and latency_ms <= 95',
        ],
        challenge: {
          prompt:
            '프로덕션 SLA 챌린지: Recall@K = 100%, Prec@K = 100%, Context Toks <= 860, Est. Latency <= 85 ms를 동시에 달성하세요!',
          successFeedback:
            '프로덕션 SLA 달성! 균형 잡힌 α, efSearch(48–64), Top-K=4, 리랭킹으로 85 ms 이하 100% 정확도를 달성했습니다.',
          hintFeedback:
            'Top-K = 4, 리랭크 ON, α ≈ 0.5, efSearch를 48~64 범위로 유지해 지연 시간을 85 ms 이하로 맞추세요.',
        },
      },
    },
  },
  'chunking-strategies': {
    title: '청킹 전략과 슬라이딩 오버랩',
    summary:
      '3D 문서 리본을 자식 청크와 상위 부모 문서 프레임으로 분할하고 1,024-토큰 임베딩 희석과 컨텍스트 헤더 주입 효과를 확인합니다.',
    params: {
      strategy: {
        label: '청킹 전략',
        options: { 0: '고정 문자 (문장 절단!)', 1: '재귀 Markdown/코드', 2: '계층형 Parent-Doc' },
      },
      chunkSize: { label: '자식 청크 크기 (tok)' },
      overlapPct: { label: '슬라이딩 오버랩 (%)' },
      headerInject: {
        label: '컨텍스트 헤더',
        options: { 0: '원본 청크 (헤더 없음)', 1: '브레드크럼 + 문맥 헤더' },
      },
    },
    architecture: {
      title: 'Small-to-Big Parent-Document 청킹 및 Contextual Retrieval',
      nodes: {
        parse: { label: 'AST / Markdown 파서', role: '제목·표·코드 블록 경계를 온전히 보존' },
        split: { label: '자식 분할기 (256–512)', role: '10–20% 오버랩으로 경계 문맥 연결' },
        header: { label: '문맥 헤더 주입', role: '각 청크 앞에 문서명·섹션 경로 부착' },
        parent: { label: 'Parent-Doc 저장소', role: '선명한 자식으로 검색 → 부모 섹션 반환' },
        eval: { label: '98% 재현율 관문', role: '문장 절단 0%와 선명한 검색 벡터' },
      },
    },
    tiers: {
      basic: {
        summary:
          'RAG 품질은 임베딩 전부터 결정됩니다. 고정 문자 분할은 문장과 표를 자르고, 과도한 청크는 벡터를 희석합니다. 구조 분할 + 오버랩이 둘 다 해결합니다.',
        codeLines: [
          '# Parent-Document (Small-to-Big) + 컨텍스트 헤더 청킹',
          'for parent in split_markdown_sections(doc, max_tokens=1500):',
          '    for child in recursive_split(parent, size=256, overlap=40):',
          '        ctx = f"[{doc.title} > {parent.heading}]\\n{child.text}"',
          '        vector_db.upsert(id=child.id, vec=embed(ctx), parent_id=parent.id)',
          '# 선명한 256-tok 자식으로 검색 -> 풍부한 부모 섹션을 LLM에 전달!',
        ],
        challenge: {
          prompt:
            'Parent-Document(Small-to-Big) 청킹이 1,024-토큰 대형 블록을 바로 단일 임베딩에 넣는 방식보다 뛰어난 이유는 무엇인가요?',
          choices: {
            small_to_big: '128–256 토큰의 작은 자식 청크가 선명한 의미 초점으로 검색 정밀도를 높이고, 부모 섹션 반환으로 LLM 문맥을 온전히 유지하기 때문이다',
            less_ram: 'Parent-Document 청킹은 원본 문서 텍스트를 저장소에서 삭제하기 때문이다',
            no_vectors: 'Parent-Document 청킹은 임베딩 계산 자체를 완전히 생략하기 때문이다',
          },
          successFeedback: '정답! 검색 단위와 생성 문맥 단위를 분리해 정밀도 대 문맥량 딜레마를 해결합니다!',
          hintFeedback: '고정 문자 1,024(EMBED DILUTION!)와 계층형 Parent-Doc(256–512)를 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          '오버랩 0%의 고정 1,024 분할은 경계의 68%를 끊고 Recall@5를 37%로 떨어뜨립니다! 구조 인식 청킹 + 오버랩 + 헤더로 전환하세요.',
        codeLines: [
          '# 고정 분할 희석 해결: 재귀 분할기 + 오버랩 + 문맥 헤더',
          'splitter = RecursiveCharacterTextSplitter(',
          '    separators=["\\n## ", "\\n\\n", "\\n", ". "],',
          '    chunk_size=384, chunk_overlap=60  # ~15% 오버랩!',
          ')',
          'chunks = [f"{doc_title}: {c}" for c in splitter.split_text(body)]',
        ],
        challenge: {
          prompt:
            '청크 희석 해결: 고정 1,024가 68% 절단과 37% 재현율로 하락! Mid-Cuts <= 10%, Recall@5 >= 85%를 달성하세요.',
          successFeedback: '깔끔한 경계와 선명한 벡터! 구조 분할 + 오버랩 + 헤더로 Recall@5 85%를 넘겼습니다.',
          hintFeedback: '재귀 또는 Parent-Doc 선택, 크기 <= 512, 오버랩 10–20%, 문맥 헤더 ON으로 맞추세요.',
        },
      },
      advanced: {
        summary:
          '프로덕션 Contextual Retrieval은 계층형 Parent-Doc(0% 절단), 256–512 자식 청크, 10–20% 오버랩, 브레드크럼 헤더로 98% Recall@5를 달성합니다.',
        codeLines: [
          '# Staff Contextual Parent-Document 파이프라인 (Anthropic 스타일)',
          'child_chunks = hierarchical_split(doc, child_tok=256, overlap_pct=15)',
          'enriched = [prepend_context_header(c, doc.summary) for c in child_chunks]',
          'hits = index.search(embed(query), top_k=5)',
          'parents = doc_store.mget([h.parent_id for h in hits])',
          '# 문장 절단 0% · Recall@5 98% · 완전한 섹션 문맥!',
        ],
        challenge: {
          prompt:
            'Staff Contextual Retrieval: 고정 1,024를 CONTEXTUAL OPTIMAL (Mid-Cuts 0%, Recall@5 >= 95%, 오버랩 10–20%)로 업그레이드하세요!',
          successFeedback: 'Contextual Retrieval 최적! Parent-Doc + 문맥 헤더 + 오버랩으로 절단 0%·Recall@5 98%를 달성했습니다.',
          hintFeedback: '계층형 Parent-Doc, 크기 <= 512, 오버랩 10–20%, 브레드크럼 + 문맥 헤더 ON을 선택하세요.',
        },
      },
    },
  },
  'dense-vs-sparse-retrieval': {
    title: '밀집 Bi-Encoder 대 BM25/SPLADE',
    summary:
      '3D 밀집 임베딩 초구면과 희소 BM25 역색인 IDF 타워를 대조해 밀집이 ERR_429를 놓치는 이유와 하이브리드 + L2 코사인의 결합을 탐구합니다.',
    params: {
      retrieverMode: {
        label: '검색기 아키텍처',
        options: { 0: 'BM25 어휘 검색 전용', 1: '밀집 Bi-Encoder 전용', 2: '학습 희소 (SPLADE)', 3: '하이브리드 Dense + BM25' },
      },
      queryProfile: {
        label: '쿼리 워크로드',
        options: { 0: '개념 / 의역 질의', 1: '정확한 오류 코드 / SKU', 2: '엔터프라이즈 혼합 질의' },
      },
      bm25K1: { label: 'BM25 TF 포화 (k₁)' },
      normCosine: {
        label: '벡터 정규화',
        options: { 0: '원시 비정규화 내적', 1: 'L2 정규화 코사인' },
      },
    },
    architecture: {
      title: '이중 공간 검색: L2 밀집 초구면 + BM25/SPLADE 역색인',
      nodes: {
        encode: { label: '이중 쿼리 인코더', role: 'ℝ^1536 벡터와 어휘 토큰을 동시 생성' },
        dense: { label: '밀집 L2 초구면', role: '의역과 개념적 의도를 부드럽게 포착' },
        sparse: { label: 'BM25 / SPLADE 색인', role: 'SKU·오류 코드에 정확한 IDF 가중치 부여' },
        fuse: { label: '역순위 융합 RRF', role: '스케일 편향 없이 양쪽 순위를 통합' },
        eval: { label: '0.96 NDCG@10 관문', role: '개념 검색과 정확 일치 모두 최고 성능' },
      },
    },
    tiers: {
      basic: {
        summary:
          '밀집 Bi-Encoder는 개념 의역에 강하고 BM25/IDF는 정확한 코드(ERR_429, SKU)를 지배합니다. 하이브리드나 SPLADE가 두 공간을 통합합니다.',
        codeLines: [
          '# 이중 공간 검색: L2 코사인 Dense + BM25 어휘 색인',
          'q_vec = F.normalize(bi_encoder.encode(query), p=2, dim=-1)',
          'dense_hits = vec_index.search(q_vec, top_k=20)    # 개념 재현율',
          'sparse_hits = bm25_index.search(query, k1=1.2)    # ERR_429 정확 일치',
          'fused = reciprocal_rank_fusion(dense_hits, sparse_hits, k=60)',
          '# 동의어와 희귀 정확 식별자를 동시에 포착!',
        ],
        challenge: {
          prompt:
            '순수 밀집 Bi-Encoder가 정확한 오류 코드, 부품 번호, 약어(예: ERR_429_QUOTA)가 포함된 기업 질의에서 자주 실패하는 이유는 무엇인가요?',
          choices: {
            lexical_gap: '밀집 벡터는 의미를 매끄러운 근방으로 압축해 분포 외 정확한 어휘 일치를 잃기 쉽지만 BM25/IDF는 이를 손쉽게 찾아내기 때문이다',
            too_long: 'Bi-Encoder는 10글자가 넘는 문자열을 구조적으로 인코딩할 수 없기 때문이다',
            no_gpu: '밀집 임베딩은 CPU에서만 동작하며 대문자를 무시하기 때문이다',
          },
          successFeedback: '정답! 밀집 임베딩은 희귀 식별자를 뭉개기 때문에 엔터프라이즈 검색에 BM25/SPLADE가 필수입니다!',
          hintFeedback: '정확한 오류 코드 / SKU에서 밀집 전용을 선택해 Exact SKU가 44%로 급락하는 걸 확인하세요!',
        },
      },
      intermediate: {
        summary:
          '정확한 SKU 질의에서 밀집 전용은 44%로 추락합니다! 어휘 매칭(BM25, SPLADE 또는 하이브리드)과 L2 코사인 정규화를 적용하세요.',
        codeLines: [
          '# Exact SKU 누락 해결: BM25 / SPLADE와 L2 밀집 결합',
          'def bm25_tf(tf, dl, avgdl, k1=1.2, b=0.75):',
          '    return (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * dl / avgdl))',
          '# 희귀 코드 ERR_429가 높은 IDF 점수로 1위에 등극!',
          'cos_sim = np.dot(q_norm, d_norm)  # L2 코사인으로 노름 편향 제거',
          '# Exact SKU 재현율이 44% -> 96%+로 도약!',
        ],
        challenge: {
          prompt:
            'Exact SKU 누락 해결: 정확한 SKU에서 밀집 전용이 44%! Exact SKU >= 90%, NDCG@10 >= 0.88을 달성하세요.',
          successFeedback: '정확 일치 복구! 어휘 IDF / 하이브리드 검색이 SKU 재현율을 90% 이상으로 끌어올렸습니다.',
          hintFeedback: '정확한 오류 코드 / SKU를 유지하고 BM25, SPLADE 또는 하이브리드 + L2 코사인을 선택하세요.',
        },
      },
      advanced: {
        summary:
          '엔터프라이즈 혼합 질의는 개념 의역과 정확한 SKU를 모두 요구합니다. BM25 전용 + 원시 내적을 하이브리드 Dense + BM25 + L2 코사인으로 개선하세요.',
        codeLines: [
          '# Staff 엔터프라이즈 이중 검색: 하이브리드 Dense (L2) + BM25 (k1=1.2)',
          'q_dense = F.normalize(embed_model(q), dim=-1)  # 단위 초구면',
          'r_dense = hnsw.search(q_dense, k=50)',
          'r_bm25 = opensearch.bm25(q, k1=1.2, b=0.75, k=50)',
          'ranked = rrf_merge(r_dense, r_bm25, k=60)',
          '# 엔터프라이즈 혼합: 개념 96% · SKU 97% · NDCG@10 0.96!',
        ],
        challenge: {
          prompt:
            'Staff 혼합 엔터프라이즈 검색: 혼합 질의를 유지하며 HYBRID OPTIMAL (L2 코사인, Exact SKU >= 95%, NDCG@10 >= 0.93)을 달성하세요!',
          successFeedback: '엔터프라이즈 검색 정복! 하이브리드 Dense (L2) + BM25로 개념 96%·SKU 97%·NDCG 0.96을 달성했습니다.',
          hintFeedback: '엔터프라이즈 혼합 질의 유지, 하이브리드 Dense + BM25, L2 정규화 코사인, k₁ ≈ 1.2를 선택하세요.',
        },
      },
    },
  },
  'hnsw-ivf-vector-indexes': {
    title: 'HNSW 및 IVF-PQ 벡터 인덱스',
    summary:
      '3D 다층 HNSW 스킵 리스트 그래프 대 IVF 보로노이 분할을 탐색하고 efSearch 지연/재현율 균형과 SQ8 5,000만 벡터 128 GB 수용을 학습합니다.',
    params: {
      indexType: {
        label: 'ANN 인덱스 계열',
        options: { 0: 'Flat 전수 탐색 (O(N))', 1: 'IVF (보로노이 셀)', 2: 'HNSW 다층 그래프' },
      },
      efOrNprobe: { label: '빔 폭 efSearch / nprobe' },
      quantType: {
        label: '벡터 양자화',
        options: { 0: 'FP32 원본 (4B/차원)', 1: 'SQ8 스칼라 양자화 (4배)', 2: 'PQ8×8 부분공간 (64배)' },
      },
      corpusM: { label: '코퍼스 규모 (백만 건)' },
    },
    architecture: {
      title: 'HNSW 다층 스킵 리스트 그래프 및 SQ8 스칼라 양자화 벡터 엔진',
      nodes: {
        quant: { label: 'SQ8 양자화 (1B)', role: '5,000만×1536d를 4배 압축해 95 GB 미만 수용' },
        coarse: { label: 'HNSW 계층 2 → 1', role: '희소 상위층에서 O(log N) 장거리 도약' },
        fine: { label: '계층 0 빔 (ef=64)', role: '국소 근접 이웃 그래프를 정밀 탐색' },
        pareto: { label: '재현율 / 지연 SLA', role: 'p95 ~15 ms에 95% Recall@10 달성' },
        eval: { label: '128 GB ANN 관문', role: '5,000만 문서 대상 25 ms 미만 검색' },
      },
    },
    tiers: {
      basic: {
        summary:
          '전수 탐색은 O(N) 선형 스캔이 필요합니다. HNSW는 계층형 근접 그래프 스킵 리스트로 O(log N)(<20 ms) 검색을 이루며 SQ8이 RAM을 4배 줄입니다.',
        codeLines: [
          '# HNSW + SQ8 스칼라 양자화 (Qdrant / pgvector / FAISS)',
          'import faiss',
          'index = faiss.IndexHNSWSQ(1536, faiss.ScalarQuantizer.QT_8bit, 16)',
          'index.hnsw.efConstruction = 200',
          'index.hnsw.efSearch = 64  # Recall@10 (~95%) 대 지연 (~15 ms) 튜닝',
          'D, I = index.search(q_vec, k=10)',
        ],
        challenge: {
          prompt:
            'HNSW(계층형 탐색 가능 작은 세상) 인덱스가 5,000만 벡터 중 Top-K 최근접 이웃을 ~15 ms 만에 찾는 원리는 무엇인가요?',
          choices: {
            skip_layers: '3D 스킵 리스트 형태의 계층 근접 그래프에서 희소 상위층으로 장거리 도약 후 0층의 밀집 이웃을 정밀 탐색하기 때문이다',
            sort_all: '매 질의마다 5,000만 개 벡터 전체를 처음부터 순차 정렬하기 때문이다',
            hash_exact: '모든 임베딩을 정확 일치 MD5 해시 키로 변환하기 때문이다',
          },
          successFeedback: '정답! 계층 고속 도약 층이 O(N) 선형 스캔을 O(log N) 탐색으로 단축합니다!',
          hintFeedback: 'Flat 전수 탐색(285+ ms)과 HNSW 다층 그래프(<20 ms)를 번갈아 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          'Flat 전수 탐색은 1,000만 벡터에서 285 ms가 걸립니다! HNSW(또는 튜닝된 IVF)로 전환해 Recall@10 >= 92%를 유지하며 25 ms 이하로 낮추세요.',
        codeLines: [
          '# O(N) Flat 스캔을 HNSW 그래프 인덱스로 교체 (25 ms 미만 SLA)',
          'index = faiss.IndexHNSWFlat(1536, 32)',
          'index.hnsw.efSearch = 48  # 고속 빔 탐색으로 Recall@10 94%+',
          'D, I = index.search(queries, k=10)',
          '# 1,000만 벡터: 285 ms -> ~11 ms (25배 고속!) 128 GB RAM 내',
          'assert latency_ms <= 25 and recall_at_10 >= 92',
        ],
        challenge: {
          prompt:
            'O(N) 스캔 장벽 돌파: Flat이 1,000만에서 285 ms! Corpus >= 10M 유지, p95 Lat <= 25 ms, Recall@10 >= 92%, RAM <= 128 GB를 달성하세요.',
          successFeedback: '25 ms 미만 ANN 달성! HNSW가 285 ms를 ~12 ms로 단축하고 >= 92% 재현율을 지켰습니다.',
          hintFeedback: 'Corpus >= 10M 유지, HNSW 다층 그래프 선택, efSearch를 40–64로 맞추세요.',
        },
      },
      advanced: {
        summary:
          '128 GB 노드의 5,000만×1536d에서 FP32는 OOM(323 GB)이고 PQ8×8은 재현율이 85% 미만으로 떨어집니다. HNSW + SQ8 + efSearch 56–84를 조합하세요!',
        codeLines: [
          '# Staff 128 GB 노드 5,000만 인덱스: HNSW + SQ8 (92.8 GB RAM)',
          'index = faiss.IndexHNSWSQ(1536, faiss.ScalarQuantizer.QT_8bit, 16)',
          'index.train(sample_vectors); index.add(corpus_50m)',
          'index.hnsw.efSearch = 64  # p95 ~15.6 ms · Recall@10 95%!',
          '# PQ 왜곡 없이 92.8 GB <= 128 GB 수용 (FP32 323 GB OOM 회피)!',
          'assert ram_gb <= 128 and recall_at_10 >= 94 and latency_ms <= 25',
        ],
        challenge: {
          prompt:
            'Staff 5,000만 벡터 인덱스: Corpus = 50M에서 HNSW-SQ8 OPTIMAL (RAM <= 128 GB, Recall@10 >= 94%, p95 Lat <= 25 ms)을 달성하세요!',
          successFeedback: '5,000만 ANN 정복! HNSW + SQ8가 92.8 GB·~15.6 ms에 95% Recall@10을 기록했습니다!',
          hintFeedback: 'Corpus = 50M 유지, HNSW 다층 그래프, SQ8 스칼라 양자화, efSearch 56–84를 선택하세요.',
        },
      },
    },
  },
  'cross-encoder-reranking': {
    title: 'Cross-Encoder 리랭킹과 문맥 압축',
    summary:
      '1단계 후보를 3D Cross-Encoder 결합 어텐션 프리즘으로 통과시키고 Edges-First 정렬로 Lost-in-the-Middle을 치유하며 75 ms SLA를 지킵니다.',
    params: {
      rerankStage: {
        label: '2단계 리랭커',
        options: { 0: '끄기 (Bi-Encoder 전용)', 1: 'Cross-Encoder 결합 어텐션' },
      },
      candPoolN: { label: '1단계 후보 풀 (N)' },
      reorderCtx: {
        label: '프롬프트 조립',
        options: { 0: '단순 순서 (중간 망각!)', 1: 'Edges-First + 문맥 압축' },
      },
      topKOut: { label: '최종 문맥 문서 수 (K)' },
    },
    architecture: {
      title: '2단계 Retrieve-Then-Rerank 파이프라인 및 Lost-in-the-Middle 방어',
      nodes: {
        stage1: { label: '1단계 풀 (N=40)', role: '고속 ANN 검색으로 상위 40개 확보' },
        cross: { label: 'Cross-Encoder [Q; D]', role: '완전 결합 어텐션으로 MRR → 0.94' },
        compress: { label: 'Edges-First + 압축', role: '핵심 문서를 프롬프트 시작과 끝에 배치' },
        prompt: { label: '압축 프롬프트 (<1K)', role: '고신호대잡음비 LLM 문맥 구성' },
        eval: { label: '75 ms / 94% 정확도 관문', role: '프로덕션 리랭크 지연 및 품질 보장' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Bi-Encoder는 쿼리와 문서를 따로 인코딩합니다. 2단계 Cross-Encoder는 상위 40개 후보에 [Query; Doc] 결합 어텐션을 적용해 MRR을 극대화합니다.',
        codeLines: [
          '# 2단계 Retrieve-Then-Rerank + Edges-First 프롬프트 정렬',
          'cands = hybrid_retrieve(query, top_n=40)       # 고속 1단계 (~10 ms)',
          'pairs = [(query, d.text) for d in cands]',
          'scores = cross_encoder.predict(pairs)          # 결합 [Q; D] 어텐션!',
          'top_k = sort_by_score(cands, scores)[:5]',
          'prompt_docs = edges_first_reorder(compress(top_k))  # 중간 망각 방지!',
        ],
        challenge: {
          prompt:
            'Cross-Encoder가 Bi-Encoder보다 훨씬 정확한데도 1,000만 문서 전체가 아니라 항상 상위 N개 후보에 대한 2단계 리랭커로 쓰이는 이유는?',
          choices: {
            two_stage: '[Query; Doc] 간 토큰 단위 결합 셀프 어텐션을 수행해 문서 벡터를 사전 색인할 수 없으므로 상위 N개에만 온라인 실행하기 때문이다',
            smaller_vec: 'Cross-Encoder는 HNSW에 저장할 수 없는 초소형 2D 벡터만 출력하기 때문이다',
            exact_only: 'Cross-Encoder는 BM25처럼 정확한 키워드만 일치시키기 때문이다',
          },
          successFeedback: '정답! Q와 D가 모든 층에서 상호작용하므로 사전 계산이 불가능해 2단계 퍼널이 표준입니다!',
          hintFeedback: '후보 풀 N을 200으로 올려 Rerank Lat가 198 ms(RERANK TOO SLOW!)로 치솟는 걸 확인하세요!',
        },
      },
      intermediate: {
        summary:
          '2단계 리랭킹 없이는 Bi-Encoder MRR이 0.64에 갇힙니다! 적정 풀(30–60)에서 Cross-Encoder를 켜 75 ms 이하로 정밀도를 높이세요.',
        codeLines: [
          '# 75 ms 예산 내 2단계 Cross-Encoder 리랭킹 추가',
          'from sentence_transformers import CrossEncoder',
          'reranker = CrossEncoder("BAAI/bge-reranker-v2-m3", device="cuda")',
          'scores = reranker.predict([(q, c.text) for c in cands[:40]])',
          'top_docs = [c for _, c in sorted(zip(scores, cands[:40]), reverse=True)][:5]',
          '# ~46 ms 만에 MRR@10이 0.64 -> 0.94로 급상승!',
        ],
        challenge: {
          prompt:
            '순위 정밀도 향상: Bi-Encoder 전용이 MRR = 0.64에서 정체! Cross-Encoder로 MRR@10 >= 0.88, Lat <= 75 ms를 달성하세요.',
          successFeedback: '정밀도 대폭 향상! 2단계 Cross-Encoder가 75 ms 내 0.88+ MRR을 달성했습니다.',
          hintFeedback: 'Cross-Encoder 결합 어텐션을 켜고 후보 풀 N을 30–60으로 맞추세요.',
        },
      },
      advanced: {
        summary:
          'N = 200은 198 ms로 지연을 초과하고 K = 12 원본 투입은 중간 망각(3,360 tok)을 부릅니다! N = 40–60, K = 4–6, Edges-First + 압축으로 최적화하세요.',
        codeLines: [
          '# Staff 리랭크 + LongContextReorder + 문맥 압축',
          'top_5 = cross_encoder_rerank(query, stage1_cands[:50])[:5]  # ~55 ms',
          'compressed = [extract_relevant_sentences(query, d) for d in top_5]',
          '# Edges-First: [1위, 3위, 5위, 4위, 2위]로 양 끝단에 핵심 배치!',
          'ordered = [compressed[0], compressed[2], compressed[4], compressed[3], compressed[1]]',
          '# MRR 0.95 · 55 ms · 750 토큰 · 95% LLM 답변 정확도!',
        ],
        challenge: {
          prompt:
            'Staff 리랭크 SLA: 198 ms 지연과 중간 망각을 치유해 RERANK OPTIMAL (MRR >= 0.90, Lat <= 75 ms, Prompt <= 1,000 tok, Acc >= 92%)을 달성하세요!',
          successFeedback: '리랭크 파이프라인 최적! 균형 풀 N + Edges-First 압축으로 75 ms·1K 토큰 내 92%+ 정확도를 달성했습니다!',
          hintFeedback: 'Cross-Encoder ON, 풀 N 40–60, Edges-First + 압축 ON, 최종 문서 수 K 4–6으로 설정하세요.',
        },
      },
    },
  },
  'groundedness-rag-failures': {
    title: '근거성 (Groundedness)과 RAG 장애 모드',
    summary:
      '3D RAG 트라이어드(문맥 재현율·충실도·인용 정밀도)를 감사해 검색 누락과 생성 환각을 분리하고 NLI 검증 + 기권 게이트로 방어합니다.',
    params: {
      abstainGate: {
        label: '기권 점수 임계치',
        options: { 0: '항상 답변 (추측 환각!)', 1: '최소 점수 기권 게이트' },
      },
      citationVerify: {
        label: '주장 및 인용 감사',
        options: { 0: '끄기 (미검증 주장!)', 1: 'NLI 함의 검증 + 인라인 인용' },
      },
      freshnessCheck: {
        label: '최신성 및 충돌 관리',
        options: { 0: '날짜 무시 (구버전 문서!)', 1: '최신 우선 + 충돌 가드' },
      },
      ctxRecallPct: { label: '문맥 재현율 (%)' },
    },
    architecture: {
      title: '심층 방어형 Grounded RAG: 기권 게이트, 최신성 가드 및 NLI 감사',
      nodes: {
        recall: { label: '문맥 재현율 감사', role: '검색 실패와 생성 환각을 명확히 분리' },
        abstain: { label: '기권 게이트 (τ)', role: '검색 점수 < τ_min이면 안전하게 답변 거절' },
        fresh: { label: '최신성·충돌 가드', role: '폐기된 구버전 정책 문서를 합성 전 제거' },
        nli: { label: 'NLI 함의 가드', role: '모든 주장을 [doc_id] 근거 스팬과 대조' },
        eval: { label: '99% 충실 출력', role: '인용·감사 가능하고 추측 없는 기업 답변' },
      },
    },
    tiers: {
      basic: {
        summary:
          '모든 RAG 오류는 두 갈래입니다: 검색 누락(근거를 못 찾음) 또는 합성 환각(근거는 찾았지만 LLM이 무시하거나 과장함).',
        codeLines: [
          '# 근거성 RAG 방어: 기권 + 최신성 필터 + NLI 주장 검증',
          'docs = filter_latest_versions(retrieve(query))',
          'if max(d.rerank_score for d in docs) < 0.65:',
          '    return "색인된 코퍼스에 검증 가능한 근거가 부족합니다."',
          'draft = llm.generate_with_inline_citations(query, docs)',
          'return nli_verify_claims(draft, docs)  # 99% 충실 · 97% 인용 정밀!',
        ],
        challenge: {
          prompt:
            'RAG 트라이어드 진단에서 문맥 재현율은 95%(정답 문서 검색 성공)인데 충실도(Faithfulness)가 58%뿐이라면 어디서 실패한 것인가요?',
          choices: {
            synth_halluc: '합성 환각 — 검색기는 근거를 가져왔으나 생성기가 NLI 검증 없이 근거를 무시하거나 근거 밖 내용을 지어낸 경우',
            bad_chunk: '벡터 인덱스가 문서를 단 한 건도 반환하지 못한 상태이다',
            bpe_bug: '토크나이저가 프롬프트의 모든 공백을 지워 버렸기 때문이다',
          },
          successFeedback: '정답! 문맥 재현율과 충실도를 분리하면 검색을 고칠지 생성을 고칠지 즉시 진단할 수 있습니다!',
          hintFeedback: '문맥 재현율 90%에서 주장 감사를 OFF로 두고 충실도가 낮게 머무는 걸 확인하세요!',
        },
      },
      intermediate: {
        summary:
          '문맥 재현율 50%에 기권 게이트가 꺼져 47%의 맹목 환각이 발생합니다! 재현율(>= 80%)과 기권 / NLI 검증으로 환각률 <= 15%를 달성하세요.',
        codeLines: [
          '# 맹목 환각 차단: 기권 게이트 + NLI 주장 검증',
          'if top_score < MIN_CONFIDENCE_TAU:',
          '    return abstain_response(reason="low_retrieval_recall")',
          'claims = decompose_claims(answer)',
          'supported = [c for c in claims if nli_entails(context, c) > 0.8]',
          '# 환각률을 47% -> 5% 미만으로 억제!',
        ],
        challenge: {
          prompt:
            '맹목 환각 차단: 환각률이 47%에 도달! Faithfulness >= 85%, Halluc Rate <= 15%를 달성하세요.',
          successFeedback: '환각 제압 완료! 기권 게이트 + NLI 검증으로 충실도를 85% 이상으로 올렸습니다.',
          hintFeedback: '문맥 재현율 >= 80%로 높이고 기권 게이트와 NLI 함의 검증 + 인용을 켜세요.',
        },
      },
      advanced: {
        summary:
          '엔터프라이즈 RAG는 3중 방어가 필수입니다. 기권 게이트, NLI 함의 + 인용, 최신 우선 + 충돌 가드를 모두 켜 충실도 99%를 완성하세요.',
        codeLines: [
          '# Staff 제로 환각 RAG 트라이어드 감사',
          'fresh_ctx = resolve_policy_conflicts(retrieved, prefer="newest")',
          'assert max_score(fresh_ctx) >= TAU_ABSTAIN',
          'answer = generate_cited_answer(query, fresh_ctx)',
          'audit = run_nli_entailment_guard(answer, fresh_ctx)',
          'assert audit.faithfulness >= 0.95 and audit.citation_prec >= 0.95',
        ],
        challenge: {
          prompt:
            'Staff 엔터프라이즈 근거성: 3가지 장애 모드를 모두 잠가 GROUNDED OPTIMAL (Faithfulness >= 95%, Cite Prec >= 95%, Halluc <= 5%)을 달성하세요!',
          successFeedback: '추측 제로 엔터프라이즈 RAG 완성! 기권 + 최신성 + NLI로 충실도 99%·인용 정밀도 97%를 달성했습니다.',
          hintFeedback: '문맥 재현율 >= 80%를 유지하고 기권 게이트, NLI + 인용, 최신 우선 + 충돌 가드를 모두 켜세요.',
        },
      },
    },
  },
};
