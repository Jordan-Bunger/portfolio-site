export default {
  'backprop-autodiff': {
    title: '自动微分与反向传播 (Backprop)',
    summary:
      '在 3D 计算图上追踪前向激活与反向 VJP，开启激活重计算（Checkpointing）与 BF16，将 O(L) 显存 OOM 压缩至 O(√L)。',
    params: {
      adMode: {
        label: '自动微分方向',
        options: { 0: '前向模式 JVP（极慢）', 1: '反向模式传播（VJP）' },
      },
      checkpointOn: {
        label: '激活检查点 (Checkpointing)',
        options: { 0: '关闭（保留全部 O(L)）', 1: '开启（重计算 O(√L)）' },
      },
      mixedPrecOn: {
        label: '数值精度格式',
        options: { 0: 'FP32（4字节）', 1: 'BF16 混合精度（2字节）' },
      },
      numLayers: { label: '网络层数 (L)' },
    },
    architecture: {
      title: '反向模式自动微分 DAG、VJP 磁带与激活检查点',
      nodes: {
        forward: { label: '前向计算图', role: '执行算子并构建 Autograd 依赖图' },
        tape: { label: '检查点缓存', role: '仅保存 O(√L) 个分段边界激活值' },
        vjp: { label: '反向 VJP 链', role: '单次反向传播求得全部 P 个权重梯度' },
        recompute: { label: '分段重计算', role: '增加 33% 算力换取 3–5 倍显存节省' },
        eval: { label: '24 GB 显存闸门', role: '避免 CUDA OOM 训练超深大模型' },
      },
    },
    tiers: {
      basic: {
        summary:
          '反向传播即反向模式自动微分：从标量损失出发沿向量-雅可比积（VJP）逆向套用链式法则，1 趟即可求出全部权重梯度。',
        codeLines: [
          '# PyTorch 反向模式传播 + 激活检查点 (Checkpointing)',
          'from torch.utils.checkpoint import checkpoint',
          'with torch.autocast("cuda", dtype=torch.bfloat16):',
          '    for block in model.layers:',
          '        x = checkpoint(block, x, use_reentrant=False)  # O(√L) 显存!',
          'loss = criterion(x, y); loss.backward()  # 1 趟 VJP 算完所有梯度!',
        ],
        challenge: {
          prompt:
            '为什么深度学习普遍采用反向模式自动微分（Backprop），而不是前向模式自动微分？',
          choices: {
            onepass: '神经网络将数百万权重 P 映射到 1 个标量损失；反向模式仅需 1 趟就能求出全部 P 个梯度，无需 P 趟前向',
            approx: '前向模式自动微分只能得到粗糙的有限差分数值近似解',
            nochain: '反向模式传播在求导过程中完全不需要微积分链式法则',
          },
          successFeedback: '正确！反向模式复杂度取决于输出维度 O(1)，而非数百万输入权重 O(P)！',
          hintFeedback: '切换到前向模式 JVP，观察 Grad Passes 如何从 1 暴涨到 4096！',
        },
      },
      intermediate: {
        summary:
          '64 层 FP32 网络消耗 83.2 GB 激活显存，在 24 GB GPU 上必然 OOM。开启 Checkpointing 与 BF16 将显存压至 O(√L)。',
        codeLines: [
          '# 修复 CUDA OOM：使用 checkpoint() 包裹每个 Transformer 块',
          'def forward_with_ckpt(layers, x):',
          '    for layer in layers:',
          '        x = checkpoint(layer, x, use_reentrant=False)',
          '    return x  # 激活显存从 O(L) 大幅降至 O(sqrt(L))!',
          '# 仅多付出约 +33% 重计算 FLOPs 即可在 24 GB 卡上训练 64+ 层',
        ],
        challenge: {
          prompt:
            '消除 CUDA OOM：64 层 FP32 占用了 83.2 GB！请将其装入 24 GB GPU（Act VRAM <= 16 GB，状态 FITS）。',
          successFeedback: 'OOM 已解决！Checkpointing + BF16 将 83.2 GB 激活显存压低至约 9.2 GB。',
          hintFeedback: '保持层数 >= 64，同时开启激活检查点与 BF16 混合精度。',
        },
      },
      advanced: {
        summary:
          '在 24 GB 单卡训练 96 层模型需要三管齐下：反向模式 VJP（1 趟）、激活检查点（O(√L)）与 BF16（2 字节）。',
        codeLines: [
          '# 96 层显存最优栈：反向 VJP + BF16 + 激活检查点',
          'scaler_free_ctx = torch.amp.autocast("cuda", dtype=torch.bfloat16)',
          'with scaler_free_ctx:',
          '    h = checkpoint_sequential(model.layers, segments=10, input=x)',
          '    loss = F.cross_entropy(lm_head(h), targets)',
          'loss.backward()  # 仅约 11.3 GB 激活显存（对比朴素 124.8 GB）!',
        ],
        challenge: {
          prompt:
            'Staff 96 层训练：修复前向模式 + FP32 + O(L) OOM，达成 CHECKPOINT OPTIMAL（Passes = 1, Act VRAM <= 14 GB）！',
          successFeedback: '显存最优反向传播达成！96 层仅占用约 11.3 GB 激活显存。',
          hintFeedback: '保持层数 = 96，全部启用反向模式传播、激活检查点与 BF16 混合精度。',
        },
      },
    },
  },
  'activations-gradients-init': {
    title: '激活函数、梯度流与参数初始化',
    summary:
      '跨 48 层 3D 网络观察激活方差与雅可比矩阵：Sigmoid 梯度消失 (0.25^L)、N(0,1) 梯度爆炸，以及 GELU/SwiGLU + He 初始化的稳态。',
    params: {
      activation: {
        label: '激活函数',
        options: { 0: 'Sigmoid（梯度消失）', 1: 'ReLU（神经元死亡）', 2: 'GELU / SwiGLU（平滑门控）' },
      },
      initScheme: {
        label: '权重初始化方案',
        options: { 0: '极小 N(0, 0.01)', 1: '过大 N(0, 1.0)', 2: 'He / Kaiming √(2/n)' },
      },
      depth: { label: '网络层数 (L)' },
    },
    architecture: {
      title: '方差保持初始化与平滑门控信号传播',
      nodes: {
        init: { label: 'He / Kaiming 初始化', role: '将权重标准差设为 √(2 / fan_in)' },
        act: { label: 'GELU / SwiGLU', role: '平滑门控非线性，死神经元比例 0%' },
        var: { label: '前向方差 ≈ 1.0', role: '同时避免信号坍缩与 NaN 数值爆炸' },
        grad: { label: '雅可比连乘', role: '跨越 48 层维持 ∏‖J_l‖ 接近 1' },
        eval: { label: '可训练深层网', role: '让第 1 层持续获得健康梯度更新' },
      },
    },
    tiers: {
      basic: {
        summary:
          '深层信号传播本质上是 L 层的连乘：系数小于 1 则指数消失，大于 1 则爆炸。He 初始化配合 GELU/SwiGLU 让方差稳定在 1.0。',
        codeLines: [
          '# 现代 LLM FFN 模块：SwiGLU + Kaiming 初始化',
          'class SwiGLU(nn.Module):',
          '    def __init__(self, d, hidden):',
          '        super().__init__(); self.w12 = nn.Linear(d, 2*hidden); self.w3 = nn.Linear(hidden, d)',
          '        nn.init.kaiming_normal_(self.w12.weight, nonlinearity="relu")',
          '    def forward(self, x): a, b = self.w12(x).chunk(2, -1); return self.w3(F.silu(a) * b)',
        ],
        challenge: {
          prompt:
            '为什么深层 Sigmoid 神经网络的前几层会遭遇灾难性的梯度消失问题？',
          choices: {
            quarter: '其导数 σ′(z) 处处 <= 0.25，经 24 层链式法则连乘后梯度衰减至 ~0.25²⁴ ≈ 10⁻¹⁵',
            negative: 'Sigmoid 会输出大量负值，从而彻底抵消正数权重参数的更新',
            memory: 'Sigmoid 激活函数无法通过反向模式自动微分计算解析导数',
          },
          successFeedback: '正确！每经过一层 Sigmoid，梯度至少衰减 75%，浅层参数几乎完全无法学习！',
          hintFeedback: '选择 Sigmoid，观察 Grad Norm 跌破 1e-4（VANISH!）的过程！',
        },
      },
      intermediate: {
        summary:
          '32 层网络中使用 Sigmoid 或过大的 N(0, 1.0) 会摧毁信号传播。切换为 He/Kaiming 初始化与非饱和激活函数以稳住方差。',
        codeLines: [
          '# 用 He/Kaiming 初始化修复消失或爆炸的深层信号',
          'for m in model.modules():',
          '    if isinstance(m, nn.Linear):',
          '        nn.init.kaiming_normal_(m.weight, mode="fan_in", nonlinearity="relu")',
          '        nn.init.zeros_(m.bias)',
          '# 跨 32 层以上维持前向与反向方差稳定在 ~1.0!',
        ],
        challenge: {
          prompt:
            '抢救深层信号：32 层下 Sigmoid + N(0,1) 崩溃！请实现无消失、无爆炸且 Act Var ≈ 1.0。',
          successFeedback: '信号流已恢复！He/Kaiming + 非饱和激活让方差牢牢稳定在 ~1.0。',
          hintFeedback: '保持层数 >= 32，选择 ReLU 或 GELU/SwiGLU 以及 He / Kaiming √(2/n)。',
        },
      },
      advanced: {
        summary:
          '在 48 层深度下，ReLU 仍会产生失活神经元；GELU/SwiGLU 配合 He/Kaiming 可达成 0% 死神经元与健康单位方差。',
        codeLines: [
          '# 48 层 Transformer FFN：SwiGLU + 深度缩放初始化',
          'def init_deep_mlp(module, depth=48):',
          '    nn.init.kaiming_normal_(module.w_in.weight, nonlinearity="relu")',
          '    # 输出投影按 1/sqrt(2*depth) 缩放，防止 48 层残差方差累积',
          '    nn.init.normal_(module.w_out.weight, std=(2 * depth) ** -0.5)',
          '# 结果：0% 死亡神经元，第 1 层梯度范数依然稳居 ~1.0!',
        ],
        challenge: {
          prompt:
            'Staff 48 层信号流：修复 ReLU + N(0,1) 爆炸，达到 SWIGLU HEALTHY（0% 死单元，梯度稳定）！',
          successFeedback: '完美的 48 层传播！GELU/SwiGLU + He 初始化达成 0% 死亡神经元与健康梯度。',
          hintFeedback: '保持层数 = 48，选择 GELU / SwiGLU 与 He / Kaiming √(2/n)。',
        },
      },
    },
  },
  'norm-batch-layer-rms': {
    title: 'BatchNorm、LayerNorm 与 RMSNorm',
    summary:
      '沿批次轴与特征轴切分 3D [B×T×D] 张量，直观看到 BatchNorm 在微批次下的失效，以及 Pre-LN RMSNorm 为何统治大模型。',
    params: {
      normType: {
        label: '归一化层类型',
        options: { 0: 'BatchNorm（批次轴）', 1: 'LayerNorm（特征轴）', 2: 'RMSNorm（高速大模型）' },
      },
      placement: {
        label: '残差放置位置',
        options: { 0: 'Post-LN（2017 架构）', 1: 'Pre-LN（现代 LLM）' },
      },
      microBatch: { label: '微批次大小 (B)' },
      depth: { label: '模型层数 (L)' },
    },
    architecture: {
      title: '3D 张量 [B×T×D] 归一化切片与 Pre-LN RMSNorm 块',
      nodes: {
        axis: { label: '[B×T×D] 切片器', role: '对比跨批次轴 B 与单 Token 特征轴 D' },
        stats: { label: 'RMS / Layer 统计', role: '省去均值中心化，核函数提速约 1.38 倍' },
        place: { label: 'Pre-LN 残差', role: 'x + F(RMSNorm(x)) 保持主干跳连纯净' },
        'eval-sync': { label: '训练/推理一致', role: 'B = 1 时无滑动均值漂移问题' },
        eval: { label: '稳定 LLM 块', role: '批次无关、60 层高速稳定收敛' },
      },
    },
    tiers: {
      basic: {
        summary:
          'BatchNorm 沿批次维度归一化；LayerNorm 沿每个 Token 的特征维 D 归一化；RMSNorm 进一步省去减均值步骤，大幅加速 LLM。',
        codeLines: [
          '# 现代大模型 Pre-LN RMSNorm 块 (Llama / Gemma / Qwen)',
          'class RMSNorm(nn.Module):',
          '    def __init__(self, d, eps=1e-6):',
          '        super().__init__(); self.w = nn.Parameter(torch.ones(d)); self.eps = eps',
          '    def forward(self, x):',
          '        return x * torch.rsqrt(x.pow(2).mean(-1, keepdim=True) + self.eps) * self.w',
        ],
        challenge: {
          prompt:
            '为什么 Transformer 和大语言模型都采用 LayerNorm 或 RMSNorm，而非 BatchNorm？',
          choices: {
            token: '变长序列与极小微批次（B = 1–4）会让批次统计剧烈抖动；LayerNorm/RMSNorm 严格按单 Token 特征维 D 归一化',
            params: 'BatchNorm 所包含的可学习缩放参数比 LayerNorm 多 100 倍',
            noeval: 'LayerNorm 仅在训练阶段运行，推理时会自动关闭以节省计算',
          },
          successFeedback: '正确！按单 Token 特征维 D 归一化，无论 B = 1 还是 B = 1024 表现完全一致！',
          hintFeedback: '在微批次 B = 2 下切换到 BatchNorm，观察状态立刻跳变为 SMALL-B FAIL!！',
        },
      },
      intermediate: {
        summary:
          '在微批次 B = 2 与 48 层深度下，BatchNorm + Post-LN 同时遭遇统计崩塌与梯度尖峰。请切换为特征维归一化 + Pre-LN。',
        codeLines: [
          '# Pre-LN Transformer 块：保持未经归一化的干净跳连主干',
          'def forward(self, x):',
          '    x = x + self.attn(self.norm1(x))  # Pre-LN 守护残差梯度通路!',
          '    x = x + self.mlp(self.norm2(x))',
          '    return x',
          '# 即使 micro_batch=1 且深度 48+ 层也稳如磐石!',
        ],
        challenge: {
          prompt:
            '修复小批次崩塌：B = 2、48 层下 BatchNorm + Post-LN 失效！达成 Batch Indep = YES 且 Stability = STABLE。',
          successFeedback: '彻底稳住！特征轴归一化 + Pre-LN 同时消除了小批次噪声与深层梯度尖峰。',
          hintFeedback: '保持 B <= 2 与层数 >= 48，选择 LayerNorm 或 RMSNorm 并切换至 Pre-LN。',
        },
      },
      advanced: {
        summary:
          '60 层、B = 1 场景下，Pre-LN RMSNorm 兼顾训练/推理完全一致、60 层稳定性与 ~1.38 倍融合核函数吞吐加速。',
        codeLines: [
          '# PyTorch 2.4+ 融合 RMSNorm 驱动 60 层 Pre-LN LLM',
          'norm = nn.RMSNorm(d_model, eps=1e-6)  # 比 LayerNorm 快约 1.38 倍!',
          'def llm_layer(x, attn, swiglu):',
          '    x = x + attn(norm(x))',
          '    return x + swiglu(norm(x))',
          '# 零批次依赖 · 零均值计算开销!',
        ],
        challenge: {
          prompt:
            'Staff 60 层 LLM 归一化：在 B = 1、层数 = 60 下达成 LLM OPTIMAL（Batch Indep = YES, Kernel Spd >= 1.3x, STABLE）！',
          successFeedback: 'LLM 最优解！Pre-LN RMSNorm 达成 B = 1 一致性、60 层稳定与 1.38 倍核速。',
          hintFeedback: '保持 B = 1 且层数 = 60，选择 RMSNorm（高速大模型）与 Pre-LN。',
        },
      },
    },
  },
  'residual-skip-highways': {
    title: '残差连接与梯度高速公路',
    summary:
      '见证反向梯度沿金色 3D 恒等高速公路（I + ∂F/∂x）畅通穿越 120 层网络，而无跳连的普通深层堆叠彻底退化。',
    params: {
      skipMode: {
        label: '残差拓扑结构',
        options: { 0: '普通堆叠（无跳连）', 1: 'Post-LN 残差', 2: 'Pre-LN 恒等高速路' },
      },
      resScaleOn: {
        label: '分支缩放 1/√(2L)',
        options: { 0: '关闭（无缩放累加）', 1: '开启（GPT-2 / DeepNet 缩放）' },
      },
      depth: { label: '网络层数 (L)' },
    },
    architecture: {
      title: 'Pre-LN 恒等梯度高速公路与 1/√(2L) 分支缩放',
      nodes: {
        input: { label: '浅层嵌入 x₀', role: '通过恒等主干直接接收无损梯度' },
        branch: { label: '缩放分支 F(x)', role: '输出投影乘以 1/√(2L) 控方差' },
        highway: { label: '恒等高速路 (+x)', role: '展开为 2^L 条路径集成的畅通主干' },
        backgrad: { label: '反向 I + ∂F/∂x', role: '穿越 120 层仍保持高梯度幅值' },
        eval: { label: '120 层深网', role: '高验证精度且方差漂移仅 1.08 倍' },
      },
    },
    tiers: {
      basic: {
        summary:
          'ResNet 出现之前，60 层普通网络比 20 层更差！跳连 y = x + F(x) 为前向特征与反向梯度开辟了无障碍恒等高速公路。',
        codeLines: [
          '# 带 GPT-2 1/sqrt(2*L) 分支缩放的 Pre-LN 残差块',
          'class ResidualBlock(nn.Module):',
          '    def __init__(self, d, n_layers):',
          '        super().__init__(); self.norm = nn.RMSNorm(d); self.ff = MLP(d)',
          '        self.ff.out_proj.weight.data *= (2 * n_layers) ** -0.5',
          '    def forward(self, x): return x + self.ff(self.norm(x))',
        ],
        challenge: {
          prompt:
            '残差块导数 ∂y/∂x = I + ∂F/∂x 中，哪一项保证梯度能畅通无阻地传回 100 层网络的第 1 层？',
          choices: {
            identity: '加性单位矩阵 "+ I" 构建了直达浅层的无阻梯度高速公路，即便 ∂F/∂x 很小也不消失',
            dropout: '残差连接会在反向传播时关闭非线性分支 F(x) 的梯度计算',
            pooling: '跳连结构通过最大池化在每一层将梯度幅值强行翻倍',
          },
          successFeedback: '正确！正是这个加性 "+ I" 让梯度能够毫无衰减地穿透上百层网络！',
          hintFeedback: '在普通堆叠与 Pre-LN 恒等高速路间切换，对比 Layer-1 Grad 指标！',
        },
      },
      intermediate: {
        summary:
          '60 层普通堆叠验证精度跌至 54.8%（第 1 层梯度仅 0.0001）。启用跳连高速路可立刻恢复梯度并突破 92% 精度。',
        codeLines: [
          '# 将易退化的普通深层堆叠替换为残差块',
          'for block in self.blocks:',
          '    # 普通堆叠: x = block(x)       -> 第 1 层梯度 ~ 0.0001!',
          '    x = x + block(self.norm(x))    # 恒等高速路 -> 梯度 ~ 0.96!',
          'return x',
          '# 隐式展开为 2^L 条不同深度的路径集成!',
        ],
        challenge: {
          prompt:
            '打破深度退化：60 层普通堆叠跌至 54.8%！请达成 Layer-1 Grad >= 0.75 且 Val Acc >= 92%。',
          successFeedback: '深度退化已破除！跳连高速路将浅层梯度与精度双双拉升至 92% 以上。',
          hintFeedback: '保持层数 >= 60，将残差拓扑切换为 Pre-LN 恒等高速路。',
        },
      },
      advanced: {
        summary:
          '到达 120 层时，无缩放残差会导致激活方差漂移至 6.4 倍！结合 Pre-LN 与 1/√(2L) 分支缩放，将方差死锁在 1.08 倍。',
        codeLines: [
          '# Staff 120 层 DeepNet / GPT-2 残差分支缩放',
          'scale = 1.0 / math.sqrt(2.0 * num_layers)  # 1 / sqrt(240) ≈ 0.065',
          'for block in model.blocks:',
          '    block.attn.o_proj.weight.data.mul_(scale)',
          '    block.mlp.down_proj.weight.data.mul_(scale)',
          '# 120 层超深网络下依然将方差漂移稳控在 ~1.08x!',
        ],
        challenge: {
          prompt:
            'Staff 120 层主干：将 120 层无缩放 Post-LN 升级为 SUPERHIGHWAY（Layer-1 Grad >= 0.90, Drift <= 1.2x）！',
          successFeedback: '120 层超级高速路就绪！Pre-LN + 1/√(2L) 达成 0.96 梯度与 1.08 倍低漂移。',
          hintFeedback: '保持层数 = 120，启用 Pre-LN 恒等高速路并开启分支缩放 1/√(2L)。',
        },
      },
    },
  },
  'convolutions-receptive-fields': {
    title: '卷积与感受野金字塔',
    summary:
      '观察堆叠与空洞卷积如何逐层撑大 3D 感受野金字塔，同时深度可分离卷积将参数量与计算量压缩约 8 倍。',
    params: {
      convType: {
        label: '网络层架构',
        options: { 0: '全连接 MLP（无共享）', 1: '标准 2D 卷积', 2: '深度可分离卷积 (DW-Sep)' },
      },
      kernelSize: { label: '卷积核尺寸 (k)' },
      numLayers: { label: '卷积层数 (L)' },
      dilation: { label: '空洞率 Dilation (d)' },
    },
    architecture: {
      title: '空洞深度可分离卷积与多尺度感受野金字塔',
      nodes: {
        kernel: { label: '共享卷积核', role: '具备平移等变性的局部空间滤波器' },
        factor: { label: 'DW k×k + PW 1×1', role: '解耦空间滤波与通道混合（省 ~8 倍）' },
        rf: { label: '空洞感受野', role: '精确按 1 + L·(k−1)·d 几何扩张' },
        pyramid: { label: '多尺度特征图', role: '边缘 → 纹理 → 全局语义逐级聚合' },
        eval: { label: '端侧视觉闸门', role: '极小参数预算下获取广阔上下文' },
      },
    },
    tiers: {
      basic: {
        summary:
          '卷积通过权重共享获得平移等变性；堆叠 3×3 核与空洞率可扩大感受野；深度可分离卷积将参数量骤降约 8 倍。',
        codeLines: [
          '# MobileNet / ConvNeXt 风格：空洞深度可分离卷积',
          'dw = nn.Conv2d(256, 256, kernel_size=3, padding=2, dilation=2, groups=256)',
          'pw = nn.Conv2d(256, 256, kernel_size=1)  # 1x1 逐点通道混合',
          'block = nn.Sequential(dw, nn.GELU(), pw)',
          '# 感受野 RF = 1 + L*(k-1)*d，参数比标准 3x3 少约 8.6 倍!',
          'out = block(img_feat)',
        ],
        challenge: {
          prompt:
            '为什么深度可分离卷积（Depthwise 3×3 + Pointwise 1×1）相比标准 3×3（256→256）能减少近 8–9 倍参数和乘加？',
          choices: {
            factor: '它将空间滤波（k²·C）与通道混合（C_in·C_out）解耦，把 k²·C² 拆分为 k²·C + C²',
            drop: '它在执行卷积滤波之前永久丢弃了 85% 的输入图像像素',
            stride: '深度可分离卷积在数学上不允许使用 3×3 卷积核',
          },
          successFeedback: '正确！解耦空间滤波与跨通道融合，理论压缩比接近 k²（约 8.6 倍）！',
          hintFeedback: '在标准 2D 卷积与深度可分离卷积之间切换，观察 Efficiency 指标变化！',
        },
      },
      intermediate: {
        summary:
          '直接用全连接 MLP 处理图像会耗费 58M 参数且丧失平移等变性。请换用权重共享 2D 卷积 + 空洞率并控参在 2.5M 以内。',
        codeLines: [
          '# 用权重共享 3x3 卷积替代臃肿的全连接 MLP',
          'backbone = nn.Sequential(',
          '    *[nn.Conv2d(256, 256, kernel_size=3, padding=1) for _ in range(4)]',
          ')  # 参数从 58.5M 降至 2.36M，同时具备平移等变性!',
          'feat = backbone(x)',
          '# 有效感受野 = 9x9（开启 dilation=2 后直达 17x17）',
        ],
        challenge: {
          prompt:
            '遏制参数爆炸：全连接 MLP 耗费 58.5M 且无等变性！请达成 Equivariant = YES、RF >= 17×17、Params <= 2.5M。',
          successFeedback: '紧凑视觉主干就绪！权重共享 + 空洞率在 2.5M 内覆盖了广阔感受野。',
          hintFeedback: '切换为标准或深度可分离卷积，设置层数 >= 4 且空洞率 >= 2。',
        },
      },
      advanced: {
        summary:
          '端侧视觉模型要求参数 <= 0.5M 的同时覆盖广域感受野（RF >= 25×25）。请组合深度可分离卷积与空洞率 d >= 3。',
        codeLines: [
          '# 端侧视觉主干：空洞深度可分离卷积 (< 0.5M 参数)',
          'def dw_sep(c, k=3, d=3):',
          '    return nn.Sequential(nn.Conv2d(c, c, k, padding=d, dilation=d, groups=c),',
          '                         nn.Conv2d(c, c, 1), nn.GELU())',
          'net = nn.Sequential(*[dw_sep(256, k=3, d=3) for _ in range(4)])',
          '# 仅需 0.27M 参数（精简 8.6 倍）即可获得 25x25 感受野!',
        ],
        challenge: {
          prompt:
            'Staff 端侧预算：将笨重的 6.55M 5×5 卷积优化为 EDGE OPTIMAL（RF >= 25×25, Params <= 0.5M, Efficiency >= 8x）！',
          successFeedback: '极致端侧设计！空洞深度可分离卷积以不足 0.5M 参数达成 >= 25×25 感受野。',
          hintFeedback: '选择深度可分离卷积、核尺寸 k = 3、层数 4–6 且空洞率 d >= 3。',
        },
      },
    },
  },
  'recurrent-ssm-sequences': {
    title: 'RNN、LSTM 与状态空间模型 (SSM)',
    summary:
      '将串行 3D RNN/LSTM 链与拥有内容门控及 O(1) 推理状态的选择性 SSM（Mamba）并行前缀扫描树直接对比。',
    params: {
      seqArch: {
        label: '序列架构',
        options: { 0: '朴素 RNN（梯度消失）', 1: 'LSTM / GRU（串行 O(T)）', 2: '选择性 SSM / Mamba' },
      },
      selectiveGate: {
        label: 'SSM 选择门控',
        options: { 0: '静态 LTI（S4）', 1: '选择性 Δ(x), B(x), C(x)' },
      },
      seqLen: { label: '序列长度 (T)' },
    },
    architecture: {
      title: '选择性状态空间模型 (Mamba)：并行前缀扫描与 O(1) 推理状态',
      nodes: {
        seq: { label: '长程 Token 流', role: '在 8K+ 跨度中检索稀疏关键信息' },
        gate: { label: '选择性 Δ(x), B, C', role: '依据输入内容动态决定写入或遗忘' },
        scan: { label: '并行前缀扫描树', role: '利用结合律实现 O(log T) GPU 并行训练' },
        infer: { label: 'O(1) 定长状态 hₜ', role: '解码阶段无 KV 缓存线性增长开销' },
        eval: { label: '长上下文引擎', role: '高速并行训练 + 线性 O(T) 扩展能力' },
      },
    },
    tiers: {
      basic: {
        summary:
          '朴素 RNN 遗忘快且串行训练；LSTM 门控更稳但仍是串行 O(T)；选择性 SSM（Mamba）兼具并行扫描训练与 O(1) 推理显存。',
        codeLines: [
          '# 选择性 SSM 递推：h_t = A_bar(x_t)*h_{t-1} + B_bar(x_t)*x_t',
          'delta = F.softplus(proj_dt(x))   # 随输入内容动态变化的步长!',
          'A_bar = torch.exp(delta * A)     # 选择性状态衰减',
          'B_bar = delta * proj_B(x)        # 选择性写入隐藏状态 h',
          'h = parallel_associative_scan(A_bar, B_bar * x)  # O(log T) 并行扫描!',
          'y = (h * proj_C(x)).sum(-1)      # 推理阶段仅占 O(1) 常数显存!',
        ],
        challenge: {
          prompt:
            '是什么核心突破让选择性 SSM（Mamba）同时实现 4,096 Token 并行训练与 O(1) 常数显存推理？',
          choices: {
            assoc: '由于 hₜ = Āₜhₜ₋₁ + B̄ₜxₜ 对 hₜ₋₁ 呈线性关系满足结合律，训练可用 O(log T) 并行扫描，推理仅需 O(1) 步进',
            drop_h: '状态空间模型在训练期间会彻底丢弃所有隐藏状态向量',
            kv: '状态空间模型在推理时缓存了完整的 O(T²) 注意力矩阵',
          },
          successFeedback: '正确！线性递推的结合律完美统一了 GPU 并行训练与 O(1) 恒定推理显存！',
          hintFeedback: '从 LSTM 切换到选择性 SSM / Mamba，看 Train Scan 瞬间变为 PARALLEL！',
        },
      },
      intermediate: {
        summary:
          '在 2,048 Token 上，朴素 RNN 记忆召回跌至 ~8% 且受限于串行瓶颈。切换选择性 SSM 即可解锁并行训练与 > 90% 召回率。',
        codeLines: [
          '# 用硬件感知的选择性 SSM 替换串行朴素 RNN',
          'from mamba_ssm import Mamba',
          'layer = Mamba(d_model=512, d_state=16, d_conv=4, expand=2).cuda()',
          'y = layer(x_2048)  # 融合 GPU 并行扫描 + O(1) 恒定状态!',
          '# 彻底打破串行 O(T) 随时间反向传播瓶颈',
          'assert y.shape == x_2048.shape',
        ],
        challenge: {
          prompt:
            '冲破串行 BPTT 高墙：T = 2048 下朴素 RNN 溃败！请达成 Train Scan = PARALLEL 且 Long Recall >= 90%。',
          successFeedback: '并行扫描已解锁！选择性 SSM 在 2K+ 序列上达成 94% 长程召回。',
          hintFeedback: '保持序列长度 >= 2048，选择选择性 SSM / Mamba 并开启选择门控。',
        },
      },
      advanced: {
        summary:
          '面对 8,192 Token 流，静态 LTI SSM（S4）无法按内容过滤噪声，而 LSTM 陷入串行停滞。组合选择性 SSM + Δ(x), B(x), C(x)。',
        codeLines: [
          '# Staff 8K 流式处理：选择性 Mamba + 混合注意力栈',
          'for step_block in hybrid_mamba_transformer_stack:',
          '    # 6:1 的 Mamba (O(1) 状态) 与注意力层混合配比!',
          '    x = step_block(x)  # 8K 并行扫描 + 94% 关联记忆召回',
          '# 长上下文推理 KV 缓存显存直降约 6 倍!',
          'print("8K Streaming Decode: O(1) state per Mamba layer")',
        ],
        challenge: {
          prompt:
            'Staff 8K 基准测试：在 T = 8192 下达成 MAMBA OPTIMAL（PARALLEL >= 40x, Long Recall >= 92%）！',
          successFeedback: 'Mamba 最优 8K 引擎就绪！并行扫描 + 选择门控实现 48 倍提速与 94% 召回率。',
          hintFeedback: '保持序列长度 = 8192，同时启用选择性 SSM / Mamba 与选择性 Δ(x), B(x), C(x)。',
        },
      },
    },
  },
};
