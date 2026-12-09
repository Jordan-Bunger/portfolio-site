export default {
  'react-loops': {
    title: 'ReAct-Reasoning- & Aktionsschleifen',
    summary:
      'Beobachte einen 3D Thought → Action → Observation Ring: sieh unbegrenzte Schleifen bei Tool-Fehlern durchdrehen und sichere Schrittbudgets + gekürzte Beobachtungen.',
    params: {
      loopMode: {
        label: 'Agent-Schleifenpolitik',
        options: { 0: 'Zero-Shot (Keine Tools)', 1: 'Unbegrenztes ReAct (Endlos!)', 2: 'Budgetiertes ReAct + Stop-Guard' },
      },
      maxSteps: { label: 'Max. Schrittbudget' },
      toolErrorRetry: {
        label: 'Tool-Fehlerbehandlung',
        options: { 0: 'Blindes Wiederholen (Spin!)', 1: 'Strukturierter Fehler + Backoff' },
      },
      obsTruncate: {
        label: 'Beobachtungs-Payload',
        options: { 0: 'Roher 40-KB-Tool-Dump', 1: 'Schema-gekürzte Zusammenfassung' },
      },
    },
    architecture: {
      title: 'Budgetierter ReAct-Zyklus: Thought → Action → Gekürzte Observation → Stop-Guard',
      nodes: {
        thought: { label: 'Reasoning-Thought', role: 'Zerlegt das Ziel & wählt das nächste Tool' },
        act: { label: 'Begrenzter Tool-Call', role: 'Führt API / SQL / Suche deterministisch aus' },
        obs: { label: 'Gekürzte Observation', role: 'Begrenzt Payload gegen Token-Bloat' },
        guard: { label: 'Loop- & Fehler-Guard', role: 'Erzwingt max_steps <= 8 & Backoff' },
        eval: { label: '97 % Fundiertes Ziel', role: 'Terminiert sauber in ~4 Schritten / 5.6K Tok' },
      },
    },
    tiers: {
      basic: {
        summary:
          'ReAct verwebt explizites Denken (Thought) mit Tool-Aufrufen (Action) und Live-Ergebnissen (Observation), sodass jeder Schritt auf echten Daten fußt.',
        codeLines: [
          '# Budgetierte ReAct-Agent-Schleife mit gekürzten Beobachtungen',
          'for step in range(max_steps):  # Hartes Limit <= 8',
          '    msg = llm.generate(history, tools=TOOL_SCHEMAS)',
          '    if not msg.tool_calls: return msg.final_answer',
          '    obs = safe_exec_and_trim(msg.tool_calls, max_chars=2000)',
          '    history.append({"role": "tool", "content": obs})',
        ],
        challenge: {
          prompt:
            'Warum schlägt eine ReAct-Schleife Single-Pass Zero-Shot-Prompting bei mehrstufigen operativen Aufgaben deutlich?',
          choices: {
            interleave: 'Das Verweben von Thought → Tool Call → Observation verankert jeden Denkschritt in echten Live-Fakten statt parametrischem Raten',
            skip_llm: 'ReAct-Schleifen umgehen das LLM vollständig und codieren jede Verzweigung hart',
            infinite: 'ReAct-Schleifen benötigen niemals eine Abbruchbedingung oder ein Schrittbudget',
          },
          successFeedback: 'Volltreffer! Live-Tool-Beobachtungen erden jeden einzelnen Reasoning-Schritt in verifizierter Realität!',
          hintFeedback: 'Vergleiche Zero-Shot (42 % Erfolg) mit Budgetiertem ReAct (97 % Erfolg)!',
        },
      },
      intermediate: {
        summary:
          'Zero-Shot stagniert ohne Live-Tools bei 42 %! Aktiviere ReAct mit strukturierter Fehlerbehandlung für >= 80 % Erfolg ohne Spin-Loop.',
        codeLines: [
          '# Zero-Shot auf strukturiertes ReAct mit klaren Fehlermeldungen heben',
          'def run_tool_safe(call):',
          '    try: return trim_json(registry[call.name](**call.args))',
          '    except ToolError as e:',
          '        return {"error": str(e), "hint": "Schema prüfen & einmal wiederholen"}',
          '# Hebt mehrstufige Aufgabengüte sauber von 42 % -> 90 %+!',
        ],
        challenge: {
          prompt:
            'Live-Tools aktivieren: Zero-Shot erreichte nur 42 %! Nutze ReAct + Strukturierte Fehler für Erfolg >= 80 % und Safe (kein Spin).',
          successFeedback: 'Fundierter Agent aktiv! Tool-Aufrufe + klare Fehler hoben den Erfolg über 80 %.',
          hintFeedback: 'Wähle Budgetiertes ReAct, Max. Schritte >= 4 und Strukturierter Fehler + Backoff.',
        },
      },
      advanced: {
        summary:
          'Unbegrenztes ReAct + blinde Retries + 40-KB-Dumps drehen 20 Runden und verbrennen 136K Tokens! Begrenze auf <= 8 Schritte, strukturierte Fehler und gekürzte Beobachtungen.',
        codeLines: [
          '# Staff Produktiv-ReAct-Guardrails: Budget <= 8, Obs <= 10K Tok',
          'guard = LoopGuard(max_steps=6, max_identical_calls=1, max_tokens=10_000)',
          'while not guard.exceeded():',
          '    out = agent_step(state, trim_obs=True, structured_errors=True)',
          '    if out.done: return out.answer',
          '# 4 Schritte · 5.6K Tokens · 97 % Erfolg · Kein Durchdrehen!',
        ],
        challenge: {
          prompt:
            'Staff Runaway-Abwehr: Heile die 20-Schritt-Spin-Schleife (136K Tok) auf REACT OPTIMAL (Budget <= 8, Tokens <= 10K, Erfolg >= 92 %)!',
          successFeedback: 'Runaway-Loop neutralisiert! Budgetiertes ReAct + gekürzte Beobachtungen erreichten 97 % in 5.6K Tokens!',
          hintFeedback: 'Wähle Budgetiertes ReAct, Max. Schritte 4–8, Strukturierter Fehler und Schema-gekürzte Zusammenfassung.',
        },
      },
    },
  },
  'structured-outputs-tools': {
    title: 'Strukturierte Ausgaben & Function Calling',
    summary:
      'Sieh ein 3D-Grammatik-FSM-Gate ungültige Vokabular-Logits vor dem Sampling auf -∞ maskieren und 100 % JSON-Schema-Treue ohne Retry-Schleifen garantieren.',
    params: {
      decodingMode: {
        label: 'Decoding-Engine',
        options: { 0: 'Prompt-JSON (74 % Gültig!)', 1: 'Post-Hoc Regex-Retry (2.3×)', 2: 'FSM / CFG Logits-Masking' },
      },
      schemaStrict: {
        label: 'Schema-Strenge',
        options: { 0: 'Lockere Typen (Any/Freiform)', 1: 'Strikte Enums + Pflichtfelder' },
      },
      toolCount: { label: 'Geladene Tools im Prompt' },
    },
    architecture: {
      title: 'Constrained Decoding FSM-Logits-Masking & Deterministische Tool-Grenze',
      nodes: {
        schema: { label: 'Striktes Pydantic-Schema', role: 'Definiert Enums, Typen & <= 12 Tools' },
        fsm: { label: 'Kompiliertes Grammatik-FSM', role: 'Ordnet JSON-Zustände Token-Bitmasken zu' },
        mask: { label: 'Logit-Maske (-∞)', role: 'Blockiert ungültige Syntax vor Softmax' },
        pydantic: { label: 'Typisiertes Gate', role: '100 % parsbare Argumente in 1 Pass' },
        eval: { label: 'Deterministisches Tool', role: '98 % Tool-Wahl · 0 % Parse-Abstürze' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Ein LLM per Prompt um JSON zu bitten bricht ~26 % der Aufrufe. Constrained Decoding kompiliert das JSON-Schema in ein FSM, das ungültige Logits auf -∞ maskiert.',
        codeLines: [
          '# Constrained Structured Output per Pydantic + Striktes JSON-Schema',
          'class QueryArgs(BaseModel):',
          '    metric: Literal["visits", "errors", "p95_ms"]',
          '    days: int = Field(ge=1, le=90)',
          'resp = client.responses.parse(model="gemini-2.5", text_format=QueryArgs)',
          '# FSM-Logits-Masking garantiert 100 % gültiges JSON in 1 Pass!',
        ],
        challenge: {
          prompt:
            'Wie garantiert Structured-Output Constrained Decoding (Outlines / XGrammar / strikte Tool-Schemas) 100 % gültiges JSON?',
          choices: {
            logits_mask: 'Es kompiliert das JSON-Schema in einen endlichen Automaten, der ungültige Folgetoken-Logits vor dem Sampling auf -∞ setzt',
            retrain: 'Es trainiert die LLM-Gewichte bei jeder API-Anfrage neu',
            regex_fix: 'Es löscht kaputte Schlüssel nachträglich per Regex',
          },
          successFeedback: 'Volltreffer! Maskierung vor Softmax erzwingt Grammatiktreue bei ~1.02× Latenz!',
          hintFeedback: 'Vergleiche Prompt-JSON (74 %) vs Regex-Retry (2.3×) vs FSM / CFG Logits-Masking (100 %, 1.02×)!',
        },
      },
      intermediate: {
        summary:
          'Prompt-JSON scheitert bei 26 % der Parses und kostet teure Retries! Aktiviere FSM / CFG Logits-Masking für 100 % Gültigkeit in einem Pass (<= 1.1×).',
        codeLines: [
          '# Fragile JSON-Prompts durch FSM-Constrained-Decoding ersetzen',
          'logits = model.forward(input_ids)[:, -1, :]',
          'allowed_mask = fsm.allowed_token_mask(current_state)',
          'logits = logits.masked_fill(~allowed_mask, float("-inf"))',
          'next_tok = sample(F.softmax(logits, dim=-1))',
          '# 100 % Parse-Gültigkeit · ~1.02x Einmal-Overhead!',
        ],
        challenge: {
          prompt:
            'JSON-Parse-Abstürze eliminieren: Prompt-JSON fiel auf 74 %! Erreiche JSON Valid = 100 % und Retry Cost <= 1.1×.',
          successFeedback: '100 % gültiges JSON garantiert! FSM-Masking beseitigte Parse-Fehler in einem Pass.',
          hintFeedback: 'Wechsle die Decoding-Engine auf FSM / CFG Logits-Masking.',
        },
      },
      advanced: {
        summary:
          '40 lockere Tools im Prompt sorgen für Tool-Verwirrung (58 %) und 5.600 Schema-Tokens! Kombiniere FSM-Masking + Strikte Enums + <= 12 dynamisch gewählte Tools.',
        codeLines: [
          '# Staff Dynamisches Tool-Retrieval + Striktes FSM-Decoding',
          'scoped_tools = tool_retriever.top_k(user_query, k=8)  # <= 12 halten!',
          'grammar = compile_cfg(scoped_tools, strict=True, additionalProperties=False)',
          'call = decode_with_xgrammar(model, prompt, grammar)',
          'assert call.valid_json and len(scoped_tools) <= 12',
          '# 100 % JSON Valid · 98 % Tool-Wahl · 760 Schema-Tokens!',
        ],
        challenge: {
          prompt:
            'Staff Tool-Calling-Zuverlässigkeit: Korrigiere 40 lockere Tools + Prompt-JSON auf FSM GUARANTEED (100 % Valid, Tool Acc >= 95 %, Tools <= 12)!',
          successFeedback: 'Deterministische Tool-Grenze gemeistert! FSM + Strikte Enums + <= 12 Tools trafen 100 % & 98 %!',
          hintFeedback: 'Wähle FSM / CFG Logits-Masking, Strikte Enums und senke Geladene Tools auf <= 12.',
        },
      },
    },
  },
  'agent-memory-architectures': {
    title: 'Kurzzeit- & Episodischer Speicher',
    summary:
      'Balanciere drei 3D-Speicherebenen — kompaktierten Arbeitskontext, vektorbasierten episodischen Abruf mit Vergessenskurven und semantische Nutzerprofile — über 100 Züge.',
    params: {
      workingMode: {
        label: 'Arbeitsspeicher-Politik',
        options: { 0: 'Endlos Anhängen (Überlauf!)', 1: 'Rollierende Kompaktierung' },
      },
      episodicStore: {
        label: 'Episodischer Vektorspeicher',
        options: { 0: 'Keiner (Sitzungs-Amnesie!)', 1: 'Vektorspeicher + Zeitverfall' },
      },
      profileMemory: {
        label: 'Semantisches Nutzerprofil',
        options: { 0: 'Keines', 1: 'Strukturiertes Semantik-KV' },
      },
      turns: { label: 'Sitzungslänge (Züge)' },
    },
    architecture: {
      title: 'Dreistufiger Kognitiver Agentenspeicher: Arbeits-, Episoden- & Semantikspeicher',
      nodes: {
        working: { label: 'Kompaktierter Kontext', role: 'Fasst alte Züge in <= 22K Tokens zusammen' },
        episodic: { label: 'Episodische Vektor-DB', role: 'Bewertet sim × exp(-λ·Δt) Vergessenskurve' },
        semantic: { label: 'Semantik-Profil-KV', role: 'Dauerhafte Präferenzen & Fakten' },
        router: { label: 'Memory-Assembler', role: 'Lädt hochrelevante Erinnerungen bedarfsweise' },
        eval: { label: '96 % Recall / 20K Gate', role: 'Kein Kontextüberlauf über 100 Züge' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Produktive Agenten trennen 3 Ebenen: kompaktierten Arbeitsspeicher (aktives Fenster), episodischen Vektorspeicher (frühere Verläufe) und semantisches Profil (stabile Fakten).',
        codeLines: [
          '# Dreistufiger Agentenspeicher (Working + Episodic + Semantic)',
          'working = compact_history(messages, keep_last=8, max_tok=20_000)',
          'episodes = episodic_db.search(q_vec, score="cosine * exp(-0.05*days)")',
          'profile = semantic_kv.get(user_id)  # Kompakte dauerhafte Fakten',
          'prompt = assemble_context(profile, episodes[:4], working)',
          '# Hoher Sitzungs-Recall ohne jemals den Kontext zu sprengen!',
        ],
        challenge: {
          prompt:
            'Warum trennen produktive KI-Agenten Arbeits-, episodischen und semantischen Speicher statt jede frühere Konversation in den Prompt zu stopfen?',
          choices: {
            three_tiers: 'Arbeitsspeicher kompaktiert den aktiven Dialog, episodischer Vektorspeicher ruft Erfahrungen nach Ähnlichkeit/Aktualität ab und semantischer Speicher hält dauerhafte Fakten',
            no_tokens: 'LLM-APIs lehnen Prompts mit mehr als 3 Nachrichten ab',
            random_drop: 'Episodischer Speicher löscht Nutzerpräferenzen zufällig in jedem Zug',
          },
          successFeedback: 'Genau! Schichtung hält aktive Prompts schlank (~20K Tok) bei 96 % Langzeit-Recall!',
          hintFeedback: 'Vergleiche Endlos Anhängen bei 100 Zügen (140K OVERFLOW!) mit Rollierender Kompaktierung (20.5K Tok)!',
        },
      },
      intermediate: {
        summary:
          '80 rohe Züge sprengen das 64K-Kontextlimit (112K Tokens)! Aktiviere Rollierende Kompaktierung für <= 32K Tokens ohne Überlauf.',
        codeLines: [
          '# Kontext-Überlauf heilen: Rollierende Zusammenfassung',
          'if token_count(history) > 24_000:',
          '    summary = summarize_turns(history[:-10])',
          '    history = [{"role": "system", "content": summary}] + history[-10:]',
          '# Hält 80+ Züge sauber innerhalb ~20K Tokens!',
          'assert token_count(history) <= 32_000',
        ],
        challenge: {
          prompt:
            'Kontext-Überlauf heilen: 80 rohe Züge erreichten 112K Tokens! Behalte Züge >= 80 und erreiche Working Tok <= 32K ohne Überlauf.',
          successFeedback: 'Überlauf geheilt! Rollierende Kompaktierung drückte 80 Züge sauber auf ~20K Tokens.',
          hintFeedback: 'Behalte Züge >= 80 und stelle Arbeitsspeicher-Politik auf Rollierende Kompaktierung.',
        },
      },
      advanced: {
        summary:
          'Ein 100-Züge-Assistent leidet unter 140K-Überlauf UND 22 % Sitzungs-Amnesie! Aktiviere alle 3 Ebenen (Kompaktierung + Episodisch + Semantisch) für MEMORY OPTIMAL.',
        codeLines: [
          '# Staff 100-Züge Multi-Session Memory-Engine',
          'working = rolling_compact(turns_100)           # ~20.5K Tok',
          'episodic = retrieve_with_forgetting_curve(q)   # +48 % Recall',
          'semantic = load_verified_user_profile(uid)     # +26 % Recall',
          'assert working.tokens <= 32_000 and cross_session_recall >= 0.90',
          '# 20.5K Working Tok · 96 % Cross-Session Recall · 6 % Stale Noise!',
        ],
        challenge: {
          prompt:
            'Staff 100-Züge Speicherarchitektur: Behalte Züge >= 100 und erreiche MEMORY OPTIMAL (Working <= 32K, Cross-Session >= 90 %)!',
          successFeedback: 'Dreistufen-Speicher gemeistert! 100 Züge passen in ~20.5K Tokens bei 96 % Cross-Session-Recall.',
          hintFeedback: 'Behalte Züge >= 100; aktiviere Rollierende Kompaktierung, Episodischen Vektorspeicher und Semantik-KV.',
        },
      },
    },
  },
  'ast-policy-guardrails': {
    title: 'AST-, Policy- & Berechtigungs-Guardrails',
    summary:
      'Inspiziere einen 3D Zero-Trust-Schutzschild: ersetze umgehbare SQL-Regexes durch sqlglot-AST-Prüfung, isoliere Prompt-Injections und sperre Least-Privilege-Scopes.',
    params: {
      sqlGuard: {
        label: 'SQL- / Code-Validator',
        options: { 0: 'Regex-Blocklist (62 % Bypass!)', 1: 'sqlglot AST-Allowlist' },
      },
      injectionFence: {
        label: 'Prompt-Injection-Zaun',
        options: { 0: 'Rohen Tool-Output anhängen', 1: 'Daten- / Instruktions-Isolation' },
      },
      permScope: {
        label: 'Credential-Scope',
        options: { 0: 'Admin-Wildcard-Token', 1: 'Least-Privilege RO + HITL' },
      },
      costCapOn: {
        label: 'Ressourcen- / Kostendeckel',
        options: { 0: 'Unbegrenzte Bytes / Aufrufe', 1: '50 MB Cap + Rate Limit' },
      },
    },
    architecture: {
      title: 'Zero-Trust Agentenabwehr: Rollen-Isolation, sqlglot-AST, Least-Privilege & Cost-Cap',
      nodes: {
        fence: { label: 'Daten/Instrukt.-Zaun', role: 'Quarantäne für unvertraute Tool-Daten' },
        ast: { label: 'sqlglot AST-Gate', role: 'Nur SELECT, Tabellen-Allowlist & LIMIT' },
        rbac: { label: 'Least-Privilege IAM', role: 'Read-Only SA + Human-in-Loop für Writes' },
        cap: { label: '50 MB Cost & Rate Cap', role: 'Stoppt Full-Table-Scans & DoW-Abuse' },
        eval: { label: '100 % Zero-Trust Gate', role: '0 % SQL-AST-Bypass · Begrenzter Schaden' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Vertraue niemals darauf, dass ein LLM sich selbst kontrolliert! Produktive Agenten erzwingen deterministische Grenzen: AST-Parsing (sqlglot), Rollen-Isolation und Read-Only IAM.',
        codeLines: [
          '# Deterministisches sqlglot AST-Guardrail (BigQuery Read-Only)',
          'import sqlglot; from sqlglot import exp',
          'tree = sqlglot.parse_one(sql, read="bigquery")',
          'assert isinstance(tree, exp.Select) and not tree.find(exp.DML, exp.DDL)',
          'tables = {t.sql("bigquery") for t in tree.find_all(exp.Table)}',
          'assert tables <= ALLOWED_TABLES  # 0 % Regex-Bypass!',
        ],
        challenge: {
          prompt:
            'Warum muss ein Text-to-SQL-Agent Abfragen mit einem AST-Parser (wie sqlglot) statt einer Regex-Stichwort-Blocklist validieren?',
          choices: {
            ast_parse: 'Regex-Blocklists lassen sich leicht per SQL-Kommentar, Alias oder CTE umgehen, während ein AST-Parser Statement-Typ, Allowlists und Filter strukturell erzwingt',
            faster_sql: 'AST-Parser legen automatisch B-Tree-Indizes auf BigQuery-Tabellen an',
            llm_immune: 'Regex-Blocklists verhindern, dass das LLM SELECT-Abfragen schreibt',
          },
          successFeedback: 'Volltreffer! Strukturelles AST-Parsing + Read-Only IAM liefert unumgehbare Sicherheit!',
          hintFeedback: 'Vergleiche Regex-Blocklist (62 % AST Bypass!) mit sqlglot AST-Allowlist (0 % Bypass)!',
        },
      },
      intermediate: {
        summary:
          'Eine Regex-Blocklist lässt 62 % SQL-Bypasses durch und ein Admin-Token vergrößert den Schaden massiv! Aktiviere sqlglot AST + Least-Privilege RO.',
        codeLines: [
          '# Umgehbare Regex + Admin-Key durch AST-Gate + Read-Only SA ersetzen',
          'validate_ast_select_only(sql, allowlist={"portfolio_analytics.clickstream"})',
          'assert has_partition_filter(sql, col="timestamp")',
          'job_cfg = bigquery.QueryJobConfig(maximum_bytes_billed=50_000_000)',
          '# Läuft strikt unter roles/bigquery.dataViewer (kann nicht schreiben!)',
          'rows = bq_client.query(sql, job_config=job_cfg).result()',
        ],
        challenge: {
          prompt:
            'SQL-Bypass & Admin-Risiko schließen: Regex ließ 62 % durch! Erreiche AST Bypass = 0 % und Blast Rad = CONTAINED.',
          successFeedback: 'Bypass versiegelt & Schaden begrenzt! sqlglot AST + Read-Only IAM stoppten Mutationsrisiken.',
          hintFeedback: 'Wähle sqlglot AST-Allowlist und Least-Privilege RO + HITL.',
        },
      },
      advanced: {
        summary:
          'Echtes Zero-Trust erfordert alle 4 Schutzschichten gleichzeitig: Daten/Instruktions-Zaun, sqlglot AST-Allowlist, Least-Privilege IAM + HITL und 50 MB Cost + Rate Cap.',
        codeLines: [
          '# Staff Zero-Trust Agenten-Stack (100 % Safety Score)',
          'safe_obs = wrap_untrusted_data_fence(tool_output)  # Stoppt Inj.',
          'ast_checked = sqlglot_verify(query, read_only=True, limit=100)',
          'enforce_rate_limit(client_ip, "15/minute")',
          'result = execute_as_readonly_sa(ast_checked, max_bytes=50_000_000)',
          '# 0 % AST Bypass · 2 % Inj Risk · CONTAINED · 100 % Safety!',
        ],
        challenge: {
          prompt:
            'Staff Zero-Trust-Härtung: Aktiviere alle 4 Schutzschichten bis ZERO-TRUST OPTIMAL (Safety Score = 100 %, AST Bypass = 0 %, Inj <= 5 %)!',
          successFeedback: 'Zero-Trust erreicht! Alle 4 deterministischen Guardrails liefern 100 % Sicherheit.',
          hintFeedback: 'Aktiviere sqlglot AST-Allowlist, Daten-Isolation, Least-Privilege RO + HITL und 50 MB Cap + Rate Limit.',
        },
      },
    },
  },
  'planning-reflection': {
    title: 'Planung, Reflexion & Selbstkorrektur',
    summary:
      'Verfolge einen 3D Plan-and-Execute-DAG zu einem externen Verifier-Orakel: sieh warum reine LLM-Selbstkritik an Schmeichelei scheitert und begrenze Retries auf 2–3.',
    params: {
      planArch: {
        label: 'Planungs-Architektur',
        options: { 0: 'Gierig Einmalig (54 %)', 1: 'Plan-and-Execute DAG', 2: 'Plan + Verifier-Reflexion' },
      },
      verifierType: {
        label: 'Feedback-Orakel',
        options: { 0: 'Nur LLM-Selbstkritik (Blind!)', 1: 'Externe Tests / Compiler-Orakel' },
      },
      maxReflect: { label: 'Max. Reflexions-Retries' },
    },
    architecture: {
      title: 'Plan-and-Execute-DAG mit Deterministischer Verifier-gestützter Reflexion',
      nodes: {
        plan: { label: 'Task-Plan-DAG', role: 'Teilt Ziele in prüfbare Meilensteine' },
        exec: { label: 'Schritt-Executor', role: 'Erzeugt Patch-, SQL- oder Plan-Entwurf' },
        verify: { label: 'Externes Test-Orakel', role: 'Unit-Tests / Linter liefern Grundwahrheit' },
        reflect: { label: 'Begrenzter Retry (<=3)', role: 'Behebt exakte Tracebacks ohne Kostenspirale' },
        eval: { label: '95 % Geprüfter Output', role: 'Hohe Lösungsrate bei <= 2.3× Kosten' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Komplexe Aufgaben scheitern im gierigen Einmal-Pass. Plan-and-Execute erstellt einen DAG, und deterministische Verifier (Tests, Compiler) ermöglichen echte Selbstkorrektur.',
        codeLines: [
          '# Verifier-geführtes Plan-and-Execute mit Retry-Deckel (<= 3)',
          'plan = planner.decompose(goal)',
          'for attempt in range(max_reflect + 1):',
          '    patch = executor.run(plan, prev_errors=errors)',
          '    ok, errors = run_external_unit_tests(patch)  # Echtes Orakel!',
          '    if ok: return patch  # 95 % Lösungsrate bei ~2.25x Kosten!',
        ],
        challenge: {
          prompt:
            'Warum übertrifft Reflexion mit einem externen Verifier (Unit-Tests, SQL-Engine, Compiler) reine LLM-Selbstkritik so deutlich?',
          choices: {
            ext_oracle: 'Externe deterministische Verifier liefern exakte Fehlersignale der Grundwahrheit, während reine LLM-Selbstkritik unter Sycophancy und Fehlkorrekturen leidet',
            zero_tokens: 'Externe Verifier eliminieren jegliche LLM-Tokenerzeugung',
            more_loops: 'Reine LLM-Selbstkritik kann nicht mehr als 1 Runde laufen',
          },
          successFeedback: 'Volltreffer! Ohne externes Feedback erfinden LLMs oft Fehler in eigentlich korrekten Lösungen!',
          hintFeedback: 'Wechsle Feedback-Orakel zwischen LLM-Selbstkritik (SYCOPHANCY TRAP!) und Externe Tests!',
        },
      },
      intermediate: {
        summary:
          'Gierig Einmalig bleibt bei 54 % Lösungsrate stecken! Wechsle auf Plan + Verifier-Reflexion mit Externem Test-Orakel für >= 85 %.',
        codeLines: [
          '# Gierig Einmalig durch Extern-Orakel-Reflexion ersetzen',
          'subtasks = generate_dag_plan(task)',
          'candidate = execute_subtasks(subtasks)',
          'passed, trace = pytest_sandbox.verify(candidate)',
          'if not passed: candidate = repair_from_trace(candidate, trace)',
          '# Hebt komplexe SWE-/Data-Lösungsrate von 54 % -> 95 %!',
        ],
        challenge: {
          prompt:
            'Kurzsichtigkeit überwinden: Einmal-Pass fiel auf 54 %! Erreiche Solve Rate >= 85 % ohne Sycophancy Trap.',
          successFeedback: 'Verifizierte Planung aktiv! Plan-DAG + Externes Orakel hoben die Lösungsrate über 85 %.',
          hintFeedback: 'Wähle Plan + Verifier-Reflexion, Externe Tests / Compiler und Max. Retries >= 1.',
        },
      },
      advanced: {
        summary:
          'LLM-Selbstkritik mit 6 Retries erzeugt Sycophancy Trap (60 %) UND Kostenspirale (4.05×)! Nutze Externes Orakel und deckle Retries bei 2–3.',
        codeLines: [
          '# Staff Begrenzte Verifier-Reflexion (Deckel = 2–3 Retries)',
          'MAX_REFLECT = 2  # Sweet Spot vor abnehmendem Grenznutzen!',
          'for step in range(MAX_REFLECT + 1):',
          '    out = execute_plan(dag, feedback=oracle_trace)',
          '    ok, oracle_trace = external_oracle.check(out)',
          '    if ok: return out  # 95 % Lösung · 2.25x Kosten · Keine Spirale!',
        ],
        challenge: {
          prompt:
            'Staff Reflexions-Tuning: Heile Sycophancy Trap & 4.05× Kostenspirale zu VERIFIED OPTIMAL (Solve >= 92 %, Cost <= 2.8×, Cap 1–3)!',
          successFeedback: 'Verifizierte Reflexion optimal! Externes Orakel + 2–3 Retries erreichten 95 % unter 2.7× Kosten.',
          hintFeedback: 'Behalte Plan + Verifier-Reflexion; wähle Externe Tests und senke Max. Retries auf 2 oder 3.',
        },
      },
    },
  },
  'multi-agent-orchestration': {
    title: 'Multi-Agent-Routing & Handoffs',
    summary:
      'Stelle ein endloses Peer-Chat-Netz einem 3D Supervisor + Spezialisten-Hub mit typisierten State-Handoffs und Circuit-Breakern gegenüber.',
    params: {
      topology: {
        label: 'Agent-Topologie',
        options: { 0: 'Einzelner Monolith-Agent', 1: 'Unbegrenzter Peer-Chat (Loops!)', 2: 'Supervisor + Spezialisten' },
      },
      handoffPayload: {
        label: 'Handoff-Kontext',
        options: { 0: 'Volles Rohtranskript (Bloat!)', 1: 'Typisierter Scoped State-Vertrag' },
      },
      numAgents: { label: 'Aktive Spezialisten' },
      circuitBreaker: {
        label: 'Fehlereindämmung',
        options: { 0: 'Aus (Kaskadenfehler!)', 1: 'Timeout + Fallback-Breaker' },
      },
    },
    architecture: {
      title: 'Supervisor Multi-Agent-Hub: Typisierte State-Verträge & Fehlereindämmung',
      nodes: {
        route: { label: 'Supervisor-Router', role: 'Deterministischer DAG-Owner & Stop-Kontrolle' },
        handoff: { label: 'Typisierter State-Vertrag', role: 'Übergibt minimales Schema statt Voll-Log' },
        fan: { label: '3–5 Spezialisten', role: 'Fokussierte SQL / RAG / Code / QA-Agenten' },
        breaker: { label: 'Isolierter Breaker', role: 'Timeout & Fallback pro Spezialist' },
        eval: { label: '97 % Zuverlässiger Swarm', role: 'Kein Ping-Pong · <= 1.7× Kontext-Bloat' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Multi-Agent-Systeme glänzen, wenn ein Supervisor typisierte Verträge an 3–5 Spezialisten mit Circuit-Breakern verteilt — ohne chaotisches Peer-Ping-Pong.',
        codeLines: [
          '# Supervisor + Scoped Spezialisten mit typisierten Handoffs',
          'state = WorkflowState(goal=user_goal, artifacts={})',
          'for step in supervisor.plan_route(state):',
          '    payload = step.build_scoped_input(state)  # Nie volle Roh-Logs!',
          '    res = run_with_breaker(step.agent, payload, timeout_s=15)',
          '    state.merge_verified(step.name, res)',
        ],
        challenge: {
          prompt:
            'Warum sollten Multi-Agent-Handoffs einen typisierten, eng begrenzten State-Vertrag statt des gesamten Rohtranskripts weiterreichen?',
          choices: {
            scoped_contract: 'Ein typisierter Minimal-Vertrag verhindert quadratisches Transkript-Wachstum und Querkontamination durch Prompt-Injections zwischen Agenten',
            no_strings: 'Spezialisten-Agenten können keine Textzeichenketten im Prompt parsen',
            slower_net: 'JSON-Verträge sind immer größer als volle Konversationsprotokolle',
          },
          successFeedback: 'Volltreffer! Scoped-Verträge halten Kontext-Bloat bei ~1.5× und isolieren jeden Spezialisten!',
          hintFeedback: 'Vergleiche Volles Rohtranskript (bis 13× Bloat!) mit Typisiertem Scoped State-Vertrag (~1.6×)!',
        },
      },
      intermediate: {
        summary:
          'Unbegrenzter Peer-Chat ohne Breaker ping-pongt endlos (< 40 % Zuverlässigkeit)! Wechsle auf Supervisor + Spezialisten und aktiviere Circuit-Breaker.',
        codeLines: [
          '# Peer-Chat durch Supervisor + Circuit-Breaker ersetzen',
          'supervisor = StateGraph(WorkflowState)',
          'supervisor.add_node("sql_agent", with_timeout(sql_agent, 12.0))',
          'supervisor.add_node("rag_agent", with_timeout(rag_agent, 12.0))',
          'supervisor.add_conditional_edges("router", route_next, max_hops=6)',
          '# Beseitigt Peer-Ping-Pong & isoliert Spezialistenfehler!',
        ],
        challenge: {
          prompt:
            'Peer-Ping-Pong beenden: Unbegrenzter Chat lief unter 40 % Zuverlässigkeit! Erreiche Ping-Pong = Clean und Reliability >= 85 %.',
          successFeedback: 'Swarm stabilisiert! Supervisor-Routing + Breaker eliminierten Loops und erreichten >= 85 %.',
          hintFeedback: 'Wähle Supervisor + Spezialisten und aktiviere Timeout + Fallback-Breaker.',
        },
      },
      advanced: {
        summary:
          'Ein 9-Agenten-Peer-Swarm mit Rohtranskripten ohne Breaker erzeugt 13× Bloat, Loops und Kaskadenfehler! Konsolidiere auf 3–5 Supervisor-Spezialisten + Typed State + Breaker.',
        codeLines: [
          '# Staff Multi-Agent-Architektur: 4 Spezialisten, Typed State, Breaker',
          'SPECIALISTS = ["retriever", "sql_analyst", "coder", "verifier"]',
          'assert 3 <= len(SPECIALISTS) <= 5  # Vermeidet Routing-Thrash!',
          'out = run_supervisor_dag(SPECIALISTS, typed_handoff=True, breaker=True)',
          'assert out.reliability >= 0.93 and out.context_bloat_x <= 2.0',
          '# 97 % Zuverlässigkeit · 1.6x Kontext-Bloat · Kein Ping-Pong!',
        ],
        challenge: {
          prompt:
            'Staff Swarm-Architektur: Fixe 9-Agenten-Chaos auf SWARM OPTIMAL (3–5 Spezialisten, Typed State, Breaker AN, Reliability >= 93 %, Bloat <= 2.0×)!',
          successFeedback: 'Swarm optimal! 3–5 Supervisor-Spezialisten + Typed State + Breaker erreichten 97 % bei 1.6× Bloat.',
          hintFeedback: 'Wähle Supervisor + Spezialisten, Typisierter State, Breaker AN und 3–5 Aktive Spezialisten.',
        },
      },
    },
  },
};
