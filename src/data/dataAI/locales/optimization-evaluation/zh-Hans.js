export default {
  'gradient-descent-schedules': {
    title: '梯度下降与学习率调度',
    summary:
      '观察 3D 轨迹围绕 η < 2/L 稳定边界滑入（或炸出）损失碗，结合线性预热与余弦退火平稳落入最优谷底。',
    params: {
      scheduleType: {
        label: '学习率调度',
        options: { 0: '恒定学习率', 1: '阶梯衰减', 2: '余弦退火 (Cosine)' },
      },
      warmupOn: {
        label: '线性预热 Warmup',
        options: { 0: '关闭 (直冲峰值)', 1: '开启 (平滑爬坡)' },
      },
      lr: { label: '峰值学习率 η' },
      sharpInit: {
        label: '初始曲率',
        options: { 0: '平滑起点 (L = 4.8)', 1: '陡峭 Transformer 起点' },
      },
    },
    architecture: {
      title: '线性预热 + 余弦退火梯度下降优化循环',
      nodes: {
        warmup: { label: '线性预热', role: '保护初期陡峭梯度避免剧烈震荡' },
        step: { label: '稳定边界 2/L', role: '确保步长 η 落在收敛半径内' },
        scheduler: { label: '余弦调度器', role: '将 η 平滑退火至 η_min' },
        basin: { label: '谷底收敛', role: '压制极小点附近的小批量噪声' },
        eval: { label: '终值损失门禁', role: '验证稳定且低损失的收敛结果' },
      },
    },
    tiers: {
      basic: {
        summary:
          '梯度下降仅在 η < 2/L 时收敛。将线性预热与余弦退火结合，可实现前期快速下降、后期精准停靠谷底。',
        codeLines: [
          '# PyTorch 线性预热 + 余弦退火学习率调度',
          'warmup = LinearLR(opt, start_factor=0.1, total_iters=warmup_steps)',
          'cosine = CosineAnnealingLR(opt, T_max=total_steps - warmup_steps, eta_min=1e-5)',
          'sched = SequentialLR(opt, [warmup, cosine], milestones=[warmup_steps])',
          'for batch in loader:',
          '    loss.backward(); opt.step(); sched.step(); opt.zero_grad()',
        ],
        challenge: {
          prompt:
            '在曲率为 L 的二次损失碗上，如果恒定学习率 η 严格大于 2 / L，会发生什么？',
          choices: {
            diverge: '每一步都会冲过对侧碗壁且振幅不断放大，最终导致损失爆炸为 NaN',
            faster: '梯度下降只需一步就能精准跳入全局最小点',
            freeze: '梯度会立刻衰减为零，权重从此不再更新',
          },
          successFeedback: '完全正确！一旦 η > 2/L，收缩因子 |1 − ηL| > 1 会使误差呈指数级放大。',
          hintFeedback: '将峰值学习率 η 拉高到 0.44 以上，观察 Stability 变成 DIVERGED! (NaN)。',
        },
      },
      intermediate: {
        summary:
          '恒定学习率 0.64 冲破 2/L 导致 NaN 爆炸。把 η 降回稳定区 (0.12–0.24) 并启用余弦退火以落入低谷。',
        codeLines: [
          '# 用安全峰值 + 余弦退火替换不稳定的恒定学习率',
          'opt = torch.optim.SGD(model.parameters(), lr=0.16)',
          'sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=100)',
          'for step in range(100):',
          '    opt.zero_grad(); loss = criterion(model(x), y)',
          '    loss.backward(); opt.step(); sched.step()',
        ],
        challenge: {
          prompt:
            '遏制 NaN 爆炸：恒定 η = 0.64 越过 2/L！请稳定训练达成 STABLE 且 Final Loss <= 0.11。',
          successFeedback: '平滑收敛！控制在 2/L 以内并配合退火让 Final Loss 降至 0.11 以下。',
          hintFeedback: '将峰值学习率 η 降至 0.12–0.24 并选择余弦退火。',
        },
      },
      advanced: {
        summary:
          '现代 Transformer 起步于陡峭曲率区，直接上峰值会立刻发散。开启线性预热与余弦退火即可稳稳抵达最低谷。',
        codeLines: [
          '# Transformer 标准配方：5% 线性预热 -> 余弦降至 0.1x 峰值',
          'def lr_lambda(step):',
          '    if step < warmup_steps: return (step + 1) / warmup_steps',
          '    prog = (step - warmup_steps) / max(1, total_steps - warmup_steps)',
          '    return 0.1 + 0.45 * (1.0 + math.cos(math.pi * prog))',
          'sched = torch.optim.lr_scheduler.LambdaLR(opt, lr_lambda)',
        ],
        challenge: {
          prompt:
            '专家级 Transformer 调度：在陡峭起点下达成 COSINE OPTIMAL（Final Loss <= 0.085、STABLE、Warmup 开启）！',
          successFeedback: '教科书级 LLM 调度！线性预热 + 余弦退火稳住陡峭起点并达到最优损失。',
          hintFeedback: '保持陡峭 Transformer 起点，开启线性预热、选用余弦退火并设 η ≈ 0.16–0.20。',
        },
      },
    },
  },
  'momentum-rmsprop-adam': {
    title: '动量、RMSProp 与 AdamW',
    summary:
      '在 3D 100:1 各向异性峡谷中对比 SGD、动量、耦合 Adam 与解耦 AdamW，直观理解 √v̂ₜ 自适应缩放与解耦权重衰减为何称霸深度学习。',
    params: {
      optimizer: {
        label: '优化器',
        options: { 0: '基础 SGD', 1: 'SGD + 动量', 2: 'Adam (耦合 L2)', 3: 'AdamW (解耦 WD)' },
      },
      beta1: { label: '动量系数 β₁' },
      weightDecay: { label: '权重衰减 λ' },
      ravineOn: {
        label: '曲率地形',
        options: { 0: '各向同性碗 (1:1)', 1: '各向异性峡谷 (100:1)' },
      },
    },
    architecture: {
      title: 'AdamW 自适应一/二阶矩与解耦权重衰减循环',
      nodes: {
        grad: { label: '小批量梯度 gₜ', role: '计算不同曲率轴上的参数梯度' },
        mom: { label: '一阶矩 m̂ₜ', role: 'EMA β₁ 抵消峡谷两侧剧烈折返' },
        adapt: { label: '二阶矩 √v̂ₜ', role: '按参数逐维归一化陡坡与缓坡' },
        decay: { label: '解耦衰减 λθ', role: '在 √v̂ₜ 之外对权重均匀施加衰减' },
        eval: { label: '泛化门禁', role: '兼顾极速收敛与窄验证泛化差' },
      },
    },
    tiers: {
      basic: {
        summary:
          '动量用梯度滑动平均 (mₜ) 消除折返；Adam 用 √vₜ 归一化各轴曲率；AdamW 将权重衰减从自适应分母中解耦，显著提升泛化。',
        codeLines: [
          '# 深度学习与大语言模型标准优化器：PyTorch AdamW',
          'opt = torch.optim.AdamW(',
          '    model.parameters(), lr=3e-4,',
          '    betas=(0.9, 0.95), eps=1e-8,',
          '    weight_decay=0.04,  # 与自适应 √v̂ 完全解耦！',
          ')',
        ],
        challenge: {
          prompt:
            '为什么解耦权重衰减的 AdamW 在泛化表现上明显优于将 L2 惩罚直接加进损失函数的经典 Adam？',
          choices: {
            decouple: '经典 Adam 中 λw 会被自适应 √v̂ₜ 除小，导致大梯度参数正则不足；AdamW 在 √v̂ₜ 之外直接均匀衰减权重',
            nomom: 'AdamW 彻底移除了第一动量 β₁ 以降低计算量',
            exact: 'AdamW 在每一步都会精确求解完整海森矩阵的逆',
          },
          successFeedback: '完全正确！解耦权重衰减确保所有权重获得一致的正则收缩，大幅收窄泛化差距。',
          hintFeedback: '在 Adam (耦合 L2) 与 AdamW (解耦 WD) 之间切换并观察 Gen Gap！',
        },
      },
      intermediate: {
        summary:
          '在 100:1 峡谷中基础 SGD 疯狂撞墙耗时 460 步！启用动量或自适应 √v̂ₜ 可将收敛步数压至 85 步以内。',
        codeLines: [
          '# 用动量或 AdamW 摆脱 100:1 各向异性峡谷震荡',
          'opt = torch.optim.SGD(model.parameters(), lr=0.05, momentum=0.90, weight_decay=0.04)',
          '# 或使用 AdamW 进行逐参数曲率自适应：',
          'opt_adamw = torch.optim.AdamW(model.parameters(), lr=3e-4, betas=(0.9, 0.999), weight_decay=0.04)',
          'loss.backward(); opt_adamw.step(); opt_adamw.zero_grad()',
          '# 步数从 460 (SGD) 骤降至 ~44 (AdamW)！',
        ],
        challenge: {
          prompt:
            '打破峡谷之字震荡：SGD 需 460 步！升级优化器与 β₁ 达成 Steps <= 85 且 Val Loss <= 0.14。',
          successFeedback: '震荡彻底平息！动量 / 自适应缩放沿谷底笔直滑向最优点。',
          hintFeedback: '保持 100:1 峡谷，选择 SGD + 动量或 AdamW 并将 β₁ 调至 >= 0.85。',
        },
      },
      advanced: {
        summary:
          '耦合 Adam 虽然走得快，但会留下 0.056 的泛化差距。切到 AdamW 并设 β₁ >= 0.85 与 λ ∈ [0.02, 0.08] 即可达成巅峰表现。',
        codeLines: [
          '# 专家级 LLM 配方：区分衰减与非衰减参数组的 AdamW',
          'decay_params = [p for n, p in model.named_parameters() if p.ndim >= 2]',
          'nodecay_params = [p for n, p in model.named_parameters() if p.ndim < 2]',
          'opt = torch.optim.AdamW([',
          '    {"params": decay_params, "weight_decay": 0.04},',
          '    {"params": nodecay_params, "weight_decay": 0.0}], lr=3e-4, betas=(0.9, 0.95))',
        ],
        challenge: {
          prompt:
            '专家级 AdamW 精通：修复 100:1 峡谷中的耦合 Adam，达成 ADAMW OPTIMAL（Steps <= 55、Gen Gap <= 0.025）！',
          successFeedback: '最优 AdamW！√v̂ₜ + 解耦衰减仅用 ~44 步收敛并将泛化差压低至 0.018。',
          hintFeedback: '保持 100:1 峡谷，选用 AdamW (解耦 WD)、β₁ >= 0.85 与权重衰减 λ = 0.04。',
        },
      },
    },
  },
  'loss-landscapes-conditioning': {
    title: '损失地形与病态条件数',
    summary:
      '穿行包含海森悬崖、鞍点与尖锐/平坦极小值的 3D 非凸地形，运用梯度裁剪、LayerNorm 预处理与随机批量噪声寻找平坦低谷。',
    params: {
      gradClipOn: {
        label: '梯度裁剪',
        options: { 0: '关闭 (悬崖爆炸!)', 1: 'clip_grad_norm_(1.0)' },
      },
      precondOn: {
        label: '归一化 / 预处理',
        options: { 0: '未归一化 (κ = 2400)', 1: 'LayerNorm / 残差 (κ = 14)' },
      },
      batchSize: { label: '小批量大小' },
      steepCliff: {
        label: '损失悬崖风险',
        options: { 0: '缓和地形', 1: '陡峭非凸悬崖' },
      },
    },
    architecture: {
      title: '条件优化损失地形、全局范数裁剪与平坦极小值导航',
      nodes: {
        hessian: { label: '海森谱调节', role: '借归一化压低 κ = λ_max / λ_min' },
        saddle: { label: '随机小批量', role: '梯度噪声助推逃离鞍点与尖锐陷阱' },
        clip: { label: '全局范数裁剪', role: '沿陡崖将 ‖g‖ 稳稳限制在 1.0 内' },
        basin: { label: '平坦极小谷', role: '宽缓曲率抵御训练到测试分布偏移' },
        eval: { label: '测试泛化评估', role: '在分布偏移下依然保持极低测试损失' },
      },
    },
    tiers: {
      basic: {
        summary:
          '深度网络损失面布满鞍点、陡崖和宽窄各异的谷地。梯度裁剪阻止悬崖飞出，而随机噪声把参数引入宽阔平坦的极小值。',
        codeLines: [
          '# 深度训练稳定标配：全局梯度范数裁剪',
          'loss = criterion(model(x), y)',
          'loss.backward()',
          'grad_norm = torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)',
          'optimizer.step()  # 遇到陡峭非凸悬崖依旧安全！',
          'optimizer.zero_grad(set_to_none=True)',
        ],
        challenge: {
          prompt:
            '深度相同时，为什么“宽阔平坦的极小值”在未见测试集上的泛化远胜“狭窄尖锐的极小值”？',
          choices: {
            shift: '训练与测试损失面只要发生轻微水平偏移，窄尖峡谷中的损失就会飙升，而平坦谷地几乎不受影响',
            lower: '尖锐极小值的训练集损失总是高于平坦极小值',
            memory: '平坦极小值推理时只需一半 GPU 显存',
          },
          successFeedback: '完全正确！平坦度本质上是对训练—测试分布偏移的几何鲁棒性。',
          hintFeedback: '对比小批量 64 (FLAT MINIMUM) 与 512 (SHARP TRAP) 下的 Test Loss！',
        },
      },
      intermediate: {
        summary:
          '在陡峭悬崖不加 clip_grad_norm_(1.0) 会让 ‖g‖ 冲破 28 并把参数弹飞至 NaN。开启全局范数裁剪即可化险为夷。',
        codeLines: [
          '# 当全局梯度范数 ‖g‖ > max_norm 时保持方向等比例缩放',
          'total_norm = torch.nn.utils.clip_grad_norm_(',
          '    model.parameters(), max_norm=1.0, norm_type=2.0',
          ')',
          'if total_norm > 5.0: log_warning("悬崖梯度峰值已裁剪!", total_norm)',
          'optimizer.step()',
        ],
        challenge: {
          prompt:
            '穿越损失悬崖：未裁剪梯度飙升至 28.0 (EXPLODED!)！请开启保护达成 ‖g‖ <= 1.0 且 Test Loss <= 0.12。',
          successFeedback: '成功驯服悬崖！全局梯度裁剪既保住了下降方向又杜绝了 NaN。',
          hintFeedback: '保持陡峭非凸悬崖开启，并将梯度裁剪切换为 clip_grad_norm_(1.0)。',
        },
      },
      advanced: {
        summary:
          '端到端几何稳健需要三管齐下：LayerNorm 条件优化 (κ = 14)、全局梯度裁剪 (‖g‖ <= 1.0) 以及适中小批量 (<= 128) 进入平坦谷底。',
        codeLines: [
          '# 完整几何稳定栈：归一化 + 裁剪 + 平坦盆地小批量',
          'model = PreNormResidualNet(d_model=512)  # 将海森 κ 降至 14',
          'loader = DataLoader(ds, batch_size=64, shuffle=True)  # 平坦探索噪声',
          'for x, y in loader:',
          '    loss = loss_fn(model(x), y); loss.backward()',
          '    clip_grad_norm_(model.parameters(), 1.0); opt.step(); opt.zero_grad()',
        ],
        challenge: {
          prompt:
            '专家级地形驾驭：在悬崖下摆脱 κ=2400 + Sharp Trap + 梯度爆炸，达成 FLAT & STABLE（FLAT MINIMUM、Test Loss <= 0.12）！',
          successFeedback: '出神入化的导航！预处理 + 梯度裁剪 + 随机小批量稳稳落入平坦极小值。',
          hintFeedback: '保持陡崖开启，启用裁剪与 LayerNorm，并将小批量调至 <= 128。',
        },
      },
    },
  },
  'roc-pr-threshold-tradeoffs': {
    title: 'ROC / PR 曲线与阈值权衡',
    summary:
      '在 1% 罕见事件不平衡下并排对比 3D ROC 与 PR 曲线，戳破 ROC-AUC 幻觉，并用非对称成本矩阵寻找业务最优阈值 τ。',
    params: {
      classWeightOn: {
        label: '少数类目标',
        options: { 0: '无权重损失 (PR 偏弱)', 1: '成本加权 / PR 调优' },
      },
      threshold: { label: '决策阈值 τ' },
      posRatePct: { label: '正例基准占比 %' },
      fnCostMult: { label: '漏检欺诈成本 (×FP)' },
    },
    architecture: {
      title: '极度不平衡排序评估 (PR-AUC) 与成本敏感工作点引擎',
      nodes: {
        prior: { label: '1% 罕见正例先验', role: '99:1 负例压倒性主导 FPR 分母' },
        curves: { label: 'ROC vs PR 曲线', role: 'PR-AUC 剔除真负例反映真实精确率' },
        thresh: { label: '阈值滑块 τ', role: '精确选定精确率 / 召回率工作点' },
        cost: { label: '成本矩阵引擎', role: '直接最小化 FP·c_FP + FN·c_FN' },
        eval: { label: '业务最优决策', role: '上线期望损失最低的告警策略' },
      },
    },
    tiers: {
      basic: {
        summary:
          '在 1% 罕见欺诈场景中，99% 的真负例会让 ROC-AUC 虚高。务必使用 PR-AUC 评估并依据业务成本矩阵选定 τ。',
        codeLines: [
          '# 使用 PR-AUC + 显式成本矩阵评估罕见事件模型',
          'from sklearn.metrics import average_precision_score, precision_recall_curve',
          'pr_auc = average_precision_score(y_val, probs)',
          'prec, rec, thresh = precision_recall_curve(y_val, probs)',
          'best_tau = min(thresh, key=lambda t: expected_cost(y_val, probs >= t, fn_mult=10))',
          'print(f"PR-AUC={pr_auc:.2f}, 成本最优tau={best_tau:.2f}")',
        ],
        challenge: {
          prompt:
            '在 1% 欺诈数据集上，某模型 ROC-AUC 高达 0.93 却每抓 1 个真欺诈就误报 9 次，为何 ROC-AUC 看起来如此光鲜？',
          choices: {
            tn_dom: '因为 99% 样本为负例，哪怕 1% 的假阳性率也会淹没告警而 ROC 变化甚微；PR 曲线剔除真负例直接暴露精确率暴跌',
            bug: '正例占比低于 5% 时 ROC-AUC 在数学上无法计算',
            thresh: 'ROC-AUC 只衡量固定阈值 0.50 时的准确率',
          },
          successFeedback: '完全正确！处理罕见正例时，PR-AUC 才能诚实揭示 ROC-AUC 掩盖的误报洪水。',
          hintFeedback: '在 1% 占比与无权重下查看 ROC / PR：ROC = 0.93 而 PR 仅 0.46！',
        },
      },
      intermediate: {
        summary:
          '高阈值 (τ = 0.80) 会漏掉绝大部分罕见欺诈造成巨额损失。启用成本加权训练并调低 τ 即可兼顾高召回与低业务成本。',
        codeLines: [
          '# 成本加权训练并扫描阈值寻找最小期望损失',
          'clf = LogisticRegression(class_weight={0: 1, 1: 10}).fit(X_tr, y_tr)',
          'probs = clf.predict_proba(X_val)[:, 1]',
          'costs = [fp_cost(probs >= t) + 10 * fn_cost(probs >= t) for t in grid]',
          'tau_opt = grid[int(np.argmin(costs))]',
          'print("最优业务工作阈值:", tau_opt)',
        ],
        challenge: {
          prompt:
            '止住漏检亏损：1% 占比与 10× 漏检成本下 τ = 0.80 漏掉大量欺诈！请达成 PR-AUC >= 0.78、Recall >= 85% 且 Biz Cost <= $42k。',
          successFeedback: '精准锁定工作点！成本加权 + 下调 τ 大幅削减损失并把召回拉上 85%。',
          hintFeedback: '保持 1% 与 10× 成本，开启成本加权 / PR 调优并将 τ 下调至 0.25–0.40。',
        },
      },
      advanced: {
        summary:
          '当漏检欺诈成本高达人工复核的 18 倍时，贝叶斯最优阈值进一步下移，依托高 PR-AUC 与低 τ 守住 88%+ 召回与最低总损失。',
        codeLines: [
          '# 贝叶斯最优决策规则：当 P(fraud|x) >= c_FP / (c_FP + c_FN) 时触发告警',
          'c_fp, c_fn = 15.0, 15.0 * 18.0',
          'bayes_tau = c_fp / (c_fp + c_fn)  # 远低于默认 0.50！',
          'flags = (calibrated_probs >= bayes_tau).astype(int)',
          'print("Recall:", recall_score(y_val, flags), "PR-AUC:", average_precision_score(y_val, calibrated_probs))',
          '# 搭配概率校准即可让贝叶斯阈值精确生效！',
        ],
        challenge: {
          prompt:
            '专家级欺诈工作点：在 1% 占比与 >= 18× FN 成本下达成 COST OPTIMAL（PR-AUC >= 0.78、Recall >= 88%、Biz Cost <= $42k）！',
          successFeedback: '贝叶斯最优风控策略！高 PR-AUC 与成本敏感阈值以最低总成本捕获 >= 88% 欺诈。',
          hintFeedback: '保持 1% 与 >= 18× 成本，开启成本加权并将 τ 调至 0.20–0.35。',
        },
      },
    },
  },
  'calibration-brier-ece': {
    title: '概率校准与 ECE / Brier 分数',
    summary:
      '将 3D 可靠性阶梯图拉回 45° 完美对角线，压低期望校准误差 (ECE) 与 Brier 分数，对比温度缩放与等渗回归。',
    params: {
      calMethod: {
        label: '校准方法',
        options: { 0: '未校准 (原始 Softmax)', 1: '温度缩放 (z/T)', 2: '等渗回归 (Isotonic)' },
      },
      temperatureT: { label: '温度参数 T' },
      calibSamples: { label: '校准留出样本 N' },
      overconfident: {
        label: '模型锐度',
        options: { 0: '表现良好', 1: '过度自信深度网络' },
      },
    },
    architecture: {
      title: '后处理温度缩放、可靠性图与 Brier 校准流水线',
      nodes: {
        logits: { label: '原始深层 Logits', role: '过度自信的未校准 Softmax 输出' },
        bins: { label: '可靠性分箱', role: '对比预测置信度与真实命中率' },
        calibrator: { label: '温度缩放 (z/T)', role: '单标量 T 保持 Top-1 排名不变' },
        brier: { label: 'ECE & Brier 仪表', role: '严格恰当评分规则校准校验' },
        eval: { label: '校准后概率', role: '支撑风险决策与贝叶斯阈值的可信概率' },
      },
    },
    tiers: {
      basic: {
        summary:
          '所谓校准，即模型预测 80% 概率时实际命中率也应为 80%。深度网络常过度自信，可用事后温度缩放 σ(z/T) 优雅修复。',
        codeLines: [
          '# 在验证集 NLL 上拟合单一温度标量 T (PyTorch)',
          'T = torch.nn.Parameter(torch.ones(1) * 1.5)',
          'opt = torch.optim.LBFGS([T], lr=0.05, max_iter=50)',
          'def closure(): opt.zero_grad(); loss = F.cross_entropy(logits / T, y); loss.backward(); return loss',
          'opt.step(closure)',
          'cal_probs = torch.softmax(test_logits / T.detach(), dim=-1)  # Argmax 零变化！',
        ],
        challenge: {
          prompt:
            '哪一项独特数学性质让温度缩放 (logits / T) 成为深度神经网络与大语言模型的首选校准方案？',
          choices: {
            rank: '所有 logits 除以正标量 T 是严格单调变换，既平滑过度自信又 100% 保持 Top-1 argmax 预测不变',
            retrain: '温度缩放会从头重新训练整个神经网络的全部权重',
            binary: '温度缩放只适用于决策树模型而不适用于神经网络',
          },
          successFeedback: '完全正确！只需 1 个标量 T，既防过拟合又绝不改变 Top-1 准确率。',
          hintFeedback: '切换校准方法为温度缩放，确认 Top-1 Kept = 100%！',
        },
      },
      intermediate: {
        summary:
          '过度自信网络在 45° 对角线下方严重偏离 (ECE = 14.8%)。启用温度缩放并将 T 调至 2.0 附近即可贴回对角线。',
        codeLines: [
          '# 对比校准前后的 ECE 与 Brier 分数',
          'from sklearn.metrics import brier_score_loss',
          'raw_brier = brier_score_loss(y_val, raw_probs)',
          'cal_probs = sigmoid(val_logits / best_T)',
          'cal_brier = brier_score_loss(y_val, cal_probs)',
          'print(f"Brier 改善: {raw_brier:.3f} -> {cal_brier:.3f}")',
        ],
        challenge: {
          prompt:
            '治愈过度自信：原始 Softmax 的 ECE = 14.8%、Brier = 0.221！请达成 CALIBRATED（ECE <= 2.5%、Brier <= 0.12）。',
          successFeedback: '校准精准到位！温度缩放将可靠性柱状图齐刷刷贴回 45° 对角线。',
          hintFeedback: '选择温度缩放 (z/T) 并将温度 T 调至 1.8–2.2。',
        },
      },
      advanced: {
        summary:
          '当校准留出集仅有 100 条样本时，等渗回归严重过拟合 (ECE 8.4%) 并伤及 Top-1 准确率；单参数温度缩放依旧稳如磐石。',
        codeLines: [
          '# 小样本留出 N=100：温度缩放完胜等渗回归（零过拟合！）',
          'assert len(y_cal) < 300, "等渗回归在小样本上极易过拟合！"',
          'best_T = minimize_scalar(lambda t: nll(val_logits / t, y_cal), bounds=(0.5, 5.0)).x',
          'cal_probs = sigmoid(test_logits / best_T)',
          'assert (cal_probs.argmax(-1) == raw_logits.argmax(-1)).all()',
          'print(f"单参数 T={best_T:.2f} -> N=100 依然达成 ECE < 2%！")',
        ],
        challenge: {
          prompt:
            '专家级小样本校准：N = 100 时等渗回归过拟合 (ISO OVERFIT!)！请达成 CALIBRATED（ECE <= 2.0%、Top-1 Kept = 100%）！',
          successFeedback: '小样本校准大师！仅凭 1 个温度参数便在 100 样本上实现 <= 2% ECE 与 100% Top-1 保持。',
          hintFeedback: '保持留出样本 N = 100，选用温度缩放 (z/T) 并设置温度 T = 2.0。',
        },
      },
    },
  },
  'cross-validation-leakage': {
    title: '交叉验证与数据泄漏审计',
    summary:
      '对比 3D 因果递增 TimeSeriesSplit 与泄密 Random K-Fold，将缩放器隔离进 Pipeline，并在上线暴跌前拦截事后目标泄漏列。',
    params: {
      splitStrategy: {
        label: 'CV 切分策略',
        options: { 0: '随机 K-Fold (泄漏!)', 1: '分层 K-Fold', 2: 'TimeSeriesSplit / GroupKFold' },
      },
      scalerInPipe: {
        label: '预处理作用域',
        options: { 0: '全量数据拟合 (泄漏!)', 1: 'CV Pipeline 内部 (纯净)' },
      },
      cleanFeatures: {
        label: '时点特征 (PIT)',
        options: { 0: '含目标泄漏列!', 1: '严格 PIT 时点特征' },
      },
      temporalGrouped: {
        label: '数据结构',
        options: { 0: '独立同分布表格', 1: '时序 + 重复用户组' },
      },
    },
    architecture: {
      title: '零泄漏 TimeSeriesSplit / GroupKFold 与折内 Pipeline 验证',
      nodes: {
        splitter: { label: '时序/分组 CV', role: '杜绝未来数据与同一用户跨折泄漏' },
        pipeline: { label: '折内隔离管道', role: '在每个训练折内独立拟合缩放与编码' },
        pit: { label: 'PIT 特征卫士', role: '拦截结果发生后才可知的目标泄漏列' },
        prod: { label: '线上一致性', role: '将 |CV − Prod| 落差压低至 <= 1.5%' },
        eval: { label: '可信评估门禁', role: '确保离线选型与上线表现高度一致' },
      },
    },
    tiers: {
      basic: {
        summary:
          '只有当每个验证折严格模拟真实未见未来时，交叉验证才可信；随机打乱、切分前全局缩放及事后特征都会悄然摧毁评估诚信。',
        codeLines: [
          '# 零泄漏 TimeSeriesSplit + Pipeline 折内预处理',
          'from sklearn.model_selection import TimeSeriesSplit, cross_val_score',
          'pipe = make_pipeline(SimpleImputer(), StandardScaler(), LogisticRegression())',
          'tscv = TimeSeriesSplit(n_splits=5)',
          'scores = cross_val_score(pipe, X_sorted, y_sorted, cv=tscv, scoring="roc_auc")',
          'print("诚实时序 CV AUC:", round(scores.mean(), 3))',
        ],
        challenge: {
          prompt:
            '为什么在 cross_val_score() 之前对完整数据集调用 StandardScaler().fit_transform(X) 会导致数据泄漏？',
          choices: {
            stats: '验证折的均值与方差会提前泄入训练折归一化统计中，导致离线 CV 分数虚高',
            rows: 'StandardScaler 会自动删除测试集中的重复记录',
            labels: 'StandardScaler 会改写目标标签向量 y',
          },
          successFeedback: '完全正确！务必将缩放器、缺失值填充与编码器全部封装进 sklearn Pipeline。',
          hintFeedback: '切换预处理作用域并观察 Shock Gap 的跳变！',
        },
      },
      intermediate: {
        summary:
          '时序用户数据上使用随机 K-Fold 与全量缩放会酿成 16%+ 的上线落差。切换至 TimeSeriesSplit 并将缩放器放入 Pipeline。',
        codeLines: [
          '# 将所有有状态变换封装进 Pipeline + Group/Time CV',
          'from sklearn.model_selection import GroupKFold',
          'pipe = Pipeline([("scale", StandardScaler()), ("clf", HistGradientBoostingClassifier())])',
          'cv = GroupKFold(n_splits=5)  # 训练与验证折零用户重叠！',
          'auc = cross_val_score(pipe, X, y, groups=user_ids, cv=cv, scoring="roc_auc")',
          'print("零泄漏分组 AUC:", round(auc.mean(), 3))',
        ],
        challenge: {
          prompt:
            '消除上线落差：随机 K-Fold + 全量缩放导致 16% 暴跌！请达成 Leaks = 0 且 Shock Gap <= 1.5%。',
          successFeedback: '评估诚信恢复！离线 CV 与真实线上 AUC 误差已缩至 1% 以内。',
          hintFeedback: '保持时序 + 用户组，选择 TimeSeriesSplit / GroupKFold 与 CV Pipeline 内部。',
        },
      },
      advanced: {
        summary:
          '三重泄漏灾难（随机 K-Fold + 全局缩放 + 事后目标泄漏列）虚报 99.4% CV 却在线上跌至 62.9%！彻底铲除全部 3 处泄漏。',
        codeLines: [
          '# 专家级泄漏审计：时序切分 + Pipeline + PIT 时点契约',
          'assert all(col.available_at <= event_ts for col in feature_cols), "目标泄漏！"',
          'tscv = TimeSeriesSplit(n_splits=5, gap=24)  # 24 小时隔离带！',
          'pipe = make_pipeline(StandardScaler(), lgb.LGBMClassifier())',
          'cv_auc = cross_val_score(pipe, X_pit, y, cv=tscv, scoring="roc_auc").mean()',
          'print("忠实于生产的 CV AUC:", round(cv_auc, 3))',
        ],
        challenge: {
          prompt:
            '专家级三重泄漏取证：99.4% CV 上线暴跌至 62.9%！清除全部 3 处泄漏达成 LEAK-FREE、Prod AUC >= 86% 且 Shock Gap <= 1.5%！',
          successFeedback: '取证审计圆满完成！清除全部 3 处泄漏后真实线上 AUC 跃升至 87.4% 且落差 < 1%。',
          hintFeedback: '保持时序 + 用户组，启用 TimeSeriesSplit、CV Pipeline 内部与严格 PIT 时点特征。',
        },
      },
    },
  },
};
