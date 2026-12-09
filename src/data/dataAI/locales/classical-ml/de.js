export default {
  'linear-logistic-geometry': {
    title: 'Lineare & Logistische Regression',
    summary:
      'Erlebe OLS-Projektion vs. Sigmoid-Log-Odds-Hyperebenen in 3D, zähme die Konditionszahl κ per StandardScaler und kalibriere Entscheidungsschwellen τ.',
    params: {
      modelType: {
        label: 'Modellfamilie',
        options: { 0: 'OLS Linear (Unbegrenzt!)', 1: 'Huber Robust Linear', 2: 'Logistisch Sigmoid (MLE)' },
      },
      featureScaled: {
        label: 'Feature-Skalierung',
        options: { 0: 'Roh Unskaliert (1e4×)', 1: 'StandardScaler (z-Score)' },
      },
      outlierPct: { label: 'Ausreißer %' },
      threshold: { label: 'Entscheidungsschwelle τ' },
    },
    architecture: {
      title: 'Standardisierte Pipeline → Lineare Projektion → Sigmoid-MLE-Klassifikator',
      nodes: {
        scaler: { label: 'StandardScaler', role: 'Mittelwert 0 & Varianz 1 für Konditionierung' },
        proj: { label: 'Lineare Projektion', role: 'Vorzeichenbehafteter Rand z = wᵀx + b' },
        sigmoid: { label: 'Sigmoid-Link σ(z)', role: 'Bildet Log-Odds auf gültige (0, 1) ab' },
        boundary: { label: 'Schwellenebene τ', role: 'Steuert Precision-Recall-Balance' },
        eval: { label: 'Cross-Entropy MLE', role: 'Konvexes globales Optimum' },
      },
    },
    tiers: {
      basic: {
        summary:
          'OLS projiziert y orthogonal auf den Spaltenraum von X. Für binäre Klassifikation bildet Sigmoid σ(wᵀx + b) Log-Odds sauber auf Wahrscheinlichkeiten ab.',
        codeLines: [
          '# Standardisierte Logistische Regression (scikit-learn)',
          'from sklearn.pipeline import make_pipeline',
          'from sklearn.preprocessing import StandardScaler',
          'from sklearn.linear_model import LogisticRegression',
          'clf = make_pipeline(StandardScaler(), LogisticRegression(C=1.0))',
          'probs = clf.fit(X_train, y_train).predict_proba(X_test)[:, 1]',
        ],
        challenge: {
          prompt:
            'Warum ist OLS Lineare Regression für binäre Klassifikation (y ∈ {0, 1}) schlechter geeignet als Logistische Regression?',
          choices: {
            unbounded: 'OLS-Ausgaben verlassen [0, 1] und extreme Ausreißer kippen die Quadratfehler-Gerade samt Entscheidungsgrenze',
            nonconvex: 'OLS ist nicht-konvex, während Logistische Regression kein globales Minimum besitzt',
            slow: 'OLS akzeptiert keine numerischen Features ohne One-Hot-Encoding',
          },
          successFeedback: 'Genau! Logistische Regression hält Ausgaben in (0, 1) und minimiert konvexe Kreuzentropie robust gegen Ausreißer.',
          hintFeedback: 'Wähle OLS Linear und beobachte, wie Bounds auf OUT [0,1]! springen.',
        },
      },
      intermediate: {
        summary:
          'Spannen Features 1e4× verschiedene Skalen auf, explodiert die Konditionszahl κ auf 18.500. Passe StandardScaler stets innerhalb der Pipeline an.',
        codeLines: [
          '# Scaler STRIKT nur auf Trainingsdaten fitten (kein Leakage)',
          'scaler = StandardScaler().fit(X_train)',
          'X_tr_z = scaler.transform(X_train)  # κ fällt von 18.500 -> 4.2!',
          'model = LogisticRegression(solver="lbfgs", max_iter=500)',
          'model.fit(X_tr_z, y_train)',
          'print("Log-Loss:", log_loss(y_val, model.predict_proba(X_val_z)))',
        ],
        challenge: {
          prompt:
            'Schlecht konditionierten Klassifikator retten: Roh-OLS bei 10% Ausreißern liefert κ = 18.5k! Erreiche CONVERGED, Cond κ = WELL und Log-Loss <= 0.35.',
          successFeedback: 'Sauber konvergiert! StandardScaler drückt κ auf 4.2 und Logistisch Sigmoid senkt Log-Loss deutlich.',
          hintFeedback: 'Behalte Ausreißer % >= 10; wähle Logistisch Sigmoid (MLE) und StandardScaler.',
        },
      },
      advanced: {
        summary:
          'Selbst ein gut konditioniertes Logistisches Modell verliert F1, wenn τ = 0.80 falsch kalibriert ist. Optimiere Skalierung, Sigmoid-MLE und τ gemeinsam.',
        codeLines: [
          '# Entscheidungsschwelle τ auf Validierungs-PR-Kurve optimieren',
          'probs = clf.predict_proba(X_val)[:, 1]',
          'best_t = max(np.linspace(0.2, 0.8, 13),',
          '             key=lambda t: f1_score(y_val, probs >= t))',
          'preds = (clf.predict_proba(X_test)[:, 1] >= best_t).astype(int)',
          'print(f"Optimales tau={best_t:.2f}, F1={f1_score(y_test, preds):.2f}")',
        ],
        challenge: {
          prompt:
            'Staff-Tuning: Korrigiere bei 15% Ausreißern Roh-OLS + τ = 0.80 auf Status = CONVERGED, Log-Loss <= 0.35 und F1 Score >= 0.82!',
          successFeedback: 'Produktionsreif! StandardScaler + Sigmoid-MLE + kalibriertes τ = 0.50 liefern Top-F1 trotz 15% Ausreißern.',
          hintFeedback: 'Behalte >= 15% Ausreißer; wähle Logistisch Sigmoid, StandardScaler und τ nahe 0.50.',
        },
      },
    },
  },
  'decision-trees-splitting': {
    title: 'Entscheidungsbäume & Impurity-Splits',
    summary:
      'Sieh wie achsenparallele 3D-Ebenen den Merkmalsraum per Gini & Shannon-Entropie zerschneiden, erkenne Overfitting und beschneide mit ccp_alpha.',
    params: {
      criterion: {
        label: 'Impurity-Metrik',
        options: { 0: 'Gini-Impurity (1 − Σp²)', 1: 'Shannon-Entropie (−Σp log p)' },
      },
      maxDepth: { label: 'max_depth' },
      minSamplesLeaf: { label: 'min_samples_leaf' },
      ccpAlpha: {
        label: 'Cost-Complexity-Pruning',
        options: { 0: 'Aus (ccp_alpha = 0)', 1: 'Leicht (ccp_alpha = 0.01)', 2: 'Stark (ccp_alpha = 0.08)' },
      },
    },
    architecture: {
      title: 'CART Greedy Impurity-Splitter & Cost-Complexity-Pruner',
      nodes: {
        root: { label: 'Knoten-Sample-Pool', role: 'Berechnet Eltern-Gini / Entropie' },
        splitter: { label: 'Achsen-Schwellenscan', role: 'Maximiert gewichteten Impurity-Gewinn' },
        grower: { label: 'Rekursiver Partitionierer', role: 'Erzwingt max_depth & min_samples_leaf' },
        pruner: { label: 'CCP-Alpha-Pruner', role: 'Kürzt überanpassende Teilbäume' },
        eval: { label: 'Generalisierungs-Gate', role: 'Überwacht Train- vs. Val-Lücke' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Ein CART-Baum zerlegt den Raum rekursiv mit orthogonalen Schnitten und wählt gierig die Schwelle mit größtem Gini- oder Informationsgewinn.',
        codeLines: [
          '# Regularisierter CART-Entscheidungsbaum (scikit-learn)',
          'from sklearn.tree import DecisionTreeClassifier',
          'tree = DecisionTreeClassifier(',
          '    criterion="gini", max_depth=4,',
          '    min_samples_leaf=5, ccp_alpha=0.01,',
          ').fit(X_train, y_train)',
        ],
        challenge: {
          prompt:
            'Was passiert, wenn ein CART-Baum mit max_depth=None und min_samples_leaf=1 auf Daten mit 10% Label-Rauschen trainiert wird?',
          choices: {
            memorize: 'Der Baum bildet winzige 1-Sample-Blätter, lernt jedes Rauschen auswendig (~100% Train) und stürzt auf Val ab',
            underfit: 'Der Baum verweigert Splits und sagt stets die Mehrheitsklasse voraus',
            linear: 'Der Baum vereinfacht sich automatisch zu einer diagonalen Hyperebene',
          },
          successFeedback: 'Genau! Unbegrenzte Bäume haben kaum Bias, aber enorme Varianz — begrenze Tiefe, Blattgröße oder ccp_alpha.',
          hintFeedback: 'Erhöhe max_depth auf 9 und min_samples_leaf auf 1 und vergleiche Train Acc vs. Val Acc.',
        },
      },
      intermediate: {
        summary:
          'Pre-Pruning über max_depth und min_samples_leaf verhindert winzige Ausreißer-Boxen und schließt die Train-Val-Lücke sauber.',
        codeLines: [
          '# Pre-Pruning: Tiefe begrenzen & Mindest-Samples pro Blatt setzen',
          'tree = DecisionTreeClassifier(',
          '    criterion="gini", max_depth=5,',
          '    min_samples_leaf=8, random_state=42,',
          ').fit(X_train, y_train)',
          'print("Gap:", round(tree.score(X_train, y_train) - tree.score(X_val, y_val), 3))',
        ],
        challenge: {
          prompt:
            'Overfitting heilen: Tiefe 9 + min_samples_leaf = 1 hat > 20% Lücke! Erreiche Overfit Gap <= 6% und Val Acc >= 88%.',
          successFeedback: 'Overfitting besiegt! Pre-Pruning hält Blätter dicht und hebt die Validierungsgenauigkeit über 88%.',
          hintFeedback: 'Senke max_depth (z.B. 4–5) und erhöhe min_samples_leaf (>= 5) oder aktiviere Leichtes CCP-Pruning.',
        },
      },
      advanced: {
        summary:
          'Cost-Complexity-Pruning minimiert R_α(T) = R(T) + α|T| und entfernt gezielt Teilbäume ohne echten Informationsgewinn.',
        codeLines: [
          '# Post-Pruning über Cost-Complexity-Pfad (ccp_alpha)',
          'path = DecisionTreeClassifier(criterion="entropy").cost_complexity_pruning_path(X_tr, y_tr)',
          'best_alpha = min(path.ccp_alphas, key=lambda a: val_err(a))',
          'pruned = DecisionTreeClassifier(criterion="entropy", max_depth=5,',
          '                                min_samples_leaf=6, ccp_alpha=best_alpha)',
          'pruned.fit(X_tr, y_tr)  # Kompakt, interpretierbar, hohe Val Acc!',
        ],
        challenge: {
          prompt:
            'Staff Pruning: Verwandle den Tiefe-10-Baum in Tree Fit = PRUNED OPTIMAL (Leaves <= 14, Gap <= 5%, Val Acc >= 89%, CCP AN)!',
          successFeedback: 'Chirurgisches Pruning! ccp_alpha + Blatt-Regularisierung liefern <= 14 Blätter bei >= 89% Val Acc.',
          hintFeedback: 'Aktiviere Leichtes CCP-Pruning (0.01), setze max_depth = 4–5 und min_samples_leaf >= 5.',
        },
      },
    },
  },
  'bagging-random-forests': {
    title: 'Bagging & Random Forests',
    summary:
      'Beobachte wie ein 3D-Baumkronen-Ensemble Varianz per ρσ² + (1−ρ)σ²/B schrumpft, sqrt(p)-Subsampling Korrelation bricht und OOB (36.8%) gratis validiert.',
    params: {
      maxFeaturesMode: {
        label: 'Split-Features',
        options: { 0: 'Alle Features (Reines Bagging)', 1: 'sqrt(p)-Subsampling (RF)' },
      },
      bootstrapOn: {
        label: 'Bootstrap-Resampling',
        options: { 0: 'Aus (Voller Datensatz)', 1: 'An (63.2% In / 36.8% OOB)' },
      },
      numTrees: { label: 'Waldgröße (B)' },
      dominantFeature: {
        label: 'Dominanter Prädiktor',
        options: { 0: 'Ausgewogene Features', 1: '1 Stark dominantes Feature' },
      },
    },
    architecture: {
      title: 'Paralleler Bootstrap-Wald, Feature-Dekorrelator & OOB-Aggregator',
      nodes: {
        bootstrap: { label: 'Bootstrap-Sampler', role: '63.2% In-Bag-Ziehungen + 36.8% OOB' },
        subsampler: { label: 'sqrt(p)-Feature-Maske', role: 'Dekorreliert Splits zwischen Bäumen (ρ ↓)' },
        forest: { label: 'Paralleler Baumschwarm', role: 'B unabhängige tiefe Bäume' },
        vote: { label: 'Varianz-Mittler', role: 'ρσ² + (1−ρ)σ²/B Reduktion' },
        oob: { label: 'OOB-Validator', role: 'Kostenlose Generalisierungsschätzung' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Mitteln über B Bäume senkt Varianz um 1/B, doch korrelierte Bäume stoßen an die Grenze ρσ². Random Forests wählen pro Split sqrt(p) Features, um ρ zu brechen.',
        codeLines: [
          '# Random Forest mit sqrt(p)-Dekorrelation + gratis OOB-Score',
          'from sklearn.ensemble import RandomForestClassifier',
          'rf = RandomForestClassifier(',
          '    n_estimators=100, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, n_jobs=-1,',
          ').fit(X_train, y_train)',
        ],
        challenge: {
          prompt:
            'Warum schlägt ein Random Forest (max_features="sqrt") reines Bagging (max_features=1.0), sobald ein stark dominantes Feature existiert?',
          choices: {
            decorrelate: 'Zufälliges Ausblenden des dominanten Features dekorreliert die Bäume (ρ sinkt) und bricht die Varianzgrenze ρσ²',
            bias: 'Feature-Subsampling eliminiert den Trainings-Bias vollständig',
            sequential: 'Random Forest trainiert Bäume sequenziell auf Residuen, Bagging parallel',
          },
          successFeedback: 'Genau! Das Senken der paarweisen Baumkorrelation ρ ist das mathematische Herzstück von Random Forests.',
          hintFeedback: 'Wechsle Split-Features bei aktivem dominantem Feature und beobachte Tree Corr ρ!',
        },
      },
      intermediate: {
        summary:
          'Reines Bagging stagniert bei ρ = 0.74 unter einem dominanten Prädiktor. Aktiviere sqrt(p)-Subsampling und erhöhe die Waldgröße B.',
        codeLines: [
          '# Korrelationsgrenze ρσ² mit max_features="sqrt" sprengen',
          'rf = RandomForestClassifier(',
          '    n_estimators=60, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, random_state=42,',
          ').fit(X_train, y_train)',
          'print("OOB Accuracy:", round(rf.oob_score_ * 100, 1))',
        ],
        challenge: {
          prompt:
            'Korrelationsgrenze brechen: Reines Bagging (11 Bäume) klebt bei ρ = 0.74! Erreiche Tree Corr ρ <= 0.30, Var Drop >= 72% und OOB Acc >= 92%.',
          successFeedback: 'Korrelation gebrochen! sqrt(p)-Subsampling senkte ρ auf 0.24 und hob OOB Acc über 92%.',
          hintFeedback: 'Behalte 1 Stark dominantes Feature; aktiviere sqrt(p)-Subsampling und Waldgröße >= 41.',
        },
      },
      advanced: {
        summary:
          'Bootstrap-Resampling (36.8% OOB), sqrt(p)-Dekorrelation und B >= 80 parallele Bäume kollabieren die Varianz ohne Holdout-Verlust.',
        codeLines: [
          '# Asymptotische Varianzreduktion: Var = rho * s^2 + (1 - rho) * s^2 / B',
          'rf = RandomForestClassifier(',
          '    n_estimators=91, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, n_jobs=-1,',
          ').fit(X_train, y_train)',
          'assert rf.oob_score_ >= 0.93, "Erhöhe B oder prüfe Dekorrelation"',
        ],
        challenge: {
          prompt:
            'Staff-Waldarchitektur: Aktiviere unter dominantem Feature Bootstrap + sqrt(p) + B >= 80 für DECORRELATED und Var Drop >= 75%!',
          successFeedback: 'Lehrbuch-Random-Forest! Bootstrap OOB + sqrt(p) + 80+ Bäume senkten Varianz um >= 75%.',
          hintFeedback: 'Behalte dominantes Feature AN; aktiviere Bootstrap, sqrt(p) und setze Waldgröße >= 81.',
        },
      },
    },
  },
  'gradient-boosted-trees': {
    title: 'Gradient Boosted Trees (GBDT)',
    summary:
      'Sieh wie sequenzielle Residuen-Wellen Fehler per Newton-Blattgewichten, 256-Bin-Histogramm-Splits, Lernrate η und Early Stopping abbauen.',
    params: {
      splitAlgo: {
        label: 'Split-Verfahren',
        options: { 0: 'Exakter Greedy-Sort (Langsam)', 1: '256-Bin-Histogramm (Schnell)' },
      },
      earlyStopping: {
        label: 'Early Stopping',
        options: { 0: 'Aus (Alle Runden)', 1: 'An (Stopp bei Best Val)' },
      },
      learningRate: { label: 'Lernrate η' },
      maxDepth: { label: 'Baumtiefe max_depth' },
      numRounds: { label: 'Boosting-Runden' },
    },
    architecture: {
      title: 'Second-Order Histogramm-GBDT (XGBoost / LightGBM) Residuen-Pipeline',
      nodes: {
        base: { label: 'Basis-Score F₀', role: 'Initiale Prior-Vorhersage' },
        grads: { label: 'Newton gᵢ / hᵢ', role: '1. & 2. Ableitung der Verlustfunktion' },
        hist: { label: '256-Bin-Histogramm', role: 'O(N) Quantil-Bucket-Splitscan' },
        shrink: { label: 'Shrinkage η·hₘ', role: 'Kleine regularisierte additive Schritte' },
        early: { label: 'Early-Stop-Tor', role: 'Friert Modell am Val-Loss-Minimum ein' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Im Gegensatz zu parallelen Random Forests baut Gradient Boosting flache Bäume sequenziell auf den verbleibenden negativen Gradienten (Residuen) auf.',
        codeLines: [
          '# Histogramm-GBDT (XGBoost / LightGBM / HistGradientBoosting)',
          'import xgboost as xgb',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist", learning_rate=0.10,',
          '    max_depth=4, n_estimators=120, early_stopping_rounds=15,',
          ').fit(X_tr, y_tr, eval_set=[(X_val, y_val)], verbose=False)',
        ],
        challenge: {
          prompt:
            'Warum nutzen Gradient Boosted Trees meist FLACHE Bäume (max_depth = 3–5) mit kleiner Lernrate η, während Random Forests tiefe Bäume bauen?',
          choices: {
            residuals: 'Boosting baut Bias sequenziell ab; tiefe Bäume merken sich verrauschte Residuen sofort und überanpassen stark',
            cannot: 'XGBoost und LightGBM verbieten mathematisch Bäume tiefer als 5',
            slower: 'Random Forests können flache Bäume nicht parallel ausführen',
          },
          successFeedback: 'Genau! Random Forests mitteln tiefe Bäume gegen Varianz; GBDT stapelt flache Bäume gegen Bias.',
          hintFeedback: 'Erhöhe max_depth auf 8 und η auf 0.45 und beobachte den Anstieg von Val Loss!',
        },
      },
      intermediate: {
        summary:
          'Hohe Lernraten (η = 0.45) und tiefe Bäume (Tiefe 8) überschießen Residuen, während exaktes Sortieren bremst. Nutze 256-Bin-Histogramme + kleines η.',
        codeLines: [
          '# GBDT-Overfitting zähmen & Tabular-Training 5x+ beschleunigen',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist",      # 256-Bin O(N) Histogramm-Splits',
          '    learning_rate=0.10,      # sanfte Shrinkage-Schritte',
          '    max_depth=4, reg_lambda=2.0,',
          ').fit(X_tr, y_tr)',
        ],
        challenge: {
          prompt:
            'Entgleistes Boosting zähmen: Exakter Sort + η=0.45 + Tiefe 8 ist langsam und überanpasst! Erreiche Val Loss <= 0.22 und Speedup >= 4.5x.',
          successFeedback: 'Sauberes GBDT! 256-Bin-Histogramme + kleines η + flache Tiefe liefern Tempo und geringen Val Loss.',
          hintFeedback: 'Wähle 256-Bin-Histogramm, senke Lernrate η <= 0.15 und max_depth <= 5.',
        },
      },
      advanced: {
        summary:
          'Bei 10M-Zeilen-Pipelines erreichen 256-Bin-Histogramm-Splits + kleines η <= 0.10 + flache Tiefe <= 5 + Early Stopping Best-Loss bei 5× Tempo.',
        codeLines: [
          '# Staff-GBDT: Hist + L2-Blatt-Lambda + Early Stopping',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist", max_bin=256, learning_rate=0.05,',
          '    max_depth=4, n_estimators=200, subsample=0.8,',
          '    early_stopping_rounds=20, eval_metric="logloss",',
          ').fit(X_tr, y_tr, eval_set=[(X_val, y_val)])',
        ],
        challenge: {
          prompt:
            'Staff Tabular-Benchmark: Erreiche bei >= 120 Runden Status = OPTIMAL GBDT (Val Loss <= 0.20, Speedup >= 5.0x, Early Stopping AN)!',
          successFeedback: 'Staff-GBDT perfektioniert! Histogramm + kleines η + Tiefe <= 4 + Early Stopping hitting Top-Speed & Min-Loss.',
          hintFeedback: 'Behalte >= 120 Runden; aktiviere Histogramm & Early Stopping, setze η <= 0.10 und max_depth <= 4.',
        },
      },
    },
  },
  'bias-variance-regularization': {
    title: 'Bias–Varianz & L1/L2-Regularisierung',
    summary:
      'Vergleiche das 3D-L1-Lasso-Oktaeder mit der L2-Ridge-Kugel an elliptischen Fehlerkonturen, zerlege MSE in Bias² + Varianz + σ² und nulle Rauschgewichte.',
    params: {
      regType: {
        label: 'Regularisierer',
        options: { 0: 'Keiner (Unregularisiert)', 1: 'L2 Ridge (Kugel)', 2: 'L1 Lasso (Diamant)' },
      },
      polyDegree: { label: 'Polynomgrad' },
      lambdaVal: { label: 'Strafstärke λ' },
      noiseFeatures: { label: 'Irrelevante Features' },
    },
    architecture: {
      title: 'Bias–Varianz-Zerlegung & L1/L2-Normkugel-Geometrie',
      nodes: {
        features: { label: 'Polynom-Basis', role: 'Grad d + irrelevante Rauschspalten' },
        penalty: { label: 'L1 / L2 Normball', role: 'Diamantspitzen vs. glatte Kugel' },
        bias: { label: 'Bias²-Schätzer', role: 'Struktureller Underfitting-Fehler' },
        variance: { label: 'Varianz-Schätzer', role: 'Stichproben-Schwankung & Rauschen' },
        mse: { label: 'Erwarteter Test-MSE', role: 'Minimum von Bias² + Varianz + σ²' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Erwarteter Test-MSE zerfällt in Bias² + Varianz + irreduzibles Rauschen σ². Regularisierung akzeptiert minimalen Bias, um massive Varianz zu kappen.',
        codeLines: [
          '# L2 Ridge (Schrumpfung) vs. L1 Lasso (exakte Sparsity)',
          'from sklearn.linear_model import Ridge, Lasso',
          'ridge = Ridge(alpha=3.0).fit(X_tr, y_tr)   # schrumpft Gewichte',
          'lasso = Lasso(alpha=0.15).fit(X_tr, y_tr)  # exakte Nullen auf Rauschen!',
          'zero_pct = (lasso.coef_ == 0).mean() * 100',
          'print(f"Lasso setzte {zero_pct:.0f}% der Rauschgewichte auf 0")',
        ],
        challenge: {
          prompt:
            'Warum setzt L1 (Lasso) irrelevante Gewichte geometrisch auf EXAKT null, während L2 (Ridge) sie nur nahe null schrumpft?',
          choices: {
            corners: 'Der L1-Normball ist ein Diamant/Oktaeder mit spitzen Ecken direkt auf den Koordinatenachsen (w_j = 0)',
            random: 'Lasso löscht zufällig 50% der Gewichte vor dem Gradientenabstieg',
            larger: 'L1 verwendet immer eine größere Lernrate als L2',
          },
          successFeedback: 'Genau! Elliptische Verlustkonturen berühren fast immer zuerst die spitzen L1-Diamantecken auf den Achsen.',
          hintFeedback: 'Wechsle zwischen L2 Ridge und L1 Lasso und beobachte Zero Wts von 0% auf 67% springen!',
        },
      },
      intermediate: {
        summary:
          'Ein unregularisiertes Polynom 9. Grades hat kaum Bias, sprengt aber die Varianz. Balanciere Grad und λ im Minimum der U-Kurve.',
        codeLines: [
          '# Alpha per Cross-Validation am Bias-Varianz-Minimum wählen',
          'from sklearn.linear_model import RidgeCV',
          'model = make_pipeline(PolynomialFeatures(4), StandardScaler(),',
          '                      RidgeCV(alphas=[0.1, 1.0, 3.0, 10.0]))',
          'model.fit(X_train, y_train)',
          'print("Test MSE:", mean_squared_error(y_val, model.predict(X_val)))',
        ],
        challenge: {
          prompt:
            'Varianz-Explosion bändigen: Grad 9 ohne Strafe sprengte die Varianz! Erreiche Test MSE <= 0.24 und Variance <= 0.14.',
          successFeedback: 'Sweet Spot getroffen! Regularisierung zähmte die Varianz bei niedrigem Bias².',
          hintFeedback: 'Wähle L2 Ridge oder L1 Lasso, erhöhe λ >= 2 und senke Polynomgrad auf 3–5.',
        },
      },
      advanced: {
        summary:
          'Bei 16+ irrelevanten Rauschspalten lässt L2 Ridge alle Spalten aktiv. Nur L1 Lasso nullt >= 60% des Rauschens sauber auf 0.',
        codeLines: [
          '# Hochdimensionale Sparse-Recovery mit LassoCV',
          'from sklearn.linear_model import LassoCV',
          'lasso = LassoCV(cv=5, max_iter=5000).fit(X_tr_scaled, y_tr)',
          'selected = np.where(np.abs(lasso.coef_) > 1e-6)[0]',
          'print(f"Behalten: {len(selected)}/{X_tr.shape[1]} Signal-Features")',
          'print("Sparse MSE:", mean_squared_error(y_val, lasso.predict(X_val_scaled)))',
        ],
        challenge: {
          prompt:
            'Staff Sparse Recovery: Bei >= 16 Irrelevanten Features lässt Ridge 0% Nullen! Erreiche SPARSE OPTIMAL (Zero Wts >= 60%, Test MSE <= 0.21)!',
          successFeedback: 'Perfekte Sparse Recovery! Die L1-Diamantgeometrie eliminierte Rauschspalten und minimierte Test MSE.',
          hintFeedback: 'Behalte >= 16 Irrelevante Features; wähle L1 Lasso (Diamant), λ = 3–5 und Grad = 3–4.',
        },
      },
    },
  },
  'pca-umap-clustering': {
    title: 'PCA, UMAP & Clustering',
    summary:
      'Entfalte gekrümmte 3D-Mannigfaltigkeiten von linearer PCA-SVD zu UMAP-Graphen und vergleiche k-Means-Voronoi-Schnitte mit HDBSCAN-Dichteschutz.',
    params: {
      embedMethod: {
        label: 'Dimensionsreduktion',
        options: { 0: 'PCA (Lineare SVD)', 1: 'UMAP (Mannigfaltigkeitsgraph)' },
      },
      clusterAlgo: {
        label: 'Clustering-Algo',
        options: { 0: 'k-Means (Sphärisch)', 1: 'HDBSCAN (Dichte + Rauschen)' },
      },
      manifoldShape: {
        label: 'Datengeometrie',
        options: { 0: 'Gauß-Wolken (Linear)', 1: 'Konzentrische Ringe + Ausreißer' },
      },
      nNeighbors: { label: 'UMAP n_neighbors' },
    },
    architecture: {
      title: 'Mannigfaltigkeits-Reduktion (PCA/UMAP) & Dichte-Clustering',
      nodes: {
        highdim: { label: 'Hochdim. Embeddings', role: 'Dichte Vektoren plus Ausreißer' },
        embed: { label: 'PCA SVD / UMAP', role: 'Globale Varianz vs. lokaler Geodätengraph' },
        cluster: { label: 'k-Means / HDBSCAN', role: 'Voronoi-Kugeln vs. Dichtekomponenten' },
        noise: { label: 'Ausreißer-Quarantäne', role: 'Markiert dünnes Rauschen als -1' },
        eval: { label: 'Silhouette & Trust', role: 'Prüft Trennung & Nachbarschaftstreue' },
      },
    },
    tiers: {
      basic: {
        summary:
          'PCA projiziert linear entlang maximaler SVD-Varianz; UMAP bewahrt lokale Nachbarschaften gekrümmter Mannigfaltigkeiten. HDBSCAN trennt beliebige Formen plus Rauschen.',
        codeLines: [
          '# Nichtlineares UMAP-Embedding + dichtebasiertes HDBSCAN',
          'import umap, hdbscan',
          'Z = umap.UMAP(n_neighbors=15, min_dist=0.1, n_components=2).fit_transform(X)',
          'labels = hdbscan.HDBSCAN(min_cluster_size=25).fit_predict(Z)',
          'noise_cnt = (labels == -1).sum()  # Ausreißer sauber isoliert!',
          'print("Cluster:", len(set(labels) - {-1}), "Noise:", noise_cnt)',
        ],
        challenge: {
          prompt:
            'Warum scheitert k-Means an konzentrischen Ringen, obwohl beide Ringe klar getrennt sind, während HDBSCAN sie sauber findet?',
          choices: {
            voronoi: 'k-Means zerlegt den Raum in konvexe Voronoi-Zellen um Zentroide und zerschneidet Ringe statt zusammenhängender Dichte zu folgen',
            supervised: 'HDBSCAN benötigt Ground-Truth-Klassenlabels, k-Means nicht',
            svd: 'k-Means funktioniert nur auf eindimensionalen Arrays',
          },
          successFeedback: 'Genau! Bei nicht-konvexen Formen oder Ausreißern schlägt dichtebasiertes HDBSCAN k-Means deutlich.',
          hintFeedback: 'Vergleiche bei Konzentrischen Ringen Silhouette & Noise Guard für k-Means vs. HDBSCAN!',
        },
      },
      intermediate: {
        summary:
          'Lineare PCA + k-Means drücken gekrümmte Ringe ineinander (Silhouette 0.19). UMAP + HDBSCAN entfalten die Mannigfaltigkeit sauber.',
        codeLines: [
          '# Embedding-Treue & Cluster-Kohäsion validieren',
          'from sklearn.manifold import trustworthiness',
          'from sklearn.metrics import silhouette_score',
          'Z = umap.UMAP(n_neighbors=15, random_state=42).fit_transform(X)',
          'labels = hdbscan.HDBSCAN(min_cluster_size=20).fit_predict(Z)',
          'print("Trust:", trustworthiness(X, Z), "Sil:", silhouette_score(Z[labels>=0], labels[labels>=0]))',
        ],
        challenge: {
          prompt:
            'Mannigfaltigkeit entwirren: PCA + k-Means stürzten auf Silhouette 0.19 ab! Erreiche Silhouette >= 0.78 und Trustworthiness >= 90%.',
          successFeedback: 'Entwirrt! UMAP wahrte lokale Nachbarschaften und HDBSCAN trennte beide Ringe sauber.',
          hintFeedback: 'Behalte Konzentrische Ringe bei; wähle UMAP und HDBSCAN.',
        },
      },
      advanced: {
        summary:
          'n_neighbors balanciert lokale gegen globale Struktur: 5 zerfasert Cluster, 50 glättet Kurven weg. Stimme n_neighbors ∈ [10, 25] mit HDBSCAN ab.',
        codeLines: [
          '# Produktive Embedding-Cluster-Pipeline (z.B. RAG-Themenanalyse)',
          'Z = umap.UMAP(n_neighbors=15, min_dist=0.0, metric="cosine").fit_transform(emb)',
          'clusterer = hdbscan.HDBSCAN(min_cluster_size=30, prediction_data=True)',
          'labels = clusterer.fit_predict(Z)',
          'assert (labels == -1).any(), "Ausreißer-Quarantäne prüfen"',
          'print("Saubere Cluster entdeckt:", len(set(labels) - {-1}))',
        ],
        challenge: {
          prompt:
            'Staff Mannigfaltigkeits-Analyse: Erreiche auf Konzentrischen Ringen MANIFOLD CLEAN (Silhouette >= 0.80, Trust >= 94%, Noise Guard = 100%)!',
          successFeedback: 'Makellose Trennung! UMAP (k ∈ [10, 25]) + HDBSCAN erreichten 96% Treue, 0.84 Silhouette und 100% Ausreißerschutz.',
          hintFeedback: 'Behalte Konzentrische Ringe; wähle UMAP + HDBSCAN und stelle n_neighbors auf 10–25 ein.',
        },
      },
    },
  },
};
