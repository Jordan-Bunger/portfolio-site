export default {
  'eval-harnesses': {
    title: 'Harnesses de Avaliação Offline e Online',
    summary:
      'Erga escudos anti-regressão em 3D: suítes golden versionadas, asserções determinísticas, pisos por fatia contra o paradoxo de Simpson e portões de CI bloqueantes.',
    params: {
      evalMode: {
        label: 'Cobertura de Avaliação',
        options: { 0: 'Vibe-Checks Ad-Hoc (Cego!)', 1: 'Apenas Média Global (Bug de Fatia!)', 2: 'Suíte Golden + Pisos por Fatia' },
      },
      ciGate: {
        label: 'Portão de Release CI',
        options: { 0: 'Apenas Informativo (Não bloqueia)', 1: 'Portão PR Bloqueante' },
      },
      onlineSamplePct: { label: 'Amostragem Online → Golden (%)' },
      determChecks: {
        label: 'Asserções Determinísticas',
        options: { 0: 'Desligado (Só notas difusas)', 1: 'Checks JSON/SQL/Citações' },
      },
    },
    architecture: {
      title: 'Flywheel de Eval: Suíte Golden → Asserções → Piso por Fatia → CI Bloqueante → Amostragem Online',
      nodes: {
        golden: { label: 'Suíte Golden', role: 'Casos de regressão estratificados por fatia' },
        assert: { label: 'Asserções Código', role: 'Esquema JSON, AST SQL e citações exatas' },
        slice: { label: 'Piso por Fatia', role: 'Bloqueia regressões do paradoxo de Simpson' },
        ci: { label: 'CI Bloqueante', role: 'Impede merge de prompts quebrados' },
        online: { label: 'Flywheel Online', role: 'Promove falhas reais ao conjunto Golden' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Uma média global de 91 % facilmente esconde um colapso de 34 % em consultas SQL ou idiomas minoritários (paradoxo de Simpson). Exija pisos mínimos por fatia crítica.',
        codeLines: [
          '# Harness por fatia contra o paradoxo de Simpson',
          'overall = mean(scores)                    # 91% parece seguro...',
          'by_slice = group_by_slice(scores)         # Fatia SQL caiu para 34%!',
          'assert all(s >= 0.90 for s in by_slice.values())',
          'assert schema_and_citation_checks_pass(outputs)',
          '# Portão CI bloqueante barra regressões antes do merge!',
        ],
        challenge: {
          prompt:
            'Por que uma média global alta em um benchmark offline não basta para liberar uma atualização de prompt em produção?',
          choices: {
            slice_gate: 'Porque a média oculta quedas severas em fatias críticas (paradoxo de Simpson); é preciso pisos por fatia, asserções determinísticas e CI bloqueante',
            vibe_only: 'Porque testes manuais ad-hoc encontram todas as regressões mais rápido que suítes automatizadas',
            skip_ci: 'Porque portões de CI só devem rodar depois de publicar para 100 % dos usuários',
          },
          successFeedback: 'Na mosca! Pisos por fatia + asserções determinísticas + CI bloqueante barram regressões silenciosas.',
          hintFeedback: 'Compare Apenas Média Global (SLICE REGRESSION!) com Suíte Golden + Pisos por Fatia em 3D.',
        },
      },
      intermediate: {
        summary:
          'A média global sem portão de CI deixou 42 % das regressões escaparem! Ative pisos por fatia, asserções determinísticas e o portão PR bloqueante.',
        codeLines: [
          '# Ativar harness por fatia + asserções determinísticas',
          'harness = EvalHarness(mode="golden_slices", deterministic=True)',
          'report = harness.run(candidate_prompt)',
          'assert report.min_slice_acc >= 0.90 and report.ci_blocking',
          'assert report.slice_catch_rate_pct >= 90',
          'print(f"Catch={report.slice_catch_rate_pct}%, Escaped={report.escaped}%")',
        ],
        challenge: {
          prompt:
            'Parar bugs silenciosos: Ative Suíte Golden + Pisos por Fatia, asserções determinísticas e CI bloqueante (Captura >= 90 %).',
          successFeedback: 'Escudo CI ativo! Asserções de código e pisos por fatia capturam mais de 90 % das regressões.',
          hintFeedback: 'Selecione Suíte Golden + Pisos por Fatia, Asserções Determinísticas e Portão PR Bloqueante.',
        },
      },
      advanced: {
        summary:
          'Feche o flywheel completo: combine Suíte Golden + pisos por fatia, asserções determinísticas, CI bloqueante e amostragem online >= 4 % (EVAL OPTIMAL).',
        codeLines: [
          '# Staff Flywheel de Avaliação Offline + Online',
          'harness = EvalHarness(mode="golden_slices", determ=True, ci_gate=True)',
          'flywheel = OnlineSampler(sample_pct=10, promote_failures_to="golden_v4")',
          'assert not report.silent_slice_bug and report.slice_catch_rate_pct >= 95',
          'assert report.status == "EVAL OPTIMAL"',
          '# 99% de captura em apenas 3.8 min por PR!',
        ],
        challenge: {
          prompt:
            'Flywheel Staff de Evals: Alcance EVAL OPTIMAL (Captura >= 95 %, Amostragem Online >= 4 %, zero bugs silenciosos).',
          successFeedback: 'Flywheel perfeito! Fatias offline, asserções, CI bloqueante e amostragem online atuam em sinergia.',
          hintFeedback: 'Ative Suíte Golden + Pisos por Fatia, Asserções Determinísticas, CI Bloqueante e Online >= 4 %.',
        },
      },
    },
  },
  'llm-as-a-judge': {
    title: 'LLM-as-a-Judge e Calibração de Rubrica',
    summary:
      'Remova vieses de juízes LLM em 3D: rubricas ancoradas 0/1/2, troca de posição A/B, crítica CoT antes do veredito e calibração Cohen κ contra especialistas humanos.',
    params: {
      rubricDesign: {
        label: 'Design da Rubrica',
        options: { 0: 'Escala 1–10 vaga (Ruidosa!)', 1: 'Rubrica ancorada 0/1/2 Pass/Fail' },
      },
      posSwap: {
        label: 'Troca de Posição A/B',
        options: { 0: 'Desligado (34% Viés Posição!)', 1: 'Ligado (A,B) e (B,A) consistentes' },
      },
      cotFirst: {
        label: 'CoT antes do Veredito',
        options: { 0: 'Nota primeiro (Racionalização!)', 1: 'Crítica primeiro → Veredito depois' },
      },
      humanCalib: {
        label: 'Calibração Humana',
        options: { 0: 'Não calibrado', 1: 'Cohen κ vs. 200 rótulos especialistas' },
      },
    },
    architecture: {
      title: 'Juiz LLM Calibrado: Rubrica Ancorada → Troca (A,B)/(B,A) → Crítica CoT → Portão Cohen κ',
      nodes: {
        rubric: { label: 'Rubrica 0/1/2', role: 'Critérios claros contra viés de verbosidade' },
        swap: { label: 'Swap Posição', role: 'Neutraliza 34 % de viés de primazia' },
        cot: { label: 'Crítica CoT', role: 'Extrai evidências antes do veredito' },
        calib: { label: 'Check Cohen κ', role: 'Valida acordo com especialistas humanos' },
        eval: { label: 'Veredito Juiz', role: 'κ >= 0.85 · Viés Pos <= 2 %' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Um juiz LLM ingênuo favorece o candidato A em 34 % (viés de posição) e premia textos longos em +29 % (viés de verbosidade). Troca de posição e Cohen κ são essenciais.',
        codeLines: [
          '# LLM-as-a-Judge sem viés com troca A/B e CoT primeiro',
          'v1 = judge(rubric="anchored_0_1_2", pair=(A, B), cot_first=True)',
          'v2 = judge(rubric="anchored_0_1_2", pair=(B, A), cot_first=True)',
          'verdict = v1 if v1 == flip(v2) else "TIE"  # Zera viés de posição!',
          'kappa = cohen_kappa_score(human_labels, judge_labels)',
          'assert kappa >= 0.85  # Alinhamento comprovado com especialistas!',
        ],
        challenge: {
          prompt:
            'Qual combinação elimina de forma confiável o viés de posição, o viés de verbosidade e o desalinhamento silencioso em um LLM-as-a-Judge?',
          choices: {
            debias_kappa: 'Rubrica ancorada 0/1/2, troca de posição (A,B)/(B,A), crítica CoT antes do veredito e calibração Cohen κ com especialistas',
            scale_100: 'Uma nota aberta de 1 a 100 sem justificativa e ordem fixa (A, B)',
            same_model: 'Usar o mesmo modelo para avaliar suas próprias saídas sem referência humana',
          },
          successFeedback: 'Perfeito! Troca A/B + rubrica ancorada + CoT prévio + Cohen κ tornam o juiz cientificamente confiável.',
          hintFeedback: 'Veja a balança 3D inclinar para A quando a troca de posição está desligada.',
        },
      },
      intermediate: {
        summary:
          'Uma escala 1–10 sem troca derruba Cohen κ para 0.24 com 34 % de viés de posição! Ative a rubrica ancorada e a troca A/B.',
        codeLines: [
          '# Eliminar viés de posição e ruído de rubrica',
          'cfg = JudgeConfig(rubric="anchored_binary", swap_ab=True)',
          'assert cfg.position_bias_pct <= 5',
          'assert cfg.cohen_kappa >= 0.60',
          '# Balança nivelada: viés cai de 34% para 2%!',
          'print(f"Kappa={cfg.cohen_kappa}, PosBias={cfg.position_bias_pct}%")',
        ],
        challenge: {
          prompt:
            'Nivelar a balança: Reduza o viés de posição para <= 5 % e eleve Cohen κ para >= 0.60.',
          successFeedback: 'Excelente! Rubrica ancorada + troca A/B nivelaram a balança judicial.',
          hintFeedback: 'Ative Rubrica ancorada 0/1/2 Pass/Fail e Troca de Posição A/B.',
        },
      },
      advanced: {
        summary:
          'Calibre por completo o juiz de produção: rubrica ancorada, troca A/B, crítica CoT prévia e calibração Cohen κ em 200 rótulos de especialistas (JUDGE CALIBRATED).',
        codeLines: [
          '# Staff LLM-as-a-Judge calibrado (κ >= 0.85)',
          'judge = PairwiseJudge(rubric="0_1_2", swap=True, cot_first=True)',
          'kappa = judge.calibrate_against_sme(gold_200_labels)',
          'assert kappa >= 0.85 and judge.position_bias_pct <= 5',
          'assert judge.status == "JUDGE CALIBRATED"',
          '# Juiz automatizado confiável com κ = 0.91!',
        ],
        challenge: {
          prompt:
            'Calibração Staff do Juiz: Alcance JUDGE CALIBRATED (Cohen κ >= 0.85, Viés Pos <= 5 %, Verbosidade <= 6 %).',
          successFeedback: 'Calibração total! Cohen κ = 0.91 e apenas 2 % de viés de posição prontos para produção.',
          hintFeedback: 'Ative todos os quatro controles: Rubrica ancorada, Troca A/B, CoT prévio e Calibração Humana.',
        },
      },
    },
  },
  'feature-stores-pit-joins': {
    title: 'Feature Stores e Joins Point-in-Time',
    summary:
      'Bloqueie vazamentos temporais na barreira causal 3D: ASOF Point-in-Time Joins (`feature_ts <= label_ts`), paridade offline/online e guarda TTL de 24h.',
    params: {
      joinType: {
        label: 'Tipo de Join Histórico',
        options: { 0: 'JOIN Último Valor (41% Vazamento!)', 1: 'ASOF Point-in-Time JOIN (0% Vazamento)' },
      },
      onlineOfflineSync: {
        label: 'Registro de Features',
        options: { 0: 'Código Train/Serve separado (Skew!)', 1: 'Feature Store Unificado (Redis + WH)' },
      },
      ttlGuard: {
        label: 'TTL de Frescor Online',
        options: { 0: 'Infinito (Valores obsoletos!)', 1: 'Guarda TTL 24h' },
      },
    },
    architecture: {
      title: 'Paridade Feature Store: Log Eventos → ASOF PIT Join → Registro Único → Redis Online KV',
      nodes: {
        source: { label: 'Log Eventos', role: 'Histórico com timestamps event_ts' },
        asof: { label: 'ASOF PIT Join', role: 'Exige feature_ts <= label_ts (0% leak)' },
        reg: { label: 'Registro Único', role: 'Uma definição para Offline e Online' },
        online: { label: 'Redis KV Online', role: '6.5 ms P99 com frescor TTL 24h' },
        eval: { label: 'Portão Paridade', role: 'AUC Offline 0.89 ≈ Prod 0.89' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Um join comum em tabelas atuais vaza eventos futuros no treino (falso AUC offline 0.98 que despenca em prod). O ASOF PIT Join impõe estritamente `feature_ts <= label_ts`.',
        codeLines: [
          '-- ASOF Point-in-Time JOIN bloqueia vazamento do futuro',
          'SELECT l.user_id, l.label_ts, l.churned, f.spend_7d',
          'FROM labels l',
          'ASOF LEFT JOIN user_features f',
          '  ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts',
          '-- Garante 0% de vazamento futuro: AUC offline reflete produção!',
        ],
        challenge: {
          prompt:
            'Por que juntar rótulos históricos com a tabela mutável mais recente cria um AUC offline ilusório de 0.98 que falha em produção?',
          choices: {
            asof_pit: 'Porque vaza eventos futuros após label_ts para o treino; apenas ASOF Point-in-Time Join (feature_ts <= label_ts) e Feature Store unificado garantem paridade',
            latest_join: 'Porque o SQL arredonda colunas numéricas aleatoriamente em joins comuns',
            drop_timestamps: 'Porque todos os timestamps devem ser descartados antes do treino',
          },
          successFeedback: 'Correto! A barreira causal `feature_ts <= label_ts` elimina 100 % dos vazamentos do futuro.',
          hintFeedback: 'Observe a linha vermelha de vazamento cruzando a barreira temporal 3D em JOIN Último Valor.',
        },
      },
      intermediate: {
        summary:
          'O JOIN de último valor vaza 41 % de futuro e o código separado derruba o AUC em produção para 0.56! Ative ASOF PIT Join e o Feature Store unificado.',
        codeLines: [
          '-- Eliminar vazamento temporal e train/serve skew',
          'CREATE MATERIALIZED VIEW feat_spend_7d AS',
          '  SELECT user_id, event_ts AS feature_ts, SUM(amt) OVER (...) FROM tx;',
          '-- ASOF Join no treino + mesma visão materializada no Redis:',
          'SELECT l.*, f.spend_7d FROM labels l',
          'ASOF LEFT JOIN feat_spend_7d f ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts;',
        ],
        challenge: {
          prompt:
            'Corrigir vazamento e skew: Alcance 0 % de vazamento futuro e latência online P99 <= 10 ms.',
          successFeedback: 'Ótimo! ASOF PIT zerou vazamentos e o registro unificado levou o P99 online a 6.5 ms.',
          hintFeedback: 'Selecione ASOF Point-in-Time JOIN e Feature Store Unificado (Redis + WH).',
        },
      },
      advanced: {
        summary:
          'Garanta paridade completa offline/online com frescor validado: ative ASOF PIT Join, Feature Store unificado e Guarda TTL 24h (PIT PARITY OPTIMAL, AUC Prod 0.89).',
        codeLines: [
          '-- Staff Feature Store: ASOF PIT + Materialização Dual + TTL 24h',
          'SELECT l.user_id, l.label_ts, f.spend_7d',
          'FROM labels l ASOF LEFT JOIN feat_spend_7d f',
          '  ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts',
          '  AND l.label_ts - f.feature_ts <= INTERVAL 24 HOUR;',
          '-- Resultado: 0% leak · 0.4% skew · 6.5 ms P99 · AUC Prod 0.89!',
        ],
        challenge: {
          prompt:
            'Paridade Staff de Features: Alcance PIT PARITY OPTIMAL (0 % Vazamento, AUC Prod >= 0.88, P99 <= 10 ms).',
          successFeedback: 'Paridade absoluta! Zero vazamentos, 6.5 ms no Redis e frescor garantido por TTL de 24h.',
          hintFeedback: 'Ative ASOF Point-in-Time JOIN, Feature Store Unificado e Guarda TTL 24h.',
        },
      },
    },
  },
  'drift-detection': {
    title: 'Drift de Dados, Conceito e Embeddings',
    summary:
      'Detecte degradação silenciosa em 3D: compare o manifold de treino aos embeddings ao vivo, calibre limiares PSI sem fadiga de alertas e dispare retreino em malha fechada.',
    params: {
      driftMonitor: {
        label: 'Monitor de Drift',
        options: { 0: 'Desligado (30 dias cego!)', 1: 'Apenas PSI Tabular', 2: 'PSI Tabular + Shift Embeddings' },
      },
      retrainPolicy: {
        label: 'Política de Retreino',
        options: { 0: 'Cron fixo 90 dias (Manual)', 1: 'Malha Fechada por Drift' },
      },
      psiThreshold: { label: 'Limiar de Alerta PSI' },
      shiftSeverity: {
        label: 'Desvio do Tráfego Real',
        options: { 0: 'Desvio sazonal leve', 1: 'Shift severo de conceito e prompts' },
      },
    },
    architecture: {
      title: 'Defesa Drift: Tráfego Vivo → PSI Tabular → Centroide Embeddings Δ → Gatilho → Retreino Fechado',
      nodes: {
        stream: { label: 'Tráfego Prod', role: 'Fluxos tabulares e prompts de usuários' },
        psi: { label: 'PSI Tabular', role: 'Detecta drift numérico a partir de 0.20' },
        embed: { label: 'Shift Embeddings', role: 'Mede distância cosseno sem rótulos (0.5h)' },
        trigger: { label: 'Gatilho', role: 'Inicia rotulagem + retreino sem falsos alertas' },
        retrain: { label: 'Portão Retreino', role: 'Recupera >= 95 % de acurácia via CI' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Modelos degradam silenciosamente conforme usuários e prompts mudam. PSI capta desvios tabulares e o centroide de embeddings detecta drift textual antes mesmo de chegarem rótulos.',
        codeLines: [
          '# PSI Tabular + Distância Cosseno do Centroide de Embeddings',
          'psi = sum((p - q) * log(p / q) for p, q in zip(live_bins, ref_bins))',
          'embed_shift = 1.0 - cosine_sim(live_centroid, train_centroid)',
          'if psi >= 0.20 or embed_shift >= 0.18:',
          '    trigger_retrain_and_golden_eval()  # MTTD 0.5h vs 30 dias!',
          '# Impede degradação silenciosa sem fadiga de alertas.',
        ],
        challenge: {
          prompt:
            'Como detectar em minutos uma mudança súbita de tópicos em consultas LLM (drift de prompts), mesmo antes de existirem rótulos humanos?',
          choices: {
            psi_embed: 'Combinando PSI tabular calibrado (~0.20), monitoramento não supervisionado de centroide de embeddings e retreino em malha fechada',
            wait_tickets: 'Esperando chamados de suporte e um calendário fixo de 90 dias',
            random_retrain: 'Retreinando todo dia sem validação em dados brutos de produção',
          },
          successFeedback: 'Correto! O desvio de embeddings fornece um sinal imediato com 0.5h de MTTD.',
          hintFeedback: 'Observe em 3D o cluster ao vivo se afastar da esfera azul de treino.',
        },
      },
      intermediate: {
        summary:
          'Um limiar PSI alto demais (0.50) sem monitor de embeddings deixou passar o shift severo (MTTD 720h, acurácia 54 %)! Ajuste o limiar para 0.20 e ative PSI + Embeddings.',
        codeLines: [
          '# Calibrar monitor sem cegueira nem fadiga de alertas',
          'monitor = DriftGuard(psi_threshold=0.20, track_embeddings=True)',
          'assert monitor.detected and not monitor.false_alert_risk',
          'assert monitor.mttd_hours <= 1.0',
          '# Detecta desvios de conceito e prompts em 0.5 hora!',
          'print(f"MTTD={monitor.mttd_hours}h, PSI={monitor.live_psi}")',
        ],
        challenge: {
          prompt:
            'Parar a degradação silenciosa: Detecte o desvio com MTTD <= 1.0h e sem fadiga de alertas (Limiar PSI 0.15–0.25).',
          successFeedback: 'Mandou bem! PSI + Shift de Embeddings em 0.20 reduziram o MTTD para 0.5 hora.',
          hintFeedback: 'Escolha PSI Tabular + Shift Embeddings e ajuste o Limiar PSI entre 0.15 e 0.25.',
        },
      },
      advanced: {
        summary:
          'Feche toda a defesa sob shift severo: ative PSI + Embeddings, limiar PSI 0.15–0.25 e retreino automático em malha fechada (DRIFT GUARDED, acurácia >= 95 %).',
        codeLines: [
          '# Staff Defesa em Malha Fechada sob Shift Severo',
          'guard = DriftPipeline(psi_thr=0.20, embed_monitor=True, auto_retrain=True)',
          'assert shift_severity == 1 and guard.mttd_hours <= 1.0',
          'assert guard.recovered_acc_pct >= 94 and guard.status == "DRIFT GUARDED"',
          '# 0.5h MTTD · 95% acurácia recuperada · zero fadiga de alertas!',
          'guard.promote_after_ci_gate()',
        ],
        challenge: {
          prompt:
            'Defesa Staff de Drift: Mantenha Shift Severo ativo e alcance DRIFT GUARDED (MTTD <= 1h, Acurácia >= 94 %).',
          successFeedback: 'Domínio total! Detecção em 30 minutos e recuperação automática para 95 % de acurácia.',
          hintFeedback: 'Mantenha Shift Severo; ative PSI + Shift Embeddings, Malha Fechada e Limiar PSI 0.15–0.25.',
        },
      },
    },
  },
  'shadow-canary-rollouts': {
    title: 'Rollouts Shadow, Canary e A/B',
    summary:
      'Orquestre lançamentos seguros no divisor de tráfego 3D: espelho Shadow escuro (0 % risco), rampas Canary limitadas, redução de variância CUPED e rollback automático em 45s.',
    params: {
      rolloutStrategy: {
        label: 'Estratégia de Rollout',
        options: { 0: 'Corte Big-Bang 100 %!', 1: 'Espelho Shadow → Canary Progressivo' },
      },
      autoRollback: {
        label: 'Rollback Automático',
        options: { 0: 'Manual (40 min de queda!)', 1: 'Rollback Automático 45s' },
      },
      cupedVariance: {
        label: 'Estatística A/B (CUPED)',
        options: { 0: 'Média bruta (14 dias)', 1: 'Covariável CUPED (5 dias · 3× rápido)' },
      },
      canaryPct: { label: 'Fatia Canary Inicial (%)' },
    },
    architecture: {
      title: 'Grafo Seguro de Release: Espelho Shadow → Canary 5% → CUPED → Rollback 45s → Promoção',
      nodes: {
        shadow: { label: 'Espelho Shadow', role: 'Valida latência real com 0 % impacto' },
        canary: { label: 'Canary 5%', role: 'Limita o raio de impacto ao mínimo' },
        cuped: { label: 'Ajuste CUPED', role: 'Reduz variância ~60 % (5d vs 14d)' },
        guard: { label: 'Rollback 45s', role: 'Reverte picos de erro automaticamente' },
        promote: { label: 'Portão Promoção', role: 'Escala com segurança até 100 %' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Um corte Big-Bang de 100 % expõe todos os usuários de imediato. O modo Shadow valida carga real com 0 % de risco antes de um Canary estreito, CUPED e rollback de 45s.',
        codeLines: [
          '# Shadow -> Canary 5% -> CUPED A/B -> Rollback 45s',
          'router.mirror_shadow(candidate_v2)          # 0% raio de impacto!',
          'router.set_canary_weight(0.05)              # Máx 5% tráfego exposto',
          'y_cuped = y - theta * (x_pre - mean(x_pre)) # 3× mais rápido para poder!',
          'if p95_ms > sla_ms or err_rate > 0.01: router.rollback(mttr_s=45)',
          '# Velocidade máxima de entrega com risco mínimo!',
        ],
        challenge: {
          prompt:
            'Por que times de ML combinam espelho Shadow, rampas Canary estreitas, CUPED e rollback automático antes de liberar para 100 %?',
          choices: {
            shadow_canary: 'Shadow testa carga real com 0 % risco, Canary + rollback 45s limita o impacto e CUPED acelera ~3× o poder estatístico A/B',
            big_bang: 'Porque deploys Big-Bang 100 % dispensam telemetria e corrigem falhas sozinhos',
            skip_metrics: 'Porque métricas offline preveem 100 % da latência e do comportamento em produção',
          },
          successFeedback: 'Perfeito! Shadow + Canary 5% + CUPED + rollback 45s unem velocidade e confiabilidade.',
          hintFeedback: 'Compare o corte Big-Bang 100 % aos 3 fluxos do divisor Shadow/Canary em 3D.',
        },
      },
      intermediate: {
        summary:
          'Um Big-Bang sem rollback automático gera 100 % de impacto e 40 minutos de indisponibilidade! Mude para Shadow → Canary <= 10 % com rollback automático de 45s.',
        codeLines: [
          '# Reduzir raio de impacto de 100% para <= 10%',
          'release = ProgressiveRollout(shadow=True, canary_pct=5, auto_rollback=True)',
          'assert release.blast_radius_pct <= 10',
          'assert release.rollback_sec <= 60',
          '# Guardrail automático de 45s protege os usuários!',
          'print(f"Blast={release.blast_radius_pct}%, MTTR={release.rollback_sec}s")',
        ],
        challenge: {
          prompt:
            'Conter o raio de impacto: Reduza o Blast Radius para <= 10 % e o tempo de rollback para <= 60 segundos.',
          successFeedback: 'Rede de segurança ativa! Shadow + Canary <= 10 % + rollback 45s protegem cada release.',
          hintFeedback: 'Ative Espelho Shadow → Canary Progressivo, Rollback Automático 45s e Canary <= 10 %.',
        },
      },
      advanced: {
        summary:
          'Otimize segurança E velocidade de experimentação: combine Shadow → Canary <= 10 %, rollback automático 45s e ajuste CUPED (5 dias vs 14 dias → ROLLOUT OPTIMAL).',
        codeLines: [
          '# Staff Motor de Release: Shadow + 5% Canary + CUPED + Rollback 45s',
          'exp = SafeRelease(shadow=True, canary_pct=5, auto_rollback=True, cuped=True)',
          'assert exp.blast_radius_pct <= 10 and exp.rollback_sec <= 60',
          'assert exp.exp_days_to_power <= 6 and exp.status == "ROLLOUT OPTIMAL"',
          '# 5% impacto · 45s MTTR · 3× mais rapidez em testes A/B!',
          'exp.promote_to_100_pct()',
        ],
        challenge: {
          prompt:
            'Engenharia Staff de Releases: Alcance ROLLOUT OPTIMAL (Impacto <= 10 %, Rollback <= 60s, Poder A/B <= 6 dias).',
          successFeedback: 'Releases de elite! Modelos validados 3× mais rápido com impacto 20× menor.',
          hintFeedback: 'Ative Shadow → Canary, Rollback Automático, CUPED e ajuste Canary <= 10 %.',
        },
      },
    },
  },
  'token-budgets-cost-guardrails': {
    title: 'Orçamentos de Tokens, Cache e Tetos de Custo',
    summary:
      'Bloqueie ataques Denial-of-Wallet 50× no escudo FinOps 3D: cotas por IP e globais, limites de contexto e saída, e cache de prefixos com fallback simbólico elegante.',
    params: {
      rateLimit: {
        label: 'Escudo de Cotas Edge',
        options: { 0: 'Endpoint aberto (Risco DoW!)', 1: '15/min Por-IP + 250/dia Teto Global' },
      },
      tokenBudget: {
        label: 'Limites de Tokens',
        options: { 0: 'Contexto e saída ilimitados', 1: '6 Turnos + max_output + Thinking Cap' },
      },
      cacheFallback: {
        label: 'Cache e Fallback',
        options: { 0: 'HTTP 500 brusco ao atingir teto', 1: 'Cache de Prefixos + Fallback Simbólico' },
      },
      attackSpikeX: { label: 'Pico de Tráfego / Bots (×)' },
    },
    architecture: {
      title: 'Defesa FinOps: Cota IP/Global → Orçamento Tokens → Cache Prefixos → Fallback Simbólico',
      nodes: {
        edge: { label: 'Rate Limit Edge', role: 'Bloqueia ondas de bots 50× antes do LLM' },
        budget: { label: 'Teto de Tokens', role: 'Limita turnos de histórico e tokens de saída' },
        cache: { label: 'Cache Prefixos', role: 'Atende acertos quase a custo zero' },
        fallback: { label: 'Fallback Suave', role: '99.9 % uptime mesmo ao bater o teto' },
        eval: { label: 'Portão FinOps', role: '$4.2/dia sob teto $25 · Zero DoW' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Um endpoint LLM sem teto pode torrar $1.900 em uma noite com um pico 50× de bots (Denial-of-Wallet). Cotas em camadas, limites de tokens e fallback suave salvam custo e uptime.',
        codeLines: [
          '# Escudo FinOps em camadas contra Denial-of-Wallet (DoW)',
          'enforce_edge_limits(per_ip_per_min=15, global_daily_cap=250)',
          'prompt = clamp_history(turns=6); max_output_tokens = 512',
          'if cached := prefix_or_semantic_cache.get(prompt): return cached',
          'if daily_spend >= 25.0: return offline_symbolic_fallback(prompt)',
          '# Segura picos 50× em $4.2/dia mantendo 99.9% de uptime!',
        ],
        challenge: {
          prompt:
            'Como proteger um endpoint público de IA contra uma conta Denial-of-Wallet de $1.900 sem gerar erros HTTP 500 abruptos?',
          choices: {
            layered_caps: 'Com cotas Edge por IP/globais, limites de contexto e saída de tokens, mais cache de prefixos e fallback simbólico offline',
            infinite_retry: 'Com retentativas infinitas no cliente sem limite de taxa e histórico ilimitado',
            open_key: 'Expondo a chave de API no navegador sem teto diário de gastos',
          },
          successFeedback: 'Na mosca! Cotas em camadas + limites de tokens + fallback mantêm custos planos e 99.9 % de uptime.',
          hintFeedback: 'Veja a barra vermelha de gasto perfurar o teto dourado de $25 sem cotas Edge.',
        },
      },
      intermediate: {
        summary:
          'Um pico 50× no endpoint aberto elevou o gasto diário para $1.900! Ative o escudo de cotas Edge e os limites de tokens para ficar abaixo do teto de $25.',
        codeLines: [
          '# Neutralizar Denial-of-Wallet imediatamente',
          'shield = FinOpsShield(per_ip_min=15, global_day=250, clamp_tokens=True)',
          'assert not shield.dow_exposed',
          'assert shield.daily_spend_usd <= 25.0',
          '# Gasto cai de $1.900 para $4.2/dia mesmo com pico 50×!',
          'print(f"Spend=${shield.daily_spend_usd}, DoW={shield.dow_exposed}")',
        ],
        challenge: {
          prompt:
            'Defesa DoW: Bloqueie o ataque 50× (DoW bloqueado e gasto diário <= $25).',
          successFeedback: 'Sangramento estancado! Cotas Edge + limites de tokens derrubaram o gasto para $4.2/dia.',
          hintFeedback: 'Ative 15/min Por-IP + 250/dia Teto Global e 6 Turnos + max_output + Thinking Cap.',
        },
      },
      advanced: {
        summary:
          'Mantenha o pico 50× de bots ativo e conclua o escudo FinOps de produção com cache de prefixos + fallback simbólico para 99.9 % de uptime e $4.2/dia (FINOPS OPTIMAL).',
        codeLines: [
          '# Staff Escudo FinOps sob enxurrada 50× de bots',
          'shield = FinOpsGuard(rate_limit=True, token_budget=True, fallback="symbolic")',
          'assert attack_spike_x >= 50 and shield.daily_spend_usd <= 10.0',
          'assert shield.uptime_pct >= 99.5 and shield.status == "FINOPS OPTIMAL"',
          '# $4.2/dia · 99.9% uptime · zero exposição DoW!',
          'shield.verify_zero_hard_500s()',
        ],
        challenge: {
          prompt:
            'Blindagem FinOps Staff: Mantenha Pico >= 50× e alcance FINOPS OPTIMAL (Gasto <= $10/dia, Uptime >= 99.5 %).',
          successFeedback: 'FinOps impecável! Até uma enxurrada 50× é contida a $4.2/dia com 99.9 % de disponibilidade.',
          hintFeedback: 'Mantenha Pico = 50×; ative Escudo de Cotas Edge, Limites de Tokens e Cache de Prefixos + Fallback Simbólico.',
        },
      },
    },
  },
};
