export default {
  'linear-logistic-geometry': {
    title: 'Régression Linéaire & Logistique',
    summary:
      'Explorez projection OLS et hyperplans log-odds Sigmoïde en 3D, réduisez le conditionnement κ via StandardScaler et calibrez le seuil τ.',
    params: {
      modelType: {
        label: 'Famille de Modèle',
        options: { 0: 'OLS Linéaire (Non borné!)', 1: 'Huber Linéaire Robuste', 2: 'Logistique Sigmoïde (MLE)' },
      },
      featureScaled: {
        label: 'Mise à l’échelle',
        options: { 0: 'Brut Non Scalé (1e4×)', 1: 'StandardScaler (z-score)' },
      },
      outlierPct: { label: 'Valeurs aberrantes %' },
      threshold: { label: 'Seuil de Décision τ' },
    },
    architecture: {
      title: 'Pipeline Standardisé → Projection Linéaire → Classifieur Sigmoïde MLE',
      nodes: {
        scaler: { label: 'StandardScaler', role: 'Moyenne 0 et variance 1 pour réduire κ' },
        proj: { label: 'Projection Linéaire', role: 'Marge signée z = wᵀx + b' },
        sigmoid: { label: 'Lien Sigmoïde σ(z)', role: 'Projette les log-odds dans (0, 1)' },
        boundary: { label: 'Plan de Seuil τ', role: 'Arbitre précision vs rappel' },
        eval: { label: 'Entropie Croisée MLE', role: 'Minimum global convexe' },
      },
    },
    tiers: {
      basic: {
        summary:
          'OLS projette y orthogonalement sur X. En classification binaire, la Sigmoïde σ(wᵀx + b) convertit le score linéaire en probabilités calibrées.',
        codeLines: [
          '# Pipeline de Régression Logistique Standardisée (scikit-learn)',
          'from sklearn.pipeline import make_pipeline',
          'from sklearn.preprocessing import StandardScaler',
          'from sklearn.linear_model import LogisticRegression',
          'clf = make_pipeline(StandardScaler(), LogisticRegression(C=1.0))',
          'probs = clf.fit(X_train, y_train).predict_proba(X_test)[:, 1]',
        ],
        challenge: {
          prompt:
            'Pourquoi la Régression Linéaire OLS convient-elle mal à la classification binaire (y ∈ {0, 1}) face à la Régression Logistique ?',
          choices: {
            unbounded: 'OLS sort de [0, 1] et les points aberrants extrêmes font basculer la droite quadratique et la frontière',
            nonconvex: 'OLS est non convexe tandis que la Régression Logistique n’a pas de minimum global',
            slow: 'OLS n’accepte pas les variables numériques sans encodage one-hot',
          },
          successFeedback: 'Exact ! La Régression Logistique borne les sorties dans (0, 1) et optimise une entropie croisée convexe.',
          hintFeedback: 'Passez en OLS Linéaire et voyez Bounds basculer en OUT [0,1]!.',
        },
      },
      intermediate: {
        summary:
          'Avec un écart d’échelle de 1e4×, le conditionnement κ explose à 18 500. Ajustez toujours StandardScaler à l’intérieur du pipeline.',
        codeLines: [
          '# Ajuster le scaler UNIQUEMENT sur train pour éviter toute fuite',
          'scaler = StandardScaler().fit(X_train)',
          'X_tr_z = scaler.transform(X_train)  # κ chute de 18 500 -> 4.2!',
          'model = LogisticRegression(solver="lbfgs", max_iter=500)',
          'model.fit(X_tr_z, y_train)',
          'print("Log-loss:", log_loss(y_val, model.predict_proba(X_val_z)))',
        ],
        challenge: {
          prompt:
            'Réparez le classifieur mal conditionné : OLS brut sous 10% d’aberrants donne κ = 18.5k ! Atteignez CONVERGED, Cond κ = WELL et Log-Loss <= 0.35.',
          successFeedback: 'Convergence nette ! StandardScaler ramène κ à 4.2 et Sigmoïde abaisse la perte log.',
          hintFeedback: 'Gardez >= 10% d’aberrants ; choisissez Logistique Sigmoïde et StandardScaler.',
        },
      },
      advanced: {
        summary:
          'Même un modèle bien conditionné chute en production si τ = 0.80 est décalé. Optimisez conjointement normalisation, Sigmoïde MLE et seuil τ.',
        codeLines: [
          '# Calibrer le seuil τ sur la courbe précision-rappel de validation',
          'probs = clf.predict_proba(X_val)[:, 1]',
          'best_t = max(np.linspace(0.2, 0.8, 13),',
          '             key=lambda t: f1_score(y_val, probs >= t))',
          'preds = (clf.predict_proba(X_test)[:, 1] >= best_t).astype(int)',
          'print(f"tau optimal={best_t:.2f}, F1={f1_score(y_test, preds):.2f}")',
        ],
        challenge: {
          prompt:
            'Réglage Staff : Avec 15% d’aberrants, corrigez OLS + τ = 0.80 vers CONVERGED, Log-Loss <= 0.35 et F1 Score >= 0.82 !',
          successFeedback: 'Classifieur prêt pour la prod ! StandardScaler + Sigmoïde + τ = 0.50 excellent même à 15% d’aberrants.',
          hintFeedback: 'Gardez >= 15% d’aberrants ; activez Logistique Sigmoïde, StandardScaler et τ vers 0.50.',
        },
      },
    },
  },
  'decision-trees-splitting': {
    title: 'Arbres de Décision & Impureté',
    summary:
      'Visualisez des plans orthogonaux 3D découper l’espace par Gini et Entropie de Shannon, repérez la mémorisation profonde et élaguez avec ccp_alpha.',
    params: {
      criterion: {
        label: 'Critère d’Impureté',
        options: { 0: 'Impureté de Gini (1 − Σp²)', 1: 'Entropie Shannon (−Σp log p)' },
      },
      maxDepth: { label: 'max_depth' },
      minSamplesLeaf: { label: 'min_samples_leaf' },
      ccpAlpha: {
        label: 'Élagage Cost-Complexity',
        options: { 0: 'Désactivé (0)', 1: 'Léger (0.01)', 2: 'Fort (0.08)' },
      },
    },
    architecture: {
      title: 'Séparateur Glouton CART & Élagueur Cost-Complexity',
      nodes: {
        root: { label: 'Pool Racine', role: 'Calcule Gini / Entropie parente' },
        splitter: { label: 'Scan Orthogonal', role: 'Maximise la baisse d’impureté pondérée' },
        grower: { label: 'Partitionneur Récursif', role: 'Impose max_depth & min_samples_leaf' },
        pruner: { label: 'Élagueur CCP Alpha', role: 'Supprime les sous-arbres surappris' },
        eval: { label: 'Garde Généralisation', role: 'Surveille l’écart train vs validation' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un arbre CART découpe l’espace par plans parallèles aux axes en choisissant gloutonnement la coupe maximisant le gain de Gini ou d’Entropie.',
        codeLines: [
          '# Arbre de Décision CART régularisé (scikit-learn)',
          'from sklearn.tree import DecisionTreeClassifier',
          'tree = DecisionTreeClassifier(',
          '    criterion="gini", max_depth=4,',
          '    min_samples_leaf=5, ccp_alpha=0.01,',
          ').fit(X_train, y_train)',
        ],
        challenge: {
          prompt:
            'Que se passe-t-il avec max_depth=None et min_samples_leaf=1 sur un jeu de données contenant 10% d’étiquettes bruitées ?',
          choices: {
            memorize: 'L’arbre crée des feuilles d’un seul point mémorisant chaque bruit (~100% train), faisant chuter la validation',
            underfit: 'L’arbre refuse de se diviser et prédit partout la classe majoritaire',
            linear: 'L’arbre se réduit automatiquement à un seul hyperplan diagonal',
          },
          successFeedback: 'Exact ! Un arbre non borné mémorise le bruit ; limitez toujours profondeur, feuille ou ccp_alpha.',
          hintFeedback: 'Montez max_depth à 9 et min_samples_leaf à 1 pour comparer Train Acc et Val Acc.',
        },
      },
      intermediate: {
        summary:
          'Le pré-élagage par max_depth et min_samples_leaf empêche l’isolation de points aberrants et referme l’écart train–validation.',
        codeLines: [
          '# Pré-élagage : borner la profondeur et la taille minimale des feuilles',
          'tree = DecisionTreeClassifier(',
          '    criterion="gini", max_depth=5,',
          '    min_samples_leaf=8, random_state=42,',
          ').fit(X_train, y_train)',
          'print("Écart:", round(tree.score(X_train, y_train) - tree.score(X_val, y_val), 3))',
        ],
        challenge: {
          prompt:
            'Soignez le surapprentissage : Profondeur 9 + min_samples_leaf = 1 dépasse 20% d’écart ! Visez Overfit Gap <= 6% et Val Acc >= 88%.',
          successFeedback: 'Surapprentissage maîtrisé ! Le pré-élagage a hissé la validation au-dessus de 88%.',
          hintFeedback: 'Réduisez max_depth (4–5) et augmentez min_samples_leaf (>= 5) ou activez CCP Léger.',
        },
      },
      advanced: {
        summary:
          'L’élagage Cost-Complexity minimise R_α(T) = R(T) + α|T| pour ne conserver que les branches porteuses de vrai signal.',
        codeLines: [
          '# Post-élagage par chemin Cost-Complexity (ccp_alpha)',
          'path = DecisionTreeClassifier(criterion="entropy").cost_complexity_pruning_path(X_tr, y_tr)',
          'best_alpha = min(path.ccp_alphas, key=lambda a: val_err(a))',
          'pruned = DecisionTreeClassifier(criterion="entropy", max_depth=5,',
          '                                min_samples_leaf=6, ccp_alpha=best_alpha)',
          'pruned.fit(X_tr, y_tr)  # Compact, lisible et haute Val Acc!',
        ],
        challenge: {
          prompt:
            'Maîtrise Élagage : Transformez l’arbre profondeur 10 en PRUNED OPTIMAL (Leaves <= 14, Gap <= 5%, Val Acc >= 89%, CCP ON) !',
          successFeedback: 'Élagage chirurgical ! ccp_alpha + régularisation produisent <= 14 feuilles à >= 89% de validation.',
          hintFeedback: 'Activez Élagage CCP Léger (0.01), réglez max_depth = 4–5 et min_samples_leaf >= 5.',
        },
      },
    },
  },
  'bagging-random-forests': {
    title: 'Bagging & Forêts Aléatoires',
    summary:
      'Observez une canopée 3D réduire la variance selon ρσ² + (1−ρ)σ²/B, briser la corrélation par sqrt(p) et scorer l’OOB (36.8%) gratuitement.',
    params: {
      maxFeaturesMode: {
        label: 'Variables par Coupe',
        options: { 0: 'Toutes les Variables (Bagging)', 1: 'Sous-échantillon sqrt(p) (RF)' },
      },
      bootstrapOn: {
        label: 'Rééchantillonnage Bootstrap',
        options: { 0: 'Désactivé (Jeu complet)', 1: 'Activé (63.2% In / 36.8% OOB)' },
      },
      numTrees: { label: 'Nombre d’Arbres (B)' },
      dominantFeature: {
        label: 'Prédicteur Dominant',
        options: { 0: 'Variables Équilibrées', 1: '1 Variable Très Dominante' },
      },
    },
    architecture: {
      title: 'Forêt Bootstrap Parallèle, Décorrélateur & Validateur OOB',
      nodes: {
        bootstrap: { label: 'Échantillonneur Bootstrap', role: '63.2% tirages + 36.8% hors-sac OOB' },
        subsampler: { label: 'Masque sqrt(p)', role: 'Décorrèle les coupes entre arbres (ρ ↓)' },
        forest: { label: 'Essaim d’Arbres', role: 'B arbres profonds indépendants' },
        vote: { label: 'Agrégateur Variance', role: 'Réduction ρσ² + (1−ρ)σ²/B' },
        oob: { label: 'Validateur OOB', role: 'Score gratuit sans jeu de validation' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Moyenner B arbres divise la variance par B, mais la corrélation impose un plancher ρσ². Les Forêts Aléatoires tirent sqrt(p) variables par coupe pour effondrer ρ.',
        codeLines: [
          '# Forêt Aléatoire avec décorrélation sqrt(p) + score OOB gratuit',
          'from sklearn.ensemble import RandomForestClassifier',
          'rf = RandomForestClassifier(',
          '    n_estimators=100, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, n_jobs=-1,',
          ').fit(X_train, y_train)',
        ],
        challenge: {
          prompt:
            'Face à une variable dominante, pourquoi la Forêt Aléatoire (max_features="sqrt") bat-elle le Bagging pur (max_features=1.0) ?',
          choices: {
            decorrelate: 'Masquer aléatoirement la variable dominante décorrèle les arbres (baisse ρ) et brise le plancher ρσ²',
            bias: 'Le sous-échantillonnage supprime totalement le biais d’entraînement',
            sequential: 'La Forêt Aléatoire entraîne les arbres en séquence sur les résidus',
          },
          successFeedback: 'Exact ! Réduire la corrélation ρ entre arbres est la force mathématique clé des Forêts Aléatoires.',
          hintFeedback: 'Basculez Variables par Coupe avec 1 Variable Dominante active et suivez Tree Corr ρ.',
        },
      },
      intermediate: {
        summary:
          'Le Bagging pur bloque à ρ = 0.74 sous une variable dominante. Passez à sqrt(p) et augmentez le nombre d’arbres B.',
        codeLines: [
          '# Briser le plancher de corrélation ρσ² avec max_features="sqrt"',
          'rf = RandomForestClassifier(',
          '    n_estimators=60, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, random_state=42,',
          ').fit(X_train, y_train)',
          'print("Précision OOB:", round(rf.oob_score_ * 100, 1))',
        ],
        challenge: {
          prompt:
            'Cassez le plancher ρ : Bagging (11 arbres) stagne à ρ = 0.74 ! Atteignez Tree Corr ρ <= 0.30, Var Drop >= 72% et OOB Acc >= 92%.',
          successFeedback: 'Corrélation brisée ! sqrt(p) a fait tomber ρ à 0.24 et porté OOB au-delà de 92%.',
          hintFeedback: 'Gardez 1 Variable Dominante ; activez sqrt(p) et montez B >= 41.',
        },
      },
      advanced: {
        summary:
          'Allier Bootstrap (OOB 36.8%), décorrélation sqrt(p) et B >= 80 arbres assure une chute quasi asymptotique de la variance.',
        codeLines: [
          '# Réduction asymptotique : Var = rho * s^2 + (1 - rho) * s^2 / B',
          'rf = RandomForestClassifier(',
          '    n_estimators=91, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, n_jobs=-1,',
          ').fit(X_train, y_train)',
          'assert rf.oob_score_ >= 0.93, "Augmentez B ou la décorrélation"',
        ],
        challenge: {
          prompt:
            'Architecture Staff : Sous Variable Dominante, activez Bootstrap + sqrt(p) + B >= 80 pour DECORRELATED et Var Drop >= 75% !',
          successFeedback: 'Forêt modèle ! Bootstrap OOB + sqrt(p) + 80+ arbres ont réduit la variance de >= 75%.',
          hintFeedback: 'Gardez Variable Dominante ON ; activez Bootstrap, sqrt(p) et B >= 81.',
        },
      },
    },
  },
  'gradient-boosted-trees': {
    title: 'Arbres Boostés par Gradient (GBDT)',
    summary:
      'Suivez des vagues séquentielles de résidus aplatir l’erreur 3D via poids de Newton, histogrammes 256-bins, taux η et arrêt précoce.',
    params: {
      splitAlgo: {
        label: 'Recherche de Coupes',
        options: { 0: 'Tri Exact Glouton (Lent)', 1: 'Histogramme 256-Bin (Rapide)' },
      },
      earlyStopping: {
        label: 'Arrêt Précoce',
        options: { 0: 'Off (Toutes les rondes)', 1: 'On (Meilleur Val)' },
      },
      learningRate: { label: 'Taux d’Apprentissage η' },
      maxDepth: { label: 'Profondeur max_depth' },
      numRounds: { label: 'Rondes de Boosting' },
    },
    architecture: {
      title: 'Pipeline GBDT Histogramme & Newton 2nd Ordre (XGBoost / LightGBM)',
      nodes: {
        base: { label: 'Score Initial F₀', role: 'Prédiction a priori constante' },
        grads: { label: 'Newton gᵢ / hᵢ', role: 'Résidus de Taylor 1er & 2nd ordre' },
        hist: { label: 'Histogramme 256-Bin', role: 'Scan de coupure O(N) par quantiles' },
        shrink: { label: 'Contraction η·hₘ', role: 'Petits pas additifs régularisés' },
        early: { label: 'Porte Early-Stop', role: 'Figer au minimum de perte validation' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Contrairement aux Forêts parallèles, le Gradient Boosting entraîne des arbres peu profonds en séquence sur les gradients négatifs résiduels.',
        codeLines: [
          '# GBDT Histogramme (XGBoost / LightGBM / HistGradientBoosting)',
          'import xgboost as xgb',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist", learning_rate=0.10,',
          '    max_depth=4, n_estimators=120, early_stopping_rounds=15,',
          ').fit(X_tr, y_tr, eval_set=[(X_val, y_val)], verbose=False)',
        ],
        challenge: {
          prompt:
            'Pourquoi GBDT utilise-t-il des arbres PEU PROFONDS (max_depth = 3–5) à faible η alors que Random Forest bâtit des arbres profonds ?',
          choices: {
            residuals: 'Le boosting réduit le biais en séquence ; des arbres profonds mémorisent les résidus bruités et surapprennent',
            cannot: 'XGBoost et LightGBM interdisent mathématiquement toute profondeur > 5',
            slower: 'Random Forest ne peut pas paralléliser des arbres peu profonds',
          },
          successFeedback: 'Exact ! Random Forest réduit la variance via des arbres profonds ; GBDT réduit le biais via des apprenants faibles.',
          hintFeedback: 'Montez max_depth à 8 et η à 0.45 et regardez Val Loss grimper.',
        },
      },
      intermediate: {
        summary:
          'Un η élevé (0.45) et une profondeur 8 dépassent les résidus tandis que le tri exact ralentit. Passez à Histogramme 256-bin + faible η.',
        codeLines: [
          '# Maîtriser le surapprentissage GBDT & accélérer 5x+',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist",      # coupes O(N) par 256 bins',
          '    learning_rate=0.10,      # pas de contraction doux',
          '    max_depth=4, reg_lambda=2.0,',
          ').fit(X_tr, y_tr)',
        ],
        challenge: {
          prompt:
            'Corrigez le boosting : Tri Exact + η=0.45 + Profondeur 8 surapprend lentement ! Visez Val Loss <= 0.22 et Speedup >= 4.5x.',
          successFeedback: 'GBDT maîtrisé ! Histogrammes 256-bin + petit η + faible profondeur combinent vitesse et précision.',
          hintFeedback: 'Choisissez Histogramme 256-Bin, baissez η <= 0.15 et max_depth <= 5.',
        },
      },
      advanced: {
        summary:
          'Sur 10M de lignes tabulaires, Histogrammes 256-bin + η <= 0.10 + max_depth <= 5 + Arrêt Précoce optimisent AUC à 5× vitesse.',
        codeLines: [
          '# GBDT Staff : Hist + régularisation L2 + Arrêt Précoce',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist", max_bin=256, learning_rate=0.05,',
          '    max_depth=4, n_estimators=200, subsample=0.8,',
          '    early_stopping_rounds=20, eval_metric="logloss",',
          ').fit(X_tr, y_tr, eval_set=[(X_val, y_val)])',
        ],
        challenge: {
          prompt:
            'Benchmark Tabulaire Staff : Avec >= 120 Rondes atteignez OPTIMAL GBDT (Val Loss <= 0.20, Speedup >= 5.0x, Arrêt Précoce ON) !',
          successFeedback: 'GBDT de niveau Staff ! Histogrammes + faible η + profondeur <= 4 + Early Stopping au sommet.',
          hintFeedback: 'Gardez >= 120 Rondes ; activez Histogramme & Arrêt Précoce, réglez η <= 0.10 et max_depth <= 4.',
        },
      },
    },
  },
  'bias-variance-regularization': {
    title: 'Biais–Variance & Régularisation L1/L2',
    summary:
      'Observez l’Octaèdre L1 Lasso face à la Sphère L2 Ridge sur les contours de perte en 3D, décomposez le MSE en Biais² + Variance + σ² et annulez le bruit.',
    params: {
      regType: {
        label: 'Régulariseur',
        options: { 0: 'Aucun (Non régularisé)', 1: 'L2 Ridge (Sphère)', 2: 'L1 Lasso (Diamant)' },
      },
      polyDegree: { label: 'Degré Polynomial' },
      lambdaVal: { label: 'Pénalité λ' },
      noiseFeatures: { label: 'Variables Inutiles' },
    },
    architecture: {
      title: 'Décomposition Biais–Variance & Géométrie des Normes L1/L2',
      nodes: {
        features: { label: 'Base Polynomiale', role: 'Degré d + colonnes de bruit inutiles' },
        penalty: { label: 'Boule L1 / L2', role: 'Sommets du diamant vs sphère lisse' },
        bias: { label: 'Estimateur Biais²', role: 'Erreur structurelle de sous-ajustement' },
        variance: { label: 'Estimateur Variance', role: 'Instabilité d’échantillonnage' },
        mse: { label: 'MSE de Test', role: 'Minimum de Biais² + Variance + σ²' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Le MSE attendu se décompose en Biais² + Variance + bruit irréductible σ². La régularisation cède un léger biais pour effondrer la variance.',
        codeLines: [
          '# Comparer L2 Ridge (contraction) vs L1 Lasso (parcimonie exacte)',
          'from sklearn.linear_model import Ridge, Lasso',
          'ridge = Ridge(alpha=3.0).fit(X_tr, y_tr)   # contracte les poids',
          'lasso = Lasso(alpha=0.15).fit(X_tr, y_tr)  # zéros exacts sur le bruit!',
          'zero_pct = (lasso.coef_ == 0).mean() * 100',
          'print(f"Lasso a annulé {zero_pct:.0f}% des coefficients bruités")',
        ],
        challenge: {
          prompt:
            'Géométriquement, pourquoi L1 (Lasso) met-il des poids inutiles à ZÉRO exact alors que L2 (Ridge) les approche seulement de zéro ?',
          choices: {
            corners: 'La boule L1 est un diamant/octaèdre aux sommets pointus situés sur les axes où w_j = 0',
            random: 'Lasso supprime au hasard 50% des poids avant la descente de gradient',
            larger: 'L1 utilise toujours un taux d’apprentissage plus élevé que L2',
          },
          successFeedback: 'Exact ! Les ellipses de perte rencontrent d’abord les coins du diamant L1 sur les axes.',
          hintFeedback: 'Alternez L2 Ridge et L1 Lasso et voyez Zero Wts grimper de 0% à 67%.',
        },
      },
      intermediate: {
        summary:
          'Un polynôme degré 9 non régularisé a peu de biais mais explose en variance. Ajustez degré et λ au creux de la courbe en U.',
        codeLines: [
          '# Choisir alpha par validation croisée au creux Biais-Variance',
          'from sklearn.linear_model import RidgeCV',
          'model = make_pipeline(PolynomialFeatures(4), StandardScaler(),',
          '                      RidgeCV(alphas=[0.1, 1.0, 3.0, 10.0]))',
          'model.fit(X_train, y_train)',
          'print("MSE équilibré:", mean_squared_error(y_val, model.predict(X_val)))',
        ],
        challenge: {
          prompt:
            'Calmez la variance : Degré 9 sans pénalité fait exploser Variance ! Atteignez Test MSE <= 0.24 et Variance <= 0.14.',
          successFeedback: 'Point d’équilibre atteint ! La régularisation a réduit la variance tout en gardant Biais² bas.',
          hintFeedback: 'Choisissez L2 Ridge ou L1 Lasso, montez λ >= 2 et abaissez Degré Polynomial à 3–5.',
        },
      },
      advanced: {
        summary:
          'Face à 16+ variables inutiles, L2 Ridge laisse tout actif. Passez à L1 Lasso pour annuler >= 60% du bruit et minimiser Test MSE.',
        codeLines: [
          '# Récupération parcimonieuse en grande dimension avec LassoCV',
          'from sklearn.linear_model import LassoCV',
          'lasso = LassoCV(cv=5, max_iter=5000).fit(X_tr_scaled, y_tr)',
          'selected = np.where(np.abs(lasso.coef_) > 1e-6)[0]',
          'print(f"Retenues : {len(selected)}/{X_tr.shape[1]} variables utiles")',
          'print("MSE parcimonieux:", mean_squared_error(y_val, lasso.predict(X_val_scaled)))',
        ],
        challenge: {
          prompt:
            'Parcimonie Staff : Avec >= 16 Variables Inutiles, atteignez SPARSE OPTIMAL (Zero Wts >= 60%, Test MSE <= 0.21) !',
          successFeedback: 'Parcimonie maîtrisée ! Le diamant L1 a éliminé les variables parasites et minimisé Test MSE.',
          hintFeedback: 'Gardez >= 16 Variables Inutiles ; prenez L1 Lasso (Diamant), λ = 3–5 et Degré = 3–4.',
        },
      },
    },
  },
  'pca-umap-clustering': {
    title: 'PCA, UMAP & Clustering',
    summary:
      'Dépliez des variétés 3D non linéaires de PCA SVD vers UMAP et comparez les coupes Voronoï de k-Means au filtrage de bruit par densité HDBSCAN.',
    params: {
      embedMethod: {
        label: 'Réduction de Dimension',
        options: { 0: 'PCA (SVD Linéaire)', 1: 'UMAP (Graphe Variété)' },
      },
      clusterAlgo: {
        label: 'Algorithme Clustering',
        options: { 0: 'k-Means (Sphérique)', 1: 'HDBSCAN (Densité + Bruit)' },
      },
      manifoldShape: {
        label: 'Géométrie des Données',
        options: { 0: 'Nuages Gaussiens (Linéaire)', 1: 'Anneaux Concentriques + Bruit' },
      },
      nNeighbors: { label: 'UMAP n_neighbors' },
    },
    architecture: {
      title: 'Réduction de Variété (PCA/UMAP) & Clustering par Densité',
      nodes: {
        highdim: { label: 'Embeddings Haute Dim', role: 'Vecteurs denses + points aberrants' },
        embed: { label: 'PCA SVD / UMAP', role: 'Variance globale vs graphe géodésique' },
        cluster: { label: 'k-Means / HDBSCAN', role: 'Sphères Voronoï vs densité connexe' },
        noise: { label: 'Quarantaine Bruit', role: 'Étiquette les points isolés en -1' },
        eval: { label: 'Silhouette & Fidélité', role: 'Mesure séparation et voisinages' },
      },
    },
    tiers: {
      basic: {
        summary:
          'PCA projette linéairement selon la variance SVD tandis qu’UMAP préserve la topologie locale courbe. HDBSCAN détecte des formes arbitraires et isole le bruit.',
        codeLines: [
          '# Projection non linéaire UMAP + clustering par densité HDBSCAN',
          'import umap, hdbscan',
          'Z = umap.UMAP(n_neighbors=15, min_dist=0.1, n_components=2).fit_transform(X)',
          'labels = hdbscan.HDBSCAN(min_cluster_size=25).fit_predict(Z)',
          'noise_cnt = (labels == -1).sum()  # Aberrants isolés proprement!',
          'print("Clusters:", len(set(labels) - {-1}), "Bruit:", noise_cnt)',
        ],
        challenge: {
          prompt:
            'Pourquoi k-Means échoue-t-il sur des anneaux concentriques nettement séparés alors que HDBSCAN réussit ?',
          choices: {
            voronoi: 'k-Means partitionne l’espace en cellules Voronoï convexes autour des centroïdes, tranchant les anneaux au lieu de suivre la densité',
            supervised: 'HDBSCAN exige des étiquettes supervisées contrairement à k-Means',
            svd: 'k-Means ne fonctionne que sur des vecteurs unidimensionnels',
          },
          successFeedback: 'Exact ! Sur des groupes non convexes ou bruités, HDBSCAN surpasse largement k-Means.',
          hintFeedback: 'Sur Anneaux Concentriques, comparez Silhouette et Noise Guard entre k-Means et HDBSCAN.',
        },
      },
      intermediate: {
        summary:
          'PCA linéaire + k-Means écrasent les anneaux courbes (Silhouette 0.19). Passer à UMAP + HDBSCAN déplie la variété et sépare chaque anneau.',
        codeLines: [
          '# Valider fidélité du voisinage et cohésion des clusters',
          'from sklearn.manifold import trustworthiness',
          'from sklearn.metrics import silhouette_score',
          'Z = umap.UMAP(n_neighbors=15, random_state=42).fit_transform(X)',
          'labels = hdbscan.HDBSCAN(min_cluster_size=20).fit_predict(Z)',
          'print("Trust:", trustworthiness(X, Z), "Sil:", silhouette_score(Z[labels>=0], labels[labels>=0]))',
        ],
        challenge: {
          prompt:
            'Dépliez la variété : PCA + k-Means fait chuter Silhouette à 0.19 ! Atteignez Silhouette >= 0.78 et Trustworthiness >= 90%.',
          successFeedback: 'Variété dépliée ! UMAP a conservé les voisinages locaux et HDBSCAN a séparé les anneaux.',
          hintFeedback: 'Gardez Anneaux Concentriques ; activez UMAP et HDBSCAN.',
        },
      },
      advanced: {
        summary:
          'n_neighbors arbitre local vs global : trop petit (5) fragmente, trop grand (50) écrase les courbes. Réglez n_neighbors ∈ [10, 25] avec HDBSCAN.',
        codeLines: [
          '# Pipeline clustering d’embeddings (ex. découverte de thèmes RAG)',
          'Z = umap.UMAP(n_neighbors=15, min_dist=0.0, metric="cosine").fit_transform(emb)',
          'clusterer = hdbscan.HDBSCAN(min_cluster_size=30, prediction_data=True)',
          'labels = clusterer.fit_predict(Z)',
          'assert (labels == -1).any(), "Vérifier quarantaine du bruit"',
          'print("Clusters propres découverts:", len(set(labels) - {-1}))',
        ],
        challenge: {
          prompt:
            'Exploration Staff : Sur Anneaux Concentriques réglez UMAP n_neighbors + HDBSCAN vers MANIFOLD CLEAN (Silhouette >= 0.80, Trust >= 94%, Noise = 100%) !',
          successFeedback: 'Séparation impeccable ! UMAP (k ∈ [10, 25]) + HDBSCAN atteignent 96% fidélité, 0.84 Silhouette et 100% quarantaine.',
          hintFeedback: 'Gardez Anneaux Concentriques ; sélectionnez UMAP + HDBSCAN avec n_neighbors entre 10 et 25.',
        },
      },
    },
  },
};
