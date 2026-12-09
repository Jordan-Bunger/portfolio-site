export default {
  'gradient-descent-schedules': {
    title: 'Descenso de Gradiente y Schedules LR',
    summary:
      'Observa una trayectoria 3D descender (o explotar) en torno a la cota η < 2/L, usando Linear Warmup y Cosine Annealing para asentarse en el mínimo.',
    params: {
      scheduleType: {
        label: 'Planificador LR',
        options: { 0: 'LR Constante', 1: 'Decaimiento Escalonado', 2: 'Cosine Annealing' },
      },
      warmupOn: {
        label: 'Warmup Lineal',
        options: { 0: 'Desactivado (Salto directo)', 1: 'Activado (Rampa suave)' },
      },
      lr: { label: 'Tasa de Aprendizaje Pico η' },
      sharpInit: {
        label: 'Curvatura Inicial',
        options: { 0: 'Inicio Suave (L = 4.8)', 1: 'Inicio Agudo Transformer' },
      },
    },
    architecture: {
      title: 'Bucle de Optimización con Warmup Lineal y Cosine Annealing',
      nodes: {
        warmup: { label: 'Warmup Lineal', role: 'Protege gradientes iniciales muy empinados' },
        step: { label: 'Cota Estabilidad 2/L', role: 'Mantiene η dentro del radio convergente' },
        scheduler: { label: 'Cosine Scheduler', role: 'Reduce η suavemente hacia η_min' },
        basin: { label: 'Fondo del Valle', role: 'Amortigua ruido SGD cerca del mínimo' },
        eval: { label: 'Puerta Pérdida Final', role: 'Verifica mínimo estable de baja pérdida' },
      },
    },
    tiers: {
      basic: {
        summary:
          'El descenso de gradiente solo converge si η < 2/L. Combinar Warmup Lineal con Cosine Annealing desciende rápido al inicio y se asienta con precisión al final.',
        codeLines: [
          '# Schedule PyTorch: Warmup Lineal + Cosine Annealing',
          'warmup = LinearLR(opt, start_factor=0.1, total_iters=warmup_steps)',
          'cosine = CosineAnnealingLR(opt, T_max=total_steps - warmup_steps, eta_min=1e-5)',
          'sched = SequentialLR(opt, [warmup, cosine], milestones=[warmup_steps])',
          'for batch in loader:',
          '    loss.backward(); opt.step(); sched.step(); opt.zero_grad()',
        ],
        challenge: {
          prompt:
            'En un cuenco cuadrático de curvatura L, ¿qué ocurre si fijas una tasa constante η estrictamente mayor que 2 / L?',
          choices: {
            diverge: 'Cada paso rebota más alto en la pared opuesta con amplitud creciente hasta explotar a NaN',
            faster: 'El descenso salta directamente al mínimo global en un solo paso',
            freeze: 'Los gradientes se anulan de inmediato y los pesos no cambian',
          },
          successFeedback: '¡Exacto! Más allá de 2/L, |1 − ηL| > 1 amplifica el error exponencialmente en cada iteración.',
          hintFeedback: 'Sube la Tasa Pico η por encima de 0.44 y observa Stability cambiar a DIVERGED! (NaN).',
        },
      },
      intermediate: {
        summary:
          'Una tasa constante de 0.64 rompe 2/L y estalla en NaN. Lleva η a la zona estable (0.12–0.24) y activa Cosine Annealing.',
        codeLines: [
          '# Sustituir LR constante inestable por pico seguro + Cosine',
          'opt = torch.optim.SGD(model.parameters(), lr=0.16)',
          'sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=100)',
          'for step in range(100):',
          '    opt.zero_grad(); loss = criterion(model(x), y)',
          '    loss.backward(); opt.step(); sched.step()',
        ],
        challenge: {
          prompt:
            'Frena la explosión NaN: Constante η = 0.64 superó 2/L. Estabiliza para lograr STABLE y Final Loss <= 0.11.',
          successFeedback: '¡Convergencia suave! Respetar 2/L con decaimiento llevó Final Loss bajo 0.11.',
          hintFeedback: 'Baja Tasa Pico η a 0.12–0.24 y selecciona Cosine Annealing.',
        },
      },
      advanced: {
        summary:
          'Los Transformers arrancan en zonas de curvatura extrema donde el pico completo explota. El Warmup Lineal protege el inicio para que Cosine alcance el mínimo.',
        codeLines: [
          '# Receta Transformer: 5% Warmup Lineal -> Cosine hasta 0.1x pico',
          'def lr_lambda(step):',
          '    if step < warmup_steps: return (step + 1) / warmup_steps',
          '    prog = (step - warmup_steps) / max(1, total_steps - warmup_steps)',
          '    return 0.1 + 0.45 * (1.0 + math.cos(math.pi * prog))',
          'sched = torch.optim.lr_scheduler.LambdaLR(opt, lr_lambda)',
        ],
        challenge: {
          prompt:
            'Schedule Transformer Staff: Bajo Inicio Agudo logra COSINE OPTIMAL (Final Loss <= 0.085, STABLE, Warmup ON)!',
          successFeedback: '¡Schedule LLM impecable! Warmup Lineal + Cosine Annealing estabilizaron el inicio agudo.',
          hintFeedback: 'Mantén Inicio Agudo; activa Warmup Lineal, selecciona Cosine Annealing y fija η ≈ 0.16–0.20.',
        },
      },
    },
  },
  'momentum-rmsprop-adam': {
    title: 'Momentum, RMSProp y AdamW',
    summary:
      'Enfrenta SGD, Momentum, Adam acoplado y AdamW desacoplado en un cañón 3D 100:1 para ver por qué √v̂ₜ y el decaimiento desacoplado dominan.',
    params: {
      optimizer: {
        label: 'Optimizador',
        options: { 0: 'SGD Clásico', 1: 'SGD + Momentum', 2: 'Adam (L2 Acoplado)', 3: 'AdamW (WD Desacoplado)' },
      },
      beta1: { label: 'Momentum β₁' },
      weightDecay: { label: 'Weight Decay λ' },
      ravineOn: {
        label: 'Geometría de Curvatura',
        options: { 0: 'Cuenco Isotrópico (1:1)', 1: 'Cañón Anisotrópico (100:1)' },
      },
    },
    architecture: {
      title: 'Bucle AdamW con 1.º/2.º Momento Adaptativo y Weight Decay Desacoplado',
      nodes: {
        grad: { label: 'Gradiente gₜ', role: 'Calcula gradientes anisotrópicos por eje' },
        mom: { label: '1.º Momento m̂ₜ', role: 'EMA β₁ cancela rebotes en el cañón' },
        adapt: { label: '2.º Momento √v̂ₜ', role: 'Normaliza curvatura por parámetro' },
        decay: { label: 'WD Desacoplado λθ', role: 'Aplica L2 fuera del denominador √v̂ₜ' },
        eval: { label: 'Puerta Generalización', role: 'Rápida convergencia y baja brecha val' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Momentum cancela el zig-zag con EMA (mₜ); RMSProp/Adam normaliza cada eje por √vₜ; AdamW desacopla el decaimiento de pesos de la escala adaptativa.',
        codeLines: [
          '# Optimizador estándar en Deep Learning / LLMs: PyTorch AdamW',
          'opt = torch.optim.AdamW(',
          '    model.parameters(), lr=3e-4,',
          '    betas=(0.9, 0.95), eps=1e-8,',
          '    weight_decay=0.04,  # desacoplado de √v̂!',
          ')',
        ],
        challenge: {
          prompt:
            '¿Por qué AdamW (Weight Decay Desacoplado) generaliza mejor que Adam clásico con penalización L2 sumada a la pérdida?',
          choices: {
            decouple: 'En Adam clásico λw se divide por √v̂ₜ y regulariza menos los pesos con gradientes grandes; AdamW decae los pesos directamente',
            nomom: 'AdamW elimina por completo el momento de primer orden β₁',
            exact: 'AdamW invierte exactamente la matriz Hessiana en cada paso',
          },
          successFeedback: '¡Exacto! Desacoplar el weight decay aplica regularización uniforme sin distorsión de √v̂ₜ.',
          hintFeedback: 'Alterna entre Adam (L2 Acoplado) y AdamW (WD Desacoplado) y observa Gen Gap.',
        },
      },
      intermediate: {
        summary:
          'En un cañón 100:1, SGD clásico zigzaguea 460 pasos. Añadir Momentum o escala adaptativa √v̂ₜ baja la convergencia bajo 85 pasos.',
        codeLines: [
          '# Escapar del cañón anisotrópico 100:1 con Momentum o AdamW',
          'opt = torch.optim.SGD(model.parameters(), lr=0.05, momentum=0.90, weight_decay=0.04)',
          '# O escalado adaptativo por eje con AdamW:',
          'opt_adamw = torch.optim.AdamW(model.parameters(), lr=3e-4, betas=(0.9, 0.999), weight_decay=0.04)',
          'loss.backward(); opt_adamw.step(); opt_adamw.zero_grad()',
          '# Los pasos caen de 460 (SGD) -> ~44 (AdamW)!',
        ],
        challenge: {
          prompt:
            'Rompe el zig-zag: SGD tarda 460 pasos en el cañón 100:1. Logra Steps <= 85 y Val Loss <= 0.14.',
          successFeedback: '¡Zig-zag eliminado! Momentum / escala adaptativa descendieron directo por el valle.',
          hintFeedback: 'Mantén Cañón 100:1; elige SGD + Momentum o AdamW y sube β₁ >= 0.85.',
        },
      },
      advanced: {
        summary:
          'Adam acoplado converge rápido pero deja brecha de 0.056. Cambia a AdamW con β₁ >= 0.85 y λ ∈ [0.02, 0.08] para óptima generalización.',
        codeLines: [
          '# Receta Staff LLM: AdamW separando grupos con y sin weight decay',
          'decay_params = [p for n, p in model.named_parameters() if p.ndim >= 2]',
          'nodecay_params = [p for n, p in model.named_parameters() if p.ndim < 2]',
          'opt = torch.optim.AdamW([',
          '    {"params": decay_params, "weight_decay": 0.04},',
          '    {"params": nodecay_params, "weight_decay": 0.0}], lr=3e-4, betas=(0.9, 0.95))',
        ],
        challenge: {
          prompt:
            'Maestría AdamW Staff: Corrige Adam acoplado en el Cañón 100:1 para ADAMW OPTIMAL (Steps <= 55, Gen Gap <= 0.025)!',
          successFeedback: '¡AdamW óptimo! √v̂ₜ + WD desacoplado resolvieron el cañón en ~44 pasos con 0.018 Gen Gap.',
          hintFeedback: 'Mantén Cañón 100:1; elige AdamW, fija β₁ >= 0.85 y Weight Decay λ = 0.04.',
        },
      },
    },
  },
  'loss-landscapes-conditioning': {
    title: 'Paisajes de Pérdida y Condicionamiento',
    summary:
      'Explora un terreno 3D no convexo con acantilados Hessianos, puntos silla y mínimos agudos vs. planos usando Gradient Clipping y LayerNorm.',
    params: {
      gradClipOn: {
        label: 'Recorte de Gradiente',
        options: { 0: 'Desactivado (Riesgo!)', 1: 'clip_grad_norm_(1.0)' },
      },
      precondOn: {
        label: 'Norm / Precondicionado',
        options: { 0: 'Sin normalizar (κ = 2400)', 1: 'LayerNorm / Residual (κ = 14)' },
      },
      batchSize: { label: 'Tamaño Mini-Batch' },
      steepCliff: {
        label: 'Peligro Acantilado',
        options: { 0: 'Terreno Suave', 1: 'Acantilado No Convexo' },
      },
    },
    architecture: {
      title: 'Paisaje Condicionado, Global Norm Clipping y Navegación a Mínimo Plano',
      nodes: {
        hessian: { label: 'Espectro Hessiano', role: 'Reduce κ = λ_max / λ_min con Norm' },
        saddle: { label: 'Batch Estocástico', role: 'El ruido escapa sillas y fosas agudas' },
        clip: { label: 'Global Norm Clip', role: 'Limita ‖g‖ <= 1.0 en acantilados' },
        basin: { label: 'Mínimo Plano', role: 'Baja curvatura resiste cambio test' },
        eval: { label: 'Generalizador Test', role: 'Baja pérdida bajo cambio de distribución' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Los paisajes profundos contienen sillas, acantilados y mínimos de distinto ancho. El clipping frena explosiones y el ruido estocástico halla cuencas planas.',
        codeLines: [
          '# Estabilidad estándar en entrenamiento profundo: Global Norm Clipping',
          'loss = criterion(model(x), y)',
          'loss.backward()',
          'grad_norm = torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)',
          'optimizer.step()  # Seguro incluso ante acantilados empinados!',
          'optimizer.zero_grad(set_to_none=True)',
        ],
        challenge: {
          prompt:
            '¿Por qué los mínimos ANCHOS Y PLANOS generalizan mucho mejor en prueba que los mínimos ESTRECHOS Y AGUDOS de igual profundidad?',
          choices: {
            shift: 'Un ligero desplazamiento entre train y test dispara la pérdida en un cañón agudo pero apenas la altera en una cuenca plana',
            lower: 'Los mínimos agudos siempre tienen mayor pérdida de entrenamiento',
            memory: 'Los mínimos planos consumen la mitad de VRAM en inferencia',
          },
          successFeedback: '¡Exacto! La planitud otorga robustez geométrica frente al desplazamiento train→test.',
          hintFeedback: 'Compara Batch 64 (FLAT MINIMUM) vs 512 (SHARP TRAP) y observa Test Loss.',
        },
      },
      intermediate: {
        summary:
          'Chocar contra un acantilado sin clip_grad_norm_(1.0) dispara ‖g‖ por encima de 28 y lanza los pesos a NaN. Activa el recorte global.',
        codeLines: [
          '# Reescalar el vector de gradiente global cuando ‖g‖ > max_norm',
          'total_norm = torch.nn.utils.clip_grad_norm_(',
          '    model.parameters(), max_norm=1.0, norm_type=2.0',
          ')',
          'if total_norm > 5.0: log_warning("Pico recortado!", total_norm)',
          'optimizer.step()',
        ],
        challenge: {
          prompt:
            'Sobrevive al acantilado: Gradientes sin recorte explotaron (28.0). Logra ‖g‖ <= 1.0 y Test Loss <= 0.12.',
          successFeedback: '¡Acantilado domado! Global Clipping preservó la dirección evitando el salto a NaN.',
          hintFeedback: 'Mantén Acantilado activo y habilita clip_grad_norm_(1.0).',
        },
      },
      advanced: {
        summary:
          'La estabilidad total combina LayerNorm (κ = 14), clip_grad_norm_(1.0) y batches estocásticos (<= 128) para aterrizar en un Mínimo Plano.',
        codeLines: [
          '# Pila geométrica completa: Norm + Clip + Batch de cuenca plana',
          'model = PreNormResidualNet(d_model=512)  # suaviza Hessiano κ -> 14',
          'loader = DataLoader(ds, batch_size=64, shuffle=True)  # ruido plano',
          'for x, y in loader:',
          '    loss = loss_fn(model(x), y); loss.backward()',
          '    clip_grad_norm_(model.parameters(), 1.0); opt.step(); opt.zero_grad()',
        ],
        challenge: {
          prompt:
            'Maestría de Paisajes Staff: Escapa de κ=2400 + Sharp Trap + Explosión hacia FLAT & STABLE (FLAT MINIMUM, Test Loss <= 0.12)!',
          successFeedback: '¡Navegación magistral! Precondicionado + Clipping + batch estocástico aterrizaron en el mínimo plano.',
          hintFeedback: 'Mantén Acantilado; activa Clipping, LayerNorm y baja Mini-Batch <= 128.',
        },
      },
    },
  },
  'roc-pr-threshold-tradeoffs': {
    title: 'Curvas ROC / PR y Umbrales',
    summary:
      'Contrasta cintas 3D ROC vs. Precisión–Recall con 1% de eventos raros, expón la ilusión del ROC-AUC y desliza τ para minimizar el costo de negocio.',
    params: {
      classWeightOn: {
        label: 'Objetivo Minoritario',
        options: { 0: 'Pérdida Sin Pesos (PR débil)', 1: 'Ponderado por Costo / PR' },
      },
      threshold: { label: 'Umbral de Decisión τ' },
      posRatePct: { label: 'Tasa Base Positiva %' },
      fnCostMult: { label: 'Costo Fraude Omitido (×FP)' },
    },
    architecture: {
      title: 'Evaluación Desbalanceada (PR-AUC) y Punto Operativo por Costo',
      nodes: {
        prior: { label: 'Clase Rara 1%', role: 'Sesgo 99:1 domina el denominador FPR' },
        curves: { label: 'Curvas ROC vs PR', role: 'PR-AUC omite Verdaderos Negativos' },
        thresh: { label: 'Umbral τ', role: 'Fija el balance exacto Precisión / Recall' },
        cost: { label: 'Matriz de Costos', role: 'Minimiza FP·c_FP + FN·c_FN directamente' },
        eval: { label: 'Decisión Negocio', role: 'Despliega política de alertas óptima' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Con 1% de fraude, ROC-AUC parece optimista porque el 99% de negativos oculta falsas alarmas. Evalúa con PR-AUC y fija τ por costo real.',
        codeLines: [
          '# Evaluar eventos raros con PR-AUC + matriz de costos explícita',
          'from sklearn.metrics import average_precision_score, precision_recall_curve',
          'pr_auc = average_precision_score(y_val, probs)',
          'prec, rec, thresh = precision_recall_curve(y_val, probs)',
          'best_tau = min(thresh, key=lambda t: expected_cost(y_val, probs >= t, fn_mult=10))',
          'print(f"PR-AUC={pr_auc:.2f}, tau óptimo={best_tau:.2f}")',
        ],
        challenge: {
          prompt:
            'Con 1% de fraude un modelo logra ROC-AUC = 0.93 pero genera 9 falsas alarmas por cada fraude real. ¿Por qué ROC-AUC se vio tan alto?',
          choices: {
            tn_dom: 'Al ser 99% negativos, un 1% de FPR inunda las alertas sin mover apenas ROC; la curva PR ignora Verdaderos Negativos y revela el problema',
            bug: 'ROC-AUC no se puede calcular con tasa positiva menor al 5%',
            thresh: 'ROC-AUC solo mide exactitud en el umbral 0.50',
          },
          successFeedback: '¡Exacto! En clases raras, PR-AUC refleja fielmente la precisión que ROC-AUC maquilla.',
          hintFeedback: 'Compara ROC / PR con Pérdida Sin Pesos al 1%: ROC = 0.93 mientras PR = 0.46.',
        },
      },
      intermediate: {
        summary:
          'Un umbral alto (τ = 0.80) deja escapar casi todo el fraude. Activa entrenamiento ponderado y baja τ para equilibrar recall y costo.',
        codeLines: [
          '# Entrenar modelo ponderado y barrer umbral para pérdida mínima',
          'clf = LogisticRegression(class_weight={0: 1, 1: 10}).fit(X_tr, y_tr)',
          'probs = clf.predict_proba(X_val)[:, 1]',
          'costs = [fp_cost(probs >= t) + 10 * fn_cost(probs >= t) for t in grid]',
          'tau_opt = grid[int(np.argmin(costs))]',
          'print("Umbral operativo óptimo:", tau_opt)',
        ],
        challenge: {
          prompt:
            'Detén pérdidas por fraude: Al 1% y 10× costo FN, τ = 0.80 omite casi todo. Logra PR-AUC >= 0.78, Recall >= 85% y Cost <= $42k.',
          successFeedback: '¡Punto operativo clavado! Ponderación + τ calibrado redujeron drásticamente las pérdidas.',
          hintFeedback: 'Mantén 1% y 10× costo; activa Ponderado por Costo y baja τ a 0.25–0.40.',
        },
      },
      advanced: {
        summary:
          'Si omitir un fraude cuesta 18× más que revisar una alerta, el umbral óptimo de Bayes baja aún más protegiendo el recall con alta PR-AUC.',
        codeLines: [
          '# Regla Bayes óptima: alertar si P(fraude|x) >= c_FP / (c_FP + c_FN)',
          'c_fp, c_fn = 15.0, 15.0 * 18.0',
          'bayes_tau = c_fp / (c_fp + c_fn)  # muy por debajo de 0.50!',
          'flags = (calibrated_probs >= bayes_tau).astype(int)',
          'print("Recall:", recall_score(y_val, flags), "PR-AUC:", average_precision_score(y_val, calibrated_probs))',
          '# Combina con calibración para que el τ de Bayes sea exacto!',
        ],
        challenge: {
          prompt:
            'Punto Operativo Staff: Con 1% y >= 18× costo FN alcanza COST OPTIMAL (PR-AUC >= 0.78, Recall >= 88%, Biz Cost <= $42k)!',
          successFeedback: '¡Política Bayes óptima! Alta PR-AUC y umbral de costo capturaron >= 88% al mínimo costo.',
          hintFeedback: 'Mantén 1% y >= 18× costo; activa Ponderado por Costo y fija τ entre 0.20 y 0.35.',
        },
      },
    },
  },
  'calibration-brier-ece': {
    title: 'Calibración de Probabilidades y ECE',
    summary:
      'Alinea un Diagrama de Fiabilidad 3D sobre la diagonal de 45°, reduce ECE y Brier Score y compara Temperature Scaling frente a Isotonic.',
    params: {
      calMethod: {
        label: 'Método de Calibración',
        options: { 0: 'Sin Calibrar (Softmax bruto)', 1: 'Temperature Scaling (z/T)', 2: 'Regresión Isotónica' },
      },
      temperatureT: { label: 'Temperatura T' },
      calibSamples: { label: 'Muestras Holdout N' },
      overconfident: {
        label: 'Agudeza del Modelo',
        options: { 0: 'Bien calibrado', 1: 'Red Profunda Sobreconfiada' },
      },
    },
    architecture: {
      title: 'Temperature Scaling Post-Hoc, Diagrama de Fiabilidad y Brier',
      nodes: {
        logits: { label: 'Logits Brutos', role: 'Puntajes softmax sobreconfiados' },
        bins: { label: 'Bins Fiabilidad', role: 'Compara confianza media vs precisión real' },
        calibrator: { label: 'Escalador T (z/T)', role: '1 escalar T preserva el ranking Top-1' },
        brier: { label: 'Medidor ECE/Brier', role: 'Verificación con regla de puntaje propia' },
        eval: { label: 'Probs Calibradas', role: 'Probabilidades fiables para riesgo / Bayes' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un modelo está calibrado si al predecir 80% acierta el 80% de las veces. Temperature Scaling σ(z/T) corrige redes sobreconfiadas sin alterar aciertos.',
        codeLines: [
          '# Ajustar escalar único Temperatura T sobre NLL de validación (PyTorch)',
          'T = torch.nn.Parameter(torch.ones(1) * 1.5)',
          'opt = torch.optim.LBFGS([T], lr=0.05, max_iter=50)',
          'def closure(): opt.zero_grad(); loss = F.cross_entropy(logits / T, y); loss.backward(); return loss',
          'opt.step(closure)',
          'cal_probs = torch.softmax(test_logits / T.detach(), dim=-1)  # Argmax intacto!',
        ],
        challenge: {
          prompt:
            '¿Qué propiedad única convierte a Temperature Scaling (logits / T) en el método preferido para redes profundas y LLMs?',
          choices: {
            rank: 'Dividir todos los logits por T > 0 es estrictamente monótono: suaviza sobreconfianza manteniendo intacto el 100% del argmax Top-1',
            retrain: 'Temperature Scaling reentrena todos los pesos de la red desde cero',
            binary: 'Temperature Scaling solo funciona en árboles de decisión',
          },
          successFeedback: '¡Exacto! Solo usa 1 parámetro escalar T, evita sobreajuste y nunca altera la precisión Top-1.',
          hintFeedback: 'Selecciona Temperature Scaling y verifica Top-1 Kept = 100%.',
        },
      },
      intermediate: {
        summary:
          'Una red sobreconfiada queda muy por debajo de la diagonal de 45° (ECE 14.8%). Aplica Temperature Scaling con T ≈ 2.0 para alinearla.',
        codeLines: [
          '# Medir ECE y Brier Score antes vs después de calibrar',
          'from sklearn.metrics import brier_score_loss',
          'raw_brier = brier_score_loss(y_val, raw_probs)',
          'cal_probs = sigmoid(val_logits / best_T)',
          'cal_brier = brier_score_loss(y_val, cal_probs)',
          'print(f"Brier mejorado: {raw_brier:.3f} -> {cal_brier:.3f}")',
        ],
        challenge: {
          prompt:
            'Cura la sobreconfianza: Softmax bruto marca ECE = 14.8% y Brier = 0.221. Logra CALIBRATED con ECE <= 2.5% y Brier <= 0.12.',
          successFeedback: '¡Calibración nítida! Temperature Scaling alineó las barras sobre la diagonal de 45°.',
          hintFeedback: 'Elige Temperature Scaling (z/T) y ajusta Temperatura T entre 1.8 y 2.2.',
        },
      },
      advanced: {
        summary:
          'Con un holdout pequeño de N = 100, Regresión Isotónica sobreajusta (ECE 8.4%) y daña el Top-1. Temperature Scaling de 1 parámetro resiste perfecto.',
        codeLines: [
          '# Holdout pequeño N=100: Temperature Scaling vence a Isotonic!',
          'assert len(y_cal) < 300, "Isotonic sobreajusta conjuntos pequeños!"',
          'best_T = minimize_scalar(lambda t: nll(val_logits / t, y_cal), bounds=(0.5, 5.0)).x',
          'cal_probs = sigmoid(test_logits / best_T)',
          'assert (cal_probs.argmax(-1) == raw_logits.argmax(-1)).all()',
          'print(f"T={best_T:.2f} -> ECE < 2% incluso con N=100!")',
        ],
        challenge: {
          prompt:
            'Calibración Staff N=100: Con solo 100 muestras Isotonic sobreajusta (ISO OVERFIT!). Logra CALIBRATED con ECE <= 2.0% y Top-1 = 100%!',
          successFeedback: '¡Dominio en bajas muestras! Temperature Scaling logró <= 2% ECE y 100% Top-1 en 100 filas.',
          hintFeedback: 'Mantén Holdout N = 100; cambia a Temperature Scaling (z/T) con Temperatura T = 2.0.',
        },
      },
    },
  },
  'cross-validation-leakage': {
    title: 'Validación Cruzada y Fuga de Datos',
    summary:
      'Inspecciona pliegues 3D causales TimeSeriesSplit frente a Random K-Fold con fuga, encapsula pipelines y atrapa fugas de objetivo antes de producción.',
    params: {
      splitStrategy: {
        label: 'Estrategia Split CV',
        options: { 0: 'Random K-Fold (Fuga!)', 1: 'Stratified K-Fold', 2: 'TimeSeriesSplit / GroupKFold' },
      },
      scalerInPipe: {
        label: 'Ámbito Preprocesado',
        options: { 0: 'Ajustar Dataset Completo (Fuga!)', 1: 'Dentro del Pipeline CV (Limpio)' },
      },
      cleanFeatures: {
        label: 'Features Point-in-Time',
        options: { 0: 'Tiene Columna Fuga Objetivo!', 1: 'Solo Features PIT Estrictas' },
      },
      temporalGrouped: {
        label: 'Estructura de Datos',
        options: { 0: 'Tabular IID', 1: 'Serie Temporal + Grupos Usuario' },
      },
    },
    architecture: {
      title: 'Validación Sin Fugas: TimeSeriesSplit / GroupKFold y Pipeline Aislado',
      nodes: {
        splitter: { label: 'TimeSeries / Group CV', role: 'Evita fugas futuras y mismo usuario' },
        pipeline: { label: 'Pipeline por Pliegue', role: 'Ajusta escaladores dentro de cada fold' },
        pit: { label: 'Guardia PIT', role: 'Bloquea columnas posteriores al evento' },
        prod: { label: 'Paridad Prod', role: 'Mantiene choque |CV − Prod| <= 1.5%' },
        eval: { label: 'Puerta Confiable', role: 'Selección honesta y despliegue seguro' },
      },
    },
    tiers: {
      basic: {
        summary:
          'La validación cruzada solo predice producción si cada pliegue refleja datos futuros no vistos, sin mezclar fechas, escaladores globales ni fugas objetivo.',
        codeLines: [
          '# TimeSeriesSplit sin fugas + preprocesamiento dentro de Pipeline',
          'from sklearn.model_selection import TimeSeriesSplit, cross_val_score',
          'pipe = make_pipeline(SimpleImputer(), StandardScaler(), LogisticRegression())',
          'tscv = TimeSeriesSplit(n_splits=5)',
          'scores = cross_val_score(pipe, X_sorted, y_sorted, cv=tscv, scoring="roc_auc")',
          'print("AUC Temporal Honesta:", round(scores.mean(), 3))',
        ],
        challenge: {
          prompt:
            '¿Por qué llamar a StandardScaler().fit_transform(X) sobre todo el dataset ANTES de cross_val_score() introduce fuga de datos?',
          choices: {
            stats: 'La media y desviación del pliegue de validación se filtran a la normalización de entrenamiento inflando el puntaje CV',
            rows: 'StandardScaler elimina filas duplicadas del conjunto de prueba',
            labels: 'StandardScaler modifica el vector objetivo y',
          },
          successFeedback: '¡Exacto! Encapsula siempre escaladores, imputadores y codificadores dentro de un Pipeline por pliegue.',
          hintFeedback: 'Alterna Ámbito Preprocesado y observa cómo cambia Shock Gap.',
        },
      },
      intermediate: {
        summary:
          'Random K-Fold + escalador global en series temporales genera un choque de despliegue del 16%+. Usa TimeSeriesSplit y Pipeline por pliegue.',
        codeLines: [
          '# Encapsular toda transformación con estado en Pipeline + Group/Time CV',
          'from sklearn.model_selection import GroupKFold',
          'pipe = Pipeline([("scale", StandardScaler()), ("clf", HistGradientBoostingClassifier())])',
          'cv = GroupKFold(n_splits=5)  # cero usuarios repetidos entre train y val!',
          'auc = cross_val_score(pipe, X, y, groups=user_ids, cv=cv, scoring="roc_auc")',
          'print("AUC de Grupo sin fuga:", round(auc.mean(), 3))',
        ],
        challenge: {
          prompt:
            'Cierra el choque de despliegue: Random K-Fold + escalador global causó 16% de caída. Logra Leaks = 0 y Shock Gap <= 1.5%.',
          successFeedback: '¡Evaluación honesta restaurada! CV quedó a menos del 1% del rendimiento real en producción.',
          hintFeedback: 'Mantén Serie Temporal + Grupos; selecciona TimeSeriesSplit y Dentro del Pipeline CV.',
        },
      },
      advanced: {
        summary:
          'El triple desastre (Random K-Fold + Escalador Global + Columna Post-Resultado) promete 99.4% CV y cae a 62.9% en Prod. Elimina las 3 fugas.',
        codeLines: [
          '# Auditoría Staff: Split Temporal + Pipeline + Contrato PIT',
          'assert all(col.available_at <= event_ts for col in feature_cols), "Fuga Objetivo!"',
          'tscv = TimeSeriesSplit(n_splits=5, gap=24)  # brecha de embargo 24h!',
          'pipe = make_pipeline(StandardScaler(), lgb.LGBMClassifier())',
          'cv_auc = cross_val_score(pipe, X_pit, y, cv=tscv, scoring="roc_auc").mean()',
          'print("CV fiel a producción:", round(cv_auc, 3))',
        ],
        challenge: {
          prompt:
            'Forense Triple Fuga Staff: 99.4% CV cayó a 62.9% en Prod (36.5% choque). Logra LEAK-FREE, Prod AUC >= 86% y Shock Gap <= 1.5%!',
          successFeedback: '¡Auditoría completa! Eliminar las 3 fugas llevó el AUC real en Prod a 87.4% con < 1% de brecha.',
          hintFeedback: 'Mantén Serie Temporal + Grupos; activa TimeSeriesSplit, Dentro del Pipeline y Solo Features PIT.',
        },
      },
    },
  },
};
