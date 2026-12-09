export default {
  'prefill-vs-decode': {
    title: '预填充与解码硬件区间',
    summary:
      '攀登 3D GPU 屋顶线：对比算力受限的提示词预填充（TTFT）与显存带宽受限的自回归解码（TPOT），并用前缀缓存和分离部署消除互相干扰。',
    params: {
      serveArch: {
        label: '预填充 / 解码架构',
        options: { 0: '混部不分块（解码卡顿！）', 1: '分块预填充（共享 GPU）', 2: '预填充 / 解码分离部署' },
      },
      batchSize: { label: '解码批大小 (B)' },
      promptLenK: { label: '提示词长度（K Token）' },
      prefixCache: {
        label: '前缀 KV 缓存',
        options: { 0: '关闭（每次重算提示词）', 1: '前缀 KV 缓存命中' },
      },
    },
    architecture: {
      title: '分离式 LLM 推理：前缀缓存预填充池 → RDMA KV 传输 → 批处理解码池',
      nodes: {
        prefill: { label: '算力预填充池', role: '以并行 GEMM 吃满 Tensor Core 算力' },
        cache: { label: '前缀 KV 缓存', role: '跳过共享系统提示词的重复计算' },
        split: { label: 'RDMA KV 传输', role: '将 TTFT 突刺与解码 TPOT 彻底隔离' },
        decode: { label: '批处理解码池', role: '在 B 条流之间摊薄 HBM 权重读取开销' },
        eval: { label: '屋顶线 SLA 门控', role: 'TTFT <= 350ms · TPOT <= 20ms · 高利用率' },
      },
    },
    tiers: {
      basic: {
        summary:
          'LLM 推理横跨两种截然相反的硬件区间：预填充是并行 GEMM 算力受限，而解码每生成一个 Token 都要读取全部权重，属于 HBM 显存带宽受限。',
        codeLines: [
          '# Roofline 算术强度：Prefill (GEMM) vs Decode (GEMV)',
          'prefill_ai = (2 * prompt_len * d * d) / (2 * d * d)  # ~prompt_len（算力！）',
          'decode_ai  = (2 * batch_size * d * d) / (2 * d * d)   # ~batch_size（带宽！）',
          'ttft_ms = prefill_flops / gpu_peak_tflops',
          'tpot_ms = (weight_bytes + kv_bytes) / hbm_bandwidth_gbps',
          '# 批处理拉升解码 AI；前缀缓存与分离部署共同守护 TTFT 与 TPOT！',
        ],
        challenge: {
          prompt:
            '为什么单请求自回归 LLM 解码（批大小 B = 1）严重受限于 GPU HBM 显存带宽，而不是 Tensor Core 算力？',
          choices: {
            bw_bound_decode: '每生成一个 Token 都必须从 HBM 流式读取全部模型权重与 KV-Cache，却只做 1 次向量-矩阵乘，令 Tensor Core 约 90% 空转',
            cpu_bound: 'Token 生成全程在主机 CPU 上执行，不访问 GPU 显存',
            no_kv_read: '预填充完成后，解码阶段再也不会从 HBM 读取模型权重',
          },
          successFeedback: '精准命中！为单个 Token 搬运数十亿字节权重让 B=1 解码深度受限于 HBM 带宽！',
          hintFeedback: '在 3D 屋顶线上对比 B = 1（MEM-BW STARVED!）与 B = 16+ 的位置！',
        },
      },
      intermediate: {
        summary:
          '混部不分块 B=1 让 GPU 利用率停在 19% 且 TPOT 卡在 55.6 ms！请将批大小提至 >= 8 并开启分块预填充或分离部署。',
        codeLines: [
          '# 通过批处理摊薄 HBM 读取并消除预填充阻塞解码',
          'engine = ServingEngine(mode="chunked_prefill", max_num_seqs=16)',
          'assert decode_batch_size >= 8  # 将算术强度推向屋顶线拐点！',
          'assert tpot_ms <= 25.0 and gpu_util_pct >= 45',
          '# 平滑字间延迟的同时将 GPU 利用率提升三倍！',
          'print(f"TPOT={tpot_ms}ms, Util={gpu_util_pct}%")',
        ],
        challenge: {
          prompt:
            '逃离 HBM 饥饿：混部 B=1 的 TPOT 达 55.6 ms！请达成 Batch >= 8、TPOT <= 25 ms 且 GPU Util >= 45%。',
          successFeedback: '成功爬坡屋顶线！批处理 + 无卡顿预填充将 TPOT 压至 25 ms 以下。',
          hintFeedback: '切换为分块预填充或分离部署，并将解码批大小调至 >= 8。',
        },
      },
      advanced: {
        summary:
          '16K 提示词在混部 B=1 下令 TTFT 飙破 2,000 ms 且 TPOT 达 78.4 ms！请保持 Prompt >= 16K，并用分离部署 + 前缀 KV + Batch >= 12 达成 ROOFLINE OPTIMAL。',
        codeLines: [
          '# Staff 16K 提示词分离部署 + 前缀 KV 缓存方案',
          'prefill_pool = PrefillWorkers(prefix_cache=True, chunk_size=512)',
          'decode_pool  = DecodeWorkers(target_batch=16, rdma_kv_import=True)',
          'assert prompt_k >= 16 and ttft_ms <= 350 and tpot_ms <= 20',
          'assert status == "ROOFLINE OPTIMAL"',
          '# 16K 提示词实现 236ms TTFT · 12.6ms TPOT · 62% GPU 利用率！',
        ],
        challenge: {
          prompt:
            'Staff 16K 屋顶线：保持 Prompt >= 16K 并达成 ROOFLINE OPTIMAL（TTFT <= 350 ms、TPOT <= 20 ms）！',
          successFeedback: '屋顶线全面精通！分离池 + 前缀 KV + B>=12 将 16K 提示词稳控在 236 ms / 12.6 ms！',
          hintFeedback: '保持 Prompt >= 16K；选择预填充/解码分离部署、前缀 KV 缓存命中并将 Batch 调至 >= 12。',
        },
      },
    },
  },
  'quantization-fp8-int4': {
    title: '量化加速（FP8 / INT8 / INT4 / AWQ）',
    summary:
      '将 70B 模型从 140 GB FP16 压缩至单张 80 GB H100 并提速 3.4×：观察激活离群尖峰、AWQ 1% 显著通道缩放、Group-128 与 FP8 KV-Cache。',
    params: {
      quantScheme: {
        label: '权重量化方案',
        options: { 0: 'FP16 基线（140 GB）', 1: '朴素整张量 INT4（崩溃！）', 2: 'FP8 W8A8（H100 TensorCore）', 3: 'AWQ INT4 Group-128' },
      },
      groupSize: {
        label: '缩放粒度',
        options: { 0: '整张量（粗糙）', 1: 'Group-128 精细缩放' },
      },
      outlierProtect: {
        label: '离群值保护',
        options: { 0: '关闭（截断离群峰！）', 1: 'AWQ 显著 1% / SmoothQuant' },
      },
      kvQuant: {
        label: 'KV-Cache 精度',
        options: { 0: 'FP16 KV-Cache', 1: 'FP8 KV-Cache（2× 批容量）' },
      },
    },
    architecture: {
      title: '生产量化技术栈：激活离群分析 → AWQ 1% 通道缩放 → Group-128 + FP8 KV',
      nodes: {
        calib: { label: '激活离群剖析', role: '识别极端幅值的 1% 显著激活通道' },
        salient: { label: 'AWQ 通道缩放', role: '4-bit 舍入前等价缩放 W·s 与 X/s' },
        group: { label: 'Group-128 INT4', role: '将 70B 权重从 140 GB 压至 39.5 GB' },
        kernel: { label: 'Marlin + FP8 KV', role: '融合反量化 GEMM + 双倍 KV 缓存容量' },
        eval: { label: '3.39× · +0.6% PPL', role: '单张 H100 近无损部署 70B 大模型' },
      },
    },
    tiers: {
      basic: {
        summary:
          '解码速度与 HBM 读取字节数成反比。FP8 或 AWQ INT4 保护最关键的 1% 激活离群通道，把 70B 模型装进单张 80 GB GPU。',
        codeLines: [
          '# 激活感知权重量化（AWQ）+ FP8 KV-Cache',
          's = activation_rms.pow(alpha)           # 保护前 1% 显著通道',
          'W_scaled = W * s                        # 数学等价：(W*s) @ (X/s) == W @ X',
          'W_q, scales = quantize_group128_int4(W_scaled)',
          'out = marlin_fused_w4a16_gemm(X / s, W_q, scales)',
          '# 39.5 GB 显存 · 3.39x 解码提速 · 困惑度仅升 +0.6%！',
        ],
        challenge: {
          prompt:
            '为什么朴素整张量 INT4 会让困惑度飙升 +28.5%，而 AWQ 却能在 4-bit 下几乎保持 FP16 精度？',
          choices: {
            protect_outliers: '识别由巨大激活离群值驱动的约 1% 显著通道，并在舍入前采用细粒度 Group-128 缩放加以保护',
            round_zero: '把所有绝对值大于 1.0 的权重直接归零',
            skip_scales: '去掉全部缩放因子，让所有层共用同一套整数刻度',
          },
          successFeedback: '精准命中！只需保护 1% 激活显著通道即可彻底杜绝 4-bit 精度崩塌！',
          hintFeedback: '对比朴素整张量 INT4（+28.5% PPL!）与 AWQ INT4 Group-128（+0.6% PPL）！',
        },
      },
      intermediate: {
        summary:
          'FP16 70B 需要 140 GB 显存（2 张以上 GPU）！请改用 FP8 W8A8 或带离群保护的 AWQ INT4 Group-128，在 1×80 GB H100 上保持 PPL 损失 <= 1.5%。',
        codeLines: [
          '# 以 < 1.5% 困惑度代价在单张 80GB H100 上部署 70B',
          'llm = vLLM(model="Llama-70B-AWQ", quantization="awq_marlin",',
          '           kv_cache_dtype="fp8", tensor_parallel_size=1)',
          'assert vram_gb <= 80.0 and ppl_degrade_pct <= 1.5',
          '# 显卡数量减半，同时显著加速带宽受限解码！',
          'print(f"Single H100 Fit: {vram_gb} GB")',
        ],
        challenge: {
          prompt:
            '单张 80 GB 跑 70B：FP16 占了 140 GB！请达成 1×80GB = FITS 且 PPL Loss <= 1.5%。',
          successFeedback: '单卡 70B 推理已打通！显存压至 80 GB 以内且困惑度几乎无损。',
          hintFeedback: '选择 FP8 W8A8 或 AWQ INT4 Group-128（开启 Group-128 与 AWQ 显著 1%）。',
        },
      },
      advanced: {
        summary:
          '无保护朴素 INT4 令困惑度崩塌（+28.5%）！请升级至 AWQ INT4 Group-128 + 精细缩放 + AWQ 显著 1% + FP8 KV 达成 QUANT OPTIMAL（3.39×、<= 45 GB、<= 1% PPL）。',
        codeLines: [
          '# Staff 3.4x 单卡 70B 量化栈（AWQ + Group-128 + FP8 KV）',
          'cfg = QuantConfig(method="awq", bits=4, group_size=128, salient_pct=1.0)',
          'engine = Engine(weights=quantize(model_70b, cfg), kv_dtype="fp8")',
          'assert vram_gb <= 45.0 and ppl_degrade_pct <= 1.0 and decode_speedup >= 3.0',
          '# 39.5 GB 显存 · 3.39x 提速 · +0.6% PPL · QUANT OPTIMAL！',
          'assert status == "QUANT OPTIMAL"',
        ],
        challenge: {
          prompt:
            'Staff 4-Bit 精通：修复 +28.5% 离群崩塌至 QUANT OPTIMAL（VRAM <= 45 GB、Speed >= 3.0×、PPL <= 1.0%）！',
          successFeedback: '4-bit 推理全面掌握！AWQ Group-128 + 显著缩放 + FP8 KV 达成 39.5 GB、3.39× 与 +0.6% PPL！',
          hintFeedback: '选择 AWQ INT4 Group-128、Group-128 精细缩放、AWQ 显著 1% 与 FP8 KV-Cache。',
        },
      },
    },
  },
  'continuous-batching': {
    title: '连续批处理（In-Flight Batching）',
    summary:
      '观看 3D GPU 通道持续满载：用迭代级即时回收与分块预填充取代静态批处理的 68% 尾部气泡，实现 2,840+ tok/s 与 24 ms P99。',
    params: {
      schedulerMode: {
        label: '批处理调度模式',
        options: { 0: '静态批处理（等最长请求！）', 1: '迭代级连续批处理' },
      },
      chunkedPrefill: {
        label: '分块预填充搭车',
        options: { 0: '关闭（预填充卡住解码！）', 1: '分块预填充（512-tok）' },
      },
      maxBatchTokens: { label: '单步最大批 Token 预算' },
      reqSkew: {
        label: '输出长度分布',
        options: { 0: '均匀长度', 1: '10× 长度偏斜（50 vs 500 tok）' },
      },
    },
    architecture: {
      title: 'In-Flight 连续批处理：迭代级槽位回收 + 512-Tok 分块预填充',
      nodes: {
        queue: { label: '10× 偏斜请求队列', role: '50-tok 短回复与 500-tok 长回复混流' },
        iter: { label: '迭代级调度器', role: '每步即时回收 EOS 槽位并补入新请求' },
        chunk: { label: '分块预填充', role: '将 512-tok 预填充块混排进活跃解码批' },
        slot: { label: '4096 Token 预算', role: '吃满 GPU 算力且不拉爆 P99 字间延迟' },
        eval: { label: '2,841 t/s · 24ms P99', role: '仅 6% 气泡 · 静态批处理 6.7× 吞吐' },
      },
    },
    tiers: {
      basic: {
        summary:
          '静态批处理必须等整批中最慢的请求结束（68% 空转）。连续批处理在每个 Token 迭代步即时释放 EOS 槽位并插入等待队列中的新请求。',
        codeLines: [
          '# 迭代级连续批处理 + 分块预填充主循环',
          'while active_reqs or waiting_queue:',
          '    active_reqs = [r for r in active_reqs if not r.finished]  # 即时腾槽！',
          '    batch = pack_decode_plus_prefill_chunks(active_reqs, waiting_queue, budget=4096)',
          '    next_tokens = model.step_ragged_batch(batch)',
          '# 彻底消除 68% 静态填充气泡 -> 6.7x 吞吐飞跃！',
        ],
        challenge: {
          prompt:
            '在输出长度高度偏斜的真实流量下，为什么连续批处理能实现比静态批处理高 5–8× 的吞吐量？',
          choices: {
            slot_evict: '按单 Token 迭代步调度，一遇到 EOS 立即回收槽位并塞入等待请求，彻底消除整批等待栅栏',
            pad_all: '将所有短请求用空 Token 补齐到最大上下文长度',
            one_by_one: '强制 GPU 严格按 FIFO 每次只处理 1 条请求',
          },
          successFeedback: '完全正确！迭代级槽位回收直接消除了尾部空转气泡！',
          hintFeedback: '对比静态批处理（68% 气泡浪费！）与迭代级连续批处理（6%）！',
        },
      },
      intermediate: {
        summary:
          '10× 偏斜流量下静态批处理浪费 68% 槽位，吞吐跌至 466 tok/s！请开启迭代级连续批处理，使气泡 <= 20% 且吞吐 >= 2,000 t/s。',
        codeLines: [
          '# 用迭代级调度取代静态批次波次',
          'scheduler = ContinuousBatchScheduler(max_num_batched_tokens=2048)',
          'for step in engine_loop:',
          '    scheduler.evict_eos_and_admit_waiting()',
          'assert bubble_waste_pct <= 20 and throughput_tok_s >= 2000',
          '# 偏斜流量吞吐瞬间提升 >5x！',
        ],
        challenge: {
          prompt:
            '戳破静态气泡：68% 槽位被白白浪费！请开启连续批处理达成 Waste <= 20% 且 Throughput >= 2,000 t/s。',
          successFeedback: '静态气泡清零！连续调度器将吞吐推上 2,300 tok/s 以上。',
          hintFeedback: '将批处理调度模式切换为迭代级连续批处理。',
        },
      },
      advanced: {
        summary:
          '静态批处理 + 不分块 + 512 预算将吞吐压至 284 tok/s 且 P99 飙到 145 ms！请开启连续批处理 + 分块预填充 + 2048–6144 预算达成 BATCHING OPTIMAL。',
        codeLines: [
          '# Staff vLLM / Sarathi-Serve 生产调度调优',
          'cfg = EngineArgs(enable_chunked_prefill=True, max_num_batched_tokens=4096)',
          '# 将 512-tok 预填充块与活跃解码流融合打包！',
          'assert bubble_waste_pct <= 8 and p99_itl_ms <= 30.0',
          'assert throughput_tok_s >= 2500',
          '# 2,841 tok/s · 24.0 ms P99 ITL · 6% 气泡 · BATCHING OPTIMAL！',
        ],
        challenge: {
          prompt:
            'Staff 调度精通：修复 145 ms 卡顿与 284 t/s 龟速至 BATCHING OPTIMAL（吞吐 >= 2,500 t/s、P99 ITL <= 30 ms）！',
          successFeedback: '连续批处理全面掌控！分块预填充 + 2048–6144 预算达成 2,841 t/s 与 24 ms P99！',
          hintFeedback: '开启迭代级连续批处理、分块预填充（512-tok），并将单步最大 Token 调至 2048–6144。',
        },
      },
    },
  },
  'paged-attention': {
    title: 'PagedAttention 与块映射表',
    summary:
      '观看类操作系统虚拟内存的 3D 块映射表将 16-Token KV 页分散装入 HBM：把 68% 碎片浪费降至 3.5%，并通过写时复制共享系统前缀。',
    params: {
      kvAllocMode: {
        label: 'KV-Cache 分配器',
        options: { 0: '连续最大长度预留（68% 浪费！）', 1: 'PagedAttention 虚拟分页块' },
      },
      blockSizeTok: {
        label: 'KV 分页块大小',
        options: { 0: '16 Token / 页（3.5% 浪费）', 1: '256 Token / 页（24% 浪费）' },
      },
      prefixCow: {
        label: '写时复制前缀共享',
        options: { 0: '关闭（重复存储提示词）', 1: '开启（引用计数共享页）' },
      },
      concurrentReqs: { label: '当前并发请求数' },
    },
    architecture: {
      title: 'vLLM PagedAttention：逻辑 KV 块 → 块映射表 → 非连续物理 HBM + 写时复制',
      nodes: {
        logical: { label: '逻辑 KV 视图', role: '每条请求看似连续的 Token 索引空间' },
        table: { label: '请求块映射表', role: '将逻辑页 i 映射到任意物理 HBM 页帧' },
        pool: { label: '16-Tok 物理页池', role: '按需分配 · 内部碎片率仅 3.5%' },
        cow: { label: '前缀写时复制', role: '通过引用计数跨请求共享系统提示词帧' },
        eval: { label: '122 并发上限 (5.5×)', role: '零外部碎片 · 节省 42% 前缀显存' },
      },
    },
    tiers: {
      basic: {
        summary:
          'PagedAttention 借鉴操作系统虚拟分页，将每条请求的 KV-Cache 切为固定 16-Token 页并分散存于 HBM，把显存浪费从 68% 压至 4% 以下。',
        codeLines: [
          '# PagedAttention：OS 虚拟分页 + 写时复制前缀共享',
          'block_table[req_id] = [phys_shared_p0, phys_shared_p1, alloc_free_block()]',
          'for logical_blk, phys_id in enumerate(block_table[req_id]):',
          '    k_blk, v_blk = physical_kv_pool[phys_id]  # 非连续聚集读取！',
          '    attn_out = paged_attention_kernel(q, k_blk, v_blk)',
          '# KV 碎片浪费从 68% 降至 3.5%，并发容量暴涨 5.5x！',
        ],
        challenge: {
          prompt:
            'PagedAttention 是如何消除连续预分配高达 ~68% 的 KV-Cache 显存浪费的？',
          choices: {
            virtual_pages: '将 KV-Cache 切分为固定小页并通过逻辑到物理块映射表按需分配，消除预留尾部与外部碎片',
            shrink_heads: '在部署前直接删除 70% 的 Transformer 注意力头',
            disk_swap: '把每个 Token 的 KV 向量直接写入固态硬盘而非 GPU HBM',
          },
          successFeedback: '精准命中！虚拟块映射表既消除了碎片，又顺带解锁了写时复制前缀共享！',
          hintFeedback: '对比连续最大长度预留（68% 浪费！）与 PagedAttention 虚拟分页块（3.5%）！',
        },
      },
      intermediate: {
        summary:
          '连续预分配并发上限仅 22，32 条请求立刻 OOM！请切换为 PagedAttention 虚拟分页块（16-tok 页），实现健康显存池且浪费 <= 5%。',
        codeLines: [
          '# 从连续预分配切换为 PagedAttention（16-tok 分页）',
          'kv_mgr = PagedBlockManager(block_size=16, num_gpu_blocks=4096)',
          'for req in active_32_reqs:',
          '    kv_mgr.allocate_on_demand(req)  # 仅按需分配 16-tok 页帧',
          'assert not kv_oom and frag_waste_pct <= 5.0',
          '# 同样显存上并发上限从 22 跃升至 84+！',
        ],
        challenge: {
          prompt:
            '解决连续 KV OOM：32 条请求撑爆了 22 槽池！开启 PagedAttention 达成 Healthy 且 Waste <= 5%。',
          successFeedback: 'KV 碎片已根治！16-Token 页帧以仅 3.5% 浪费轻松承载全部 32 条请求。',
          hintFeedback: '将 KV-Cache 分配器切换为 PagedAttention 虚拟分页块（保持 16 Token / 页）。',
        },
      },
      advanced: {
        summary:
          '96 并发智能体会撑爆连续分配和 256-Token 大页！请保持并发 >= 96，同时开启 PagedAttention + 16-Tok 页 + 写时复制前缀共享达成 PAGED OPTIMAL。',
        codeLines: [
          '# Staff 96 智能体高并发 KV 池（16-Tok 页 + 前缀 CoW）',
          'cfg = CacheConfig(block_size=16, enable_prefix_caching=True)',
          'pool = PagedKVPool(cfg)  # 引用计数共享 4K 系统提示词页帧',
          'assert concurrent_reqs >= 96 and max_batch >= 120 and frag_waste <= 4.0',
          '# 122 并发上限 · 3.5% 碎片 · 42% 前缀节省 · PAGED OPTIMAL！',
          'assert status == "PAGED OPTIMAL"',
        ],
        challenge: {
          prompt:
            'Staff 96 智能体高并发：保持并发 >= 96 并达成 PAGED OPTIMAL（KV Pool Healthy、碎片浪费 <= 4%）！',
          successFeedback: 'PagedAttention 全面精通！16-Token 虚拟帧 + 前缀写时复制稳稳撑起 122 并发！',
          hintFeedback: '保持并发 >= 96；开启 PagedAttention、16 Token / 页与写时复制前缀共享。',
        },
      },
    },
  },
  'speculative-decoding': {
    title: '投机解码与并行验证',
    summary:
      '观察高速 3D 草稿模型一次性提议 γ 个 Token，由大模型在单次并行前向中严格校验：调优接受率 α 与步长 γ，实现 2.76× 数学无损加速。',
    params: {
      draftPolicy: {
        label: '草稿提议模型',
        options: { 0: '无（自回归 1.0×）', 1: '未对齐弱草稿（α = 0.25）', 2: '对齐小模型 / EAGLE（α = 0.82）' },
      },
      gammaK: { label: '投机前瞻步长 (γ)' },
      exactVerify: {
        label: '验证采样策略',
        options: { 0: '贪心近似（分布偏移！）', 1: '精确修正拒绝采样' },
      },
    },
    architecture: {
      title: '无损投机解码：快速草稿 γ → 1 次并行目标验证 → 精确拒绝采样',
      nodes: {
        draft: { label: '对齐草稿 (γ=5)', role: '小模型 / EAGLE 低开销提议 5 个 Token' },
        target: { label: '1× 目标并行验证', role: '1 次 HBM 扫描同时评估 γ+1 个位置' },
        verify: { label: '精确拒绝门控', role: '以 min(1, p/q) 接受 — 零分布漂移' },
        bonus: { label: '免费奖励 Token', role: '单步期望产出 3.87 个有效 Token' },
        eval: { label: '2.76× 无损加速', role: '数学上严格保持目标分布 p(x)' },
      },
    },
    tiers: {
      basic: {
        summary:
          '投机解码利用解码期闲置的 Tensor Core 算力：小草稿先猜 γ 个 Token，大模型单次并行打分并用精确拒绝采样保证输出分布与原模型完全一致。',
        codeLines: [
          '# 基于精确修正拒绝采样的无损投机解码',
          'draft_toks, q = draft_model.propose(ctx, gamma=5)',
          'p = target_model.forward_parallel(ctx + draft_toks)  # 仅 1 次 HBM 扫描！',
          'for x_i, p_i, q_i in zip(draft_toks, p, q):',
          '    if rand() < min(1.0, p_i[x_i] / q_i[x_i]): accept(x_i)',
          '    else: emit(sample(norm(relu(p_i - q_i)))); break  # 严格保持 p(x)！',
        ],
        challenge: {
          prompt:
            '为什么投机解码能将 70B 大模型加速 2.5–3×，同时在数学上保持零输出质量损失？',
          choices: {
            parallel_verify: '并行验证 γ 个草稿 Token 复用与 1 个 Token 相同的 HBM 权重扫描，而修正拒绝采样严格保证最终分布恒等于目标 p(x)',
            lower_precision: '每一步都将目标模型转成 1-bit 二值权重运行',
            skip_target: '每生成 100 个 Token 才调用一次大模型，中间完全不校验',
          },
          successFeedback: '精准命中！并行验证填满闲置算力，修正拒绝采样严格守住目标分布 p(x)！',
          hintFeedback: '对比自回归 1.0× 与对齐小模型 / EAGLE γ=5 + 精确拒绝采样（2.76× 无损）！',
        },
      },
      intermediate: {
        summary:
          '纯自回归解码卡在 1.0×！请启用对齐草稿模型与精确拒绝采样，达成无损且提速 >= 2.2×。',
        codeLines: [
          '# 开启对齐草稿投机解码（EAGLE / 蒸馏 1B 草稿）',
          'engine = SpeculativeEngine(target="70B", draft="EAGLE-70B", gamma=5)',
          'out = engine.generate(prompt, exact_rejection=True)',
          'assert out.lossless and out.wall_speedup_x >= 2.2',
          '# 单流交互延迟提速近 3 倍！',
          'print(f"Lossless Speedup={out.wall_speedup_x}x")',
        ],
        challenge: {
          prompt:
            '打破 1.0× 自回归墙：启用对齐投机解码达成 Exact Target = Lossless 且 Wall Speedup >= 2.2×。',
          successFeedback: '投机加速已上线！无损提速成功突破 2.5×。',
          hintFeedback: '选择对齐小模型 / EAGLE (α = 0.82) 并保持精确修正拒绝采样开启。',
        },
      },
      advanced: {
        summary:
          '未对齐弱草稿（α=0.25）+ 过度前瞻 γ=12 + 近似校验既导致分布漂移又减速至 0.68×！请调为对齐草稿、γ=4–7 与精确拒绝达成 SPECULATIVE OPTIMAL。',
        codeLines: [
          '# Staff 投机调优：甜点前瞻 γ=5 + 精确拒绝采样',
          'alpha = measure_draft_acceptance(draft, target)  # 必须 >= 0.75！',
          'gamma_opt = argmax_k(expected_tokens(alpha, k) / (1 + k * c_draft))',
          'assert gamma_opt in range(4, 8) and exact_rejection is True',
          'assert wall_speedup_x >= 2.6 and lossless is True',
          '# 2.76x 实测加速 · 3.87 E[Tok/Step] · 无损 · SPECULATIVE OPTIMAL！',
        ],
        challenge: {
          prompt:
            'Staff 投机调优：修复 0.68× 倒退与分布偏移至 SPECULATIVE OPTIMAL（Lossless、Wall Speedup >= 2.6×）！',
          successFeedback: '投机解码全面精通！对齐草稿 + γ=4–7 + 精确校验实现 2.76× 无损提速！',
          hintFeedback: '选择对齐小模型 / EAGLE、精确修正拒绝采样，并将前瞻 γ 调至 4–7。',
        },
      },
    },
  },
  'latency-throughput-routing': {
    title: '延迟、吞吐权衡与智能路由',
    summary:
      '驾驭 3D 帕累托前沿：融合语义缓存、8B→70B 置信级联、KV 队列自动扩缩容与拐点批大小，在 SLA 内将推理成本降低 6.8×。',
    params: {
      routingTier: {
        label: '模型路由策略',
        options: { 0: '全流量直连 70B ($2.85/1M)', 1: '复杂度路由 + 8B→70B 级联' },
      },
      semanticCache: {
        label: '语义与前缀缓存',
        options: { 0: '关闭（重复查询重算）', 1: '语义 + 提示词前缀缓存' },
      },
      autoscaleMetric: {
        label: '自动扩缩容触发指标',
        options: { 0: '宿主机 CPU %（无视 KV 队列！）', 1: 'KV-Cache % + 排队深度' },
      },
      targetBatch: { label: '目标批处理运行点' },
    },
    architecture: {
      title: '帕累托 LLM 网关：语义缓存 → 8B→70B 级联 → 拐点批处理 → KV 队列扩缩容',
      nodes: {
        cache: { label: '语义缓存层', role: '32% 高频查询 <15ms 零 GPU 成本命中' },
        router: { label: '复杂度路由器', role: '将 75% 简单请求分流至高速 8B 模型' },
        cascade: { label: '8B→70B 级联', role: '低置信度回答自动升级至 70B 兜底' },
        scale: { label: 'KV 队列扩缩容', role: 'KV 占满 75% 即扩容，杜绝 SLA 超时' },
        eval: { label: '$0.42/1M · 87ms P95', role: '成本降 6.8× · 96% 质量 · SLA 达标' },
      },
    },
    tiers: {
      basic: {
        summary:
          '生产 LLM 网关通过语义缓存拦截重复请求、8B→70B 置信级联削减约 80% 算力开销，并基于 GPU KV-Cache 压力自动扩缩容，整体前移帕累托前沿。',
        codeLines: [
          '# 帕累托最优 LLM 网关：语义缓存 + 8B->70B 置信级联',
          'if (hit := semantic_cache.lookup(query, sim>=0.96)): return hit',
          'ans, conf = fast_8b_pool.generate_with_logprob(query)',
          'if conf < 0.82: ans = frontier_70b_pool.generate(query)  # 级联升级！',
          'autoscale_on(metrics=["gpu_kv_cache_pct", "num_waiting_reqs"])',
          '# 成本从 $2.85 降至 $0.42 / 1M，P95 仅 87ms 且质量 96%！',
        ],
        challenge: {
          prompt:
            '生产级 LLM 网关如何在 P95 延迟低于 250 ms 且质量保持 ~96% 的前提下，将推理成本削减约 6 倍？',
          choices: {
            cascade_cache: '融合语义/前缀缓存与基于置信度的 8B→70B 级联路由，并按 GPU KV-Cache 使用率与排队深度弹性扩容',
            always_largest: '把 100% 请求固定以 128 批大小全发往 70B 模型',
            cpu_autoscale: '关闭缓存并仅在宿主机 CPU 超过 90% 时扩容 GPU 副本',
          },
          successFeedback: '完全正确！缓存 + 8B→70B 级联 + KV 感知扩缩容直接改写了整条帕累托前沿！',
          hintFeedback: '对比全流量直连 70B（$2.85/1M）与复杂度路由 + 语义缓存（$0.42/1M）！',
        },
      },
      intermediate: {
        summary:
          '批大小 64 且全发 70B 导致成本 $2.85/1M 并突破 250 ms SLA（646 ms）！请开启级联路由并将目标批大小降至 <= 32，实现 SLA 达标且成本 <= $0.70/1M。',
        codeLines: [
          '# 级联路由 + 拐点批大小：成本降 5 倍并修复 250ms SLA',
          'gateway = Router(fast_tier="8B", fallback="70B", conf_thresh=0.82)',
          'pool.set_target_batch(24)  # 停留在 P95 延迟飙升拐点左侧！',
          'assert cost_per_1m_usd <= 0.70 and p95_ttft_ms <= 250',
          '# 保持 96% 质量的同时砍掉约 80% 月度 GPU 账单！',
          'print(f"Cost=${cost_per_1m_usd}/1M, P95={p95_ttft_ms}ms")',
        ],
        challenge: {
          prompt:
            '修复 $2.85/1M 高成本与 SLA 违约：开启级联并调优批大小，达成 Cost <= $0.70/1M 且 250ms SLA = PASS。',
          successFeedback: 'SLA 恢复且成本骤降！级联路由 + 拐点批处理成功将成本压至 $0.70/1M 以下。',
          hintFeedback: '选择复杂度路由 + 8B→70B 级联并将目标批大小调至 <= 32。',
        },
      },
      advanced: {
        summary:
          '纯 70B + 无缓存 + CPU 扩容 + 批大小 64 令 P95 飙至 926 ms 且成本 $2.85/1M！请同时启用全部 4 项帕累托杠杆达成 PARETO OPTIMAL。',
        codeLines: [
          '# Staff 全球 LLM 网关（PARETO OPTIMAL: $0.42/1M · 87ms P95）',
          'gw = LLMGateway(cache="semantic+prefix", cascade="8B->70B")',
          'hpa = Autoscaler(metric="vllm:gpu_cache_usage_perc", target=0.75)',
          'gw.set_batch_knee(24)  # 避开 >32 的排队延迟悬崖',
          'assert cost_per_1m_usd <= 0.50 and p95_ttft_ms <= 180',
          '# $0.42/1M · 87ms P95 TTFT · 96% 质量 · PARETO OPTIMAL！',
        ],
        challenge: {
          prompt:
            'Staff 帕累托前沿：修复 926 ms CPU 滞后与 $2.85/1M 瓶颈至 PARETO OPTIMAL（Cost <= $0.50/1M、P95 TTFT <= 180 ms）！',
          successFeedback: '帕累托前沿全面精通！级联 + 语义缓存 + KV 扩缩容 + 批 <= 32 达成 $0.42/1M 与 87 ms！',
          hintFeedback: '开启 8B→70B 级联、语义缓存、KV-Cache % + 排队深度扩容，并将目标批调至 <= 32。',
        },
      },
    },
  },
};
