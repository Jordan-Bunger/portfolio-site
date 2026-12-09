export default {
  'scaled-dot-product-attention': {
    title: '缩放点积与多头自注意力',
    summary:
      '在 3D 神经注意力晶格中实时观察 Q、K、V 张量，切换 1/√d_k 缩放与因果掩码，并量化 Softmax 熵与 KV 缓存开销。',
    params: {
      dK: { label: '单头维度 (d_k)' },
      numHeads: { label: '注意力头数 (h)' },
      temperature: { label: 'Softmax 温度 (τ)' },
      causalMask: {
        label: '因果掩码',
        options: { 1: '因果（解码器）', 0: '双向（编码器）' },
      },
      applyScale: {
        label: '1 / √d_k 缩放',
        options: { 1: '开启（已缩放）', 0: '关闭（原始点积）' },
      },
    },
    architecture: {
      title: '多头 Transformer 注意力模块',
      nodes: {
        qkv: { label: '线性投影 Q / K / V + RoPE', role: '将隐藏维拆分为 h 个头' },
        scores: { label: '缩放矩阵乘 QKᵀ/√d_k', role: '词元两两相关性矩阵' },
        mask: { label: '因果 / 填充掩码', role: '为非法位置叠加 -∞' },
        softmax: { label: '安全 Softmax 与 Dropout', role: '行概率单纯形 Δ^(N-1)' },
        concat: { label: 'A·V 拼接 → W_O + 归一化', role: '汇入残差主流' },
      },
    },
    tiers: {
      basic: {
        summary:
          '注意力机制让每个词元通过 Query (Q) 与 Key (K) 的相似度打分，经 Softmax 归一化后动态加权聚合 Value (V)。',
        codeLines: [
          '# 基础缩放点积注意力 (PyTorch)',
          'Q, K, V = x @ W_q, x @ W_k, x @ W_v      # 词元线性投影',
          'scores = Q @ K.transpose(-2, -1)         # 两两点积相似度',
          'scores = scores / math.sqrt(d_k)         # 保持方差约 1.0',
          'scores = scores.masked_fill(mask, -inf)  # 因果掩码（可选）',
          'attn = torch.softmax(scores, dim=-1)     # 行权重之和为 1',
          'out = attn @ V                           # 加权聚合 Value 上下文',
        ],
        challenge: {
          prompt: '为什么 Transformer 在 Softmax 之前要将 Q·Kᵀ 除以 √d_k？',
          choices: {
            speed: '为了将矩阵乘法的浮点运算量减半',
            variance: '为了抵消 O(d_k) 的点积方差增长，防止 Softmax 饱和导致梯度消失',
            mask: '为了自动实现自回归因果掩码',
          },
          successFeedback:
            '完全正确！若 q, k ~ N(0, 1)，则 Var(q·k) = d_k；除以 √d_k 可恢复单位方差并保持健康梯度。',
          hintFeedback:
            '试着在 d_k = 64 时关闭 1/√d_k 缩放，观察 Peak Attn % 迅速逼近饱和！',
        },
      },
      intermediate: {
        summary:
          '多头注意力映射到 h 个并行子空间实现分工（句法、指代、归纳），因果掩码防止解码阶段泄露未来词元。',
        codeLines: [
          '# 带分头机制的多头自注意力',
          'q, k, v = split_heads(x @ W_qkv, num_heads=h)',
          'logits = torch.einsum("bhid,bhjd->bhij", q, k)',
          'logits = logits / (math.sqrt(d_k) * temperature)',
          'if causal: logits = logits.masked_fill(triu_mask, -1e9)',
          'weights = F.softmax(logits, dim=-1)      # 注意力熵 H(p)',
          'out = merge_heads(weights @ v) @ W_o     # 输出投影',
        ],
        challenge: {
          prompt:
            '修复流水线：当前未启用缩放！请开启 1/√d_k 并调节温度 τ，使因果模式下的平均熵 H 处于 0.90 到 1.65 bits 之间。',
          successFeedback:
            '校准成功！恢复 1/√d_k 缩放与适中温度既避免了梯度坍缩，又保持清晰聚焦。',
          hintFeedback:
            '开启 1/√d_k 缩放、保持因果掩码开启，并将温度调至 0.9–1.3 区间。',
        },
      },
      advanced: {
        summary:
          '长上下文场景下 KV 缓存按 O(2 · L · h_kv · d_k · bytes) 增长；GQA/MQA 与 FlashAttention SRAM 分块计算消除 HBM 带宽瓶颈。',
        codeLines: [
          '# 显存感知 GQA 注意力与 KV 缓存预算核算',
          'q, k, v = project_gqa(x, n_heads=h, n_kv_heads=h_kv)',
          'scores = (q @ k.transpose(-2, -1)) / (math.sqrt(d_k) * tau)',
          '# FlashAttention 在 SRAM 中分块计算，不落盘 N×N 到 HBM',
          'm_i = torch.maximum(m_prev, scores.max(dim=-1).values)',
          'attn = safe_online_softmax(scores, m_i, causal=causal)',
          'kv_bytes_per_tok = 2 * h_kv * d_k * 2  # FP16 K+V 缓存',
        ],
        challenge: {
          prompt:
            '系统优化挑战：保持 1/√d_k 与因果掩码开启、头数 >= 4，同时将 KV / Tok 控制在 ≤ 256 B。',
          successFeedback:
            '显存预算达标！合理平衡头数与 d_k 可显著降低高吞吐解码时的 KV 带宽压力。',
          hintFeedback:
            '开启 1/√d_k 与因果掩码，保持 Heads >= 4，调低 d_k 直至 KV / Tok ≤ 256 B。',
        },
      },
    },
  },
  'bpe-unigram-tokenization': {
    title: 'BPE 与 Unigram 分词机制',
    summary:
      '观察 UTF-8 字节逐层合并为 3D BPE 子词金字塔，对比词级 OOV 崩溃与字符级膨胀，调优 128K 多语言词表与单数字切分。',
    params: {
      algo: {
        label: '分词策略',
        options: { 0: '字符级（无合并）', 1: '词级（OOV <unk>！）', 2: '字节级 BPE（GPT/Llama）' },
      },
      vocabK: { label: '词表大小 (K)' },
      langMix: {
        label: '文本语料',
        options: { 0: '纯英文散文', 1: '多语言 + 代码 + Emoji' },
      },
      digitSplit: {
        label: '数字切分规则',
        options: { 0: '贪心多位数字（1234→123+4）', 1: '单数字切分（Llama-3）' },
      },
    },
    architecture: {
      title: '字节级 BPE 预分词器、合并金字塔与词嵌入表',
      nodes: {
        pretok: { label: '正则预分词器', role: '隔离空白字符并强制单数字独立切分' },
        bytes: { label: '256 UTF-8 字节基底', role: '保证任意输入 0% <unk> 零未知词' },
        merge: { label: '128K BPE 合并表', role: '跨多语言与代码高效压缩子词长度' },
        embed: { label: '嵌入矩阵 [V×D]', role: '权衡词表显存与注意力序列长度²开销' },
        eval: { label: 'Token ID 序列流', role: '紧凑且无 OOV 的大模型输入流' },
      },
    },
    tiers: {
      basic: {
        summary:
          '字节级 BPE 从 256 个 UTF-8 字节起步（0% <unk>），不断合并高频子词对，同时避免词级 OOV 崩溃与字符级序列暴涨。',
        codeLines: [
          '# tiktoken / Llama-3 字节级 BPE + 单数字切分正则',
          'import tiktoken',
          'enc = tiktoken.get_encoding("o200k_base")  # 200K 多语言 BPE',
          'ids = enc.encode("Transformer 2026 🚀 日本語")  # 0% <unk>!',
          'fertility = len(ids) / 4  # 跨语言与符号的紧凑子词切分',
          'assert enc.decode(ids) == "Transformer 2026 🚀 日本語"',
        ],
        challenge: {
          prompt:
            '为什么现代大语言模型（GPT-4、Llama 3、Qwen）普遍采用字节级 BPE，而不是词级或纯字符级分词？',
          choices: {
            byte_bpe: '字节级 BPE 通过 UTF-8 字节兜底保证 0% <unk>，同时合并高频子词以保持序列紧凑短小',
            fixed_len: '词级分词在算法上完全无法处理英文空格和标点符号',
            no_embed: '字节级 BPE 可以彻底省去大模型的词嵌入查找表',
          },
          successFeedback: '正确！UTF-8 字节兜底消灭了 <unk>，而子词合并大幅压低了二次注意力成本！',
          hintFeedback: '对比词级（OOV <unk>!）、字符级（SEQ BLOAT!）与字节级 BPE 的指标差异！',
        },
      },
      intermediate: {
        summary:
          '字符级编码让繁衍度（Fertility）飙升至 5.4 token/词（约 18.7 倍注意力开销！）。请切换字节级 BPE 且词表 >= 64K。',
        codeLines: [
          '# 用 64K–128K 字节级 BPE 替换臃肿的字符级分词',
          'from tokenizers import Tokenizer, models, trainers, pre_tokenizers',
          'tok = Tokenizer(models.BPE())',
          'tok.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)',
          'tok.train(files, trainers.BpeTrainer(vocab_size=65536))',
          '# 序列长度缩短约 4 倍 -> 二次注意力算力直降约 16 倍!',
        ],
        challenge: {
          prompt:
            '消除序列膨胀：字符级达到 5.4 tok/w！请达成 OOV = 0% 且 Fertility <= 1.45 tok/w。',
          successFeedback: '序列成功压缩！字节级 BPE 将繁衍度压至 1.45 tok/w 以下且无任何 <unk>。',
          hintFeedback: '切换为字节级 BPE，并将词表大小调高至 >= 64K。',
        },
      },
      advanced: {
        summary:
          '在多语言+代码+Emoji 语料下，32K 词表会导致高繁衍度（>2.3），贪心数字切分破坏算术对齐。请升级至 128K 字节 BPE + 单数字切分。',
        codeLines: [
          '# Llama-3 / Qwen 128K 多语言字节 BPE + 单数字切分',
          'PAT_STR = r"(?i:\'s|\'t|\'re|\'ve|\'m|\'ll|\'d)|[^\\r\\n\\p{L}\\p{N}]?\\p{L}+|\\p{N}{1}|..."',
          '# \\p{N}{1} 强制 1 位数字 = 1 个 Token -> 进位与数位严格对齐!',
          'vocab_size = 128_256  # 将中日韩/代码繁衍度从 2.5 降至 1.38 tok/w',
          'tokens = bpe_encode(multilingual_code_prompt, pat=PAT_STR)',
          '# 0% <unk> · 1.38 tok/w · 96% 数字数位对齐率!',
        ],
        challenge: {
          prompt:
            'Staff 多语言分词器：在多语言 + 代码 + Emoji 下，将词级 + 贪心数字修复为 LLAMA-3 OPTIMAL（0% OOV, Fertility <= 1.45, 数字对齐 >= 95%）！',
          successFeedback: 'Llama-3 级分词器就绪！128K 字节 BPE + 单数字切分达成 0% OOV、1.38 tok/w 与 96% 对齐。',
          hintFeedback: '保持多语言 + 代码 + Emoji 语料，选择字节级 BPE、词表 128K 与单数字切分。',
        },
      },
    },
  },
  'positional-rope-alibi': {
    title: '正弦、RoPE 旋转与 ALiBi 位置编码',
    summary:
      '观察 Q/K 向量在 3D 复平面 RoPE 相量时钟上旋转，见证学习绝对位置在 4K 越界崩溃，并用高基底 θ RoPE + YaRN 解锁 128K 长上下文。',
    params: {
      posMethod: {
        label: '位置编码方式',
        options: { 0: '学习绝对位置（GPT-2）', 1: 'ALiBi 线性偏置', 2: 'RoPE 旋转相位' },
      },
      ropeBaseK: { label: 'RoPE 基底 θ (K)' },
      ctxLenK: { label: '上下文长度 (K)' },
      yarnOn: {
        label: 'YaRN / NTK 缩放',
        options: { 0: '关闭（原生外推）', 1: '开启（YaRN / NTK 扩展）' },
      },
    },
    architecture: {
      title: '复平面 RoPE 相量、相对内积几何与 YaRN 长上下文外推',
      nodes: {
        freq: { label: 'θ = 500K 频带', role: '按几何级数分布的旋转频率谱 θᵢ' },
        rotate: { label: '复平面旋转 R_m', role: '将每对 (q, k) 旋转 m·θᵢ 弧度' },
        dot: { label: '相对内积 qᵀR_(n−m)k', role: '注意力分数严格依赖相对距离 (m − n)' },
        yarn: { label: 'YaRN 分频缩放', role: '拉伸低频长波同时保持高频局部无混叠' },
        eval: { label: '128K 大海捞针闸门', role: '128K 全程 96% 关键信息召回率' },
      },
    },
    tiers: {
      basic: {
        summary:
          '自注意力本身对序列顺序不敏感。RoPE 在复平面上成对旋转 (q, k)，让点积自然且严格地只取决于相对位移 (m − n)。',
        codeLines: [
          '# 复数形式的旋转位置编码 RoPE (PyTorch)',
          'freqs = 1.0 / (rope_base ** (torch.arange(0, d_k, 2) / d_k))',
          'angles = torch.outer(positions, freqs)   # m * theta_i',
          'cis = torch.polar(torch.ones_like(angles), angles)  # e^(i*m*theta)',
          'q_rot = torch.view_as_real(torch.view_as_complex(q) * cis)',
          'k_rot = torch.view_as_real(torch.view_as_complex(k) * cis)',
        ],
        challenge: {
          prompt:
            '为什么 RoPE（旋转位置编码）能直接在 Q·Kᵀ 点积内部精确表达相对距离 (m − n)？',
          choices: {
            rot_rel: '将 q_m 旋转 mθ 且 k_n 旋转 nθ 后，内积 (R_m q)ᵀ(R_n k) = qᵀ R_(n−m) k 严格只依赖相对位移 (m − n)',
            add_bias: 'RoPE 往每一个 Value 向量 V 上加上了一个固定的标量偏置',
            drop_q: 'RoPE 删除了 Query 线性投影矩阵，让 Key 向量直接互算相似度',
          },
          successFeedback: '正确！正交旋转矩阵满足 R_mᵀ R_n = R_(n−m)，天然注入精确的相对距离几何！',
          hintFeedback: '对比学习绝对位置（超 4K 崩溃）与 RoPE 旋转相位下的 Relative = YES！',
        },
      },
      intermediate: {
        summary:
          '学习绝对位置编码超过训练上限 4K 会直接越界崩溃（16K → IndexError！）。请切换为相对编码 RoPE 或 ALiBi 以平滑外推。',
        codeLines: [
          '# 修复 4K 越界崩溃：用 RoPE / ALiBi 替换学习绝对表 W_pos',
          '# 绝对表: x = tok_emb(ids) + pos_emb(pos)  # len > 4096 立即报错!',
          'freqs = compute_rope_freqs(dim=d_k, base=100_000, max_seq=32_768)',
          'q, k = apply_rotary_emb(q, k, freqs[:seq_len])',
          '# 零 IndexError 越界，16K+ 上下文困惑度平滑稳定!',
          'attn = F.scaled_dot_product_attention(q, k, v, is_causal=True)',
        ],
        challenge: {
          prompt:
            '修复 16K 崩溃：学习绝对位置在 16K 越界报错！保持上下文 >= 16K，达成无崩溃且 PPL <= 8.5。',
          successFeedback: '外推已解锁！相对位置编码打破了 4K 硬上限并稳住了 16K 困惑度。',
          hintFeedback: '保持上下文 >= 16K，选择 ALiBi 或 RoPE（Base θ >= 50K 或开启 YaRN）。',
        },
      },
      advanced: {
        summary:
          '使用 θ = 10K 强推至 128K 会导致高频相位混叠崩塌。将基底升至 θ = 500K（Llama-3）并开启 YaRN 分频缩放，达成 96% 128K 大海捞针召回！',
        codeLines: [
          '# Staff 128K 长上下文 RoPE：基底 θ=500K + YaRN 分频缩放',
          'rope_theta = 500_000.0  # Llama-3 / Qwen 长上下文旋转基底',
          'yarn_freqs = apply_yarn_ramp(base_freqs, scale_factor=32.0)',
          '# 保持高频局部句法锐利，同时平滑拉长低频全局波长!',
          'q, k = apply_rotary_emb(q, k, yarn_freqs[:131_072])',
          '# 128K 上下文：PPL = 6.1 · 大海捞针召回率 = 96%!',
        ],
        challenge: {
          prompt:
            'Staff 128K 扩展：在上下文 = 128K 下修复 θ=10K 相位崩塌，达成 128K ROPE OPTIMAL（PPL <= 6.8, Needle Recall >= 92%）！',
          successFeedback: '128K RoPE 达成最优！高 θ 基底 + YaRN 消除混叠，取得 96% 大海捞针召回。',
          hintFeedback: '保持上下文 = 128K，选择 RoPE、提高基底 θ >= 250K 并开启 YaRN / NTK 缩放。',
        },
      },
    },
  },
  'causal-masking-gqa-mqa': {
    title: '因果掩码、MQA 与 GQA',
    summary:
      '将下三角因果掩码与 3D Query→KV 头分组共享（MHA 32:32 → GQA 32:8/4 → MQA 32:1）联立可视化，在 80 GB H100 上跑满 Batch 128。',
    params: {
      maskMode: {
        label: '注意力掩码',
        options: { 0: '双向（未来信息泄漏！）', 1: '因果下三角掩码' },
      },
      attnVariant: {
        label: 'KV 头共享（32 Q）',
        options: { 0: 'MHA（32 KV · 1×）', 1: 'GQA-8（8 KV · 4×）', 2: 'GQA-4（4 KV · 8×）', 3: 'MQA（1 KV · 32×）' },
      },
      batchSize: { label: '并发批次大小 (B)' },
    },
    architecture: {
      title: '分组查询注意力 (GQA) 扇入共享与自回归因果掩码',
      nodes: {
        qkv: { label: '32 Q / H_kv K,V 投影', role: '非对称 K/V 投影大幅缩减参数与缓存' },
        group: { label: 'GQA 分组扇入', role: '每 4–8 个 Query 头共享 1 个 KV 头' },
        mask: { label: '因果 Triu(-∞) 掩码', role: '彻底封堵 j > i 的未来 Token 偷看' },
        cache: { label: '8 倍精简 KV 缓存', role: '80 GB H100 轻松容纳 Batch 128' },
        eval: { label: 'Llama-3 推理闸门', role: '以 GQA 显存换取接近 MHA 的质量' },
      },
    },
    tiers: {
      basic: {
        summary:
          '因果掩码阻止解码器偷看未来。分组查询注意力（GQA）让 32 个 Q 头共享 4–8 个 KV 头，将 KV 缓存压缩 4–8 倍而几乎不损精度。',
        codeLines: [
          '# PyTorch 分组查询注意力 GQA (Llama-3 架构)',
          'q = W_q(x).view(B, T, 32, d_k)         # 32 个 Query 头',
          'k = W_k(x).view(B, T, 8, d_k)          # 仅 8 个 KV 头（显存省 4 倍!）',
          'v = W_v(x).view(B, T, 8, d_k)',
          'out = F.scaled_dot_product_attention(q, k, v, is_causal=True, enable_gqa=True)',
          '# HBM 零重复拷贝 + 严格因果掩码!',
        ],
        challenge: {
          prompt:
            'Llama 3 和 Gemma 2 使用的分组查询注意力（GQA）如何在几乎不损失质量的前提下将 KV 缓存显存削减 4–8 倍？',
          choices: {
            share_kv: '每组多个 Query 头共享同一组 Key 和 Value 头，按 H_q / H_kv 压缩 KV 缓存同时保留多头表达多样性',
            drop_v: 'GQA 直接删除 Value 矩阵 V，把 Key 当作最终输出向量',
            mask_kv: 'GQA 在因果下三角中额外屏蔽了 75% 的历史 Token',
          },
          successFeedback: '正确！按组共享 KV 头精准命中了 MHA 质量与 MQA 省显存之间的黄金平衡点！',
          hintFeedback: '对比 MHA（32 KV）、GQA-8、GQA-4 与 MQA（1 KV）的 KV VRAM 与 Quality Δ！',
        },
      },
      intermediate: {
        summary:
          '双向掩码会泄漏未来标签，而 MHA 在 Batch 64 下直接撑爆 80 GB 显存（137 GB KV！）。请开启因果掩码并切换至 GQA。',
        codeLines: [
          '# 修复解码器未来泄漏 + MHA KV 缓存 OOM',
          'causal_mask = torch.triu(torch.full((T, T), float("-inf")), diagonal=1)',
          'k = k.repeat_interleave(num_q_heads // num_kv_heads, dim=1)',
          'v = v.repeat_interleave(num_q_heads // num_kv_heads, dim=1)',
          'scores = (q @ k.transpose(-2, -1)) / math.sqrt(d_k) + causal_mask',
          '# 零未来泄漏 + KV 缓存直降 4x–8x!',
        ],
        challenge: {
          prompt:
            '修复泄漏与 OOM：双向 MHA 泄漏未来且在 Batch = 64 爆显存！达成因果掩码、80 GB 可容纳且 Quality Δ >= -0.5%。',
          successFeedback: '泄漏已封堵、OOM 已治愈！因果 GQA 顺利将 Batch 64 装入 80 GB 显存。',
          hintFeedback: '保持 Batch >= 64，开启因果下三角掩码并选择 GQA-8 或 GQA-4。',
        },
      },
      advanced: {
        summary:
          '在 80 GB H100 上跑 Batch 128，MHA 与 GQA-8 均会 OOM，而 MQA 掉点 -2.4%。唯有 GQA-4（8 倍压缩）完美契合预算！',
        codeLines: [
          '# Staff 80 GB H100 Batch-128 推理：GQA-4 (32 Q : 4 KV -> 8 倍压缩)',
          'kv_vram_gb = batch * seq_len * n_layers * 2 * 4 * d_k * 2 / 1e9  # 34.4 GB!',
          'total_vram = kv_vram_gb + 16.0  # 50.4 GB <= 80 GB H100 预算',
          'out = flash_attn_with_kvcache(q, k_cache, v_cache, causal=True)',
          '# 避免 MQA -2.4% 质量滑坡，同时从容承载 Batch 128!',
          'assert total_vram <= 80.0',
        ],
        challenge: {
          prompt:
            'Staff Batch-128 推理：保持 Batch = 128，在 80 GB H100 上达成 GQA OPTIMAL（因果、80 GB 可容纳、Quality Δ >= -0.5%）！',
          successFeedback: 'H100 Batch-128 完美拿下！GQA-4 将 KV 缓存 8 倍压缩至 34.4 GB 且掉点仅 -0.3%。',
          hintFeedback: '保持 Batch = 128 与因果掩码开启，选择 GQA-4（4 KV · 8×）而非 MQA。',
        },
      },
    },
  },
  'kv-cache-memory-bottlenecks': {
    title: 'KV 缓存与显存带宽瓶颈',
    summary:
      '驾驭 3D GPU Roofline 屋顶线模型：看懂 Batch 1 解码为何让 H100 算力闲置在 HBM 带宽墙下，并联合 KV 缓存、批处理与 FP8 量化破局。',
    params: {
      kvCacheOn: {
        label: 'KV 缓存开关',
        options: { 0: '关闭（O(N²) 重复重算！）', 1: '开启（O(N) 缓存解码）' },
      },
      kvPrecision: {
        label: 'KV 缓存精度',
        options: { 0: 'FP16（2 字节）', 1: 'FP8 / INT8 KV（1 字节）' },
      },
      decodeBatch: { label: '解码批次 (B)' },
      ctxTokensK: { label: '上下文长度 (K)' },
    },
    architecture: {
      title: 'H100 Roofline 屋顶线、HBM 带宽墙与 FP8 KV 缓存解码',
      nodes: {
        weights: { label: '14 GB 权重流', role: '跨 B 个并发请求均摊 HBM 权重读取' },
        kv: { label: 'FP8 KV 缓存池', role: 'HBM 字节减半、并发批次容量翻倍' },
        roofline: { label: 'H100 屋顶线斜坡', role: '脊点 ≈ 295 FLOPs / HBM 字节' },
        decode: { label: '批处理 Tensor Core', role: '吞吐攀升至 1,600+ tok/s' },
        eval: { label: '80 GB 推理闸门', role: '杜绝 HBM OOM 的高吞吐服务' },
      },
    },
    tiers: {
      basic: {
        summary:
          '缓存历史 K/V 能把 O(N²) 重算降为 O(N)，但单步生成仍需从 HBM 搬运数十 GB 权重与缓存，使 LLM 解码天然受限于显存带宽。',
        codeLines: [
          '# 持久化 KV 缓存驱动的自回归单步解码',
          'k_new, v_new = W_k(x_t), W_v(x_t)       # 仅投影最新 Token t',
          'k_cache[:, t] = k_new.to(torch.float8_e4m3fn)  # FP8 将 HBM 减半!',
          'v_cache[:, t] = v_new.to(torch.float8_e4m3fn)',
          'out = sdpa(W_q(x_t), k_cache[:, :t+1], v_cache[:, :t+1])',
          '# 批量并发 B 条请求，将权重读取均摊至 B 个输出 Token!',
        ],
        challenge: {
          prompt:
            '为什么在 H100 GPU 上执行单请求（Batch = 1）自回归 LLM 解码会严重受限于显存带宽而非算力？',
          choices: {
            hbm_wall: '每生成 1 个 Token 都要从 HBM 读取数十 GB 权重与 KV 缓存却只做 1 次向量-矩阵乘，算术强度仅 ~1 FLOP/Byte，远低于 ~295 脊点',
            no_matmul: '自回归解码阶段在 GPU 上完全不执行任何矩阵乘法运算',
            cpu_only: '每解码一个 Token 都必须将 KV 缓存回传至主机 CPU 查找',
          },
          successFeedback: '正确！为了单向量乘法读取 14+ GB HBM，超过 98% 的 Tensor Core 算力都在空等内存！',
          hintFeedback: '将解码批次设为 1，观察 Arith Int (F/B) 与 BANDWIDTH STARVED 状态！',
        },
      },
      intermediate: {
        summary:
          '关闭 KV 缓存时，8K 解码反复重算历史前缀，吞吐跌至 ~20 tok/s！开启 KV 缓存并将 Batch 提至 >= 16 以突破 1,200 tok/s。',
        codeLines: [
          '# 开启 KV 缓存 + 连续批处理冲破 1,200 tok/s',
          'past_key_values = StaticCache(max_batch_size=32, max_cache_len=8192)',
          'for step in range(max_new_tokens):',
          '    logits = model(next_tokens, past_key_values=past_key_values, use_cache=True)',
          '    next_tokens = sample(logits[:, -1])',
          '# 消除 O(N^2) 前缀重算，高效释放 HBM 显存带宽!',
        ],
        challenge: {
          prompt:
            '治愈 O(N²) 重算：8K 上下文下 KV 缓存被关闭！开启缓存并提升批次，在 80 GB 显存内达成 Throughput >= 1,200 tok/s。',
          successFeedback: '吞吐已释放！KV 缓存与批处理在 80 GB 内将解码速度提升了数十倍。',
          hintFeedback: '保持上下文 >= 8K，开启 KV 缓存并将解码批次提升至 >= 16。',
        },
      },
      advanced: {
        summary:
          '80 GB H100 的 32K 长上下文解码中，Batch 1 带宽饥饿（~180 tok/s），而 FP16 Batch 32 直接 OOM（81 GB）！结合 FP8 KV + Batch 32–48 达成 ROOFLINE OPTIMAL。',
        codeLines: [
          '# Staff 32K 长上下文服务：FP8 KV 缓存 + Batch 32–48',
          'engine = AsyncLLMEngine(model="llama-3-8b", kv_cache_dtype="fp8",',
          '                        max_model_len=32768, max_num_seqs=48)',
          '# FP8 KV 将 32K 缓存从 67 GB 压至 33.5 GB（稳装 80 GB H100!）',
          '# 总吞吐从 ~180 tok/s (B=1) 飙升至 ~2,000+ tok/s!',
          'assert total_vram_gb <= 80.0 and throughput_tok_s >= 1600',
        ],
        challenge: {
          prompt:
            'Staff 32K 屋顶线调优：保持上下文 = 32K，达成 ROOFLINE OPTIMAL（FP8 KV, <= 80 GB, Throughput >= 1,600 tok/s）！',
          successFeedback: '屋顶线最优解！FP8 KV 让 80 GB 内的批次容量翻倍，32K 吞吐突破 1,600 tok/s！',
          hintFeedback: '保持上下文 = 32K 与 KV 缓存开启，切换 FP8 KV 并将批次调至 ~28–48（<= 80 GB）。',
        },
      },
    },
  },
  'flash-attention-sram': {
    title: 'FlashAttention 分块与 SRAM',
    summary:
      '见证 Q/K/V 数据块从慢速 HBM 流向高架 3D 片上 SRAM 舞台并执行在线安全 Softmax，彻底终结 32K 序列的 O(N²) HBM OOM。',
    params: {
      kernelType: {
        label: '注意力内核',
        options: { 0: '标准注意力（HBM N×N！）', 1: 'FlashAttention-2（SRAM 分块）' },
      },
      tileSize: {
        label: 'SRAM 分块尺寸',
        options: { 0: '偏小（32×32 · 48 KB）', 1: '最优（128×64 · 144 KB）', 2: '过大（256×256 · 溢出！）' },
      },
      seqLenK: { label: '序列长度 (K)' },
      causalSkip: {
        label: '因果块跳过',
        options: { 0: '计算完整稠密网格', 1: '跳过上三角块（约 2 倍速）' },
      },
    },
    architecture: {
      title: 'IO 感知 FlashAttention-2：HBM ↔ 片上 SRAM 分块与在线 Softmax',
      nodes: {
        hbm: { label: 'HBM3 (3.35 TB/s)', role: '仅存放 O(N) 的 Q/K/V，绝不落盘 N×N！' },
        sram: { label: 'SM SRAM (19 TB/s)', role: '128×64 分块恰好装入 192 KB 片上缓存' },
        softmax: { label: '在线 Softmax (m, l)', role: '跨 K/V 块精确流式重缩放，零近似误差' },
        out: { label: '融合输出累加器 O', role: '寄存器内累加后仅 O(N) 写回 HBM 一次' },
        eval: { label: '32K IO 感知闸门', role: '7 倍提速并节省 128 倍 HBM 显存' },
      },
    },
    tiers: {
      basic: {
        summary:
          '标准注意力会把庞大的 N×N 矩阵写回慢速 HBM。FlashAttention 在高速片上 SRAM 中融合分块与在线安全 Softmax，以 O(N) 显存实现 100% 精确注意力。',
        codeLines: [
          '# FlashAttention-2 在线安全 Softmax 分块循环（核心思想）',
          'for k_blk, v_blk in tile_kv(K, V, block_n=64):   # 载入片上 SRAM',
          '    s_ij = (q_blk @ k_blk.T) / math.sqrt(d_k)    # 绝不离开 SRAM!',
          '    m_new = torch.maximum(m_i, s_ij.max(-1).values)',
          '    o_i = o_i * torch.exp(m_i - m_new) + torch.exp(s_ij - m_new) @ v_blk',
          '    l_i, m_i = l_i * torch.exp(m_i - m_new) + p_sum, m_new',
        ],
        challenge: {
          prompt:
            'FlashAttention 如何在不对标准注意力做任何近似的前提下，彻底消除 O(N²) HBM 显存瓶颈？',
          choices: {
            online_tile: '将 Q、K、V 分块载入高速片上 SRAM，并维护运行最大值 m 与分母 l 做在线安全 Softmax 重缩放，永不把 N×N 写入 HBM',
            drop_tokens: '在计算点积前随机丢弃 90% 的 Key Token 以缩小矩阵规模',
            int2_approx: '用无需归一化的线性 ReLU 层直接近似替代 Softmax',
          },
          successFeedback: '正确！在线安全 Softmax 重缩放让 SRAM 分块计算在 O(N) 显存下保持数学 100% 精确！',
          hintFeedback: '在 16K–32K 下切换标准（HBM N×N!）与 FlashAttention-2，看 Attn HBM 暴降上百倍！',
        },
      },
      intermediate: {
        summary:
          '16K 序列下标准注意力在 HBM 中生成 34.4 GB 的 N×N 矩阵！启用 FlashAttention-2 与 128×64 最优分块，将 HBM 压到 1 GB 以下。',
        codeLines: [
          '# PyTorch 2+ SDPA 自动调度 FlashAttention-2 高性能内核',
          'from torch.nn.attention import SDPBackend, sdpa_kernel',
          'with sdpa_kernel(SDPBackend.FLASH_ATTENTION):',
          '    out = F.scaled_dot_product_attention(q, k, v, is_causal=True)',
          '# 16K 注意力 HBM：34.4 GB -> 0.54 GB（省 64 倍显存 & 3.8 倍+提速）!',
          'assert out.shape == q.shape',
        ],
        challenge: {
          prompt:
            '治愈 16K HBM OOM：标准注意力高达 34.4 GB！保持 Seq >= 16K，达成 Attn HBM <= 1.0 GB、零 SRAM 溢出且 Speedup >= 3.5×。',
          successFeedback: 'HBM OOM 已消除！FlashAttention-2 在零近似误差下将 34.4 GB 压缩至 0.54 GB。',
          hintFeedback: '保持序列长度 >= 16K，选择 FlashAttention-2 与最优（128×64）SRAM 分块。',
        },
      },
      advanced: {
        summary:
          '32K 序列下标准内核暴涨至 137.4 GB，而 256×256 过大块会溢出 192 KB SM SRAM。请组合 FlashAttention-2 + 128×64 最优块 + 因果块跳过！',
        codeLines: [
          '# Staff 32K FlashAttention-2：128x64 SRAM 分块 + 因果块跳过',
          'from flash_attn import flash_attn_func',
          '# 最优 128x64 块仅占 144 KB <= 192 KB H100 SRAM（零溢出）',
          'out = flash_attn_func(q, k, v, causal=True)  # 直接跳过上三角 50% 块!',
          '# 32K 上下文：137.4 GB -> 1.07 GB（省 128 倍显存）& 7.0 倍提速!',
          'assert not sram_spill and speedup >= 6.5',
        ],
        challenge: {
          prompt:
            'Staff 32K 内核调优：保持 Seq = 32K，同时修复 HBM OOM 与 SRAM 溢出至 FLASH-2 OPTIMAL（Attn HBM <= 1.5 GB, Speedup >= 6.5×）！',
          successFeedback: 'Flash-2 最优达成！128×64 SRAM 分块 + 因果跳过实现 128 倍显存节省与 7.0 倍加速！',
          hintFeedback: '保持序列长度 = 32K，全部开启 FlashAttention-2、最优（128×64）分块与因果块跳过。',
        },
      },
    },
  },
};
