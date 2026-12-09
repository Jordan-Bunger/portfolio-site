export default {
  'linear-logistic-geometry': {
    title: 'Regressão Linear e Logística',
    summary:
      'Explore projeção ortogonal OLS vs. hiperplanos log-odds Sigmoide em 3D, reduza o condicionamento κ com StandardScaler e calibre o limiar τ.',
    params: {
      modelType: {
        label: 'Família do Modelo',
        options: { 0: 'OLS Linear (Sem limites!)', 1: 'Huber Linear Robusto', 2: 'Logística Sigmoide (MLE)' },
      },
      featureScaled: {
        label: 'Escala de Features',
        options: { 0: 'Bruto Não Escalado (1e4×)', 1: 'StandardScaler (z-score)' },
      },
      outlierPct: { label: 'Outliers %' },
      threshold: { label: 'Limiar de Decisão τ' },
    },
    architecture: {
      title: 'Pipeline Padronizado → Projeção Linear → Classificador Sigmoide MLE',
      nodes: {
        scaler: { label: 'StandardScaler', role: 'Média 0 e variância 1 para reduzir κ' },
        proj: { label: 'Projeção Linear', role: 'Margem com sinal z = wᵀx + b' },
        sigmoid: { label: 'Link Sigmoide σ(z)', role: 'Mapeia log-odds em (0, 1) válidos' },
        boundary: { label: 'Plano de Limiar τ', role: 'Equilibra precisão e revocação' },
        eval: { label: 'Entropia Cruzada MLE', role: 'Convergência global convexa' },
      },
    },
    tiers: {
      basic: {
        summary:
          'OLS projeta y ortogonalmente sobre X. Na classificação binária, aplicar Sigmoide σ(wᵀx + b) gera probabilidades calibradas.',
        codeLines: [
          '# Pipeline de Regressão Logística Padronizada (scikit-learn)',
          'from sklearn.pipeline import make_pipeline',
          'from sklearn.preprocessing import StandardScaler',
          'from sklearn.linear_model import LogisticRegression',
          'clf = make_pipeline(StandardScaler(), LogisticRegression(C=1.0))',
          'probs = clf.fit(X_train, y_train).predict_proba(X_test)[:, 1]',
        ],
        challenge: {
          prompt:
            'Por que a Regressão Linear OLS é inadequada para classificação binária (y ∈ {0, 1}) em comparação à Regressão Logística?',
          choices: {
            unbounded: 'OLS produz saídas fora de [0, 1] e outliers extremos inclinam a reta quadrática deslocando a fronteira',
            nonconvex: 'OLS é não convexa enquanto a Regressão Logística não tem mínimo global',
            slow: 'OLS não aceita variáveis numéricas sem codificação one-hot',
          },
          successFeedback: 'Exato! A Regressão Logística limita saídas a (0, 1) e minimiza entropia cruzada convexa.',
          hintFeedback: 'Mude para OLS Linear e observe Bounds virar OUT [0,1]! enquanto Log-Loss sobe.',
        },
      },
      intermediate: {
        summary:
          'Quando features diferem em 1e4× de escala, o condicionamento κ explode para 18.500. Ajuste StandardScaler sempre dentro do pipeline.',
        codeLines: [
          '# Ajustar scaler APENAS no treino para evitar vazamento',
          'scaler = StandardScaler().fit(X_train)',
          'X_tr_z = scaler.transform(X_train)  # κ cai de 18.500 -> 4.2!',
          'model = LogisticRegression(solver="lbfgs", max_iter=500)',
          'model.fit(X_tr_z, y_train)',
          'print("Log-loss:", log_loss(y_val, model.predict_proba(X_val_z)))',
        ],
        challenge: {
          prompt:
            'Recupere o classificador mal condicionado: OLS bruto com 10% outliers deu κ = 18.5k. Alcance CONVERGED, Cond κ = WELL e Log-Loss <= 0.35.',
          successFeedback: 'Convergência limpa! StandardScaler derrubou κ para 4.2 e Sigmoide baixou o log-loss.',
          hintFeedback: 'Mantenha Outliers % >= 10; escolha Logística Sigmoide (MLE) e StandardScaler.',
        },
      },
      advanced: {
        summary:
          'Mesmo um modelo bem condicionado perde F1 se τ = 0.80 estiver descalibrado. Ajuste escala, Sigmoide MLE e limiar τ juntos.',
        codeLines: [
          '# Calibrar limiar τ na curva precisão-revocação de validação',
          'probs = clf.predict_proba(X_val)[:, 1]',
          'best_t = max(np.linspace(0.2, 0.8, 13),',
          '             key=lambda t: f1_score(y_val, probs >= t))',
          'preds = (clf.predict_proba(X_test)[:, 1] >= best_t).astype(int)',
          'print(f"tau ótimo={best_t:.2f}, F1={f1_score(y_test, preds):.2f}")',
        ],
        challenge: {
          prompt:
            'Ajuste Staff: Com 15% Outliers, corrija OLS + τ = 0.80 para CONVERGED, Log-Loss <= 0.35 e F1 Score >= 0.82!',
          successFeedback: 'Pronto para produção! StandardScaler + Sigmoide + τ = 0.50 atingiram ótimo F1 com 15% outliers.',
          hintFeedback: 'Mantenha >= 15% Outliers; selecione Logística Sigmoide, StandardScaler e τ perto de 0.50.',
        },
      },
    },
  },
  'decision-trees-splitting': {
    title: 'Árvores de Decisão e Impureza',
    summary:
      'Veja planos ortogonais 3D fatiarem o espaço via Gini e Entropia de Shannon, exponha memorização profunda e pode ramos com ccp_alpha.',
    params: {
      criterion: {
        label: 'Métrica de Impureza',
        options: { 0: 'Impureza Gini (1 − Σp²)', 1: 'Entropia Shannon (−Σp log p)' },
      },
      maxDepth: { label: 'max_depth' },
      minSamplesLeaf: { label: 'min_samples_leaf' },
      ccpAlpha: {
        label: 'Poda Cost-Complexity',
        options: { 0: 'Desligada (0)', 1: 'Leve (0.01)', 2: 'Forte (0.08)' },
      },
    },
    architecture: {
      title: 'Divisor Guloso CART por Impureza e Podador Cost-Complexity',
      nodes: {
        root: { label: 'Pool do Nó Raiz', role: 'Calcula Gini / Entropia inicial' },
        splitter: { label: 'Varredura Ortogonal', role: 'Maximiza queda ponderada de impureza' },
        grower: { label: 'Particionador Recursivo', role: 'Impõe max_depth e min_samples_leaf' },
        pruner: { label: 'Podador CCP Alpha', role: 'Recolhe subárvores com overfitting' },
        eval: { label: 'Portão Generalização', role: 'Monitora lacuna treino vs validação' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Uma árvore CART divide o espaço com cortes paralelos aos eixos, escolhendo de forma gulosa a divisão com maior ganho de Gini ou Entropia.',
        codeLines: [
          '# Árvore de Decisão CART regularizada (scikit-learn)',
          'from sklearn.tree import DecisionTreeClassifier',
          'tree = DecisionTreeClassifier(',
          '    criterion="gini", max_depth=4,',
          '    min_samples_leaf=5, ccp_alpha=0.01,',
          ').fit(X_train, y_train)',
        ],
        challenge: {
          prompt:
            'O que acontece ao treinar uma árvore CART com max_depth=None e min_samples_leaf=1 em dados com 10% de ruído nos rótulos?',
          choices: {
            memorize: 'A árvore cria folhas de 1 amostra memorizando cada rótulo ruidoso (~100% treino) e derruba a validação',
            underfit: 'A árvore recusa divisões e prevê apenas a classe majoritária',
            linear: 'A árvore se simplifica automaticamente em um único hiperplano diagonal',
          },
          successFeedback: 'Exato! Árvores irrestritas têm altíssima variância; limite profundidade, folhas ou ccp_alpha.',
          hintFeedback: 'Eleve max_depth para 9 e baixe min_samples_leaf para 1 para comparar Train Acc e Val Acc.',
        },
      },
      intermediate: {
        summary:
          'A pré-poda com max_depth e min_samples_leaf impede caixas minúsculas para ruído e fecha a lacuna treino–validação.',
        codeLines: [
          '# Pré-poda: limitar profundidade e amostras mínimas por folha',
          'tree = DecisionTreeClassifier(',
          '    criterion="gini", max_depth=5,',
          '    min_samples_leaf=8, random_state=42,',
          ').fit(X_train, y_train)',
          'print("Gap:", round(tree.score(X_train, y_train) - tree.score(X_val, y_val), 3))',
        ],
        challenge: {
          prompt:
            'Cure o overfitting: Profundidade 9 + min_samples_leaf = 1 passou de 20% de gap! Alcance Overfit Gap <= 6% e Val Acc >= 88%.',
          successFeedback: 'Overfitting eliminado! A pré-poda manteve folhas densas e elevou Val Acc acima de 88%.',
          hintFeedback: 'Reduza max_depth (4–5) e suba min_samples_leaf (>= 5) ou ative Poda CCP Leve.',
        },
      },
      advanced: {
        summary:
          'A poda Cost-Complexity minimiza R_α(T) = R(T) + α|T|, mantendo apenas subárvores com ganho de informação genuíno.',
        codeLines: [
          '# Pós-poda via caminho Cost-Complexity (ccp_alpha)',
          'path = DecisionTreeClassifier(criterion="entropy").cost_complexity_pruning_path(X_tr, y_tr)',
          'best_alpha = min(path.ccp_alphas, key=lambda a: val_err(a))',
          'pruned = DecisionTreeClassifier(criterion="entropy", max_depth=5,',
          '                                min_samples_leaf=6, ccp_alpha=best_alpha)',
          'pruned.fit(X_tr, y_tr)  # Compacta, legível e alta Val Acc!',
        ],
        challenge: {
          prompt:
            'Maestria em Poda: Converta a árvore profundidade-10 em PRUNED OPTIMAL (Leaves <= 14, Gap <= 5%, Val Acc >= 89%, CCP ON)!',
          successFeedback: 'Poda cirúrgica! ccp_alpha + regularização entregaram <= 14 folhas com >= 89% em validação.',
          hintFeedback: 'Ative Poda CCP Leve (0.01), ajuste max_depth = 4–5 e min_samples_leaf >= 5.',
        },
      },
    },
  },
  'bagging-random-forests': {
    title: 'Bagging e Random Forests',
    summary:
      'Observe uma copa 3D reduzir variância por ρσ² + (1−ρ)σ²/B, quebrar correlação com subamostragem sqrt(p) e medir erro OOB (36.8%) grátis.',
    params: {
      maxFeaturesMode: {
        label: 'Features por Divisão',
        options: { 0: 'Todas as Features (Bagging)', 1: 'Subamostra sqrt(p) (RF)' },
      },
      bootstrapOn: {
        label: 'Reamostragem Bootstrap',
        options: { 0: 'Desligado (Dataset inteiro)', 1: 'Ligado (63.2% In / 36.8% OOB)' },
      },
      numTrees: { label: 'Tamanho da Floresta (B)' },
      dominantFeature: {
        label: 'Preditor Dominante',
        options: { 0: 'Features Equilibradas', 1: '1 Feature Muito Dominante' },
      },
    },
    architecture: {
      title: 'Floresta Bootstrap Paralela, Decorrelador de Features e Validador OOB',
      nodes: {
        bootstrap: { label: 'Amostrador Bootstrap', role: '63.2% treino + 36.8% fora-do-saco OOB' },
        subsampler: { label: 'Máscara sqrt(p)', role: 'Decorrelaciona cortes entre árvores (ρ ↓)' },
        forest: { label: 'Enxame Paralelo', role: 'B árvores profundas independentes' },
        vote: { label: 'Agregador Variância', role: 'Redução ρσ² + (1−ρ)σ²/B' },
        oob: { label: 'Validador OOB', role: 'Estimativa gratuita sem holdout extra' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Média de B árvores reduz variância por 1/B, mas correlação impõe piso ρσ². Random Forests sorteiam sqrt(p) features por corte para derrubar ρ.',
        codeLines: [
          '# Random Forest com decorrelação sqrt(p) + score OOB gratuito',
          'from sklearn.ensemble import RandomForestClassifier',
          'rf = RandomForestClassifier(',
          '    n_estimators=100, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, n_jobs=-1,',
          ').fit(X_train, y_train)',
        ],
        challenge: {
          prompt:
            'Com uma feature dominante forte, por que Random Forest (max_features="sqrt") supera Bagging puro (max_features=1.0)?',
          choices: {
            decorrelate: 'Ocultar aleatoriamente a feature dominante decorrelaciona as árvores (reduz ρ), quebrando o piso ρσ²',
            bias: 'Subamostragem de features elimina todo o viés de treino',
            sequential: 'Random Forest treina árvores sequencialmente sobre resíduos',
          },
          successFeedback: 'Exato! Reduzir a correlação ρ entre árvores é o superpoder matemático do Random Forest.',
          hintFeedback: 'Alterne Features por Divisão com 1 Feature Dominante ativa e observe Tree Corr ρ.',
        },
      },
      intermediate: {
        summary:
          'Bagging puro trava em ρ = 0.74 sob preditor dominante. Ative subamostragem sqrt(p) e aumente o tamanho B.',
        codeLines: [
          '# Quebrar o piso de correlação ρσ² com max_features="sqrt"',
          'rf = RandomForestClassifier(',
          '    n_estimators=60, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, random_state=42,',
          ').fit(X_train, y_train)',
          'print("Acurácia OOB:", round(rf.oob_score_ * 100, 1))',
        ],
        challenge: {
          prompt:
            'Quebre o piso ρ: Bagging (11 árvores) travou em ρ = 0.74! Alcance Tree Corr ρ <= 0.30, Var Drop >= 72% e OOB Acc >= 92%.',
          successFeedback: 'Correlação quebrada! sqrt(p) baixou ρ para 0.24 e elevou OOB acima de 92%.',
          hintFeedback: 'Mantenha 1 Feature Dominante; ative sqrt(p) e eleve Tamanho da Floresta >= 41.',
        },
      },
      advanced: {
        summary:
          'Combinar Bootstrap (36.8% OOB), decorrelação sqrt(p) e B >= 80 árvores entrega queda quase assintótica da variância.',
        codeLines: [
          '# Redução assintótica: Var = rho * s^2 + (1 - rho) * s^2 / B',
          'rf = RandomForestClassifier(',
          '    n_estimators=91, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, n_jobs=-1,',
          ').fit(X_train, y_train)',
          'assert rf.oob_score_ >= 0.93, "Aumente B ou verifique decorrelação"',
        ],
        challenge: {
          prompt:
            'Arquitetura Staff: Sob Feature Dominante, ative Bootstrap + sqrt(p) + B >= 80 para DECORRELATED e Var Drop >= 75%!',
          successFeedback: 'Random Forest exemplar! Bootstrap OOB + sqrt(p) + 80+ árvores cortaram variância em >= 75%.',
          hintFeedback: 'Mantenha Feature Dominante ON; ative Bootstrap, sqrt(p) e ajuste B >= 81.',
        },
      },
    },
  },
  'gradient-boosted-trees': {
    title: 'Árvores com Gradient Boosting (GBDT)',
    summary:
      'Veja ondas sequenciais de resíduos achatarem o erro 3D via pesos de Newton, histogramas 256-bin, taxa η e parada antecipada.',
    params: {
      splitAlgo: {
        label: 'Buscador de Cortes',
        options: { 0: 'Ordenação Exata (Lento)', 1: 'Histograma 256-Bin (Rápido)' },
      },
      earlyStopping: {
        label: 'Parada Antecipada',
        options: { 0: 'Off (Todas as rodadas)', 1: 'On (Melhor Val)' },
      },
      learningRate: { label: 'Taxa de Aprendizado η' },
      maxDepth: { label: 'Profundidade max_depth' },
      numRounds: { label: 'Rodadas de Boosting' },
    },
    architecture: {
      title: 'Pipeline GBDT com Histogramas e Gradientes de 2ª Ordem (XGBoost / LightGBM)',
      nodes: {
        base: { label: 'Score Base F₀', role: 'Predição inicial a priori' },
        grads: { label: 'Newton gᵢ / hᵢ', role: 'Resíduos de Taylor de 1ª e 2ª ordem' },
        hist: { label: 'Histograma 256-Bin', role: 'Varredura O(N) por quantis' },
        shrink: { label: 'Contração η·hₘ', role: 'Passos aditivos curtos regularizados' },
        early: { label: 'Portão Early-Stop', role: 'Congela no mínimo de perda val' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Diferente do Random Forest paralelo, o Gradient Boosting treina árvores rasas em sequência sobre os gradientes negativos residuais.',
        codeLines: [
          '# GBDT com Histogramas (XGBoost / LightGBM / HistGradientBoosting)',
          'import xgboost as xgb',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist", learning_rate=0.10,',
          '    max_depth=4, n_estimators=120, early_stopping_rounds=15,',
          ').fit(X_tr, y_tr, eval_set=[(X_val, y_val)], verbose=False)',
        ],
        challenge: {
          prompt:
            'Por que GBDT usa árvores RASAS (max_depth = 3–5) com η pequena enquanto Random Forest constrói árvores profundas?',
          choices: {
            residuals: 'Boosting reduz viés em sequência; árvores profundas memorizam resíduos ruidosos e sofrem overfitting severo',
            cannot: 'XGBoost e LightGBM proíbem matematicamente árvores com profundidade > 5',
            slower: 'Random Forest não consegue paralelizar árvores rasas',
          },
          successFeedback: 'Exato! Random Forest combate variância com árvores profundas; GBDT combate viés empilhando árvores rasas.',
          hintFeedback: 'Suba max_depth para 8 e η para 0.45 e veja Val Loss disparar.',
        },
      },
      intermediate: {
        summary:
          'Taxas altas (η = 0.45) e profundidade 8 estouram resíduos, e ordenação exata trava em milhões de linhas. Use Histogramas + η pequena.',
        codeLines: [
          '# Controlar overfitting GBDT e acelerar treino tabular 5x+',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist",      # cortes O(N) em 256 bins',
          '    learning_rate=0.10,      # contração suave',
          '    max_depth=4, reg_lambda=2.0,',
          ').fit(X_tr, y_tr)',
        ],
        challenge: {
          prompt:
            'Domine o boosting: Exato + η=0.45 + Profundidade 8 é lento e sobreajusta! Alcance Val Loss <= 0.22 e Speedup >= 4.5x.',
          successFeedback: 'GBDT afinado! Histogramas 256-bin + η baixa + árvore rasa entregaram rapidez e baixa perda.',
          hintFeedback: 'Selecione Histograma 256-Bin, reduza η <= 0.15 e max_depth <= 5.',
        },
      },
      advanced: {
        summary:
          'Em pipelines tabulares de 10M linhas, Histogramas 256-bin + η <= 0.10 + max_depth <= 5 + Parada Antecipada atingem pico de AUC a 5× velocidade.',
        codeLines: [
          '# GBDT Staff: Hist + lambda L2 + Parada Antecipada',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist", max_bin=256, learning_rate=0.05,',
          '    max_depth=4, n_estimators=200, subsample=0.8,',
          '    early_stopping_rounds=20, eval_metric="logloss",',
          ').fit(X_tr, y_tr, eval_set=[(X_val, y_val)])',
        ],
        challenge: {
          prompt:
            'Benchmark Tabular Staff: Com >= 120 Rodadas alcance OPTIMAL GBDT (Val Loss <= 0.20, Speedup >= 5.0x, Parada Antecipada ON)!',
          successFeedback: 'GBDT nível Staff! Histogramas + η baixa + profundidade <= 4 + Early Stopping no ponto ótimo.',
          hintFeedback: 'Mantenha >= 120 Rodadas; ative Histograma & Parada Antecipada, defina η <= 0.10 e max_depth <= 4.',
        },
      },
    },
  },
  'bias-variance-regularization': {
    title: 'Viés–Variância e Regularização L1/L2',
    summary:
      'Inspecione o Octaedro L1 Lasso vs. Esfera L2 Ridge tocando elipses de perda em 3D, decomponha MSE em Viés² + Variância + σ² e zere pesos ruidosos.',
    params: {
      regType: {
        label: 'Regularizador',
        options: { 0: 'Nenhum (Sem penalidade)', 1: 'L2 Ridge (Esfera)', 2: 'L1 Lasso (Diamante)' },
      },
      polyDegree: { label: 'Grau Polinomial' },
      lambdaVal: { label: 'Força da Penalidade λ' },
      noiseFeatures: { label: 'Features Irrelevantes' },
    },
    architecture: {
      title: 'Decomposição Viés–Variância e Geometria das Normas L1/L2',
      nodes: {
        features: { label: 'Base Polinomial', role: 'Grau d + colunas de ruído irrelevantes' },
        penalty: { label: 'Bola de Norma L1/L2', role: 'Vértices de diamante vs esfera suave' },
        bias: { label: 'Estimador Viés²', role: 'Erro estrutural de subajuste' },
        variance: { label: 'Estimador Variância', role: 'Oscilação amostral e ruído' },
        mse: { label: 'MSE de Teste', role: 'Mínimo de Viés² + Variância + σ²' },
      },
    },
    tiers: {
      basic: {
        summary:
          'O MSE esperado divide-se em Viés² + Variância + ruído irredutível σ². Regularizar aceita um pequeno viés para derrubar a variância.',
        codeLines: [
          '# Comparar L2 Ridge (encolhimento) vs L1 Lasso (esparsidade exata)',
          'from sklearn.linear_model import Ridge, Lasso',
          'ridge = Ridge(alpha=3.0).fit(X_tr, y_tr)   # encolhe pesos',
          'lasso = Lasso(alpha=0.15).fit(X_tr, y_tr)  # zeros exatos no ruído!',
          'zero_pct = (lasso.coef_ == 0).mean() * 100',
          'print(f"Lasso zerou {zero_pct:.0f}% dos coeficientes ruidosos")',
        ],
        challenge: {
          prompt:
            'Geometricamente, por que L1 (Lasso) zera pesos irrelevantes EXATAMENTE enquanto L2 (Ridge) apenas os aproxima de zero?',
          choices: {
            corners: 'A bola L1 é um diamante/octaedro com vértices pontudos nos eixos coordenados onde w_j = 0',
            random: 'Lasso descarta aleatoriamente 50% dos pesos antes do gradiente',
            larger: 'L1 usa sempre uma taxa de aprendizado maior que L2',
          },
          successFeedback: 'Exato! As elipses de perda tocam primeiro as pontas do diamante L1 nos eixos.',
          hintFeedback: 'Alterne L2 Ridge e L1 Lasso e observe Zero Wts pular de 0% para 67%.',
        },
      },
      intermediate: {
        summary:
          'Um polinômio grau 9 sem penalidade quase zera viés mas explode a variância. Equilibre grau e λ no vale da curva em U.',
        codeLines: [
          '# Escolher alpha por validação cruzada no vale Viés-Variância',
          'from sklearn.linear_model import RidgeCV',
          'model = make_pipeline(PolynomialFeatures(4), StandardScaler(),',
          '                      RidgeCV(alphas=[0.1, 1.0, 3.0, 10.0]))',
          'model.fit(X_train, y_train)',
          'print("MSE equilibrado:", mean_squared_error(y_val, model.predict(X_val)))',
        ],
        challenge: {
          prompt:
            'Controle a explosão de variância: Grau 9 sem penalidade disparou Variance! Alcance Test MSE <= 0.24 e Variance <= 0.14.',
          successFeedback: 'Ponto ideal atingido! A regularização domou a variância mantendo Viés² baixo.',
          hintFeedback: 'Escolha L2 Ridge ou L1 Lasso, suba λ >= 2 e reduza Grau Polinomial para 3–5.',
        },
      },
      advanced: {
        summary:
          'Com 16+ features irrelevantes, L2 Ridge mantém todas ativas. Use L1 Lasso para zerar >= 60% do ruído e minimizar o MSE.',
        codeLines: [
          '# Recuperação esparsa em alta dimensão com LassoCV',
          'from sklearn.linear_model import LassoCV',
          'lasso = LassoCV(cv=5, max_iter=5000).fit(X_tr_scaled, y_tr)',
          'selected = np.where(np.abs(lasso.coef_) > 1e-6)[0]',
          'print(f"Mantidas {len(selected)}/{X_tr.shape[1]} variáveis de sinal")',
          'print("MSE esparso:", mean_squared_error(y_val, lasso.predict(X_val_scaled)))',
        ],
        challenge: {
          prompt:
            'Recuperação Esparsa Staff: Com >= 16 Features Irrelevantes alcance SPARSE OPTIMAL (Zero Wts >= 60%, Test MSE <= 0.21)!',
          successFeedback: 'Recuperação esparsa perfeita! O diamante L1 eliminou colunas de ruído e minimizou Test MSE.',
          hintFeedback: 'Mantenha >= 16 Features Irrelevantes; escolha L1 Lasso (Diamante), λ = 3–5 e Grau = 3–4.',
        },
      },
    },
  },
  'pca-umap-clustering': {
    title: 'PCA, UMAP e Clustering',
    summary:
      'Desdobre variedades 3D não lineares de PCA SVD para grafos UMAP e compare cortes Voronoi de k-Means ao isolamento de ruído HDBSCAN.',
    params: {
      embedMethod: {
        label: 'Redução de Dimensão',
        options: { 0: 'PCA (SVD Linear)', 1: 'UMAP (Grafo Variedade)' },
      },
      clusterAlgo: {
        label: 'Algoritmo Clustering',
        options: { 0: 'k-Means (Esférico)', 1: 'HDBSCAN (Densidade + Ruído)' },
      },
      manifoldShape: {
        label: 'Geometria dos Dados',
        options: { 0: 'Nuvens Gaussianas (Linear)', 1: 'Anéis Concêntricos + Outliers' },
      },
      nNeighbors: { label: 'UMAP n_neighbors' },
    },
    architecture: {
      title: 'Redução de Variedade (PCA/UMAP) e Clustering por Densidade',
      nodes: {
        highdim: { label: 'Embeddings Alta Dim', role: 'Vetores densos + outliers esparsos' },
        embed: { label: 'PCA SVD / UMAP', role: 'Variância global vs grafo geodésico local' },
        cluster: { label: 'k-Means / HDBSCAN', role: 'Esferas Voronoi vs regiões de densidade' },
        noise: { label: 'Quarentena Ruído', role: 'Rotula pontos esparsos como -1' },
        eval: { label: 'Silhueta e Fidelidade', role: 'Valida separação e vizinhanças' },
      },
    },
    tiers: {
      basic: {
        summary:
          'PCA projeta linearmente pelos autovetores SVD, enquanto UMAP preserva topologia local curva. HDBSCAN detecta formas arbitrárias e separa ruído.',
        codeLines: [
          '# Embedding não linear UMAP + clustering por densidade HDBSCAN',
          'import umap, hdbscan',
          'Z = umap.UMAP(n_neighbors=15, min_dist=0.1, n_components=2).fit_transform(X)',
          'labels = hdbscan.HDBSCAN(min_cluster_size=25).fit_predict(Z)',
          'noise_cnt = (labels == -1).sum()  # Outliers isolados limpo!',
          'print("Clusters:", len(set(labels) - {-1}), "Ruído:", noise_cnt)',
        ],
        challenge: {
          prompt:
            'Por que k-Means falha em anéis concêntricos claramente separados enquanto HDBSCAN os identifica perfeitamente?',
          choices: {
            voronoi: 'k-Means fatia o espaço em células Voronoi convexas em torno de centroides em vez de seguir a densidade conectada',
            supervised: 'HDBSCAN exige rótulos reais enquanto k-Means não',
            svd: 'k-Means funciona apenas em vetores unidimensionais',
          },
          successFeedback: 'Exato! Em clusters não convexos ou com outliers, HDBSCAN por densidade supera k-Means com folga.',
          hintFeedback: 'Com Anéis Concêntricos ativos, compare Silhouette e Noise Guard entre k-Means e HDBSCAN.',
        },
      },
      intermediate: {
        summary:
          'PCA linear + k-Means achatam anéis curvos (Silhouette 0.19). Trocar para UMAP + HDBSCAN desdobra a variedade e separa ambos os anéis.',
        codeLines: [
          '# Validar fidelidade de vizinhança e coesão de clusters',
          'from sklearn.manifold import trustworthiness',
          'from sklearn.metrics import silhouette_score',
          'Z = umap.UMAP(n_neighbors=15, random_state=42).fit_transform(X)',
          'labels = hdbscan.HDBSCAN(min_cluster_size=20).fit_predict(Z)',
          'print("Trust:", trustworthiness(X, Z), "Sil:", silhouette_score(Z[labels>=0], labels[labels>=0]))',
        ],
        challenge: {
          prompt:
            'Desenrole os anéis: PCA + k-Means derrubou Silhouette para 0.19! Alcance Silhouette >= 0.78 e Trustworthiness >= 90%.',
          successFeedback: 'Variedade desenrolada! UMAP preservou vizinhanças e HDBSCAN separou os dois anéis.',
          hintFeedback: 'Mantenha Anéis Concêntricos; selecione UMAP e HDBSCAN.',
        },
      },
      advanced: {
        summary:
          'n_neighbors equilibra estrutura local vs global: 5 fragmenta clusters, 50 achata curvas. Ajuste n_neighbors ∈ [10, 25] com HDBSCAN.',
        codeLines: [
          '# Pipeline de clustering de embeddings (ex. tópicos RAG)',
          'Z = umap.UMAP(n_neighbors=15, min_dist=0.0, metric="cosine").fit_transform(emb)',
          'clusterer = hdbscan.HDBSCAN(min_cluster_size=30, prediction_data=True)',
          'labels = clusterer.fit_predict(Z)',
          'assert (labels == -1).any(), "Verificar quarentena de outliers"',
          'print("Clusters limpos descobertos:", len(set(labels) - {-1}))',
        ],
        challenge: {
          prompt:
            'Descoberta Staff: Em Anéis Concêntricos ajuste UMAP n_neighbors + HDBSCAN para MANIFOLD CLEAN (Silhouette >= 0.80, Trust >= 94%, Noise = 100%)!',
          successFeedback: 'Separação impecável! UMAP (k ∈ [10, 25]) + HDBSCAN atingiram 96% fidelidade, 0.84 Silhueta e 100% quarentena.',
          hintFeedback: 'Mantenha Anéis Concêntricos; escolha UMAP + HDBSCAN com n_neighbors entre 10 e 25.',
        },
      },
    },
  },
};
