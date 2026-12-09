export default {
  'react-loops': {
    title: 'Bucles ReAct de Razonamiento y Acción',
    summary:
      'Observa un anillo 3D Thought → Action → Observation: ve girar sin control los bucles sin límite ante errores y asegura presupuestos + observaciones recortadas.',
    params: {
      loopMode: {
        label: 'Política del Bucle',
        options: { 0: 'Zero-Shot (Sin Herramientas)', 1: 'ReAct Sin Límite (¡Infinito!)', 2: 'ReAct con Presupuesto + Stop' },
      },
      maxSteps: { label: 'Presupuesto Máx. Pasos' },
      toolErrorRetry: {
        label: 'Manejo de Errores',
        options: { 0: 'Reintento Ciego (¡Bucle!)', 1: 'Error Estructurado + Backoff' },
      },
      obsTruncate: {
        label: 'Carga de Observación',
        options: { 0: 'Volcado Crudo 40 KB', 1: 'Resumen Recortado por Esquema' },
      },
    },
    architecture: {
      title: 'Ciclo ReAct Acotado: Thought → Action → Observación Recortada → Stop Guard',
      nodes: {
        thought: { label: 'Pensamiento ReAct', role: 'Descompone la meta y elige herramienta' },
        act: { label: 'Llamada Acotada', role: 'Ejecuta API / SQL / búsqueda externa' },
        obs: { label: 'Observación Compacta', role: 'Evita explosión de tokens entre turnos' },
        guard: { label: 'Guardia Bucle/Error', role: 'Impone max_steps <= 8 y backoff' },
        eval: { label: 'Meta 97% Fundada', role: 'Termina en ~4 pasos / 5.6K tokens' },
      },
    },
    tiers: {
      basic: {
        summary:
          'ReAct intercala razonamiento (Thought) con llamadas a herramientas (Action) y resultados reales (Observation) para anclar cada paso en datos verificados.',
        codeLines: [
          '# Bucle Agente ReAct Acotado con Observaciones Recortadas',
          'for step in range(max_steps):  # Límite estricto <= 8',
          '    msg = llm.generate(history, tools=TOOL_SCHEMAS)',
          '    if not msg.tool_calls: return msg.final_answer',
          '    obs = safe_exec_and_trim(msg.tool_calls, max_chars=2000)',
          '    history.append({"role": "tool", "content": obs})',
        ],
        challenge: {
          prompt:
            '¿Por qué un bucle ReAct supera ampliamente al prompting zero-shot de una sola pasada en tareas operativas multipaso?',
          choices: {
            interleave: 'Intercalar Thought → Tool Call → Observation fundamenta cada siguiente paso en hechos externos vivos en vez de adivinar',
            skip_llm: 'Los bucles ReAct omiten por completo el LLM y codifican todas las ramas',
            infinite: 'Los bucles ReAct nunca necesitan condición de parada ni presupuesto de pasos',
          },
          successFeedback: '¡Exacto! Las observaciones de herramientas reales anclan cada salto de razonamiento!',
          hintFeedback: 'Compara Zero-Shot (42% éxito) con ReAct con Presupuesto (97% éxito)!',
        },
      },
      intermediate: {
        summary:
          'Zero-Shot se estanca en 42% sin herramientas vivas. Activa ReAct con manejo estructurado de errores para lograr >= 80% sin bucles infinitos.',
        codeLines: [
          '# Actualizar Zero-Shot a ReAct Estructurado con Errores Accionables',
          'def run_tool_safe(call):',
          '    try: return trim_json(registry[call.name](**call.args))',
          '    except ToolError as e:',
          '        return {"error": str(e), "hint": "Revisar esquema y reintentar una vez"}',
          '# ¡Eleva la precisión multipaso de 42% -> 90%+ limpiamente!',
        ],
        challenge: {
          prompt:
            'Activa Herramientas Vivas: Zero-Shot logró solo 42%. Usa ReAct + Errores Estructurados para Éxito >= 80% y Safe.',
          successFeedback: '¡Agente fundamentado activo! Herramientas + errores claros superaron el 80%.',
          hintFeedback: 'Elige ReAct con Presupuesto, Pasos >= 4 y Error Estructurado + Backoff.',
        },
      },
      advanced: {
        summary:
          'ReAct sin límite + reintentos ciegos + volcados de 40 KB gira 20 pasos y quema 136K tokens. Impón presupuesto <= 8, errores estructurados y resumen recortado.',
        codeLines: [
          '# Guardrails ReAct de Producción Staff: Budget <= 8, Obs <= 10K tok',
          'guard = LoopGuard(max_steps=6, max_identical_calls=1, max_tokens=10_000)',
          'while not guard.exceeded():',
          '    out = agent_step(state, trim_obs=True, structured_errors=True)',
          '    if out.done: return out.answer',
          '# ¡4 pasos · 5.6K tokens · 97% éxito · Cero riesgo infinito!',
        ],
        challenge: {
          prompt:
            'Defensa Staff Runaway: Cura el bucle de 20 pasos (136K tok) a REACT OPTIMAL (Budget <= 8, Tokens <= 10K, Éxito >= 92%)!',
          successFeedback: '¡Bucle descontrolado neutralizado! ReAct acotado + resúmenes recortados lograron 97% en 5.6K tokens!',
          hintFeedback: 'Elige ReAct con Presupuesto, Pasos 4–8, Error Estructurado y Resumen Recortado.',
        },
      },
    },
  },
  'structured-outputs-tools': {
    title: 'Salidas Estructuradas y Function Calling',
    summary:
      'Observa una compuerta 3D FSM gramatical enmascarar logits inválidos a -∞ antes del muestreo, garantizando 100% cumplimiento JSON Schema sin reintentos.',
    params: {
      decodingMode: {
        label: 'Motor de Decodificación',
        options: { 0: 'JSON por Prompt (¡74% Válido!)', 1: 'Reintento Regex (2.3×)', 2: 'Enmascarado FSM / CFG' },
      },
      schemaStrict: {
        label: 'Rigor del Esquema',
        options: { 0: 'Tipos Laxos (Any/Libre)', 1: 'Enums Estrictos + Requeridos' },
      },
      toolCount: { label: 'Herramientas en Prompt' },
    },
    architecture: {
      title: 'Decodificación Restringida por FSM y Frontera Determinista de Herramientas',
      nodes: {
        schema: { label: 'Esquema Pydantic Estricto', role: 'Define enums, tipos y <= 12 herramientas' },
        fsm: { label: 'FSM Gramatical Compilado', role: 'Asigna máscaras de tokens a cada estado' },
        mask: { label: 'Máscara Logit (-∞)', role: 'Bloquea tokens inválidos antes de softmax' },
        pydantic: { label: 'Compuerta Tipada', role: 'Argumentos 100% parseables en 1 pasada' },
        eval: { label: 'Herramienta Determinista', role: '98% precisión de selección · 0% fallos' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Pedir JSON por prompt falla en ~26% de las llamadas. La decodificación restringida compila tu JSON Schema en un FSM que enmascara logits ilegales a -∞.',
        codeLines: [
          '# Salida Estructurada Restringida con Pydantic + JSON Schema Estricto',
          'class QueryArgs(BaseModel):',
          '    metric: Literal["visits", "errors", "p95_ms"]',
          '    days: int = Field(ge=1, le=90)',
          'resp = client.responses.parse(model="gemini-2.5", text_format=QueryArgs)',
          '# ¡El enmascarado FSM garantiza 100% JSON válido en 1 pasada!',
        ],
        challenge: {
          prompt:
            '¿Cómo garantiza la decodificación restringida (Outlines / XGrammar / esquemas estrictos) 100% JSON válido?',
          choices: {
            logits_mask: 'Compila el JSON Schema en una máquina de estados finitos que enmascara a -∞ los logits de tokens inválidos antes de muestrear',
            retrain: 'Reentrena los pesos del LLM en cada petición a la API',
            regex_fix: 'Borra claves rotas con una expresión regular cuando termina el modelo',
          },
          successFeedback: '¡Exacto! Enmascarar antes de softmax garantiza gramática válida con solo ~1.02× latencia!',
          hintFeedback: 'Compara JSON por Prompt (74%) vs Reintento Regex (2.3×) vs Enmascarado FSM (100%, 1.02×)!',
        },
      },
      intermediate: {
        summary:
          'El JSON por prompt falla el 26% de veces y quema latencia en reintentos. Activa Enmascarado FSM / CFG para 100% validez en una pasada (<= 1.1×).',
        codeLines: [
          '# Reemplazar prompts frágiles de JSON por decodificación FSM',
          'logits = model.forward(input_ids)[:, -1, :]',
          'allowed_mask = fsm.allowed_token_mask(current_state)',
          'logits = logits.masked_fill(~allowed_mask, float("-inf"))',
          'next_tok = sample(F.softmax(logits, dim=-1))',
          '# ¡100% validez de parseo · ~1.02x sobrecoste en una pasada!',
        ],
        challenge: {
          prompt:
            'Elimina Fallos de Parseo JSON: Prompted JSON bajó a 74%. Logra JSON Valid = 100% y Retry Cost <= 1.1×.',
          successFeedback: '¡100% JSON válido garantizado! El enmascarado FSM eliminó fallos en una pasada.',
          hintFeedback: 'Cambia el Motor de Decodificación a Enmascarado FSM / CFG.',
        },
      },
      advanced: {
        summary:
          'Cargar 40 herramientas laxas en un prompt confunde la selección (58%) y consume 5,600 tokens. Activa FSM + Enums Estrictos + Recuperación Dinámica (<= 12 herramientas).',
        codeLines: [
          '# Staff Recuperación Dinámica de Herramientas + FSM Estricto',
          'scoped_tools = tool_retriever.top_k(user_query, k=8)  # ¡Mantener <= 12!',
          'grammar = compile_cfg(scoped_tools, strict=True, additionalProperties=False)',
          'call = decode_with_xgrammar(model, prompt, grammar)',
          'assert call.valid_json and len(scoped_tools) <= 12',
          '# ¡100% JSON Válido · 98% Selección · 760 Tokens de Esquema!',
        ],
        challenge: {
          prompt:
            'Fiabilidad Staff Function Calling: Corrige 40 herramientas laxas + Prompt JSON a FSM GUARANTEED (100% Válido, Tool Acc >= 95%, Herramientas <= 12)!',
          successFeedback: '¡Frontera determinista dominada! FSM + Enums Estrictos + <= 12 herramientas lograron 100% y 98%.',
          hintFeedback: 'Elige Enmascarado FSM / CFG, Enums Estrictos y reduce Herramientas a <= 12.',
        },
      },
    },
  },
  'agent-memory-architectures': {
    title: 'Memoria a Corto Plazo y Episódica',
    summary:
      'Equilibra tres niveles 3D de memoria — Contexto de Trabajo compactado, Recuerdo Episódico vectorial con olvido y Perfil Semántico — en sesiones de 100 turnos.',
    params: {
      workingMode: {
        label: 'Memoria de Trabajo',
        options: { 0: 'Añadir Siempre (¡Desborde!)', 1: 'Resumen Continuo + Compactación' },
      },
      episodicStore: {
        label: 'Memoria Episódica Vectorial',
        options: { 0: 'Ninguna (¡Amnesia!)', 1: 'Almacén Vectorial + Decaimiento' },
      },
      profileMemory: {
        label: 'Perfil Semántico Usuario',
        options: { 0: 'Ninguno', 1: 'KV Semántico Estructurado' },
      },
      turns: { label: 'Duración Sesión (Turnos)' },
    },
    architecture: {
      title: 'Memoria Cognitiva en 3 Capas: Trabajo, Episódica Vectorial y KV Semántico',
      nodes: {
        working: { label: 'Contexto Compactado', role: 'Resume turnos antiguos en <= 22K tokens' },
        episodic: { label: 'DB Episódica Vectorial', role: 'Puntúa sim × exp(-λ·Δt) con olvido' },
        semantic: { label: 'Perfil Semántico KV', role: 'Preferencias y hechos duraderos' },
        router: { label: 'Ensamblador Memoria', role: 'Inyecta recuerdos de alta señal al prompt' },
        eval: { label: 'Compuerta 96% / 20K', role: 'Cero desbordes a lo largo de 100 turnos' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Los agentes de producción dividen la memoria en 3 capas: Trabajo compactado, Episódica vectorial (experiencias pasadas con recencia) y Semántica (hechos duraderos).',
        codeLines: [
          '# Recuperación de Memoria de Agente en 3 Capas',
          'working = compact_history(messages, keep_last=8, max_tok=20_000)',
          'episodes = episodic_db.search(q_vec, score="cosine * exp(-0.05*days)")',
          'profile = semantic_kv.get(user_id)  # Preferencias duraderas compactas',
          'prompt = assemble_context(profile, episodes[:4], working)',
          '# ¡Alto recuerdo entre sesiones sin desbordar jamás el contexto!',
        ],
        challenge: {
          prompt:
            '¿Por qué los agentes en producción separan memoria de Trabajo, Episódica y Semántica en lugar de pegar todas las charlas pasadas en el prompt?',
          choices: {
            three_tiers: 'La de trabajo compacta el diálogo activo, la episódica recupera experiencias por similitud/recencia y la semántica guarda hechos duraderos',
            no_tokens: 'Las APIs de LLM rechazan prompts que tengan más de 3 mensajes',
            random_drop: 'La memoria episódica borra aleatoriamente preferencias en cada turno',
          },
          successFeedback: '¡Exacto! Separar capas mantiene prompts ágiles (~20K tok) con 96% de recuerdo a largo plazo!',
          hintFeedback: 'Compara Añadir Siempre en 100 turnos (¡140K OVERFLOW!) con Resumen + Compactación (20.5K tok)!',
        },
      },
      intermediate: {
        summary:
          'Acumular 80 turnos crudos desborda el límite de 64K (112K tokens). Activa Resumen Continuo + Compactación para bajar de 32K sin desborde.',
        codeLines: [
          '# Curar Desborde de Contexto: Compactación Continua',
          'if token_count(history) > 24_000:',
          '    summary = summarize_turns(history[:-10])',
          '    history = [{"role": "system", "content": summary}] + history[-10:]',
          '# ¡Mantiene sesiones de 80+ turnos dentro de ~20K tokens!',
          'assert token_count(history) <= 32_000',
        ],
        challenge: {
          prompt:
            'Cura el Desborde: 80 turnos crudos alcanzaron 112K tokens. Mantén Turnos >= 80 y logra Working Tok <= 32K sin desborde.',
          successFeedback: '¡Desborde curado! La compactación continua comprimió 80 turnos a ~20K tokens.',
          hintFeedback: 'Mantén Turnos >= 80 y cambia Memoria de Trabajo a Resumen Continuo + Compactación.',
        },
      },
      advanced: {
        summary:
          'Un asistente de 100 turnos sufre desborde (140K) y amnesia (22%). Activa las 3 capas (Compactación + Episódica Vectorial + KV Semántico) para MEMORY OPTIMAL.',
        codeLines: [
          '# Motor Staff de Memoria Multisesión (100 Turnos)',
          'working = rolling_compact(turns_100)           # ~20.5K tok',
          'episodic = retrieve_with_forgetting_curve(q)   # +48% recuerdo',
          'semantic = load_verified_user_profile(uid)     # +26% recuerdo',
          'assert working.tokens <= 32_000 and cross_session_recall >= 0.90',
          '# ¡20.5K Working Tok · 96% Recuerdo Multisesión · 6% Ruido!',
        ],
        challenge: {
          prompt:
            'Arquitectura Staff 100 Turnos: Mantén Turnos >= 100 y logra MEMORY OPTIMAL (Working <= 32K, Cross-Session >= 90%)!',
          successFeedback: '¡Memoria en 3 capas dominada! 100 turnos caben en ~20.5K tokens con 96% recuerdo multisesión.',
          hintFeedback: 'Mantén Turnos >= 100; activa Compactación, Almacén Episódico Vectorial y KV Semántico.',
        },
      },
    },
  },
  'ast-policy-guardrails': {
    title: 'Guardrails de AST, Políticas y Permisos',
    summary:
      'Inspecciona un escudo 3D Zero-Trust: sustituye regex SQL vulnerables por validación AST sqlglot, aísla inyecciones de prompt y aplica privilegio mínimo.',
    params: {
      sqlGuard: {
        label: 'Validador SQL / Código',
        options: { 0: 'Lista Negra Regex (¡62% Bypass!)', 1: 'Lista Blanca AST sqlglot' },
      },
      injectionFence: {
        label: 'Cerco Prompt-Injection',
        options: { 0: 'Concatenar Salida Cruda', 1: 'Aislamiento Datos / Instrucciones' },
      },
      permScope: {
        label: 'Alcance de Credenciales',
        options: { 0: 'Token Comodín Admin', 1: 'Mínimo Privilegio RO + HITL' },
      },
      costCapOn: {
        label: 'Tope de Coste / Recursos',
        options: { 0: 'Bytes / Llamadas Sin Tope', 1: 'Tope 50 MB + Rate Limit' },
      },
    },
    architecture: {
      title: 'Defensa Zero-Trust para Agentes: Aislamiento, AST sqlglot, IAM RO y Tope Coste',
      nodes: {
        fence: { label: 'Cerco Datos/Instr.', role: 'Aísla salidas no confiables de herramientas' },
        ast: { label: 'Compuerta AST sqlglot', role: 'Solo SELECT, tablas permitidas y LIMIT' },
        rbac: { label: 'IAM Privilegio Mínimo', role: 'Cuenta Solo-Lectura + HITL en escrituras' },
        cap: { label: 'Tope 50 MB + Límite', role: 'Bloquea escaneos masivos y abusos DoW' },
        eval: { label: 'Compuerta Zero-Trust', role: '0% bypass AST · Radio de impacto acotado' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Nunca confíes en que un LLM se vigile solo. Los agentes seguros imponen fronteras deterministas fuera del modelo: AST (sqlglot), aislamiento de roles e IAM Solo-Lectura.',
        codeLines: [
          '# Guardrail Determinista AST sqlglot (BigQuery Solo-Lectura)',
          'import sqlglot; from sqlglot import exp',
          'tree = sqlglot.parse_one(sql, read="bigquery")',
          'assert isinstance(tree, exp.Select) and not tree.find(exp.DML, exp.DDL)',
          'tables = {t.sql("bigquery") for t in tree.find_all(exp.Table)}',
          'assert tables <= ALLOWED_TABLES  # ¡0% Bypass Regex!',
        ],
        challenge: {
          prompt:
            '¿Por qué un agente Text-to-SQL debe validar consultas con un parser AST (como sqlglot) y no con una lista negra regex?',
          choices: {
            ast_parse: 'Las listas negras regex se evaden con comentarios SQL, alias o CTEs, mientras un parser AST impone tipo de sentencia y tablas permitidas estructuralmente',
            faster_sql: 'Los parsers AST crean índices B-Tree automáticamente en BigQuery',
            llm_immune: 'Las listas negras regex impiden que el LLM escriba consultas SELECT',
          },
          successFeedback: '¡Exacto! Parseo AST estructural + IAM Solo-Lectura brindan seguridad determinista!',
          hintFeedback: 'Compara Lista Negra Regex (62% AST Bypass!) con Lista Blanca AST sqlglot (0% Bypass)!',
        },
      },
      intermediate: {
        summary:
          'Una lista negra regex deja 62% de bypasses SQL y un token Admin dispara el radio de impacto. Activa AST sqlglot y Mínimo Privilegio RO.',
        codeLines: [
          '# Reemplazar Regex + Admin por Compuerta AST + SA Solo-Lectura',
          'validate_ast_select_only(sql, allowlist={"portfolio_analytics.clickstream"})',
          'assert has_partition_filter(sql, col="timestamp")',
          'job_cfg = bigquery.QueryJobConfig(maximum_bytes_billed=50_000_000)',
          '# Ejecuta SOLO con roles/bigquery.dataViewer (¡no puede mutar!)',
          'rows = bq_client.query(sql, job_config=job_cfg).result()',
        ],
        challenge: {
          prompt:
            'Sella Bypass y Radio Admin: Regex dejó 62% bypass. Logra AST Bypass = 0% y Blast Rad = CONTAINED.',
          successFeedback: '¡Bypass sellado e impacto contenido! AST sqlglot + IAM solo lectura cerraron riesgos.',
          hintFeedback: 'Selecciona Lista Blanca AST sqlglot y Mínimo Privilegio RO + HITL.',
        },
      },
      advanced: {
        summary:
          'El blindaje Zero-Trust exige las 4 capas a la vez: Aislamiento de Datos, AST sqlglot, Mínimo Privilegio RO + HITL y Tope 50 MB + Rate Limit.',
        codeLines: [
          '# Stack Staff Zero-Trust de Ejecución de Agentes (100% Seguridad)',
          'safe_obs = wrap_untrusted_data_fence(tool_output)  # Bloquea inyección',
          'ast_checked = sqlglot_verify(query, read_only=True, limit=100)',
          'enforce_rate_limit(client_ip, "15/minute")',
          'result = execute_as_readonly_sa(ast_checked, max_bytes=50_000_000)',
          '# ¡0% Bypass AST · 2% Inyección · Impacto CONTAINED · 100% Safety!',
        ],
        challenge: {
          prompt:
            'Blindaje Staff Zero-Trust: Activa las 4 capas de defensa hasta ZERO-TRUST OPTIMAL (Safety Score = 100%, AST Bypass = 0%, Inj <= 5%)!',
          successFeedback: '¡Zero-Trust alcanzado! Las 4 capas deterministas lograron 100% seguridad con 0% bypass AST.',
          hintFeedback: 'Activa AST sqlglot, Aislamiento Datos/Instrucciones, Mínimo Privilegio RO + HITL y Tope 50 MB.',
        },
      },
    },
  },
  'planning-reflection': {
    title: 'Planificación, Reflexión y Autocorrección',
    summary:
      'Traza un DAG 3D Plan-and-Execute hacia un Oráculo Verificador externo: ve por qué la autocrítica pura cae en adulación y limita los reintentos a 2–3.',
    params: {
      planArch: {
        label: 'Arquitectura de Planificación',
        options: { 0: 'Codicioso 1 Pasada (54%)', 1: 'DAG Plan-and-Execute', 2: 'Plan + Reflexión Verificada' },
      },
      verifierType: {
        label: 'Oráculo de Feedback',
        options: { 0: 'Solo Autocrítica LLM (¡Sesgo!)', 1: 'Oráculo Externo Tests / Compilador' },
      },
      maxReflect: { label: 'Máx. Reintentos Reflexión' },
    },
    architecture: {
      title: 'DAG Plan-and-Execute con Reflexión Guiada por Verificador Determinista',
      nodes: {
        plan: { label: 'DAG de Planificación', role: 'Divide la meta en hitos verificables' },
        exec: { label: 'Ejecutor de Pasos', role: 'Genera parche, consulta o artefacto' },
        verify: { label: 'Oráculo de Tests', role: 'Pruebas unitarias dan verdad real' },
        reflect: { label: 'Reintento Acotado (<=3)', role: 'Corrige tracebacks sin espiral de coste' },
        eval: { label: 'Salida 95% Verificada', role: 'Alta resolución a <= 2.3× coste' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Las tareas complejas fallan en una pasada codiciosa. Plan-and-Execute crea un DAG y los verificadores externos (tests, compiladores) permiten autocorrección real.',
        codeLines: [
          '# Plan-and-Execute Guiado por Verificador con Límite (<= 3)',
          'plan = planner.decompose(goal)',
          'for attempt in range(max_reflect + 1):',
          '    patch = executor.run(plan, prev_errors=errors)',
          '    ok, errors = run_external_unit_tests(patch)  # ¡Oráculo real!',
          '    if ok: return patch  # ¡95% resolución a ~2.25x coste!',
        ],
        challenge: {
          prompt:
            '¿Por qué la reflexión respaldada por un verificador externo (pruebas unitarias, motor SQL, compilador) supera ampliamente a la autocrítica pura del LLM?',
          choices: {
            ext_oracle: 'Los verificadores deterministas externos entregan errores reales de verdad base, mientras la autocrítica pura sufre sesgo adulador y falsas ediciones',
            zero_tokens: 'Los verificadores externos eliminan toda generación de tokens LLM',
            more_loops: 'La autocrítica pura del LLM no puede ejecutarse más de 1 turno',
          },
          successFeedback: '¡Exacto! Sin feedback externo real, los LLMs suelen arruinar soluciones que ya eran correctas!',
          hintFeedback: 'Alterna Oráculo entre Autocrítica LLM (SYCOPHANCY TRAP!) y Oráculo Externo Tests!',
        },
      },
      intermediate: {
        summary:
          'Codicioso de una pasada se estanca en 54%. Cambia a Plan + Reflexión con Oráculo Externo de Tests para superar 85%.',
        codeLines: [
          '# Reemplazar 1 Pasada Codiciosa por Reflexión con Oráculo Externo',
          'subtasks = generate_dag_plan(task)',
          'candidate = execute_subtasks(subtasks)',
          'passed, trace = pytest_sandbox.verify(candidate)',
          'if not passed: candidate = repair_from_trace(candidate, trace)',
          '# ¡Eleva la tasa de resolución compleja de 54% -> 95%!',
        ],
        challenge: {
          prompt:
            'Supera la Miopía Codiciosa: 1 pasada quedó en 54%. Logra Solve Rate >= 85% sin Sycophancy Trap.',
          successFeedback: '¡Planificación verificada activa! Plan DAG + Oráculo Externo superaron 85%.',
          hintFeedback: 'Elige Plan + Reflexión Verificada, Oráculo Externo Tests y Reintentos >= 1.',
        },
      },
      advanced: {
        summary:
          'Autocrítica LLM con 6 reintentos cae en Sycophancy Trap (60%) y Espiral de Coste (4.05×). Cambia a Oráculo Externo y limita reintentos a 2–3.',
        codeLines: [
          '# Staff Reflexión Verificada Acotada (Tope = 2–3 Reintentos)',
          'MAX_REFLECT = 2  # ¡Punto óptimo antes de rendimientos decrecientes!',
          'for step in range(MAX_REFLECT + 1):',
          '    out = execute_plan(dag, feedback=oracle_trace)',
          '    ok, oracle_trace = external_oracle.check(out)',
          '    if ok: return out  # ¡95% éxito · 2.25x coste · Cero espiral!',
        ],
        challenge: {
          prompt:
            'Ajuste Staff Reflexión: Cura Sycophancy Trap y Coste 4.05× a VERIFIED OPTIMAL (Solve >= 92%, Cost <= 2.8×, Cap 1–3)!',
          successFeedback: '¡Reflexión verificada óptima! Oráculo externo + 2–3 reintentos lograron 95% bajo 2.7× coste.',
          hintFeedback: 'Mantén Plan + Reflexión; elige Oráculo Externo Tests y baja Máx. Reintentos a 2 o 3.',
        },
      },
    },
  },
  'multi-agent-orchestration': {
    title: 'Enrutamiento Multi-Agente y Handoffs',
    summary:
      'Contrasta una red caótica de chat entre pares con un Hub 3D Supervisor + Especialistas con contratos tipados de estado y circuit breakers aislados.',
    params: {
      topology: {
        label: 'Topología de Agentes',
        options: { 0: 'Agente Monolito Único', 1: 'Chat Pares Sin Límite (¡Loops!)', 2: 'Supervisor + Especialistas' },
      },
      handoffPayload: {
        label: 'Contexto de Traspaso',
        options: { 0: 'Transcripción Completa (¡Bloat!)', 1: 'Contrato Tipado Acotado' },
      },
      numAgents: { label: 'Especialistas Activos' },
      circuitBreaker: {
        label: 'Contención de Fallos',
        options: { 0: 'Desactivada (¡Cascada!)', 1: 'Timeout + Breaker Fallback' },
      },
    },
    architecture: {
      title: 'Hub Multi-Agente Supervisor: Contratos Tipados y Contención de Fallos',
      nodes: {
        route: { label: 'Router Supervisor', role: 'Dueño determinista del DAG y terminación' },
        handoff: { label: 'Contrato de Estado', role: 'Pasa esquema mínimo, nunca logs crudos' },
        fan: { label: '3–5 Especialistas', role: 'Agentes enfocados en SQL / RAG / Código / QA' },
        breaker: { label: 'Breaker Aislado', role: 'Timeout y fallback por especialista' },
        eval: { label: 'Enjambre 97% Fiable', role: 'Cero ping-pong · <= 1.7× bloat contexto' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Los sistemas multi-agente brillan cuando un Supervisor enruta contratos tipados a 3–5 especialistas con breakers aislados, evitando bucles de chat entre pares.',
        codeLines: [
          '# Supervisor + Especialistas Acotados con Handoffs Tipados',
          'state = WorkflowState(goal=user_goal, artifacts={})',
          'for step in supervisor.plan_route(state):',
          '    payload = step.build_scoped_input(state)  # ¡Nunca logs crudos!',
          '    res = run_with_breaker(step.agent, payload, timeout_s=15)',
          '    state.merge_verified(step.name, res)',
        ],
        challenge: {
          prompt:
            '¿Por qué los traspasos multi-agente deben enviar un contrato de estado tipado y acotado en vez de toda la transcripción cruda?',
          choices: {
            scoped_contract: 'Pasar un contrato tipado mínimo evita el crecimiento cuadrático del historial y la contaminación cruzada por inyecciones entre especialistas',
            no_strings: 'Los agentes especialistas no pueden leer cadenas de texto en sus prompts',
            slower_net: 'Los contratos JSON siempre pesan más que las transcripciones completas',
          },
          successFeedback: '¡Exacto! Los contratos acotados mantienen el bloat cerca de 1.5× y aíslan cada especialista!',
          hintFeedback: 'Compara Transcripción Completa (¡hasta 13×!) con Contrato Tipado Acotado (~1.6×)!',
        },
      },
      intermediate: {
        summary:
          'El chat entre pares sin breaker rebota infinitamente y hunde la fiabilidad bajo 40%. Cambia a Supervisor + Especialistas con Circuit Breaker.',
        codeLines: [
          '# Reemplazar Chat entre Pares por Supervisor + Circuit Breakers',
          'supervisor = StateGraph(WorkflowState)',
          'supervisor.add_node("sql_agent", with_timeout(sql_agent, 12.0))',
          'supervisor.add_node("rag_agent", with_timeout(rag_agent, 12.0))',
          'supervisor.add_conditional_edges("router", route_next, max_hops=6)',
          '# ¡Elimina ping-pong entre pares y aísla fallos de especialistas!',
        ],
        challenge: {
          prompt:
            'Elimina Ping-Pong: Chat sin límite bajó de 40% fiabilidad. Logra Ping-Pong = Clean y Reliability >= 85%.',
          successFeedback: '¡Enjambre estabilizado! Supervisor + breakers eliminaron los bucles logrando >= 85%.',
          hintFeedback: 'Elige Supervisor + Especialistas y activa Timeout + Breaker Fallback.',
        },
      },
      advanced: {
        summary:
          'Un enjambre de 9 pares reenviando transcripciones sin breaker sufre 13× bloat, ping-pong y fallos en cascada. Consolida a 3–5 especialistas Supervisor + Contratos + Breakers.',
        codeLines: [
          '# Arquitectura Staff Multi-Agente: 4 Especialistas, Estado Tipado, Breakers',
          'SPECIALISTS = ["retriever", "sql_analyst", "coder", "verifier"]',
          'assert 3 <= len(SPECIALISTS) <= 5  # ¡Evita sobrecarga de enrutamiento!',
          'out = run_supervisor_dag(SPECIALISTS, typed_handoff=True, breaker=True)',
          'assert out.reliability >= 0.93 and out.context_bloat_x <= 2.0',
          '# ¡97% Fiabilidad · 1.6x Context Bloat · Cero Ping-Pong!',
        ],
        challenge: {
          prompt:
            'Arquitectura Staff Enjambre: Corrige el caos de 9 agentes a SWARM OPTIMAL (3–5 Especialistas, Estado Tipado, Breaker ON, Reliability >= 93%, Bloat <= 2.0×)!',
          successFeedback: '¡Enjambre óptimo! 3–5 especialistas Supervisor + Estado Tipado + Breakers lograron 97% con 1.6× bloat.',
          hintFeedback: 'Elige Supervisor + Especialistas, Contrato Tipado, Breaker ON y 3–5 Especialistas Activos.',
        },
      },
    },
  },
};
