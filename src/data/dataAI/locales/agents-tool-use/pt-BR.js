export default {
  'react-loops': {
    title: 'Loops ReAct de Raciocínio & Ação',
    summary:
      'Observe um anel 3D Thought → Action → Observation: veja loops sem limite girarem em erros e trave orçamentos de passos + observações enxutas.',
    params: {
      loopMode: {
        label: 'Política do Loop',
        options: { 0: 'Zero-Shot (Sem Ferramentas)', 1: 'ReAct Ilimitado (Descontrole!)', 2: 'ReAct Orçado + Stop-Guard' },
      },
      maxSteps: { label: 'Orçamento Máx. Passos' },
      toolErrorRetry: {
        label: 'Tratamento de Erros',
        options: { 0: 'Repetição Cega (Loop!)', 1: 'Erro Estruturado + Backoff' },
      },
      obsTruncate: {
        label: 'Carga de Observação',
        options: { 0: 'Dump Cru de 40 KB', 1: 'Resumo Enxuto por Esquema' },
      },
    },
    architecture: {
      title: 'Ciclo ReAct Orçado: Thought → Action → Observação Enxuta → Stop-Guard',
      nodes: {
        thought: { label: 'Pensamento ReAct', role: 'Decompõe objetivo e escolhe ferramenta' },
        act: { label: 'Chamada Limitada', role: 'Executa API / SQL / busca externa' },
        obs: { label: 'Observação Compacta', role: 'Evita explosão de tokens entre turnos' },
        guard: { label: 'Guarda Loop/Erro', role: 'Impõe max_steps <= 8 e backoff' },
        eval: { label: 'Meta 97% Embasada', role: 'Encerra em ~4 passos / 5.6K tokens' },
      },
    },
    tiers: {
      basic: {
        summary:
          'ReAct intercala raciocínio (Thought) com chamadas de ferramentas (Action) e retornos reais (Observation), ancorando cada passo em dados verificados.',
        codeLines: [
          '# Loop de Agente ReAct Orçado com Observações Enxutas',
          'for step in range(max_steps):  # Teto rígido <= 8',
          '    msg = llm.generate(history, tools=TOOL_SCHEMAS)',
          '    if not msg.tool_calls: return msg.final_answer',
          '    obs = safe_exec_and_trim(msg.tool_calls, max_chars=2000)',
          '    history.append({"role": "tool", "content": obs})',
        ],
        challenge: {
          prompt:
            'Por que um loop ReAct supera muito o prompting zero-shot de passo único em tarefas operacionais de várias etapas?',
          choices: {
            interleave: 'Intercalar Thought → Tool Call → Observation fundamenta cada próximo passo em fatos externos vivos em vez de chutar',
            skip_llm: 'Loops ReAct ignoram completamente o LLM e fixam todas as ramificações',
            infinite: 'Loops ReAct nunca precisam de condição de parada nem limite de passos',
          },
          successFeedback: 'Exato! Observações de ferramentas reais ancoram cada salto de raciocínio!',
          hintFeedback: 'Compare Zero-Shot (42% sucesso) com ReAct Orçado (97% sucesso)!',
        },
      },
      intermediate: {
        summary:
          'Zero-Shot trava em 42% sem ferramentas vivas! Ative ReAct com erros estruturados para >= 80% de sucesso sem loop infinito.',
        codeLines: [
          '# Evoluir Zero-Shot para ReAct Estruturado com Erros Claros',
          'def run_tool_safe(call):',
          '    try: return trim_json(registry[call.name](**call.args))',
          '    except ToolError as e:',
          '        return {"error": str(e), "hint": "Checar esquema e tentar 1 vez"}',
          '# Eleva a taxa multipasso de 42% -> 90%+ com segurança!',
        ],
        challenge: {
          prompt:
            'Ative Ferramentas Vivas: Zero-Shot ficou em 42%! Use ReAct + Erro Estruturado para Sucesso >= 80% e Safe.',
          successFeedback: 'Agente embasado ativo! Ferramentas + erros claros superaram 80%.',
          hintFeedback: 'Escolha ReAct Orçado, Passos >= 4 e Erro Estruturado + Backoff.',
        },
      },
      advanced: {
        summary:
          'ReAct ilimitado + repetições cegas + dumps de 40 KB gira 20 passos e queima 136K tokens! Trave orçamento <= 8, erros estruturados e resumo enxuto.',
        codeLines: [
          '# Guardrails Staff ReAct Produção: Budget <= 8, Obs <= 10K tok',
          'guard = LoopGuard(max_steps=6, max_identical_calls=1, max_tokens=10_000)',
          'while not guard.exceeded():',
          '    out = agent_step(state, trim_obs=True, structured_errors=True)',
          '    if out.done: return out.answer',
          '# 4 passos · 5.6K tokens · 97% sucesso · Zero risco infinito!',
        ],
        challenge: {
          prompt:
            'Defesa Staff Runaway: Cure o loop de 20 passos (136K tok) para REACT OPTIMAL (Budget <= 8, Tokens <= 10K, Sucesso >= 92%)!',
          successFeedback: 'Loop descontrolado neutralizado! ReAct orçado + resumos enxutos atingiram 97% em 5.6K tokens!',
          hintFeedback: 'Escolha ReAct Orçado, Passos 4–8, Erro Estruturado e Resumo Enxuto.',
        },
      },
    },
  },
  'structured-outputs-tools': {
    title: 'Saídas Estruturadas & Function Calling',
    summary:
      'Veja um portão 3D FSM gramatical mascarar logits inválidos para -∞ antes da amostragem, garantindo 100% conformidade JSON Schema sem retries.',
    params: {
      decodingMode: {
        label: 'Motor de Decodificação',
        options: { 0: 'JSON por Prompt (74% Válido!)', 1: 'Retry Regex (2.3×)', 2: 'Mascaramento Logits FSM / CFG' },
      },
      schemaStrict: {
        label: 'Rigor do Esquema',
        options: { 0: 'Tipos Frouxos (Any/Livre)', 1: 'Enums Estritos + Obrigatórios' },
      },
      toolCount: { label: 'Ferramentas no Prompt' },
    },
    architecture: {
      title: 'Decodificação Restrita por FSM & Fronteira Determinística de Ferramentas',
      nodes: {
        schema: { label: 'Esquema Pydantic Estrito', role: 'Define enums, tipos e <= 12 ferramentas' },
        fsm: { label: 'FSM Gramatical Compilado', role: 'Mapeia estados JSON em máscaras de tokens' },
        mask: { label: 'Máscara Logit (-∞)', role: 'Bloqueia sintaxe ilegal antes do softmax' },
        pydantic: { label: 'Portão Tipado', role: 'Argumentos 100% parseáveis em 1 passada' },
        eval: { label: 'Ferramenta Determinística', role: '98% seleção · 0% erros de parse' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Pedir JSON no prompt quebra ~26% das chamadas. Decodificação restrita compila o JSON Schema em um FSM que mascara logits ilegais para -∞.',
        codeLines: [
          '# Saída Estruturada Restrita via Pydantic + JSON Schema Estrito',
          'class QueryArgs(BaseModel):',
          '    metric: Literal["visits", "errors", "p95_ms"]',
          '    days: int = Field(ge=1, le=90)',
          'resp = client.responses.parse(model="gemini-2.5", text_format=QueryArgs)',
          '# Mascaramento FSM garante 100% JSON válido em 1 passada!',
        ],
        challenge: {
          prompt:
            'Como a decodificação restrita (Outlines / XGrammar / esquemas estritos) garante 100% JSON válido?',
          choices: {
            logits_mask: 'Compila o JSON Schema em uma máquina de estados finitos que mascara para -∞ os logits de tokens inválidos antes da amostragem',
            retrain: 'Re-treina os pesos do LLM a cada chamada de API',
            regex_fix: 'Remove chaves quebradas com regex após o modelo terminar',
          },
          successFeedback: 'Exato! Mascarar antes do softmax garante gramática válida com apenas ~1.02× latência!',
          hintFeedback: 'Compare JSON por Prompt (74%) vs Retry Regex (2.3×) vs Mascaramento FSM (100%, 1.02×)!',
        },
      },
      intermediate: {
        summary:
          'JSON por prompt falha em 26% dos parses e gera retries caros! Ative Mascaramento FSM / CFG para 100% validade em 1 passada (<= 1.1×).',
        codeLines: [
          '# Trocar prompts frágeis de JSON por decodificação FSM',
          'logits = model.forward(input_ids)[:, -1, :]',
          'allowed_mask = fsm.allowed_token_mask(current_state)',
          'logits = logits.masked_fill(~allowed_mask, float("-inf"))',
          'next_tok = sample(F.softmax(logits, dim=-1))',
          '# 100% validade de parse · ~1.02x custo em 1 passada!',
        ],
        challenge: {
          prompt:
            'Elimine Erros de Parse JSON: Prompted JSON caiu para 74%! Alcance JSON Valid = 100% e Retry Cost <= 1.1×.',
          successFeedback: '100% JSON válido garantido! O mascaramento FSM eliminou falhas em uma passada.',
          hintFeedback: 'Mude o Motor de Decodificação para Mascaramento Logits FSM / CFG.',
        },
      },
      advanced: {
        summary:
          'Carregar 40 ferramentas frouxas gera confusão na escolha (58%) e 5.600 tokens de esquema! Ative FSM + Enums Estritos + Seleção Dinâmica (<= 12 ferramentas).',
        codeLines: [
          '# Staff Recuperação Dinâmica de Ferramentas + FSM Estrito',
          'scoped_tools = tool_retriever.top_k(user_query, k=8)  # Manter <= 12!',
          'grammar = compile_cfg(scoped_tools, strict=True, additionalProperties=False)',
          'call = decode_with_xgrammar(model, prompt, grammar)',
          'assert call.valid_json and len(scoped_tools) <= 12',
          '# 100% JSON Válido · 98% Seleção · 760 Tokens de Esquema!',
        ],
        challenge: {
          prompt:
            'Confiabilidade Staff Function Calling: Corrija 40 ferramentas frouxas + Prompt JSON para FSM GUARANTEED (100% Válido, Tool Acc >= 95%, Ferramentas <= 12)!',
          successFeedback: 'Fronteira determinística dominada! FSM + Enums Estritos + <= 12 ferramentas bateram 100% e 98%.',
          hintFeedback: 'Selecione Mascaramento FSM / CFG, Enums Estritos e reduza Ferramentas para <= 12.',
        },
      },
    },
  },
  'agent-memory-architectures': {
    title: 'Memória de Curto Prazo & Episódica',
    summary:
      'Equilibre três camadas 3D de memória — Trabalho compactado, Episódica vetorial com esquecimento e Perfil Semântico — em sessões de 100 turnos.',
    params: {
      workingMode: {
        label: 'Memória de Trabalho',
        options: { 0: 'Anexar Sempre (Estouro!)', 1: 'Resumo Contínuo + Compactação' },
      },
      episodicStore: {
        label: 'Memória Episódica Vetorial',
        options: { 0: 'Nenhuma (Amnésia!)', 1: 'Banco Vetorial + Decaimento' },
      },
      profileMemory: {
        label: 'Perfil Semântico',
        options: { 0: 'Nenhum', 1: 'KV Semântico Estruturado' },
      },
      turns: { label: 'Duração Sessão (Turnos)' },
    },
    architecture: {
      title: 'Memória Cognitiva em 3 Camadas: Trabalho, Episódica Vetorial & KV Semântico',
      nodes: {
        working: { label: 'Contexto Compactado', role: 'Resume turnos antigos em <= 22K tok' },
        episodic: { label: 'DB Episódica Vetorial', role: 'Pontua sim × exp(-λ·Δt) com recência' },
        semantic: { label: 'Perfil Semântico KV', role: 'Preferências e fatos duradouros' },
        router: { label: 'Montador de Memória', role: 'Injeta memórias de alto sinal sob demanda' },
        eval: { label: 'Portão 96% / 20K', role: 'Zero estouro de contexto em 100 turnos' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Agentes em produção separam 3 níveis: Trabalho compactado, Episódica vetorial (experiências passadas com decaimento) e Semântica (fatos duradouros).',
        codeLines: [
          '# Recuperação de Memória de Agente em 3 Camadas',
          'working = compact_history(messages, keep_last=8, max_tok=20_000)',
          'episodes = episodic_db.search(q_vec, score="cosine * exp(-0.05*days)")',
          'profile = semantic_kv.get(user_id)  # Preferências duradouras enxutas',
          'prompt = assemble_context(profile, episodes[:4], working)',
          '# Alto recall entre sessões sem jamais estourar o contexto!',
        ],
        challenge: {
          prompt:
            'Por que agentes em produção separam memória de Trabalho, Episódica e Semântica em vez de jogar todas as conversas passadas no prompt?',
          choices: {
            three_tiers: 'A de trabalho compacta o turno ativo, a episódica resgata experiências por similaridade/recência e a semântica guarda fatos duradouros',
            no_tokens: 'APIs de LLM rejeitam prompts com mais de 3 mensagens',
            random_drop: 'A memória episódica apaga preferências aleatoriamente a cada turno',
          },
          successFeedback: 'Exato! Separar camadas mantém prompts enxutos (~20K tok) com 96% de recall de longo prazo!',
          hintFeedback: 'Compare Anexar Sempre em 100 turnos (140K OVERFLOW!) com Compactação Contínua (20.5K tok)!',
        },
      },
      intermediate: {
        summary:
          'Anexar 80 turnos crus estoura o limite de 64K (112K tokens)! Ative Resumo Contínuo + Compactação para <= 32K sem estouro.',
        codeLines: [
          '# Curar Estouro de Contexto: Compactação Contínua',
          'if token_count(history) > 24_000:',
          '    summary = summarize_turns(history[:-10])',
          '    history = [{"role": "system", "content": summary}] + history[-10:]',
          '# Mantém 80+ turnos confortavelmente dentro de ~20K tokens!',
          'assert token_count(history) <= 32_000',
        ],
        challenge: {
          prompt:
            'Cure o Estouro: 80 turnos crus bateram 112K tokens! Mantenha Turnos >= 80 e alcance Working Tok <= 32K sem estouro.',
          successFeedback: 'Estouro curado! A compactação comprimiu 80 turnos para ~20K tokens.',
          hintFeedback: 'Mantenha Turnos >= 80 e mude Memória de Trabalho para Resumo Contínuo + Compactação.',
        },
      },
      advanced: {
        summary:
          'Um assistente de 100 turnos sofre estouro (140K) e amnésia (22%)! Ative as 3 camadas (Compactação + Episódica Vetorial + KV Semântico) para MEMORY OPTIMAL.',
        codeLines: [
          '# Motor Staff de Memória Multi-Sessão (100 Turnos)',
          'working = rolling_compact(turns_100)           # ~20.5K tok',
          'episodic = retrieve_with_forgetting_curve(q)   # +48% recall',
          'semantic = load_verified_user_profile(uid)     # +26% recall',
          'assert working.tokens <= 32_000 and cross_session_recall >= 0.90',
          '# 20.5K Working Tok · 96% Recall Multi-Sessão · 6% Ruído!',
        ],
        challenge: {
          prompt:
            'Arquitetura Staff 100 Turnos: Mantenha Turnos >= 100 e alcance MEMORY OPTIMAL (Working <= 32K, Cross-Session >= 90%)!',
          successFeedback: 'Memória em 3 camadas dominada! 100 turnos cabem em ~20.5K tokens com 96% de recall.',
          hintFeedback: 'Mantenha Turnos >= 100; ative Compactação, Banco Episódico Vetorial e KV Semântico.',
        },
      },
    },
  },
  'ast-policy-guardrails': {
    title: 'Guardrails de AST, Políticas & Permissões',
    summary:
      'Explore um escudo 3D Zero-Trust: troque regexes SQL vulneráveis por validação AST sqlglot, isole injeções de prompt e aplique menor privilégio.',
    params: {
      sqlGuard: {
        label: 'Validador SQL / Código',
        options: { 0: 'Lista Negra Regex (62% Bypass!)', 1: 'Lista Branca AST sqlglot' },
      },
      injectionFence: {
        label: 'Cerca Prompt-Injection',
        options: { 0: 'Concatenar Saída Crua', 1: 'Isolamento Dados / Instruções' },
      },
      permScope: {
        label: 'Escopo de Credenciais',
        options: { 0: 'Token Curinga Admin', 1: 'Menor Privilégio RO + HITL' },
      },
      costCapOn: {
        label: 'Teto de Custo / Recursos',
        options: { 0: 'Bytes / Chamadas Sem Teto', 1: 'Teto 50 MB + Rate Limit' },
      },
    },
    architecture: {
      title: 'Defesa Zero-Trust para Agentes: Isolamento, AST sqlglot, IAM RO & Teto Custo',
      nodes: {
        fence: { label: 'Cerca Dados/Instr.', role: 'Coloca saídas de ferramentas em quarentena' },
        ast: { label: 'Portão AST sqlglot', role: 'SELECT único, tabelas permitidas e LIMIT' },
        rbac: { label: 'IAM Menor Privilégio', role: 'Conta Somente-Leitura + HITL em escritas' },
        cap: { label: 'Teto 50 MB + Limite', role: 'Bloqueia scans completos e abuso DoW' },
        eval: { label: 'Portão Zero-Trust 100%', role: '0% bypass AST · Impacto contido' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Nunca confie em um LLM para policiar a si mesmo! Agentes seguros impõem barreiras determinísticas: parsing AST (sqlglot), isolamento de papéis e IAM Somente-Leitura.',
        codeLines: [
          '# Guardrail Determinístico AST sqlglot (BigQuery Somente-Leitura)',
          'import sqlglot; from sqlglot import exp',
          'tree = sqlglot.parse_one(sql, read="bigquery")',
          'assert isinstance(tree, exp.Select) and not tree.find(exp.DML, exp.DDL)',
          'tables = {t.sql("bigquery") for t in tree.find_all(exp.Table)}',
          'assert tables <= ALLOWED_TABLES  # 0% Bypass Regex!',
        ],
        challenge: {
          prompt:
            'Por que um agente Text-to-SQL deve validar consultas com um parser AST (como sqlglot) em vez de uma lista negra regex?',
          choices: {
            ast_parse: 'Listas negras regex são burladas via comentários SQL, aliases ou CTEs, enquanto um parser AST valida estruturalmente tipo de consulta e tabelas permitidas',
            faster_sql: 'Parsers AST criam índices B-Tree automaticamente no BigQuery',
            llm_immune: 'Listas negras regex impedem o LLM de escrever consultas SELECT',
          },
          successFeedback: 'Exato! Parsing AST estrutural + IAM Somente-Leitura entregam segurança determinística!',
          hintFeedback: 'Compare Lista Negra Regex (62% AST Bypass!) com Lista Branca AST sqlglot (0% Bypass)!',
        },
      },
      intermediate: {
        summary:
          'Uma lista negra regex permite 62% de bypasses SQL e um token Admin amplia qualquer falha! Ative AST sqlglot e Menor Privilégio RO.',
        codeLines: [
          '# Trocar Regex + Admin por Portão AST + SA Somente-Leitura',
          'validate_ast_select_only(sql, allowlist={"portfolio_analytics.clickstream"})',
          'assert has_partition_filter(sql, col="timestamp")',
          'job_cfg = bigquery.QueryJobConfig(maximum_bytes_billed=50_000_000)',
          '# Roda APENAS com roles/bigquery.dataViewer (não pode alterar dados!)',
          'rows = bq_client.query(sql, job_config=job_cfg).result()',
        ],
        challenge: {
          prompt:
            'Feche Bypass & Impacto Admin: Regex deixou 62%! Alcance AST Bypass = 0% e Blast Rad = CONTAINED.',
          successFeedback: 'Bypass fechado e impacto contido! AST sqlglot + IAM RO eliminaram risco de mutação.',
          hintFeedback: 'Selecione Lista Branca AST sqlglot e Menor Privilégio RO + HITL.',
        },
      },
      advanced: {
        summary:
          'Blindagem Zero-Trust completa exige todas as 4 camadas juntas: Isolamento de Dados, AST sqlglot, Menor Privilégio RO + HITL e Teto 50 MB + Rate Limit.',
        codeLines: [
          '# Stack Staff Zero-Trust de Execução de Agentes (100% Segurança)',
          'safe_obs = wrap_untrusted_data_fence(tool_output)  # Bloqueia inj.',
          'ast_checked = sqlglot_verify(query, read_only=True, limit=100)',
          'enforce_rate_limit(client_ip, "15/minute")',
          'result = execute_as_readonly_sa(ast_checked, max_bytes=50_000_000)',
          '# 0% Bypass AST · 2% Inj · CONTAINED · 100% Safety!',
        ],
        challenge: {
          prompt:
            'Blindagem Staff Zero-Trust: Ative as 4 camadas até ZERO-TRUST OPTIMAL (Safety Score = 100%, AST Bypass = 0%, Inj <= 5%)!',
          successFeedback: 'Zero-Trust atingido! Os 4 guardrails determinísticos alcançaram 100% segurança com 0% bypass AST.',
          hintFeedback: 'Ative AST sqlglot, Isolamento Dados/Instruções, Menor Privilégio RO + HITL e Teto 50 MB.',
        },
      },
    },
  },
  'planning-reflection': {
    title: 'Planejamento, Reflexão & Autocorreção',
    summary:
      'Percorra um DAG 3D Plan-and-Execute até um Oráculo Verificador externo: veja por que a autocrítica pura cai em bajulação e limite retries a 2–3.',
    params: {
      planArch: {
        label: 'Arquitetura de Planejamento',
        options: { 0: 'Guloso 1 Passada (54%)', 1: 'DAG Plan-and-Execute', 2: 'Plano + Reflexão Verificada' },
      },
      verifierType: {
        label: 'Oráculo de Feedback',
        options: { 0: 'Autocrítica LLM Pura (Viés!)', 1: 'Oráculo Externo Testes / Compilador' },
      },
      maxReflect: { label: 'Máx. Retries de Reflexão' },
    },
    architecture: {
      title: 'DAG Plan-and-Execute com Reflexão Guiada por Verificador Determinístico',
      nodes: {
        plan: { label: 'DAG de Tarefas', role: 'Divide a meta em marcos verificáveis' },
        exec: { label: 'Executor de Passos', role: 'Gera patch, SQL ou artefato candidato' },
        verify: { label: 'Oráculo de Testes', role: 'Testes unitários dão verdade real' },
        reflect: { label: 'Retry Limitado (<=3)', role: 'Corrige traceback sem espiral de custo' },
        eval: { label: 'Saída 95% Verificada', role: 'Alta resolução a <= 2.3× custo' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Tarefas complexas falham numa passada gulosa. Plan-and-Execute constrói um DAG e verificadores externos (testes, compilador) permitem autocorreção real.',
        codeLines: [
          '# Plan-and-Execute Guiado por Verificador com Teto (<= 3)',
          'plan = planner.decompose(goal)',
          'for attempt in range(max_reflect + 1):',
          '    patch = executor.run(plan, prev_errors=errors)',
          '    ok, errors = run_external_unit_tests(patch)  # Oráculo real!',
          '    if ok: return patch  # 95% resolução a ~2.25x custo!',
        ],
        challenge: {
          prompt:
            'Por que a reflexão guiada por um verificador externo (testes unitários, motor SQL, compilador) supera muito a autocrítica pura do LLM?',
          choices: {
            ext_oracle: 'Verificadores determinísticos externos fornecem sinais reais de erro, enquanto a autocrítica pura sofre viés bajulador e falsas edições',
            zero_tokens: 'Verificadores externos eliminam toda geração de tokens do LLM',
            more_loops: 'A autocrítica pura do LLM não consegue rodar mais de 1 turno',
          },
          successFeedback: 'Exato! Sem feedback externo real, LLMs frequentemente estragam soluções que já estavam certas!',
          hintFeedback: 'Alterne Oráculo entre Autocrítica LLM (SYCOPHANCY TRAP!) e Oráculo Externo Testes!',
        },
      },
      intermediate: {
        summary:
          'Guloso em 1 passada trava em 54%! Mude para Plano + Reflexão com Oráculo Externo de Testes para ultrapassar 85%.',
        codeLines: [
          '# Substituir 1 Passada Gulosa por Reflexão com Oráculo Externo',
          'subtasks = generate_dag_plan(task)',
          'candidate = execute_subtasks(subtasks)',
          'passed, trace = pytest_sandbox.verify(candidate)',
          'if not passed: candidate = repair_from_trace(candidate, trace)',
          '# Eleva a resolução complexa de 54% -> 95%!',
        ],
        challenge: {
          prompt:
            'Vença a Miopia Gulosa: 1 passada travou em 54%! Alcance Solve Rate >= 85% sem Sycophancy Trap.',
          successFeedback: 'Planejamento verificado ativo! Plan DAG + Oráculo Externo ultrapassaram 85%.',
          hintFeedback: 'Escolha Plano + Reflexão Verificada, Oráculo Externo Testes e Retries >= 1.',
        },
      },
      advanced: {
        summary:
          'Autocrítica LLM com 6 retries cai em Sycophancy Trap (60%) e Espiral de Custo (4.05×)! Mude para Oráculo Externo e limite retries em 2–3.',
        codeLines: [
          '# Staff Reflexão Verificada Limitada (Teto = 2–3 Retries)',
          'MAX_REFLECT = 2  # Ponto ótimo antes de retorno decrescente!',
          'for step in range(MAX_REFLECT + 1):',
          '    out = execute_plan(dag, feedback=oracle_trace)',
          '    ok, oracle_trace = external_oracle.check(out)',
          '    if ok: return out  # 95% sucesso · 2.25x custo · Zero espiral!',
        ],
        challenge: {
          prompt:
            'Ajuste Staff Reflexão: Cure Sycophancy Trap e Custo 4.05× para VERIFIED OPTIMAL (Solve >= 92%, Cost <= 2.8×, Cap 1–3)!',
          successFeedback: 'Reflexão verificada ótima! Oráculo externo + 2–3 retries bateram 95% abaixo de 2.7× custo.',
          hintFeedback: 'Mantenha Plano + Reflexão; escolha Oráculo Externo Testes e reduza Máx. Retries para 2 ou 3.',
        },
      },
    },
  },
  'multi-agent-orchestration': {
    title: 'Roteamento Multi-Agente & Handoffs',
    summary:
      'Compare uma teia de chat peer-to-peer sem fim com um Hub 3D Supervisor + Especialistas com contratos tipados e circuit breakers isolados.',
    params: {
      topology: {
        label: 'Topologia de Agentes',
        options: { 0: 'Agente Monolito Único', 1: 'Chat Pares Ilimitado (Loops!)', 2: 'Supervisor + Especialistas' },
      },
      handoffPayload: {
        label: 'Contexto de Handoff',
        options: { 0: 'Transcrição Crua Completa (Bloat!)', 1: 'Contrato de Estado Tipado' },
      },
      numAgents: { label: 'Especialistas Ativos' },
      circuitBreaker: {
        label: 'Contenção de Falhas',
        options: { 0: 'Desligada (Cascata!)', 1: 'Timeout + Breaker Fallback' },
      },
    },
    architecture: {
      title: 'Hub Multi-Agente Supervisor: Contratos Tipados & Contenção de Falhas',
      nodes: {
        route: { label: 'Roteador Supervisor', role: 'Dono determinístico do DAG e término' },
        handoff: { label: 'Contrato de Estado', role: 'Passa esquema mínimo, nunca logs crus' },
        fan: { label: '3–5 Especialistas', role: 'Agentes focados em SQL / RAG / Código / QA' },
        breaker: { label: 'Breaker Isolado', role: 'Timeout e fallback por especialista' },
        eval: { label: 'Enxame 97% Confiável', role: 'Zero ping-pong · <= 1.7× bloat contexto' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Sistemas multi-agente brilham quando um Supervisor roteia contratos tipados para 3–5 especialistas com breakers isolados — sem loops peer-to-peer.',
        codeLines: [
          '# Supervisor + Especialistas Focados com Handoffs Tipados',
          'state = WorkflowState(goal=user_goal, artifacts={})',
          'for step in supervisor.plan_route(state):',
          '    payload = step.build_scoped_input(state)  # Nunca logs crus!',
          '    res = run_with_breaker(step.agent, payload, timeout_s=15)',
          '    state.merge_verified(step.name, res)',
        ],
        challenge: {
          prompt:
            'Por que handoffs multi-agente devem passar um contrato de estado tipado e enxuto em vez de encaminhar toda a transcrição crua?',
          choices: {
            scoped_contract: 'Passar um contrato tipado mínimo evita inflação quadrática da transcrição e contaminação cruzada por injeções entre especialistas',
            no_strings: 'Agentes especialistas não conseguem ler strings de texto nos prompts',
            slower_net: 'Contratos JSON são sempre maiores do que transcrições completas',
          },
          successFeedback: 'Exato! Contratos enxutos mantêm o bloat perto de 1.5× e isolam cada especialista!',
          hintFeedback: 'Compare Transcrição Crua Completa (até 13×!) com Contrato Tipado (~1.6×)!',
        },
      },
      intermediate: {
        summary:
          'Chat entre pares sem breaker quica sem fim e derruba a confiabilidade abaixo de 40%! Troque para Supervisor + Especialistas com Circuit Breaker.',
        codeLines: [
          '# Substituir Chat Pares por Supervisor + Circuit Breakers',
          'supervisor = StateGraph(WorkflowState)',
          'supervisor.add_node("sql_agent", with_timeout(sql_agent, 12.0))',
          'supervisor.add_node("rag_agent", with_timeout(rag_agent, 12.0))',
          'supervisor.add_conditional_edges("router", route_next, max_hops=6)',
          '# Elimina ping-pong entre pares e isola falhas de especialistas!',
        ],
        challenge: {
          prompt:
            'Elimine Ping-Pong: Chat ilimitado ficou abaixo de 40%! Alcance Ping-Pong = Clean e Reliability >= 85%.',
          successFeedback: 'Enxame estabilizado! Supervisor + breakers eliminaram os loops alcançando >= 85%.',
          hintFeedback: 'Escolha Supervisor + Especialistas e ative Timeout + Breaker Fallback.',
        },
      },
      advanced: {
        summary:
          '9 agentes peer encaminhando transcrições sem breaker causam 13× bloat, ping-pong e falhas em cascata! Consolide em 3–5 especialistas Supervisor + Contratos + Breakers.',
        codeLines: [
          '# Arquitetura Staff Multi-Agente: 4 Especialistas, Estado Tipado, Breakers',
          'SPECIALISTS = ["retriever", "sql_analyst", "coder", "verifier"]',
          'assert 3 <= len(SPECIALISTS) <= 5  # Evita sobrecarga de roteamento!',
          'out = run_supervisor_dag(SPECIALISTS, typed_handoff=True, breaker=True)',
          'assert out.reliability >= 0.93 and out.context_bloat_x <= 2.0',
          '# 97% Confiabilidade · 1.6x Context Bloat · Zero Ping-Pong!',
        ],
        challenge: {
          prompt:
            'Arquitetura Staff Enxame: Corrija o caos de 9 agentes para SWARM OPTIMAL (3–5 Especialistas, Estado Tipado, Breaker ON, Reliability >= 93%, Bloat <= 2.0×)!',
          successFeedback: 'Enxame ótimo! 3–5 especialistas Supervisor + Estado Tipado + Breakers atingiram 97% com 1.6× bloat.',
          hintFeedback: 'Escolha Supervisor + Especialistas, Contrato Tipado, Breaker ON e 3–5 Especialistas Ativos.',
        },
      },
    },
  },
};
