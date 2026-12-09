export default {
  'eval-harnesses': {
    title: 'Offline- & Online-Eval-Harnesses',
    summary:
      'Errichte Regressions-Schutzschilde in 3D: versionierte Golden-Sets, deterministische Checks, per-Slice-Untergrenzen gegen das Simpson-Paradoxon und blockierende CI-Release-Gates.',
    params: {
      evalMode: {
        label: 'Eval-Abdeckung',
        options: { 0: 'Ad-hoc Vibe-Checks (Blind!)', 1: 'Nur Gesamtdurchschnitt (Slice-Bug!)', 2: 'Golden-Suite + Per-Slice-Floors' },
      },
      ciGate: {
        label: 'CI-Release-Gate',
        options: { 0: 'Nur Hinweis (Nicht blockierend)', 1: 'Blockierendes PR-Gate' },
      },
      onlineSamplePct: { label: 'Online-Sampling → Golden (%)' },
      determChecks: {
        label: 'Deterministische Assertions',
        options: { 0: 'Aus (Nur Fuzzy-Scores)', 1: 'JSON/SQL/Zitations-Checks' },
      },
    },
    architecture: {
      title: 'Eval-Harness-Flywheel: Golden-Suite → Deterministische Checks → Per-Slice-Floor → CI-Gate → Online-Sampling',
      nodes: {
        golden: { label: 'Golden-Suite', role: 'Versionierte Regressionsfälle nach Slice' },
        assert: { label: 'Code-Assertions', role: 'JSON-Schema, SQL-AST & exakte Zitate' },
        slice: { label: 'Slice-Untergrenze', role: 'Stoppt Simpson-Paradoxon-Regressionen' },
        ci: { label: 'Blockierendes CI', role: 'Verhindert defekte Prompt-Merges' },
        online: { label: 'Online-Flywheel', role: 'Speist Prod-Fehler ins Golden-Set zurück' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Ein hoher Gesamtdurchschnitt (91 %) versteckt oft katastrophale Einbrüche auf kritischen Teilmengen wie SQL-Tool- oder Nicht-Englisch-Anfragen (Simpson-Paradoxon).',
        codeLines: [
          '# Per-Slice Eval-Harness schützt kritische Minderheits-Slices',
          'overall = mean(scores)                    # 91% sieht gut aus...',
          'by_slice = group_by_slice(scores)         # SQL-Slice fiel auf 34%!',
          'assert all(s >= 0.90 for s in by_slice.values())',
          'assert schema_and_citation_checks_pass(outputs)',
          '# Blockierendes CI-Gate verhindert stilles Ausrollen von Regressionen!',
        ],
        challenge: {
          prompt:
            'Warum reicht ein hoher Gesamtdurchschnitt auf einem Offline-Benchmark nicht aus, um ein LLM-Prompt-Update sicher in Produktion auszurollen?',
          choices: {
            slice_gate: 'Weil Gesamtwerte stille Einbrüche auf kritischen Teilmengen (Simpson-Paradoxon) verbergen; nötig sind Per-Slice-Floors, deterministische Checks & blockierende CI-Gates',
            vibe_only: 'Weil manuelle Ad-hoc-Vibe-Checks jede mögliche Prompt-Regression schneller finden als automatische Tests',
            skip_ci: 'Weil CI-Gates erst nach dem Deployment auf 100 % der Nutzer ausgeführt werden sollten',
          },
          successFeedback: 'Volltreffer! Per-Slice-Floors + deterministische Assertions + blockierende CI-Gates stoppen stille Regressionen vor dem Merge!',
          hintFeedback: 'Vergleiche Nur Gesamtdurchschnitt (SLICE REGRESSION!) mit Golden-Suite + Per-Slice-Floors!',
        },
      },
      intermediate: {
        summary:
          'Nur Gesamtdurchschnitt ohne CI-Gate ließ 42 % der Regressionen durchrutschen! Aktiviere Per-Slice-Floors, deterministische Assertions und das blockierende PR-Gate.',
        codeLines: [
          '# Eval-Harness mit Per-Slice-Floor + deterministischen Assertions',
          'harness = EvalHarness(mode="golden_slices", deterministic=True)',
          'report = harness.run(candidate_prompt)',
          'assert report.min_slice_acc >= 0.90 and report.ci_blocking',
          'assert report.slice_catch_rate_pct >= 90',
          'print(f"Catch={report.slice_catch_rate_pct}%, Escaped={report.escaped}%")',
        ],
        challenge: {
          prompt:
            'Stille Slice-Bugs stoppen: Aktiviere Golden-Suite + Per-Slice-Floors, deterministische Assertions und das blockierende CI-Gate (Catch >= 90 %).',
          successFeedback: 'CI-Schutzschild aktiv! Deterministische Checks + Per-Slice-Floors fangen über 90 % der Regressionen ab.',
          hintFeedback: 'Setze Eval-Abdeckung auf Golden-Suite + Per-Slice-Floors und aktiviere Deterministische Assertions & Blockierendes PR-Gate.',
        },
      },
      advanced: {
        summary:
          'Schließe den Regelkreis: verbinde Golden-Suite + Per-Slice-Floors, deterministische Checks, blockierendes CI-Gate und >= 4 % Online-Sampling zum kontinuierlichen Golden-Flywheel (EVAL OPTIMAL).',
        codeLines: [
          '# Staff Geschlossenes Offline + Online Eval-Flywheel',
          'harness = EvalHarness(mode="golden_slices", determ=True, ci_gate=True)',
          'flywheel = OnlineSampler(sample_pct=10, promote_failures_to="golden_v4")',
          'assert not report.silent_slice_bug and report.slice_catch_rate_pct >= 95',
          'assert report.status == "EVAL OPTIMAL"',
          '# 99% Catch-Rate mit nur 3.8 min PR-Check-Laufzeit!',
        ],
        challenge: {
          prompt:
            'Staff Eval-Flywheel: Erreiche EVAL OPTIMAL (>= 95 % Catch-Rate, Online-Sampling >= 4 %, null stille Slice-Bugs)!',
          successFeedback: 'Perfektes Eval-Flywheel! Offline-Slices, Code-Assertions, CI-Gates und Online-Sampling arbeiten nahtlos zusammen!',
          hintFeedback: 'Aktiviere Golden-Suite + Per-Slice-Floors, Deterministische Assertions, Blockierendes PR-Gate und Online-Sampling >= 4 %.',
        },
      },
    },
  },
  'llm-as-a-judge': {
    title: 'LLM-as-a-Judge & Rubrik-Kalibrierung',
    summary:
      'Entzerre automatisierte LLM-Juroren in 3D: verankerte 0/1/2-Rubriken, A/B-Positionstausch, CoT-Kritik vor dem Urteil und Cohen-κ-Kalibrierung gegen menschliche Experten.',
    params: {
      rubricDesign: {
        label: 'Rubrik-Design',
        options: { 0: 'Vage 1–10 Skala (Verrauscht!)', 1: 'Verankerte 0/1/2 Pass/Fail-Rubrik' },
      },
      posSwap: {
        label: 'A/B-Positionstausch',
        options: { 0: 'Aus (34% Positions-Bias!)', 1: 'An (A,B) & (B,A) konsistent' },
      },
      cotFirst: {
        label: 'CoT vor Urteil',
        options: { 0: 'Zahl zuerst (Rationalisierung!)', 1: 'Kritik zuerst → Urteil danach' },
      },
      humanCalib: {
        label: 'Experten-Kalibrierung',
        options: { 0: 'Unkalibriert', 1: 'Cohen-κ vs. 200 Experten-Labels' },
      },
    },
    architecture: {
      title: 'Kalibrierter LLM-Judge: Verankerte Rubrik → (A,B)/(B,A) Tausch → CoT-Kritik → Cohen-κ-Gate',
      nodes: {
        rubric: { label: '0/1/2 Rubrik', role: 'Explizite Kriterien gegen Verbosity-Bias' },
        swap: { label: 'Positions-Tausch', role: 'Neutralisiert 34 % Primacy-Verzerrung' },
        cot: { label: 'CoT-Kritik', role: 'Extrahiert Belege vor dem Verdict-Token' },
        calib: { label: 'Cohen-κ Check', role: 'Validiert Übereinstimmung mit Experten' },
        eval: { label: 'Judge-Verdict', role: 'κ >= 0.85 · Pos-Bias <= 2 %' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Naive LLM-Judges bevorzugen Antwort A um 34 % (Positions-Bias) und belohnen ausufernde Texte um +29 % (Verbosity-Bias). Entzerrung und Cohen-κ-Messung sind unverzichtbar.',
        codeLines: [
          '# Verzerrungsfreier LLM-as-a-Judge mit Positionstausch & CoT',
          'v1 = judge(rubric="anchored_0_1_2", pair=(A, B), cot_first=True)',
          'v2 = judge(rubric="anchored_0_1_2", pair=(B, A), cot_first=True)',
          'verdict = v1 if v1 == flip(v2) else "TIE"  # Stoppt Positions-Bias!',
          'kappa = cohen_kappa_score(human_labels, judge_labels)',
          'assert kappa >= 0.85  # Belegte Ausrichtung an menschlichen Experten!',
        ],
        challenge: {
          prompt:
            'Welche Kombination verhindert zuverlässig Positions-Bias, Verbosity-Bias und stille Fehlausrichtung bei einem LLM-as-a-Judge?',
          choices: {
            debias_kappa: 'Verankerte 0/1/2-Rubrik, (A,B)/(B,A)-Positionstausch, CoT-Kritik vor dem Urteil und Cohen-κ-Kalibrierung gegen Experten-Labels',
            scale_100: 'Eine offene 1–100-Skala ohne Begründung und eine feste Reihenfolge (A, B)',
            same_model: 'Dasselbe Modell seine eigenen Antworten ohne menschliche Referenz bewerten lassen',
          },
          successFeedback: 'Genau richtig! Positionstausch + verankerte Rubrik + CoT-first + Cohen-κ machen LLM-Judges wissenschaftlich belastbar!',
          hintFeedback: 'Sieh dir an, wie die 3D-Waage bei Aus (34% Positions-Bias!) kippt und sich beim Tausch ausbalanciert!',
        },
      },
      intermediate: {
        summary:
          'Eine vage 1–10-Skala ohne Positionstausch drückt Cohen-κ auf 0.24 und lässt 34 % Positions-Bias zu! Aktiviere die verankerte Rubrik und den A/B-Positionstausch.',
        codeLines: [
          '# Positions- und Rubrik-Bias beseitigen',
          'cfg = JudgeConfig(rubric="anchored_binary", swap_ab=True)',
          'assert cfg.position_bias_pct <= 5',
          'assert cfg.cohen_kappa >= 0.60',
          '# Waage balanciert aus: Primacy-Bias sinkt von 34% auf 2%!',
          'print(f"Kappa={cfg.cohen_kappa}, PosBias={cfg.position_bias_pct}%")',
        ],
        challenge: {
          prompt:
            'Waage ausbalancieren: Senke Positions-Bias auf <= 5 % und hebe Cohen-κ auf >= 0.60.',
          successFeedback: 'Stark! Positionstausch + verankerte Rubrik brachten die Waage ins Gleichgewicht und halbierten das Rauschen.',
          hintFeedback: 'Aktiviere Verankerte 0/1/2 Pass/Fail-Rubrik und A/B-Positionstausch.',
        },
      },
      advanced: {
        summary:
          'Kalibriere den Produktions-Judge vollständig: aktiviere verankerte Rubrik, Positionstausch, CoT-Kritik vor dem Urteil und Cohen-κ-Kalibrierung gegen 200 Experten-Labels (JUDGE CALIBRATED).',
        codeLines: [
          '# Staff Kalibrierter LLM-as-a-Judge (κ >= 0.85)',
          'judge = PairwiseJudge(rubric="0_1_2", swap=True, cot_first=True)',
          'kappa = judge.calibrate_against_sme(gold_200_labels)',
          'assert kappa >= 0.85 and judge.position_bias_pct <= 5',
          'assert judge.status == "JUDGE CALIBRATED"',
          '# Vertrauenswürdiger skalierbarer Judge mit κ = 0.91!',
        ],
        challenge: {
          prompt:
            'Staff Judge-Kalibrierung: Erreiche JUDGE CALIBRATED (Cohen κ >= 0.85, Pos-Bias <= 5 %, Verbosity <= 6 %)!',
          successFeedback: 'Volle Kalibrierung! Cohen κ = 0.91 und nur 2 % Positions-Bias — einsatzbereit für skalierte AI-Evals!',
          hintFeedback: 'Aktiviere alle vier Schalter: Verankerte Rubrik, Positionstausch, CoT vor Urteil und Experten-Kalibrierung.',
        },
      },
    },
  },
  'feature-stores-pit-joins': {
    title: 'Feature Stores & Point-in-Time Joins',
    summary:
      'Blockiere Zeitreise-Datenlecks an der 3D-Kausalitätsbarriere: ASOF Point-in-Time Joins (`feature_ts <= label_ts`), Offline/Online-Registry-Parität und 24h-TTL-Frischewächter.',
    params: {
      joinType: {
        label: 'Historischer Join-Typ',
        options: { 0: 'Latest-Value JOIN (41% Leak!)', 1: 'ASOF Point-in-Time JOIN (0% Leak)' },
      },
      onlineOfflineSync: {
        label: 'Feature-Registry',
        options: { 0: 'Getrennter Train/Serve-Code (Skew!)', 1: 'Einheitlicher Feature Store (Redis + WH)' },
      },
      ttlGuard: {
        label: 'Online-Frische-TTL',
        options: { 0: 'Unbegrenzt (Veraltete Zombie-Werte!)', 1: '24h TTL Frischewächter' },
      },
    },
    architecture: {
      title: 'Feature Store Parität: Event-Log → ASOF PIT Join → Einheitliche Registry → Online Redis KV',
      nodes: {
        source: { label: 'Event- & Label-Log', role: 'Zeitgestempelte Entity-Historie' },
        asof: { label: 'ASOF PIT Join', role: 'Erzwingt feature_ts <= label_ts (0% Leak)' },
        reg: { label: 'Feature-Registry', role: 'Eine Definition für Offline & Online' },
        online: { label: 'Online Redis KV', role: '6.5 ms P99 mit 24h-TTL-Guard' },
        eval: { label: 'Paritäts-Gate', role: 'Offline 0.89 ≈ Prod 0.89 AUC' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Ein normaler Join auf aktuelle Tabellen leakt zukünftige Ereignisse ins Training (Fake 0.98 Offline-AUC, Absturz in Prod!). Ein ASOF Point-in-Time Join wählt strikt `feature_ts <= label_ts`.',
        codeLines: [
          '-- Point-in-Time ASOF JOIN verhindert Zeitreise-Leakage',
          'SELECT l.user_id, l.label_ts, l.churned, f.spend_7d',
          'FROM labels l',
          'ASOF LEFT JOIN user_features f',
          '  ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts',
          '-- Garantiert 0% Zukunftsleck: Offline-AUC entspricht Prod-AUC!',
        ],
        challenge: {
          prompt:
            'Warum erzeugt ein normaler Join auf die aktuelle Feature-Tabelle oft eine scheinbar perfekte 0.98 Offline-AUC, während das Modell in Produktion zusammenbricht?',
          choices: {
            asof_pit: 'Er leakt zukünftige Ereignisse nach label_ts ins Training; nur ein ASOF Point-in-Time Join (feature_ts <= label_ts) plus einheitlicher Feature Store sichert Prod-Parität',
            latest_join: 'Weil SQL-Datenbanken beim neuesten Join alle numerischen Spalten zufällig runden',
            drop_timestamps: 'Weil Zeitstempel beim Training komplett entfernt werden sollten, damit das Modell zeitlos lernt',
          },
          successFeedback: 'Korrekt! Die Kausalitätsbarriere `feature_ts <= label_ts` stoppt 100 % des Zukunftslecks!',
          hintFeedback: 'Beobachte die rote Leckage-Linie über die 3D-Zeitbarriere bei Latest-Value JOIN!',
        },
      },
      intermediate: {
        summary:
          'Der Latest-Value JOIN leakt 41 % Zukunftsdaten und getrennter Serve-Code drückt Prod-AUC auf 0.56! Aktiviere ASOF PIT Join und den einheitlichen Feature Store.',
        codeLines: [
          '-- Zeitreise-Leakage & Train/Serve-Skew beseitigen',
          'CREATE MATERIALIZED VIEW feat_spend_7d AS',
          '  SELECT user_id, event_ts AS feature_ts, SUM(amt) OVER (...) FROM tx;',
          '-- ASOF Join für Training + dieselbe View in Online Redis KV:',
          'SELECT l.*, f.spend_7d FROM labels l',
          'ASOF LEFT JOIN feat_spend_7d f ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts;',
        ],
        challenge: {
          prompt:
            'Leakage & Skew beheben: Erreiche 0 % Future-Leak und Online P99 <= 10 ms.',
          successFeedback: 'Perfekt! ASOF PIT Join eliminierte das Zukunftsleck und die einheitliche Registry brachte Online-P99 auf 6.5 ms.',
          hintFeedback: 'Wähle ASOF Point-in-Time JOIN und Einheitlicher Feature Store (Redis + WH).',
        },
      },
      advanced: {
        summary:
          'Sichere vollständige Offline/Online-Parität inklusive Frischewächter: aktiviere ASOF PIT Join, einheitlichen Feature Store und 24h-TTL-Guard (PIT PARITY OPTIMAL, Prod-AUC 0.89).',
        codeLines: [
          '-- Staff Feature Store: ASOF PIT + Dual Materialization + 24h TTL',
          'SELECT l.user_id, l.label_ts, f.spend_7d',
          'FROM labels l ASOF LEFT JOIN feat_spend_7d f',
          '  ON l.user_id = f.user_id AND f.feature_ts <= l.label_ts',
          '  AND l.label_ts - f.feature_ts <= INTERVAL 24 HOUR;',
          '-- Ergebnis: 0% Leak · 0.4% Skew · 6.5 ms P99 · Prod AUC 0.89!',
        ],
        challenge: {
          prompt:
            'Staff Feature-Parität: Erreiche PIT PARITY OPTIMAL (0 % Leak, Prod-AUC >= 0.88, P99 <= 10 ms)!',
          successFeedback: 'Vollständige Train/Serve-Parität! Null Leckage, 6.5 ms Redis-P99 und 24h-Frischegarantie!',
          hintFeedback: 'Aktiviere ASOF Point-in-Time JOIN, Einheitlicher Feature Store und 24h TTL Frischewächter.',
        },
      },
    },
  },
  'drift-detection': {
    title: 'Daten-, Konzept- & Embedding-Drift',
    summary:
      'Erkenne stillen Modellverfall in 3D: vergleiche Trainings-Manifold mit wandernden Live-Embeddings, kalibriere PSI-Schwellen ohne Alert-Fatigue und starte geschlossene Retraining-Schleifen.',
    params: {
      driftMonitor: {
        label: 'Drift-Monitor',
        options: { 0: 'Aus (30 Tage stiller Verfall!)', 1: 'Nur Tabular PSI', 2: 'Tabular PSI + Embedding-Shift' },
      },
      retrainPolicy: {
        label: 'Retraining-Richtlinie',
        options: { 0: 'Fester 90-Tage-Cron (Manuell)', 1: 'Drift-ausgelöster Closed-Loop' },
      },
      psiThreshold: { label: 'PSI-Alarmschwelle' },
      shiftSeverity: {
        label: 'Live-Traffic-Shift',
        options: { 0: 'Milder saisonaler Shift', 1: 'Starker Konzept- & Prompt-Shift' },
      },
    },
    architecture: {
      title: 'Drift-Abwehr: Live-Stream → Tabular PSI → Embedding-Zentroid Δ → Trigger → Closed-Loop Retrain',
      nodes: {
        stream: { label: 'Prod-Traffic', role: 'Eingehende Tabular- & Prompt-Ströme' },
        psi: { label: 'Tabular PSI', role: 'Erkennt Kovariaten-Shift ab Schwelle 0.20' },
        embed: { label: 'Embedding-Shift', role: 'Misst Kosinus-Distanz vor Labels (0.5h MTTD)' },
        trigger: { label: 'Alert-Trigger', role: 'Startet Labeling + Retrain ohne Alert-Fatigue' },
        retrain: { label: 'Closed-Loop Gate', role: 'Stellt >= 95 % Genauigkeit über CI her' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Modelle altern still, sobald sich Nutzerverhalten oder Prompts verschieben. Tabular PSI entdeckt Spalten-Shifts, während Embedding-Zentroid-Drift auch Text-/RAG-Shifts erkennt, lange bevor Labels eintreffen.',
        codeLines: [
          '# Tabular PSI + Embedding-Zentroid-Kosinus-Drift',
          'psi = sum((p - q) * log(p / q) for p, q in zip(live_bins, ref_bins))',
          'embed_shift = 1.0 - cosine_sim(live_centroid, train_centroid)',
          'if psi >= 0.20 or embed_shift >= 0.18:',
          '    trigger_retrain_and_golden_eval()  # MTTD 0.5h statt 30 Tagen!',
          '# Verhindert stillen Modellverfall ohne Alarmmüdigkeit!',
        ],
        challenge: {
          prompt:
            'Wie erkennst du eine plötzliche thematische Verschiebung in LLM-Anfragen (Prompt-Drift) innerhalb von Minuten, obwohl echte Nutzer-Labels erst Wochen später vorliegen?',
          choices: {
            psi_embed: 'Durch Kombination aus kalibriertem Tabular-PSI (~0.20), unüberwachtem Embedding-Zentroid-Drift und automatischem Closed-Loop-Retraining',
            wait_tickets: 'Durch Abwarten auf Support-Tickets und einen festen 90-Tage-Retraining-Kalender',
            random_retrain: 'Durch tägliches Neutrainieren ohne Evaluation auf ungeprüften Live-Daten',
          },
          successFeedback: 'Genau richtig! Embedding-Zentroid-Shift liefert ein sofortiges unüberwachtes Signal mit 0.5h MTTD!',
          hintFeedback: 'Sieh dir in 3D an, wie der Live-Cluster vom blauen Trainings-Manifold abdriftet!',
        },
      },
      intermediate: {
        summary:
          'Eine zu hohe PSI-Schwelle (0.50) bei fehlendem Embedding-Monitor übersah den starken Shift komplett (MTTD 720h, Acc 54 %)! Senke die Schwelle auf 0.20 und aktiviere den kombinierten Monitor.',
        codeLines: [
          '# Drift-Monitor kalibrieren (keine stille Blindheit, keine Alert-Fatigue)',
          'monitor = DriftGuard(psi_threshold=0.20, track_embeddings=True)',
          'assert monitor.detected and not monitor.false_alert_risk',
          'assert monitor.mttd_hours <= 1.0',
          '# Erkennt Konzept- & Prompt-Shift in 0.5h statt 30 Tagen!',
          'print(f"MTTD={monitor.mttd_hours}h, PSI={monitor.live_psi}")',
        ],
        challenge: {
          prompt:
            'Stillen Verfall beenden: Erkenne den Shift mit MTTD <= 1.0h ohne Alert-Fatigue (PSI-Schwelle 0.15–0.25).',
          successFeedback: 'Volltreffer! PSI + Embedding-Shift bei Schwelle 0.20 drückten MTTD auf 0.5 Stunden!',
          hintFeedback: 'Wähle Tabular PSI + Embedding-Shift und stelle die PSI-Schwelle zwischen 0.15 und 0.25 ein.',
        },
      },
      advanced: {
        summary:
          'Schließe den gesamten Abwehrkreis unter starkem Shift: aktiviere PSI + Embedding-Shift, PSI-Schwelle 0.15–0.25 und Drift-ausgelöstes Closed-Loop-Retraining (DRIFT GUARDED, >= 95 % Acc).',
        codeLines: [
          '# Staff Closed-Loop Drift-Abwehr unter starkem Konzept-Shift',
          'guard = DriftPipeline(psi_thr=0.20, embed_monitor=True, auto_retrain=True)',
          'assert shift_severity == 1 and guard.mttd_hours <= 1.0',
          'assert guard.recovered_acc_pct >= 94 and guard.status == "DRIFT GUARDED"',
          '# 0.5h MTTD · 95% wiederhergestellte Genauigkeit · 0 Alert-Fatigue!',
          'guard.promote_after_ci_gate()',
        ],
        challenge: {
          prompt:
            'Staff Drift-Abwehr: Behalte Starker Shift aktiv und erreiche DRIFT GUARDED (MTTD <= 1h, Acc >= 94 %)!',
          successFeedback: 'Meisterhaft! Dein geschlossener Drift-Kreislauf erkennt Shifts in 30 Minuten und stellt 95 % Genauigkeit her!',
          hintFeedback: 'Behalte Starker Shift; aktiviere PSI + Embedding-Shift, Closed-Loop-Retraining und PSI-Schwelle 0.15–0.25.',
        },
      },
    },
  },
  'shadow-canary-rollouts': {
    title: 'Shadow-, Canary- & A/B-Rollouts',
    summary:
      'Steuere sichere Modell-Releases im 3D-Traffic-Splitter: dunkles Shadow-Mirroring (0 % Risiko), schmale Canary-Rampen, CUPED-Varianzreduktion und 45s-Auto-Rollback.',
    params: {
      rolloutStrategy: {
        label: 'Rollout-Strategie',
        options: { 0: 'Big-Bang 100 % Cutover!', 1: 'Shadow-Mirror → Progressiver Canary' },
      },
      autoRollback: {
        label: 'Auto-Rollback-Guardrail',
        options: { 0: 'Manuell (40 min Ausfall!)', 1: 'Automatischer 45s-Rollback' },
      },
      cupedVariance: {
        label: 'A/B-Statistik (CUPED)',
        options: { 0: 'Roher Mittelwert (14 Tage)', 1: 'CUPED-Kovariate (5 Tage · 3× schneller!)' },
      },
      canaryPct: { label: 'Initialer Canary-Anteil (%)' },
    },
    architecture: {
      title: 'Sicherer Release-Graph: Shadow-Mirror → 5% Canary → CUPED-Test → 45s Auto-Rollback → Promote',
      nodes: {
        shadow: { label: 'Shadow-Mirror', role: 'Prüft Latenz & Parität bei 0 % Risiko' },
        canary: { label: '5% Canary-Rampe', role: 'Begrenzt Blast-Radius eng' },
        cuped: { label: 'CUPED-Statistik', role: 'Senkt Varianz um ~60 % (5d statt 14d)' },
        guard: { label: '45s Rollback', role: 'Reagiert sofort auf Latenz-/Fehler-Spikes' },
        promote: { label: 'Promote-Gate', role: 'Sicheres Hochskalieren auf 100 %' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Big-Bang-100%-Cutovers setzen jeden Nutzer sofort ungetesteten Regressionsrisiken aus. Shadow-Mirroring prüft reale Last bei 0 % Risiko, bevor ein schmaler Canary + Auto-Rollback startet.',
        codeLines: [
          '# Shadow -> 5% Canary -> CUPED A/B -> 45s Auto-Rollback',
          'router.mirror_shadow(candidate_v2)          # 0% Nutzer-Blast-Radius!',
          'router.set_canary_weight(0.05)              # Max 5% Traffic-Risiko',
          'y_cuped = y - theta * (x_pre - mean(x_pre)) # 3× schneller signifikant!',
          'if p95_ms > sla_ms or err_rate > 0.01: router.rollback(mttr_s=45)',
          '# Maximale Release-Geschwindigkeit bei minimalem Ausfallrisiko!',
        ],
        challenge: {
          prompt:
            'Warum setzen erfahrene ML-Teams vor einem 100-%-Rollout auf Shadow-Mirroring, schmale Canary-Rampen, CUPED und automatischen Rollback?',
          choices: {
            shadow_canary: 'Shadow testet echte Last bei 0 % Nutzer-Risiko, ein schmaler Canary + 45s-Rollback begrenzt den Blast-Radius und CUPED verkürzt A/B-Tests ~3×',
            big_bang: 'Weil Big-Bang-100%-Deployments keine Telemetrie benötigen und Fehler automatisch ausheilen',
            skip_metrics: 'Weil Offline-Benchmarks Produktionslatenz und Nutzerverhalten zu 100 % exakt vorhersagen',
          },
          successFeedback: 'Perfekt! Shadow + 5%-Canary + CUPED + 45s-Auto-Rollback verbinden hohe Liefergeschwindigkeit mit maximaler Sicherheit!',
          hintFeedback: 'Vergleiche Big-Bang 100 % mit dem 3-Strang-Splitter im Shadow/Canary-Modus!',
        },
      },
      intermediate: {
        summary:
          'Ein Big-Bang-Cutover ohne Auto-Rollback bedeutet 100 % Blast-Radius und 40 Minuten manuelle Ausfallzeit! Wechsle zu Shadow → Canary <= 10 % mit 45s-Auto-Rollback.',
        codeLines: [
          '# Blast-Radius von 100% auf <= 10% senken',
          'release = ProgressiveRollout(shadow=True, canary_pct=5, auto_rollback=True)',
          'assert release.blast_radius_pct <= 10',
          'assert release.rollback_sec <= 60',
          '# 45-Sekunden-Guardrail schützt Nutzer automatisch!',
          'print(f"Blast={release.blast_radius_pct}%, MTTR={release.rollback_sec}s")',
        ],
        challenge: {
          prompt:
            'Blast-Radius zähmen: Senke den Blast-Radius auf <= 10 % und die Rollback-Zeit auf <= 60 Sekunden.',
          successFeedback: 'Sicherheitsnetz steht! Shadow-Mirroring + <=10 % Canary + 45s-Auto-Rollback begrenzen jedes Risiko.',
          hintFeedback: 'Aktiviere Shadow-Mirror → Progressiver Canary, Automatischer 45s-Rollback und Canary <= 10 %.',
        },
      },
      advanced: {
        summary:
          'Optimiere Sicherheit UND Experimentier-Tempo: kombiniere Shadow → Canary <= 10 %, 45s-Auto-Rollback und CUPED-Varianzreduktion (5 Tage statt 14 Tage → ROLLOUT OPTIMAL).',
        codeLines: [
          '# Staff Release-Engine: Shadow + 5% Canary + CUPED + 45s Rollback',
          'exp = SafeRelease(shadow=True, canary_pct=5, auto_rollback=True, cuped=True)',
          'assert exp.blast_radius_pct <= 10 and exp.rollback_sec <= 60',
          'assert exp.exp_days_to_power <= 6 and exp.status == "ROLLOUT OPTIMAL"',
          '# 5% Blast-Radius · 45s MTTR · 3× schnellere A/B-Signifikanz!',
          'exp.promote_to_100_pct()',
        ],
        challenge: {
          prompt:
            'Staff Release-Engineering: Erreiche ROLLOUT OPTIMAL (Blast <= 10 %, Rollback <= 60s, A/B-Power <= 6 Tage)!',
          successFeedback: 'Release-Meisterschaft! Dein System skaliert neue Modelle 3× schneller und 20× sicherer aus!',
          hintFeedback: 'Aktiviere Shadow → Canary, Auto-Rollback, CUPED und setze Canary <= 10 %.',
        },
      },
    },
  },
  'token-budgets-cost-guardrails': {
    title: 'Token-Budgets, Caching & Kosten-Caps',
    summary:
      'Wehre 50× Denial-of-Wallet-Angriffe am 3D-FinOps-Schild ab: Per-IP- & Global-Quoten, Kontext-/Output-Token-Budgets und Prefix-Cache mit sanftem Offline-Fallback.',
    params: {
      rateLimit: {
        label: 'Edge-Quoten-Schild',
        options: { 0: 'Offener Endpunkt (DoW-Gefahr!)', 1: '15/min Per-IP + 250/Tag Global Cap' },
      },
      tokenBudget: {
        label: 'Token-Budget-Clamps',
        options: { 0: 'Unbegrenzter Kontext & Output', 1: '6 Turns + max_output + Thinking Cap' },
      },
      cacheFallback: {
        label: 'Cache & Fallback',
        options: { 0: 'Harter HTTP 500 bei Cap', 1: 'Prefix-Cache + Symbolischer Fallback' },
      },
      attackSpikeX: { label: 'Traffic-/Bot-Spike (×)' },
    },
    architecture: {
      title: 'FinOps-Verteidigung: Per-IP/Global Cap → Token-Budget → Prefix-Cache → Symbolischer Fallback',
      nodes: {
        edge: { label: 'Edge Rate-Limit', role: 'Blockiert 50× Bot-Wellen vor dem LLM' },
        budget: { label: 'Token-Budget', role: 'Begrenzt Kontext-Turns & Output-Tokens' },
        cache: { label: 'Prefix-Cache', role: 'Bedient Treffer nahezu zum Nulltarif' },
        fallback: { label: 'Sanfter Fallback', role: '99.9 % Uptime auch bei erreichtem Cap' },
        eval: { label: 'FinOps-Gate', role: '$4.2/Tag unter $25-Decke · 0 DoW' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Ein ungeschützter LLM-Endpunkt kann durch einen simplen 50×-Bot-Spike über Nacht $1.900 verbrennen (Denial-of-Wallet). Gestufte Quoten, Token-Budgets und sanfter Fallback sichern Kosten & Uptime.',
        codeLines: [
          '# Gestuftes FinOps-Schild gegen Denial-of-Wallet (DoW)',
          'enforce_edge_limits(per_ip_per_min=15, global_daily_cap=250)',
          'prompt = clamp_history(turns=6); max_output_tokens = 512',
          'if cached := prefix_or_semantic_cache.get(prompt): return cached',
          'if daily_spend >= 25.0: return offline_symbolic_fallback(prompt)',
          '# Hält 50× Bot-Angriffe bei $4.2/Tag und 99.9% Uptime flach!',
        ],
        challenge: {
          prompt:
            'Wie schützt du einen öffentlichen KI-Endpunkt gleichzeitig vor einer $1.900-Denial-of-Wallet-Rechnung UND vor harten HTTP-500-Abstürzen bei Traffic-Spitzen?',
          choices: {
            layered_caps: 'Mit Edge Per-IP/Global-Quoten, Kontext-/Output-Token-Budgets sowie Prefix-Cache und sanftem Offline-Fallback',
            infinite_retry: 'Mit automatischen endlosen Client-Retries ohne Rate-Limit und unbegrenzter Chat-Historie',
            open_key: 'Durch Einbetten des API-Schlüssels direkt im Frontend-Browser-Code ohne Tageslimit',
          },
          successFeedback: 'Volltreffer! Mehrschichtige Quoten + Token-Budgets + Fallback halten Kosten flach und Uptime bei 99.9 %!',
          hintFeedback: 'Sieh dir die rote Spend-Säule an, die bei Offener Endpunkt durch die $25-Decke schießt!',
        },
      },
      intermediate: {
        summary:
          'Ein 50×-Spike auf dem offenen Endpunkt ließ die Tageskosten auf $1.900 explodieren! Aktiviere den Edge-Quoten-Schild und die Token-Budget-Clamps, um unter der $25-Decke zu bleiben.',
        codeLines: [
          '# Denial-of-Wallet sofort blockieren',
          'shield = FinOpsShield(per_ip_min=15, global_day=250, clamp_tokens=True)',
          'assert not shield.dow_exposed',
          'assert shield.daily_spend_usd <= 25.0',
          '# Tageskosten fallen trotz 50×-Spike von $1.900 auf $4.2!',
          'print(f"Spend=${shield.daily_spend_usd}, DoW={shield.dow_exposed}")',
        ],
        challenge: {
          prompt:
            'DoW-Abwehr: Blockiere den 50×-Angriff vollständig (DoW aus, Tageskosten <= $25).',
          successFeedback: 'Blutung gestoppt! Edge-Quoten + Token-Clamps senkten die Tageskosten auf $4.2 unter der $25-Decke.',
          hintFeedback: 'Aktiviere 15/min Per-IP + 250/Tag Global Cap und 6 Turns + max_output + Thinking Cap.',
        },
      },
      advanced: {
        summary:
          'Behalte den vollen 50×-Bot-Spike aktiv und vollende den Produktions-FinOps-Schild mit Prefix-Cache + symbolischem Fallback für 99.9 % Uptime und $4.2/Tag (FINOPS OPTIMAL).',
        codeLines: [
          '# Staff FinOps-Schild unter 50× Bot-Flut',
          'shield = FinOpsGuard(rate_limit=True, token_budget=True, fallback="symbolic")',
          'assert attack_spike_x >= 50 and shield.daily_spend_usd <= 10.0',
          'assert shield.uptime_pct >= 99.5 and shield.status == "FINOPS OPTIMAL"',
          '# $4.2/Tag Kosten · 99.9% Uptime · 0 DoW-Risiko!',
          'shield.verify_zero_hard_500s()',
        ],
        challenge: {
          prompt:
            'Staff FinOps-Härtung: Behalte Spike >= 50× und erreiche FINOPS OPTIMAL (Kosten <= $10/Tag, Uptime >= 99.5 %)!',
          successFeedback: 'FinOps-Perfektion! Selbst eine 50×-Bot-Flut prallt bei $4.2/Tag und 99.9 % Uptime ab!',
          hintFeedback: 'Behalte Spike = 50×; aktiviere Edge-Quoten-Schild, Token-Budget-Clamps und Prefix-Cache + Symbolischer Fallback.',
        },
      },
    },
  },
};
