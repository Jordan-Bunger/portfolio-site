export default {
  'react-loops': {
    title: 'Boucles de Raisonnement & Action ReAct',
    summary:
      'Observez un anneau 3D Thought → Action → Observation : voyez les boucles sans borne s’emballer sur erreur et verrouillez budgets + observations tronquées.',
    params: {
      loopMode: {
        label: 'Politique de Boucle',
        options: { 0: 'Zero-Shot (Sans Outils)', 1: 'ReAct Illimité (Emballement !)', 2: 'ReAct Budgété + Stop-Guard' },
      },
      maxSteps: { label: 'Budget Max Étapes' },
      toolErrorRetry: {
        label: 'Gestion Erreurs Outil',
        options: { 0: 'Répétition Aveugle (Boucle !)', 1: 'Erreur Structurée + Backoff' },
      },
      obsTruncate: {
        label: 'Charge d’Observation',
        options: { 0: 'Dump Brut 40 Ko', 1: 'Résumé Filtré par Schéma' },
      },
    },
    architecture: {
      title: 'Cycle ReAct Budgété : Thought → Action → Observation Compacte → Stop-Guard',
      nodes: {
        thought: { label: 'Pensée ReAct', role: 'Décompose l’objectif & choisit l’outil' },
        act: { label: 'Appel Outil Borné', role: 'Exécute API / SQL / recherche externe' },
        obs: { label: 'Observation Compacte', role: 'Plafonne la taille contre l’inflation' },
        guard: { label: 'Garde Boucle/Erreur', role: 'Impose max_steps <= 8 & backoff' },
        eval: { label: 'But Ancré 97 %', role: 'Termine en ~4 étapes / 5,6K tokens' },
      },
    },
    tiers: {
      basic: {
        summary:
          'ReAct entrelace raisonnement (Thought), appels d’outils (Action) et résultats réels (Observation) afin d’ancrer chaque étape dans des données vérifiées.',
        codeLines: [
          '# Boucle Agent ReAct Budgétée avec Observations Tronquées',
          'for step in range(max_steps):  # Plafond strict <= 8',
          '    msg = llm.generate(history, tools=TOOL_SCHEMAS)',
          '    if not msg.tool_calls: return msg.final_answer',
          '    obs = safe_exec_and_trim(msg.tool_calls, max_chars=2000)',
          '    history.append({"role": "tool", "content": obs})',
        ],
        challenge: {
          prompt:
            'Pourquoi une boucle ReAct surpasse-t-elle nettement le prompting zero-shot en une passe sur des tâches opérationnelles multi-étapes ?',
          choices: {
            interleave: 'Entrelacer Thought → Tool Call → Observation ancre chaque étape de raisonnement sur des faits externes vivants plutôt que sur des suppositions',
            skip_llm: 'Les boucles ReAct contournent complètement le LLM avec des règles fixes',
            infinite: 'Les boucles ReAct n’ont jamais besoin de condition d’arrêt ni de budget',
          },
          successFeedback: 'Exact ! Les observations d’outils réels ancrent chaque saut de raisonnement !',
          hintFeedback: 'Comparez Zero-Shot (42 % succès) à ReAct Budgété (97 % succès) !',
        },
      },
      intermediate: {
        summary:
          'Zero-Shot stagne à 42 % sans outils ! Activez ReAct avec erreurs structurées pour atteindre >= 80 % sans emballement.',
        codeLines: [
          '# Passer du Zero-Shot au ReAct Structuré avec Erreurs Exploitables',
          'def run_tool_safe(call):',
          '    try: return trim_json(registry[call.name](**call.args))',
          '    except ToolError as e:',
          '        return {"error": str(e), "hint": "Vérifier le schéma et réessayer"}',
          '# Porte la réussite multi-étapes de 42 % -> 90 %+ proprement !',
        ],
        challenge: {
          prompt:
            'Activez les Outils : Zero-Shot plafonne à 42 % ! Utilisez ReAct + Erreurs Structurées pour Succès >= 80 % et Safe.',
          successFeedback: 'Agent ancré actif ! Appels d’outils + erreurs structurées dépassent 80 %.',
          hintFeedback: 'Choisissez ReAct Budgété, Étapes >= 4 et Erreur Structurée + Backoff.',
        },
      },
      advanced: {
        summary:
          'ReAct illimité + retries aveugles + dumps 40 Ko tourne 20 étapes et brûle 136K tokens ! Imposez budget <= 8, erreurs structurées et résumé filtré.',
        codeLines: [
          '# Guardrails Staff ReAct Production : Budget <= 8, Obs <= 10K tok',
          'guard = LoopGuard(max_steps=6, max_identical_calls=1, max_tokens=10_000)',
          'while not guard.exceeded():',
          '    out = agent_step(state, trim_obs=True, structured_errors=True)',
          '    if out.done: return out.answer',
          '# 4 étapes · 5,6K tokens · 97 % succès · Zéro risque infini !',
        ],
        challenge: {
          prompt:
            'Défense Staff Emballement : Guérissez la boucle 20 étapes (136K tok) vers REACT OPTIMAL (Budget <= 8, Tokens <= 10K, Succès >= 92 %) !',
          successFeedback: 'Emballement neutralisé ! ReAct budgété + observations compactes atteignent 97 % en 5,6K tokens !',
          hintFeedback: 'Choisissez ReAct Budgété, Étapes 4–8, Erreur Structurée et Résumé Filtré.',
        },
      },
    },
  },
  'structured-outputs-tools': {
    title: 'Sorties Structurées & Function Calling',
    summary:
      'Voyez une porte 3D FSM grammaticale masquer les logits invalides à -∞ avant tirage, garantissant 100 % de conformité JSON Schema en une passe.',
    params: {
      decodingMode: {
        label: 'Moteur de Décodage',
        options: { 0: 'JSON par Prompt (74 % Valide !)', 1: 'Retry Regex (2,3×)', 2: 'Masquage Logits FSM / CFG' },
      },
      schemaStrict: {
        label: 'Rigueur du Schéma',
        options: { 0: 'Types Lâches (Any/Libre)', 1: 'Enums Stricts + Requis' },
      },
      toolCount: { label: 'Outils Chargés dans Prompt' },
    },
    architecture: {
      title: 'Décodage Contraint par FSM & Frontière Déterministe d’Outils',
      nodes: {
        schema: { label: 'Schéma Pydantic Strict', role: 'Définit enums, types & <= 12 outils' },
        fsm: { label: 'FSM Grammatical Compilé', role: 'Associe masques de tokens à chaque état' },
        mask: { label: 'Masque Logit (-∞)', role: 'Bloque la syntaxe illégale avant softmax' },
        pydantic: { label: 'Porte Typée', role: 'Arguments 100 % parsables en 1 passe' },
        eval: { label: 'Outil Déterministe', role: '98 % sélection · 0 % crash de parsing' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Demander du JSON par prompt échoue sur ~26 % des appels. Le décodage contraint compile le JSON Schema en FSM qui masque les logits illégaux à -∞.',
        codeLines: [
          '# Sortie Structurée Contrainte via Pydantic + JSON Schema Strict',
          'class QueryArgs(BaseModel):',
          '    metric: Literal["visits", "errors", "p95_ms"]',
          '    days: int = Field(ge=1, le=90)',
          'resp = client.responses.parse(model="gemini-2.5", text_format=QueryArgs)',
          '# Le masquage FSM garantit 100 % JSON valide en 1 seule passe !',
        ],
        challenge: {
          prompt:
            'Comment le décodage contraint (Outlines / XGrammar / schémas stricts) garantit-il 100 % de JSON valide ?',
          choices: {
            logits_mask: 'Il compile le JSON Schema en automate fini qui masque à -∞ les logits des tokens invalides avant l’échantillonnage',
            retrain: 'Il réentraîne les poids du LLM à chaque requête API',
            regex_fix: 'Il supprime les clés cassées par regex une fois la génération finie',
          },
          successFeedback: 'Exact ! Masquer avant softmax assure la grammaire pour seulement ~1,02× de latence !',
          hintFeedback: 'Comparez JSON par Prompt (74 %) vs Retry Regex (2,3×) vs Masquage FSM (100 %, 1,02×) !',
        },
      },
      intermediate: {
        summary:
          'Le JSON par prompt rate 26 % des parses et alourdit la latence ! Activez Masquage Logits FSM / CFG pour 100 % de validité en une passe (<= 1,1×).',
        codeLines: [
          '# Remplacer les prompts JSON fragiles par décodage contraint FSM',
          'logits = model.forward(input_ids)[:, -1, :]',
          'allowed_mask = fsm.allowed_token_mask(current_state)',
          'logits = logits.masked_fill(~allowed_mask, float("-inf"))',
          'next_tok = sample(F.softmax(logits, dim=-1))',
          '# 100 % validité de parsing · ~1,02x surcoût en 1 passe !',
        ],
        challenge: {
          prompt:
            'Éliminez les Erreurs JSON : Prompted JSON chute à 74 % ! Atteignez JSON Valid = 100 % et Retry Cost <= 1,1×.',
          successFeedback: '100 % JSON valide garanti ! Le masquage FSM a éliminé les crashs en 1 passe.',
          hintFeedback: 'Passez le Moteur de Décodage sur Masquage Logits FSM / CFG.',
        },
      },
      advanced: {
        summary:
          'Injecter 40 outils lâches brouille la sélection (58 %) et consomme 5 600 tokens ! Activez FSM + Enums Stricts + Récupération Dynamique (<= 12 outils).',
        codeLines: [
          '# Staff Récupération Dynamique d’Outils + Décodage FSM Strict',
          'scoped_tools = tool_retriever.top_k(user_query, k=8)  # Rester <= 12 !',
          'grammar = compile_cfg(scoped_tools, strict=True, additionalProperties=False)',
          'call = decode_with_xgrammar(model, prompt, grammar)',
          'assert call.valid_json and len(scoped_tools) <= 12',
          '# 100 % JSON Valide · 98 % Sélection · 760 Tokens Schéma !',
        ],
        challenge: {
          prompt:
            'Fiabilité Staff Function Calling : Corrigez 40 outils lâches + Prompt JSON vers FSM GUARANTEED (100 % Valide, Tool Acc >= 95 %, Outils <= 12) !',
          successFeedback: 'Frontière déterministe maîtrisée ! FSM + Enums Stricts + <= 12 outils atteignent 100 % et 98 %.',
          hintFeedback: 'Choisissez Masquage FSM / CFG, Enums Stricts et ramenez Outils Chargés à <= 12.',
        },
      },
    },
  },
  'agent-memory-architectures': {
    title: 'Mémoire Court Terme & Épisodique',
    summary:
      'Équilibrez trois niveaux 3D de mémoire — Travail compacté, Épisodique vectorielle avec oubli et Profil Sémantique — sur des sessions de 100 tours.',
    params: {
      workingMode: {
        label: 'Mémoire de Travail',
        options: { 0: 'Tout Ajouter (Débordement !)', 1: 'Résumé Glissant + Compactage' },
      },
      episodicStore: {
        label: 'Mémoire Épisodique Vectorielle',
        options: { 0: 'Aucune (Amnésie !)', 1: 'Base Vectorielle + Décroissance' },
      },
      profileMemory: {
        label: 'Profil Sémantique',
        options: { 0: 'Aucun', 1: 'KV Sémantique Structuré' },
      },
      turns: { label: 'Durée Session (Tours)' },
    },
    architecture: {
      title: 'Mémoire Cognitive 3 Niveaux : Travail, Épisodique Vectorielle & KV Sémantique',
      nodes: {
        working: { label: 'Contexte Compacté', role: 'Résume les anciens tours en <= 22K tok' },
        episodic: { label: 'DB Épisodique Vectorielle', role: 'Score sim × exp(-λ·Δt) avec oubli' },
        semantic: { label: 'Profil Sémantique KV', role: 'Préférences et faits durables' },
        router: { label: 'Assembleur Mémoire', role: 'Injecte les souvenirs clés à la demande' },
        eval: { label: 'Porte 96 % / 20K', role: 'Zéro débordement sur 100 tours' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Les agents de production séparent 3 couches : Travail compacté, Épisodique vectorielle (expériences passées avec récence) et Sémantique (faits durables).',
        codeLines: [
          '# Récupération Mémoire Agent en 3 Couches',
          'working = compact_history(messages, keep_last=8, max_tok=20_000)',
          'episodes = episodic_db.search(q_vec, score="cosine * exp(-0.05*days)")',
          'profile = semantic_kv.get(user_id)  # Préférences durables compactes',
          'prompt = assemble_context(profile, episodes[:4], working)',
          '# Fort rappel inter-sessions sans jamais déborder le contexte !',
        ],
        challenge: {
          prompt:
            'Pourquoi les agents de production séparent-ils mémoire de Travail, Épisodique et Sémantique au lieu de tout empiler dans le prompt ?',
          choices: {
            three_tiers: 'Le travail compacte le tour actif, l’épisodique rappelle les expériences par similarité/récence et la sémantique garde les faits durables',
            no_tokens: 'Les APIs LLM rejettent les prompts contenant plus de 3 messages',
            random_drop: 'La mémoire épisodique efface aléatoirement les préférences à chaque tour',
          },
          successFeedback: 'Exact ! Cette hiérarchie garde des prompts compacts (~20K tok) avec 96 % de rappel long terme !',
          hintFeedback: 'Comparez Tout Ajouter à 100 tours (140K OVERFLOW !) au Compactage Glissant (20,5K tok) !',
        },
      },
      intermediate: {
        summary:
          'Empiler 80 tours bruts dépasse la limite de 64K (112K tokens) ! Activez Résumé Glissant + Compactage pour rester <= 32K sans débordement.',
        codeLines: [
          '# Guérir le Débordement : Compactage par Résumé Glissant',
          'if token_count(history) > 24_000:',
          '    summary = summarize_turns(history[:-10])',
          '    history = [{"role": "system", "content": summary}] + history[-10:]',
          '# Maintient 80+ tours proprement dans ~20K tokens !',
          'assert token_count(history) <= 32_000',
        ],
        challenge: {
          prompt:
            'Guérissez le Débordement : 80 tours bruts atteignent 112K tokens ! Gardez Tours >= 80 et obtenez Working Tok <= 32K sans débordement.',
          successFeedback: 'Débordement guéri ! Le compactage a ramené 80 tours à ~20K tokens.',
          hintFeedback: 'Gardez Tours >= 80 et activez Résumé Glissant + Compactage.',
        },
      },
      advanced: {
        summary:
          'Un assistant sur 100 tours subit débordement (140K) ET amnésie (22 %) ! Activez les 3 couches (Compactage + Épisodique + KV Sémantique) pour MEMORY OPTIMAL.',
        codeLines: [
          '# Moteur Staff Mémoire Multi-Sessions (100 Tours)',
          'working = rolling_compact(turns_100)           # ~20,5K tok',
          'episodic = retrieve_with_forgetting_curve(q)   # +48 % rappel',
          'semantic = load_verified_user_profile(uid)     # +26 % rappel',
          'assert working.tokens <= 32_000 and cross_session_recall >= 0.90',
          '# 20,5K Working Tok · 96 % Rappel Multi-Sessions · 6 % Bruit !',
        ],
        challenge: {
          prompt:
            'Architecture Staff 100 Tours : Gardez Tours >= 100 et atteignez MEMORY OPTIMAL (Working <= 32K, Cross-Session >= 90 %) !',
          successFeedback: 'Mémoire 3 couches maîtrisée ! 100 tours tiennent en ~20,5K tokens avec 96 % de rappel.',
          hintFeedback: 'Gardez Tours >= 100 ; activez Compactage, Base Épisodique Vectorielle et KV Sémantique.',
        },
      },
    },
  },
  'ast-policy-guardrails': {
    title: 'Garde-Fous AST, Politiques & Permissions',
    summary:
      'Explorez un bouclier 3D Zero-Trust : remplacez les regex SQL contournables par un AST sqlglot, isolez les injections de prompt et appliquez le moindre privilège.',
    params: {
      sqlGuard: {
        label: 'Validateur SQL / Code',
        options: { 0: 'Liste Noire Regex (62 % Bypass !)', 1: 'Liste Blanche AST sqlglot' },
      },
      injectionFence: {
        label: 'Barrière Prompt-Injection',
        options: { 0: 'Concaténer Sortie Brute', 1: 'Isolation Données / Instructions' },
      },
      permScope: {
        label: 'Portée des Droits',
        options: { 0: 'Jeton Admin Wildcard', 1: 'Moindre Privilège RO + HITL' },
      },
      costCapOn: {
        label: 'Plafond Coût / Ressources',
        options: { 0: 'Octets / Appels Illimités', 1: 'Cap 50 Mo + Rate Limit' },
      },
    },
    architecture: {
      title: 'Défense Agent Zero-Trust : Isolation, AST sqlglot, IAM RO & Plafond Coût',
      nodes: {
        fence: { label: 'Barrière Données/Instr.', role: 'Met en quarantaine les sorties outils' },
        ast: { label: 'Porte AST sqlglot', role: 'SELECT unique, tables autorisées & LIMIT' },
        rbac: { label: 'IAM Moindre Privilège', role: 'Compte Lecture Seule + HITL écriture' },
        cap: { label: 'Cap 50 Mo + Rate Limit', role: 'Bloque scans complets & abus DoW' },
        eval: { label: 'Porte Zero-Trust 100 %', role: '0 % bypass AST · Impact contenu' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Ne laissez jamais un LLM se surveiller seul ! Les agents sûrs imposent des garde-fous déterministes : parsing AST (sqlglot), isolation des rôles et IAM Lecture Seule.',
        codeLines: [
          '# Garde-Fou Déterministe AST sqlglot (BigQuery Lecture Seule)',
          'import sqlglot; from sqlglot import exp',
          'tree = sqlglot.parse_one(sql, read="bigquery")',
          'assert isinstance(tree, exp.Select) and not tree.find(exp.DML, exp.DDL)',
          'tables = {t.sql("bigquery") for t in tree.find_all(exp.Table)}',
          'assert tables <= ALLOWED_TABLES  # 0 % Bypass Regex !',
        ],
        challenge: {
          prompt:
            'Pourquoi un agent Text-to-SQL doit-il valider les requêtes par un parseur AST (sqlglot) plutôt que par une liste noire regex ?',
          choices: {
            ast_parse: 'Les regex sont contournées via commentaires SQL, alias ou CTE, alors qu’un parseur AST vérifie structurellement type de requête et tables autorisées',
            faster_sql: 'Les parseurs AST créent automatiquement des index B-Tree sur BigQuery',
            llm_immune: 'Les listes noires regex empêchent le LLM d’écrire des SELECT',
          },
          successFeedback: 'Exact ! Parsing AST structurel + IAM Lecture Seule garantissent une sécurité déterministe !',
          hintFeedback: 'Comparez Liste Noire Regex (62 % Bypass !) à Liste Blanche AST sqlglot (0 % Bypass) !',
        },
      },
      intermediate: {
        summary:
          'Une liste noire regex laisse 62 % de bypasses SQL et un jeton Admin aggrave tout incident ! Activez AST sqlglot et Moindre Privilège RO.',
        codeLines: [
          '# Remplacer Regex + Admin par Porte AST + Compte Lecture Seule',
          'validate_ast_select_only(sql, allowlist={"portfolio_analytics.clickstream"})',
          'assert has_partition_filter(sql, col="timestamp")',
          'job_cfg = bigquery.QueryJobConfig(maximum_bytes_billed=50_000_000)',
          '# Exécution sous roles/bigquery.dataViewer UNIQUEMENT !',
          'rows = bq_client.query(sql, job_config=job_cfg).result()',
        ],
        challenge: {
          prompt:
            'Colmatez Bypass & Impact Admin : Regex laisse 62 % ! Atteignez AST Bypass = 0 % et Blast Rad = CONTAINED.',
          successFeedback: 'Bypass colmaté & impact contenu ! AST sqlglot + IAM RO bloquent toute mutation.',
          hintFeedback: 'Choisissez Liste Blanche AST sqlglot et Moindre Privilège RO + HITL.',
        },
      },
      advanced: {
        summary:
          'Un durcissement Zero-Trust complet exige les 4 couches ensemble : Isolation Données, AST sqlglot, Moindre Privilège RO + HITL et Cap 50 Mo + Rate Limit.',
        codeLines: [
          '# Stack Staff Exécution Agent Zero-Trust (100 % Sécurité)',
          'safe_obs = wrap_untrusted_data_fence(tool_output)  # Bloque inj.',
          'ast_checked = sqlglot_verify(query, read_only=True, limit=100)',
          'enforce_rate_limit(client_ip, "15/minute")',
          'result = execute_as_readonly_sa(ast_checked, max_bytes=50_000_000)',
          '# 0 % Bypass AST · 2 % Inj · CONTAINED · 100 % Safety !',
        ],
        challenge: {
          prompt:
            'Durcissement Staff Zero-Trust : Activez les 4 couches jusqu’à ZERO-TRUST OPTIMAL (Safety Score = 100 %, AST Bypass = 0 %, Inj <= 5 %) !',
          successFeedback: 'Zero-Trust atteint ! Les 4 garde-fous déterministes offrent 100 % sécurité et 0 % bypass AST.',
          hintFeedback: 'Activez AST sqlglot, Isolation Données, Moindre Privilège RO + HITL et Cap 50 Mo.',
        },
      },
    },
  },
  'planning-reflection': {
    title: 'Planification, Réflexion & Autocorrection',
    summary:
      'Suivez un DAG 3D Plan-and-Execute vers un Oracle Vérificateur externe : voyez la complaisance de l’autocritique seule et plafonnez les retries à 2–3.',
    params: {
      planArch: {
        label: 'Architecture de Planification',
        options: { 0: 'Glouton 1 Passe (54 %)', 1: 'DAG Plan-and-Execute', 2: 'Plan + Réflexion Vérifiée' },
      },
      verifierType: {
        label: 'Oracle de Retour',
        options: { 0: 'Autocritique LLM Seule (Biais !)', 1: 'Oracle Externe Tests / Compilateur' },
      },
      maxReflect: { label: 'Max Retries Réflexion' },
    },
    architecture: {
      title: 'DAG Plan-and-Execute avec Réflexion Guidée par Vérificateur Déterministe',
      nodes: {
        plan: { label: 'DAG de Planification', role: 'Découpe l’objectif en jalons vérifiables' },
        exec: { label: 'Exécuteur d’Étapes', role: 'Produit patch, SQL ou livrable candidat' },
        verify: { label: 'Oracle de Tests', role: 'Tests unitaires livrent la vérité terrain' },
        reflect: { label: 'Retry Borné (<=3)', role: 'Corrige le traceback sans spirale coût' },
        eval: { label: 'Sortie Vérifiée 95 %', role: 'Haute réussite à <= 2,3× coût' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Les tâches complexes échouent en une passe gloutonne. Plan-and-Execute bâtit un DAG et un vérificateur externe (tests, compilateur) permet une vraie autocorrection.',
        codeLines: [
          '# Plan-and-Execute Guidé par Vérificateur avec Plafond (<= 3)',
          'plan = planner.decompose(goal)',
          'for attempt in range(max_reflect + 1):',
          '    patch = executor.run(plan, prev_errors=errors)',
          '    ok, errors = run_external_unit_tests(patch)  # Oracle réel !',
          '    if ok: return patch  # 95 % réussite à ~2,25x coût !',
        ],
        challenge: {
          prompt:
            'Pourquoi la réflexion adossée à un vérificateur externe (tests unitaires, moteur SQL, compilateur) surpasse-t-elle largement l’autocritique LLM seule ?',
          choices: {
            ext_oracle: 'Les vérificateurs externes fournissent des signaux d’erreur objectifs, alors que l’autocritique seule souffre de sycophantie et de fausses corrections',
            zero_tokens: 'Les vérificateurs externes suppriment toute génération de tokens LLM',
            more_loops: 'L’autocritique LLM seule ne peut pas tourner plus d’un tour',
          },
          successFeedback: 'Exact ! Sans retour externe objectif, les LLM inventent souvent des défauts dans des réponses justes !',
          hintFeedback: 'Comparez Autocritique LLM (SYCOPHANCY TRAP !) et Oracle Externe Tests !',
        },
      },
      intermediate: {
        summary:
          'Glouton 1 passe plafonne à 54 % ! Passez à Plan + Réflexion avec Oracle Externe de Tests pour franchir 85 %.',
        codeLines: [
          '# Remplacer Glouton 1 Passe par Réflexion avec Oracle Externe',
          'subtasks = generate_dag_plan(task)',
          'candidate = execute_subtasks(subtasks)',
          'passed, trace = pytest_sandbox.verify(candidate)',
          'if not passed: candidate = repair_from_trace(candidate, trace)',
          '# Porte la résolution complexe de 54 % -> 95 % !',
        ],
        challenge: {
          prompt:
            'Dépassez la Myopie Gloutonne : 1 passe bloque à 54 % ! Atteignez Solve Rate >= 85 % sans Sycophancy Trap.',
          successFeedback: 'Planification vérifiée active ! Plan DAG + Oracle Externe ont dépassé 85 %.',
          hintFeedback: 'Choisissez Plan + Réflexion Vérifiée, Oracle Externe Tests et Retries >= 1.',
        },
      },
      advanced: {
        summary:
          'Autocritique LLM avec 6 retries tombe dans Sycophancy Trap (60 %) ET Spirale Coût (4,05×) ! Passez à Oracle Externe et plafonnez à 2–3 retries.',
        codeLines: [
          '# Staff Réflexion Vérifiée Bornée (Plafond = 2–3 Retries)',
          'MAX_REFLECT = 2  # Zone optimale avant rendements décroissants !',
          'for step in range(MAX_REFLECT + 1):',
          '    out = execute_plan(dag, feedback=oracle_trace)',
          '    ok, oracle_trace = external_oracle.check(out)',
          '    if ok: return out  # 95 % succès · 2,25x coût · Zéro spirale !',
        ],
        challenge: {
          prompt:
            'Réglage Staff Réflexion : Corrigez Sycophancy Trap & Coût 4,05× vers VERIFIED OPTIMAL (Solve >= 92 %, Cost <= 2,8×, Cap 1–3) !',
          successFeedback: 'Réflexion vérifiée optimale ! Oracle externe + 2–3 retries atteignent 95 % sous 2,7× coût.',
          hintFeedback: 'Gardez Plan + Réflexion ; choisissez Oracle Externe Tests et baissez Max Retries à 2 ou 3.',
        },
      },
    },
  },
  'multi-agent-orchestration': {
    title: 'Routage Multi-Agents & Passations',
    summary:
      'Comparez un réseau pair-à-pair sans fin à un Hub 3D Superviseur + Spécialistes doté de contrats d’état typés et de coupe-circuits isolés.',
    params: {
      topology: {
        label: 'Topologie d’Agents',
        options: { 0: 'Agent Monolithe Unique', 1: 'Chat Pairs Illimité (Boucles !)', 2: 'Superviseur + Spécialistes' },
      },
      handoffPayload: {
        label: 'Contexte de Passation',
        options: { 0: 'Transcript Brut Complet (Bloat !)', 1: 'Contrat d’État Typé Ciblé' },
      },
      numAgents: { label: 'Spécialistes Actifs' },
      circuitBreaker: {
        label: 'Confinement des Pannes',
        options: { 0: 'Désactivé (Cascade !)', 1: 'Timeout + Coupe-Circuit Fallback' },
      },
    },
    architecture: {
      title: 'Hub Multi-Agents Superviseur : Contrats Typés & Confinement des Pannes',
      nodes: {
        route: { label: 'Routeur Superviseur', role: 'Pilote déterministe du DAG et d’arrêt' },
        handoff: { label: 'Contrat d’État Typé', role: 'Transmet un schéma minimal, jamais le log' },
        fan: { label: '3–5 Spécialistes', role: 'Agents focalisés SQL / RAG / Code / QA' },
        breaker: { label: 'Coupe-Circuit Isolé', role: 'Timeout et repli propre par spécialiste' },
        eval: { label: 'Essaim Fiable 97 %', role: 'Zéro ping-pong · <= 1,7× bloat contexte' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Les systèmes multi-agents excellent quand un Superviseur route des contrats typés vers 3–5 spécialistes isolés par coupe-circuits — sans ping-pong pair-à-pair.',
        codeLines: [
          '# Superviseur + Spécialistes Ciblés avec Passations Typées',
          'state = WorkflowState(goal=user_goal, artifacts={})',
          'for step in supervisor.plan_route(state):',
          '    payload = step.build_scoped_input(state)  # Jamais logs bruts !',
          '    res = run_with_breaker(step.agent, payload, timeout_s=15)',
          '    state.merge_verified(step.name, res)',
        ],
        challenge: {
          prompt:
            'Pourquoi les passations multi-agents doivent-elles transmettre un contrat d’état typé et ciblé plutôt que tout le transcript brut ?',
          choices: {
            scoped_contract: 'Passer un contrat typé minimal empêche l’inflation quadratique du transcript et la contamination croisée par injections entre agents',
            no_strings: 'Les agents spécialistes ne peuvent pas lire de chaînes de texte',
            slower_net: 'Les contrats JSON sont toujours plus lourds que les transcripts complets',
          },
          successFeedback: 'Exact ! Les contrats ciblés gardent l’inflation vers 1,5× et isolent chaque spécialiste !',
          hintFeedback: 'Comparez Transcript Brut Complet (jusqu’à 13× !) au Contrat d’État Typé (~1,6×) !',
        },
      },
      intermediate: {
        summary:
          'Le chat pair-à-pair sans coupe-circuit boucle sans fin (< 40 % fiabilité) ! Passez à Superviseur + Spécialistes avec Coupe-Circuit.',
        codeLines: [
          '# Remplacer Chat Pairs par Superviseur + Coupe-Circuits',
          'supervisor = StateGraph(WorkflowState)',
          'supervisor.add_node("sql_agent", with_timeout(sql_agent, 12.0))',
          'supervisor.add_node("rag_agent", with_timeout(rag_agent, 12.0))',
          'supervisor.add_conditional_edges("router", route_next, max_hops=6)',
          '# Supprime le ping-pong & isole les pannes de spécialistes !',
        ],
        challenge: {
          prompt:
            'Éliminez le Ping-Pong : Chat illimité sous 40 % ! Obtenez Ping-Pong = Clean et Reliability >= 85 %.',
          successFeedback: 'Essaim stabilisé ! Superviseur + coupe-circuits ont supprimé les boucles (>= 85 %).',
          hintFeedback: 'Choisissez Superviseur + Spécialistes et activez Timeout + Coupe-Circuit Fallback.',
        },
      },
      advanced: {
        summary:
          '9 agents pair-à-pair transmettant des logs bruts sans coupe-circuit provoquent 13× bloat, ping-pong et pannes en cascade ! Consolidez à 3–5 spécialistes Superviseur + Contrats + Coupe-Circuits.',
        codeLines: [
          '# Architecture Staff Multi-Agents : 4 Spécialistes, État Typé, Breakers',
          'SPECIALISTS = ["retriever", "sql_analyst", "coder", "verifier"]',
          'assert 3 <= len(SPECIALISTS) <= 5  # Évite le surcoût de routage !',
          'out = run_supervisor_dag(SPECIALISTS, typed_handoff=True, breaker=True)',
          'assert out.reliability >= 0.93 and out.context_bloat_x <= 2.0',
          '# 97 % Fiabilité · 1,6x Context Bloat · Zéro Ping-Pong !',
        ],
        challenge: {
          prompt:
            'Architecture Staff Essaim : Corrigez le chaos à 9 agents vers SWARM OPTIMAL (3–5 Spécialistes, État Typé, Breaker ON, Reliability >= 93 %, Bloat <= 2,0×) !',
          successFeedback: 'Essaim optimal ! 3–5 spécialistes Superviseur + État Typé + Breakers atteignent 97 % à 1,6× bloat.',
          hintFeedback: 'Choisissez Superviseur + Spécialistes, Contrat Typé, Breaker ON et 3–5 Spécialistes Actifs.',
        },
      },
    },
  },
};
