export default {
  'linear-logistic-geometry': {
    title: 'Regresión Lineal y Logística',
    summary:
      'Explora proyección ortogonal OLS frente a hiperplanos log-odds Sigmoide en 3D, domestica el número de condición κ con StandardScaler y calibra el umbral τ.',
    params: {
      modelType: {
        label: 'Familia de Modelo',
        options: { 0: 'OLS Lineal (Sin límites!)', 1: 'Huber Lineal Robusto', 2: 'Logística Sigmoide (MLE)' },
      },
      featureScaled: {
        label: 'Escalado de Features',
        options: { 0: 'Sin escalar (Sesgo 1e4×)', 1: 'StandardScaler (z-score)' },
      },
      outlierPct: { label: 'Atípicos %' },
      threshold: { label: 'Umbral de Decisión τ' },
    },
    architecture: {
      title: 'Pipeline Estandarizado → Proyección Lineal → Clasificador Sigmoide MLE',
      nodes: {
        scaler: { label: 'StandardScaler', role: 'Media 0 y varianza 1 para condicionar κ' },
        proj: { label: 'Proyección Lineal', role: 'Margen con signo z = wᵀx + b' },
        sigmoid: { label: 'Enlace Sigmoide σ(z)', role: 'Mapea log-odds al rango válido (0, 1)' },
        boundary: { label: 'Plano Umbral τ', role: 'Equilibra precisión y exhaustividad' },
        eval: { label: 'Entropía Cruzada MLE', role: 'Convergencia global convexa' },
      },
    },
    tiers: {
      basic: {
        summary:
          'OLS proyecta y ortogonalmente sobre X. En clasificación binaria, envolver el puntaje en una Sigmoide σ(wᵀx + b) genera probabilidades calibradas.',
        codeLines: [
          '# Pipeline de Regresión Logística Estandarizada (scikit-learn)',
          'from sklearn.pipeline import make_pipeline',
          'from sklearn.preprocessing import StandardScaler',
          'from sklearn.linear_model import LogisticRegression',
          'clf = make_pipeline(StandardScaler(), LogisticRegression(C=1.0))',
          'probs = clf.fit(X_train, y_train).predict_proba(X_test)[:, 1]',
        ],
        challenge: {
          prompt:
            '¿Por qué la Regresión Lineal OLS es mala opción para clasificación binaria (y ∈ {0, 1}) frente a la Regresión Logística?',
          choices: {
            unbounded: 'OLS produce salidas fuera de [0, 1] y los atípicos extremos inclinan la recta cuadrática desplazando la frontera',
            nonconvex: 'OLS no es convexa mientras que la Regresión Logística carece de mínimo global',
            slow: 'OLS no admite variables numéricas sin codificación one-hot',
          },
          successFeedback: '¡Exacto! La Regresión Logística acota probabilidades en (0, 1) y minimiza entropía cruzada convexa.',
          hintFeedback: 'Cambia a OLS Lineal y observa Bounds saltar a OUT [0,1]! mientras sube Log-Loss.',
        },
      },
      intermediate: {
        summary:
          'Cuando las variables abarcan escalas de 1e4×, el número de condición κ explota a 18.500. Ajusta StandardScaler siempre dentro del pipeline.',
        codeLines: [
          '# Ajustar escalador SOLO en entrenamiento para evitar fugas',
          'scaler = StandardScaler().fit(X_train)',
          'X_tr_z = scaler.transform(X_train)  # κ cae de 18.500 -> 4.2!',
          'model = LogisticRegression(solver="lbfgs", max_iter=500)',
          'model.fit(X_tr_z, y_train)',
          'print("Log-loss:", log_loss(y_val, model.predict_proba(X_val_z)))',
        ],
        challenge: {
          prompt:
            'Rescata el clasificador mal condicionado: OLS sin escalar con 10% atípicos dio κ = 18.5k. Logra CONVERGED, Cond κ = WELL y Log-Loss <= 0.35.',
          successFeedback: '¡Convergencia limpia! StandardScaler llevó κ a 4.2 y Sigmoide redujo el log-loss.',
          hintFeedback: 'Mantén Atípicos % >= 10; selecciona Logística Sigmoide (MLE) y StandardScaler.',
        },
      },
      advanced: {
        summary:
          'Incluso un modelo bien condicionado falla en producción si τ = 0.80 está mal calibrado. Optimiza escalado, enlace MLE y umbral τ en conjunto.',
        codeLines: [
          '# Calibrar umbral τ sobre la curva precisión-recall de validación',
          'probs = clf.predict_proba(X_val)[:, 1]',
          'best_t = max(np.linspace(0.2, 0.8, 13),',
          '             key=lambda t: f1_score(y_val, probs >= t))',
          'preds = (clf.predict_proba(X_test)[:, 1] >= best_t).astype(int)',
          'print(f"tau óptimo={best_t:.2f}, F1={f1_score(y_test, preds):.2f}")',
        ],
        challenge: {
          prompt:
            'Ajuste Staff: Con 15% Atípicos, corrige OLS + τ = 0.80 para lograr CONVERGED, Log-Loss <= 0.35 y F1 Score >= 0.82.',
          successFeedback: '¡Clasificador listo para producción! StandardScaler + Sigmoide + τ = 0.50 lograron gran F1 con 15% atípicos.',
          hintFeedback: 'Mantén >= 15% Atípicos; elige Logística Sigmoide, StandardScaler y τ cerca de 0.50.',
        },
      },
    },
  },
  'decision-trees-splitting': {
    title: 'Árboles de Decisión e Impureza',
    summary:
      'Observa planos ortogonales 3D particionar el espacio con Gini y Entropía de Shannon, detecta memorización profunda y poda ramas con ccp_alpha.',
    params: {
      criterion: {
        label: 'Métrica de Impureza',
        options: { 0: 'Impureza de Gini (1 − Σp²)', 1: 'Entropía Shannon (−Σp log p)' },
      },
      maxDepth: { label: 'max_depth' },
      minSamplesLeaf: { label: 'min_samples_leaf' },
      ccpAlpha: {
        label: 'Poda Cost-Complexity',
        options: { 0: 'Desactivada (0)', 1: 'Suave (0.01)', 2: 'Fuerte (0.08)' },
      },
    },
    architecture: {
      title: 'Divisor Voraz CART por Impureza y Podador Cost-Complexity',
      nodes: {
        root: { label: 'Pool de Nodo Raíz', role: 'Calcula Gini / Entropía inicial' },
        splitter: { label: 'Escáner Ortogonal', role: 'Maximiza reducción ponderada de impureza' },
        grower: { label: 'Particionador Recursivo', role: 'Aplica max_depth y min_samples_leaf' },
        pruner: { label: 'Podador CCP Alpha', role: 'Colapsa subárboles sobreajustados' },
        eval: { label: 'Puerta Generalización', role: 'Vigila brecha entrenamiento vs validación' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un árbol CART corta el espacio con planos paralelos a los ejes, eligiendo en cada paso el corte que más reduce Gini o Entropía.',
        codeLines: [
          '# Árbol de Decisión CART regularizado (scikit-learn)',
          'from sklearn.tree import DecisionTreeClassifier',
          'tree = DecisionTreeClassifier(',
          '    criterion="gini", max_depth=4,',
          '    min_samples_leaf=5, ccp_alpha=0.01,',
          ').fit(X_train, y_train)',
        ],
        challenge: {
          prompt:
            '¿Qué ocurre al entrenar un árbol CART con max_depth=None y min_samples_leaf=1 en un dataset con 10% de ruido en etiquetas?',
          choices: {
            memorize: 'El árbol crea hojas de 1 muestra memorizando cada etiqueta ruidosa (~100% train) y desploma la precisión de validación',
            underfit: 'El árbol se niega a dividirse y predice siempre la clase mayoritaria',
            linear: 'El árbol se simplifica automáticamente en un único hiperplano diagonal',
          },
          successFeedback: '¡Exacto! Los árboles sin restricciones memorizan ruido; acota siempre profundidad, hoja mínima o ccp_alpha.',
          hintFeedback: 'Sube max_depth a 9 y baja min_samples_leaf a 1 y compara Train Acc vs Val Acc.',
        },
      },
      intermediate: {
        summary:
          'La prepoda con max_depth y min_samples_leaf evita cajas diminutas para atípicos y cierra la brecha train–val sin perder señal.',
        codeLines: [
          '# Prepoda: limitar profundidad y tamaño mínimo de hoja',
          'tree = DecisionTreeClassifier(',
          '    criterion="gini", max_depth=5,',
          '    min_samples_leaf=8, random_state=42,',
          ').fit(X_train, y_train)',
          'print("Brecha:", round(tree.score(X_train, y_train) - tree.score(X_val, y_val), 3))',
        ],
        challenge: {
          prompt:
            'Corrige el sobreajuste: Profundidad 9 + min_samples_leaf = 1 superó 20% de brecha. Logra Overfit Gap <= 6% y Val Acc >= 88%.',
          successFeedback: '¡Sobreajuste eliminado! La prepoda mantuvo hojas densas y subió Val Acc sobre 88%.',
          hintFeedback: 'Reduce max_depth (4–5) y sube min_samples_leaf (>= 5) o activa Poda CCP Suave.',
        },
      },
      advanced: {
        summary:
          'La poda Cost-Complexity minimiza R_α(T) = R(T) + α|T|, reteniendo solo subárboles con verdadera ganancia de información.',
        codeLines: [
          '# Pospoda mediante ruta Cost-Complexity (ccp_alpha)',
          'path = DecisionTreeClassifier(criterion="entropy").cost_complexity_pruning_path(X_tr, y_tr)',
          'best_alpha = min(path.ccp_alphas, key=lambda a: val_err(a))',
          'pruned = DecisionTreeClassifier(criterion="entropy", max_depth=5,',
          '                                min_samples_leaf=6, ccp_alpha=best_alpha)',
          'pruned.fit(X_tr, y_tr)  # Compacto, interpretable y alta Val Acc!',
        ],
        challenge: {
          prompt:
            'Maestría en Poda: Transforma el árbol profundidad-10 en PRUNED OPTIMAL (Leaves <= 14, Gap <= 5%, Val Acc >= 89%, CCP ON)!',
          successFeedback: '¡Poda quirúrgica! ccp_alpha + regularización lograron <= 14 hojas con >= 89% en validación.',
          hintFeedback: 'Activa Poda CCP Suave (0.01), fija max_depth = 4–5 y min_samples_leaf >= 5.',
        },
      },
    },
  },
  'bagging-random-forests': {
    title: 'Bagging y Random Forests',
    summary:
      'Observa un bosque 3D reducir varianza mediante ρσ² + (1−ρ)σ²/B, romper la correlación con submuestreo sqrt(p) y evaluar error OOB (36.8%) gratis.',
    params: {
      maxFeaturesMode: {
        label: 'Features por División',
        options: { 0: 'Todas las Features (Bagging)', 1: 'Submuestreo sqrt(p) (RF)' },
      },
      bootstrapOn: {
        label: 'Remuestreo Bootstrap',
        options: { 0: 'Desactivado (Dataset completo)', 1: 'Activado (63.2% In / 36.8% OOB)' },
      },
      numTrees: { label: 'Tamaño del Bosque (B)' },
      dominantFeature: {
        label: 'Predictor Dominante',
        options: { 0: 'Features Equilibradas', 1: '1 Feature Muy Dominante' },
      },
    },
    architecture: {
      title: 'Bosque Bootstrap Paralelo, Decorrelador de Features y Validador OOB',
      nodes: {
        bootstrap: { label: 'Muestreador Bootstrap', role: '63.2% entrenamiento + 36.8% OOB' },
        subsampler: { label: 'Máscara sqrt(p)', role: 'Decorrelaciona árboles en cada corte (ρ ↓)' },
        forest: { label: 'Enjambre Paralelo', role: 'B árboles profundos independientes' },
        vote: { label: 'Promediador Varianza', role: 'Colapso ρσ² + (1−ρ)σ²/B' },
        oob: { label: 'Validador OOB', role: 'Estimación gratuita sin partición extra' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Promediar B árboles independientes reduce varianza por 1/B, pero árboles correlacionados chocan contra ρσ². Random Forest submuestrea sqrt(p) features para desplomar ρ.',
        codeLines: [
          '# Random Forest con decorrelación sqrt(p) y evaluación OOB gratis',
          'from sklearn.ensemble import RandomForestClassifier',
          'rf = RandomForestClassifier(',
          '    n_estimators=100, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, n_jobs=-1,',
          ').fit(X_train, y_train)',
        ],
        challenge: {
          prompt:
            'Ante una variable muy dominante, ¿por qué Random Forest (max_features="sqrt") vence a Bagging puro (max_features=1.0)?',
          choices: {
            decorrelate: 'Ocultar aleatoriamente la variable dominante decorrelaciona los árboles (baja ρ) rompiendo el piso de varianza ρσ²',
            bias: 'El submuestreo de variables elimina por completo el sesgo de entrenamiento',
            sequential: 'Random Forest entrena árboles secuencialmente sobre residuos mientras Bagging es paralelo',
          },
          successFeedback: '¡Exacto! Reducir la correlación entre árboles ρ es la ventaja matemática clave de Random Forest.',
          hintFeedback: 'Alterna Features por División con 1 Feature Dominante activa y observa Tree Corr ρ.',
        },
      },
      intermediate: {
        summary:
          'Bagging puro se estanca en ρ = 0.74 bajo un predictor dominante. Activa submuestreo sqrt(p) y aumenta el número de árboles B.',
        codeLines: [
          '# Romper el techo de correlación ρσ² con max_features="sqrt"',
          'rf = RandomForestClassifier(',
          '    n_estimators=60, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, random_state=42,',
          ').fit(X_train, y_train)',
          'print("Precisión OOB:", round(rf.oob_score_ * 100, 1))',
        ],
        challenge: {
          prompt:
            'Rompe el piso de correlación: Bagging (11 árboles) quedó en ρ = 0.74. Logra Tree Corr ρ <= 0.30, Var Drop >= 72% y OOB Acc >= 92%.',
          successFeedback: '¡Correlación rota! sqrt(p) bajó ρ a 0.24 y llevó la precisión OOB por encima de 92%.',
          hintFeedback: 'Mantén 1 Feature Dominante; activa sqrt(p) y sube Tamaño del Bosque >= 41.',
        },
      },
      advanced: {
        summary:
          'Combinar Bootstrap (36.8% OOB), decorrelación sqrt(p) y B >= 80 árboles alcanza reducción casi asintótica de varianza sin sacrificar datos de entrenamiento.',
        codeLines: [
          '# Reducción asintótica: Var = rho * s^2 + (1 - rho) * s^2 / B',
          'rf = RandomForestClassifier(',
          '    n_estimators=91, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, n_jobs=-1,',
          ').fit(X_train, y_train)',
          'assert rf.oob_score_ >= 0.93, "Aumenta B o revisa decorrelación"',
        ],
        challenge: {
          prompt:
            'Arquitectura Staff: Con 1 Feature Dominante activa Bootstrap + sqrt(p) + B >= 80 para DECORRELATED y Var Drop >= 75%!',
          successFeedback: '¡Random Forest ejemplar! Bootstrap OOB + sqrt(p) + 80+ árboles recortaron la varianza >= 75%.',
          hintFeedback: 'Mantén Feature Dominante ON; activa Bootstrap, sqrt(p) y fija Tamaño del Bosque >= 81.',
        },
      },
    },
  },
  'gradient-boosted-trees': {
    title: 'Árboles con Gradient Boosting (GBDT)',
    summary:
      'Observa oleadas secuenciales de residuos aplanar el error en 3D con pesos Newton de 2.º orden, histogramas de 256 bins, tasa η y parada temprana.',
    params: {
      splitAlgo: {
        label: 'Buscador de Cortes',
        options: { 0: 'Ordenamiento Exacto (Lento)', 1: 'Histograma 256-Bin (Rápido)' },
      },
      earlyStopping: {
        label: 'Parada Temprana',
        options: { 0: 'Desactivada (Todas las rondas)', 1: 'Activada (Mejor Val)' },
      },
      learningRate: { label: 'Tasa de Aprendizaje η' },
      maxDepth: { label: 'Profundidad max_depth' },
      numRounds: { label: 'Rondas de Boosting' },
    },
    architecture: {
      title: 'Pipeline GBDT con Histogramas y Gradientes de 2.º Orden (XGBoost / LightGBM)',
      nodes: {
        base: { label: 'Puntaje Base F₀', role: 'Predicción inicial a priori' },
        grads: { label: 'Newton gᵢ / hᵢ', role: 'Residuos de Taylor de 1.º y 2.º orden' },
        hist: { label: 'Histograma 256-Bin', role: 'Búsqueda de corte O(N) por cuantiles' },
        shrink: { label: 'Contracción η·hₘ', role: 'Pasos aditivos pequeños regularizados' },
        early: { label: 'Puerta Early-Stop', role: 'Detiene en el mínimo de pérdida val' },
      },
    },
    tiers: {
      basic: {
        summary:
          'A diferencia de Random Forest paralelo, Gradient Boosting entrena árboles poco profundos en secuencia ajustando los gradientes negativos residuales.',
        codeLines: [
          '# GBDT con Histogramas (XGBoost / LightGBM / HistGradientBoosting)',
          'import xgboost as xgb',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist", learning_rate=0.10,',
          '    max_depth=4, n_estimators=120, early_stopping_rounds=15,',
          ').fit(X_tr, y_tr, eval_set=[(X_val, y_val)], verbose=False)',
        ],
        challenge: {
          prompt:
            '¿Por qué GBDT usa árboles POCO PROFUNDOS (max_depth = 3–5) con η pequeña, mientras Random Forest construye árboles profundos?',
          choices: {
            residuals: 'El boosting reduce sesgo en secuencia; árboles profundos memorizan residuos ruidosos y sobreajustan rápido',
            cannot: 'XGBoost y LightGBM prohíben matemáticamente profundidades mayores a 5',
            slower: 'Random Forest no puede ejecutarse en paralelo con árboles poco profundos',
          },
          successFeedback: '¡Exacto! Random Forest promedia árboles profundos contra la varianza; GBDT apila árboles cortos contra el sesgo.',
          hintFeedback: 'Sube max_depth a 8 y η a 0.45 y observa dispararse Val Loss.',
        },
      },
      intermediate: {
        summary:
          'Tasas altas (η = 0.45) y profundidad 8 sobrepasan residuos, y el ordenamiento exacto frena en millones de filas. Cambia a Histogramas + η baja.',
        codeLines: [
          '# Domar sobreajuste GBDT y acelerar entrenamiento tabular 5x+',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist",      # cortes O(N) en 256 bins',
          '    learning_rate=0.10,      # pasos suaves de contracción',
          '    max_depth=4, reg_lambda=2.0,',
          ').fit(X_tr, y_tr)',
        ],
        challenge: {
          prompt:
            'Frena el boosting desbocado: Exacto + η=0.45 + Profundidad 8 es lento y sobreajusta. Logra Val Loss <= 0.22 y Speedup >= 4.5x.',
          successFeedback: '¡GBDT afilado! Histogramas 256-bin + η pequeña + poca profundidad dieron velocidad y baja pérdida.',
          hintFeedback: 'Activa Histograma 256-Bin, baja η <= 0.15 y fija max_depth <= 5.',
        },
      },
      advanced: {
        summary:
          'En pipelines tabulares de 10M de filas, combinar Histogramas 256-bin, η <= 0.10, max_depth <= 5 y Parada Temprana maximiza AUC a 5× velocidad.',
        codeLines: [
          '# GBDT de producción: Hist + lambda L2 + Parada Temprana',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist", max_bin=256, learning_rate=0.05,',
          '    max_depth=4, n_estimators=200, subsample=0.8,',
          '    early_stopping_rounds=20, eval_metric="logloss",',
          ').fit(X_tr, y_tr, eval_set=[(X_val, y_val)])',
        ],
        challenge: {
          prompt:
            'Benchmark Tabular Staff: Con >= 120 Rondas logra OPTIMAL GBDT (Val Loss <= 0.20, Speedup >= 5.0x, Parada Temprana ON)!',
          successFeedback: '¡GBDT nivel Staff! Histogramas + η pequeña + profundidad <= 4 + Early Stopping lograron máxima eficiencia.',
          hintFeedback: 'Mantén >= 120 Rondas; activa Histograma y Parada Temprana, pon η <= 0.10 y max_depth <= 4.',
        },
      },
    },
  },
  'bias-variance-regularization': {
    title: 'Sesgo–Varianza y Regularización L1/L2',
    summary:
      'Inspecciona el Octaedro L1 Lasso vs. la Esfera L2 Ridge cortando elipses de pérdida en 3D, descompón MSE en Sesgo² + Varianza + σ² y anula pesos ruidosos.',
    params: {
      regType: {
        label: 'Regularizador',
        options: { 0: 'Ninguno (Sin regularizar)', 1: 'L2 Ridge (Esfera)', 2: 'L1 Lasso (Diamante)' },
      },
      polyDegree: { label: 'Grado Polinomial' },
      lambdaVal: { label: 'Fuerza de Penalización λ' },
      noiseFeatures: { label: 'Features Irrelevantes' },
    },
    architecture: {
      title: 'Descomposición Sesgo–Varianza y Geometría de Normas L1/L2',
      nodes: {
        features: { label: 'Base Polinomial', role: 'Grado d + columnas de ruido irrelevantes' },
        penalty: { label: 'Bola de Norma L1/L2', role: 'Esquinas de diamante vs esfera suave' },
        bias: { label: 'Estimador Sesgo²', role: 'Error estructural por subajuste' },
        variance: { label: 'Estimador Varianza', role: 'Oscilación muestral y ruido' },
        mse: { label: 'MSE de Prueba', role: 'Mínimo de Sesgo² + Varianza + σ²' },
      },
    },
    tiers: {
      basic: {
        summary:
          'El MSE esperado se divide en Sesgo² + Varianza + ruido irreducible σ². Regularizar añade un pequeño sesgo para desplomar la varianza.',
        codeLines: [
          '# Comparar L2 Ridge (contracción) vs L1 Lasso (dispersión exacta)',
          'from sklearn.linear_model import Ridge, Lasso',
          'ridge = Ridge(alpha=3.0).fit(X_tr, y_tr)   # contrae pesos',
          'lasso = Lasso(alpha=0.15).fit(X_tr, y_tr)  # ceros exactos en ruido!',
          'zero_pct = (lasso.coef_ == 0).mean() * 100',
          'print(f"Lasso anuló {zero_pct:.0f}% de coeficientes ruidosos")',
        ],
        challenge: {
          prompt:
            'Geométricamente, ¿por qué L1 (Lasso) lleva pesos irrelevantes a CERO exacto mientras L2 (Ridge) solo los encoge cerca de cero?',
          choices: {
            corners: 'La bola L1 es un diamante/octaedro con vértices afilados sobre los ejes donde w_j = 0',
            random: 'Lasso descarta aleatoriamente el 50% de los pesos antes de optimizar',
            larger: 'L1 utiliza siempre una tasa de aprendizaje mayor que L2',
          },
          successFeedback: '¡Exacto! Las elipses de pérdida tocan primero las esquinas puntiagudas del diamante L1 sobre los ejes.',
          hintFeedback: 'Alterna entre L2 Ridge y L1 Lasso y mira Zero Wts saltar de 0% a 67%.',
        },
      },
      intermediate: {
        summary:
          'Un polinomio grado 9 sin penalización tiene casi cero sesgo pero dispara la varianza. Ajusta grado y λ para situarte en el valle de la curva U.',
        codeLines: [
          '# Elegir alpha por validación cruzada en el valle Sesgo-Varianza',
          'from sklearn.linear_model import RidgeCV',
          'model = make_pipeline(PolynomialFeatures(4), StandardScaler(),',
          '                      RidgeCV(alphas=[0.1, 1.0, 3.0, 10.0]))',
          'model.fit(X_train, y_train)',
          'print("MSE equilibrado:", mean_squared_error(y_val, model.predict(X_val)))',
        ],
        challenge: {
          prompt:
            'Domina la explosión de varianza: Grado 9 sin regularizar disparó Variance. Logra Test MSE <= 0.24 y Variance <= 0.14.',
          successFeedback: '¡Punto óptimo alcanzado! La regularización aplastó la varianza manteniendo Sesgo² bajo.',
          hintFeedback: 'Elige L2 Ridge o L1 Lasso, sube λ >= 2 y baja Grado Polinomial a 3–5.',
        },
      },
      advanced: {
        summary:
          'Con 16+ features irrelevantes, L2 Ridge deja todas activas. Cambia a L1 Lasso para anular >= 60% del ruido y minimizar el MSE de prueba.',
        codeLines: [
          '# Recuperación dispersa en alta dimensión con LassoCV',
          'from sklearn.linear_model import LassoCV',
          'lasso = LassoCV(cv=5, max_iter=5000).fit(X_tr_scaled, y_tr)',
          'selected = np.where(np.abs(lasso.coef_) > 1e-6)[0]',
          'print(f"Conservadas {len(selected)}/{X_tr.shape[1]} variables útiles")',
          'print("MSE disperso:", mean_squared_error(y_val, lasso.predict(X_val_scaled)))',
        ],
        challenge: {
          prompt:
            'Recuperación Dispersa Staff: Con >= 16 Features Irrelevantes, logra SPARSE OPTIMAL (Zero Wts >= 60%, Test MSE <= 0.21)!',
          successFeedback: '¡Recuperación dispersa perfecta! El diamante L1 eliminó el ruido y minimizó Test MSE.',
          hintFeedback: 'Mantén >= 16 Features Irrelevantes; selecciona L1 Lasso (Diamante), λ = 3–5 y Grado = 3–4.',
        },
      },
    },
  },
  'pca-umap-clustering': {
    title: 'PCA, UMAP y Clustering',
    summary:
      'Despliega variedades 3D no lineales desde PCA SVD lineal a grafos UMAP, y compara cortes Voronoi de k-Means contra el aislamiento de ruido HDBSCAN.',
    params: {
      embedMethod: {
        label: 'Reducción de Dimensión',
        options: { 0: 'PCA (SVD Lineal)', 1: 'UMAP (Grafo Variedad)' },
      },
      clusterAlgo: {
        label: 'Algoritmo Clustering',
        options: { 0: 'k-Means (Esférico)', 1: 'HDBSCAN (Densidad + Ruido)' },
      },
      manifoldShape: {
        label: 'Geometría de Datos',
        options: { 0: 'Nubes Gaussianas (Lineal)', 1: 'Anillos Concéntricos + Atípicos' },
      },
      nNeighbors: { label: 'UMAP n_neighbors' },
    },
    architecture: {
      title: 'Reducción en Variedades (PCA/UMAP) y Clustering por Densidad',
      nodes: {
        highdim: { label: 'Embeddings Alta Dim', role: 'Vectores densos más atípicos dispersos' },
        embed: { label: 'PCA SVD / UMAP', role: 'Varianza global vs grafo geodésico local' },
        cluster: { label: 'k-Means / HDBSCAN', role: 'Esferas Voronoi vs regiones de densidad' },
        noise: { label: 'Cuarentena Atípicos', role: 'Etiqueta puntos de baja densidad como -1' },
        eval: { label: 'Silueta y Fidelidad', role: 'Valida separación y vecindarios locales' },
      },
    },
    tiers: {
      basic: {
        summary:
          'PCA proyecta linealmente sobre autovectores SVD, mientras UMAP preserva topología local en variedades curvas. HDBSCAN detecta formas arbitrarias y separa ruido.',
        codeLines: [
          '# Embedding no lineal UMAP + clustering por densidad HDBSCAN',
          'import umap, hdbscan',
          'Z = umap.UMAP(n_neighbors=15, min_dist=0.1, n_components=2).fit_transform(X)',
          'labels = hdbscan.HDBSCAN(min_cluster_size=25).fit_predict(Z)',
          'noise_cnt = (labels == -1).sum()  # Atípicos rechazados limpiamente!',
          'print("Clusters:", len(set(labels) - {-1}), "Ruido:", noise_cnt)',
        ],
        challenge: {
          prompt:
            '¿Por qué falla k-Means en anillos concéntricos claramente separados mientras HDBSCAN los identifica con éxito?',
          choices: {
            voronoi: 'k-Means divide el espacio en celdas Voronoi convexas alrededor de centroides, cortando los anillos en lugar de seguir la densidad',
            supervised: 'HDBSCAN requiere etiquetas reales mientras k-Means es no supervisado',
            svd: 'k-Means solo funciona con vectores unidimensionales',
          },
          successFeedback: '¡Exacto! Ante clústeres no convexos o atípicos, HDBSCAN por densidad supera ampliamente a k-Means.',
          hintFeedback: 'Con Anillos Concéntricos seleccionados, compara Silhouette y Noise Guard entre k-Means y HDBSCAN.',
        },
      },
      intermediate: {
        summary:
          'PCA lineal + k-Means colapsan anillos curvos (Silhouette 0.19). Cambiar a UMAP + HDBSCAN despliega la variedad y separa ambos anillos.',
        codeLines: [
          '# Validar fidelidad local y cohesión de clústeres',
          'from sklearn.manifold import trustworthiness',
          'from sklearn.metrics import silhouette_score',
          'Z = umap.UMAP(n_neighbors=15, random_state=42).fit_transform(X)',
          'labels = hdbscan.HDBSCAN(min_cluster_size=20).fit_predict(Z)',
          'print("Trust:", trustworthiness(X, Z), "Sil:", silhouette_score(Z[labels>=0], labels[labels>=0]))',
        ],
        challenge: {
          prompt:
            'Desenreda los anillos: PCA + k-Means hundió Silhouette a 0.19. Cambia de métodos para lograr Silhouette >= 0.78 y Trustworthiness >= 90%.',
          successFeedback: '¡Variedad desplegada! UMAP preservó vecindarios y HDBSCAN aisló ambos anillos.',
          hintFeedback: 'Mantén Anillos Concéntricos; cambia a UMAP y HDBSCAN.',
        },
      },
      advanced: {
        summary:
          'n_neighbors equilibra estructura local vs global: muy pequeño (5) fragmenta, muy grande (50) aplana curvas. Ajusta n_neighbors ∈ [10, 25] con HDBSCAN.',
        codeLines: [
          '# Pipeline de clustering sobre embeddings (p.ej. temas RAG)',
          'Z = umap.UMAP(n_neighbors=15, min_dist=0.0, metric="cosine").fit_transform(emb)',
          'clusterer = hdbscan.HDBSCAN(min_cluster_size=30, prediction_data=True)',
          'labels = clusterer.fit_predict(Z)',
          'assert (labels == -1).any(), "Verificar cuarentena de atípicos"',
          'print("Clústeres limpios descubiertos:", len(set(labels) - {-1}))',
        ],
        challenge: {
          prompt:
            'Descubrimiento Staff: En Anillos Concéntricos ajusta UMAP n_neighbors + HDBSCAN para MANIFOLD CLEAN (Silhouette >= 0.80, Trust >= 94%, Noise = 100%)!',
          successFeedback: '¡Separación impecable! UMAP (k ∈ [10, 25]) + HDBSCAN lograron 96% fidelidad, 0.84 Silueta y 100% cuarentena.',
          hintFeedback: 'Mantén Anillos Concéntricos; usa UMAP + HDBSCAN y ajusta n_neighbors entre 10 y 25.',
        },
      },
    },
  },
};
