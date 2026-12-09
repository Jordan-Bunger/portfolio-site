export default {
  'linear-logistic-geometry': {
    title: '线性回归与逻辑回归',
    summary:
      '在 3D 空间对比 OLS 正交投影与 Sigmoid 对数几率超平面，通过 StandardScaler 驯服条件数 κ 并校准决策阈值 τ。',
    params: {
      modelType: {
        label: '模型家族',
        options: { 0: 'OLS 线性回归 (无界!)', 1: 'Huber 鲁棒线性', 2: '逻辑回归 Sigmoid (MLE)' },
      },
      featureScaled: {
        label: '特征缩放',
        options: { 0: '原始未缩放 (1e4 倍差)', 1: 'StandardScaler (z-score)' },
      },
      outlierPct: { label: '异常值比例 %' },
      threshold: { label: '决策阈值 τ' },
    },
    architecture: {
      title: '标准化特征管道 → 线性投影 → Sigmoid 最大似然分类器',
      nodes: {
        scaler: { label: 'StandardScaler', role: '零均值单位方差改善条件数 κ' },
        proj: { label: '线性投影层', role: '计算有符号间隔 z = wᵀx + b' },
        sigmoid: { label: 'Sigmoid 链接 σ(z)', role: '将对数几率映射至有效 (0, 1) 概率' },
        boundary: { label: '阈值超平面 τ', role: '权衡精确率与召回率' },
        eval: { label: '交叉熵 MLE', role: '凸目标函数全局最优收敛' },
      },
    },
    tiers: {
      basic: {
        summary:
          'OLS 将 y 正交投影到 X 的列空间。在二分类中，将线性得分送入 Sigmoid σ(wᵀx + b) 可得到严格校准的概率估计。',
        codeLines: [
          '# 标准化逻辑回归管道 (scikit-learn)',
          'from sklearn.pipeline import make_pipeline',
          'from sklearn.preprocessing import StandardScaler',
          'from sklearn.linear_model import LogisticRegression',
          'clf = make_pipeline(StandardScaler(), LogisticRegression(C=1.0))',
          'probs = clf.fit(X_train, y_train).predict_proba(X_test)[:, 1]',
        ],
        challenge: {
          prompt:
            '对于二分类任务（y ∈ {0, 1}），为什么 OLS 线性回归远不如逻辑回归合适？',
          choices: {
            unbounded: 'OLS 预测值会超出 [0, 1] 范围，且极端异常值会撬动平方误差直线导致决策边界偏移',
            nonconvex: 'OLS 是非凸优化，而逻辑回归没有全局最小值',
            slow: 'OLS 不支持数值特征，必须先做独热编码',
          },
          successFeedback: '完全正确！逻辑回归通过 Sigmoid 将输出约束在 (0, 1)，并用凸交叉熵损失抵抗远处异常点。',
          hintFeedback: '将模型家族切换为 OLS 线性回归，观察 Bounds 变为 OUT [0,1]! 且 Log-Loss 飙升。',
        },
      },
      intermediate: {
        summary:
          '特征量纲相差 1 万倍时条件数 κ 飙升至 18,500，拖垮优化器收敛。务必在训练折内部拟合 StandardScaler。',
        codeLines: [
          '# 严格仅在训练集拟合缩放器以防止数据泄漏',
          'scaler = StandardScaler().fit(X_train)',
          'X_tr_z = scaler.transform(X_train)  # κ 从 18,500 降至 4.2！',
          'model = LogisticRegression(solver="lbfgs", max_iter=500)',
          'model.fit(X_tr_z, y_train)',
          'print("收敛 Log-loss:", log_loss(y_val, model.predict_proba(X_val_z)))',
        ],
        challenge: {
          prompt:
            '修复病态分类器：10% 异常值下的未缩放 OLS 导致 κ = 18.5k！请达成 CONVERGED、Cond κ = WELL 且 Log-Loss <= 0.35。',
          successFeedback: '收敛干净利落！StandardScaler 将 κ 降至 4.2，Sigmoid MLE 压低了交叉熵损失。',
          hintFeedback: '保持异常值比例 >= 10%，选择逻辑回归 Sigmoid (MLE) 并启用 StandardScaler。',
        },
      },
      advanced: {
        summary:
          '即便条件数良好，未校准的阈值 τ = 0.80 也会漏掉正样本。需协同优化特征缩放、Sigmoid MLE 与阈值 τ。',
        codeLines: [
          '# 在验证集精确率-召回率曲线上寻找最优决策阈值 τ',
          'probs = clf.predict_proba(X_val)[:, 1]',
          'best_t = max(np.linspace(0.2, 0.8, 13),',
          '             key=lambda t: f1_score(y_val, probs >= t))',
          'preds = (clf.predict_proba(X_test)[:, 1] >= best_t).astype(int)',
          'print(f"最优 tau={best_t:.2f}, F1={f1_score(y_test, preds):.2f}")',
        ],
        challenge: {
          prompt:
            '专家级调优：在 15% 异常值下修复原始 OLS 与错误 τ = 0.80，达成 CONVERGED、Log-Loss <= 0.35 且 F1 Score >= 0.82！',
          successFeedback: '生产级分类器就绪！StandardScaler + Sigmoid + τ = 0.50 在 15% 异常值下仍斩获高 F1。',
          hintFeedback: '保持异常值 >= 15%，启用逻辑回归 Sigmoid、StandardScaler 并将 τ 调至 0.50 附近。',
        },
      },
    },
  },
  'decision-trees-splitting': {
    title: '决策树与不纯度分裂',
    summary:
      '观察 3D 轴平行超平面依据基尼不纯度与香农信息增益切分特征空间，直观暴露深树死记硬背，并用 ccp_alpha 剪枝恢复泛化。',
    params: {
      criterion: {
        label: '不纯度指标',
        options: { 0: '基尼不纯度 (1 − Σp²)', 1: '香农信息熵 (−Σp log p)' },
      },
      maxDepth: { label: 'max_depth' },
      minSamplesLeaf: { label: 'min_samples_leaf' },
      ccpAlpha: {
        label: '代价复杂度剪枝',
        options: { 0: '关闭 (0)', 1: '轻度 (0.01)', 2: '重度 (0.08)' },
      },
    },
    architecture: {
      title: 'CART 贪心不纯度分裂器与最弱环节剪枝管道',
      nodes: {
        root: { label: '根节点样本池', role: '计算父节点基尼或信息熵' },
        splitter: { label: '轴阈值扫描器', role: '最大化加权不纯度下降量' },
        grower: { label: '递归划分引擎', role: '约束 max_depth 与 min_samples_leaf' },
        pruner: { label: 'CCP Alpha 剪枝器', role: '裁撤过拟合的冗余子树' },
        eval: { label: '泛化门禁', role: '持续监控训练与验证准确率差距' },
      },
    },
    tiers: {
      basic: {
        summary:
          'CART 决策树用平行于坐标轴的平面递归切分空间，每一步贪心挑选使基尼不纯度或香农熵下降最多的阈值。',
        codeLines: [
          '# 正则化 CART 决策树 (scikit-learn)',
          'from sklearn.tree import DecisionTreeClassifier',
          'tree = DecisionTreeClassifier(',
          '    criterion="gini", max_depth=4,',
          '    min_samples_leaf=5, ccp_alpha=0.01,',
          ').fit(X_train, y_train)',
        ],
        challenge: {
          prompt:
            '在含有 10% 标签噪声的数据集上，用 max_depth=None 且 min_samples_leaf=1 训练决策树会发生什么？',
          choices: {
            memorize: '决策树会分裂出仅含 1 个样本的极小叶子死记每个噪声标签（训练接近 100%），导致验证精度暴跌',
            underfit: '决策树拒绝任何分裂，始终只预测多数类别',
            linear: '决策树会自动简化成单一斜向线性超平面',
          },
          successFeedback: '完全正确！无约束深树偏差极低但方差巨大，必须通过深度、叶样本数或 ccp_alpha 约束。',
          hintFeedback: '将 max_depth 拉到 9 且 min_samples_leaf 设为 1，对比 Train Acc 与 Val Acc。',
        },
      },
      intermediate: {
        summary:
          '通过 max_depth 和 min_samples_leaf 预剪枝可以阻止为单个噪点画框，显著收窄训练—验证泛化缺口。',
        codeLines: [
          '# 预剪枝：限制树深并规定每个叶子的最少样本数',
          'tree = DecisionTreeClassifier(',
          '    criterion="gini", max_depth=5,',
          '    min_samples_leaf=8, random_state=42,',
          ').fit(X_train, y_train)',
          'print("Gap:", round(tree.score(X_train, y_train) - tree.score(X_val, y_val), 3))',
        ],
        challenge: {
          prompt:
            '治愈过拟合：深度 9 + min_samples_leaf = 1 导致过拟合差 > 20%！请达成 Overfit Gap <= 6% 且 Val Acc >= 88%。',
          successFeedback: '成功消除过拟合！预剪枝保证了叶子统计密度并将验证准确率推上 88%。',
          hintFeedback: '降低 max_depth（如 4–5）并提高 min_samples_leaf（>= 5）或启用轻度 CCP 剪枝。',
        },
      },
      advanced: {
        summary:
          '最小代价复杂度剪枝优化 R_α(T) = R(T) + α|T|，只保留能带来真实信息收益的子树分支。',
        codeLines: [
          '# 后剪枝：沿代价复杂度路径搜索最优 ccp_alpha',
          'path = DecisionTreeClassifier(criterion="entropy").cost_complexity_pruning_path(X_tr, y_tr)',
          'best_alpha = min(path.ccp_alphas, key=lambda a: val_err(a))',
          'pruned = DecisionTreeClassifier(criterion="entropy", max_depth=5,',
          '                                min_samples_leaf=6, ccp_alpha=best_alpha)',
          'pruned.fit(X_tr, y_tr)  # 精炼、可解释、高验证准确率！',
        ],
        challenge: {
          prompt:
            '专家级剪枝：将深度 10 巨树修剪为 PRUNED OPTIMAL（Leaves <= 14、Gap <= 5%、Val Acc >= 89%、开启 CCP）！',
          successFeedback: '外科手术级剪枝！ccp_alpha 配合叶约束实现了 <= 14 叶且验证精度 >= 89%。',
          hintFeedback: '开启轻度 CCP 剪枝 (0.01)，设置 max_depth = 4–5 与 min_samples_leaf >= 5。',
        },
      },
    },
  },
  'bagging-random-forests': {
    title: 'Bagging 与随机森林',
    summary:
      '观察 3D 树冠集成按 ρσ² + (1−ρ)σ²/B 压缩方差，用 sqrt(p) 特征子采样打破树间相关性，并免费获得 36.8% 袋外 (OOB) 评估。',
    params: {
      maxFeaturesMode: {
        label: '分裂候选特征',
        options: { 0: '全部特征 (纯 Bagging)', 1: 'sqrt(p) 子采样 (随机森林)' },
      },
      bootstrapOn: {
        label: '自助重采样 Bootstrap',
        options: { 0: '关闭 (全量数据)', 1: '开启 (63.2% 袋内 / 36.8% OOB)' },
      },
      numTrees: { label: '森林规模 (B)' },
      dominantFeature: {
        label: '强主导特征',
        options: { 0: '均衡特征', 1: '存在 1 个强主导特征' },
      },
    },
    architecture: {
      title: '并行自助森林、特征去相关器与袋外 (OOB) 验证器',
      nodes: {
        bootstrap: { label: 'Bootstrap 采样器', role: '63.2% 训练集 + 36.8% 袋外样本' },
        subsampler: { label: 'sqrt(p) 特征掩码', role: '在每次分裂中随机去相关 (ρ ↓)' },
        forest: { label: '并行深树蜂群', role: 'B 棵独立低偏差深决策树' },
        vote: { label: '方差平均聚合器', role: '实现 ρσ² + (1−ρ)σ²/B 压缩' },
        oob: { label: 'OOB 验证模块', role: '零留出成本的泛化精度估计' },
      },
    },
    tiers: {
      basic: {
        summary:
          '平均 B 棵独立树可将方差降至 1/B，但相关树会受限于 ρσ² 下界。随机森林在每次分裂只看 sqrt(p) 个特征从而猛降 ρ。',
        codeLines: [
          '# 带 sqrt(p) 去相关与免费 OOB 评分的随机森林',
          'from sklearn.ensemble import RandomForestClassifier',
          'rf = RandomForestClassifier(',
          '    n_estimators=100, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, n_jobs=-1,',
          ').fit(X_train, y_train)',
        ],
        challenge: {
          prompt:
            '当存在 1 个极强的主导特征时，为何 100 棵树的随机森林 (max_features="sqrt") 仍能击败纯 Bagging？',
          choices: {
            decorrelate: '随机屏蔽主导特征能够降低树间相关性 ρ，从而击穿 ρσ² 的方差下限',
            bias: '特征子采样可以把模型的训练偏差彻底降为零',
            sequential: '随机森林按顺序拟合残差，而 Bagging 是并行训练',
          },
          successFeedback: '完全正确！压低两两决策树之间的相关性 ρ 是随机森林最核心的数学威力。',
          hintFeedback: '在强主导特征开启下切换分裂候选特征，观察 Tree Corr ρ 的骤降。',
        },
      },
      intermediate: {
        summary:
          '强主导特征下纯 Bagging 卡死在 ρ = 0.74，单纯加树收效甚微。开启 sqrt(p) 子采样并扩大森林规模 B。',
        codeLines: [
          '# 用 max_features="sqrt" 击穿 ρσ² 相关性下限',
          'rf = RandomForestClassifier(',
          '    n_estimators=60, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, random_state=42,',
          ').fit(X_train, y_train)',
          'print("OOB 准确率:", round(rf.oob_score_ * 100, 1))',
        ],
        challenge: {
          prompt:
            '击穿相关下限：纯 Bagging (11 棵树) 卡在 ρ = 0.74！请达成 Tree Corr ρ <= 0.30、Var Drop >= 72% 且 OOB Acc >= 92%。',
          successFeedback: '相关性成功瓦解！sqrt(p) 将 ρ 压至 0.24 并将 OOB 准确率拉升至 92% 以上。',
          hintFeedback: '保持 1 个强主导特征开启，启用 sqrt(p) 子采样并将森林规模提至 >= 41。',
        },
      },
      advanced: {
        summary:
          '将 Bootstrap 袋外验证 (36.8%)、sqrt(p) 分裂去相关与 B >= 80 并行树结合，可实现接近渐近最优的方差压缩。',
        codeLines: [
          '# 渐近方差缩减：Var = rho * s^2 + (1 - rho) * s^2 / B',
          'rf = RandomForestClassifier(',
          '    n_estimators=91, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, n_jobs=-1,',
          ').fit(X_train, y_train)',
          'assert rf.oob_score_ >= 0.93, "增大 B 或检查特征去相关"',
        ],
        challenge: {
          prompt:
            '专家级森林架构：强主导特征下启用 Bootstrap + sqrt(p) + B >= 80，达成 DECORRELATED 且 Var Drop >= 75%！',
          successFeedback: '教科书级随机森林！OOB + sqrt(p) + 80+ 棵树将方差大幅压低 75% 以上。',
          hintFeedback: '保持主导特征开启，启用 Bootstrap、sqrt(p) 并将森林规模设为 >= 81。',
        },
      },
    },
  },
  'gradient-boosted-trees': {
    title: '梯度提升决策树 (GBDT)',
    summary:
      '观看逐轮残差波浪利用二阶牛顿叶权重、256 分桶直方图、收缩学习率 η 与早停机制将 3D 误差迅速夷平。',
    params: {
      splitAlgo: {
        label: '分裂查找算法',
        options: { 0: '精确贪心排序 (慢)', 1: '256 桶直方图 (快)' },
      },
      earlyStopping: {
        label: '早停机制',
        options: { 0: '关闭 (跑完所有轮次)', 1: '开启 (验证最优即停)' },
      },
      learningRate: { label: '学习率 η' },
      maxDepth: { label: '树深度 max_depth' },
      numRounds: { label: '提升轮数' },
    },
    architecture: {
      title: '二阶直方图 GBDT (XGBoost / LightGBM) 残差优化管道',
      nodes: {
        base: { label: '基础先验 F₀', role: '初始化全局常量预测值' },
        grads: { label: '牛顿梯度 gᵢ/hᵢ', role: '一阶与二阶泰勒展开残差' },
        hist: { label: '256 桶直方图', role: 'O(N) 分位桶快速分裂扫描' },
        shrink: { label: '步长收缩 η·hₘ', role: '小步长正则化逐轮累加' },
        early: { label: '早停门禁', role: '在验证损失谷底冻结模型' },
      },
    },
    tiers: {
      basic: {
        summary:
          '不同于并行的随机森林，梯度提升按顺序构建浅树：每棵新树专门拟合前序集成留下的负梯度（残差）。',
        codeLines: [
          '# 直方图 GBDT (XGBoost / LightGBM / HistGradientBoosting)',
          'import xgboost as xgb',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist", learning_rate=0.10,',
          '    max_depth=4, n_estimators=120, early_stopping_rounds=15,',
          ').fit(X_tr, y_tr, eval_set=[(X_val, y_val)], verbose=False)',
        ],
        challenge: {
          prompt:
            '为什么 GBDT 通常搭配较小的学习率 η 与“浅弱学习器”(max_depth = 3–5)，而随机森林则倾向种深树？',
          choices: {
            residuals: '提升法按顺序消减偏差，过深的树会在前几轮就死记残差噪声导致严重过拟合',
            cannot: 'XGBoost 和 LightGBM 在数学上禁止深度超过 5 的决策树',
            slower: '浅树会导致随机森林无法进行并行计算',
          },
          successFeedback: '完全正确！随机森林靠平均深树降方差；GBDT 靠堆叠浅树系统性地消减偏差。',
          hintFeedback: '将 max_depth 拉到 8 且学习率 η 拉到 0.45，观察 Val Loss 飙升。',
        },
      },
      intermediate: {
        summary:
          '过高的学习率 (0.45) 与深度 8 会过冲残差，而精确排序在百万行数据上极慢。改用 256 桶直方图与小学习率即可兼得速度与精度。',
        codeLines: [
          '# 遏制 GBDT 过拟合并将表格训练提速 5 倍以上',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist",      # 256 桶 O(N) 高速分裂',
          '    learning_rate=0.10,      # 平滑收缩步长',
          '    max_depth=4, reg_lambda=2.0,',
          ').fit(X_tr, y_tr)',
        ],
        challenge: {
          prompt:
            '驯服失控 Boosting：精确排序 + η=0.45 + 深度 8 又慢又过拟合！请达成 Val Loss <= 0.22 且 Speedup >= 4.5x。',
          successFeedback: '干练的 GBDT！256 桶直方图 + 小 η + 浅树兼顾高速训练与低验证损失。',
          hintFeedback: '选用 256 桶直方图，将学习率降至 η <= 0.15 且 max_depth <= 5。',
        },
      },
      advanced: {
        summary:
          '面对千万行生产表格，256 桶直方图 + η <= 0.10 + 浅深度 <= 5 + 早停机制能以 5 倍速度锁定最低验证损失。',
        codeLines: [
          '# 专家级生产 GBDT：直方图 + L2 叶正则 + 早停机制',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist", max_bin=256, learning_rate=0.05,',
          '    max_depth=4, n_estimators=200, subsample=0.8,',
          '    early_stopping_rounds=20, eval_metric="logloss",',
          ').fit(X_tr, y_tr, eval_set=[(X_val, y_val)])',
        ],
        challenge: {
          prompt:
            '专家级表格基准：在 >= 120 提升轮数下达成 OPTIMAL GBDT（Val Loss <= 0.20、Speedup >= 5.0x、早停开启）！',
          successFeedback: '专家级 GBDT 达成！直方图 + 小 η + 深度 <= 4 + 早停实现了最高速度与最低损失。',
          hintFeedback: '保持轮数 >= 120，开启 256 桶直方图与早停机制，设置 η <= 0.10 与 max_depth <= 4。',
        },
      },
    },
  },
  'bias-variance-regularization': {
    title: '偏差–方差与 L1/L2 正则化',
    summary:
      '观察 3D L1 Lasso 正八面体与 L2 Ridge 球面接触椭圆损失等高线，将测试 MSE 拆解为 Bias² + Variance + σ² 并精确归零噪声权重。',
    params: {
      regType: {
        label: '正则化项',
        options: { 0: '无正则化', 1: 'L2 Ridge (球面)', 2: 'L1 Lasso (菱形钻石)' },
      },
      polyDegree: { label: '多项式次数' },
      lambdaVal: { label: '惩罚强度 λ' },
      noiseFeatures: { label: '无关噪声特征数' },
    },
    architecture: {
      title: '偏差–方差泛化分解与 L1/L2 范数球几何',
      nodes: {
        features: { label: '多项式基底', role: 'd 次多项式与无关噪声特征列' },
        penalty: { label: 'L1 / L2 范数球', role: '菱形尖角稀疏 vs 光滑球面收缩' },
        bias: { label: 'Bias² 估计器', role: '结构性欠拟合误差分量' },
        variance: { label: 'Variance 估计器', role: '采样抖动与噪声拟合误差' },
        mse: { label: '期望测试 MSE', role: 'Bias² + Variance + σ² 最小谷点' },
      },
    },
    tiers: {
      basic: {
        summary:
          '期望测试 MSE 可精确分解为 Bias² + Variance + 不可约噪声 σ²。正则化用微小偏差换取方差大幅坍塌。',
        codeLines: [
          '# 对比 L2 Ridge (平滑收缩) 与 L1 Lasso (精确稀疏特征选择)',
          'from sklearn.linear_model import Ridge, Lasso',
          'ridge = Ridge(alpha=3.0).fit(X_tr, y_tr)   # 按比例收缩权重',
          'lasso = Lasso(alpha=0.15).fit(X_tr, y_tr)  # 噪声权重精确归零！',
          'zero_pct = (lasso.coef_ == 0).mean() * 100',
          'print(f"Lasso 将 {zero_pct:.0f}% 的噪声系数归零")',
        ],
        challenge: {
          prompt:
            '从几何角度看，为什么 L1 (Lasso) 能把无关特征权重压缩到精确的 0，而 L2 (Ridge) 只会将其缩小到接近 0？',
          choices: {
            corners: 'L1 约束区域是菱形/正八面体，其尖角正好落在坐标轴 w_j = 0 上，椭圆损失等高线最先切到坐标轴尖角',
            random: 'Lasso 在梯度下降前会随机丢弃一半权重',
            larger: 'L1 总是使用比 L2 更大的学习率',
          },
          successFeedback: '完全正确！扩张的椭圆损失等高线几乎总先触及坐标轴上的 L1 菱形顶点，从而产生精确稀疏解。',
          hintFeedback: '在 L2 Ridge 与 L1 Lasso 之间切换，观看 Zero Wts 从 0% 跃升至 67%！',
        },
      },
      intermediate: {
        summary:
          '无正则化的 9 次多项式偏差极小但方差剧烈振荡。调节多项式次数与 λ 即可稳稳落在 U 形曲线最低点。',
        codeLines: [
          '# 交叉验证扫描 alpha 锁定偏差-方差平衡点',
          'from sklearn.linear_model import RidgeCV',
          'model = make_pipeline(PolynomialFeatures(4), StandardScaler(),',
          '                      RidgeCV(alphas=[0.1, 1.0, 3.0, 10.0]))',
          'model.fit(X_train, y_train)',
          'print("平衡 Test MSE:", mean_squared_error(y_val, model.predict(X_val)))',
        ],
        challenge: {
          prompt:
            '平息方差爆炸：无正则 9 次多项式导致方差冲天！请调节正则与复杂度达成 Test MSE <= 0.24 且 Variance <= 0.14。',
          successFeedback: '精准命中平衡点！正则化压制了方差同时保持了较低 Bias²。',
          hintFeedback: '选择 L2 Ridge 或 L1 Lasso，提高 λ >= 2 并将多项式次数降至 3–5。',
        },
      },
      advanced: {
        summary:
          '当 16 个以上无关噪声列混入宽表时，L2 Ridge 会保留全部噪声权重。切换至 L1 Lasso 即可归零 >= 60% 噪声并最小化测试 MSE。',
        codeLines: [
          '# 使用 LassoCV 进行高维稀疏特征恢复',
          'from sklearn.linear_model import LassoCV',
          'lasso = LassoCV(cv=5, max_iter=5000).fit(X_tr_scaled, y_tr)',
          'selected = np.where(np.abs(lasso.coef_) > 1e-6)[0]',
          'print(f"保留 {len(selected)}/{X_tr.shape[1]} 个有效信号特征")',
          'print("稀疏 Test MSE:", mean_squared_error(y_val, lasso.predict(X_val_scaled)))',
        ],
        challenge: {
          prompt:
            '专家级稀疏恢复：在 >= 16 个无关特征下达成 SPARSE OPTIMAL（Zero Wts >= 60%、Test MSE <= 0.21）！',
          successFeedback: '稀疏恢复大获全胜！L1 菱形几何清除了噪声列并达到最低测试 MSE。',
          hintFeedback: '保持无关噪声特征 >= 16，启用 L1 Lasso (菱形钻石)、λ = 3–5 与次数 = 3–4。',
        },
      },
    },
  },
  'pca-umap-clustering': {
    title: 'PCA、UMAP 与聚类分析',
    summary:
      '将非线性 3D 流形从线性 PCA SVD 展开至 UMAP 邻域图，对比凸 Voronoi 切割的 k-Means 与基于密度的 HDBSCAN 噪声隔离。',
    params: {
      embedMethod: {
        label: '降维方法',
        options: { 0: 'PCA (线性 SVD)', 1: 'UMAP (非线性流形)' },
      },
      clusterAlgo: {
        label: '聚类算法',
        options: { 0: 'k-Means (球状划分)', 1: 'HDBSCAN (密度 + 噪点隔离)' },
      },
      manifoldShape: {
        label: '数据几何形状',
        options: { 0: '高斯团簇 (线性)', 1: '同心圆环 + 异常噪点' },
      },
      nNeighbors: { label: 'UMAP n_neighbors' },
    },
    architecture: {
      title: '流形降维 (PCA/UMAP) 与密度聚类管道',
      nodes: {
        highdim: { label: '高维向量云', role: '稠密表格/文本嵌入与稀疏离群点' },
        embed: { label: 'PCA SVD / UMAP', role: '全局方差线性投影 vs 局部测地图' },
        cluster: { label: 'k-Means / HDBSCAN', role: '凸 Voronoi 球 vs 任意形状密度连通域' },
        noise: { label: '离群噪点隔离', role: '将低密度离群点精准标为 -1 噪声' },
        eval: { label: '轮廓与保真度', role: '量化聚类分离度与邻域保持率' },
      },
    },
    tiers: {
      basic: {
        summary:
          'PCA 沿最大 SVD 特征方向做线性投影，UMAP 则保留弯曲流形的局部邻域拓扑；HDBSCAN 可发现任意形状簇并隔离噪点。',
        codeLines: [
          '# 非线性 UMAP 降维 + 密度聚类 HDBSCAN',
          'import umap, hdbscan',
          'Z = umap.UMAP(n_neighbors=15, min_dist=0.1, n_components=2).fit_transform(X)',
          'labels = hdbscan.HDBSCAN(min_cluster_size=25).fit_predict(Z)',
          'noise_cnt = (labels == -1).sum()  # 异常点被干净隔离！',
          'print("簇数:", len(set(labels) - {-1}), "噪点数:", noise_cnt)',
        ],
        challenge: {
          prompt:
            '面对空间中清晰分离的两个同心圆环，为什么 k-Means 完全失败而 HDBSCAN 能准确聚类？',
          choices: {
            voronoi: 'k-Means 围绕质心把空间切成凸 Voronoi 单元，会拦腰劈开同心圆环；而 HDBSCAN 沿连通高密度区域聚类',
            supervised: 'HDBSCAN 需要人工标注类别标签，而 k-Means 是无监督算法',
            svd: 'k-Means 只能在一维数组上运行',
          },
          successFeedback: '完全正确！处理非凸形状与异常点时，基于密度的 HDBSCAN 全面胜过基于质心的 k-Means。',
          hintFeedback: '保持同心圆环选中，对比 k-Means 与 HDBSCAN 的 Silhouette 和 Noise Guard！',
        },
      },
      intermediate: {
        summary:
          '线性 PCA + k-Means 将弯曲圆环压成重叠碎片（Silhouette 0.19）；换用 UMAP + HDBSCAN 即可展开流形并清晰分开两环。',
        codeLines: [
          '# 校验嵌入邻域保真度与聚类轮廓系数',
          'from sklearn.manifold import trustworthiness',
          'from sklearn.metrics import silhouette_score',
          'Z = umap.UMAP(n_neighbors=15, random_state=42).fit_transform(X)',
          'labels = hdbscan.HDBSCAN(min_cluster_size=20).fit_predict(Z)',
          'print("Trust:", trustworthiness(X, Z), "Sil:", silhouette_score(Z[labels>=0], labels[labels>=0]))',
        ],
        challenge: {
          prompt:
            '解开同心流形：PCA + k-Means 让 Silhouette 跌至 0.19！请切换方法达成 Silhouette >= 0.78 且 Trustworthiness >= 90%。',
          successFeedback: '流形成功展开！UMAP 保留了局部邻域，HDBSCAN 干净分离了内外两环。',
          hintFeedback: '保持同心圆环 + 异常噪点，切换至 UMAP 与 HDBSCAN。',
        },
      },
      advanced: {
        summary:
          'UMAP 的 n_neighbors 平衡局部与全局视角：太小 (5) 会切碎簇，太大 (50) 会抹平曲线。将其调至 10–25 配合 HDBSCAN 即可达到巅峰效果。',
        codeLines: [
          '# 生产级向量聚类管道（如 RAG 文档主题发现）',
          'Z = umap.UMAP(n_neighbors=15, min_dist=0.0, metric="cosine").fit_transform(emb)',
          'clusterer = hdbscan.HDBSCAN(min_cluster_size=30, prediction_data=True)',
          'labels = clusterer.fit_predict(Z)',
          'assert (labels == -1).any(), "验证稀疏离群噪点隔离"',
          'print("发现纯净流形簇数:", len(set(labels) - {-1}))',
        ],
        challenge: {
          prompt:
            '专家级流形发现：在同心圆环 + 异常噪点下调优 UMAP n_neighbors + HDBSCAN，达成 MANIFOLD CLEAN（Sil >= 0.80、Trust >= 94%、Noise = 100%）！',
          successFeedback: '流形分离无懈可击！UMAP (k ∈ [10,25]) + HDBSCAN 斩获 96% 保真度、0.84 轮廓系数与 100% 噪点隔离。',
          hintFeedback: '保持同心圆环，选择 UMAP + HDBSCAN 并将 n_neighbors 调至 10–25 区间。',
        },
      },
    },
  },
};
