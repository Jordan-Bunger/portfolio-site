export default {
  'hybrid-rag-pipeline': {
    title: '混合检索与 RAG 流水线',
    summary:
      '通过倒数排名融合 (RRF) 结合稠密 HNSW 向量检索与稀疏 BM25，切换交叉编码器重排，并在 3D 中权衡 Recall@k、延迟与上下文 Token 预算。',
    params: {
      alpha: { label: '稠密权重 (α)' },
      rrfK: { label: 'RRF 常数 (k)' },
      topK: { label: '上下文 Top-K' },
      efSearch: { label: 'HNSW efSearch' },
      rerankOn: {
        label: '交叉编码器重排',
        options: { 1: '开启', 0: '关闭' },
      },
    },
    architecture: {
      title: '生产级混合 RAG 服务架构',
      nodes: {
        encoder: { label: '双路查询编码器', role: '稠密向量化 + 词法分词' },
        dense: { label: 'HNSW 向量索引', role: '语义近邻图检索' },
        sparse: { label: 'BM25 倒排索引', role: '精确错误码与专有实体匹配' },
        fusion: { label: '倒数排名融合 RRF', role: '无量纲融合 α/(k+r)' },
        rerank: { label: 'Cross-Encoder 重排', role: '查询-段落联合注意力精排' },
        llm: { label: '溯源生成 LLM', role: '预算内生成带引用回答' },
      },
    },
    tiers: {
      basic: {
        summary:
          '稠密向量捕捉语义改写，BM25 命中精确错误码与 ID；RRF 无需脆弱的分数归一化即可融合两路排序。',
        codeLines: [
          '# 基于倒数排名融合 (RRF) 的混合稠密 + BM25 检索',
          'q_vec, q_terms = embed(query), tokenize_bm25(query)',
          'dense_hits = hnsw_index.search(q_vec, ef=ef_search)',
          'sparse_hits = bm25_index.search(q_terms)',
          'rrf[d] = alpha/(k + r_dense[d]) + (1-alpha)/(k + r_bm25[d])',
          'ranked = cross_encoder.rerank(query, top_n(rrf)) if rerank else top_k(rrf)',
          'answer = llm.generate(query, context=ranked[:top_k])',
        ],
        challenge: {
          prompt:
            '用户搜索精确错误码 "EXACT_ERR_429" 时，为什么纯稠密检索 (α = 1.0) 往往不如混合 RRF 排序靠前？',
          choices: {
            lexical: '稠密向量容易平滑掉罕见字面 ID，而 BM25 会给精确词元匹配高 IDF 权重',
            tokens: '稠密向量最多只能存储 100 篇文档',
            causal: '因果注意力掩码会隐藏查询中的数字',
          },
          successFeedback:
            '回答正确！结合 BM25 精确词法匹配与稠密语义召回，能有效解决罕见标识符漏检问题。',
          hintFeedback:
            '关闭重排并切换 α = 1.0 与 0.50，观察文档 D2 (EXACT_ERR_429) 的排序变化！',
        },
      },
      intermediate: {
        summary:
          '两阶段检索将高速高召回初筛（HNSW + BM25 + RRF）与高精度交叉编码器重排结合，实现查询与文档词元级交互。',
        codeLines: [
          '# 两阶段检索：高召回 RRF 融合 + 高精度交叉编码器重排',
          'q_vec, q_terms = dual_encode(query)',
          'dense_ranks = rank_map(hnsw.query(q_vec, ef_search=ef_search))',
          'sparse_ranks = rank_map(bm25.query(q_terms))',
          'fused = rrf_merge(dense_ranks, sparse_ranks, alpha=alpha, k=rrf_k)',
          'top_docs = rerank_cross_encoder(query, fused[:8]) if rerank_on else fused',
          'return build_cited_prompt(query, top_docs[:top_k])',
        ],
        challenge: {
          prompt:
            '修复流水线：未开启重排的纯稠密检索漏掉了精确匹配文档！请调节 α、efSearch 与重排，使 Recall@4 = 100% 且 Prec@4 = 100%。',
          successFeedback:
            '完美达成 100% Recall@4 与 Precision@4！混合融合加重排精准过滤了干扰文档。',
          hintFeedback:
            '保持 Top-K = 4，将 α 调至 0.45–0.65，efSearch >= 48 并开启交叉编码器重排。',
        },
      },
      advanced: {
        summary:
          '生产 RAG 是在 Recall@k、Precision@k、p95 延迟（efSearch + 重排开销）与上下文 Token 预算间的多目标帕累托权衡。',
        codeLines: [
          '# 带延迟与 Token 预算约束的混合 RAG 路由器',
          'q_vec, q_terms = encode_with_cache(query)',
          'dense = hnsw.search(q_vec, ef_search=ef_search)   # O(ef * log N)',
          'sparse = bm25.search(q_terms, top_n=24)',
          'fused = rrf(dense, sparse, alpha=alpha, k=rrf_k)',
          'reranked = cross_encoder.batch_score(query, fused) if rerank_on else fused',
          'assert total_tokens(reranked[:top_k]) <= 900 and latency_ms <= 95',
        ],
        challenge: {
          prompt:
            '生产 SLA 挑战：同时满足 Recall@K = 100%、Prec@K = 100%、Context Toks <= 860 且 Est. Latency <= 85 ms！',
          successFeedback:
            '生产 SLA 达标！均衡 α、efSearch (48–64)、Top-K=4 与重排在 85 ms 内实现 100% 准确率。',
          hintFeedback:
            '设置 Top-K = 4、开启重排、α ≈ 0.5，并将 efSearch 保持在 48–64 以将延迟压到 <= 85 ms。',
        },
      },
    },
  },
  'chunking-strategies': {
    title: '文档分块策略与滑动重叠',
    summary:
      '将 3D 文档带切分为子分块与高架父文档框，看懂 1,024-Token 向量稀释问题，并启用上下文标题注入实现 98% 召回。',
    params: {
      strategy: {
        label: '分块策略',
        options: { 0: '固定字符（切断句子！）', 1: '递归 Markdown/代码', 2: '层次父文档 (Parent-Doc)' },
      },
      chunkSize: { label: '子分块大小 (tok)' },
      overlapPct: { label: '滑动重叠比例 (%)' },
      headerInject: {
        label: '上下文标题注入',
        options: { 0: '裸分块（无标题上下文）', 1: '面包屑 + 上下文摘要头' },
      },
    },
    architecture: {
      title: 'Small-to-Big 父文档层次分块与 Contextual Retrieval 流水线',
      nodes: {
        parse: { label: 'AST / Markdown 解析', role: '完整保留标题、表格与代码块边界' },
        split: { label: '子分块器 (256–512)', role: '10–20% 滑动重叠无缝衔接跨块事实' },
        header: { label: '上下文标题头', role: '为每块前置文档名与章节路径' },
        parent: { label: '父文档存储', role: '精准匹配小子块 → 返回完整父章节' },
        eval: { label: '98% 召回闸门', role: '0% 句中截断与高聚焦检索向量' },
      },
    },
    tiers: {
      basic: {
        summary:
          'RAG 质量早在向量化前就已决定：固定字符切分会腰斩句子表格，而过大块会稀释向量语义。结构化分块 + 重叠可一举两得。',
        codeLines: [
          '# 父文档层次分块 (Small-to-Big) + 上下文标题头',
          'for parent in split_markdown_sections(doc, max_tokens=1500):',
          '    for child in recursive_split(parent, size=256, overlap=40):',
          '        ctx = f"[{doc.title} > {parent.heading}]\\n{child.text}"',
          '        vector_db.upsert(id=child.id, vec=embed(ctx), parent_id=parent.id)',
          '# 检索锐利的 256-tok 子块 -> 将完整父章节喂给 LLM!',
        ],
        challenge: {
          prompt:
            '为什么父文档（Small-to-Big）分块比直接把 1,024-Token 大块塞进单一向量效果更好？',
          choices: {
            small_to_big: '128–256 Token 的小子块让稠密向量聚焦单一语义以便精准检索，同时返回完整父章节为大模型保留上下文',
            less_ram: '父文档分块会从底层存储中永久删除原始文档正文',
            no_vectors: '父文档分块可以完全跳过嵌入向量计算',
          },
          successFeedback: '正确！解耦“小检索粒度”与“大生成上下文”完美破解了精度与完整性的两难！',
          hintFeedback: '对比固定字符 1,024（EMBED DILUTION!）与层次父文档 256–512 的 Recall@5！',
        },
      },
      intermediate: {
        summary:
          '无重叠的固定 1,024 分块切断了 68% 的边界，Recall@5 暴跌至 37%！请换用结构化分块、10–20% 重叠与上下文标题。',
        codeLines: [
          '# 修复固定分块稀释：递归切分器 + 重叠 + 上下文标题',
          'splitter = RecursiveCharacterTextSplitter(',
          '    separators=["\\n## ", "\\n\\n", "\\n", ". "],',
          '    chunk_size=384, chunk_overlap=60  # ~15% 滑动重叠!',
          ')',
          'chunks = [f"{doc_title}: {c}" for c in splitter.split_text(body)]',
        ],
        challenge: {
          prompt:
            '修复向量稀释：固定 1,024 导致 68% 截断与 37% 召回！请达成 Mid-Cuts <= 10% 且 Recall@5 >= 85%。',
          successFeedback: '边界整洁、向量犀利！结构分块 + 重叠 + 标题将 Recall@5 推过 85%。',
          hintFeedback: '选择递归或父文档策略，子块 <= 512，重叠 10–20%，开启上下文标题。',
        },
      },
      advanced: {
        summary:
          '生产级 Contextual Retrieval 结合层次父文档（0% 截断）、256–512 子块、10–20% 重叠与面包屑标题头，实现 98% Recall@5。',
        codeLines: [
          '# Staff Contextual Parent-Document 流水线 (Anthropic 架构)',
          'child_chunks = hierarchical_split(doc, child_tok=256, overlap_pct=15)',
          'enriched = [prepend_context_header(c, doc.summary) for c in child_chunks]',
          'hits = index.search(embed(query), top_k=5)',
          'parents = doc_store.mget([h.parent_id for h in hits])',
          '# 0% 句中截断 · 98% Recall@5 · 完整章节上下文!',
        ],
        challenge: {
          prompt:
            'Staff Contextual Retrieval：将固定 1,024 升级为 CONTEXTUAL OPTIMAL（0% Mid-Cuts, Recall@5 >= 95%, 重叠 10–20%）！',
          successFeedback: 'Contextual Retrieval 达标！父文档 + 上下文头 + 重叠达成 0% 截断与 98% Recall@5。',
          hintFeedback: '选择层次父文档、子块 <= 512、重叠 10–20% 并开启面包屑 + 上下文摘要头。',
        },
      },
    },
  },
  'dense-vs-sparse-retrieval': {
    title: '稠密双塔 vs. BM25/SPLADE 稀疏检索',
    summary:
      '将 3D 稠密语义超球面与稀疏 BM25 倒排 IDF 塔并置：看稠密漏掉 ERR_429、BM25 漏掉同义词，而混合 + L2 余弦统一两者。',
    params: {
      retrieverMode: {
        label: '检索器架构',
        options: { 0: '仅 BM25 词法检索', 1: '仅稠密双塔向量', 2: '学习型稀疏 (SPLADE)', 3: '混合 Dense + BM25' },
      },
      queryProfile: {
        label: '查询负载类型',
        options: { 0: '概念改写 / 语义问句', 1: '精确错误码 / SKU 型号', 2: '企业混合查询负载' },
      },
      bm25K1: { label: 'BM25 词频饱和度 (k₁)' },
      normCosine: {
        label: '向量归一化',
        options: { 0: '原始未归一化点积', 1: 'L2 归一化余弦相似度' },
      },
    },
    architecture: {
      title: '双空间检索：L2 稠密超球面 + BM25/SPLADE 倒排索引',
      nodes: {
        encode: { label: '双通道查询编码', role: '同步输出 ℝ^1536 向量与词法词元' },
        dense: { label: '稠密 L2 超球面', role: '精准捕捉概念同义词与语义意图' },
        sparse: { label: 'BM25 / SPLADE 索引', role: '对稀缺 SKU 与错误码给出极高 IDF' },
        fuse: { label: '倒数排名融合 RRF', role: '无量纲偏差合并双空间排名列表' },
        eval: { label: '0.96 NDCG@10 闸门', role: '概念检索与精确匹配双料优胜' },
      },
    },
    tiers: {
      basic: {
        summary:
          '稠密双塔擅长语义改写，而 BM25/IDF 统治精确编码（ERR_429、SKU）。混合检索或 SPLADE 完美弥合两类空间。',
        codeLines: [
          '# 双空间检索：L2 归一化稠密余弦 + BM25 词法索引',
          'q_vec = F.normalize(bi_encoder.encode(query), p=2, dim=-1)',
          'dense_hits = vec_index.search(q_vec, top_k=20)    # 概念语义召回',
          'sparse_hits = bm25_index.search(query, k1=1.2)    # ERR_429 精确召回',
          'fused = reciprocal_rank_fusion(dense_hits, sparse_hits, k=60)',
          '# 同时捕获同义改写与罕见精确标识符!',
        ],
        challenge: {
          prompt:
            '为什么纯稠密双塔向量在包含精确错误码、零件号或缩写（如 ERR_429_QUOTA）的企业查询中经常失效？',
          choices: {
            lexical_gap: '稠密向量将语义压缩进平滑邻域，容易丢失分布外精确词法匹配，而 BM25/IDF 能凭借逆文档频率轻松命中',
            too_long: '双塔编码器在结构上无法编码超过 10 个字符的字符串',
            no_gpu: '稠密嵌入只能在 CPU 上运行且会忽略大写字母',
          },
          successFeedback: '正确！稠密空间会平滑掉罕见编码，因此企业检索离不开 BM25/SPLADE！',
          hintFeedback: '在精确错误码 / SKU 负载下选仅稠密双塔，看 Exact SKU 跌至 44%！',
        },
      },
      intermediate: {
        summary:
          '面对精确错误码 / SKU 查询，纯稠密召回跌至 44%！引入词法检索（BM25、SPLADE 或混合）并开启 L2 余弦归一化。',
        codeLines: [
          '# 修复精确 SKU 漏检：将 BM25 / SPLADE 与 L2 稠密联合',
          'def bm25_tf(tf, dl, avgdl, k1=1.2, b=0.75):',
          '    return (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * dl / avgdl))',
          '# 罕见错误码 ERR_429 获得极高 IDF 权重 -> 稳居第 1 名!',
          'cos_sim = np.dot(q_norm, d_norm)  # L2 余弦消除向量模长偏置',
          '# Exact SKU 召回率从 44% 飙升至 96%+!',
        ],
        challenge: {
          prompt:
            '修复 Exact SKU 漏检：精确错误码下纯稠密仅 44%！达成 Exact SKU >= 90% 且 NDCG@10 >= 0.88。',
          successFeedback: '精确匹配已恢复！词法 IDF / 混合检索将 SKU 召回拉升至 90% 以上。',
          hintFeedback: '保持精确错误码 / SKU，选择 BM25、SPLADE 或混合检索并开启 L2 余弦。',
        },
      },
      advanced: {
        summary:
          '企业混合查询同时需要语义改写与精确 SKU。请把纯 BM25 + 未归一化点积升级为混合 Dense + BM25 + L2 余弦。',
        codeLines: [
          '# Staff 企业双路检索：混合 Dense (L2) + BM25 (k1=1.2)',
          'q_dense = F.normalize(embed_model(q), dim=-1)  # 单位超球面',
          'r_dense = hnsw.search(q_dense, k=50)',
          'r_bm25 = opensearch.bm25(q, k1=1.2, b=0.75, k=50)',
          'ranked = rrf_merge(r_dense, r_bm25, k=60)',
          '# 企业混合：96% 语义 · 97% 精确 SKU · 0.96 NDCG@10!',
        ],
        challenge: {
          prompt:
            'Staff 企业混合搜索：保持企业混合查询负载，达成 HYBRID OPTIMAL（L2 余弦, Exact SKU >= 95%, NDCG@10 >= 0.93）！',
          successFeedback: '企业检索完美收官！混合 Dense (L2) + BM25 取得 96% 语义、97% SKU 与 0.96 NDCG@10。',
          hintFeedback: '保持企业混合查询，选择混合 Dense + BM25、L2 归一化余弦及适中 k₁（约 1.2）。',
        },
      },
    },
  },
  'hnsw-ivf-vector-indexes': {
    title: 'HNSW 与 IVF-PQ 向量索引',
    summary:
      '沿 3D 多层 HNSW 跳表近邻图逐层下潜对比 IVF 沃罗诺伊分区，调优 efSearch 延迟/召回曲线，并用 SQ8 将 5,000 万向量装进 128 GB 内存。',
    params: {
      indexType: {
        label: 'ANN 索引家族',
        options: { 0: '暴力线性扫描 (O(N))', 1: 'IVF（沃罗诺伊分区）', 2: 'HNSW 多层近邻图' },
      },
      efOrNprobe: { label: '束宽 efSearch / nprobe' },
      quantType: {
        label: '向量量化方式',
        options: { 0: 'FP32 原始 (4B/维)', 1: 'SQ8 标量量化 (4倍)', 2: 'PQ8×8 乘积量化 (64倍)' },
      },
      corpusM: { label: '向量规模 (百万条)' },
    },
    architecture: {
      title: 'HNSW 多层跳表近邻图与 SQ8 标量量化检索引擎',
      nodes: {
        quant: { label: 'SQ8 标量量化 (1B)', role: '5,000万×1536d 压缩 4 倍至 <95 GB' },
        coarse: { label: 'HNSW 第 2 → 1 层', role: '稀疏高层实现 O(log N) 长距离快跳' },
        fine: { label: '第 0 层束搜索 (ef=64)', role: '精细探索局部近邻图结构' },
        pareto: { label: '召回 / 延迟 SLA', role: 'p95 约 15 ms 达成 95% Recall@10' },
        eval: { label: '128 GB ANN 闸门', role: '5,000 万文档 25 ms 内极速召回' },
      },
    },
    tiers: {
      basic: {
        summary:
          '暴力搜索需线性扫描 O(N) 向量。HNSW 构建分层近邻跳表图实现 O(log N) 毫秒级查询，SQ8 再将内存压减 4 倍。',
        codeLines: [
          '# HNSW + SQ8 标量量化 (Qdrant / pgvector / FAISS)',
          'import faiss',
          'index = faiss.IndexHNSWSQ(1536, faiss.ScalarQuantizer.QT_8bit, 16)',
          'index.hnsw.efConstruction = 200',
          'index.hnsw.efSearch = 64  # 精细权衡 Recall@10 (~95%) 与延迟 (~15 ms)',
          'D, I = index.search(q_vec, k=10)',
        ],
        challenge: {
          prompt:
            'HNSW（分层可导航小世界图）如何在约 15 ms 内从 5,000 万条向量中找出 Top-K 近邻？',
          choices: {
            skip_layers: '类似 3D 跳表近邻图，贪心搜索先在稀疏高层执行长距离快跳，再逐层深入第 0 层局部精细搜索',
            sort_all: '每次查询都把全部 5,000 万条向量从头到尾重新排序一遍',
            hash_exact: '把每条嵌入向量直接转换成精确匹配的 MD5 哈希键',
          },
          successFeedback: '正确！分层高速通道将 O(N) 线性扫描压缩为 O(log N) 图游走！',
          hintFeedback: '切换暴力线性扫描（285+ ms）与 HNSW 多层近邻图（<20 ms）对比延迟！',
        },
      },
      intermediate: {
        summary:
          '暴力扫描 1,000 万向量耗时 285 ms！切换 HNSW（或调优 IVF）将延迟压至 25 ms 以内且 Recall@10 >= 92%。',
        codeLines: [
          '# 用 HNSW 图索引替换 O(N) 暴力扫描（<25 ms SLA）',
          'index = faiss.IndexHNSWFlat(1536, 32)',
          'index.hnsw.efSearch = 48  # 高速束搜索保障 94%+ Recall@10',
          'D, I = index.search(queries, k=10)',
          '# 1,000 万向量：285 ms -> ~11 ms（提速 25 倍！）且在 128 GB 内',
          'assert latency_ms <= 25 and recall_at_10 >= 92',
        ],
        challenge: {
          prompt:
            '打破 O(N) 扫描墙：暴力扫描 1,000 万耗时 285 ms！保持规模 >= 10M，达成 p95 延迟 <= 25 ms、Recall@10 >= 92% 且内存 <= 128 GB。',
          successFeedback: '25 ms 内 ANN 达标！HNSW 将 285 ms 压至 ~12 ms 且保持 >= 92% 召回率。',
          hintFeedback: '保持规模 >= 10M，选择 HNSW 多层近邻图并调节 efSearch 到 40–64。',
        },
      },
      advanced: {
        summary:
          '在 128 GB 节点索引 5,000 万×1536d 向量时，FP32 会 OOM（323 GB）而 PQ8×8 召回不足 85%。唯有 HNSW + SQ8 + efSearch 56–84！',
        codeLines: [
          '# Staff 128 GB 节点 5,000 万索引：HNSW + SQ8 (92.8 GB 内存)',
          'index = faiss.IndexHNSWSQ(1536, faiss.ScalarQuantizer.QT_8bit, 16)',
          'index.train(sample_vectors); index.add(corpus_50m)',
          'index.hnsw.efSearch = 64  # p95 ~15.6 ms · 95% Recall@10!',
          '# 92.8 GB <= 128 GB（避免 FP32 323 GB OOM）且无 PQ 严重失真!',
          'assert ram_gb <= 128 and recall_at_10 >= 94 and latency_ms <= 25',
        ],
        challenge: {
          prompt:
            'Staff 5,000 万向量索引：保持规模 = 50M，达成 HNSW-SQ8 OPTIMAL（内存 <= 128 GB, Recall@10 >= 94%, p95 延迟 <= 25 ms）！',
          successFeedback: '5,000 万 ANN 完美通关！HNSW + SQ8 在 92.8 GB、~15.6 ms 下取得 95% Recall@10！',
          hintFeedback: '保持规模 = 50M，选择 HNSW 多层近邻图、SQ8 标量量化与 efSearch 56–84。',
        },
      },
    },
  },
  'cross-encoder-reranking': {
    title: '交叉编码器重排与上下文压缩',
    summary:
      '将一阶段候选漏斗导入 3D 交叉编码器联合注意棱镜，用首尾优先排序消除“迷失在中间”效应并守住 75 ms SLA。',
    params: {
      rerankStage: {
        label: '二阶段重排器',
        options: { 0: '关闭（仅双塔召回）', 1: 'Cross-Encoder 联合注意力' },
      },
      candPoolN: { label: '一阶段候选池 (N)' },
      reorderCtx: {
        label: '提示词组装策略',
        options: { 0: '朴素顺序（迷失在中间！）', 1: '首尾优先 + 上下文压缩' },
      },
      topKOut: { label: '最终注入文档数 (K)' },
    },
    architecture: {
      title: '两阶段先召回后重排流水线与 Lost-in-the-Middle 防护',
      nodes: {
        stage1: { label: '一阶段候选池 (N=40)', role: '高速 ANN 拉取前 40 条候选文档' },
        cross: { label: 'Cross-Encoder [Q; D]', role: '全词元联合注意将 MRR 推至 0.94' },
        compress: { label: '首尾优先 + 精简剪枝', role: '把最相关证据放在提示词首尾两端' },
        prompt: { label: '精炼提示词 (<1K)', role: '高信噪比上下文赋能大模型生成' },
        eval: { label: '75ms / 94% 精度闸门', role: '生产级重排延迟与回答准确率保障' },
      },
    },
    tiers: {
      basic: {
        summary:
          '双塔模型独立编码查询和文档；二阶段交叉编码器对 [Query; Doc] 做全交互联合注意力，在 Top-40 候选上大幅拉升 MRR。',
        codeLines: [
          '# 两阶段先召回后重排 + 首尾优先 (Edges-First) 排序',
          'cands = hybrid_retrieve(query, top_n=40)       # 高速一阶段 (~10 ms)',
          'pairs = [(query, d.text) for d in cands]',
          'scores = cross_encoder.predict(pairs)          # [Q; D] 联合注意力!',
          'top_k = sort_by_score(cands, scores)[:5]',
          'prompt_docs = edges_first_reorder(compress(top_k))  # 克服迷失中间!',
        ],
        challenge: {
          prompt:
            '既然交叉编码器（Cross-Encoder）比双塔模型准确得多，为什么它总是作为二阶段重排器只跑在 Top-N 候选上，而非全库 1,000 万文档？',
          choices: {
            two_stage: '交叉编码器对 [Query; Doc] 执行逐词元联合自注意力，无法预先索引文档向量，因此只能在线运行于少量 Top-N 候选',
            smaller_vec: '交叉编码器输出的二维向量过小，无法写入 HNSW 索引',
            exact_only: '交叉编码器只能像 BM25 一样做精确字面匹配',
          },
          successFeedback: '正确！由于查询与文档在每层都深度交互，无法离线预计算，两阶段漏斗应运而生！',
          hintFeedback: '把候选池 N 拉到 200，观察 Rerank Lat 飙升至 198 ms（RERANK TOO SLOW!）！',
        },
      },
      intermediate: {
        summary:
          '缺少二阶段重排时双塔 MRR 停滞在 0.64！在精简候选池（30–60）上开启交叉编码器，守住 75 ms 以内。',
        codeLines: [
          '# 在 75 ms 预算内加入二阶段交叉编码器重排',
          'from sentence_transformers import CrossEncoder',
          'reranker = CrossEncoder("BAAI/bge-reranker-v2-m3", device="cuda")',
          'scores = reranker.predict([(q, c.text) for c in cands[:40]])',
          'top_docs = [c for _, c in sorted(zip(scores, cands[:40]), reverse=True)][:5]',
          '# 仅耗 ~46 ms 就把 MRR@10 从 0.64 拉升至 0.94!',
        ],
        challenge: {
          prompt:
            '提升排序精度：纯双塔停留在 MRR = 0.64！开启 Cross-Encoder 达成 MRR@10 >= 0.88 且 Lat <= 75 ms。',
          successFeedback: '排序精度飞跃！二阶段交叉编码器在 75 ms 内突破 0.88 MRR。',
          hintFeedback: '开启 Cross-Encoder 联合注意力并将候选池 N 控制在 30–60。',
        },
      },
      advanced: {
        summary:
          '重排 N = 200 延迟超标（198 ms），直接塞入 K = 12 篇文档又触发迷失在中间（3,360 tok）！收敛 N 至 40–60、K 至 4–6 并开启首尾优先 + 压缩。',
        codeLines: [
          '# Staff 重排 + LongContextReorder + 上下文压缩',
          'top_5 = cross_encoder_rerank(query, stage1_cands[:50])[:5]  # ~55 ms',
          'compressed = [extract_relevant_sentences(query, d) for d in top_5]',
          '# 首尾优先: [第1, 第3, 第5, 第4, 第2] 强化上下文首尾关注!',
          'ordered = [compressed[0], compressed[2], compressed[4], compressed[3], compressed[1]]',
          '# MRR 0.95 · 55 ms · 750 词元 · 95% LLM 回答准确率!',
        ],
        challenge: {
          prompt:
            'Staff 重排 SLA：同时修复 198 ms 延迟与迷失在中间，达成 RERANK OPTIMAL（MRR >= 0.90, Lat <= 75 ms, Prompt <= 1,000 tok, Acc >= 92%）！',
          successFeedback: '重排流水线最优！均衡候选池 + 首尾压缩在 75 ms 和 1K 词元内达成 >= 92% 准确率！',
          hintFeedback: '保持 Cross-Encoder 开启，候选池 N 设 40–60，首尾优先 + 压缩开启，文档数 K 设 4–6。',
        },
      },
    },
  },
  'groundedness-rag-failures': {
    title: '忠实度 (Groundedness) 与 RAG 失效模式',
    summary:
      '审计 3D RAG 三元组（上下文召回、忠实度、引用精度），区分召回遗漏与生成幻觉，并以拒答闸门 + NLI 蕴含校验筑牢防线。',
    params: {
      abstainGate: {
        label: '拒答置信阈值',
        options: { 0: '强行回答（盲猜幻觉！）', 1: '最低分拒答闸门' },
      },
      citationVerify: {
        label: '主张与引用审计',
        options: { 0: '关闭（未校验主张！）', 1: 'NLI 蕴含验证 + 行内引用' },
      },
      freshnessCheck: {
        label: '时效与冲突治理',
        options: { 0: '忽略时间（陈旧文档！）', 1: '最新优先 + 冲突防护' },
      },
      ctxRecallPct: { label: '上下文召回率 (%)' },
    },
    architecture: {
      title: '纵深防御型可信 RAG：拒答闸门、时效冲突治理与 NLI 审计',
      nodes: {
        recall: { label: '召回覆盖审计', role: '精准界定是检索遗漏还是生成幻觉' },
        abstain: { label: '拒答闸门 (τ)', role: '最高分低于 τ_min 时优雅拒答不瞎编' },
        fresh: { label: '时效与冲突过滤', role: '剔除已被新规取代的过时文档版本' },
        nli: { label: 'NLI 蕴含防线', role: '逐条核验输出主张与 [doc_id] 证据一致' },
        eval: { label: '99% 忠实输出', role: '有据可查、零盲猜的企业级回答' },
      },
    },
    tiers: {
      basic: {
        summary:
          '所有 RAG 故障可归为两大类：检索遗漏（证据没召回）或合成幻觉（证据已召回，但大模型无视证据自行脑补）。',
        codeLines: [
          '# 可信 RAG 防线：拒答 + 时效过滤 + NLI 主张核验',
          'docs = filter_latest_versions(retrieve(query))',
          'if max(d.rerank_score for d in docs) < 0.65:',
          '    return "索引知识库中缺乏足够的可验证依据。"',
          'draft = llm.generate_with_inline_citations(query, docs)',
          'return nli_verify_claims(draft, docs)  # 99% 忠实 · 97% 引用精度!',
        ],
        challenge: {
          prompt:
            '在 RAG 三元组诊断中，若上下文召回高达 95%（正确文档已找回），但忠实度（Faithfulness）仅 58%，故障发生在哪一环？',
          choices: {
            synth_halluc: '合成幻觉 — 检索器已找回依据，但生成模型在缺乏 NLI 主张校验的情况下忽略证据或过度脑补',
            bad_chunk: '向量索引完全没有返回任何文档',
            bpe_bug: '分词器删除了提示词中的所有空格',
          },
          successFeedback: '正确！把上下文召回与忠实度解耦，就能一眼锁定该修检索还是修生成！',
          hintFeedback: '将上下文召回设为 90% 且关闭主张校验，观察忠实度依然偏低！',
        },
      },
      intermediate: {
        summary:
          '上下文召回跌至 50% 且未开启拒答，导致盲目幻觉率高达 47%！请提升召回（>= 80%）并启用拒答 / NLI 校验压低幻觉 <= 15%。',
        codeLines: [
          '# 遏制盲目幻觉：拒答闸门 + NLI 主张验证',
          'if top_score < MIN_CONFIDENCE_TAU:',
          '    return abstain_response(reason="low_retrieval_recall")',
          'claims = decompose_claims(answer)',
          'supported = [c for c in claims if nli_entails(context, c) > 0.8]',
          '# 将幻觉率从 47% 压低至 5% 以下!',
        ],
        challenge: {
          prompt:
            '遏制盲目幻觉：幻觉率飙升至 47%！请达成 Faithfulness >= 85% 且 Halluc Rate <= 15%。',
          successFeedback: '幻觉已被压制！拒答闸门 + NLI 主张校验将忠实度推至 85% 以上。',
          hintFeedback: '将上下文召回调至 >= 80%，开启最低分拒答闸门与 NLI 蕴含验证 + 行内引用。',
        },
      },
      advanced: {
        summary:
          '企业级 RAG 必须纵深防御：同时开启拒答闸门、NLI 蕴含 + 行内引用，以及最新优先 + 冲突防护，达成 99% 忠实度。',
        codeLines: [
          '# Staff 零幻觉 RAG 三元组审计',
          'fresh_ctx = resolve_policy_conflicts(retrieved, prefer="newest")',
          'assert max_score(fresh_ctx) >= TAU_ABSTAIN',
          'answer = generate_cited_answer(query, fresh_ctx)',
          'audit = run_nli_entailment_guard(answer, fresh_ctx)',
          'assert audit.faithfulness >= 0.95 and audit.citation_prec >= 0.95',
        ],
        challenge: {
          prompt:
            'Staff 企业可信度：全面封堵三类故障模式至 GROUNDED OPTIMAL（Faithfulness >= 95%, Cite Prec >= 95%, Halluc <= 5%）！',
          successFeedback: '企业零盲猜 RAG 达成！拒答 + 时效 + NLI 实现 99% 忠实度与 97% 引用精度。',
          hintFeedback: '保持上下文召回 >= 80%，同时开启拒答闸门、NLI + 行内引用以及最新优先 + 冲突防护。',
        },
      },
    },
  },
};
