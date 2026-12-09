export default {
  'hybrid-rag-pipeline': {
    title: 'ハイブリッド検索＆RAG パイプライン',
    summary:
      'Dense HNSW ベクトル検索と Sparse BM25 を RRF で融合し、Cross-Encoder リランキングの有無や Recall@k・レイテンシ・トークン予算を 3D で最適化します。',
    params: {
      alpha: { label: 'Dense 重み (α)' },
      rrfK: { label: 'RRF 定数 (k)' },
      topK: { label: 'コンテキスト Top-K' },
      efSearch: { label: 'HNSW efSearch' },
      rerankOn: {
        label: 'Cross-Encoder リランク',
        options: { 1: '有効', 0: '無効' },
      },
    },
    architecture: {
      title: '本番ハイブリッド RAG サービング構成',
      nodes: {
        encoder: { label: 'デュアルクエリ変換', role: '密ベクトル化＋語彙トークン化' },
        dense: { label: 'HNSW ベクトル索引', role: '意味的 ANN グラフ探索' },
        sparse: { label: 'BM25 転置索引', role: 'エラーコード・固有名の厳密一致' },
        fusion: { label: 'RRF 順位融合', role: 'スケール不要の統合 α/(k+r)' },
        rerank: { label: 'Cross-Encoder 再順位', role: 'クエリ×文書の結合注意で高精度化' },
        llm: { label: '根拠付き生成 LLM', role: 'トークン上限内で出典付き回答' },
      },
    },
    tiers: {
      basic: {
        summary:
          '密ベクトルは言い換え意図を捉え、BM25 は厳密なエラーコードや ID を捕捉します。RRF はスコア正規化なしで両順位を統合します。',
        codeLines: [
          '# Dense + BM25 ハイブリッド検索と Reciprocal Rank Fusion',
          'q_vec, q_terms = embed(query), tokenize_bm25(query)',
          'dense_hits = hnsw_index.search(q_vec, ef=ef_search)',
          'sparse_hits = bm25_index.search(q_terms)',
          'rrf[d] = alpha/(k + r_dense[d]) + (1-alpha)/(k + r_bm25[d])',
          'ranked = cross_encoder.rerank(query, top_n(rrf)) if rerank else top_k(rrf)',
          'answer = llm.generate(query, context=ranked[:top_k])',
        ],
        challenge: {
          prompt:
            'ユーザーが「EXACT_ERR_429」という厳密コードを検索した際、純粋な密検索（α = 1.0）がハイブリッド RRF より低順位になりやすい理由は？',
          choices: {
            lexical: '密埋め込みは希少な文字 ID を平滑化する一方、BM25 は完全一致語に高い IDF を与えるため',
            tokens: '密埋め込みは最大 100 文書しか格納できないため',
            causal: '因果マスクがクエリ内の数字を隠してしまうため',
          },
          successFeedback:
            '正解！BM25 の語彙精度と密検索の意味再現率を組み合わせることで希少 ID 問題を解決できます。',
          hintFeedback:
            'リランク OFF で α を 1.0 と 0.50 で切り替えて、D2 (EXACT_ERR_429) の順位変化を見てみましょう。',
        },
      },
      intermediate: {
        summary:
          '2段階検索では高速な高再現率融合（HNSW + BM25 + RRF）の後に Cross-Encoder でクエリと本文を結合注意し高精度化します。',
        codeLines: [
          '# 2段階検索：高再現率 RRF 融合＋高精度 Cross-Encoder 再順位',
          'q_vec, q_terms = dual_encode(query)',
          'dense_ranks = rank_map(hnsw.query(q_vec, ef_search=ef_search))',
          'sparse_ranks = rank_map(bm25.query(q_terms))',
          'fused = rrf_merge(dense_ranks, sparse_ranks, alpha=alpha, k=rrf_k)',
          'top_docs = rerank_cross_encoder(query, fused[:8]) if rerank_on else fused',
          'return build_cited_prompt(query, top_docs[:top_k])',
        ],
        challenge: {
          prompt:
            'パイプライン修正：リランク無しの密検索では厳密一致文書を取りこぼしています！Recall@4 = 100% かつ Prec@4 = 100% を達成してください。',
          successFeedback:
            '完璧な 100% Recall@4 ＆ Precision@4！ハイブリッド融合とリランクでノイズ文書を排除しました。',
          hintFeedback:
            'Top-K = 4 のまま α を 0.45〜0.65、efSearch >= 48、Cross-Encoder リランクを有効にしてください。',
        },
      },
      advanced: {
        summary:
          '本番 RAG は Recall@k・Precision@k・p95 レイテンシ（efSearch＋リランク）・コンテキストトークン予算のパレート最適化問題です。',
        codeLines: [
          '# レイテンシ・トークン予算付きハイブリッド RAG ルータ',
          'q_vec, q_terms = encode_with_cache(query)',
          'dense = hnsw.search(q_vec, ef_search=ef_search)   # O(ef * log N)',
          'sparse = bm25.search(q_terms, top_n=24)',
          'fused = rrf(dense, sparse, alpha=alpha, k=rrf_k)',
          'reranked = cross_encoder.batch_score(query, fused) if rerank_on else fused',
          'assert total_tokens(reranked[:top_k]) <= 900 and latency_ms <= 95',
        ],
        challenge: {
          prompt:
            '本番 SLA 課題：Recall@K = 100%、Prec@K = 100%、Context Toks <= 860、Est. Latency <= 85 ms を同時達成してください！',
          successFeedback:
            '本番 SLA 達成！適切な α、efSearch (48–64)、Top-K=4、リランクで 85 ms 以下かつ 100% 精度を実現しました。',
          hintFeedback:
            'Top-K = 4、リランク ON、α ≈ 0.5、efSearch を 48〜64 に保つと 85 ms 以下になります。',
        },
      },
    },
  },
  'chunking-strategies': {
    title: 'チャンキング戦略とオーバーラップ',
    summary:
      '3D 文書リボンを子チャンクと親ドキュメント枠へ分割し、1,024 トークンの埋め込み希釈とコンテキストヘッダ注入の効果を可視化します。',
    params: {
      strategy: {
        label: 'チャンキング方式',
        options: { 0: '固定文字数（文中断！）', 1: '再帰 Markdown/コード', 2: '階層型 Parent-Doc' },
      },
      chunkSize: { label: '子チャンクサイズ (tok)' },
      overlapPct: { label: 'スライディング重複 (%)' },
      headerInject: {
        label: 'コンテキストヘッダ',
        options: { 0: '生チャンク（ヘッダなし）', 1: 'パンくず＋文脈ヘッダ' },
      },
    },
    architecture: {
      title: 'Small-to-Big Parent-Document チャンキングと Contextual Retrieval',
      nodes: {
        parse: { label: 'AST / Markdown 解析', role: '見出し・表・コードブロックの境界を保持' },
        split: { label: '子スプリッタ (256–512)', role: '10–20% の重複で境界文脈を連結' },
        header: { label: '文脈ヘッダ注入', role: '各チャンク先頭に文書名・節見出しを付与' },
        parent: { label: 'Parent-Doc ストア', role: '鋭い子で検索 → 親セクション丸ごと返却' },
        eval: { label: '98% Recall 関門', role: '文中断 0% と高解像度ベクトルの両立' },
      },
    },
    tiers: {
      basic: {
        summary:
          'RAG の品質は埋め込み前から決まります。固定文字分割は文や表を切断し、巨大チャンクは意味を希釈します。構造分割＋重複で両方解決します。',
        codeLines: [
          '# Parent-Document (Small-to-Big) + 文脈ヘッダチャンキング',
          'for parent in split_markdown_sections(doc, max_tokens=1500):',
          '    for child in recursive_split(parent, size=256, overlap=40):',
          '        ctx = f"[{doc.title} > {parent.heading}]\\n{child.text}"',
          '        vector_db.upsert(id=child.id, vec=embed(ctx), parent_id=parent.id)',
          '# 鋭い 256-tok 子チャンクで検索 -> 豊かな親セクションを LLM へ!',
        ],
        challenge: {
          prompt:
            'Parent-Document（Small-to-Big）チャンキングが 1,024 トークンの巨大ブロックを直接埋め込む方式より優れる理由は何ですか？',
          choices: {
            small_to_big: '128〜256 トークンの小さな子チャンクで検索ベクトルの焦点を鋭く保ちつつ、LLM には親セクション全体を返して文脈を損なわないため',
            less_ram: 'Parent-Document チャンキングは元の文書テキストをストレージから削除するため',
            no_vectors: 'Parent-Document チャンキングはベクトル埋め込み計算自体を不要にするため',
          },
          successFeedback: '正解！検索粒度と生成文脈粒度を分離することで精度と文脈量のジレンマを解消できます！',
          hintFeedback: '固定文字 1,024（EMBED DILUTION!）と階層型 Parent-Doc（256–512）を比べてみよう！',
        },
      },
      intermediate: {
        summary:
          '重複 0% の固定 1,024 トークン分割は境界の 68% を切断し Recall@5 が 37% へ急落します。構造認識分割＋重複＋ヘッダへ切り替えましょう。',
        codeLines: [
          '# 固定分割の希釈を修復：再帰スプリッタ + 重複 + 文脈ヘッダ',
          'splitter = RecursiveCharacterTextSplitter(',
          '    separators=["\\n## ", "\\n\\n", "\\n", ". "],',
          '    chunk_size=384, chunk_overlap=60  # 約 15% オーバーラップ!',
          ')',
          'chunks = [f"{doc_title}: {c}" for c in splitter.split_text(body)]',
        ],
        challenge: {
          prompt:
            'チャンク希釈を修復せよ：固定 1,024 が 68% 切断・Recall 37% に低下！Mid-Cuts <= 10% かつ Recall@5 >= 85% を達成せよ。',
          successFeedback: '境界もベクトルも鮮明！構造分割＋重複＋ヘッダで Recall@5 が 85% を超えました。',
          hintFeedback: '再帰または Parent-Doc を選び、サイズ <= 512、重複 10–20%、文脈ヘッダ ON にしてください。',
        },
      },
      advanced: {
        summary:
          '本番の Contextual Retrieval は階層型 Parent-Doc（切断 0%）、256–512 子チャンク、10–20% 重複、パンくずヘッダで 98% Recall@5 を実現します。',
        codeLines: [
          '# Staff Contextual Parent-Document パイプライン (Anthropic 流)',
          'child_chunks = hierarchical_split(doc, child_tok=256, overlap_pct=15)',
          'enriched = [prepend_context_header(c, doc.summary) for c in child_chunks]',
          'hits = index.search(embed(query), top_k=5)',
          'parents = doc_store.mget([h.parent_id for h in hits])',
          '# 文中断 0% · Recall@5 98% · 完全なセクション文脈!',
        ],
        challenge: {
          prompt:
            'Staff Contextual Retrieval：固定 1,024 を CONTEXTUAL OPTIMAL（Mid-Cuts 0%, Recall@5 >= 95%, 重複 10–20%）へ昇格せよ！',
          successFeedback: 'Contextual Retrieval 最適！Parent-Doc ＋文脈ヘッダ＋重複で文中断 0%・Recall@5 98% を達成。',
          hintFeedback: '階層型 Parent-Doc、サイズ <= 512、重複 10–20%、パンくず＋文脈ヘッダ ON を選んでください。',
        },
      },
    },
  },
  'dense-vs-sparse-retrieval': {
    title: 'Dense Bi-Encoder 対 BM25/SPLADE',
    summary:
      '3D Dense 超球面とスパース BM25 IDF タワーを対比し、Dense が ERR_429 を逃す理由と Hybrid＋L2 コサインが両世界を統合する原理を学びます。',
    params: {
      retrieverMode: {
        label: 'リトリーバー構造',
        options: { 0: 'BM25 語彙検索のみ', 1: 'Dense Bi-Encoder のみ', 2: '学習スパース (SPLADE)', 3: 'ハイブリッド Dense + BM25' },
      },
      queryProfile: {
        label: 'クエリ種別',
        options: { 0: '概念・言い換え検索', 1: '厳密エラーコード / SKU', 2: '企業向け混合クエリ' },
      },
      bm25K1: { label: 'BM25 TF 飽和係数 (k₁)' },
      normCosine: {
        label: 'ベクトル正規化',
        options: { 0: '生の非正規化内積', 1: 'L2 正規化コサイン類似度' },
      },
    },
    architecture: {
      title: 'デュアル空間検索：L2 Dense 超球面＋BM25/SPLADE 転置インデックス',
      nodes: {
        encode: { label: 'デュアルエンコーダ', role: 'ℝ^1536 ベクトルと語彙トークンへ同時変換' },
        dense: { label: 'Dense L2 超球面', role: '言い換えや意味的意図を滑らかに捉える' },
        sparse: { label: 'BM25 / SPLADE 索引', role: 'SKU やエラーコードへ厳密 IDF マッチ' },
        fuse: { label: 'RRF ランク融合', role: '尺度に依らず両空間の順位を安定統合' },
        eval: { label: '0.96 NDCG@10 関門', role: '概念検索と厳密検索の双方で勝利' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Dense Bi-Encoder は言い換えに強く、BM25/IDF は厳密コード（ERR_429、SKU）に最強です。ハイブリッド検索や SPLADE が両者の弱点を補います。',
        codeLines: [
          '# デュアル空間検索：L2 コサイン Dense + BM25 語彙検索',
          'q_vec = F.normalize(bi_encoder.encode(query), p=2, dim=-1)',
          'dense_hits = vec_index.search(q_vec, top_k=20)    # 概念リコール',
          'sparse_hits = bm25_index.search(query, k1=1.2)    # ERR_429 厳密一致',
          'fused = reciprocal_rank_fusion(dense_hits, sparse_hits, k=60)',
          '# 類義語と希少な厳密識別子の双方を逃さず捕捉!',
        ],
        challenge: {
          prompt:
            '純粋な Dense Bi-Encoder が厳密なエラーコード・型番・略語（例：ERR_429_QUOTA）を含む企業クエリで失敗しやすいのはなぜですか？',
          choices: {
            lexical_gap: '密ベクトルは意味を滑らかな近傍へ圧縮するため、BM25/IDF が容易に拾える希少な分布外識別子の完全一致を失いやすいため',
            too_long: 'Bi-Encoder は 10 文字を超える文字列を構造的にエンコードできないため',
            no_gpu: 'Dense 埋め込みは CPU 専用で大文字アルファベットを無視するため',
          },
          successFeedback: '正解！密ベクトルは希少コードを平滑化してしまうため、企業検索では BM25/SPLADE が不可欠です！',
          hintFeedback: '厳密エラーコード / SKU で Dense Bi-Encoder のみを選び、Exact SKU が 44% に落ちるのを見よう！',
        },
      },
      intermediate: {
        summary:
          '厳密エラーコード検索で Dense 単体は Exact SKU 44% へ落ち込みます。語彙検索（BM25・SPLADE・Hybrid）と L2 コサイン正規化を導入しましょう。',
        codeLines: [
          '# Exact SKU 見逃し修正：BM25 / SPLADE と L2 正規化 Dense を併用',
          'def bm25_tf(tf, dl, avgdl, k1=1.2, b=0.75):',
          '    return (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * dl / avgdl))',
          '# 希少コード ERR_429 に高い IDF 重みが付き 1位へ浮上!',
          'cos_sim = np.dot(q_norm, d_norm)  # L2 コサインで長さバイアス除去',
          '# Exact SKU リコールが 44% -> 96%+ へ回復!',
        ],
        challenge: {
          prompt:
            'Exact SKU 見逃しを修復せよ：厳密 SKU クエリで Dense 単体が 44%！Exact SKU >= 90% かつ NDCG@10 >= 0.88 を達成せよ。',
          successFeedback: '厳密一致を回復！語彙 IDF / ハイブリッド検索で SKU リコールが 90% を超えました。',
          hintFeedback: 'クエリは厳密エラーコード / SKU のまま、BM25・SPLADE・ハイブリッドと L2 コサインを選んでください。',
        },
      },
      advanced: {
        summary:
          '企業向け混合クエリでは概念検索と厳密 SKU の両立が必須です。BM25 単体＋非正規化内積をハイブリッド Dense＋BM25＋L2 コサインへ改修しましょう。',
        codeLines: [
          '# Staff 企業向けデュアル検索：ハイブリッド Dense (L2) + BM25 (k1=1.2)',
          'q_dense = F.normalize(embed_model(q), dim=-1)  # 単位超球面',
          'r_dense = hnsw.search(q_dense, k=50)',
          'r_bm25 = opensearch.bm25(q, k1=1.2, b=0.75, k=50)',
          'ranked = rrf_merge(r_dense, r_bm25, k=60)',
          '# 企業混合：概念 96% · 厳密 SKU 97% · NDCG@10 0.96!',
        ],
        challenge: {
          prompt:
            'Staff 混合企業検索：企業向け混合クエリで HYBRID OPTIMAL（L2 コサイン, Exact SKU >= 95%, NDCG@10 >= 0.93）を達成せよ！',
          successFeedback: '企業検索を完全制覇！ハイブリッド Dense (L2) ＋ BM25 で概念 96%・SKU 97%・NDCG 0.96 を達成。',
          hintFeedback: '企業向け混合クエリのまま、ハイブリッド Dense + BM25、L2 正規化コサイン、k₁ ≈ 1.2 を選んでください。',
        },
      },
    },
  },
  'hnsw-ivf-vector-indexes': {
    title: 'HNSW・IVF-PQ ベクトルインデックス',
    summary:
      '3D 多層 HNSW スキップリストグラフと IVF ボロノイ分割を比較し、efSearch の速度対精度と SQ8 による 5,000 万ベクトル 128 GB 収容を体感します。',
    params: {
      indexType: {
        label: 'ANN インデックス種別',
        options: { 0: 'Flat 総当たり (O(N))', 1: 'IVF（ボロノイ分割）', 2: 'HNSW 多層グラフ' },
      },
      efOrNprobe: { label: 'ビーム efSearch / nprobe' },
      quantType: {
        label: 'ベクトル量子化',
        options: { 0: 'FP32 生データ (4B/次元)', 1: 'SQ8 スカラー量子化 (4倍)', 2: 'PQ8×8 部分空間 (64倍)' },
      },
      corpusM: { label: 'コーパス規模 (百万件)' },
    },
    architecture: {
      title: 'HNSW 多層スキップリストグラフと SQ8 スカラー量子化検索エンジン',
      nodes: {
        quant: { label: 'SQ8 量子化 (1B)', role: '5,000万×1536d を 4倍圧縮し 95 GB 未満へ' },
        coarse: { label: 'HNSW 層 2 → 1', role: '疎な上位層で O(log N) 長距離ホップ' },
        fine: { label: '層 0 ビーム (ef=64)', role: '局所近傍グラフを精密探索' },
        pareto: { label: 'Recall / 遅延 SLA', role: 'p95 約 15 ms で Recall@10 95% 達成' },
        eval: { label: '128 GB ANN 関門', role: '5,000 万件から 25 ms 以内に応答' },
      },
    },
    tiers: {
      basic: {
        summary:
          '総当たり検索は O(N) で線形走査します。HNSW は近傍グラフの階層スキップリストで O(log N)（20 ms 未満）を実現し、SQ8 がメモリを 4分の1 へ圧縮します。',
        codeLines: [
          '# HNSW + SQ8 スカラー量子化 (Qdrant / pgvector / FAISS)',
          'import faiss',
          'index = faiss.IndexHNSWSQ(1536, faiss.ScalarQuantizer.QT_8bit, 16)',
          'index.hnsw.efConstruction = 200',
          'index.hnsw.efSearch = 64  # Recall@10 (~95%) と遅延 (~15 ms) を調整',
          'D, I = index.search(q_vec, k=10)',
        ],
        challenge: {
          prompt:
            'HNSW（Hierarchical Navigable Small World）が 5,000 万件のベクトルから約 15 ms で Top-K 近傍を見つけられる仕組みは何ですか？',
          choices: {
            skip_layers: '3D スキップリスト状の階層近傍グラフを使い、疎な上位層で長距離ホップしてから層 0 の密な近傍へ絞り込むため',
            sort_all: '毎クエリごとに 5,000 万件のベクトルを全件先頭からソートするため',
            hash_exact: 'すべての埋め込みベクトルを完全一致の MD5 ハッシュ値へ変換するため',
          },
          successFeedback: '正解！階層エクスプレス層が O(N) 線形走査を O(log N) 探索へ劇的に短縮します！',
          hintFeedback: 'Flat 総当たり（285 ms 超）と HNSW 多層グラフ（20 ms 未満）を切り替えて比べてみよう！',
        },
      },
      intermediate: {
        summary:
          'Flat 総当たりは 1,000 万件で 285 ms もかかります！HNSW（または調整済み IVF）へ切替え、Recall@10 >= 92% を保ったまま 25 ms 以下にしましょう。',
        codeLines: [
          '# O(N) Flat 走査を HNSW グラフ索引へ置換（25 ms 未満 SLA）',
          'index = faiss.IndexHNSWFlat(1536, 32)',
          'index.hnsw.efSearch = 48  # 高速ビーム探索で Recall@10 94%+',
          'D, I = index.search(queries, k=10)',
          '# 1,000万件: 285 ms -> 約 11 ms（25倍高速!）128 GB RAM 内',
          'assert latency_ms <= 25 and recall_at_10 >= 92',
        ],
        challenge: {
          prompt:
            'O(N) 走査の壁を破れ：Flat が 1,000 万件で 285 ms！Corpus >= 10M を保ち p95 Lat <= 25 ms、Recall@10 >= 92%、RAM <= 128 GB を達成せよ。',
          successFeedback: '25 ms 未満 ANN 達成！HNSW が 285 ms を約 12 ms へ短縮し 92% 以上の再現率を維持しました。',
          hintFeedback: 'Corpus >= 10M のまま HNSW 多層グラフを選び、efSearch を 40〜64 に調整してください。',
        },
      },
      advanced: {
        summary:
          '128 GB サーバ上の 5,000 万×1536d では FP32 が 323 GB で OOM し、PQ8×8 は Recall が 85% 未満へ劣化します。HNSW＋SQ8＋efSearch 56〜84 が最適解！',
        codeLines: [
          '# Staff 128 GB ノード向け 5,000 万件索引：HNSW + SQ8 (92.8 GB RAM)',
          'index = faiss.IndexHNSWSQ(1536, faiss.ScalarQuantizer.QT_8bit, 16)',
          'index.train(sample_vectors); index.add(corpus_50m)',
          'index.hnsw.efSearch = 64  # p95 ~15.6 ms · Recall@10 95%!',
          '# PQ 劣化なしで 92.8 GB <= 128 GB に収容（FP32 の 323 GB OOM を回避）!',
          'assert ram_gb <= 128 and recall_at_10 >= 94 and latency_ms <= 25',
        ],
        challenge: {
          prompt:
            'Staff 5,000 万件索引：Corpus = 50M で HNSW-SQ8 OPTIMAL（RAM <= 128 GB, Recall@10 >= 94%, p95 Lat <= 25 ms）を達成せよ！',
          successFeedback: '5,000 万件 ANN 制覇！HNSW＋SQ8 が 92.8 GB・約 15.6 ms・Recall 95% を実現しました！',
          hintFeedback: 'Corpus = 50M のまま HNSW 多層グラフ、SQ8 スカラー量子化、efSearch 56〜84 を選んでください。',
        },
      },
    },
  },
  'cross-encoder-reranking': {
    title: 'Cross-Encoder リランキングと圧縮',
    summary:
      '第1段候補を 3D Cross-Encoder 結合注意プリズムへ通し、Edges-First 配列で Lost-in-the-Middle を解消しつつ 75 ms SLA を守ります。',
    params: {
      rerankStage: {
        label: '第2段リランカー',
        options: { 0: 'オフ（Bi-Encoder のみ）', 1: 'Cross-Encoder 結合アテンション' },
      },
      candPoolN: { label: '第1段候補プール (N)' },
      reorderCtx: {
        label: 'プロンプト配列',
        options: { 0: '素朴な順序（中抜け劣化！）', 1: 'Edges-First ＋ 文脈圧縮' },
      },
      topKOut: { label: '最終投入文書数 (K)' },
    },
    architecture: {
      title: '2段階 Retrieve-Then-Rerank パイプラインと Lost-in-the-Middle 対策',
      nodes: {
        stage1: { label: '第1段プール (N=40)', role: '高速 ANN 検索で上位 40 件を取得' },
        cross: { label: 'Cross-Encoder [Q; D]', role: '完全結合注意で MRR を 0.94 へ引き上げ' },
        compress: { label: 'Edges-First + 抽出圧縮', role: '最重要文書を先頭と末尾に配置' },
        prompt: { label: '軽量プロンプト (<1K)', role: '高 S/N 比で LLM 精度を最大化' },
        eval: { label: '75 ms / 94% 精度関門', role: '本番リランク遅延と回答品質を保証' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Bi-Encoder はクエリと文書を別々に符号化します。第2段 Cross-Encoder は [Query; Doc] 間の完全結合注意で上位 40 件を再順位付けし MRR を激増させます。',
        codeLines: [
          '# 2段階 Retrieve-Then-Rerank + Edges-First プロンプト整列',
          'cands = hybrid_retrieve(query, top_n=40)       # 高速第1段 (~10 ms)',
          'pairs = [(query, d.text) for d in cands]',
          'scores = cross_encoder.predict(pairs)          # 結合 [Q; D] 注意!',
          'top_k = sort_by_score(cands, scores)[:5]',
          'prompt_docs = edges_first_reorder(compress(top_k))  # 中抜け対策!',
        ],
        challenge: {
          prompt:
            'Cross-Encoder は Bi-Encoder より遥かに高精度なのに、1,000 万件全体ではなく常に上位 N 件への第2段リランカーとして使われるのはなぜですか？',
          choices: {
            two_stage: '[Query; Doc] 全体でトークン間の結合自己注意を計算するため文書ベクトルを事前索引化できず、上位 N 件だけにオンライン適用するため',
            smaller_vec: 'Cross-Encoder は HNSW に格納できない極小 2 次元ベクトルしか出せないため',
            exact_only: 'Cross-Encoder は BM25 のように完全一致キーワードしか照合できないため',
          },
          successFeedback: '正解！Q と D が全層で相互作用するため事前計算ができず、2段階ファネルが標準構成になります！',
          hintFeedback: '候補プール N を 200 に上げて Rerank Lat が 198 ms（RERANK TOO SLOW!）へ跳ねるのを見よう！',
        },
      },
      intermediate: {
        summary:
          '第2段リランクなしでは Bi-Encoder の MRR が 0.64 で頭打ちになります！適度なプール（30〜60）で Cross-Encoder を有効化し 75 ms 以下に収めましょう。',
        codeLines: [
          '# 75 ms 予算内で第2段 Cross-Encoder リランクを追加',
          'from sentence_transformers import CrossEncoder',
          'reranker = CrossEncoder("BAAI/bge-reranker-v2-m3", device="cuda")',
          'scores = reranker.predict([(q, c.text) for c in cands[:40]])',
          'top_docs = [c for _, c in sorted(zip(scores, cands[:40]), reverse=True)][:5]',
          '# MRR@10 が約 46 ms で 0.64 -> 0.94 へ急上昇!',
        ],
        challenge: {
          prompt:
            '順位精度を向上せよ：Bi-Encoder 単体が MRR = 0.64 で停滞！Cross-Encoder で MRR@10 >= 0.88 かつ Lat <= 75 ms を達成せよ。',
          successFeedback: '精度大幅向上！第2段 Cross-Encoder が 75 ms 以下で MRR >= 0.88 を達成しました。',
          hintFeedback: 'Cross-Encoder 結合アテンションをオンにし、候補プール N を 30〜60 に保ってください。',
        },
      },
      advanced: {
        summary:
          'N = 200 は 198 ms で遅延超過し、K = 12 の生投入は Lost-in-the-Middle（3,360 tok）を招きます！N = 40〜60、K = 4〜6、Edges-First＋圧縮へ最適化せよ。',
        codeLines: [
          '# Staff リランク + LongContextReorder + 文脈圧縮',
          'top_5 = cross_encoder_rerank(query, stage1_cands[:50])[:5]  # ~55 ms',
          'compressed = [extract_relevant_sentences(query, d) for d in top_5]',
          '# Edges-First: [1位, 3位, 5位, 4位, 2位] で両端へ最重要を配置!',
          'ordered = [compressed[0], compressed[2], compressed[4], compressed[3], compressed[1]]',
          '# MRR 0.95 · 55 ms · 750 トークン · LLM 回答精度 95%!',
        ],
        challenge: {
          prompt:
            'Staff リランク SLA：198 ms 遅延と中抜け劣化を直し、RERANK OPTIMAL（MRR >= 0.90, Lat <= 75 ms, Prompt <= 1,000 tok, Acc >= 92%）を達成せよ！',
          successFeedback: 'リランク構成最適！適正プール N＋Edges-First 圧縮で 75 ms・1K トークン以下に 92% 超の精度を実現！',
          hintFeedback: 'Cross-Encoder ON、プール N を 40〜60、Edges-First＋圧縮 ON、最終文書数 K を 4〜6 にしてください。',
        },
      },
    },
  },
  'groundedness-rag-failures': {
    title: '根拠性 (Groundedness) と RAG 障害モード',
    summary:
      '3D RAG トライアド（文脈リコール・忠実性・引用精度）を監査し、検索漏れと生成幻覚を分離したうえで NLI 検証＋棄権ゲートで堅牢化します。',
    params: {
      abstainGate: {
        label: '棄権スコア閾値',
        options: { 0: '常に回答（当て推量！）', 1: '最小スコア棄権ゲート' },
      },
      citationVerify: {
        label: '主張・引用監査',
        options: { 0: 'オフ（未検証の主張！）', 1: 'NLI 含意検証＋インライン引用' },
      },
      freshnessCheck: {
        label: '鮮度と矛盾対策',
        options: { 0: '日付無視（古い文書！）', 1: '最新優先＋矛盾ガード' },
      },
      ctxRecallPct: { label: '文脈リコール (%)' },
    },
    architecture: {
      title: '多層防御型 Grounded RAG：棄権ゲート・鮮度優先・NLI 主張監査',
      nodes: {
        recall: { label: '文脈リコール監査', role: '検索ミスと生成幻覚を明確に分離診断' },
        abstain: { label: '棄権ゲート (τ)', role: '確信度 < τ_min なら安全に回答を控える' },
        fresh: { label: '鮮度・矛盾ガード', role: '旧版ポリシー文書を合成前に除外' },
        nli: { label: 'NLI 含意ガード', role: '全主張を [doc_id] 根拠と照合検証' },
        eval: { label: '99% 忠実な出力', role: '引用付き・監査可能・推測ゼロの回答' },
      },
    },
    tiers: {
      basic: {
        summary:
          'あらゆる RAG 障害は「検索漏れ（根拠が取れていない）」か「生成幻覚（根拠はあるのに LLM が無視・誇張した）」の2系統に分類できます。',
        codeLines: [
          '# 根拠性 RAG 防御：棄権 + 鮮度フィルタ + NLI 主張検証',
          'docs = filter_latest_versions(retrieve(query))',
          'if max(d.rerank_score for d in docs) < 0.65:',
          '    return "索引コーパス内に検証可能な根拠がありません。"',
          'draft = llm.generate_with_inline_citations(query, docs)',
          'return nli_verify_claims(draft, docs)  # 忠実性 99%・引用精度 97%!',
        ],
        challenge: {
          prompt:
            'RAG トライアド診断で、文脈リコールが 95%（正しい文書を取得済み）なのに忠実性（Faithfulness）が 58% しかない場合、原因はどこにありますか？',
          choices: {
            synth_halluc: '生成幻覚 — 検索器は根拠を取得できたが、生成器が NLI 検証なしで根拠を無視または過剰外挿して回答している',
            bad_chunk: 'ベクトルインデックスが文書を1件も返せていない検索全滅状態である',
            bpe_bug: 'トークナイザーがプロンプト内の空白文字をすべて削除してしまった',
          },
          successFeedback: '正解！文脈リコールと忠実性を分けて測ることで、検索と生成のどちらを直すべきか即断できます！',
          hintFeedback: '文脈リコール 90% のまま主張検証を OFF にして忠実性が低く留まる様子を確認しよう！',
        },
      },
      intermediate: {
        summary:
          '文脈リコール 50% かつ棄権ゲート OFF のため幻覚率が 47% へ急増！リコール改善（>= 80%）と棄権・NLI 検証で幻覚率 <= 15% に抑えましょう。',
        codeLines: [
          '# 盲目的幻覚を阻止：棄権ゲート + NLI 主張検証',
          'if top_score < MIN_CONFIDENCE_TAU:',
          '    return abstain_response(reason="low_retrieval_recall")',
          'claims = decompose_claims(answer)',
          'supported = [c for c in claims if nli_entails(context, c) > 0.8]',
          '# 幻覚率を 47% -> 5% 未満へ圧縮!',
        ],
        challenge: {
          prompt:
            '盲目的幻覚を止めよ：幻覚率が 47% に到達！Faithfulness >= 85% かつ Halluc Rate <= 15% を達成せよ。',
          successFeedback: '幻覚を大幅抑制！棄権ゲートと NLI 検証で忠実性が 85% を超えました。',
          hintFeedback: '文脈リコール >= 80% に上げ、棄権ゲートと NLI 含意検証＋引用をオンにしてください。',
        },
      },
      advanced: {
        summary:
          '企業 RAG では検索が良くても多層防御が必須です。棄権ゲート、NLI 含意＋引用、最新優先＋矛盾ガードを全起動し忠実性 99% を達成しましょう。',
        codeLines: [
          '# Staff ゼロ幻覚 RAG トライアド監査',
          'fresh_ctx = resolve_policy_conflicts(retrieved, prefer="newest")',
          'assert max_score(fresh_ctx) >= TAU_ABSTAIN',
          'answer = generate_cited_answer(query, fresh_ctx)',
          'audit = run_nli_entailment_guard(answer, fresh_ctx)',
          'assert audit.faithfulness >= 0.95 and audit.citation_prec >= 0.95',
        ],
        challenge: {
          prompt:
            'Staff 企業向け根拠性：3つの障害モードを完全封鎖し GROUNDED OPTIMAL（Faithfulness >= 95%, Cite Prec >= 95%, Halluc <= 5%）を達成せよ！',
          successFeedback: '推測ゼロの企業 RAG 完成！棄権＋鮮度＋NLI により忠実性 99%・引用精度 97% を達成しました。',
          hintFeedback: '文脈リコール >= 80% を保ち、棄権ゲート・NLI＋引用・最新優先＋矛盾ガードをすべて ON にしてください。',
        },
      },
    },
  },
};
