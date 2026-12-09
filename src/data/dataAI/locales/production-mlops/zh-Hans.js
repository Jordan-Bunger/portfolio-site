export default {
  'eval-harnesses': {
    title: '离线与在线评测框架',
    summary:
      '在3D中构筑回归防线：版本化黄金评测集、确定性代码断言、对抗辛普森悖论的分片底线，以及阻断式CI发布门禁。',
    params: {
      evalMode: {
        label: '评测覆盖模式',
        options: { 0: '临时人工凭感觉测试（盲区！）', 1: '仅看整体均值（分片漏洞！）', 2: '黄金集＋分片最低底线' },
      },
      ciGate: {
        label: 'CI发布门禁',
        options: { 0: '仅提示（不阻断合并）', 1: '阻断式PR门禁' },
      },
      onlineSamplePct: { label: '在线抽样回流黄金集 (%)' },
      determChecks: {
        label: '确定性断言检查',
        options: { 0: '关闭（仅模糊打分）', 1: 'JSON/SQL/引用精确校验' },
      },
    },
    architecture: {
      title: '评测飞轮：黄金回归集 → 确定性断言 → 分片底线 → 阻断式CI → 在线抽样回流',
      nodes: {
        golden: { label: '黄金回归集', role: '按关键分片分层的版本化评测集' },
        assert: { label: '代码断言', role: '毫秒级校验JSON、SQL AST与引用' },
        slice: { label: '分片底线', role: '拦截辛普森悖论掩盖的局部退化' },
        ci: { label: '阻断式CI', role: '自动拦下存在回归的Prompt合并' },
        online: { label: '在线飞轮', role: '将线上真实失败样本沉淀为黄金用例' },
      },
    },
    tiers: {
      basic: {
        summary:
          '整体均值91%往往会掩盖SQL工具或非英语分片暴跌至34%的严重退化（辛普森悖论）。必须为每个关键分片设置底线并通过阻断式CI把关。',
        codeLines: [
          '# 分片评测框架防止辛普森悖论掩盖关键回归',
          'overall = mean(scores)                    # 整体91%看似正常...',
          'by_slice = group_by_slice(scores)         # SQL分片已跌至34%！',
          'assert all(s >= 0.90 for s in by_slice.values())',
          'assert schema_and_citation_checks_pass(outputs)',
          '# 阻断式CI门禁在合并前自动拦截线上回归！',
        ],
        challenge: {
          prompt:
            '为什么仅凭离线基准的高整体平均分，不足以安全地将Prompt更新发布到生产环境？',
          choices: {
            slice_gate: '因为整体均值会掩盖关键少数分片的严重退化（辛普森悖论），必须配合分片底线、确定性断言和阻断式CI门禁',
            vibe_only: '因为临时人工凭感觉测试比自动化回归套件发现退化的速度更快',
            skip_ci: '因为CI质量门禁只应该在全量100%上线之后再运行',
          },
          successFeedback: '完全正确！分片底线＋确定性断言＋阻断式CI门禁能在合并前拦住静默回归！',
          hintFeedback: '在3D视图中对比“仅看整体均值”与“黄金集＋分片最低底线”的柱状图变化！',
        },
      },
      intermediate: {
        summary:
          '无CI门禁的整体均值评测放跑了42%的回归！请开启黄金集＋分片底线、确定性断言和阻断式PR门禁。',
        codeLines: [
          '# 开启分片底线与确定性代码断言',
          'harness = EvalHarness(mode="golden_slices", deterministic=True)',
          'report = harness.run(candidate_prompt)',
          'assert report.min_slice_acc >= 0.90 and report.ci_blocking',
          'assert report.slice_catch_rate_pct >= 90',
          'print(f"Catch={report.slice_catch_rate_pct}%, Escaped={report.escaped}%")',
        ],
        challenge: {
          prompt:
            '拦截静默分片缺陷：开启黄金集＋分片底线、确定性断言与阻断式CI门禁（捕获率 >= 90%）。',
          successFeedback: 'CI防线就绪！确定性断言和分片底线成功拦截超过90%的回归。',
          hintFeedback: '选择黄金集＋分片最低底线，并启用确定性断言检查与阻断式PR门禁。',
        },
      },
      advanced: {
        summary:
          '闭环离线与在线评测：组合黄金集＋分片底线、确定性断言、阻断式CI门禁以及 >= 4% 在线抽样回流（EVAL OPTIMAL）。',
        codeLines: [
          '# Staff 离线＋在线评测飞轮',
          'harness = EvalHarness(mode="golden_slices", determ=True, ci_gate=True)',
          'flywheel = OnlineSampler(sample_pct=10, promote_failures_to="golden_v4")',
          'assert not report.silent_slice_bug and report.slice_catch_rate_pct >= 95',
          'assert report.status == "EVAL OPTIMAL"',
          '# 仅需3.8分钟PR门禁即可达到99%回归捕获率！',
        ],
        challenge: {
          prompt:
            'Staff评测飞轮：达成 EVAL OPTIMAL（捕获率 >= 95%，在线抽样 >= 4%，零静默分片漏网）！',
          successFeedback: '评测飞轮完美闭环！离线分片、代码断言、阻断式CI与在线抽样高效协同！',
          hintFeedback: '开启黄金集＋分片底线、确定性断言、阻断式PR门禁，并将在线抽样调至 >= 4%。',
        },
      },
    },
  },
  'llm-as-a-judge': {
    title: 'LLM裁判与评分标准校准',
    summary:
      '在3D天平上消除大模型裁判偏差：锚定式0/1/2评分标准、A/B位置互换、先CoT批评后给结论，以及基于200条专家标注的Cohen κ校准。',
    params: {
      rubricDesign: {
        label: '评分标准设计',
        options: { 0: '模糊1–10分制（高噪声！）', 1: '锚定式0/1/2通过标准' },
      },
      posSwap: {
        label: 'A/B位置互换',
        options: { 0: '关闭（34%位置偏差！）', 1: '开启（校验(A,B)与(B,A)）' },
      },
      cotFirst: {
        label: '结论前CoT批评',
        options: { 0: '先输出分数（事后硬凑理由！）', 1: '先写批评依据 → 再给判决' },
      },
      humanCalib: {
        label: '人工专家校准',
        options: { 0: '未校准', 1: '与200条专家标注核验Cohen κ' },
      },
    },
    architecture: {
      title: '已校准LLM裁判：锚定评分表 → (A,B)/(B,A)互换 → CoT批评 → Cohen κ校准门禁',
      nodes: {
        rubric: { label: '0/1/2锚定表', role: '明确判据以抑制冗长偏爱' },
        swap: { label: '位置互换', role: '消除34%的首位顺序偏差' },
        cot: { label: 'CoT先行', role: '在生成最终判决前先提取证据' },
        calib: { label: 'Cohen κ核验', role: '量化裁判与领域专家的一致度' },
        eval: { label: '裁判判决', role: 'κ >= 0.85 · 位置偏差 <= 2%' },
      },
    },
    tiers: {
      basic: {
        summary:
          '未经校准的LLM裁判会以34%偏向首位答案A（位置偏差）并对长篇回答额外加分29%（冗长偏差）。必须结合位置互换与Cohen κ校准。',
        codeLines: [
          '# 结合位置互换与CoT先行的去偏LLM裁判',
          'v1 = judge(rubric="anchored_0_1_2", pair=(A, B), cot_first=True)',
          'v2 = judge(rubric="anchored_0_1_2", pair=(B, A), cot_first=True)',
          'verdict = v1 if v1 == flip(v2) else "TIE"  # 消除位置偏差！',
          'kappa = cohen_kappa_score(human_labels, judge_labels)',
          'assert kappa >= 0.85  # 证明与人工专家高度一致！',
        ],
        challenge: {
          prompt:
            '哪套方法能可靠消除LLM-as-a-Judge的位置偏差、冗长偏差和隐蔽偏离？',
          choices: {
            debias_kappa: '锚定式0/1/2评分标准、(A,B)/(B,A)位置互换、结论前CoT批评，并用人工专家标注验证Cohen κ一致度',
            scale_100: '无理由说明的1–100分自由打分并始终固定(A, B)顺序',
            same_model: '在没有人工参照的情况下让同一模型给自己输出打分',
          },
          successFeedback: '精准到位！位置互换＋锚定评分表＋CoT先行＋Cohen κ让自动裁判经得起检验！',
          hintFeedback: '观察关闭A/B位置互换时3D司法天平向A侧大幅倾斜的现象！',
        },
      },
      intermediate: {
        summary:
          '模糊1–10分制且无位置互换导致Cohen κ低至0.24、位置偏差达34%！请开启锚定式0/1/2标准与A/B位置互换。',
        codeLines: [
          '# 消除位置偏差与评分噪声',
          'cfg = JudgeConfig(rubric="anchored_binary", swap_ab=True)',
          'assert cfg.position_bias_pct <= 5',
          'assert cfg.cohen_kappa >= 0.60',
          '# 天平恢复水平：位置偏差从34%降至2%！',
          'print(f"Kappa={cfg.cohen_kappa}, PosBias={cfg.position_bias_pct}%")',
        ],
        challenge: {
          prompt:
            '拉平司法天平：将位置偏差压低至 <= 5% 并将Cohen κ提升至 >= 0.60。',
          successFeedback: '干得漂亮！锚定评分表与A/B位置互换让天平重归平衡。',
          hintFeedback: '请开启锚定式0/1/2通过标准和A/B位置互换。',
        },
      },
      advanced: {
        summary:
          '完成生产级裁判全量校准：启用锚定标准、A/B互换、CoT批评先行以及200条人工专家Cohen κ校准（JUDGE CALIBRATED）。',
        codeLines: [
          '# Staff 全量校准LLM裁判 (κ >= 0.85)',
          'judge = PairwiseJudge(rubric="0_1_2", swap=True, cot_first=True)',
          'kappa = judge.calibrate_against_sme(gold_200_labels)',
          'assert kappa >= 0.85 and judge.position_bias_pct <= 5',
          'assert judge.status == "JUDGE CALIBRATED"',
          '# 实现κ = 0.91、位置偏差仅2%的高可信自动评测！',
        ],
        challenge: {
          prompt:
            'Staff裁判校准：达成 JUDGE CALIBRATED（Cohen κ >= 0.85，位置偏差 <= 5%，冗长偏差 <= 6%）！',
          successFeedback: '校准完美！Cohen κ = 0.91 且位置偏差仅2%，可直接支撑大规模AI评测！',
          hintFeedback: '同时开启锚定评分表、A/B位置互换、结论前CoT批评与人工专家校准。',
        },
      },
    },
  },
  'feature-stores-pit-joins': {
    title: '特征存储与时间点连接',
    summary:
      '在3D因果时间屏障上阻断穿越泄漏：ASOF时间点连接（`feature_ts <= label_ts`）、离线/在线统一特征注册表，以及24小时TTL新鲜度守卫。',
    params: {
      joinType: {
        label: '历史特征连接方式',
        options: { 0: '最新值JOIN（41%未来泄漏！）', 1: 'ASOF时间点JOIN（0%泄漏）' },
      },
      onlineOfflineSync: {
        label: '特征注册表同步',
        options: { 0: '训练/推理代码分离（分布偏移！）', 1: '统一特征库（Redis＋数仓）' },
      },
      ttlGuard: {
        label: '在线新鲜度TTL',
        options: { 0: '永不过期（陈旧僵尸特征！）', 1: '24小时TTL新鲜度守卫' },
      },
    },
    architecture: {
      title: '特征一致性架构：事件流 → ASOF PIT连接 → 统一注册表 → 在线Redis KV',
      nodes: {
        source: { label: '事件与标签流', role: '带event_ts时间戳的实体历史' },
        asof: { label: 'ASOF PIT连接', role: '强制feature_ts <= label_ts（零泄漏）' },
        reg: { label: '统一注册表', role: '离线数仓与在线服务共享同一定义' },
        online: { label: '在线Redis KV', role: '6.5 ms P99延迟并受24h TTL保护' },
        eval: { label: '一致性门禁', role: '离线AUC 0.89 ≈ 线上AUC 0.89' },
      },
    },
    tiers: {
      basic: {
        summary:
          '直接关联最新可变特征表会把未来事件泄漏到训练集中（造成0.98虚假离线AUC，上线即崩溃）。ASOF时间点连接严格约束 `feature_ts <= label_ts`。',
        codeLines: [
          '-- ASOF Point-in-Time JOIN彻底杜绝未来数据穿越',
          'SELECT l.user_id, l.label_ts, l.churned, f.spend_7d',
          'FROM labels l',
          'ASOF LEFT JOIN user_features f',
          '  ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts',
          '-- 保证0%未来泄漏：离线AUC真实反映线上表现！',
        ],
        challenge: {
          prompt:
            '为什么将历史标签与最新可变特征表做普通JOIN时，离线AUC高达0.98而线上模型表现却一落千丈？',
          choices: {
            asof_pit: '因为普通JOIN将label_ts之后的未来行为泄漏进训练集；必须用ASOF时间点连接（feature_ts <= label_ts）和统一特征库保障一致性',
            latest_join: '因为SQL引擎在普通JOIN时会随机四舍五入浮点特征列',
            drop_timestamps: '因为训练机器学习模型前必须删除全部时间戳字段',
          },
          successFeedback: '完全正确！因果屏障 `feature_ts <= label_ts` 100%阻断未来数据泄漏！',
          hintFeedback: '查看使用“最新值JOIN”时穿越3D因果屏障的红色泄漏连线！',
        },
      },
      intermediate: {
        summary:
          '最新值JOIN导致41%未来泄漏，训练/推理分离代码将线上AUC拖垮至0.56！请启用ASOF时间点JOIN和统一特征库。',
        codeLines: [
          '-- 消除时间穿越泄漏与训练/推理偏移',
          'CREATE MATERIALIZED VIEW feat_spend_7d AS',
          '  SELECT user_id, event_ts AS feature_ts, SUM(amt) OVER (...) FROM tx;',
          '-- 训练执行ASOF连接＋同一视图物化至在线Redis：',
          'SELECT l.*, f.spend_7d FROM labels l',
          'ASOF LEFT JOIN feat_spend_7d f ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts;',
        ],
        challenge: {
          prompt:
            '消除泄漏与偏移：实现0%未来泄漏与在线P99延迟 <= 10 ms。',
          successFeedback: '出色！ASOF PIT清零了未来泄漏，统一特征库将在线P99降至6.5 ms。',
          hintFeedback: '请选择ASOF时间点JOIN和统一特征库（Redis＋数仓）。',
        },
      },
      advanced: {
        summary:
          '建立带新鲜度保障的离线/在线全一致性：同时启用ASOF时间点JOIN、统一特征库与24小时TTL守卫（PIT PARITY OPTIMAL，线上AUC 0.89）。',
        codeLines: [
          '-- Staff 特征存储：ASOF PIT＋双端物化＋24h TTL',
          'SELECT l.user_id, l.label_ts, f.spend_7d',
          'FROM labels l ASOF LEFT JOIN feat_spend_7d f',
          '  ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts',
          '  AND l.label_ts - f.feature_ts <= INTERVAL 24 HOUR;',
          '-- 结果：0%泄漏 · 0.4%偏移 · 6.5 ms P99 · 线上AUC 0.89！',
        ],
        challenge: {
          prompt:
            'Staff特征一致性：达成 PIT PARITY OPTIMAL（0%未来泄漏、线上AUC >= 0.88、P99 <= 10 ms）！',
          successFeedback: '全链路一致达成！零泄漏、6.5 ms Redis延迟与24小时新鲜度保障！',
          hintFeedback: '同时开启ASOF时间点JOIN、统一特征库与24小时TTL新鲜度守卫。',
        },
      },
    },
  },
  'drift-detection': {
    title: '数据、概念与向量漂移检测',
    summary:
      '在3D流形中捕捉静默衰退：对比训练基准球与实时漂移向量簇，在无告警疲劳下校准PSI阈值，并触发闭环自动重训。',
    params: {
      driftMonitor: {
        label: '漂移监控器',
        options: { 0: '关闭（盲跑30天！）', 1: '仅表格PSI', 2: '表格PSI＋向量重心漂移' },
      },
      retrainPolicy: {
        label: '重训策略',
        options: { 0: '固定90天定时任务（人工）', 1: '漂移触发闭环重训' },
      },
      psiThreshold: { label: 'PSI告警阈值' },
      shiftSeverity: {
        label: '线上流量偏移强度',
        options: { 0: '轻度季节性波动', 1: '剧烈概念与Prompt偏移' },
      },
    },
    architecture: {
      title: '漂移防线：实时流量 → 表格PSI → 向量重心Δ → 触发器 → 闭环重训门禁',
      nodes: {
        stream: { label: '生产流量', role: '实时结构化与Prompt输入流' },
        psi: { label: '表格PSI', role: '阈值0.20捕获特征分布偏移' },
        embed: { label: '向量漂移', role: '无标签提前测算余弦位移（0.5h）' },
        trigger: { label: '告警触发', role: '无误报疲劳地拉起标注与重训' },
        retrain: { label: '重训闭环', role: '经CI验证恢复 >= 95% 准确率' },
      },
    },
    tiers: {
      basic: {
        summary:
          '用户行为和提问主题变化会让模型静默衰退。表格PSI捕获数值漂移，而向量重心余弦位移可在真实标签到达前率先发现文本与Prompt漂移。',
        codeLines: [
          '# 表格PSI＋向量重心余弦漂移联合检测',
          'psi = sum((p - q) * log(p / q) for p, q in zip(live_bins, ref_bins))',
          'embed_shift = 1.0 - cosine_sim(live_centroid, train_centroid)',
          'if psi >= 0.20 or embed_shift >= 0.18:',
          '    trigger_retrain_and_golden_eval()  # MTTD从30天缩至0.5小时！',
          '# 杜绝静默退化，同时避免无效告警轰炸！',
        ],
        challenge: {
          prompt:
            '在真实人工标签延迟数周的情况下，如何在数十分钟内发现生产LLM查询主题的突发漂移？',
          choices: {
            psi_embed: '结合校准后的表格PSI（约0.20）、无监督向量重心余弦漂移监控以及闭环自动重训机制',
            wait_tickets: '被动等待客服工单激增并依赖固定的90天日历重训',
            random_retrain: '不做任何评测验证，每天直接拿线上原始数据覆盖重训',
          },
          successFeedback: '精准无误！向量重心位移无需等待标签即可在0.5小时内发出高置信度信号！',
          hintFeedback: '观察3D中实时向量点簇远离蓝色训练基准球的过程！',
        },
      },
      intermediate: {
        summary:
          '过高的PSI阈值（0.50）叠加未开向量监控漏掉了剧烈漂移（MTTD 720h，准确率54%）！请调至0.20并启用PSI＋向量重心漂移。',
        codeLines: [
          '# 校准漂移监控：既不漏报也不告警疲劳',
          'monitor = DriftGuard(psi_threshold=0.20, track_embeddings=True)',
          'assert monitor.detected and not monitor.false_alert_risk',
          'assert monitor.mttd_hours <= 1.0',
          '# 0.5小时捕获概念与Prompt漂移！',
          'print(f"MTTD={monitor.mttd_hours}h, PSI={monitor.live_psi}")',
        ],
        challenge: {
          prompt:
            '终结静默退化：在无告警疲劳前提下（PSI阈值 0.15–0.25）实现 MTTD <= 1.0小时。',
          successFeedback: '非常棒！PSI＋向量监控配0.20阈值把MTTD压缩到了0.5小时！',
          hintFeedback: '选择表格PSI＋向量重心漂移，并将PSI告警阈值设在0.15至0.25之间。',
        },
      },
      advanced: {
        summary:
          '在剧烈偏移下完成全闭环防护：启用PSI＋向量重心漂移、PSI阈值0.15–0.25以及漂移触发闭环重训（DRIFT GUARDED，准确率 >= 95%）。',
        codeLines: [
          '# Staff 剧烈偏移下的闭环漂移防线',
          'guard = DriftPipeline(psi_thr=0.20, embed_monitor=True, auto_retrain=True)',
          'assert shift_severity == 1 and guard.mttd_hours <= 1.0',
          'assert guard.recovered_acc_pct >= 94 and guard.status == "DRIFT GUARDED"',
          '# 0.5h MTTD · 95%恢复准确率 · 零告警疲劳！',
          'guard.promote_after_ci_gate()',
        ],
        challenge: {
          prompt:
            'Staff漂移防御：保持剧烈偏移开启并达成 DRIFT GUARDED（MTTD <= 1h，准确率 >= 94%）！',
          successFeedback: '教科书级防线！30分钟发现漂移并自动恢复至95%准确率！',
          hintFeedback: '保持剧烈偏移，开启表格PSI＋向量重心漂移、闭环重训及PSI阈值0.15–0.25。',
        },
      },
    },
  },
  'shadow-canary-rollouts': {
    title: '影子、金丝雀与A/B渐进发布',
    summary:
      '通过3D流量分流器护航模型上线：零影响的影子镜像、受控金丝雀放量、CUPED方差缩减和45秒自动回滚。',
    params: {
      rolloutStrategy: {
        label: '发布策略',
        options: { 0: '100%一刀切上线！', 1: '影子镜像 → 渐进金丝雀' },
      },
      autoRollback: {
        label: '自动回滚护栏',
        options: { 0: '人工回滚（40分钟故障！）', 1: '45秒自动回滚' },
      },
      cupedVariance: {
        label: 'A/B统计（CUPED）',
        options: { 0: '原始均值差（14天）', 1: 'CUPED协变量降噪（5天 · 提速3×！）' },
      },
      canaryPct: { label: '初始金丝雀流量 (%)' },
    },
    architecture: {
      title: '安全发布链路：影子镜像 → 5%金丝雀 → CUPED显著性 → 45秒回滚 → 全量晋升',
      nodes: {
        shadow: { label: '影子镜像', role: '零用户影响验证真实延迟与一致性' },
        canary: { label: '5%金丝雀', role: '严格收敛故障爆炸半径' },
        cuped: { label: 'CUPED降噪', role: '方差降低约60%，实验周期缩短3倍' },
        guard: { label: '45秒回滚', role: '指标越线45秒内自动切回基线' },
        promote: { label: '晋升门禁', role: '统计确信后安全放量至100%' },
      },
    },
    tiers: {
      basic: {
        summary:
          '100%一刀切上线会让所有用户瞬间暴露于回归故障。影子镜像先以0%风险验证真实流量，再经小比例金丝雀＋CUPED＋45秒回滚安全放量。',
        codeLines: [
          '# 影子镜像 -> 5%金丝雀 -> CUPED A/B -> 45秒自动回滚',
          'router.mirror_shadow(candidate_v2)          # 0%用户爆炸半径！',
          'router.set_canary_weight(0.05)              # 仅5%受控流量',
          'y_cuped = y - theta * (x_pre - mean(x_pre)) # 统计效力快3倍！',
          'if p95_ms > sla_ms or err_rate > 0.01: router.rollback(mttr_s=45)',
          '# 兼得极速迭代与极低线上事故风险！',
        ],
        challenge: {
          prompt:
            '为什么成熟AI团队在全量发布前会联合使用影子镜像、小比例金丝雀、CUPED与自动回滚？',
          choices: {
            shadow_canary: '影子镜像以0%风险验证真实流量，小金丝雀＋45秒回滚严控爆炸半径，CUPED将A/B显著性耗时缩短约3倍',
            big_bang: '因为100%一刀切发布不需要监控遥测且能自动修复线上错误',
            skip_metrics: '因为离线指标已能100%精准预测线上延迟和真实用户行为',
          },
          successFeedback: '完全正确！影子＋5%金丝雀＋CUPED＋45秒回滚让发布又快又稳！',
          hintFeedback: '对比3D分流器中100%一刀切与三通道影子/金丝雀管道的形态差异！',
        },
      },
      intermediate: {
        summary:
          '无自动回滚的100%一刀切意味着100%爆炸半径和40分钟故障！请切换到影子→金丝雀 <= 10% 并启用45秒自动回滚。',
        codeLines: [
          '# 将爆炸半径从100%压降至 <= 10%',
          'release = ProgressiveRollout(shadow=True, canary_pct=5, auto_rollback=True)',
          'assert release.blast_radius_pct <= 10',
          'assert release.rollback_sec <= 60',
          '# 45秒自动护栏全天候守卫用户体验！',
          'print(f"Blast={release.blast_radius_pct}%, MTTR={release.rollback_sec}s")',
        ],
        challenge: {
          prompt:
            '控制爆炸半径：将爆炸半径降至 <= 10%，且回滚时间 <= 60秒。',
          successFeedback: '安全网就位！影子镜像＋10%以内金丝雀＋45秒回滚牢牢锁住风险。',
          hintFeedback: '启用影子镜像→渐进金丝雀、45秒自动回滚，并将金丝雀流量设为 <= 10%。',
        },
      },
      advanced: {
        summary:
          '同时拉满安全与实验效率：启用影子→金丝雀 <= 10%、45秒自动回滚及CUPED方差缩减（14天缩至5天 → ROLLOUT OPTIMAL）。',
        codeLines: [
          '# Staff 发布引擎：影子＋5%金丝雀＋CUPED＋45秒回滚',
          'exp = SafeRelease(shadow=True, canary_pct=5, auto_rollback=True, cuped=True)',
          'assert exp.blast_radius_pct <= 10 and exp.rollback_sec <= 60',
          'assert exp.exp_days_to_power <= 6 and exp.status == "ROLLOUT OPTIMAL"',
          '# 5%爆炸半径 · 45秒MTTR · A/B实验提速3倍！',
          'exp.promote_to_100_pct()',
        ],
        challenge: {
          prompt:
            'Staff发布工程：达成 ROLLOUT OPTIMAL（爆炸半径 <= 10%、回滚 <= 60秒、A/B天数 <= 6天）！',
          successFeedback: '顶级发布体系！模型验证提速3倍，线上风险降低20倍！',
          hintFeedback: '开启影子→金丝雀、45秒自动回滚、CUPED，并将初始金丝雀调至 <= 10%。',
        },
      },
    },
  },
  'token-budgets-cost-guardrails': {
    title: 'Token预算、缓存与成本上限',
    summary:
      '在3D FinOps护盾前击退50×钱包拒绝服务攻击：按IP与全局限额、上下文与输出Token上限，加上前缀缓存与优雅符号降级。',
    params: {
      rateLimit: {
        label: '边缘限额护盾',
        options: { 0: '无限制开放（DoW风险！）', 1: '15次/分 IP限流＋250次/日全局上限' },
      },
      tokenBudget: {
        label: 'Token预算封顶',
        options: { 0: '历史与输出Token无限制', 1: '6轮上下文＋最大输出＋思考预算封顶' },
      },
      cacheFallback: {
        label: '缓存与优雅降级',
        options: { 0: '超额直接返回HTTP 500报错', 1: '前缀缓存＋离线符号降级' },
      },
      attackSpikeX: { label: '流量/爬虫突刺倍数 (×)' },
    },
    architecture: {
      title: 'FinOps多层防御：IP/全局限流 → Token预算 → 前缀缓存 → 离线符号降级',
      nodes: {
        edge: { label: '边缘限流', role: '在LLM之前拦截50×爬虫洪峰' },
        budget: { label: 'Token封顶', role: '限制对话轮数与单次最大输出' },
        cache: { label: '前缀缓存', role: '近零成本响应高频重复请求' },
        fallback: { label: '优雅降级', role: '触发日限额后仍保持99.9%可用' },
        eval: { label: 'FinOps门禁', role: '$25预算内稳守$4.2/日 · 零DoW' },
      },
    },
    tiers: {
      basic: {
        summary:
          '未设上限的公开LLM接口遭遇50×爬虫突刺一夜就能烧掉$1,900（Denial-of-Wallet）。多层限额、Token封顶与优雅降级能同时保住预算与可用性。',
        codeLines: [
          '# 抵御Denial-of-Wallet (DoW) 的多层FinOps护盾',
          'enforce_edge_limits(per_ip_per_min=15, global_daily_cap=250)',
          'prompt = clamp_history(turns=6); max_output_tokens = 512',
          'if cached := prefix_or_semantic_cache.get(prompt): return cached',
          'if daily_spend >= 25.0: return offline_symbolic_fallback(prompt)',
          '# 面对50×突刺仍将花费压在$4.2/日并维持99.9%可用！',
        ],
        challenge: {
          prompt:
            '如何既防止公开AI接口遭遇$1,900的钱包拒绝服务（DoW）账单，又避免触发限额时直接抛出HTTP 500崩溃？',
          choices: {
            layered_caps: '组合边缘IP/全局限流、上下文与输出Token预算上限、前缀缓存以及离线符号优雅降级',
            infinite_retry: '允许客户端无限自动重试、取消限流并开放无上限对话历史',
            open_key: '在前端浏览器直接暴露API密钥且不设每日支出上限',
          },
          successFeedback: '满分答案！多层限流＋Token封顶＋优雅降级让成本平稳且保持99.9%可用率！',
          hintFeedback: '看3D画面中无限制开放时，红色日支出柱直接冲破$25金色天花板！',
        },
      },
      intermediate: {
        summary:
          '50×突刺直接将未防护接口的日花费推高到$1,900！请启用边缘限额护盾和Token预算封顶，将花费压回$25上限以内。',
        codeLines: [
          '# 立即止血Denial-of-Wallet攻击',
          'shield = FinOpsShield(per_ip_min=15, global_day=250, clamp_tokens=True)',
          'assert not shield.dow_exposed',
          'assert shield.daily_spend_usd <= 25.0',
          '# 即使遭遇50×突刺，日支出也从$1,900骤降至$4.2！',
          'print(f"Spend=${shield.daily_spend_usd}, DoW={shield.dow_exposed}")',
        ],
        challenge: {
          prompt:
            'DoW阻击：彻底阻断50×攻击（无DoW暴露且日花费 <= $25）。',
          successFeedback: '成功止血！边缘限流与Token封顶把日成本牢牢锁在$4.2！',
          hintFeedback: '开启15次/分IP限流＋250次/日全局上限以及6轮上下文＋最大输出封顶。',
        },
      },
      advanced: {
        summary:
          '保持50×爬虫洪峰不减，补全前缀缓存＋离线符号降级，打造99.9%可用率与$4.2/日的生产FinOps护盾（FINOPS OPTIMAL）。',
        codeLines: [
          '# Staff 50×爬虫洪峰下的生产FinOps护盾',
          'shield = FinOpsGuard(rate_limit=True, token_budget=True, fallback="symbolic")',
          'assert attack_spike_x >= 50 and shield.daily_spend_usd <= 10.0',
          'assert shield.uptime_pct >= 99.5 and shield.status == "FINOPS OPTIMAL"',
          '# $4.2/日 · 99.9%可用率 · 零DoW风险！',
          'shield.verify_zero_hard_500s()',
        ],
        challenge: {
          prompt:
            'Staff FinOps加固：保持突刺 >= 50×并达成 FINOPS OPTIMAL（日花费 <= $10，可用率 >= 99.5%）！',
          successFeedback: 'FinOps铜墙铁壁！即便50×洪峰来袭，花费仍稳在$4.2/日且保持99.9%可用！',
          hintFeedback: '保持50×突刺，同时启用边缘限额护盾、Token预算封顶和前缀缓存＋离线符号降级。',
        },
      },
    },
  },
};
