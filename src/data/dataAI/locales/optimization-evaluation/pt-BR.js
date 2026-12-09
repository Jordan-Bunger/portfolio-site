export default {
  'gradient-descent-schedules': {
    title: 'Descida de Gradiente e Schedules LR',
    summary:
      'Veja uma trajetória 3D descer (ou explodir) em torno do limite η < 2/L, usando Linear Warmup e Cosine Annealing para assentar no mínimo.',
    params: {
      scheduleType: {
        label: 'Agendador LR',
        options: { 0: 'LR Constante', 1: 'Decaimento em Degraus', 2: 'Cosine Annealing' },
      },
      warmupOn: {
        label: 'Warmup Linear',
        options: { 0: 'Desligado (Salto direto)', 1: 'Ligado (Rampa suave)' },
      },
      lr: { label: 'Taxa de Aprendizado Pico η' },
      sharpInit: {
        label: 'Curvatura Inicial',
        options: { 0: 'Início Suave (L = 4.8)', 1: 'Início Íngreme Transformer' },
      },
    },
    architecture: {
      title: 'Loop de Otimização com Warmup Linear e Cosine Annealing',
      nodes: {
        warmup: { label: 'Warmup Linear', role: 'Protege gradientes íngremes iniciais' },
        step: { label: 'Limite 2/L', role: 'Mantém η na faixa convergente' },
        scheduler: { label: 'Cosine Scheduler', role: 'Reduz η suavemente até η_min' },
        basin: { label: 'Fundo do Vale', role: 'Amortece ruído SGD no mínimo' },
        eval: { label: 'Portão Perda Final', role: 'Valida mínimo estável de baixa perda' },
      },
    },
    tiers: {
      basic: {
        summary:
          'A descida de gradiente só converge com η < 2/L. Combinar Warmup Linear e Cosine Annealing desce rápido no início e assenta com precisão no fim.',
        codeLines: [
          '# Schedule PyTorch: Warmup Linear + Cosine Annealing',
          'warmup = LinearLR(opt, start_factor=0.1, total_iters=warmup_steps)',
          'cosine = CosineAnnealingLR(opt, T_max=total_steps - warmup_steps, eta_min=1e-5)',
          'sched = SequentialLR(opt, [warmup, cosine], milestones=[warmup_steps])',
          'for batch in loader:',
          '    loss.backward(); opt.step(); sched.step(); opt.zero_grad()',
        ],
        challenge: {
          prompt:
            'Numa tigela quadrática de curvatura L, o que ocorre com uma taxa constante η estritamente maior que 2 / L?',
          choices: {
            diverge: 'Cada passo ricocheteia mais alto na parede oposta com amplitude crescente até explodir para NaN',
            faster: 'A descida salta direto para o mínimo global em um único passo',
            freeze: 'Os gradientes zeram imediatamente e os pesos não se movem',
          },
          successFeedback: 'Exato! Acima de 2/L, |1 − ηL| > 1 amplifica o erro exponencialmente.',
          hintFeedback: 'Suba a Taxa Pico η acima de 0.44 e veja Stability virar DIVERGED! (NaN).',
        },
      },
      intermediate: {
        summary:
          'Taxa constante 0.64 rompe 2/L e explode em NaN. Traga η para 0.12–0.24 e selecione Cosine Annealing.',
        codeLines: [
          '# Substituir LR constante instável por pico seguro + Cosine',
          'opt = torch.optim.SGD(model.parameters(), lr=0.16)',
          'sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=100)',
          'for step in range(100):',
          '    opt.zero_grad(); loss = criterion(model(x), y)',
          '    loss.backward(); opt.step(); sched.step()',
        ],
        challenge: {
          prompt:
            'Pare a explosão NaN: Constante η = 0.64 passou de 2/L! Alcance STABLE e Final Loss <= 0.11.',
          successFeedback: 'Convergência suave! Ficar abaixo de 2/L com decaimento levou Final Loss abaixo de 0.11.',
          hintFeedback: 'Baixe η para 0.12–0.24 e escolha Cosine Annealing.',
        },
      },
      advanced: {
        summary:
          'Transformers começam em regiões de alta curvatura onde o pico direto explode. Warmup Linear protege o início para Cosine chegar ao vale.',
        codeLines: [
          '# Receita Transformer: 5% Warmup Linear -> Cosine até 0.1x pico',
          'def lr_lambda(step):',
          '    if step < warmup_steps: return (step + 1) / warmup_steps',
          '    prog = (step - warmup_steps) / max(1, total_steps - warmup_steps)',
          '    return 0.1 + 0.45 * (1.0 + math.cos(math.pi * prog))',
          'sched = torch.optim.lr_scheduler.LambdaLR(opt, lr_lambda)',
        ],
        challenge: {
          prompt:
            'Schedule Transformer Staff: Sob Início Íngreme alcance COSINE OPTIMAL (Final Loss <= 0.085, STABLE, Warmup ON)!',
          successFeedback: 'Schedule LLM exemplar! Warmup Linear + Cosine Annealing estabilizaram o início íngreme.',
          hintFeedback: 'Mantenha Início Íngreme; ative Warmup, selecione Cosine Annealing e ajuste η ≈ 0.16–0.20.',
        },
      },
    },
  },
  'momentum-rmsprop-adam': {
    title: 'Momentum, RMSProp e AdamW',
    summary:
      'Dispute SGD, Momentum, Adam acoplado e AdamW desacoplado num cânion 3D 100:1 para ver por que √v̂ₜ e weight decay desacoplado dominam.',
    params: {
      optimizer: {
        label: 'Otimizador',
        options: { 0: 'SGD Puro', 1: 'SGD + Momentum', 2: 'Adam (L2 Acoplado)', 3: 'AdamW (WD Desacoplado)' },
      },
      beta1: { label: 'Momentum β₁' },
      weightDecay: { label: 'Weight Decay λ' },
      ravineOn: {
        label: 'Geometria de Curvatura',
        options: { 0: 'Tigela Isotrópica (1:1)', 1: 'Cânion Anisotrópico (100:1)' },
      },
    },
    architecture: {
      title: 'Loop AdamW 1º/2º Momento Adaptativo e Weight Decay Desacoplado',
      nodes: {
        grad: { label: 'Gradiente gₜ', role: 'Calcula gradientes anisotrópicos' },
        mom: { label: '1º Momento m̂ₜ', role: 'EMA β₁ amortece o zigue-zague do cânion' },
        adapt: { label: '2º Momento √v̂ₜ', role: 'Normaliza curvatura por parâmetro' },
        decay: { label: 'WD Desacoplado λθ', role: 'Aplica L2 fora do denominador √v̂ₜ' },
        eval: { label: 'Portão Generalização', role: 'Convergência veloz e baixo gap val' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Momentum cancela oscilações via EMA (mₜ); RMSProp/Adam normaliza cada eixo por √vₜ; AdamW desacopla o weight decay da escala adaptativa.',
        codeLines: [
          '# Otimizador padrão em Deep Learning / LLMs: PyTorch AdamW',
          'opt = torch.optim.AdamW(',
          '    model.parameters(), lr=3e-4,',
          '    betas=(0.9, 0.95), eps=1e-8,',
          '    weight_decay=0.04,  # desacoplado de √v̂!',
          ')',
        ],
        challenge: {
          prompt:
            'Por que o AdamW (Weight Decay Desacoplado) generaliza melhor que o Adam clássico com L2 na perda?',
          choices: {
            decouple: 'No Adam clássico λw é dividido por √v̂ₜ e encolhe pouco os pesos de gradientes grandes; AdamW aplica decaimento direto',
            nomom: 'AdamW remove completamente o momentum de primeira ordem β₁',
            exact: 'AdamW inverte exatamente a matriz Hessiana em cada passo',
          },
          successFeedback: 'Exato! Desacoplar o weight decay regulariza todos os pesos de forma uniforme.',
          hintFeedback: 'Alterne Adam (L2 Acoplado) e AdamW (WD Desacoplado) e compare Gen Gap.',
        },
      },
      intermediate: {
        summary:
          'No cânion 100:1, SGD puro oscila por 460 passos! Momentum ou escala adaptativa √v̂ₜ derrubam a convergência abaixo de 85 passos.',
        codeLines: [
          '# Escapar do cânion 100:1 com Momentum ou AdamW',
          'opt = torch.optim.SGD(model.parameters(), lr=0.05, momentum=0.90, weight_decay=0.04)',
          '# Ou normalização adaptativa por eixo via AdamW:',
          'opt_adamw = torch.optim.AdamW(model.parameters(), lr=3e-4, betas=(0.9, 0.999), weight_decay=0.04)',
          'loss.backward(); opt_adamw.step(); opt_adamw.zero_grad()',
          '# Passos caem de 460 (SGD) -> ~44 (AdamW)!',
        ],
        challenge: {
          prompt:
            'Quebre o zigue-zague: SGD leva 460 passos no cânion 100:1! Alcance Steps <= 85 e Val Loss <= 0.14.',
          successFeedback: 'Zigue-zague superado! Momentum / escala adaptativa deslizaram direto pelo vale.',
          hintFeedback: 'Mantenha Cânion 100:1; escolha SGD + Momentum ou AdamW com β₁ >= 0.85.',
        },
      },
      advanced: {
        summary:
          'Adam acoplado converge rápido mas deixa gap de 0.056. Mude para AdamW com β₁ >= 0.85 e λ ∈ [0.02, 0.08] para ótima generalização.',
        codeLines: [
          '# Receita Staff LLM: AdamW com grupos dedicados de weight decay',
          'decay_params = [p for n, p in model.named_parameters() if p.ndim >= 2]',
          'nodecay_params = [p for n, p in model.named_parameters() if p.ndim < 2]',
          'opt = torch.optim.AdamW([',
          '    {"params": decay_params, "weight_decay": 0.04},',
          '    {"params": nodecay_params, "weight_decay": 0.0}], lr=3e-4, betas=(0.9, 0.95))',
        ],
        challenge: {
          prompt:
            'Maestria AdamW Staff: Corrija Adam acoplado no Cânion 100:1 para ADAMW OPTIMAL (Steps <= 55, Gen Gap <= 0.025)!',
          successFeedback: 'AdamW ótimo! √v̂ₜ + WD desacoplado resolveram o cânion em ~44 passos com 0.018 Gen Gap.',
          hintFeedback: 'Mantenha Cânion 100:1; selecione AdamW, ajuste β₁ >= 0.85 e Weight Decay λ = 0.04.',
        },
      },
    },
  },
  'loss-landscapes-conditioning': {
    title: 'Paisagens de Perda e Condicionamento',
    summary:
      'Navegue um terreno 3D não convexo com penhascos Hessianos, pontos de sela e mínimos agudos vs. planos com Gradient Clipping e LayerNorm.',
    params: {
      gradClipOn: {
        label: 'Gradient Clipping',
        options: { 0: 'Desligado (Risco!)', 1: 'clip_grad_norm_(1.0)' },
      },
      precondOn: {
        label: 'Norm / Pré-condicionado',
        options: { 0: 'Sem normalização (κ = 2400)', 1: 'LayerNorm / Residual (κ = 14)' },
      },
      batchSize: { label: 'Tamanho Mini-Batch' },
      steepCliff: {
        label: 'Risco de Penhasco',
        options: { 0: 'Terreno Suave', 1: 'Penhasco Não Convexo' },
      },
    },
    architecture: {
      title: 'Paisagem Condicionada, Global Norm Clipping e Bacia Plana',
      nodes: {
        hessian: { label: 'Espectro Hessiano', role: 'Reduz κ = λ_max / λ_min com Norm' },
        saddle: { label: 'Batch Estocástico', role: 'Ruído escapa de selas e vales agudos' },
        clip: { label: 'Global Norm Clip', role: 'Limita ‖g‖ <= 1.0 em penhascos' },
        basin: { label: 'Mínimo Plano', role: 'Baixa curvatura resiste a shift de teste' },
        eval: { label: 'Generalizador Teste', role: 'Perda baixa sob mudança de distribuição' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Paisagens profundas têm pontos de sela, penhascos e mínimos de largura distinta. Clipping barra explosões e ruído estocástico encontra vales planos.',
        codeLines: [
          '# Estabilidade padrão em Deep Learning: Global Gradient Clipping',
          'loss = criterion(model(x), y)',
          'loss.backward()',
          'grad_norm = torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)',
          'optimizer.step()  # Seguro mesmo em penhascos não convexos!',
          'optimizer.zero_grad(set_to_none=True)',
        ],
        challenge: {
          prompt:
            'Por que mínimos LARGOS E PLANOS generalizam muito melhor no teste do que mínimos ESTREITOS E AGUDOS de igual profundidade?',
          choices: {
            shift: 'Um leve deslocamento entre treino e teste faz a perda disparar num cânion agudo, mas mal muda numa bacia plana',
            lower: 'Mínimos agudos sempre têm perda de treino maior',
            memory: 'Mínimos planos usam metade da VRAM na inferência',
          },
          successFeedback: 'Exato! A planicidade garante robustez geométrica contra o shift treino→teste.',
          hintFeedback: 'Compare Batch 64 (FLAT MINIMUM) vs 512 (SHARP TRAP) e veja Test Loss.',
        },
      },
      intermediate: {
        summary:
          'Atingir um penhasco sem clip_grad_norm_(1.0) eleva ‖g‖ acima de 28 e catapulta pesos para NaN. Ative o clipping global.',
        codeLines: [
          '# Reescalar vetor de gradiente global quando ‖g‖ > max_norm',
          'total_norm = torch.nn.utils.clip_grad_norm_(',
          '    model.parameters(), max_norm=1.0, norm_type=2.0',
          ')',
          'if total_norm > 5.0: log_warning("Pico de penhasco cortado!", total_norm)',
          'optimizer.step()',
        ],
        challenge: {
          prompt:
            'Sobreviva ao penhasco: Gradientes explodiram para 28.0! Alcance ‖g‖ <= 1.0 e Test Loss <= 0.12.',
          successFeedback: 'Penhasco domado! Global Clipping preservou a direção sem ir para NaN.',
          hintFeedback: 'Mantenha Penhasco ativo e habilite clip_grad_norm_(1.0).',
        },
      },
      advanced: {
        summary:
          'Estabilidade completa combina LayerNorm (κ = 14), clip_grad_norm_(1.0) e batches estocásticos (<= 128) para pousar no Mínimo Plano.',
        codeLines: [
          '# Pilha geométrica completa: Norm + Clip + Batch bacia plana',
          'model = PreNormResidualNet(d_model=512)  # suaviza Hessiano κ -> 14',
          'loader = DataLoader(ds, batch_size=64, shuffle=True)  # ruído plano',
          'for x, y in loader:',
          '    loss = loss_fn(model(x), y); loss.backward()',
          '    clip_grad_norm_(model.parameters(), 1.0); opt.step(); opt.zero_grad()',
        ],
        challenge: {
          prompt:
            'Maestria Staff: Fuja de κ=2400 + Sharp Trap + Explosão para FLAT & STABLE (FLAT MINIMUM, Test Loss <= 0.12)!',
          successFeedback: 'Navegação magistral! Pré-condicionamento + Clipping + batch estocástico alcançaram o mínimo plano.',
          hintFeedback: 'Mantenha Penhasco; ative Clipping, LayerNorm e reduza Mini-Batch <= 128.',
        },
      },
    },
  },
  'roc-pr-threshold-tradeoffs': {
    title: 'Curvas ROC / PR e Limiares',
    summary:
      'Contraste faixas 3D ROC vs. Precisão–Revocação com 1% de eventos raros, exponha a ilusão do ROC-AUC e ajuste τ ao menor custo.',
    params: {
      classWeightOn: {
        label: 'Objetivo Minoritário',
        options: { 0: 'Sem Pesos (PR fraco)', 1: 'Ponderado por Custo / PR' },
      },
      threshold: { label: 'Limiar de Decisão τ' },
      posRatePct: { label: 'Taxa Base Positiva %' },
      fnCostMult: { label: 'Custo Fraude Perdida (×FP)' },
    },
    architecture: {
      title: 'Avaliação Desbalanceada (PR-AUC) e Ponto Operacional por Custo',
      nodes: {
        prior: { label: 'Classe Rara 1%', role: 'Desequilíbrio 99:1 domina FPR' },
        curves: { label: 'Curvas ROC vs PR', role: 'PR-AUC omite Verdadeiros Negativos' },
        thresh: { label: 'Controle Limiar τ', role: 'Define o par Precisão / Recall exato' },
        cost: { label: 'Matriz de Custos', role: 'Minimiza FP·c_FP + FN·c_FN direto' },
        eval: { label: 'Decisão Negócio', role: 'Implanta política ótima de alertas' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Com 1% de fraude, ROC-AUC ilude porque 99% de negativos escondem falsos alarmes. Use PR-AUC e escolha τ pelo custo de negócio.',
        codeLines: [
          '# Avaliar eventos raros com PR-AUC + matriz de custos explícita',
          'from sklearn.metrics import average_precision_score, precision_recall_curve',
          'pr_auc = average_precision_score(y_val, probs)',
          'prec, rec, thresh = precision_recall_curve(y_val, probs)',
          'best_tau = min(thresh, key=lambda t: expected_cost(y_val, probs >= t, fn_mult=10))',
          'print(f"PR-AUC={pr_auc:.2f}, tau ótimo={best_tau:.2f}")',
        ],
        challenge: {
          prompt:
            'Com 1% de fraude, um modelo marca ROC-AUC = 0.93 mas dispara 9 falsos alarmes por fraude real. Por que ROC-AUC pareceu tão alto?',
          choices: {
            tn_dom: 'Como 99% são negativos, apenas 1% de FPR inunda alertas quase sem mover ROC; curvas PR ignoram Verdadeiros Negativos e mostram o impacto',
            bug: 'ROC-AUC não pode ser calculado abaixo de 5% de positivos',
            thresh: 'ROC-AUC só mede acurácia no limiar fixo 0.50',
          },
          successFeedback: 'Exato! Em classes raras, PR-AUC mostra a realidade que ROC-AUC mascara.',
          hintFeedback: 'Compare ROC / PR em Sem Pesos a 1%: ROC = 0.93 vs PR = 0.46.',
        },
      },
      intermediate: {
        summary:
          'Um limiar alto (τ = 0.80) perde quase todas as fraudes. Ative treino ponderado e reduza τ para derrubar o prejuízo.',
        codeLines: [
          '# Treinar modelo ponderado e varrer limiar para menor perda',
          'clf = LogisticRegression(class_weight={0: 1, 1: 10}).fit(X_tr, y_tr)',
          'probs = clf.predict_proba(X_val)[:, 1]',
          'costs = [fp_cost(probs >= t) + 10 * fn_cost(probs >= t) for t in grid]',
          'tau_opt = grid[int(np.argmin(costs))]',
          'print("Limiar operacional ótimo:", tau_opt)',
        ],
        challenge: {
          prompt:
            'Estanque perdas: A 1% e 10× custo FN, τ = 0.80 perde quase tudo! Alcance PR-AUC >= 0.78, Recall >= 85% e Biz Cost <= $42k.',
          successFeedback: 'Ponto operacional perfeito! Ponderação + τ calibrado cortaram o prejuízo drasticamente.',
          hintFeedback: 'Mantenha 1% e 10× custo; ative Ponderado por Custo e baixe τ para 0.25–0.40.',
        },
      },
      advanced: {
        summary:
          'Quando perder uma fraude custa 18× mais que revisar um alerta, o limiar ótimo de Bayes cai ainda mais protegendo o recall.',
        codeLines: [
          '# Regra ótima de Bayes: alertar quando P(fraude|x) >= c_FP / (c_FP + c_FN)',
          'c_fp, c_fn = 15.0, 15.0 * 18.0',
          'bayes_tau = c_fp / (c_fp + c_fn)  # bem abaixo de 0.50!',
          'flags = (calibrated_probs >= bayes_tau).astype(int)',
          'print("Recall:", recall_score(y_val, flags), "PR-AUC:", average_precision_score(y_val, calibrated_probs))',
          '# Combine com calibração para tornar Bayes τ exato!',
        ],
        challenge: {
          prompt:
            'Ponto Staff Fraude: Sob 1% e >= 18× custo FN alcance COST OPTIMAL (PR-AUC >= 0.78, Recall >= 88%, Biz Cost <= $42k)!',
          successFeedback: 'Política Bayes ótima! Forte PR-AUC + limiar de custo capturaram >= 88% com custo mínimo.',
          hintFeedback: 'Mantenha 1% e >= 18× custo; ative Ponderado por Custo e ajuste τ entre 0.20 e 0.35.',
        },
      },
    },
  },
  'calibration-brier-ece': {
    title: 'Calibração de Probabilidades e ECE',
    summary:
      'Alinhe um Diagrama de Confiabilidade 3D à diagonal de 45°, zere ECE e Brier Score e compare Temperature Scaling contra Isotonic.',
    params: {
      calMethod: {
        label: 'Método de Calibração',
        options: { 0: 'Sem Calibração (Softmax bruto)', 1: 'Temperature Scaling (z/T)', 2: 'Regressão Isotônica' },
      },
      temperatureT: { label: 'Temperatura T' },
      calibSamples: { label: 'Amostras Holdout N' },
      overconfident: {
        label: 'Confiança do Modelo',
        options: { 0: 'Bem calibrado', 1: 'Rede Profunda Superconfiante' },
      },
    },
    architecture: {
      title: 'Temperature Scaling Post-Hoc, Confiabilidade e Brier Score',
      nodes: {
        logits: { label: 'Logits Brutos', role: 'Scores softmax superconfiantes' },
        bins: { label: 'Bins Confiabilidade', role: 'Compara confiança vs acurácia real' },
        calibrator: { label: 'Escalador T (z/T)', role: '1 escalar T preserva o Top-1' },
        brier: { label: 'Medidor ECE/Brier', role: 'Regra de pontuação própria' },
        eval: { label: 'Probs Calibradas', role: 'Probabilidades confiáveis para risco' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Um modelo calibrado acerta 80% quando prevê 80%. Temperature Scaling σ(z/T) suaviza redes superconfiantes mantendo intacto o Top-1.',
        codeLines: [
          '# Ajustar escalar único Temperatura T sobre NLL de validação',
          'T = torch.nn.Parameter(torch.ones(1) * 1.5)',
          'opt = torch.optim.LBFGS([T], lr=0.05, max_iter=50)',
          'def closure(): opt.zero_grad(); loss = F.cross_entropy(logits / T, y); loss.backward(); return loss',
          'opt.step(closure)',
          'cal_probs = torch.softmax(test_logits / T.detach(), dim=-1)  # Argmax intacto!',
        ],
        challenge: {
          prompt:
            'Qual propriedade torna Temperature Scaling (logits / T) o padrão de calibração para redes profundas e LLMs?',
          choices: {
            rank: 'Dividir todos os logits por T > 0 é estritamente monotônico, suavizando superconfiança sem alterar 100% do argmax Top-1',
            retrain: 'Temperature Scaling retreina todos os pesos da rede do zero',
            binary: 'Temperature Scaling funciona apenas em árvores de decisão',
          },
          successFeedback: 'Exato! Apenas 1 escalar T evita overfitting e preserva 100% da acurácia Top-1.',
          hintFeedback: 'Escolha Temperature Scaling e veja Top-1 Kept = 100%.',
        },
      },
      intermediate: {
        summary:
          'Redes superconfiantes caem abaixo da diagonal de 45° (ECE 14.8%). Aplique Temperature Scaling com T ≈ 2.0 para corrigir.',
        codeLines: [
          '# Comparar ECE e Brier Score antes e depois da calibração',
          'from sklearn.metrics import brier_score_loss',
          'raw_brier = brier_score_loss(y_val, raw_probs)',
          'cal_probs = sigmoid(val_logits / best_T)',
          'cal_brier = brier_score_loss(y_val, cal_probs)',
          'print(f"Brier melhorado: {raw_brier:.3f} -> {cal_brier:.3f}")',
        ],
        challenge: {
          prompt:
            'Corrija a superconfiança: Softmax bruto tem ECE 14.8% & Brier 0.221! Alcance CALIBRATED com ECE <= 2.5% e Brier <= 0.12.',
          successFeedback: 'Calibração precisa! Temperature Scaling alinhou as barras na diagonal de 45°.',
          hintFeedback: 'Escolha Temperature Scaling (z/T) e ajuste Temperatura T entre 1.8 e 2.2.',
        },
      },
      advanced: {
        summary:
          'Com apenas 100 amostras no holdout, Isotonic sofre overfitting (ECE 8.4%) e piora Top-1! Temperature Scaling de 1 parâmetro segue firme.',
        codeLines: [
          '# Holdout pequeno N=100: Temperature Scaling vence Isotonic!',
          'assert len(y_cal) < 300, "Isotonic dá overfit em holdouts pequenos!"',
          'best_T = minimize_scalar(lambda t: nll(val_logits / t, y_cal), bounds=(0.5, 5.0)).x',
          'cal_probs = sigmoid(test_logits / best_T)',
          'assert (cal_probs.argmax(-1) == raw_logits.argmax(-1)).all()',
          'print(f"T={best_T:.2f} -> ECE < 2% mesmo em N=100!")',
        ],
        challenge: {
          prompt:
            'Calibração Staff N=100: Isotonic dá overfit (ISO OVERFIT!)! Alcance CALIBRATED com ECE <= 2.0% e Top-1 Kept = 100%!',
          successFeedback: 'Maestria em poucos dados! Temperature Scaling atingiu <= 2% ECE e 100% Top-1 em 100 linhas.',
          hintFeedback: 'Mantenha Holdout N = 100; use Temperature Scaling (z/T) com T = 2.0.',
        },
      },
    },
  },
  'cross-validation-leakage': {
    title: 'Validação Cruzada e Vazamento de Dados',
    summary:
      'Inspecione folds 3D causais TimeSeriesSplit vs. Random K-Fold vazado, isole pipelines e barre vazamentos de alvo antes do choque em produção.',
    params: {
      splitStrategy: {
        label: 'Estratégia Split CV',
        options: { 0: 'Random K-Fold (Vaza!)', 1: 'Stratified K-Fold', 2: 'TimeSeriesSplit / GroupKFold' },
      },
      scalerInPipe: {
        label: 'Escopo Pré-processo',
        options: { 0: 'Fit Dataset Inteiro (Vaza!)', 1: 'Dentro do Pipeline CV (Limpo)' },
      },
      cleanFeatures: {
        label: 'Features Point-in-Time',
        options: { 0: 'Contém Coluna de Vazamento!', 1: 'Apenas Features PIT Estritas' },
      },
      temporalGrouped: {
        label: 'Estrutura dos Dados',
        options: { 0: 'Tabular IID', 1: 'Série Temporal + Usuários' },
      },
    },
    architecture: {
      title: 'Validação Sem Vazamento: TimeSeriesSplit / GroupKFold e Pipeline Isolado',
      nodes: {
        splitter: { label: 'TimeSeries / Group CV', role: 'Impede vazamento futuro e de usuário' },
        pipeline: { label: 'Pipeline por Fold', role: 'Ajusta scalers dentro de cada fold' },
        pit: { label: 'Guarda PIT', role: 'Bloqueia colunas pós-resultado' },
        prod: { label: 'Paridade Prod', role: 'Mantém choque |CV − Prod| <= 1.5%' },
        eval: { label: 'Portão Confiável', role: 'Seleção honesta e deploy seguro' },
      },
    },
    tiers: {
      basic: {
        summary:
          'A validação cruzada só prevê produção se cada fold espelhar dados futuros inéditos — sem embaralhar datas, scalers globais ou vazamento de alvo.',
        codeLines: [
          '# TimeSeriesSplit sem vazamento + pré-processamento no Pipeline',
          'from sklearn.model_selection import TimeSeriesSplit, cross_val_score',
          'pipe = make_pipeline(SimpleImputer(), StandardScaler(), LogisticRegression())',
          'tscv = TimeSeriesSplit(n_splits=5)',
          'scores = cross_val_score(pipe, X_sorted, y_sorted, cv=tscv, scoring="roc_auc")',
          'print("AUC Temporal Honesta:", round(scores.mean(), 3))',
        ],
        challenge: {
          prompt:
            'Por que rodar StandardScaler().fit_transform(X) no dataset inteiro ANTES do cross_val_score() gera vazamento de dados?',
          choices: {
            stats: 'Média e desvio do fold de validação vazam para a normalização do treino, inflando artificialmente a pontuação de CV',
            rows: 'StandardScaler apaga linhas duplicadas do conjunto de teste',
            labels: 'StandardScaler altera o vetor alvo y',
          },
          successFeedback: 'Exato! Coloque scalers, imputadores e encoders sempre dentro de um Pipeline por fold.',
          hintFeedback: 'Alterne Escopo Pré-processo e acompanhe a Shock Gap.',
        },
      },
      intermediate: {
        summary:
          'Random K-Fold + scaler global em séries temporais criam 16%+ de choque em produção. Use TimeSeriesSplit e Pipeline por fold.',
        codeLines: [
          '# Encapsular toda transformação com estado em Pipeline + Group/Time CV',
          'from sklearn.model_selection import GroupKFold',
          'pipe = Pipeline([("scale", StandardScaler()), ("clf", HistGradientBoostingClassifier())])',
          'cv = GroupKFold(n_splits=5)  # zero sobreposição de usuários!',
          'auc = cross_val_score(pipe, X, y, groups=user_ids, cv=cv, scoring="roc_auc")',
          'print("AUC de Grupo sem vazamento:", round(auc.mean(), 3))',
        ],
        challenge: {
          prompt:
            'Feche o choque de deploy: Random K-Fold + scaler global causaram 16% de queda! Alcance Leaks = 0 e Shock Gap <= 1.5%.',
          successFeedback: 'Avaliação honesta restaurada! CV ficou a menos de 1% da produção.',
          hintFeedback: 'Mantenha Série Temporal + Usuários; escolha TimeSeriesSplit e Dentro do Pipeline CV.',
        },
      },
      advanced: {
        summary:
          'O triplo vazamento (Random K-Fold + Scaler Global + Coluna Pós-Resultado) ilude com 99.4% CV e despenca para 62.9% em Prod! Elimine os 3.',
        codeLines: [
          '# Auditoria Staff: Split Temporal + Pipeline + Contrato PIT',
          'assert all(col.available_at <= event_ts for col in feature_cols), "Vazamento Alvo!"',
          'tscv = TimeSeriesSplit(n_splits=5, gap=24)  # embargo de 24h!',
          'pipe = make_pipeline(StandardScaler(), lgb.LGBMClassifier())',
          'cv_auc = cross_val_score(pipe, X_pit, y, cv=tscv, scoring="roc_auc").mean()',
          'print("CV fiel à produção:", round(cv_auc, 3))',
        ],
        challenge: {
          prompt:
            'Forense Triplo Vazamento Staff: 99.4% CV caiu para 62.9% em Prod! Alcance LEAK-FREE, Prod AUC >= 86% e Shock Gap <= 1.5%!',
          successFeedback: 'Auditoria concluída! Eliminar os 3 vazamentos elevou o Prod AUC real a 87.4% (< 1% de choque).',
          hintFeedback: 'Mantenha Série Temporal; ative TimeSeriesSplit, Dentro do Pipeline e Apenas Features PIT.',
        },
      },
    },
  },
};
