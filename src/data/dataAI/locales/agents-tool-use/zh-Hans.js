export default {
  'react-loops': {
    title: 'ReAct 推理与行动循环',
    summary:
      '观察 3D Thought → Action → Observation 闭环：直观对比无界循环在工具报错时的失控空转，与步数预算及截断观测带来的稳健收敛。',
    params: {
      loopMode: {
        label: '智能体循环策略',
        options: { 0: '零样本直出（无工具）', 1: '无界 ReAct（易失控！）', 2: '限步预算 ReAct + 停止守卫' },
      },
      maxSteps: { label: '最大步数预算' },
      toolErrorRetry: {
        label: '工具报错处理',
        options: { 0: '盲目重试（死循环！）', 1: '结构化报错 + 退避' },
      },
      obsTruncate: {
        label: '观测载荷大小',
        options: { 0: '原始 40KB 工具转储', 1: '按模式截断摘要' },
      },
    },
    architecture: {
      title: '限步预算 ReAct 周期：Thought → Action → 截断 Observation → 停止守卫',
      nodes: {
        thought: { label: '推理 Thought', role: '拆解目标并决定下一步工具调用' },
        act: { label: '受控工具调用', role: '确定性执行 API / SQL / 检索工具' },
        obs: { label: '截断观测结果', role: '限制返回长度，防止上下文爆炸' },
        guard: { label: '循环与错误守卫', role: '强制 max_steps <= 8 与报错退避' },
        eval: { label: '97% 有据收敛', role: '约 4 步 / 5.6K Token 干净终止' },
      },
    },
    tiers: {
      basic: {
        summary:
          'ReAct 将显式推理（Thought）、工具调用（Action）和实时反馈（Observation）交错执行，让每一步思考都扎根于真实数据而非凭空猜测。',
        codeLines: [
          '# 带观测截断与步数上限的 ReAct 智能体循环',
          'for step in range(max_steps):  # 硬上限 <= 8',
          '    msg = llm.generate(history, tools=TOOL_SCHEMAS)',
          '    if not msg.tool_calls: return msg.final_answer',
          '    obs = safe_exec_and_trim(msg.tool_calls, max_chars=2000)',
          '    history.append({"role": "tool", "content": obs})',
        ],
        challenge: {
          prompt:
            '在多步骤运维与分析任务中，为什么 ReAct 循环的表现远胜于单次零样本（Zero-Shot）提示？',
          choices: {
            interleave: '交错执行 Thought → 工具调用 → Observation，使每一步推理都建立在实时外部事实上，而非参数记忆臆测',
            skip_llm: 'ReAct 循环完全绕过 LLM，把所有业务分支写死在代码里',
            infinite: 'ReAct 循环永远不需要停止条件或最大步数预算',
          },
          successFeedback: '回答正确！实时工具观测将每一次推理都锚定在经过验证的现实数据之上！',
          hintFeedback: '试着对比零样本（42% 成功率）与限步预算 ReAct（97% 成功率）的表现！',
        },
      },
      intermediate: {
        summary:
          '零样本因为缺少实时工具，成功率卡在 42%！请开启带结构化报错处理的 ReAct，在无死循环的前提下将成功率提升至 >= 80%。',
        codeLines: [
          '# 将零样本升级为带明确报错提示的结构化 ReAct',
          'def run_tool_safe(call):',
          '    try: return trim_json(registry[call.name](**call.args))',
          '    except ToolError as e:',
          '        return {"error": str(e), "hint": "检查参数模式并仅重试一次"}',
          '# 将多步任务成功率平稳拉升至 42% -> 90%+！',
        ],
        challenge: {
          prompt:
            '启用实时工具：零样本成功率仅 42%！请配置 ReAct + 结构化报错，达成成功率 >= 80% 且无失控空转。',
          successFeedback: '有据智能体已上线！实时工具调用与结构化报错让成功率跃升至 80% 以上。',
          hintFeedback: '请选择限步预算 ReAct、最大步数 >= 4 以及结构化报错 + 退避。',
        },
      },
      advanced: {
        summary:
          '无界 ReAct + 盲目重试 + 40KB 原始转储会空转 20 步并烧掉 136K Token！请将预算压到 <= 8 步，并启用结构化报错与观测截断。',
        codeLines: [
          '# Staff 生产级 ReAct 护栏：步数 <= 8，Token <= 10K',
          'guard = LoopGuard(max_steps=6, max_identical_calls=1, max_tokens=10_000)',
          'while not guard.exceeded():',
          '    out = agent_step(state, trim_obs=True, structured_errors=True)',
          '    if out.done: return out.answer',
          '# 4 步 · 5.6K Token · 97% 成功率 · 彻底告别失控！',
        ],
        challenge: {
          prompt:
            'Staff 防失控治理：修复 20 步空转事故（136K Token），达到 REACT OPTIMAL（步数 <= 8、Token <= 10K、成功率 >= 92%）！',
          successFeedback: '失控循环已制服！限步 ReAct + 观测截断以 5.6K Token 达成 97% 成功率！',
          hintFeedback: '请选择限步预算 ReAct、最大步数 4–8、结构化报错以及按模式截断摘要。',
        },
      },
    },
  },
  'structured-outputs-tools': {
    title: '结构化输出与函数调用',
    summary:
      '直观查看 3D 文法 FSM 门控如何在采样前将非法词表 Logits 掩码为 -∞，无需重试即可保证 100% 符合 JSON Schema。',
    params: {
      decodingMode: {
        label: '解码引擎',
        options: { 0: '提示词 JSON（仅 74% 有效！）', 1: '事后正则重试（2.3×）', 2: 'FSM / CFG Logits 掩码' },
      },
      schemaStrict: {
        label: '模式严格度',
        options: { 0: '宽松类型（Any / 自由文本）', 1: '严格枚举 + 必填字段' },
      },
      toolCount: { label: '提示词内加载工具数' },
    },
    architecture: {
      title: '约束解码 FSM Logits 掩码与确定性工具边界',
      nodes: {
        schema: { label: '严格 Pydantic 模式', role: '定义枚举、类型约束与 <= 12 个工具' },
        fsm: { label: '编译文法 FSM', role: '将 JSON 状态映射为合法 Token 位掩码' },
        mask: { label: 'Logit 掩码 (-∞)', role: '在 Softmax 之前屏蔽一切非法语法' },
        pydantic: { label: '强类型校验门', role: '单次生成即保证 100% 可解析参数' },
        eval: { label: '确定性工具边界', role: '98% 工具选择准确率 · 0% 解析崩溃' },
      },
    },
    tiers: {
      basic: {
        summary:
          '仅靠提示词要求 LLM 输出 JSON 会有约 26% 失败率。约束解码将 JSON Schema 编译成有限状态机，在采样前把非法 Token 的 Logits 置为 -∞。',
        codeLines: [
          '# 基于 Pydantic + 严格 JSON Schema 的约束结构化输出',
          'class QueryArgs(BaseModel):',
          '    metric: Literal["visits", "errors", "p95_ms"]',
          '    days: int = Field(ge=1, le=90)',
          'resp = client.responses.parse(model="gemini-2.5", text_format=QueryArgs)',
          '# FSM Logits 掩码单次推理即确保 100% 合法 JSON！',
        ],
        challenge: {
          prompt:
            '结构化输出约束解码（如 Outlines / XGrammar / 严格工具模式）是如何保证 100% 合法 JSON 的？',
          choices: {
            logits_mask: '将 JSON Schema 编译为有限状态自动机，在采样前把所有不合语法的下一 Token Logits 设为 -∞',
            retrain: '在每次 API 请求时重新训练 LLM 的模型权重',
            regex_fix: '生成完成后再用正则表达式删除损坏的 JSON 键',
          },
          successFeedback: '精准命中！Softmax 前掩码仅需约 1.02× 开销即可保证绝对文法正确！',
          hintFeedback: '对比提示词 JSON（74%）、事后重试（2.3×）与 FSM / CFG Logits 掩码（100%, 1.02×）！',
        },
      },
      intermediate: {
        summary:
          '提示词 JSON 有 26% 的解析崩溃并导致昂贵重试！请切换至 FSM / CFG Logits 掩码，实现单次（<= 1.1×）100% 合法。',
        codeLines: [
          '# 用 FSM 约束解码替代脆弱的提示词 JSON',
          'logits = model.forward(input_ids)[:, -1, :]',
          'allowed_mask = fsm.allowed_token_mask(current_state)',
          'logits = logits.masked_fill(~allowed_mask, float("-inf"))',
          'next_tok = sample(F.softmax(logits, dim=-1))',
          '# 100% 解析有效 · 仅约 1.02x 单次延迟开销！',
        ],
        challenge: {
          prompt:
            '根除 JSON 解析崩溃：提示词 JSON 有效率跌至 74%！请达成 JSON 有效 = 100% 且重试倍率 <= 1.1×。',
          successFeedback: '100% 合法 JSON 已锁定！FSM 掩码一次推理即彻底消除解析崩溃。',
          hintFeedback: '将解码引擎切换为 FSM / CFG Logits 掩码。',
        },
      },
      advanced: {
        summary:
          '塞入 40 个宽松工具会让工具选错率飙升（仅 58% 准确）并浪费 5,600 模式 Token！请结合 FSM 掩码 + 严格枚举 + 动态检索 <= 12 个工具。',
        codeLines: [
          '# Staff 动态工具检索 + 严格 FSM 约束解码',
          'scoped_tools = tool_retriever.top_k(user_query, k=8)  # 保持 <= 12！',
          'grammar = compile_cfg(scoped_tools, strict=True, additionalProperties=False)',
          'call = decode_with_xgrammar(model, prompt, grammar)',
          'assert call.valid_json and len(scoped_tools) <= 12',
          '# 100% JSON 合法 · 98% 工具选择精度 · 仅 760 模式 Token！',
        ],
        challenge: {
          prompt:
            'Staff 工具调用可靠性：将 40 个宽松工具 + 提示词 JSON 优化至 FSM GUARANTEED（100% 有效、工具精度 >= 95%、工具数 <= 12）！',
          successFeedback: '确定性工具边界已打通！FSM + 严格枚举 + <= 12 个工具实现 100% 合法与 98% 精度！',
          hintFeedback: '请选择 FSM / CFG Logits 掩码、严格枚举，并将加载工具数降至 12 个以内。',
        },
      },
    },
  },
  'agent-memory-architectures': {
    title: '短期记忆与情景记忆架构',
    summary:
      '在 100 轮长对话中平衡三层 3D 记忆结构：滚动压缩的工作上下文、带遗忘曲线的情景向量检索，以及持久化语义用户画像。',
    params: {
      workingMode: {
        label: '工作记忆策略',
        options: { 0: '无限追加（上下文溢出！）', 1: '滚动压缩摘要' },
      },
      episodicStore: {
        label: '情景向量库',
        options: { 0: '无（跨会话失忆！）', 1: '向量检索 + 时间衰减' },
      },
      profileMemory: {
        label: '语义用户画像',
        options: { 0: '无', 1: '结构化语义 KV' },
      },
      turns: { label: '会话长度（轮次）' },
    },
    architecture: {
      title: '三层认知智能体记忆：工作记忆、情景记忆与语义画像',
      nodes: {
        working: { label: '压缩工作上下文', role: '将早期对话摘要控制在 <= 22K Token 内' },
        episodic: { label: '情景向量数据库', role: '按 sim × exp(-λ·Δt) 遗忘曲线排序召回' },
        semantic: { label: '语义画像 KV', role: '持久化存储用户偏好与稳定事实' },
        router: { label: '记忆组装器', role: '按需拉取高相关记忆注入当前提示词' },
        eval: { label: '96% 召回 / 20K 门控', role: '100 轮对话零上下文溢出' },
      },
    },
    tiers: {
      basic: {
        summary:
          '生产级智能体将记忆分为三层：压缩工作记忆（当前窗口）、情景向量库（历史轨迹）和语义画像（长期稳定事实）。',
        codeLines: [
          '# 三层智能体记忆架构（Working + Episodic + Semantic）',
          'working = compact_history(messages, keep_last=8, max_tok=20_000)',
          'episodes = episodic_db.search(q_vec, score="cosine * exp(-0.05*days)")',
          'profile = semantic_kv.get(user_id)  # 紧凑的持久化事实',
          'prompt = assemble_context(profile, episodes[:4], working)',
          '# 兼顾高跨会话召回率与永不溢出的上下文预算！',
        ],
        challenge: {
          prompt:
            '为什么生产级 AI 智能体要区分工作记忆、情景记忆和语义记忆，而不是把所有历史聊天都塞进提示词？',
          choices: {
            three_tiers: '工作记忆负责压缩当前对话，情景向量库按相似度与时效检索过往经历，语义记忆保存持久化事实',
            no_tokens: 'LLM API 拒绝接收超过 3 条消息的对话提示词',
            random_drop: '情景记忆会在每一轮随机删除用户偏好设置',
          },
          successFeedback: '非常准确！分层设计让当前上下文维持在约 20K Token，同时实现 96% 长期记忆召回！',
          hintFeedback: '对比 100 轮时无限追加（140K OVERFLOW!）与滚动压缩摘要（20.5K Token）的差异！',
        },
      },
      intermediate: {
        summary:
          '80 轮原始追加会撑爆 64K 上下文窗口（高达 112K Token）！请开启滚动压缩摘要，将工作记忆压至 <= 32K 且无溢出。',
        codeLines: [
          '# 修复上下文溢出：滚动摘要压缩',
          'if token_count(history) > 24_000:',
          '    summary = summarize_turns(history[:-10])',
          '    history = [{"role": "system", "content": summary}] + history[-10:]',
          '# 稳定将 80+ 轮对话控制在约 20K Token 以内！',
          'assert token_count(history) <= 32_000',
        ],
        challenge: {
          prompt:
            '修复上下文溢出：80 轮原始对话达到 112K Token！请保持轮次 >= 80，达成工作 Token <= 32K 且无溢出。',
          successFeedback: '溢出已消除！滚动压缩将 80 轮对话稳稳收束在约 20K Token 内。',
          hintFeedback: '保持轮次 >= 80，并将工作记忆策略切换为滚动压缩摘要。',
        },
      },
      advanced: {
        summary:
          '100 轮长助手同时遭遇 140K 溢出与 22% 跨会话失忆！请启用全部三层记忆（滚动压缩 + 情景向量 + 语义画像）达到 MEMORY OPTIMAL。',
        codeLines: [
          '# Staff 100 轮多会话记忆引擎',
          'working = rolling_compact(turns_100)           # 约 20.5K Tok',
          'episodic = retrieve_with_forgetting_curve(q)   # 召回 +48%',
          'semantic = load_verified_user_profile(uid)     # 召回 +26%',
          'assert working.tokens <= 32_000 and cross_session_recall >= 0.90',
          '# 工作记忆 20.5K · 跨会话召回 96% · 陈旧噪声仅 6%！',
        ],
        challenge: {
          prompt:
            'Staff 100 轮记忆架构：保持轮次 >= 100，达到 MEMORY OPTIMAL（工作 <= 32K、跨会话召回 >= 90%）！',
          successFeedback: '三层记忆圆满达成！100 轮长对话仅占 20.5K Token，跨会话召回高达 96%。',
          hintFeedback: '保持轮次 >= 100，同时开启滚动压缩摘要、情景向量库和结构化语义 KV。',
        },
      },
    },
  },
  'ast-policy-guardrails': {
    title: 'AST、策略与权限护栏',
    summary:
      '检视 3D 零信任安全护盾：用 sqlglot AST 语法树校验替换易绕过的 SQL 正则，隔离提示词注入，并锁死最小权限 IAM 作用域。',
    params: {
      sqlGuard: {
        label: 'SQL / 代码校验器',
        options: { 0: '正则黑名单（62% 绕过！）', 1: 'sqlglot AST 白名单' },
      },
      injectionFence: {
        label: '提示词注入隔离栅栏',
        options: { 0: '直接拼接原始工具输出', 1: '数据 / 指令角色隔离' },
      },
      permScope: {
        label: '凭证权限范围',
        options: { 0: '管理员通配符令牌', 1: '最小权限只读 + HITL 审批' },
      },
      costCapOn: {
        label: '资源与成本上限',
        options: { 0: '无限制扫描字节 / 调用', 1: '50MB 上限 + 速率限制' },
      },
    },
    architecture: {
      title: '零信任智能体防御：角色隔离、sqlglot AST、最小权限与成本封顶',
      nodes: {
        fence: { label: '数据/指令隔离栅', role: '将不可信工具返回隔离为纯数据区' },
        ast: { label: 'sqlglot AST 闸门', role: '仅放行 SELECT、白名单表与 LIMIT' },
        rbac: { label: '最小权限 IAM', role: '只读服务账号 + 写操作人工审批' },
        cap: { label: '50MB 与限流闸', role: '拦截全表扫描与钱包耗尽攻击' },
        eval: { label: '100% 零信任护盾', role: '0% AST 绕过 · 爆炸半径完全受控' },
      },
    },
    tiers: {
      basic: {
        summary:
          '绝不能指望 LLM 自觉守规矩！生产智能体必须部署确定性护栏：sqlglot AST 解析、数据/指令隔离与只读 IAM 最小权限。',
        codeLines: [
          '# 确定性 sqlglot AST 护栏（BigQuery 只读防护）',
          'import sqlglot; from sqlglot import exp',
          'tree = sqlglot.parse_one(sql, read="bigquery")',
          'assert isinstance(tree, exp.Select) and not tree.find(exp.DML, exp.DDL)',
          'tables = {t.sql("bigquery") for t in tree.find_all(exp.Table)}',
          'assert tables <= ALLOWED_TABLES  # 彻底清零正则绕过风险！',
        ],
        challenge: {
          prompt:
            '为什么 Text-to-SQL 智能体必须使用 AST 解析器（如 sqlglot）而不是正则关键词黑名单来校验查询？',
          choices: {
            ast_parse: '正则黑名单极易被 SQL 注释、别名或 CTE 绕过，而 AST 解析器能从语法树结构上强制校验语句类型、表白名单与过滤条件',
            faster_sql: 'AST 解析器会自动在 BigQuery 表上创建 B-Tree 索引',
            llm_immune: '正则黑名单会阻止 LLM 生成合法的 SELECT 查询',
          },
          successFeedback: '完全正确！结构化 AST 解析配合只读 IAM 构建了不可绕过的安全防线！',
          hintFeedback: '对比正则黑名单（62% AST 绕过！）与 sqlglot AST 白名单（0% 绕过）！',
        },
      },
      intermediate: {
        summary:
          '正则黑名单放过了 62% 的 SQL 绕过，管理员令牌更让破坏半径失控！请启用 sqlglot AST 白名单与最小权限只读。',
        codeLines: [
          '# 用 AST 闸门 + 只读服务账号替换脆弱正则与管理员密钥',
          'validate_ast_select_only(sql, allowlist={"portfolio_analytics.clickstream"})',
          'assert has_partition_filter(sql, col="timestamp")',
          'job_cfg = bigquery.QueryJobConfig(maximum_bytes_billed=50_000_000)',
          '# 严格以 roles/bigquery.dataViewer 身份执行（无法写入！）',
          'rows = bq_client.query(sql, job_config=job_cfg).result()',
        ],
        challenge: {
          prompt:
            '堵住 SQL 绕过与管理员风险：正则放过了 62% 攻击！请达成 AST 绕过 = 0% 且爆炸半径 = CONTAINED。',
          successFeedback: '漏洞已封堵且影响受控！sqlglot AST + 只读 IAM 彻底阻断了数据篡改风险。',
          hintFeedback: '请选择 sqlglot AST 白名单 以及 最小权限只读 + HITL 审批。',
        },
      },
      advanced: {
        summary:
          '真正的零信任要求同时开启全部 4 道防线：数据/指令隔离、sqlglot AST 白名单、最小权限 IAM + HITL、50MB 成本与限流上限。',
        codeLines: [
          '# Staff 零信任智能体防御栈（100% 安全评分）',
          'safe_obs = wrap_untrusted_data_fence(tool_output)  # 阻断注入',
          'ast_checked = sqlglot_verify(query, read_only=True, limit=100)',
          'enforce_rate_limit(client_ip, "15/minute")',
          'result = execute_as_readonly_sa(ast_checked, max_bytes=50_000_000)',
          '# 0% AST 绕过 · 2% 注入风险 · CONTAINED · 100% 安全分！',
        ],
        challenge: {
          prompt:
            'Staff 零信任加固：启用全部 4 层防护，达成 ZERO-TRUST OPTIMAL（安全分 = 100%、AST 绕过 = 0%、注入风险 <= 5%）！',
          successFeedback: '零信任防线建成！全部 4 层确定性护栏实现了 100% 安全评分。',
          hintFeedback: '请开启 sqlglot AST 白名单、数据/指令隔离、最小权限只读 + HITL 以及 50MB 上限 + 速率限制。',
        },
      },
    },
  },
  'planning-reflection': {
    title: '规划、反思与自我修正',
    summary:
      '追踪 3D Plan-and-Execute DAG 通向外部验证预言机的路径：看清纯 LLM 自评为何陷入谄媚陷阱，并将重试上限控制在 2–3 次甜点区。',
    params: {
      planArch: {
        label: '规划架构',
        options: { 0: '单次贪心直出（54%）', 1: 'Plan-and-Execute DAG', 2: '规划 + 验证器反思' },
      },
      verifierType: {
        label: '反馈预言机',
        options: { 0: '仅 LLM 自评（盲目！）', 1: '外部测试 / 编译器预言机' },
      },
      maxReflect: { label: '最大反思重试次数' },
    },
    architecture: {
      title: '确定性外部预言机驱动的 Plan-and-Execute DAG 与有界反思',
      nodes: {
        plan: { label: '任务规划 DAG', role: '将复杂目标拆解为可验证里程碑' },
        exec: { label: '分步执行器', role: '产出代码补丁、SQL 或方案草案' },
        verify: { label: '外部测试预言机', role: '单元测试 / 静态检查提供真实错误信号' },
        reflect: { label: '有界重试 (<=3)', role: '精准修复报错堆栈，防止成本螺旋上升' },
        eval: { label: '95% 验证通过输出', role: '以 <= 2.3× 成本获得高解决率' },
      },
    },
    tiers: {
      basic: {
        summary:
          '复杂任务靠单次贪心生成极易失败。Plan-and-Execute 构建任务 DAG，配合外部确定性验证器（单测、编译器）才能实现真正有效的自我修正。',
        codeLines: [
          '# 带重试上限（<= 3）的外部预言机驱动 Plan-and-Execute',
          'plan = planner.decompose(goal)',
          'for attempt in range(max_reflect + 1):',
          '    patch = executor.run(plan, prev_errors=errors)',
          '    ok, errors = run_external_unit_tests(patch)  # 真实预言机！',
          '    if ok: return patch  # 仅约 2.25x 成本即获 95% 解决率！',
        ],
        challenge: {
          prompt:
            '为什么结合外部验证器（单元测试、SQL 引擎、编译器）的反思循环，效果远好于纯 LLM 自我批评？',
          choices: {
            ext_oracle: '外部确定性验证器提供精确的真实故障信号，而纯 LLM 自我批评容易陷入谄媚偏差并把原本正确的答案改坏',
            zero_tokens: '外部验证器可以彻底消除所有 LLM Token 消耗',
            more_loops: '纯 LLM 自我批评无法运行超过 1 轮循环',
          },
          successFeedback: '回答精准！缺少外部事实验证时，LLM 往往会对正确结果产生幻觉并越改越错！',
          hintFeedback: '在反馈预言机之间切换 LLM 自评（SYCOPHANCY TRAP!）与外部测试预言机进行对比！',
        },
      },
      intermediate: {
        summary:
          '单次贪心直出的解决率止步于 54%！请升级至规划 + 验证器反思，并接入外部测试预言机，将解决率推升至 >= 85%。',
        codeLines: [
          '# 将单次贪心升级为外部预言机反思循环',
          'subtasks = generate_dag_plan(task)',
          'candidate = execute_subtasks(subtasks)',
          'passed, trace = pytest_sandbox.verify(candidate)',
          'if not passed: candidate = repair_from_trace(candidate, trace)',
          '# 将复杂工程与数据任务解决率从 54% 拉升至 95%！',
        ],
        challenge: {
          prompt:
            '打破单次执行短视：当前解决率仅 54%！请达成解决率 >= 85% 且不触发谄媚陷阱。',
          successFeedback: '带验证的规划已就绪！规划 DAG + 外部预言机将解决率提升至 85% 以上。',
          hintFeedback: '请选择规划 + 验证器反思、外部测试 / 编译器预言机，并将最大反思次数设为 >= 1。',
        },
      },
      advanced: {
        summary:
          '纯 LLM 自评叠加 6 次重试既触发谄媚陷阱（60%）又导致 4.05× 成本暴涨！请改用外部预言机，并将重试上限收敛至 2–3 次。',
        codeLines: [
          '# Staff 有界外部验证器反思（上限 = 2–3 次重试）',
          'MAX_REFLECT = 2  # 边际收益递减前的最佳甜点区！',
          'for step in range(MAX_REFLECT + 1):',
          '    out = execute_plan(dag, feedback=oracle_trace)',
          '    ok, oracle_trace = external_oracle.check(out)',
          '    if ok: return out  # 95% 解决率 · 2.25x 成本 · 无螺旋失控！',
        ],
        challenge: {
          prompt:
            'Staff 反思调优：化解谄媚陷阱与 4.05× 成本暴涨，达成 VERIFIED OPTIMAL（解决率 >= 92%、成本 <= 2.8×、上限 1–3）！',
          successFeedback: '验证反思达到最优！外部预言机 + 2–3 次上限实现 95% 解决率且成本低于 2.7×。',
          hintFeedback: '保持规划 + 验证器反思，切换至外部测试预言机，并将最大反思次数降至 2 或 3。',
        },
      },
    },
  },
  'multi-agent-orchestration': {
    title: '多智能体路由与交接',
    summary:
      '对比无界对等群聊网与 3D 监督者 + 专家中心架构：见证强类型状态交接契约与熔断器如何消除乒乓死循环。',
    params: {
      topology: {
        label: '智能体拓扑',
        options: { 0: '单一单体智能体', 1: '无界对等群聊（循环！）', 2: '监督者 + 专家团队' },
      },
      handoffPayload: {
        label: '交接上下文载荷',
        options: { 0: '完整原始对话日志（膨胀！）', 1: '强类型受限状态契约' },
      },
      numAgents: { label: '活跃专家数量' },
      circuitBreaker: {
        label: '故障隔离机制',
        options: { 0: '关闭（级联雪崩！）', 1: '超时 + 降级熔断器' },
      },
    },
    architecture: {
      title: '监督者多智能体中枢：强类型状态契约与故障熔断隔离',
      nodes: {
        route: { label: '监督者路由器', role: '确定性 DAG 编排与全局终止控制' },
        handoff: { label: '强类型状态契约', role: '仅传递最小字段模式，绝不传全量日志' },
        fan: { label: '3–5 名领域专家', role: '专注 SQL / RAG / 编码 / 质检的子智能体' },
        breaker: { label: '独立熔断器', role: '为每个专家设置超时与降级兜底' },
        eval: { label: '97% 高可靠集群', role: '零乒乓死循环 · 上下文膨胀 <= 1.7×' },
      },
    },
    tiers: {
      basic: {
        summary:
          '当监督者通过强类型状态契约调度 3–5 名领域专家，并为每名专家配置熔断器时，多智能体系统既高效又远离对等群聊的混乱乒乓。',
        codeLines: [
          '# 监督者 + 受限专家团队与强类型状态交接',
          'state = WorkflowState(goal=user_goal, artifacts={})',
          'for step in supervisor.plan_route(state):',
          '    payload = step.build_scoped_input(state)  # 绝不传原始全量日志！',
          '    res = run_with_breaker(step.agent, payload, timeout_s=15)',
          '    state.merge_verified(step.name, res)',
        ],
        challenge: {
          prompt:
            '为什么多智能体交接应该传递强类型、受限范围的状态契约，而不是完整的原始聊天记录？',
          choices: {
            scoped_contract: '最小化的强类型契约能防止上下文呈平方级膨胀，并阻断提示词注入在不同智能体间交叉污染',
            no_strings: '专业子智能体无法在提示词中解析任何文本字符串',
            slower_net: 'JSON 契约的体积总是比完整对话记录更大',
          },
          successFeedback: '精准到位！受限契约将上下文膨胀稳控在约 1.5×，并隔离每个专家的安全边界！',
          hintFeedback: '对比完整原始对话日志（最高 13× 膨胀！）与强类型受限状态契约（约 1.6×）！',
        },
      },
      intermediate: {
        summary:
          '无熔断器的无界对等群聊会不断互相甩锅，可靠性跌破 40%！请切换为监督者 + 专家团队并开启超时熔断器。',
        codeLines: [
          '# 用监督者路由 + 熔断器替换无界对等群聊',
          'supervisor = StateGraph(WorkflowState)',
          'supervisor.add_node("sql_agent", with_timeout(sql_agent, 12.0))',
          'supervisor.add_node("rag_agent", with_timeout(rag_agent, 12.0))',
          'supervisor.add_conditional_edges("router", route_next, max_hops=6)',
          '# 消除对等乒乓循环并局部隔离单点专家故障！',
        ],
        challenge: {
          prompt:
            '终结对等乒乓：无界群聊可靠性跌破 40%！请达成 Ping-Pong = Clean 且可靠性 >= 85%。',
          successFeedback: '智能体集群已企稳！监督者调度 + 熔断器清除了死循环并达到 85%+ 可靠性。',
          hintFeedback: '请选择监督者 + 专家团队并开启超时 + 降级熔断器。',
        },
      },
      advanced: {
        summary:
          '9 个无熔断、传全量日志的对等智能体引发 13× 上下文膨胀、无限循环和级联雪崩！请收敛至 3–5 名监督者专家 + 强类型契约 + 熔断器。',
        codeLines: [
          '# Staff 多智能体架构：4 名专家、强类型契约、熔断保护',
          'SPECIALISTS = ["retriever", "sql_analyst", "coder", "verifier"]',
          'assert 3 <= len(SPECIALISTS) <= 5  # 避免路由抖动与过载！',
          'out = run_supervisor_dag(SPECIALISTS, typed_handoff=True, breaker=True)',
          'assert out.reliability >= 0.93 and out.context_bloat_x <= 2.0',
          '# 97% 可靠性 · 1.6x 上下文膨胀 · 零乒乓循环！',
        ],
        challenge: {
          prompt:
            'Staff 集群架构：将 9 智能体混乱局面重构为 SWARM OPTIMAL（3–5 名专家、强类型状态、熔断开、可靠性 >= 93%、膨胀 <= 2.0×）！',
          successFeedback: '集群架构已达最优！3–5 名监督者专家 + 强类型契约 + 熔断器实现 97% 可靠性与 1.6× 膨胀。',
          hintFeedback: '请选择监督者 + 专家团队、强类型受限状态契约、熔断器开启，并将活跃专家调至 3–5 名。',
        },
      },
    },
  },
};
