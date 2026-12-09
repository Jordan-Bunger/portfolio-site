export default {
  'sft-instruction-formatting': {
    title: '监督微调（SFT）',
    summary:
      '检视 3D 对话 Token 流：将用户提示词损失掩码为 -100，通过块对角注意力打包变长序列，并在灾难性遗忘发生前及时收尾。',
    params: {
      promptLossMask: {
        label: '提示词损失掩码',
        options: { 0: '未掩码（连提示词一起训！）', 1: '仅助手回复损失掩码' },
      },
      seqPacking: {
        label: '序列打包策略',
        options: { 0: '零填充批次（38% 利用率）', 1: '序列打包 + 块对角掩码' },
      },
      epochs: { label: 'SFT 训练轮数' },
      dataQuality: {
        label: '数据集质量',
        options: { 0: '噪声 500K 网页抓取', 1: '精选 10K 黄金样本（LIMA）' },
      },
    },
    architecture: {
      title: '生产级 SFT 流水线：助手损失掩码 (-100) + 块对角序列打包',
      nodes: {
        tmpl: { label: '精选 ChatML 对话', role: '10K 多样化且经过验证的指令对' },
        mask: { label: '提示词掩码 (-100)', role: '清零系统/用户输入上的交叉熵损失' },
        pack: { label: '块对角序列打包', role: '94% GPU 利用率且零跨样本注意力泄漏' },
        step: { label: '2–3 轮余弦退火', role: '避免死记硬背与基础能力灾难性遗忘' },
        eval: { label: '96% 对齐 SFT', role: '高指令准确率 · 遗忘漂移 <= 4%' },
      },
    },
    tiers: {
      basic: {
        summary:
          'SFT 通过将用户提示词标签设为 -100、仅在助手回复 Token 上计算交叉熵损失，将预训练基座模型对齐到对话模板。',
        codeLines: [
          '# 仅对助手回复计算损失（-100 掩码）的监督微调',
          'tokens = tokenizer.apply_chat_template(messages, tokenize=True)',
          'labels = tokens.clone()',
          'labels[:assistant_start_idx] = -100  # 交叉熵忽略提示词 Token！',
          'loss = F.cross_entropy(logits[:, :-1], labels[:, 1:], ignore_index=-100)',
          '# 专注学习回复风格与格式，绝不浪费容量去背诵用户提问！',
        ],
        challenge: {
          prompt:
            '为什么生产级 SFT 流水线在交叉熵损失中要用 `ignore_index = -100` 掩码系统与用户提示词 Token？',
          choices: {
            assistant_mask: '让梯度更新 100% 用于教模型生成优质助手回答，而不是浪费模型容量去预测用户提问',
            more_epochs: '因为掩码提示词后可以训练 50 轮而不会过拟合',
            zero_pad: '因为 Transformer 无法对标签为 -100 的 Token 计算注意力',
          },
          successFeedback: '完全正确！提示词仍参与注意力上下文，而反向传播梯度全部聚焦于助手回答！',
          hintFeedback: '对比 3D Token 流中的未掩码（PROMPT LEAKAGE!）与仅助手回复损失掩码！',
        },
      },
      intermediate: {
        summary:
          '未掩码提示词叠加零填充浪费了 82% 的算力，GPU 利用率停在 38%！请开启仅助手损失掩码与块对角序列打包。',
        codeLines: [
          '# 用 FlashAttention varlen 打包消除 62% 的填充算力浪费',
          'packed_ids, cu_seqlens = pack_samples_to_max_len(dataset, max_len=4096)',
          'out = flash_attn_varlen_func(q, k, v, cu_seqlens, causal=True)',
          '# 块对角 cu_seqlens 彻底阻断不同样本之间的注意力串扰！',
          'loss = masked_assistant_ce_loss(out, packed_labels, ignore_index=-100)',
          '# 在梯度纯净的前提下把 GPU 利用率从 38% 拉升至 94%！',
        ],
        challenge: {
          prompt:
            '修复 SFT 效率：未掩码 + 填充批次仅 38% GPU 利用率！请达成 GPU Util >= 90% 且 Instruct Acc >= 90%。',
          successFeedback: '高效打包 SFT 已上线！94% GPU 利用率且零提示词损失泄漏。',
          hintFeedback: '开启仅助手回复损失掩码与序列打包 + 块对角掩码。',
        },
      },
      advanced: {
        summary:
          '噪声 500K 数据不掩码不打包训满 9 轮，导致 68% 灾难性遗忘！请切换精选 10K 黄金样本、掩码、打包并将轮数控制在 2–3 轮。',
        codeLines: [
          '# Staff SFT 配方（LIMA 高质筛选 + Varlen 打包 + 余弦早停）',
          'ds = filter_dedupe_gold_sft(raw_500k, target_n=10_000)',
          'cfg = SFTConfig(packing=True, assistant_only_loss=True, num_epochs=3)',
          'trainer = SFTTrainer(model, train_dataset=ds, args=cfg, lr=2e-5)',
          'assert metrics.gpu_util >= 90 and metrics.forgetting_pct <= 8',
          '# 96% 指令精度 · 94% GPU 利用率 · 4% 遗忘 · SFT OPTIMAL！',
        ],
        challenge: {
          prompt:
            'Staff SFT 抢救：将 9 轮噪声遗忘灾难修复至 SFT OPTIMAL（Instruct >= 92%、Forgetting <= 8%、GPU Util >= 90%）！',
          successFeedback: 'SFT 全面精通！精选数据 + 助手掩码 + 块对角打包 + 2–3 轮达成 96% 精度与 4% 遗忘！',
          hintFeedback: '开启仅助手掩码、块对角打包、精选 10K 黄金样本，并将轮数降至 2–3 轮。',
        },
      },
    },
  },
  'lora-geometry': {
    title: 'LoRA 低秩适配器几何',
    summary:
      '直观呈现冻结基座矩阵 W₀ 与并行低秩瓶颈 A → B：调节秩 r、覆盖全部线性层、平衡 α/r 缩放，并零延迟合并 ΔW = BA。',
    params: {
      rankR: {
        label: '适配器秩 r',
        options: { 0: '秩 r = 1（欠拟合）', 1: '秩 r = 16（甜点区）', 2: '秩 r = 128（偏重）', 3: '全参微调（100% W）' },
      },
      targetModules: {
        label: '目标投影模块',
        options: { 0: '仅 Q / V 注意力', 1: '全线性层（Attn + MLP）' },
      },
      alphaRatio: {
        label: '缩放因子 α / r',
        options: { 0: 'α/r = 0.125（偏弱）', 1: 'α/r = 2.0（均衡）', 2: 'α/r = 16.0（发散！）' },
      },
      mergeWeights: {
        label: '部署权重合并',
        options: { 0: '未合并旁路（+18% 延迟）', 1: '合并 W₀ + BA（+0% 开销）' },
      },
    },
    architecture: {
      title: 'LoRA 低秩适配：冻结 W₀ + (α/r)·B·A → 零开销推理合并',
      nodes: {
        frozen: { label: '冻结基座 W₀', role: '4096×4096 基础权重 · 零优化器显存' },
        loraA: { label: '降维射影 A (r×d)', role: '高斯初始化映射至秩 16 紧凑核心' },
        loraB: { label: '升维射影 B (d×r)', role: '零初始化覆盖全部 Attn + MLP 线性层' },
        scale: { label: '缩放光束 (α/r)', role: '均衡 α=32, r=16 稳定梯度更新' },
        merge: { label: "合并权重 W' (0% +ms)", role: '将 BA 折入 W₀ 实现零推理延迟增量' },
      },
    },
    tiers: {
      basic: {
        summary:
          'LoRA 冻结庞大的 W₀ 并仅训练低秩分解更新 ΔW = (α/r)·B·A（r ≪ d），将可训练参数减少约 99%，且部署前可零延迟合并回 W₀。',
        codeLines: [
          '# LoRA 前向传播与零推理开销权重合并',
          'A = nn.Parameter(torch.randn(r, d_in) * (1 / r**0.5))',
          'B = nn.Parameter(torch.zeros(d_out, r))  # 零初始化 -> 第 0 步 ΔW=0',
          'y = F.linear(x, W0) + (alpha / r) * F.linear(F.linear(x, A), B)',
          'W_merged = W0 + (alpha / r) * (B @ A)   # 推理期只需一次矩阵乘！',
          '# 0.88% 可训练参数 · 21.5 GB 显存 · 0% 推理额外延迟！',
        ],
        challenge: {
          prompt:
            'LoRA 如何在不到 1% 可训练参数和 0% 推理延迟开销下，达到接近全参微调的质量？',
          choices: {
            low_rank_ba: '冻结 W₀，在各线性层训练低秩因子 B·A（r ≪ d），并在部署前将 (α/r)BA 直接加回 W₀',
            prune_w: '在训练过程中永久删除 W₀ 内部 99% 的权重参数',
            extra_layers: '在推理阶段额外串联 16 个全新的 Transformer 层',
          },
          successFeedback: '精准命中！低秩分解大幅压缩优化器显存，并可无损折叠进 W₀ 不增加任何矩阵乘！',
          hintFeedback: '对比全参微调（112 GB 显存！）与秩 r=16 + 合并 W₀ + BA（21.5 GB, +0% 延迟）！',
        },
      },
      intermediate: {
        summary:
          '7B 全参微调需要 112 GB 显存！请切换至覆盖全线性层（Attn + MLP）的 LoRA r=16，将显存压至 <= 26 GB 且质量 >= 90%。',
        codeLines: [
          '# 用全线性 LoRA（r=16, alpha=32）替代 112 GB 全参微调',
          'cfg = LoraConfig(',
          '    r=16, lora_alpha=32, lora_dropout=0.05,',
          '    target_modules=["q_proj","k_proj","v_proj","o_proj","gate_proj","up_proj","down_proj"]',
          ')',
          '# 显存从 112 GB 骤降至 21.5 GB，同时持平全参微调精度！',
        ],
        challenge: {
          prompt:
            '解决全参微调显存 OOM：112 GB 爆掉了单卡！请改用全线性 LoRA，达成 VRAM <= 26 GB 且适配质量 >= 90%。',
          successFeedback: '显存直降 5 倍！全线性 LoRA 轻松跑进单张 24 GB 显卡并达到 97% 质量。',
          hintFeedback: '将适配器秩设为 r = 16，目标投影设为全线性层（Attn + MLP）。',
        },
      },
      advanced: {
        summary:
          '仅 Q/V 秩 1 搭配 α/r = 16.0 且未合并部署会导致发散并增加 +18% 延迟！请调整至 r=16、全线性层、α/r=2.0 与合并 W₀ + BA 达到 LORA OPTIMAL。',
        codeLines: [
          '# Staff LoRA 生产调优与权重合并校验',
          'model = get_peft_model(base, LoraConfig(r=16, lora_alpha=32, target_modules="all-linear"))',
          'trainer.train()  # 均衡 alpha/r = 2.0 避免 Logits 发散',
          'merged_model = model.merge_and_unload()  # W\' = W0 + 2.0 * (B @ A)',
          'assert infer_overhead_pct == 0 and adapt_quality >= 95',
          '# 97% 质量 · 0.88% 参数 · 21.5 GB 显存 · 0% 服务开销！',
        ],
        challenge: {
          prompt:
            'Staff LoRA 稳定化：修复秩 1 发散与 18% 推理延迟至 LORA OPTIMAL（质量 >= 95%、延迟 +0%、VRAM <= 26 GB）！',
          successFeedback: 'LoRA 几何圆满掌握！r=16 全线性 + α/r=2.0 + 权重合并实现 97% 质量与零延迟开销！',
          hintFeedback: '请选择秩 r = 16、全线性层（Attn + MLP）、α/r = 2.0 与合并 W₀ + BA。',
        },
      },
    },
  },
  'qlora-nf4': {
    title: 'QLoRA、NF4 与省显存微调',
    summary:
      '把 70B 大模型微调装进单张 48 GB 显卡：直观观察高斯最优 4-bit NormalFloat（NF4）分位桶、双重量化、分页 8-bit AdamW 与激活检查点。',
    params: {
      basePrecision: {
        label: '基座权重量化',
        options: { 0: 'FP16 基座（140 GB 爆显存！）', 1: '均匀 INT4（截断失真！）', 2: 'NF4 NormalFloat（高斯分位）' },
      },
      doubleQuant: {
        label: '双重量化',
        options: { 0: '关闭（FP32 块缩放）', 1: '开启（FP8 量化缩放）' },
      },
      pagedOptim: {
        label: '优化器分页',
        options: { 0: '标准 AdamW（显存尖峰！）', 1: '分页 8-bit AdamW' },
      },
      gradCheckpoint: {
        label: '激活检查点',
        options: { 0: '关闭（22 GB 激活值）', 1: '开启（2.6 GB 检查点）' },
      },
    },
    architecture: {
      title: 'QLoRA 70B 单卡 48GB 技术栈：NF4 存储 + 双重量化 + BF16 计算 + 分页优化器',
      nodes: {
        nf4: { label: '4-Bit NF4 基座', role: '等概率高斯分位桶 · 保留 99.2% FP16' },
        dq: { label: '双重量化 (FP8)', role: '压缩块级缩放常量（立省 2.4 GB）' },
        dequant: { label: 'BF16 计算 LoRA', role: '矩阵乘前动态反量化保证梯度精度' },
        paged: { label: '分页 8-Bit AdamW', role: '将显存尖峰换出到 CPU + 激活重算' },
        vram: { label: '40.8 GB / 48 GB 适配', role: '单张 48 GB 显卡无 OOM 微调 70B' },
      },
    },
    tiers: {
      basic: {
        summary:
          'QLoRA 使用信息论最优的 4-bit NormalFloat（NF4）存储冻结基座，在前反向计算时动态反量化为 BF16，并训练 BF16 LoRA 适配器。',
        codeLines: [
          '# QLoRA 70B 单卡配方（NF4 + 双重量化 + 分页 AdamW）',
          'bnb_cfg = BitsAndBytesConfig(',
          '    load_in_4bit=True, bnb_4bit_quant_type="nf4",',
          '    bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16',
          ')',
          '# 40.8 GB 显存微调 70B 模型，同时保留 99.2% FP16 性能！',
        ],
        challenge: {
          prompt:
            '为什么均匀 INT4 会损失约 12% 精度，而 4-bit NormalFloat（NF4）却能保留约 99% 的 FP16 微调质量？',
          choices: {
            gaussian_bins: '预训练权重近似服从零均值正态分布，NF4 将 16 个量化桶精准落在等概率的高斯分位点上',
            drop_weights: 'NF4 会永久将最小的 50% 神经网络权重清零',
            fp64_scales: 'NF4 偷偷在 CPU 内存里以 64 位浮点保存了全部权重',
          },
          successFeedback: '非常准确！等概率高斯分位把最精细的刻度集中在权重最密集的核心区域！',
          hintFeedback: '在 3D 高斯钟形曲线上对比均匀 INT4（87.4%）与 NF4 NormalFloat（99.2%）！',
        },
      },
      intermediate: {
        summary:
          'FP16 微调 70B 高达 178.5 GB 显存！请开启 4-bit 量化、分页 8-bit AdamW 与激活检查点，把总显存压进 48 GB 以内。',
        codeLines: [
          '# 将 70B 微调显存从 178.5 GB 压缩至 < 48 GB 单卡预算',
          'model = AutoModelForCausalLM.from_pretrained(id, quantization_config=bnb_cfg)',
          'model.gradient_checkpointing_enable()',
          'args = TrainingArguments(optim="paged_adamw_8bit", bf16=True)',
          'assert peak_vram_gb <= 48.0',
          '# 单张 48 GB GPU 现在即可无 OOM 微调 70B 大模型！',
        ],
        challenge: {
          prompt:
            '突破 48 GB 显存墙：178.5 GB 立刻触发 CUDA OOM！请配置 4-bit 量化与省显存技术，使 70B VRAM <= 48 GB。',
          successFeedback: '70B 成功装进单卡！你已将总显存稳稳压在 48 GB 红线之下。',
          hintFeedback: '将基座量化切换为 NF4 NormalFloat，并开启分页 8-bit AdamW 与激活检查点。',
        },
      },
      advanced: {
        summary:
          '均匀 INT4 且关闭双重量化、分页与检查点会触发 76 GB OOM 并使精度掉到 87.4%！请同时开启四大 QLoRA 支柱达到 QLORA OPTIMAL。',
        codeLines: [
          '# Staff QLoRA 完整栈（NF4 + 双重量化 + 分页 + 检查点）',
          'assert bnb_cfg.bnb_4bit_quant_type == "nf4" and bnb_cfg.bnb_4bit_use_double_quant',
          'assert optim == "paged_adamw_8bit" and model.is_gradient_checkpointing',
          'trainer.train()  # 按矩阵块即时反量化 NF4 -> BF16',
          'assert peak_vram_gb <= 42.0 and fp16_retention_pct >= 99.0',
          '# 40.8 GB 显存 · 99.2% FP16 保留率 · QLORA OPTIMAL！',
        ],
        challenge: {
          prompt:
            'Staff 70B 单卡精通：解决均匀 INT4 截断与 76 GB OOM，达成 QLORA OPTIMAL（VRAM <= 42 GB、FP16 保留 >= 99%）！',
          successFeedback: 'QLoRA 全面掌控！NF4 + 双重量化 + 分页 AdamW + 检查点达成 40.8 GB 与 99.2% 保留率！',
          hintFeedback: '开启 NF4 NormalFloat、双重量化、分页 8-bit AdamW 与激活检查点。',
        },
      },
    },
  },
  'rlhf-reward-models': {
    title: 'RLHF 与奖励模型动力学',
    summary:
      '观察弹性 3D KL 锚链将 PPO 策略拴在 π_ref 附近：断开锚链（β = 0）即可目睹古德哈特定律下的奖励作弊——代理分数飙升而真实人类质量崩塌。',
    params: {
      klBeta: {
        label: 'KL 惩罚锚链（β）',
        options: { 0: 'β = 0.0（无 KL 约束！）', 1: 'β = 0.05（均衡锚链）', 2: 'β = 1.0（策略冻结）' },
      },
      rmQuality: {
        label: '奖励模型校准',
        options: { 0: '含长度偏置噪声 RM', 1: '去偏 Bradley–Terry RM' },
      },
      ppoClip: {
        label: 'PPO 策略裁剪',
        options: { 0: '未裁剪步长（震荡！）', 1: 'PPO 裁剪 ε = 0.2' },
      },
      trainStepsK: { label: 'RL 采样步数（K）' },
    },
    architecture: {
      title: 'RLHF PPO 流水线：去偏 Bradley–Terry RM + 裁剪策略 + π_ref KL 锚链',
      nodes: {
        pref: { label: '去偏偏好样本对', role: '控制长度偏差的人类偏好 y_w > y_l' },
        rm: { label: 'Bradley–Terry RM', role: '为候选回答打标量分 r_φ(x, y)' },
        ppo: { label: 'PPO 裁剪策略', role: '置信域 ε=0.2 比率裁剪防策略崩溃' },
        kl: { label: 'KL 锚链 β·KL(π||π₀)', role: '阻止策略偏离 SFT 触发古德哈特作弊' },
        human: { label: '95% 人类对齐', role: '高真实胜率 · KL 漂移稳控 ~3.9' },
      },
    },
    tiers: {
      basic: {
        summary:
          'RLHF 先用偏好对训练 Bradley–Terry 奖励模型，再用 PPO 优化策略，同时以冻结 SFT 参考 π_ref 的 KL 惩罚作为锚链，防止奖励作弊。',
        codeLines: [
          '# RLHF 总奖励 = 代理奖励减去指向冻结 π_ref 的 KL 惩罚锚链',
          'bt_loss = -F.logsigmoid(rm(x, y_win) - rm(x, y_lose)).mean()',
          'kl_div = (logp_policy - logp_ref).sum(dim=-1)',
          'total_reward = rm(x, y) - beta_kl * kl_div  # 古德哈特防线！',
          'ppo_loss = -torch.min(ratio * adv, ratio.clamp(0.8, 1.2) * adv).mean()',
          '# 将 KL 漂移稳控在 ~3.9 nats，同时把真实人类胜率提至 95%！',
        ],
        challenge: {
          prompt:
            '为什么在 RLHF 的 PPO 策略优化中，KL 散度惩罚 `−β · KL(π_θ || π_ref)` 至关重要？',
          choices: {
            kl_tether: '把策略拴在流畅的 SFT 行为附近，防止 PPO 钻奖励模型盲区的空子（古德哈特定律奖励作弊）',
            higher_lr: '每一步把学习率翻倍从而加速完成训练',
            zero_ref: '清空 SFT 参考模型权重，让策略从随机噪声重新开始',
          },
          successFeedback: '精准命中！没有 KL 锚链，代理分数一路狂飙，真实人类体验却断崖崩塌！',
          hintFeedback: '在 β = 0.0（REWARD HACKING!）与 β = 0.05（RLHF OPTIMAL）之间切换观察对比！',
        },
      },
      intermediate: {
        summary:
          'β = 0 跑满 14K 步令 KL 漂移飙到 38.1 并触发奖励作弊！请重新挂上均衡 KL 锚链（β = 0.05）并控制步数。',
        codeLines: [
          '# 重新挂接 KL 锚链，阻断古德哈特奖励作弊',
          'beta_kl = 0.05  # 自适应 KL 上限 <= 6.0 nats',
          'shaped_r = rm_score - beta_kl * (logp_pi - logp_ref)',
          'if kl_est > 6.0: beta_kl *= 1.5  # 早停或收紧 KL 约束',
          'assert not reward_hacked and human_gold_score >= 88',
          '# 在保留奖励信号的同时恢复真实人类对齐！',
        ],
        challenge: {
          prompt:
            '制止奖励作弊：β = 0 让 KL 漂移飙到 38.1！请达成 Goodhart = Clean、KL Drift <= 8 且 Human Gold >= 88%。',
          successFeedback: '奖励作弊已制止！KL 锚链拉住了策略漂移并恢复真实质量。',
          hintFeedback: '将 KL 惩罚设为 β = 0.05，并将采样步数控制在适中区间（4–10K）。',
        },
      },
      advanced: {
        summary:
          'β = 0 + 长度偏置 RM + 未裁剪 PPO 跑 16K 步造成彻底崩溃！请启用去偏 RM、PPO 裁剪 ε=0.2、β=0.05 与 4–10K 步达成 RLHF OPTIMAL。',
        codeLines: [
          '# Staff RLHF 稳定配方：去偏 RM + PPO ε=0.2 + β=0.05 + 早停',
          'rm = train_bradley_terry(pairs, length_penalty_debiased=True)',
          'cfg = PPOConfig(kl_coef=0.05, cliprange=0.2, target_kl=5.0)',
          'policy = run_ppo(sft_model, rm, cfg, max_steps_k=6)',
          'assert eval.human_gold >= 93 and eval.kl_drift <= 6.0',
          '# 95% 人类金标 · KL 3.9 · 无作弊 · RLHF OPTIMAL！',
        ],
        challenge: {
          prompt:
            'Staff RLHF 抢救：修复长度偏置 RM + 未裁剪 PPO + β=0 崩溃至 RLHF OPTIMAL（Human Gold >= 93%、KL <= 6.0）！',
          successFeedback: 'RLHF 动力学全面掌握！去偏 RM + PPO 裁剪 + 均衡 KL 锚链达成 95% 人类金标！',
          hintFeedback: '选择 β = 0.05、去偏 Bradley–Terry RM、PPO 裁剪 ε = 0.2 与 4–10K 步。',
        },
      },
    },
  },
  'dpo-grpo-alignment': {
    title: 'DPO 与 GRPO 对齐',
    summary:
      '在 3D 中探索无评论家对齐：对比 4 模型 PPO、闭式偏好边界 DPO，以及在 G 条可验证轨迹上做组内归一化的 GRPO。',
    params: {
      algoMode: {
        label: '对齐算法',
        options: { 0: 'PPO + 价值评论家（4 模型）', 1: 'DPO（闭式偏好对）', 2: 'GRPO（组相对可验证 RL）' },
      },
      betaTemp: {
        label: 'KL / 边界温度 β',
        options: { 0: 'β = 0.01（崩溃！）', 1: 'β = 0.1（均衡）', 2: 'β = 1.0（更新不足）' },
      },
      groupSizeG: { label: 'GRPO 组大小 G' },
      verifierOn: {
        label: '偏好 / 验证器信号',
        options: { 0: '噪声未验证标签', 1: '纯净样本对 / 精确验证器' },
      },
    },
    architecture: {
      title: '无评论家对齐：DPO 隐式奖励与 GRPO 组相对可验证 RL',
      nodes: {
        rollout: { label: 'G = 8 采样组', role: '单条提示采样多样化 CoT 推理链' },
        ref: { label: '2 模型显存（无评论家）', role: '省去价值 LLM — 对齐显存直接减半' },
        adv: { label: '组内归一 A_i=(r-μ)/σ', role: '数学/代码精确验证器对轨迹打分' },
        loss: { label: '均衡 β = 0.1 门控', role: '防止相对 π_ref 出现似然崩塌' },
        eval: { label: '96% 推理增益', role: '抗奖励作弊的可验证强化学习' },
      },
    },
    tiers: {
      basic: {
        summary:
          'DPO 直接从策略与 π_ref 推出闭式偏好损失，而 GRPO 用 G 条可验证轨迹上的组内归一化优势 A_i = (r_i − μ)/σ 取代了庞大的 PPO 价值评论家网络。',
        codeLines: [
          '# GRPO 无评论家组内优势 + DPO 闭式偏好损失',
          'rewards = torch.tensor([exact_verifier(y) for y in group_rollouts])',
          'adv = (rewards - rewards.mean()) / (rewards.std() + 1e-8)',
          'dpo_margin = beta * ((logp_w - ref_w) - (logp_l - ref_l))',
          'dpo_loss = -F.logsigmoid(dpo_margin).mean()',
          '# 无需价值评论家 -> 显存减半并实现 96% 可验证推理！',
        ],
        challenge: {
          prompt:
            'DPO 和 GRPO 共同消除了经典 PPO-RLHF 中的哪一项核心架构瓶颈？',
          choices: {
            critic_free: '取消了单独训练的价值评论家网络（使对齐显存减半并消除评论家估计方差）',
            no_ref_model: '在微调期间移除了 Transformer 的注意力头',
            supervised_only: '用 k 近邻查找表替换了梯度下降优化',
          },
          successFeedback: '回答精准！省去价值评论家让显存减半，并成为现代 GRPO 推理模型的核心引擎！',
          hintFeedback: '对比 PPO（4 模型）与 DPO / GRPO（2 模型）的显存模型数！',
        },
      },
      intermediate: {
        summary:
          '4 模型 PPO 吃掉 2.1× 显存！请切换为无评论家的 DPO 或 GRPO（2 模型），同时保持 Reasoning >= 85%。',
        codeLines: [
          '# 用 2 模型无评论家 DPO 或 GRPO 取代 4 模型 PPO',
          'cfg = GRPOConfig(num_generations=8, beta=0.1, bf16=True)',
          'trainer = GRPOTrainer(model, reward_funcs=[math_code_verifier], args=cfg)',
          'assert models_in_vram == 2  # 仅保留策略模型 + 冻结参考模型！',
          'assert eval.reasoning_gain_pct >= 85',
          '# 对齐显存立减一半，同时拉升推理准确率！',
        ],
        challenge: {
          prompt:
            '移除沉重的价值评论家：PPO 需常驻 4 个模型！请达成 VRAM Models = 2 且 Reasoning >= 85%。',
          successFeedback: '评论家已移除！显存成功减半且推理质量保持在 85% 以上。',
          hintFeedback: '将对齐算法切换为 DPO 或 GRPO（选 GRPO 时请将组大小 G 调至 >= 8）。',
        },
      },
      advanced: {
        summary:
          'G = 2、β = 0.01 且带噪声奖励的 GRPO 会直接崩溃！请启用精确验证器、β = 0.1 并将组大小调至 G >= 8 达成 GRPO OPTIMAL（96% 推理）。',
        codeLines: [
          '# Staff GRPO 推理配方（G >= 8, β = 0.1, 精确验证器）',
          'rollouts = sample_group(policy, prompt, G=8, temp=0.9)',
          'r = [1.0 if unit_test_passes(y) else 0.0 for y in rollouts]',
          'A = (r - mean(r)) / (std(r) + 1e-8)  # G >= 8 提供稳定基线',
          'loss = grpo_clipped_objective(policy, ref, rollouts, A, beta=0.1)',
          '# 96% 推理 · 2 模型显存 · 边界稳定 · GRPO OPTIMAL！',
        ],
        challenge: {
          prompt:
            'Staff GRPO 调优：修复 G=2 噪声 β 崩溃至 GRPO OPTIMAL（Reasoning >= 94%、VRAM Models = 2、Margin = Stable）！',
          successFeedback: 'GRPO 全面精通！G >= 8 采样组 + 精确验证器 + β=0.1 无评论家达成 96% 推理！',
          hintFeedback: '保持 GRPO，设置 β = 0.1、精确验证器，并将组大小 G 调至 >= 8。',
        },
      },
    },
  },
  'synthetic-distillation': {
    title: '合成数据与知识蒸馏',
    summary:
      '观看前沿 3D 教师模型经由验证器、MinHash 去重与 13-gram 去污染筛网，将知识蒸馏至高速学生模型——彻底杜绝模型坍塌。',
    params: {
      distillSource: {
        label: '蒸馏信号来源',
        options: { 0: '无过滤自循环（坍塌！）', 1: '教师拒绝采样', 2: '教师 Logits + 验证器过滤' },
      },
      diversityDedupe: {
        label: '多样性与去重',
        options: { 0: '关闭（模式坍塌）', 1: 'MinHash + 语义去重' },
      },
      decontamCheck: {
        label: '基准测试去污染',
        options: { 0: '关闭（28% 测试泄漏！）', 1: '13-gram 去污染检测' },
      },
      studentSizeB: {
        label: '学生模型规模',
        options: { 0: '3B 学生（18× 加速）', 1: '8B 学生（9.5× 加速）', 2: '14B 学生（5.2× 加速）' },
      },
    },
    architecture: {
      title: '生产级蒸馏流水线：教师 Logits → 验证器 → 去重 → 去污染 → 8B 学生',
      nodes: {
        teacher: { label: '前沿教师模型', role: '生成软 Logits 与 CoT 推理轨迹' },
        filter: { label: '验证器拒绝门', role: '仅保留通过真值校验的轨迹' },
        dedupe: { label: 'MinHash + 语义去重', role: '防止分布尾部截断与模式坍塌' },
        decontam: { label: '13-gram 去污染', role: '确保评估基准零数据泄漏' },
        student: { label: '8B 学生（9.5×）', role: '以 1/10 成本保留 95% 教师能力' },
      },
    },
    tiers: {
      basic: {
        summary:
          '知识蒸馏将教师的软 Logits 与推理轨迹结合严格验证、多样性去重及去污染，以 1/10 推理成本复现前沿能力。',
        codeLines: [
          '# 带去重与去污染的验证式教师→学生知识蒸馏',
          'traces = [y for y in teacher.sample(prompts, n=8) if verifier(y)]',
          'clean = minhash_semantic_dedupe(traces, sim_thresh=0.85)',
          'safe = decontaminate_ngrams(clean, eval_suites, n=13)',
          'loss = 0.5 * ce_loss(student, safe) + 0.5 * kl_div(student_logits, teacher_logits)',
          '# 8B 学生以 9.5x 低成本保留 95% 教师质量！',
        ],
        challenge: {
          prompt:
            '是什么防止合成数据流水线陷入“模型坍塌”（分布尾部消失与多样性枯竭）？',
          choices: {
            verify_diverse: '用外部验证器锚定合成输出，混入真实/教师数据，并严格执行语义多样性去重',
            raw_self_loop: '让模型仅靠自身未经筛选的输出递归再训练 10 代',
            skip_decontam: '跳过污染检测，直接在测试基准集上训练',
          },
          successFeedback: '精准命中！外部验证加上语义多样性能够让学生的知识分布始终敏锐健康！',
          hintFeedback: '对比无过滤自循环（MODEL COLLAPSE! 46%）与教师 Logits + 验证器 + 去重（95%）！',
        },
      },
      intermediate: {
        summary:
          '无过滤递归自循环使学生保留率崩塌至 46%！请切换至教师蒸馏源并开启 MinHash + 语义去重，恢复至 >= 86%。',
        codeLines: [
          '# 打破模型坍塌：验证式教师采样 + 语义去重',
          'verified = rejection_sample(teacher, prompts, verifier=exact_oracle)',
          'diverse = semantic_dedupe(verified, minhash_bands=16)',
          'student = finetune_student(base_8b, diverse)',
          'assert not model_collapse and teacher_retain_pct >= 86',
          '# 恢复完整分布尾部，保留率从 46% 跃升至 87%+！',
        ],
        challenge: {
          prompt:
            '治愈模型坍塌：自循环暴跌至 46%！开启教师源 + 去重，达成 Healthy 且 Teacher Retain >= 86%。',
          successFeedback: '模型坍塌已治愈！经过验证的教师数据与去重恢复了尾部多样性。',
          hintFeedback: '选择教师拒绝采样或教师 Logits + 验证器，并开启 MinHash + 语义去重。',
        },
      },
      advanced: {
        summary:
          '3B 无过滤自循环且关闭去重/去污染同时引发模型坍塌（46%）和 28% 基准泄漏！请升级至教师 Logits + 验证器、去重、13-gram 去污染与 >= 8B 学生。',
        codeLines: [
          '# Staff 蒸馏流水线（零泄漏 · 零坍塌 · 95% 保留）',
          'kd_data = verify_and_dedupe(teacher_logits_and_traces, sim_max=0.85)',
          'kd_data = remove_13gram_overlaps(kd_data, eval_benchmarks)',
          'student = distill_kl_ce(base="8B", dataset=kd_data, temp=2.0)',
          'assert bench_leak_pct == 0 and teacher_retain_pct >= 93',
          '# 95% 教师保留 · 9.5x 加速 · 0% 泄漏 · DISTILL OPTIMAL！',
        ],
        challenge: {
          prompt:
            'Staff 蒸馏精通：修复坍塌 + 28% 测试泄漏至 DISTILL OPTIMAL（Teacher Retain >= 93%、Bench Leak = 0%）！',
          successFeedback: '蒸馏流水线圆满掌握！教师 Logits + 去重 + 13-gram 去污染达成 95% 保留与零泄漏！',
          hintFeedback: '开启教师 Logits + 验证器、MinHash 语义去重、13-gram 去污染，并选择 8B 或 14B 学生。',
        },
      },
    },
  },
};
