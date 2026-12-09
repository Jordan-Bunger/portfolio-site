export default {
  'eval-harnesses': {
    title: 'Arneses de Evaluación Offline y Online',
    summary:
      'Construye escudos contra regresiones en 3D: suites golden versionadas, aserciones deterministas, pisos por segmento contra la paradoja de Simpson y compuertas CI bloqueantes.',
    params: {
      evalMode: {
        label: 'Cobertura de Evaluación',
        options: { 0: 'Pruebas Ad-Hoc (¡A ciegas!)', 1: 'Solo Media Global (¡Bug de Slice!)', 2: 'Suite Golden + Pisos por Slice' },
      },
      ciGate: {
        label: 'Compuerta CI de Release',
        options: { 0: 'Solo Informativa (No bloquea)', 1: 'Compuerta PR Bloqueante' },
      },
      onlineSamplePct: { label: 'Muestreo Online → Golden (%)' },
      determChecks: {
        label: 'Aserciones Deterministas',
        options: { 0: 'Desactivado (Solo puntajes difusos)', 1: 'JSON/SQL/Citas exactas' },
      },
    },
    architecture: {
      title: 'Volante de Evaluación: Suite Golden → Aserciones → Piso por Slice → CI Bloqueante → Muestreo Online',
      nodes: {
        golden: { label: 'Suite Golden', role: 'Casos de regresión estratificados por slice' },
        assert: { label: 'Aserciones Código', role: 'Esquema JSON, AST SQL y citas exactas' },
        slice: { label: 'Piso por Slice', role: 'Evita regresiones por paradoja de Simpson' },
        ci: { label: 'CI Bloqueante', role: 'Impide fusionar prompts defectuosos' },
        online: { label: 'Volante Online', role: 'Promueve fallos reales al set Golden' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un promedio global del 91 % puede ocultar un colapso catastrófico al 34 % en consultas SQL o idiomas minoritarios (paradoja de Simpson). Evalúa cada segmento crítico por separado.',
        codeLines: [
          '# Arnés por segmento contra la paradoja de Simpson',
          'overall = mean(scores)                    # 91% parece seguro...',
          'by_slice = group_by_slice(scores)         # ¡Slice SQL cayó al 34%!',
          'assert all(s >= 0.90 for s in by_slice.values())',
          'assert schema_and_citation_checks_pass(outputs)',
          '# ¡Una compuerta CI bloqueante frena regresiones antes del merge!',
        ],
        challenge: {
          prompt:
            '¿Por qué una media global alta en un benchmark offline no garantiza que un cambio de prompt sea seguro para producción?',
          choices: {
            slice_gate: 'Porque el promedio oculta caídas graves en segmentos críticos (paradoja de Simpson); se requieren pisos por slice, aserciones deterministas y compuerta CI bloqueante',
            vibe_only: 'Porque las pruebas manuales ad-hoc detectan todas las regresiones más rápido que los tests automáticos',
            skip_ci: 'Porque las compuertas CI deben ejecutarse únicamente después de desplegar al 100 % de usuarios',
          },
          successFeedback: '¡Exacto! Pisos por slice + aserciones deterministas + CI bloqueante frenan regresiones silenciosas antes del despliegue.',
          hintFeedback: 'Compara Solo Media Global (SLICE REGRESSION!) con Suite Golden + Pisos por Slice en 3D.',
        },
      },
      intermediate: {
        summary:
          'La media global sin compuerta CI dejó escapar 42 % de las regresiones. Activa pisos por slice, aserciones deterministas y el PR bloqueante.',
        codeLines: [
          '# Activar arnés por slice + aserciones deterministas',
          'harness = EvalHarness(mode="golden_slices", deterministic=True)',
          'report = harness.run(candidate_prompt)',
          'assert report.min_slice_acc >= 0.90 and report.ci_blocking',
          'assert report.slice_catch_rate_pct >= 90',
          'print(f"Catch={report.slice_catch_rate_pct}%, Escaped={report.escaped}%")',
        ],
        challenge: {
          prompt:
            'Detener fallos silenciosos: Activa Suite Golden + Pisos por Slice, aserciones deterministas y CI bloqueante (Captura >= 90 %).',
          successFeedback: '¡Escudo CI activo! Las aserciones de código y los pisos por slice capturan más del 90 % de regresiones.',
          hintFeedback: 'Selecciona Suite Golden + Pisos por Slice y activa Aserciones Deterministas y Compuerta PR Bloqueante.',
        },
      },
      advanced: {
        summary:
          'Cierra el ciclo completo: combina Suite Golden + pisos por slice, aserciones deterministas, CI bloqueante y muestreo online >= 4 % para retroalimentar el set Golden (EVAL OPTIMAL).',
        codeLines: [
          '# Staff Volante de Evaluación Offline + Online',
          'harness = EvalHarness(mode="golden_slices", determ=True, ci_gate=True)',
          'flywheel = OnlineSampler(sample_pct=10, promote_failures_to="golden_v4")',
          'assert not report.silent_slice_bug and report.slice_catch_rate_pct >= 95',
          'assert report.status == "EVAL OPTIMAL"',
          '# ¡99% de captura en solo 3.8 min por PR!',
        ],
        challenge: {
          prompt:
            'Volante Staff de Evals: Logra EVAL OPTIMAL (Captura >= 95 %, Muestreo Online >= 4 %, cero bugs silenciosos).',
          successFeedback: '¡Volante perfecto! Los slices offline, aserciones, CI bloqueante y muestreo online operan en armonía.',
          hintFeedback: 'Activa Suite Golden + Pisos por Slice, Aserciones Deterministas, CI Bloqueante y Muestreo Online >= 4 %.',
        },
      },
    },
  },
  'llm-as-a-judge': {
    title: 'LLM-as-a-Judge y Calibración de Rúbricas',
    summary:
      'Elimina sesgos en jueces LLM en 3D: rúbricas ancladas 0/1/2, intercambio de posición A/B, crítica CoT antes del veredicto y calibración Cohen κ frente a expertos humanos.',
    params: {
      rubricDesign: {
        label: 'Diseño de Rúbrica',
        options: { 0: 'Escala 1–10 vaga (¡Ruidosa!)', 1: 'Rúbrica anclada 0/1/2 Pass/Fail' },
      },
      posSwap: {
        label: 'Intercambio A/B',
        options: { 0: 'Desactivado (¡34% Sesgo Posición!)', 1: 'Activo (A,B) y (B,A) consistentes' },
      },
      cotFirst: {
        label: 'CoT antes del Veredicto',
        options: { 0: 'Puntaje primero (¡Racionalización!)', 1: 'Crítica primero → Veredicto después' },
      },
      humanCalib: {
        label: 'Calibración Humana',
        options: { 0: 'Sin calibrar', 1: 'Cohen κ vs. 200 etiquetas expertas' },
      },
    },
    architecture: {
      title: 'Juez LLM Calibrado: Rúbrica Anclada → Intercambio (A,B)/(B,A) → Crítica CoT → Puerta Cohen κ',
      nodes: {
        rubric: { label: 'Rúbrica 0/1/2', role: 'Criterios claros contra sesgo de verbosidad' },
        swap: { label: 'Swap Posición', role: 'Neutraliza 34 % de sesgo por orden' },
        cot: { label: 'Crítica CoT', role: 'Extrae evidencia antes del token final' },
        calib: { label: 'Check Cohen κ', role: 'Valida acuerdo con expertos humanos' },
        eval: { label: 'Veredicto Juez', role: 'κ >= 0.85 · Sesgo Pos <= 2 %' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un juez LLM ingenuo favorece la opción A un 34 % (sesgo de posición) y premia respuestas largas un +29 % (sesgo de verbosidad). Intercambiar posiciones y medir Cohen κ es esencial.',
        codeLines: [
          '# LLM-as-a-Judge sin sesgos con intercambio A/B y CoT primero',
          'v1 = judge(rubric="anchored_0_1_2", pair=(A, B), cot_first=True)',
          'v2 = judge(rubric="anchored_0_1_2", pair=(B, A), cot_first=True)',
          'verdict = v1 if v1 == flip(v2) else "TIE"  # ¡Anula sesgo de posición!',
          'kappa = cohen_kappa_score(human_labels, judge_labels)',
          'assert kappa >= 0.85  # ¡Acuerdo probado con expertos del dominio!',
        ],
        challenge: {
          prompt:
            '¿Qué diseño elimina de forma fiable el sesgo de posición, el sesgo de verbosidad y la desalineación silenciosa en un LLM-as-a-Judge?',
          choices: {
            debias_kappa: 'Rúbrica anclada 0/1/2, intercambio de posición (A,B)/(B,A), crítica CoT previa al veredicto y calibración Cohen κ con expertos',
            scale_100: 'Una escala abierta de 1 a 100 sin justificación y orden fijo (A, B)',
            same_model: 'Dejar que el mismo modelo califique sus propias salidas sin referencia humana',
          },
          successFeedback: '¡Brillante! Intercambio + rúbrica anclada + CoT previo + Cohen κ convierten al juez en una métrica rigurosa.',
          hintFeedback: 'Observa cómo se inclina la balanza 3D cuando el intercambio A/B está desactivado.',
        },
      },
      intermediate: {
        summary:
          'Una escala 1–10 sin intercambio hunde Cohen κ a 0.24 con 34 % de sesgo de posición. Activa la rúbrica anclada y el intercambio A/B.',
        codeLines: [
          '# Eliminar sesgo de posición y ruido de rúbrica',
          'cfg = JudgeConfig(rubric="anchored_binary", swap_ab=True)',
          'assert cfg.position_bias_pct <= 5',
          'assert cfg.cohen_kappa >= 0.60',
          '# ¡La balanza se nivela y el sesgo cae del 34% al 2%!',
          'print(f"Kappa={cfg.cohen_kappa}, PosBias={cfg.position_bias_pct}%")',
        ],
        challenge: {
          prompt:
            'Nivelar la balanza: Reduce el sesgo de posición a <= 5 % y eleva Cohen κ a >= 0.60.',
          successFeedback: '¡Excelente! La rúbrica anclada y el intercambio A/B nivelaron la balanza judicial.',
          hintFeedback: 'Activa Rúbrica anclada 0/1/2 Pass/Fail e Intercambio A/B.',
        },
      },
      advanced: {
        summary:
          'Calibra completamente el juez de producción: activa rúbrica anclada, intercambio A/B, CoT previo y calibración Cohen κ frente a 200 expertos (JUDGE CALIBRATED).',
        codeLines: [
          '# Staff LLM-as-a-Judge calibrado (κ >= 0.85)',
          'judge = PairwiseJudge(rubric="0_1_2", swap=True, cot_first=True)',
          'kappa = judge.calibrate_against_sme(gold_200_labels)',
          'assert kappa >= 0.85 and judge.position_bias_pct <= 5',
          'assert judge.status == "JUDGE CALIBRATED"',
          '# ¡Juez automatizado fiable con κ = 0.91!',
        ],
        challenge: {
          prompt:
            'Calibración Staff del Juez: Alcanza JUDGE CALIBRATED (Cohen κ >= 0.85, Sesgo Pos <= 5 %, Verbosidad <= 6 %).',
          successFeedback: '¡Calibración total! Cohen κ = 0.91 y apenas 2 % de sesgo de posición listos para producción.',
          hintFeedback: 'Activa los cuatro controles: Rúbrica anclada, Intercambio A/B, CoT previo y Calibración Humana.',
        },
      },
    },
  },
  'feature-stores-pit-joins': {
    title: 'Feature Stores y Joins Point-in-Time',
    summary:
      'Detén fugas temporales en la barrera causal 3D: ASOF Point-in-Time Joins (`feature_ts <= label_ts`), paridad de registro offline/online y guardián TTL de 24h.',
    params: {
      joinType: {
        label: 'Tipo de Join Histórico',
        options: { 0: 'JOIN Último Valor (¡41% Fuga!)', 1: 'ASOF Point-in-Time JOIN (0% Fuga)' },
      },
      onlineOfflineSync: {
        label: 'Registro de Features',
        options: { 0: 'Código Train/Serve separado (¡Skew!)', 1: 'Feature Store Unificado (Redis + WH)' },
      },
      ttlGuard: {
        label: 'TTL de Frescura Online',
        options: { 0: 'Infinito (¡Valores obsoletos!)', 1: 'Guardián TTL 24h' },
      },
    },
    architecture: {
      title: 'Paridad Feature Store: Log Eventos → ASOF PIT Join → Registro Único → Redis Online KV',
      nodes: {
        source: { label: 'Log Eventos', role: 'Historial con marcas temporales event_ts' },
        asof: { label: 'ASOF PIT Join', role: 'Exige feature_ts <= label_ts (0% fuga)' },
        reg: { label: 'Registro Único', role: 'Una lógica para Offline y Online' },
        online: { label: 'Redis KV Online', role: '6.5 ms P99 con frescura TTL 24h' },
        eval: { label: 'Puerta Paridad', role: 'AUC Offline 0.89 ≈ Prod 0.89' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un join estándar sobre tablas actuales filtra datos futuros al entrenamiento (AUC offline falso de 0.98 que falla en producción). ASOF PIT Join exige `feature_ts <= label_ts`.',
        codeLines: [
          '-- ASOF Point-in-Time JOIN bloquea fugas del futuro',
          'SELECT l.user_id, l.label_ts, l.churned, f.spend_7d',
          'FROM labels l',
          'ASOF LEFT JOIN user_features f',
          '  ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts',
          '-- Garantiza 0% fuga futura: el AUC offline refleja producción.',
        ],
        challenge: {
          prompt:
            '¿Por qué unir etiquetas históricas con la tabla mutable más reciente produce un AUC offline engañoso de 0.98 que se desploma en producción?',
          choices: {
            asof_pit: 'Porque filtra eventos futuros posteriores a label_ts; solo un ASOF Point-in-Time Join (feature_ts <= label_ts) y un Feature Store unificado aseguran paridad real',
            latest_join: 'Porque SQL redondea aleatoriamente las columnas numéricas en joins estándar',
            drop_timestamps: 'Porque deben eliminarse todas las fechas antes de entrenar modelos tabulares',
          },
          successFeedback: '¡Exacto! La barrera causal `feature_ts <= label_ts` elimina el 100 % de las fugas del futuro.',
          hintFeedback: 'Observa el arco rojo de fuga atravesando la barrera temporal 3D con JOIN Último Valor.',
        },
      },
      intermediate: {
        summary:
          'El JOIN de último valor filtra 41 % de datos futuros y el código separado baja el AUC en producción a 0.56. Activa ASOF PIT Join y el Feature Store unificado.',
        codeLines: [
          '-- Eliminar fuga temporal y train/serve skew',
          'CREATE MATERIALIZED VIEW feat_spend_7d AS',
          '  SELECT user_id, event_ts AS feature_ts, SUM(amt) OVER (...) FROM tx;',
          '-- ASOF Join en entrenamiento + misma definición en Redis online:',
          'SELECT l.*, f.spend_7d FROM labels l',
          'ASOF LEFT JOIN feat_spend_7d f ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts;',
        ],
        challenge: {
          prompt:
            'Corregir fuga y skew: Alcanza 0 % de fuga futura y latencia online P99 <= 10 ms.',
          successFeedback: '¡Genial! ASOF PIT eliminó las fugas y el registro unificado bajó el P99 online a 6.5 ms.',
          hintFeedback: 'Selecciona ASOF Point-in-Time JOIN y Feature Store Unificado (Redis + WH).',
        },
      },
      advanced: {
        summary:
          'Garantiza paridad total offline/online con frescura garantizada: activa ASOF PIT Join, Feature Store unificado y Guardián TTL 24h (PIT PARITY OPTIMAL, AUC Prod 0.89).',
        codeLines: [
          '-- Staff Feature Store: ASOF PIT + Materialización Dual + TTL 24h',
          'SELECT l.user_id, l.label_ts, f.spend_7d',
          'FROM labels l ASOF LEFT JOIN feat_spend_7d f',
          '  ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts',
          '  AND l.label_ts - f.feature_ts <= INTERVAL 24 HOUR;',
          '-- Resultado: 0% fuga · 0.4% skew · 6.5 ms P99 · AUC Prod 0.89.',
        ],
        challenge: {
          prompt:
            'Paridad Staff de Features: Logra PIT PARITY OPTIMAL (0 % Fuga, AUC Prod >= 0.88, P99 <= 10 ms).',
          successFeedback: '¡Paridad perfecta! Cero fugas, 6.5 ms en Redis y frescura garantizada por TTL de 24h.',
          hintFeedback: 'Activa ASOF Point-in-Time JOIN, Feature Store Unificado y Guardián TTL 24h.',
        },
      },
    },
  },
  'drift-detection': {
    title: 'Drift de Datos, Concepto y Embeddings',
    summary:
      'Detecta degradación silenciosa en 3D: compara el manifold de entrenamiento con embeddings en vivo, calibra umbrales PSI sin fatiga de alertas y automatiza el reentrenamiento.',
    params: {
      driftMonitor: {
        label: 'Monitor de Drift',
        options: { 0: 'Desactivado (¡30 días ciego!)', 1: 'Solo PSI Tabular', 2: 'PSI Tabular + Shift Embeddings' },
      },
      retrainPolicy: {
        label: 'Política de Reentrenamiento',
        options: { 0: 'Cron fijo de 90 días (Manual)', 1: 'Ciclo Cerrado por Drift' },
      },
      psiThreshold: { label: 'Umbral de Alerta PSI' },
      shiftSeverity: {
        label: 'Cambio de Tráfico Real',
        options: { 0: 'Cambio estacional leve', 1: 'Shift severo de concepto y prompts' },
      },
    },
    architecture: {
      title: 'Defensa Drift: Tráfico Vivo → PSI Tabular → Centroide Embeddings Δ → Disparo → Retrain Cerrado',
      nodes: {
        stream: { label: 'Tráfico Prod', role: 'Flujos tabulares y prompts de usuarios' },
        psi: { label: 'PSI Tabular', role: 'Detecta drift numérico con umbral 0.20' },
        embed: { label: 'Shift Embeddings', role: 'Mide distancia coseno sin esperar labels (0.5h)' },
        trigger: { label: 'Disparador', role: 'Activa etiquetado + retrain sin falsas alertas' },
        retrain: { label: 'Puerta Retrain', role: 'Recupera >= 95 % de precisión tras CI' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Los modelos se degradan silenciosamente cuando cambian los usuarios o los prompts. PSI detecta cambios tabulares, mientras que el centroide de embeddings detecta drift textual antes de recibir etiquetas.',
        codeLines: [
          '# PSI Tabular + Distancia Coseno de Centroide de Embeddings',
          'psi = sum((p - q) * log(p / q) for p, q in zip(live_bins, ref_bins))',
          'embed_shift = 1.0 - cosine_sim(live_centroid, train_centroid)',
          'if psi >= 0.20 or embed_shift >= 0.18:',
          '    trigger_retrain_and_golden_eval()  # ¡MTTD 0.5h vs 30 días!',
          '# Evita degradación silenciosa sin fatiga de alertas.',
        ],
        challenge: {
          prompt:
            '¿Cómo detectas un cambio repentino de temas en consultas LLM (drift de prompts) en minutos, antes de tener etiquetas humanas?',
          choices: {
            psi_embed: 'Combinando PSI tabular calibrado (~0.20), monitoreo de centroide de embeddings sin supervisión y reentrenamiento en ciclo cerrado',
            wait_tickets: 'Esperando quejas de soporte técnico y un calendario fijo cada 90 días',
            random_retrain: 'Reentrenando a diario sobre tráfico sin validar y sin pruebas golden',
          },
          successFeedback: '¡Exacto! El desplazamiento de embeddings da una señal inmediata con 0.5h de MTTD.',
          hintFeedback: 'Observa en 3D cómo el clúster en vivo se aleja del manifold azul de entrenamiento.',
        },
      },
      intermediate: {
        summary:
          'Un umbral PSI demasiado alto (0.50) sin monitor de embeddings ignoró el shift severo (MTTD 720h, precisión 54 %). Ajusta el umbral a 0.20 y activa PSI + Embeddings.',
        codeLines: [
          '# Calibrar monitor sin ceguera ni fatiga de alertas',
          'monitor = DriftGuard(psi_threshold=0.20, track_embeddings=True)',
          'assert monitor.detected and not monitor.false_alert_risk',
          'assert monitor.mttd_hours <= 1.0',
          '# ¡Detecta cambios de concepto y prompts en 0.5 horas!',
          'print(f"MTTD={monitor.mttd_hours}h, PSI={monitor.live_psi}")',
        ],
        challenge: {
          prompt:
            'Frenar la degradación silenciosa: Detecta el shift con MTTD <= 1.0h y sin fatiga de alertas (Umbral PSI 0.15–0.25).',
          successFeedback: '¡Excelente! PSI + Shift de Embeddings en umbral 0.20 bajaron el MTTD a 0.5 horas.',
          hintFeedback: 'Elige PSI Tabular + Shift Embeddings y fija el Umbral PSI entre 0.15 y 0.25.',
        },
      },
      advanced: {
        summary:
          'Cierra el bucle completo ante un shift severo: activa PSI + Embeddings, umbral PSI 0.15–0.25 y reentrenamiento automático en ciclo cerrado (DRIFT GUARDED, precisión >= 95 %).',
        codeLines: [
          '# Staff Defensa de Ciclo Cerrado ante Shift Severo',
          'guard = DriftPipeline(psi_thr=0.20, embed_monitor=True, auto_retrain=True)',
          'assert shift_severity == 1 and guard.mttd_hours <= 1.0',
          'assert guard.recovered_acc_pct >= 94 and guard.status == "DRIFT GUARDED"',
          '# ¡0.5h MTTD · 95% precisión recuperada · cero fatiga de alertas!',
          'guard.promote_after_ci_gate()',
        ],
        challenge: {
          prompt:
            'Defensa Staff de Drift: Mantén Shift Severo activo y logra DRIFT GUARDED (MTTD <= 1h, Precisión >= 94 %).',
          successFeedback: '¡Dominado! Tu sistema detecta drift en 30 minutos y recupera el 95 % de precisión automáticamente.',
          hintFeedback: 'Mantén Shift Severo; activa PSI + Shift Embeddings, Ciclo Cerrado por Drift y Umbral PSI 0.15–0.25.',
        },
      },
    },
  },
  'shadow-canary-rollouts': {
    title: 'Despliegues Shadow, Canary y A/B',
    summary:
      'Controla lanzamientos seguros en el divisor de tráfico 3D: espejo Shadow oscuro (0 % riesgo), rampas Canary acotadas, reducción de varianza CUPED y rollback automático en 45s.',
    params: {
      rolloutStrategy: {
        label: 'Estrategia de Rollout',
        options: { 0: 'Corte Big-Bang al 100 %', 1: 'Espejo Shadow → Canary Progresivo' },
      },
      autoRollback: {
        label: 'Rollback Automático',
        options: { 0: 'Manual (¡40 min de caída!)', 1: 'Rollback Automático 45s' },
      },
      cupedVariance: {
        label: 'Estadística A/B (CUPED)',
        options: { 0: 'Media cruda (14 días)', 1: 'Covariable CUPED (5 días · 3× rápido)' },
      },
      canaryPct: { label: 'Porcentaje Canary Inicial (%)' },
    },
    architecture: {
      title: 'Grafo Seguro de Release: Espejo Shadow → 5% Canary → CUPED → Rollback 45s → Promoción',
      nodes: {
        shadow: { label: 'Espejo Shadow', role: 'Prueba latencia real con 0 % impacto' },
        canary: { label: 'Canary 5%', role: 'Acota el radio de impacto al mínimo' },
        cuped: { label: 'Ajuste CUPED', role: 'Reduce varianza ~60 % (5d vs 14d)' },
        guard: { label: 'Rollback 45s', role: 'Revierte picos de error automáticamente' },
        promote: { label: 'Puerta Promoción', role: 'Escala seguro hacia el 100 %' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un corte Big-Bang al 100 % expone a todos los usuarios de golpe. El modo Shadow valida tráfico real con 0 % de riesgo, seguido de un Canary acotado, CUPED y rollback de 45s.',
        codeLines: [
          '# Shadow -> Canary 5% -> CUPED A/B -> Rollback 45s',
          'router.mirror_shadow(candidate_v2)          # ¡0% radio de impacto!',
          'router.set_canary_weight(0.05)              # Máx 5% tráfico expuesto',
          'y_cuped = y - theta * (x_pre - mean(x_pre)) # ¡3× más rápido a poder!',
          'if p95_ms > sla_ms or err_rate > 0.01: router.rollback(mttr_s=45)',
          '# Velocidad de despliegue máxima con impacto mínimo.',
        ],
        challenge: {
          prompt:
            '¿Por qué los equipos de ML combinan espejo Shadow, rampas Canary acotadas, CUPED y rollback automático antes de escalar al 100 %?',
          choices: {
            shadow_canary: 'Shadow prueba carga real con 0 % riesgo, Canary + rollback 45s limita el impacto y CUPED acelera ~3× la significancia A/B',
            big_bang: 'Porque los despliegues Big-Bang al 100 % no necesitan telemetría y corrigen errores solos',
            skip_metrics: 'Porque las métricas offline predicen al 100 % la latencia y el comportamiento en producción',
          },
          successFeedback: '¡Exacto! Shadow + Canary 5% + CUPED + rollback 45s equilibran velocidad y confiabilidad.',
          hintFeedback: 'Compara el corte Big-Bang 100 % con los 3 conductos del divisor Shadow/Canary en 3D.',
        },
      },
      intermediate: {
        summary:
          'El corte Big-Bang sin rollback automático causa 100 % de impacto y 40 minutos de caída. Cambia a Shadow → Canary <= 10 % con rollback automático en 45s.',
        codeLines: [
          '# Reducir radio de impacto de 100% a <= 10%',
          'release = ProgressiveRollout(shadow=True, canary_pct=5, auto_rollback=True)',
          'assert release.blast_radius_pct <= 10',
          'assert release.rollback_sec <= 60',
          '# ¡Guardián automático de 45s protege la experiencia!',
          'print(f"Blast={release.blast_radius_pct}%, MTTR={release.rollback_sec}s")',
        ],
        challenge: {
          prompt:
            'Acotar el impacto: Reduce el radio de impacto a <= 10 % y el tiempo de rollback a <= 60 segundos.',
          successFeedback: '¡Red de seguridad activa! Shadow + Canary <= 10 % + rollback 45s protegen cada release.',
          hintFeedback: 'Activa Espejo Shadow → Canary Progresivo, Rollback Automático 45s y Canary <= 10 %.',
        },
      },
      advanced: {
        summary:
          'Optimiza seguridad Y velocidad experimental: combina Shadow → Canary <= 10 %, rollback automático en 45s y ajuste CUPED (5 días vs 14 días → ROLLOUT OPTIMAL).',
        codeLines: [
          '# Staff Motor de Releases: Shadow + 5% Canary + CUPED + Rollback 45s',
          'exp = SafeRelease(shadow=True, canary_pct=5, auto_rollback=True, cuped=True)',
          'assert exp.blast_radius_pct <= 10 and exp.rollback_sec <= 60',
          'assert exp.exp_days_to_power <= 6 and exp.status == "ROLLOUT OPTIMAL"',
          '# ¡5% impacto · 45s MTTR · 3× más velocidad en pruebas A/B!',
          'exp.promote_to_100_pct()',
        ],
        challenge: {
          prompt:
            'Ingeniería Staff de Releases: Alcanza ROLLOUT OPTIMAL (Impacto <= 10 %, Rollback <= 60s, Poder A/B <= 6 días).',
          successFeedback: '¡Lanzamientos de élite! Modelos validados 3× más rápido y con un impacto 20× menor.',
          hintFeedback: 'Activa Shadow → Canary, Rollback Automático, CUPED y fija Canary <= 10 %.',
        },
      },
    },
  },
  'token-budgets-cost-guardrails': {
    title: 'Presupuestos de Tokens, Caché y Topes de Costo',
    summary:
      'Frena ataques Denial-of-Wallet 50× en el escudo FinOps 3D: cuotas por IP y globales, límites de contexto y salida, y caché de prefijos con respaldo simbólico elegante.',
    params: {
      rateLimit: {
        label: 'Escudo de Cuotas Edge',
        options: { 0: 'Endpoint abierto (¡Riesgo DoW!)', 1: '15/min Por-IP + 250/día Tope Global' },
      },
      tokenBudget: {
        label: 'Límites de Tokens',
        options: { 0: 'Contexto y salida ilimitados', 1: '6 Turnos + max_output + Thinking Cap' },
      },
      cacheFallback: {
        label: 'Caché y Fallback',
        options: { 0: 'HTTP 500 brusco al topar cuota', 1: 'Caché de Prefijos + Respaldo Simbólico' },
      },
      attackSpikeX: { label: 'Pico de Tráfico / Bots (×)' },
    },
    architecture: {
      title: 'Defensa FinOps: Cuota IP/Global → Presupuesto Tokens → Caché Prefijos → Fallback Simbólico',
      nodes: {
        edge: { label: 'Rate Limit Edge', role: 'Bloquea oleadas de bots 50× antes del LLM' },
        budget: { label: 'Tope de Tokens', role: 'Acota turnos de historial y tokens de salida' },
        cache: { label: 'Caché Prefijos', role: 'Sirve respuestas repetidas casi gratis' },
        fallback: { label: 'Fallback Suave', role: '99.9 % uptime incluso al llegar al tope' },
        eval: { label: 'Puerta FinOps', role: '$4.2/día bajo techo $25 · Cero DoW' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un endpoint LLM sin límites puede quemar $1,900 en una noche ante un pico 50× de bots (Denial-of-Wallet). Cuotas escalonadas, topes de tokens y fallback suave protegen presupuesto y disponibilidad.',
        codeLines: [
          '# Escudo FinOps en capas contra Denial-of-Wallet (DoW)',
          'enforce_edge_limits(per_ip_per_min=15, global_daily_cap=250)',
          'prompt = clamp_history(turns=6); max_output_tokens = 512',
          'if cached := prefix_or_semantic_cache.get(prompt): return cached',
          'if daily_spend >= 25.0: return offline_symbolic_fallback(prompt)',
          '# ¡Mantiene picos 50× en $4.2/día con 99.9% de disponibilidad!',
        ],
        challenge: {
          prompt:
            '¿Cómo proteges un endpoint público de IA frente a una factura Denial-of-Wallet de $1,900 sin provocar errores HTTP 500 bruscos?',
          choices: {
            layered_caps: 'Con cuotas Edge por IP/globales, límites de contexto y tokens de salida, más caché de prefijos y respaldo simbólico elegante',
            infinite_retry: 'Con reintentos infinitos desde el cliente sin límite de tasa e historial sin tope',
            open_key: 'Incluyendo la clave API en el navegador sin presupuesto diario',
          },
          successFeedback: '¡Perfecto! Cuotas en capas + límites de tokens + fallback mantienen costos bajos y 99.9 % de uptime.',
          hintFeedback: 'Observa cómo la barra roja de gasto perfora el techo dorado de $25 sin cuotas Edge.',
        },
      },
      intermediate: {
        summary:
          'Un pico 50× en el endpoint abierto disparó el gasto diario a $1,900. Activa el escudo de cuotas Edge y los límites de tokens para permanecer bajo el techo de $25.',
        codeLines: [
          '# Neutralizar Denial-of-Wallet de inmediato',
          'shield = FinOpsShield(per_ip_min=15, global_day=250, clamp_tokens=True)',
          'assert not shield.dow_exposed',
          'assert shield.daily_spend_usd <= 25.0',
          '# ¡El gasto cae de $1,900 a $4.2 diarios incluso bajo pico 50×!',
          'print(f"Spend=${shield.daily_spend_usd}, DoW={shield.dow_exposed}")',
        ],
        challenge: {
          prompt:
            'Defensa DoW: Bloquea el ataque 50× (sin exposición DoW y gasto diario <= $25).',
          successFeedback: '¡Hemorragia detenida! Las cuotas Edge y topes de tokens bajaron el gasto a $4.2 diarios.',
          hintFeedback: 'Activa 15/min Por-IP + 250/día Tope Global y 6 Turnos + max_output + Thinking Cap.',
        },
      },
      advanced: {
        summary:
          'Mantén el pico 50× de bots activo y completa el escudo FinOps de producción con caché de prefijos + respaldo simbólico para 99.9 % de uptime y $4.2/día (FINOPS OPTIMAL).',
        codeLines: [
          '# Staff Escudo FinOps bajo inundación de bots 50×',
          'shield = FinOpsGuard(rate_limit=True, token_budget=True, fallback="symbolic")',
          'assert attack_spike_x >= 50 and shield.daily_spend_usd <= 10.0',
          'assert shield.uptime_pct >= 99.5 and shield.status == "FINOPS OPTIMAL"',
          '# ¡$4.2/día de gasto · 99.9% uptime · cero riesgo DoW!',
          'shield.verify_zero_hard_500s()',
        ],
        challenge: {
          prompt:
            'Endurecimiento FinOps Staff: Mantén Pico >= 50× y alcanza FINOPS OPTIMAL (Gasto <= $10/día, Uptime >= 99.5 %).',
          successFeedback: '¡FinOps impecable! Incluso una oleada 50× rebota a $4.2/día manteniendo 99.9 % de uptime.',
          hintFeedback: 'Mantén Pico = 50×; activa Escudo Edge, Límites de Tokens y Caché de Prefijos + Respaldo Simbólico.',
        },
      },
    },
  },
};
