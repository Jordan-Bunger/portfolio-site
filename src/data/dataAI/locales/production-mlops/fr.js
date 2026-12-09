export default {
  'eval-harnesses': {
    title: 'Harnais d’Évaluation Offline & Online',
    summary:
      'Érigez un bouclier anti-régression en 3D : jeux Golden versionnés, assertions déterministes, planchers par tranche contre le paradoxe de Simpson et portes CI bloquantes.',
    params: {
      evalMode: {
        label: 'Couverture d’Évaluation',
        options: { 0: 'Vibe-Checks Ad-Hoc (Aveugle !)', 1: 'Moyenne Globale Seule (Bug Slice !)', 2: 'Suite Golden + Planchers par Slice' },
      },
      ciGate: {
        label: 'Porte CI de Release',
        options: { 0: 'Informatif (Non bloquant)', 1: 'Porte PR Bloquante' },
      },
      onlineSamplePct: { label: 'Échantillonnage Online → Golden (%)' },
      determChecks: {
        label: 'Assertions Déterministes',
        options: { 0: 'Désactivé (Scores flous seuls)', 1: 'Checks JSON/SQL/Citations' },
      },
    },
    architecture: {
      title: 'Volant d’Éval : Suite Golden → Assertions → Plancher Slice → CI Bloquant → Flywheel Online',
      nodes: {
        golden: { label: 'Suite Golden', role: 'Cas de régression stratifiés par tranche' },
        assert: { label: 'Assertions Code', role: 'Schéma JSON, AST SQL & citations exactes' },
        slice: { label: 'Plancher Slice', role: 'Stoppe les régressions de Simpson' },
        ci: { label: 'CI Bloquant', role: 'Empêche de fusionner un prompt cassé' },
        online: { label: 'Flywheel Online', role: 'Réinjecte les erreurs prod dans Golden' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Une moyenne globale de 91 % masque facilement un effondrement à 34 % sur les requêtes SQL ou non anglophones (paradoxe de Simpson). Imposez un plancher par tranche critique.',
        codeLines: [
          '# Harnais par tranche contre le paradoxe de Simpson',
          'overall = mean(scores)                    # 91% semble rassurant...',
          'by_slice = group_by_slice(scores)         # Tranche SQL à 34% !',
          'assert all(s >= 0.90 for s in by_slice.values())',
          'assert schema_and_citation_checks_pass(outputs)',
          '# Une porte CI bloquante arrête les régressions avant le merge !',
        ],
        challenge: {
          prompt:
            'Pourquoi une moyenne globale élevée sur un benchmark offline ne suffit-elle pas à déployer un prompt en production en toute sécurité ?',
          choices: {
            slice_gate: 'Car la moyenne masque les chutes sur des tranches critiques (paradoxe de Simpson) ; il faut planchers par slice, assertions déterministes et porte CI bloquante',
            vibe_only: 'Car les vérifications manuelles ad-hoc trouvent toutes les régressions plus vite que les suites automatisées',
            skip_ci: 'Car les portes CI ne doivent tourner qu’après le déploiement sur 100 % des utilisateurs',
          },
          successFeedback: 'Exact ! Planchers par tranche + assertions déterministes + CI bloquant stoppent les régressions silencieuses.',
          hintFeedback: 'Comparez Moyenne Globale Seule (SLICE REGRESSION!) à Suite Golden + Planchers par Slice en 3D.',
        },
      },
      intermediate: {
        summary:
          'La moyenne globale sans CI bloquant a laissé passer 42 % de régressions ! Activez les planchers par slice, les assertions déterministes et la porte PR bloquante.',
        codeLines: [
          '# Activer harnais par slice + assertions déterministes',
          'harness = EvalHarness(mode="golden_slices", deterministic=True)',
          'report = harness.run(candidate_prompt)',
          'assert report.min_slice_acc >= 0.90 and report.ci_blocking',
          'assert report.slice_catch_rate_pct >= 90',
          'print(f"Catch={report.slice_catch_rate_pct}%, Escaped={report.escaped}%")',
        ],
        challenge: {
          prompt:
            'Stopper les bugs silencieux : Activez Suite Golden + Planchers par Slice, assertions déterministes et CI bloquant (Capture >= 90 %).',
          successFeedback: 'Bouclier CI actif ! Vos assertions et planchers par slice interceptent plus de 90 % des régressions.',
          hintFeedback: 'Choisissez Suite Golden + Planchers par Slice, Assertions Déterministes et Porte PR Bloquante.',
        },
      },
      advanced: {
        summary:
          'Bouclez le flywheel complet : combinez Suite Golden + planchers par slice, assertions déterministes, CI bloquant et >= 4 % d’échantillonnage online (EVAL OPTIMAL).',
        codeLines: [
          '# Staff Flywheel d’Évaluation Offline + Online',
          'harness = EvalHarness(mode="golden_slices", determ=True, ci_gate=True)',
          'flywheel = OnlineSampler(sample_pct=10, promote_failures_to="golden_v4")',
          'assert not report.silent_slice_bug and report.slice_catch_rate_pct >= 95',
          'assert report.status == "EVAL OPTIMAL"',
          '# 99% de capture en seulement 3.8 min par PR !',
        ],
        challenge: {
          prompt:
            'Flywheel Staff d’Évals : Atteignez EVAL OPTIMAL (Capture >= 95 %, Échantillonnage Online >= 4 %, zéro bug silencieux).',
          successFeedback: 'Flywheel parfait ! Slices offline, assertions, CI bloquant et échantillonnage online fonctionnent de concert.',
          hintFeedback: 'Activez Suite Golden + Planchers par Slice, Assertions Déterministes, CI Bloquant et Online >= 4 %.',
        },
      },
    },
  },
  'llm-as-a-judge': {
    title: 'LLM-as-a-Judge & Calibration de Grille',
    summary:
      'Débiaisez vos juges LLM en 3D : grille ancrée 0/1/2, inversion A/B de position, critique CoT avant verdict et calibration Cohen κ face aux experts humains.',
    params: {
      rubricDesign: {
        label: 'Conception de Grille',
        options: { 0: 'Échelle 1–10 vague (Bruitée !)', 1: 'Grille ancrée 0/1/2 Pass/Fail' },
      },
      posSwap: {
        label: 'Inversion Position A/B',
        options: { 0: 'Désactivé (34% Biais Position !)', 1: 'Actif (A,B) & (B,A) cohérents' },
      },
      cotFirst: {
        label: 'CoT avant Verdict',
        options: { 0: 'Score d’abord (Rationalisation !)', 1: 'Critique d’abord → Verdict ensuite' },
      },
      humanCalib: {
        label: 'Calibration Humaine',
        options: { 0: 'Non calibré', 1: 'Cohen κ vs 200 labels experts' },
      },
    },
    architecture: {
      title: 'Juge LLM Calibré : Grille Ancrée → Inversion (A,B)/(B,A) → Critique CoT → Porte Cohen κ',
      nodes: {
        rubric: { label: 'Grille 0/1/2', role: 'Critères explicites anti-verbosité' },
        swap: { label: 'Swap Position', role: 'Neutralise 34 % de biais de primauté' },
        cot: { label: 'Critique CoT', role: 'Extrait les preuves avant le verdict' },
        calib: { label: 'Check Cohen κ', role: 'Valide l’alignement avec les experts' },
        eval: { label: 'Verdict Juge', role: 'κ >= 0.85 · Biais Pos <= 2 %' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un juge LLM naïf privilégie la réponse A de 34 % (biais de position) et sur-note les réponses longues de +29 % (biais de verbosité). L’inversion A/B et Cohen κ sont indispensables.',
        codeLines: [
          '# LLM-as-a-Judge débiasé avec inversion A/B et CoT d’abord',
          'v1 = judge(rubric="anchored_0_1_2", pair=(A, B), cot_first=True)',
          'v2 = judge(rubric="anchored_0_1_2", pair=(B, A), cot_first=True)',
          'verdict = v1 if v1 == flip(v2) else "TIE"  # Stoppe biais de position !',
          'kappa = cohen_kappa_score(human_labels, judge_labels)',
          'assert kappa >= 0.85  # Accord démontré avec les experts métier !',
        ],
        challenge: {
          prompt:
            'Quelle combinaison élimine de façon fiable le biais de position, le biais de verbosité et la dérive silencieuse d’un LLM-as-a-Judge ?',
          choices: {
            debias_kappa: 'Grille ancrée 0/1/2, inversion de position (A,B)/(B,A), critique CoT avant verdict et calibration Cohen κ face aux experts',
            scale_100: 'Une note libre sur 100 sans explication et un ordre fixe (A, B)',
            same_model: 'Demander au même modèle de noter ses propres sorties sans référence humaine',
          },
          successFeedback: 'Parfait ! Inversion + grille ancrée + CoT préalable + Cohen κ rendent le juge fiable à grande échelle.',
          hintFeedback: 'Observez la balance 3D pencher vers A lorsque l’inversion est désactivée.',
        },
      },
      intermediate: {
        summary:
          'Une grille 1–10 sans inversion fait chuter Cohen κ à 0.24 avec 34 % de biais de position ! Activez la grille ancrée et l’inversion A/B.',
        codeLines: [
          '# Supprimer le biais de position et le bruit de notation',
          'cfg = JudgeConfig(rubric="anchored_binary", swap_ab=True)',
          'assert cfg.position_bias_pct <= 5',
          'assert cfg.cohen_kappa >= 0.60',
          '# La balance s’équilibre : biais réduit de 34% à 2% !',
          'print(f"Kappa={cfg.cohen_kappa}, PosBias={cfg.position_bias_pct}%")',
        ],
        challenge: {
          prompt:
            'Équilibrer la balance : Ramenez le biais de position à <= 5 % et montez Cohen κ à >= 0.60.',
          successFeedback: 'Bravo ! Grille ancrée + inversion A/B ont remis la balance de niveau et divisé le bruit.',
          hintFeedback: 'Activez Grille ancrée 0/1/2 Pass/Fail et Inversion Position A/B.',
        },
      },
      advanced: {
        summary:
          'Calibrez entièrement le juge de production : grille ancrée, inversion A/B, CoT avant verdict et calibration Cohen κ sur 200 labels experts (JUDGE CALIBRATED).',
        codeLines: [
          '# Staff LLM-as-a-Judge calibré (κ >= 0.85)',
          'judge = PairwiseJudge(rubric="0_1_2", swap=True, cot_first=True)',
          'kappa = judge.calibrate_against_sme(gold_200_labels)',
          'assert kappa >= 0.85 and judge.position_bias_pct <= 5',
          'assert judge.status == "JUDGE CALIBRATED"',
          '# Juge automatisé fiable avec κ = 0.91 !',
        ],
        challenge: {
          prompt:
            'Calibration Staff du Juge : Atteignez JUDGE CALIBRATED (Cohen κ >= 0.85, Biais Pos <= 5 %, Verbosité <= 6 %).',
          successFeedback: 'Calibration parfaite ! Cohen κ = 0.91 et seulement 2 % de biais de position.',
          hintFeedback: 'Activez les quatre leviers : Grille ancrée, Inversion A/B, CoT avant verdict et Calibration Humaine.',
        },
      },
    },
  },
  'feature-stores-pit-joins': {
    title: 'Feature Stores & Jointures Point-in-Time',
    summary:
      'Bloquez les fuites temporelles sur la barrière causale 3D : jointures ASOF Point-in-Time (`feature_ts <= label_ts`), parité offline/online et garde-fou TTL 24h.',
    params: {
      joinType: {
        label: 'Type de Jointure Historique',
        options: { 0: 'JOIN Dernière Valeur (41% Fuite !)', 1: 'ASOF Point-in-Time JOIN (0% Fuite)' },
      },
      onlineOfflineSync: {
        label: 'Registre de Features',
        options: { 0: 'Code Train/Serve séparé (Skew !)', 1: 'Feature Store Unifié (Redis + WH)' },
      },
      ttlGuard: {
        label: 'TTL de Fraîcheur Online',
        options: { 0: 'Infini (Valeurs périmées !)', 1: 'Garde-fou TTL 24h' },
      },
    },
    architecture: {
      title: 'Parité Feature Store : Journal Événements → ASOF PIT Join → Registre Unique → Redis Online',
      nodes: {
        source: { label: 'Journal Événements', role: 'Historique horodaté des entités' },
        asof: { label: 'ASOF PIT Join', role: 'Impose feature_ts <= label_ts (0% fuite)' },
        reg: { label: 'Registre Unique', role: 'Une définition pour Offline et Online' },
        online: { label: 'Redis KV Online', role: '6.5 ms P99 avec fraîcheur TTL 24h' },
        eval: { label: 'Porte Parité', role: 'AUC Offline 0.89 ≈ Prod 0.89' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Une jointure classique sur une table courante fait fuiter le futur dans l’entraînement (faux AUC offline 0.98 qui s’effondre en prod). ASOF PIT impose `feature_ts <= label_ts`.',
        codeLines: [
          '-- ASOF Point-in-Time JOIN empêche toute fuite du futur',
          'SELECT l.user_id, l.label_ts, l.churned, f.spend_7d',
          'FROM labels l',
          'ASOF LEFT JOIN user_features f',
          '  ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts',
          '-- Garantit 0% de fuite temporelle : AUC offline = AUC prod !',
        ],
        challenge: {
          prompt:
            'Pourquoi joindre des labels historiques à la table mutable la plus récente donne-t-il un AUC offline artificiel de 0.98 qui échoue en production ?',
          choices: {
            asof_pit: 'Car cela injecte des événements futurs postérieurs à label_ts ; seuls un ASOF Point-in-Time Join (feature_ts <= label_ts) et un Feature Store unifié assurent la parité',
            latest_join: 'Car SQL arrondit aléatoirement les flottants lors d’une jointure classique',
            drop_timestamps: 'Car il faudrait supprimer tous les horodatages avant l’entraînement',
          },
          successFeedback: 'Exact ! La barrière causale `feature_ts <= label_ts` élimine 100 % des fuites du futur.',
          hintFeedback: 'Regardez l’arc rouge traverser la barrière temporelle 3D en mode JOIN Dernière Valeur.',
        },
      },
      intermediate: {
        summary:
          'Le JOIN dernière valeur fuit 41 % d’infos futures et le code séparé fait chuter l’AUC prod à 0.56 ! Activez ASOF PIT Join et le Feature Store unifié.',
        codeLines: [
          '-- Éliminer la fuite temporelle et le train/serve skew',
          'CREATE MATERIALIZED VIEW feat_spend_7d AS',
          '  SELECT user_id, event_ts AS feature_ts, SUM(amt) OVER (...) FROM tx;',
          '-- ASOF Join en training + même vue matérialisée dans Redis :',
          'SELECT l.*, f.spend_7d FROM labels l',
          'ASOF LEFT JOIN feat_spend_7d f ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts;',
        ],
        challenge: {
          prompt:
            'Supprimer fuite & skew : Atteignez 0 % de fuite future et une latence online P99 <= 10 ms.',
          successFeedback: 'Superbe ! ASOF PIT a stoppé les fuites et le registre unique ramène le P99 online à 6.5 ms.',
          hintFeedback: 'Activez ASOF Point-in-Time JOIN et Feature Store Unifié (Redis + WH).',
        },
      },
      advanced: {
        summary:
          'Assurez une parité totale offline/online avec contrôle de fraîcheur : activez ASOF PIT Join, Feature Store unifié et Garde-fou TTL 24h (PIT PARITY OPTIMAL, AUC Prod 0.89).',
        codeLines: [
          '-- Staff Feature Store : ASOF PIT + Matérialisation Duale + TTL 24h',
          'SELECT l.user_id, l.label_ts, f.spend_7d',
          'FROM labels l ASOF LEFT JOIN feat_spend_7d f',
          '  ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts',
          '  AND l.label_ts - f.feature_ts <= INTERVAL 24 HOUR;',
          '-- Résultat : 0% fuite · 0.4% skew · 6.5 ms P99 · AUC Prod 0.89 !',
        ],
        challenge: {
          prompt:
            'Parité Staff Features : Atteignez PIT PARITY OPTIMAL (0 % Fuite, AUC Prod >= 0.88, P99 <= 10 ms).',
          successFeedback: 'Parité absolue ! Zéro fuite, 6.5 ms sur Redis et fraîcheur garantie par TTL 24h.',
          hintFeedback: 'Activez ASOF Point-in-Time JOIN, Feature Store Unifié et Garde-fou TTL 24h.',
        },
      },
    },
  },
  'drift-detection': {
    title: 'Dérive de Données, Concept & Embeddings',
    summary:
      'Détectez la dérive silencieuse en 3D : comparez la variété d’entraînement aux embeddings temps réel, calibrez le seuil PSI sans fatigue d’alertes et déclenchez le réentraînement.',
    params: {
      driftMonitor: {
        label: 'Moniteur de Dérive',
        options: { 0: 'Désactivé (30 jours aveugle !)', 1: 'PSI Tabulaire Seul', 2: 'PSI Tabulaire + Shift Embeddings' },
      },
      retrainPolicy: {
        label: 'Politique de Réentraînement',
        options: { 0: 'Cron fixe 90 jours (Manuel)', 1: 'Boucle Fermée sur Dérive' },
      },
      psiThreshold: { label: 'Seuil d’Alerte PSI' },
      shiftSeverity: {
        label: 'Dérive du Trafic Live',
        options: { 0: 'Variation saisonnière légère', 1: 'Forte dérive concept & prompts' },
      },
    },
    architecture: {
      title: 'Défense Dérive : Trafic Live → PSI Tabulaire → Centroïde Embeddings Δ → Déclencheur → Retrain',
      nodes: {
        stream: { label: 'Trafic Prod', role: 'Flux tabulaires et prompts utilisateurs' },
        psi: { label: 'PSI Tabulaire', role: 'Détecte le drift numérique dès 0.20' },
        embed: { label: 'Shift Embeddings', role: 'Mesure la distance cosinus sans labels (0.5h)' },
        trigger: { label: 'Déclencheur', role: 'Lance labeling + retrain sans faux positifs' },
        retrain: { label: 'Porte Retrain', role: 'Restaure >= 95 % de précision via CI' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Les modèles se dégradent en silence quand les comportements ou prompts évoluent. Le PSI capte les dérives tabulaires et le centroïde d’embeddings détecte les dérives textuelles avant tout label.',
        codeLines: [
          '# PSI Tabulaire + Distance Cosinus du Centroïde d’Embeddings',
          'psi = sum((p - q) * log(p / q) for p, q in zip(live_bins, ref_bins))',
          'embed_shift = 1.0 - cosine_sim(live_centroid, train_centroid)',
          'if psi >= 0.20 or embed_shift >= 0.18:',
          '    trigger_retrain_and_golden_eval()  # MTTD 0.5h vs 30 jours !',
          '# Évite la dégradation silencieuse sans fatigue d’alertes.',
        ],
        challenge: {
          prompt:
            'Comment détecter en quelques minutes une dérive thématique soudaine des requêtes LLM (drift de prompts) sans disposer encore de labels humains ?',
          choices: {
            psi_embed: 'En combinant PSI tabulaire calibré (~0.20), suivi non supervisé du centroïde d’embeddings et réentraînement en boucle fermée',
            wait_tickets: 'En attendant les tickets support et un calendrier fixe tous les 90 jours',
            random_retrain: 'En réentraînant chaque jour sans validation sur des données brutes',
          },
          successFeedback: 'Exact ! Le décalage du centroïde d’embeddings offre un signal immédiat avec 0.5h de MTTD.',
          hintFeedback: 'Regardez le nuage live s’éloigner de la sphère bleue d’entraînement en 3D.',
        },
      },
      intermediate: {
        summary:
          'Un seuil PSI trop haut (0.50) sans suivi d’embeddings a manqué la forte dérive (MTTD 720h, précision 54 %) ! Réglez le seuil à 0.20 et activez PSI + Embeddings.',
        codeLines: [
          '# Calibrer le moniteur (ni aveugle, ni fatiguant)',
          'monitor = DriftGuard(psi_threshold=0.20, track_embeddings=True)',
          'assert monitor.detected and not monitor.false_alert_risk',
          'assert monitor.mttd_hours <= 1.0',
          '# Détecte la dérive concept & prompts en 0.5 heure !',
          'print(f"MTTD={monitor.mttd_hours}h, PSI={monitor.live_psi}")',
        ],
        challenge: {
          prompt:
            'Stopper la dérive silencieuse : Détectez la dérive avec MTTD <= 1.0h sans fatigue d’alertes (Seuil PSI 0.15–0.25).',
          successFeedback: 'Bravo ! PSI + Shift Embeddings à 0.20 ont abaissé le MTTD à 0.5 heure.',
          hintFeedback: 'Choisissez PSI Tabulaire + Shift Embeddings et réglez le Seuil PSI entre 0.15 et 0.25.',
        },
      },
      advanced: {
        summary:
          'Fermez toute la boucle sous forte dérive : activez PSI + Embeddings, seuil PSI 0.15–0.25 et réentraînement automatique en boucle fermée (DRIFT GUARDED, précision >= 95 %).',
        codeLines: [
          '# Staff Défense Boucle Fermée sous Forte Dérive',
          'guard = DriftPipeline(psi_thr=0.20, embed_monitor=True, auto_retrain=True)',
          'assert shift_severity == 1 and guard.mttd_hours <= 1.0',
          'assert guard.recovered_acc_pct >= 94 and guard.status == "DRIFT GUARDED"',
          '# 0.5h MTTD · 95% de précision restaurée · zéro fatigue d’alertes !',
          'guard.promote_after_ci_gate()',
        ],
        challenge: {
          prompt:
            'Défense Staff Dérive : Gardez Forte Dérive active et atteignez DRIFT GUARDED (MTTD <= 1h, Précision >= 94 %).',
          successFeedback: 'Maîtrise totale ! Détection en 30 minutes et restauration automatique à 95 % de précision.',
          hintFeedback: 'Gardez Forte Dérive ; activez PSI + Shift Embeddings, Boucle Fermée et Seuil PSI 0.15–0.25.',
        },
      },
    },
  },
  'shadow-canary-rollouts': {
    title: 'Déploiements Shadow, Canary & A/B',
    summary:
      'Pilotez des mises en prod sûres sur le répartiteur 3D : miroir Shadow sombre (0 % risque), rampes Canary bornées, réduction de variance CUPED et rollback auto 45s.',
    params: {
      rolloutStrategy: {
        label: 'Stratégie de Rollout',
        options: { 0: 'Bascule Big-Bang 100 % !', 1: 'Miroir Shadow → Canary Progressif' },
      },
      autoRollback: {
        label: 'Rollback Automatique',
        options: { 0: 'Manuel (40 min de panne !)', 1: 'Rollback Automatique 45s' },
      },
      cupedVariance: {
        label: 'Statistiques A/B (CUPED)',
        options: { 0: 'Moyenne brute (14 jours)', 1: 'Covariable CUPED (5 jours · 3× rapide)' },
      },
      canaryPct: { label: 'Pourcentage Canary Initial (%)' },
    },
    architecture: {
      title: 'Graphe de Release Sûr : Miroir Shadow → Canary 5% → CUPED → Rollback 45s → Promotion',
      nodes: {
        shadow: { label: 'Miroir Shadow', role: 'Teste latence réelle à 0 % de risque' },
        canary: { label: 'Canary 5%', role: 'Borne strictement le rayon d’impact' },
        cuped: { label: 'Ajustement CUPED', role: 'Réduit la variance ~60 % (5j vs 14j)' },
        guard: { label: 'Rollback 45s', role: 'Annule tout pic d’erreur automatiquement' },
        promote: { label: 'Porte Promotion', role: 'Monte en charge sereinement à 100 %' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Une bascule Big-Bang à 100 % expose instantanément tous les utilisateurs. Le mode Shadow valide la charge réelle à 0 % de risque avant un Canary étroit, CUPED et un rollback 45s.',
        codeLines: [
          '# Shadow -> Canary 5% -> CUPED A/B -> Rollback 45s',
          'router.mirror_shadow(candidate_v2)          # 0% rayon d’impact !',
          'router.set_canary_weight(0.05)              # Max 5% trafic exposé',
          'y_cuped = y - theta * (x_pre - mean(x_pre)) # 3× plus rapide en puissance !',
          'if p95_ms > sla_ms or err_rate > 0.01: router.rollback(mttr_s=45)',
          '# Vélocité maximale pour un risque d’incident minimal !',
        ],
        challenge: {
          prompt:
            'Pourquoi les équipes ML combinent-elles miroir Shadow, rampes Canary étroites, CUPED et rollback automatique avant d’ouvrir à 100 % ?',
          choices: {
            shadow_canary: 'Shadow teste la prod à 0 % de risque, Canary + rollback 45s limite le rayon d’impact et CUPED accélère ~3× la puissance A/B',
            big_bang: 'Car les bascules Big-Bang 100 % n’ont besoin d’aucune télémétrie et s’auto-réparent',
            skip_metrics: 'Car les scores offline prédisent à 100 % la latence et le comportement réel',
          },
          successFeedback: 'Parfait ! Shadow + Canary 5% + CUPED + rollback 45s allient rapidité et sécurité industrielle.',
          hintFeedback: 'Comparez la bascule Big-Bang 100 % au répartiteur 3 voies Shadow/Canary en 3D.',
        },
      },
      intermediate: {
        summary:
          'Un Big-Bang sans rollback auto inflige 100 % de rayon d’impact et 40 minutes de panne ! Passez en Shadow → Canary <= 10 % avec rollback automatique 45s.',
        codeLines: [
          '# Réduire le rayon d’impact de 100% à <= 10%',
          'release = ProgressiveRollout(shadow=True, canary_pct=5, auto_rollback=True)',
          'assert release.blast_radius_pct <= 10',
          'assert release.rollback_sec <= 60',
          '# Le garde-fou 45s protège les utilisateurs automatiquement !',
          'print(f"Blast={release.blast_radius_pct}%, MTTR={release.rollback_sec}s")',
        ],
        challenge: {
          prompt:
            'Maîtriser le rayon d’impact : Réduisez le Blast Radius à <= 10 % et le temps de rollback à <= 60 secondes.',
          successFeedback: 'Filet de sécurité activé ! Shadow + Canary <= 10 % + rollback 45s sécurisent chaque release.',
          hintFeedback: 'Activez Miroir Shadow → Canary Progressif, Rollback Automatique 45s et Canary <= 10 %.',
        },
      },
      advanced: {
        summary:
          'Optimisez sécurité ET vitesse d’expérimentation : combinez Shadow → Canary <= 10 %, rollback auto 45s et CUPED (5 jours au lieu de 14 → ROLLOUT OPTIMAL).',
        codeLines: [
          '# Staff Moteur de Release : Shadow + 5% Canary + CUPED + Rollback 45s',
          'exp = SafeRelease(shadow=True, canary_pct=5, auto_rollback=True, cuped=True)',
          'assert exp.blast_radius_pct <= 10 and exp.rollback_sec <= 60',
          'assert exp.exp_days_to_power <= 6 and exp.status == "ROLLOUT OPTIMAL"',
          '# 5% impact · 45s MTTR · 3× plus rapide en tests A/B !',
          'exp.promote_to_100_pct()',
        ],
        challenge: {
          prompt:
            'Release Engineering Staff : Atteignez ROLLOUT OPTIMAL (Impact <= 10 %, Rollback <= 60s, Puissance A/B <= 6 jours).',
          successFeedback: 'Excellence opérationnelle ! Vos modèles sont validés 3× plus vite avec 20× moins de risque.',
          hintFeedback: 'Activez Shadow → Canary, Rollback Automatique, CUPED et Canary <= 10 %.',
        },
      },
    },
  },
  'token-budgets-cost-guardrails': {
    title: 'Budgets de Tokens, Cache & Plafonds de Coût',
    summary:
      'Repoussez les attaques Denial-of-Wallet 50× sur le bouclier FinOps 3D : quotas IP & globaux, plafonds contexte/sortie et cache de préfixes avec repli symbolique élégant.',
    params: {
      rateLimit: {
        label: 'Bouclier Quotas Edge',
        options: { 0: 'Endpoint ouvert (Risque DoW !)', 1: '15/min Par-IP + 250/jour Global' },
      },
      tokenBudget: {
        label: 'Plafonds de Tokens',
        options: { 0: 'Contexte & sortie illimités', 1: '6 Tours + max_output + Thinking Cap' },
      },
      cacheFallback: {
        label: 'Cache & Repli',
        options: { 0: 'HTTP 500 brutal au plafond', 1: 'Cache Préfixes + Repli Symbolique' },
      },
      attackSpikeX: { label: 'Pic de Trafic / Bots (×)' },
    },
    architecture: {
      title: 'Défense FinOps : Quota IP/Global → Budget Tokens → Cache Préfixes → Repli Symbolique',
      nodes: {
        edge: { label: 'Rate Limit Edge', role: 'Bloque les vagues bots 50× avant le LLM' },
        budget: { label: 'Budget Tokens', role: 'Borne les tours d’historique et la sortie' },
        cache: { label: 'Cache Préfixes', role: 'Sert les réponses fréquentes quasi gratis' },
        fallback: { label: 'Repli Doux', role: '99.9 % uptime même au plafond journalier' },
        eval: { label: 'Porte FinOps', role: '$4.2/jour sous plafond $25 · 0 DoW' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un endpoint LLM non plafonné peut brûler $1 900 en une nuit sous un pic bot 50× (Denial-of-Wallet). Quotas en couches, budgets de tokens et repli doux protègent coût et uptime.',
        codeLines: [
          '# Bouclier FinOps en couches contre Denial-of-Wallet (DoW)',
          'enforce_edge_limits(per_ip_per_min=15, global_daily_cap=250)',
          'prompt = clamp_history(turns=6); max_output_tokens = 512',
          'if cached := prefix_or_semantic_cache.get(prompt): return cached',
          'if daily_spend >= 25.0: return offline_symbolic_fallback(prompt)',
          '# Maintient un pic 50× à $4.2/jour avec 99.9% de disponibilité !',
        ],
        challenge: {
          prompt:
            'Comment protéger un endpoint IA public à la fois contre une facture Denial-of-Wallet de $1 900 et contre des erreurs HTTP 500 brutales ?',
          choices: {
            layered_caps: 'Avec quotas Edge par IP/globaux, limites de contexte et tokens de sortie, plus cache de préfixes et repli symbolique offline',
            infinite_retry: 'Avec des réessais infinis côté client sans limite de débit et un historique illimité',
            open_key: 'En exposant la clé API dans le navigateur sans plafond journalier',
          },
          successFeedback: 'Parfait ! Quotas en couches + budgets de tokens + repli doux stabilisent coûts et 99.9 % d’uptime.',
          hintFeedback: 'Regardez la barre rouge de dépense crever le plafond doré de $25 sans quotas Edge.',
        },
      },
      intermediate: {
        summary:
          'Un pic 50× sur l’endpoint ouvert a fait exploser la dépense à $1 900/jour ! Activez le bouclier de quotas Edge et les plafonds de tokens pour rester sous $25.',
        codeLines: [
          '# Stopper immédiatement le Denial-of-Wallet',
          'shield = FinOpsShield(per_ip_min=15, global_day=250, clamp_tokens=True)',
          'assert not shield.dow_exposed',
          'assert shield.daily_spend_usd <= 25.0',
          '# La facture tombe de $1 900 à $4.2/jour malgré le pic 50× !',
          'print(f"Spend=${shield.daily_spend_usd}, DoW={shield.dow_exposed}")',
        ],
        challenge: {
          prompt:
            'Défense DoW : Bloquez l’attaque 50× (DoW neutralisé, dépense quotidienne <= $25).',
          successFeedback: 'Hémorragie stoppée ! Quotas Edge + plafonds de tokens maintiennent la facture à $4.2/jour.',
          hintFeedback: 'Activez 15/min Par-IP + 250/jour Global et 6 Tours + max_output + Thinking Cap.',
        },
      },
      advanced: {
        summary:
          'Gardez le pic bot 50× actif et complétez le bouclier FinOps de prod avec cache de préfixes + repli symbolique pour 99.9 % d’uptime et $4.2/jour (FINOPS OPTIMAL).',
        codeLines: [
          '# Staff Bouclier FinOps sous vague bot 50×',
          'shield = FinOpsGuard(rate_limit=True, token_budget=True, fallback="symbolic")',
          'assert attack_spike_x >= 50 and shield.daily_spend_usd <= 10.0',
          'assert shield.uptime_pct >= 99.5 and shield.status == "FINOPS OPTIMAL"',
          '# $4.2/jour · 99.9% uptime · zéro exposition DoW !',
          'shield.verify_zero_hard_500s()',
        ],
        challenge: {
          prompt:
            'Durcissement FinOps Staff : Gardez Pic >= 50× et atteignez FINOPS OPTIMAL (Coût <= $10/jour, Uptime >= 99.5 %).',
          successFeedback: 'FinOps irréprochable ! Même un pic 50× reste contenu à $4.2/jour avec 99.9 % de disponibilité.',
          hintFeedback: 'Gardez Pic = 50× ; activez Bouclier Quotas Edge, Plafonds de Tokens et Cache Préfixes + Repli Symbolique.',
        },
      },
    },
  },
};
