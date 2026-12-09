export default {
  'gradient-descent-schedules': {
    title: 'Gradientenabstieg & LR-Schedules',
    summary:
      'Sieh eine 3D-Trajektorie an der η < 2/L Stabilitätsgrenze in ein Verlusttal absteigen (oder explodieren) und nutze Linear Warmup samt Cosine Annealing.',
    params: {
      scheduleType: {
        label: 'LR-Schedule',
        options: { 0: 'Konstante LR', 1: 'Step-Decay', 2: 'Cosine Annealing' },
      },
      warmupOn: {
        label: 'Linear Warmup',
        options: { 0: 'Aus (Direkt Peak)', 1: 'An (Warmup-Rampe)' },
      },
      lr: { label: 'Peak-Lernrate η' },
      sharpInit: {
        label: 'Anfangskrümmung',
        options: { 0: 'Glatter Start (L = 4.8)', 1: 'Steiler Transformer-Start' },
      },
    },
    architecture: {
      title: 'Warmup + Cosine Annealing Gradientenabstieg-Schleife',
      nodes: {
        warmup: { label: 'Linear Warmup', role: 'Schützt steile Anfangsgradienten vor Spikes' },
        step: { label: 'Stabilitätscheck 2/L', role: 'Hält Schrittweite η im Konvergenzbereich' },
        scheduler: { label: 'Cosine Scheduler', role: 'Senkt η sanft Richtung η_min ab' },
        basin: { label: 'Tal-Konvergenz', role: 'Dämpft SGD-Rauschen am Minimum' },
        eval: { label: 'Final-Loss-Gate', role: 'Prüft stabiles Niedrigverlust-Minimum' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Gradientenabstieg konvergiert nur bei η < 2/L. Linear Warmup kombiniert mit Cosine Annealing steigt früh schnell ab und landet spät präzise im Minimum.',
        codeLines: [
          '# PyTorch Linear Warmup + Cosine Annealing LR-Schedule',
          'warmup = LinearLR(opt, start_factor=0.1, total_iters=warmup_steps)',
          'cosine = CosineAnnealingLR(opt, T_max=total_steps - warmup_steps, eta_min=1e-5)',
          'sched = SequentialLR(opt, [warmup, cosine], milestones=[warmup_steps])',
          'for batch in loader:',
          '    loss.backward(); opt.step(); sched.step(); opt.zero_grad()',
        ],
        challenge: {
          prompt:
            'Was geschieht auf einer quadratischen Verlustschale der Krümmung L bei konstanter Lernrate η > 2 / L?',
          choices: {
            diverge: 'Jeder Schritt überschießt die Gegenseite mit wachsender Amplitude bis der Verlust zu NaN explodiert',
            faster: 'Gradientenabstieg springt in genau einem Schritt ins globale Minimum',
            freeze: 'Die Gradienten fallen sofort auf null und Gewichte bewegen sich nie',
          },
          successFeedback: 'Genau! Ab η > 2/L wächst der Faktor |1 − ηL| > 1 bei jedem Schritt exponentiell an.',
          hintFeedback: 'Schiebe Peak-Lernrate η über 0.44 und sieh Stability auf DIVERGED! (NaN) springen.',
        },
      },
      intermediate: {
        summary:
          'Konstantes η = 0.64 sprengt 2/L und explodiert zu NaN. Bringe η in den stabilen Bereich (0.12–0.24) und aktiviere Cosine Annealing.',
        codeLines: [
          '# Instabile konstante LR durch sicheren Peak + Cosine ersetzen',
          'opt = torch.optim.SGD(model.parameters(), lr=0.16)',
          'sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=100)',
          'for step in range(100):',
          '    opt.zero_grad(); loss = criterion(model(x), y)',
          '    loss.backward(); opt.step(); sched.step()',
        ],
        challenge: {
          prompt:
            'NaN-Explosion stoppen: Konstantes η = 0.64 brach durch 2/L! Erreiche Stability = STABLE und Final Loss <= 0.11.',
          successFeedback: 'Sauber konvergiert! Unter 2/L mit LR-Decay sank Final Loss unter 0.11.',
          hintFeedback: 'Senke Peak-Lernrate η auf 0.12–0.24 und wähle Cosine Annealing.',
        },
      },
      advanced: {
        summary:
          'Transformer starten in steil gekrümmten Bereichen, wo volle LR sofort explodiert. Linear Warmup schützt den Start für optimales Cosine Annealing.',
        codeLines: [
          '# Transformer-Schedule: 5% Linear Warmup -> Cosine auf 0.1x Peak',
          'def lr_lambda(step):',
          '    if step < warmup_steps: return (step + 1) / warmup_steps',
          '    prog = (step - warmup_steps) / max(1, total_steps - warmup_steps)',
          '    return 0.1 + 0.45 * (1.0 + math.cos(math.pi * prog))',
          'sched = torch.optim.lr_scheduler.LambdaLR(opt, lr_lambda)',
        ],
        challenge: {
          prompt:
            'Staff Transformer-Schedule: Erreiche bei Steilem Transformer-Start Status = COSINE OPTIMAL (Final Loss <= 0.085, STABLE, Warmup AN)!',
          successFeedback: 'Lehrbuch-LLM-Schedule! Linear Warmup + Cosine Annealing erreichten das Minimum stabil.',
          hintFeedback: 'Behalte Steiler Transformer-Start; aktiviere Warmup, wähle Cosine Annealing und η ≈ 0.16–0.20.',
        },
      },
    },
  },
  'momentum-rmsprop-adam': {
    title: 'Momentum, RMSProp & AdamW',
    summary:
      'Schicke Vanilla SGD, Momentum, gekoppeltes Adam und entkoppeltes AdamW durch eine 3D 100:1-Schlucht und sieh, warum √v̂ₜ + AdamW dominieren.',
    params: {
      optimizer: {
        label: 'Optimierer',
        options: { 0: 'Vanilla SGD', 1: 'SGD + Momentum', 2: 'Adam (Gekoppeltes L2)', 3: 'AdamW (Entkoppeltes WD)' },
      },
      beta1: { label: 'Momentum β₁' },
      weightDecay: { label: 'Weight Decay λ' },
      ravineOn: {
        label: 'Krümmungsgeometrie',
        options: { 0: 'Isotrope Schale (1:1)', 1: 'Anisotrope Schlucht (100:1)' },
      },
    },
    architecture: {
      title: 'AdamW Adaptives 1./2. Moment & Entkoppelter Weight-Decay',
      nodes: {
        grad: { label: 'Mini-Batch-Grad gₜ', role: 'Berechnet anisotrope Parametergradienten' },
        mom: { label: '1. Moment m̂ₜ', role: 'EMA β₁ dämpft Schlucht-Zickzack' },
        adapt: { label: '2. Moment √v̂ₜ', role: 'Normiert Krümmung pro Parameterachse' },
        decay: { label: 'Entkoppeltes WD λθ', role: 'Wendet L2 unabhängig von √v̂ₜ an' },
        eval: { label: 'Generalisierungs-Gate', role: 'Schnelle Konvergenz & enger Val-Gap' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Momentum glättet Zickzack via EMA (mₜ); RMSProp/Adam normiert jede Achse durch √vₜ; AdamW entkoppelt Weight Decay von der adaptiven Skalierung.',
        codeLines: [
          '# Standard-LLM-Optimierer: PyTorch AdamW',
          'opt = torch.optim.AdamW(',
          '    model.parameters(), lr=3e-4,',
          '    betas=(0.9, 0.95), eps=1e-8,',
          '    weight_decay=0.04,  # entkoppelt von √v̂!',
          ')',
        ],
        challenge: {
          prompt:
            'Warum generalisiert AdamW (Decoupled Weight Decay) zuverlässiger als klassisches Adam mit L2-Strafe im Loss?',
          choices: {
            decouple: 'Im klassischen Adam wird λw durch adaptives √v̂ₜ geteilt und schrumpft bei großen Gradienten; AdamW dämpft Gewichte direkt',
            nomom: 'AdamW entfernt das erste Moment β₁ vollständig',
            exact: 'AdamW berechnet in jedem Schritt die exakte inverse Hesse-Matrix',
          },
          successFeedback: 'Genau! Entkoppelter Weight Decay schrumpft alle Gewichte gleichmäßig unabhängig von der Gradientenskala.',
          hintFeedback: 'Wechsle zwischen Adam (Gekoppeltes L2) und AdamW (Entkoppeltes WD) und prüfe Gen Gap!',
        },
      },
      intermediate: {
        summary:
          'In einer 100:1-Schlucht pendelt Vanilla SGD 460 Schritte lang! Momentum oder adaptives √v̂ₜ drücken die Konvergenz unter 85 Schritte.',
        codeLines: [
          '# 100:1-Schlucht mit Momentum oder AdamW bezwingen',
          'opt = torch.optim.SGD(model.parameters(), lr=0.05, momentum=0.90, weight_decay=0.04)',
          '# Oder adaptive Achsenskalierung per AdamW:',
          'opt_adamw = torch.optim.AdamW(model.parameters(), lr=3e-4, betas=(0.9, 0.999), weight_decay=0.04)',
          'loss.backward(); opt_adamw.step(); opt_adamw.zero_grad()',
          '# Schritte sinken von 460 (SGD) -> ~44 (AdamW)!',
        ],
        challenge: {
          prompt:
            'Schlucht-Zickzack brechen: Vanilla SGD braucht 460 Schritte! Erreiche Steps <= 85 und Val Loss <= 0.14.',
          successFeedback: 'Zickzack gebrochen! Momentum / adaptive Skalierung gleiten direkt ins Tal.',
          hintFeedback: 'Behalte 100:1-Schlucht; wechsle zu SGD + Momentum oder AdamW und erhöhe β₁ >= 0.85.',
        },
      },
      advanced: {
        summary:
          'Gekoppeltes Adam konvergiert schnell, hinterlässt aber einen 0.056 Gen-Gap. Nutze AdamW mit β₁ >= 0.85 und λ ∈ [0.02, 0.08] für Bestwerte.',
        codeLines: [
          '# Staff-LLM-Rezept: AdamW mit Weight-Decay-Parametergruppen',
          'decay_params = [p for n, p in model.named_parameters() if p.ndim >= 2]',
          'nodecay_params = [p for n, p in model.named_parameters() if p.ndim < 2]',
          'opt = torch.optim.AdamW([',
          '    {"params": decay_params, "weight_decay": 0.04},',
          '    {"params": nodecay_params, "weight_decay": 0.0}], lr=3e-4, betas=(0.9, 0.95))',
        ],
        challenge: {
          prompt:
            'Staff AdamW-Meisterschaft: Korrigiere gekoppeltes Adam in der 100:1-Schlucht auf ADAMW OPTIMAL (Steps <= 55, Gen Gap <= 0.025)!',
          successFeedback: 'Optimales AdamW! Adaptives √v̂ₜ + entkoppeltes WD schafften ~44 Schritte bei 0.018 Gen Gap.',
          hintFeedback: 'Behalte 100:1-Schlucht; wähle AdamW, setze β₁ >= 0.85 und Weight Decay λ = 0.04.',
        },
      },
    },
  },
  'loss-landscapes-conditioning': {
    title: 'Verlustlandschaften & Konditionierung',
    summary:
      'Navigiere ein nicht-konvexes 3D-Terrain aus Klippen, Sattelpunkten sowie scharfen vs. flachen Minima mit Gradient Clipping und LayerNorm.',
    params: {
      gradClipOn: {
        label: 'Gradient Clipping',
        options: { 0: 'Aus (Klippen-Risiko!)', 1: 'clip_grad_norm_(1.0)' },
      },
      precondOn: {
        label: 'Norm / Konditionierung',
        options: { 0: 'Unnormalisiert (κ = 2400)', 1: 'LayerNorm / Residual (κ = 14)' },
      },
      batchSize: { label: 'Mini-Batch-Größe' },
      steepCliff: {
        label: 'Klippen-Gefahr',
        options: { 0: 'Sanftes Terrain', 1: 'Steile nicht-konvexe Klippe' },
      },
    },
    architecture: {
      title: 'Konditionierte Verlustlandschaft, Global Norm Clipping & Flache Minima',
      nodes: {
        hessian: { label: 'Hesse-Spektrum', role: 'Senkt κ = λ_max / λ_min via Norm' },
        saddle: { label: 'Stochastischer Batch', role: 'Rauschen verlässt Sattel & enge Fallen' },
        clip: { label: 'Global Norm Clip', role: 'Deckelt ‖g‖ <= 1.0 an steilen Klippen' },
        basin: { label: 'Flaches Minimum', role: 'Geringe Krümmung schützt vor Test-Shift' },
        eval: { label: 'Test-Generalisierer', role: 'Stabil niedriger Test-Loss' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Tiefe Verlustlandschaften bergen Sattelpunkte, steile Klippen und scharfe vs. flache Täler. Clipping stoppt Explosionen, stochastisches Rauschen findet flache Becken.',
        codeLines: [
          '# Standard-Stabilität im Deep Learning: Global Gradient Clipping',
          'loss = criterion(model(x), y)',
          'loss.backward()',
          'grad_norm = torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)',
          'optimizer.step()  # Sicher selbst an steilen Verlustklippen!',
          'optimizer.zero_grad(set_to_none=True)',
        ],
        challenge: {
          prompt:
            'Warum generalisieren BREITE, FLACHE Minima auf ungesehenen Testdaten viel besser als gleich tiefe, SCHARFE Minima?',
          choices: {
            shift: 'Ein kleiner Versatz zwischen Train- und Test-Landschaft lässt den Verlust im engen Canyon explodieren, im flachen Becken kaum',
            lower: 'Scharfe Minima haben stets einen höheren Trainingsverlust als flache Minima',
            memory: 'Flache Minima verbrauchen halb so viel GPU-VRAM in der Inferenz',
          },
          successFeedback: 'Genau! Flachheit verleiht geometrische Robustheit gegen Verteilungs-Shifts im Testset.',
          hintFeedback: 'Vergleiche Batch-Größe 64 (FLAT MINIMUM) vs. 512 (SHARP TRAP) und sieh Test Loss!',
        },
      },
      intermediate: {
        summary:
          'An einer steilen Klippe ohne clip_grad_norm_(1.0) springt ‖g‖ über 28 und katapultiert Gewichte nach NaN. Aktiviere Global Norm Clipping.',
        codeLines: [
          '# Gesamten Gradientenvektor skalieren sobald ‖g‖ > max_norm',
          'total_norm = torch.nn.utils.clip_grad_norm_(',
          '    model.parameters(), max_norm=1.0, norm_type=2.0',
          ')',
          'if total_norm > 5.0: log_warning("Klippen-Spike gekappt!", total_norm)',
          'optimizer.step()',
        ],
        challenge: {
          prompt:
            'Verlustklippe überleben: Ungekappte Gradienten explodierten (28.0)! Erreiche ‖g‖ <= 1.0 und Test Loss <= 0.12.',
          successFeedback: 'Klippe gezähmt! Global Clipping erhielt die Abstiegsrichtung ohne NaN-Katapult.',
          hintFeedback: 'Behalte Steile Klippe AN und aktiviere clip_grad_norm_(1.0).',
        },
      },
      advanced: {
        summary:
          'Volle Trainingsstabilität vereint LayerNorm (κ = 14), Global Norm Clipping (‖g‖ <= 1.0) und stochastische Batches (<= 128) für flache Minima.',
        codeLines: [
          '# Kompletter Geometrie-Stack: Norm + Clip + Flat-Basin-Batch',
          'model = PreNormResidualNet(d_model=512)  # glättet Hesse κ -> 14',
          'loader = DataLoader(ds, batch_size=64, shuffle=True)  # flaches Tal',
          'for x, y in loader:',
          '    loss = loss_fn(model(x), y); loss.backward()',
          '    clip_grad_norm_(model.parameters(), 1.0); opt.step(); opt.zero_grad()',
        ],
        challenge: {
          prompt:
            'Staff Landschafts-Navigation: Entkomme κ=2400 + Sharp Trap + Explosion zu FLAT & STABLE (FLAT MINIMUM, Test Loss <= 0.12)!',
          successFeedback: 'Meisterhafte Navigation! Preconditioning + Clipping + stochastischer Batch trafen das flache Minimum.',
          hintFeedback: 'Behalte Steile Klippe; aktiviere Clipping, LayerNorm und senke Mini-Batch-Größe <= 128.',
        },
      },
    },
  },
  'roc-pr-threshold-tradeoffs': {
    title: 'ROC / PR-Kurven & Schwellenwerte',
    summary:
      'Stelle 3D ROC- vs. Precision-Recall-Kurven bei 1% seltenen Ereignissen gegenüber, entlarve die ROC-Illusion und minimiere asymmetrische Kosten.',
    params: {
      classWeightOn: {
        label: 'Minderheits-Ziel',
        options: { 0: 'Ungewichtet (Schwache PR)', 1: 'Kostengewichtet / PR-Optimiert' },
      },
      threshold: { label: 'Entscheidungsschwelle τ' },
      posRatePct: { label: 'Positiv-Basisrate %' },
      fnCostMult: { label: 'Kosten verpasster Betrug (×FP)' },
    },
    architecture: {
      title: 'Unbalancierte Ranking-Evaluation (PR-AUC) & Kostensensitiver Arbeitspunkt',
      nodes: {
        prior: { label: '1% Seltene Klasse', role: '99:1 Negativ-Übergewicht dominiert FPR' },
        curves: { label: 'ROC vs. PR-Kurven', role: 'PR-AUC blendet True Negatives ehrlich aus' },
        thresh: { label: 'Schwellenregler τ', role: 'Wählt genauen Precision/Recall-Punkt' },
        cost: { label: 'Kostenmatrix-Engine', role: 'Minimiert FP·c_FP + FN·c_FN direkt' },
        eval: { label: 'Business-Entscheid', role: 'Liefert kostenoptimale Alarm-Policy' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Bei 1% Betrugsrate täuscht ROC-AUC wegen 99% True Negatives hohe Güte vor. Prüfe stets PR-AUC und wähle τ anhand der Geschäftskosten.',
        codeLines: [
          '# Seltene Ereignisse per PR-AUC + Kostenmatrix bewerten',
          'from sklearn.metrics import average_precision_score, precision_recall_curve',
          'pr_auc = average_precision_score(y_val, probs)',
          'prec, rec, thresh = precision_recall_curve(y_val, probs)',
          'best_tau = min(thresh, key=lambda t: expected_cost(y_val, probs >= t, fn_mult=10))',
          'print(f"PR-AUC={pr_auc:.2f}, Kosten-tau={best_tau:.2f}")',
        ],
        challenge: {
          prompt:
            'Bei 1% Betrug zeigt ein Modell ROC-AUC = 0.93, löst aber 9 Fehlalarme pro echtem Betrug aus. Warum schönte ROC-AUC das Ergebnis?',
          choices: {
            tn_dom: 'Da 99% negativ sind, erzeugt schon 1% FPR massenhaft Fehlalarme bei kaum sichtbarer ROC-Änderung — PR-Kurven lassen True Negatives weg',
            bug: 'ROC-AUC ist unter 5% Basisrate mathematisch nicht berechenbar',
            thresh: 'ROC-AUC misst nur die Genauigkeit exakt bei Schwelle 0.50',
          },
          successFeedback: 'Genau! Bei seltenen positiven Klassen zeigt PR-AUC die ungeschminkte Wahrheit.',
          hintFeedback: 'Vergleiche ROC / PR bei Ungewichtet & 1% Basisrate: ROC = 0.93 vs. PR = 0.46!',
        },
      },
      intermediate: {
        summary:
          'Bei τ = 0.80 entgeht fast jeder Betrug. Aktiviere kostengewichtetes Training und senke τ für hohen Recall bei niedrigen Gesamtkosten.',
        codeLines: [
          '# Kostengewichtetes Modell trainieren & Schwelle für Min-Verlust suchen',
          'clf = LogisticRegression(class_weight={0: 1, 1: 10}).fit(X_tr, y_tr)',
          'probs = clf.predict_proba(X_val)[:, 1]',
          'costs = [fp_cost(probs >= t) + 10 * fn_cost(probs >= t) for t in grid]',
          'tau_opt = grid[int(np.argmin(costs))]',
          'print("Optimaler Arbeitspunkt:", tau_opt)',
        ],
        challenge: {
          prompt:
            'Betrugsverluste stoppen: Bei 1% Rate & 10× FN-Kosten verpasst τ = 0.80 fast alles! Erreiche PR-AUC >= 0.78, Recall >= 85% und Biz Cost <= $42k.',
          successFeedback: 'Arbeitspunkt getroffen! Kostengewichtung + gesenktes τ kappten den Verlust massiv.',
          hintFeedback: 'Behalte 1% Rate & 10× Kosten; wähle Kostengewichtet und senke τ auf 0.25–0.40.',
        },
      },
      advanced: {
        summary:
          'Kostet ein verpasster Betrug 18× mehr als eine Prüfung, sinkt die Bayes-optimale Schwelle noch weiter — hohe PR-AUC plus tiefer Recall-Schutz.',
        codeLines: [
          '# Bayes-optimale Regel: Alarm ab P(fraud|x) >= c_FP / (c_FP + c_FN)',
          'c_fp, c_fn = 15.0, 15.0 * 18.0',
          'bayes_tau = c_fp / (c_fp + c_fn)  # liegt weit unter 0.50!',
          'flags = (calibrated_probs >= bayes_tau).astype(int)',
          'print("Recall:", recall_score(y_val, flags), "PR-AUC:", average_precision_score(y_val, calibrated_probs))',
          '# Mit Wahrscheinlichkeits-Kalibrierung wird Bayes-τ exakt!',
        ],
        challenge: {
          prompt:
            'Staff Betrugs-Arbeitspunkt: Bei 1% Rate & >= 18× FN-Kosten erreiche COST OPTIMAL (PR-AUC >= 0.78, Recall >= 88%, Cost <= $42k)!',
          successFeedback: 'Bayes-optimale Policy! Hohe PR-AUC + kostensensitive Schwelle fingen >= 88% zu minimalen Kosten.',
          hintFeedback: 'Behalte 1% Rate & >= 18× Kosten; aktiviere Kostengewichtet und stelle τ auf 0.20–0.35.',
        },
      },
    },
  },
  'calibration-brier-ece': {
    title: 'Wahrscheinlichkeits-Kalibrierung & ECE',
    summary:
      'Bringe ein 3D-Zuverlässigkeitsdiagramm zurück auf die 45°-Diagonale, drücke ECE & Brier Score und vergleiche Temperature Scaling mit Isotonic.',
    params: {
      calMethod: {
        label: 'Kalibrierungsmethode',
        options: { 0: 'Unkalibriert (Rohes Softmax)', 1: 'Temperature Scaling (z/T)', 2: 'Isotonic Regression' },
      },
      temperatureT: { label: 'Temperatur T' },
      calibSamples: { label: 'Kalibrierungs-Holdout N' },
      overconfident: {
        label: 'Modell-Schärfe',
        options: { 0: 'Gut kalibriert', 1: 'Überkonfidentes Deep Net' },
      },
    },
    architecture: {
      title: 'Post-Hoc Temperature Scaling, Reliability Diagram & Brier-Kalibrierung',
      nodes: {
        logits: { label: 'Rohe Deep-Logits', role: 'Überkonfidente unkalibrierte Softmax-Werte' },
        bins: { label: 'Reliability-Bins', role: 'Vergleicht Konfidenz gegen Trefferquote' },
        calibrator: { label: 'Temp-Scaler (z/T)', role: 'Ein Skalar T erhält Top-1 Rangfolge' },
        brier: { label: 'ECE & Brier-Meter', role: 'Proper Scoring Rule Verifikation' },
        eval: { label: 'Kalibrierte Probs', role: 'Verlässliche Risiken für Bayes-τ' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Kalibriert heißt: 80%-Vorhersagen treffen zu 80% zu. Deep Nets sind oft überkonfident; Post-Hoc Temperature Scaling σ(z/T) korrigiert das sauber.',
        codeLines: [
          '# Einzelnen Temperatur-Skalar T auf Val-NLL fitten (PyTorch)',
          'T = torch.nn.Parameter(torch.ones(1) * 1.5)',
          'opt = torch.optim.LBFGS([T], lr=0.05, max_iter=50)',
          'def closure(): opt.zero_grad(); loss = F.cross_entropy(logits / T, y); loss.backward(); return loss',
          'opt.step(closure)',
          'cal_probs = torch.softmax(test_logits / T.detach(), dim=-1)  # Argmax unverändert!',
        ],
        challenge: {
          prompt:
            'Welche einzigartige Eigenschaft macht Temperature Scaling (logits / T) zum Standard für moderne Deep Nets und LLMs?',
          choices: {
            rank: 'Division durch Skalar T > 0 ist streng monoton — sie glättet Überkonfidenz und erhält 100% der Top-1 Argmax-Vorhersagen',
            retrain: 'Temperature Scaling trainiert sämtliche Netzgewichte neu',
            binary: 'Temperature Scaling funktioniert nur für Entscheidungsbäume',
          },
          successFeedback: 'Genau! 1 Skalarparameter T überanpasst kaum und verändert niemals die Top-1 Genauigkeit.',
          hintFeedback: 'Wähle Temperature Scaling und prüfe Top-1 Kept = 100%!',
        },
      },
      intermediate: {
        summary:
          'Ein überkonfidentes Netz liegt weit unter der 45°-Diagonale (ECE 14.8%, Brier 0.22). Temperature Scaling mit T ≈ 2.0 rückt alle Balken gerade.',
        codeLines: [
          '# ECE & Brier Score vor und nach Kalibrierung vergleichen',
          'from sklearn.metrics import brier_score_loss',
          'raw_brier = brier_score_loss(y_val, raw_probs)',
          'cal_probs = sigmoid(val_logits / best_T)',
          'cal_brier = brier_score_loss(y_val, cal_probs)',
          'print(f"Brier verbessert: {raw_brier:.3f} -> {cal_brier:.3f}")',
        ],
        challenge: {
          prompt:
            'Überkonfidenz heilen: Rohes Softmax hat ECE 14.8% & Brier 0.221! Erreiche CALIBRATED mit ECE <= 2.5% und Brier <= 0.12.',
          successFeedback: 'Gestochen scharf kalibriert! Temperature Scaling zog alle Balken auf die 45°-Linie.',
          hintFeedback: 'Wähle Temperature Scaling (z/T) und stelle Temperatur T auf 1.8–2.2 ein.',
        },
      },
      advanced: {
        summary:
          'Auf nur 100 Holdout-Zeilen überanpasst Isotonic Regression (ECE 8.4%) und schadet Top-1! 1-Parameter Temperature Scaling bleibt felsenfest.',
        codeLines: [
          '# Kleines Holdout N=100: Temperature Scaling schlägt Isotonic!',
          'assert len(y_cal) < 300, "Isotonic überanpasst kleine Holdouts!"',
          'best_T = minimize_scalar(lambda t: nll(val_logits / t, y_cal), bounds=(0.5, 5.0)).x',
          'cal_probs = sigmoid(test_logits / best_T)',
          'assert (cal_probs.argmax(-1) == raw_logits.argmax(-1)).all()',
          'print(f"1-Param T={best_T:.2f} -> ECE < 2% selbst bei N=100!")',
        ],
        challenge: {
          prompt:
            'Staff Klein-Holdout: Bei N = 100 überanpasst Isotonic (ISO OVERFIT!)! Erreiche CALIBRATED mit ECE <= 2.0% und Top-1 Kept = 100%!',
          successFeedback: 'Klein-Sample-Kalibrierung gemeistert! 1-Parameter Temperature Scaling erreichte <= 2% ECE auf 100 Zeilen.',
          hintFeedback: 'Behalte Holdout N = 100; wähle Temperature Scaling (z/T) mit Temperatur T = 2.0.',
        },
      },
    },
  },
  'cross-validation-leakage': {
    title: 'Cross-Validation & Data Leakage',
    summary:
      'Vergleiche kausale 3D TimeSeriesSplit-Folds mit undichtem Random K-Fold, kapsele Scaler in Pipelines und stoppe Ziel-Leaks vor dem Prod-Schock.',
    params: {
      splitStrategy: {
        label: 'CV-Split-Strategie',
        options: { 0: 'Random K-Fold (Leckt!)', 1: 'Stratified K-Fold', 2: 'TimeSeriesSplit / GroupKFold' },
      },
      scalerInPipe: {
        label: 'Preprocessing-Scope',
        options: { 0: 'Auf Volldaten fitten (Leak!)', 1: 'Innerhalb CV-Pipeline (Sauber)' },
      },
      cleanFeatures: {
        label: 'Point-in-Time Features',
        options: { 0: 'Enthält Ziel-Leak-Spalte!', 1: 'Strikt PIT-Features' },
      },
      temporalGrouped: {
        label: 'Datenstruktur',
        options: { 0: 'IID Tabular', 1: 'Zeitreihe + Nutzergruppen' },
      },
    },
    architecture: {
      title: 'Leckfreie TimeSeriesSplit / GroupKFold & Pipeline-Validierung',
      nodes: {
        splitter: { label: 'TimeSeries / Group CV', role: 'Verhindert Zukunfts- & Nutzer-Leaks' },
        pipeline: { label: 'Fold-Pipeline', role: 'Fittet Scaler & Encoder strikt pro Fold' },
        pit: { label: 'PIT-Feature-Wächter', role: 'Sperrt Post-Outcome-Zielspalten' },
        prod: { label: 'Prod-Paritätscheck', role: 'Hält |CV − Prod| Schock-Lücke <= 1.5%' },
        eval: { label: 'Vertrauens-Gate', role: 'Verlässliche Modellauswahl & Release' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Cross-Validation spiegelt Produktion nur dann wider, wenn Validierungs-Folds strikt zukünftige ungesehene Daten simulieren — ohne globale Scaler oder Ziel-Leaks.',
        codeLines: [
          '# Leckfreies TimeSeriesSplit + Pipeline-gekapseltes Preprocessing',
          'from sklearn.model_selection import TimeSeriesSplit, cross_val_score',
          'pipe = make_pipeline(SimpleImputer(), StandardScaler(), LogisticRegression())',
          'tscv = TimeSeriesSplit(n_splits=5)',
          'scores = cross_val_score(pipe, X_sorted, y_sorted, cv=tscv, scoring="roc_auc")',
          'print("Ehrliche Temporal CV AUC:", round(scores.mean(), 3))',
        ],
        challenge: {
          prompt:
            'Warum erzeugt StandardScaler().fit_transform(X) auf dem gesamten Datensatz VOR cross_val_score() Data Leakage?',
          choices: {
            stats: 'Mittelwert und Standardabweichung des Validierungs-Folds fließen ins Training ein und blähen CV-Metriken künstlich auf',
            rows: 'StandardScaler löscht doppelte Zeilen aus dem Testset',
            labels: 'StandardScaler verändert den Zielvektor y',
          },
          successFeedback: 'Genau! Kapsele Scaler, Imputer und Encoder immer in einer sklearn-Pipeline pro Fold.',
          hintFeedback: 'Schalte Preprocessing-Scope um und beobachte die Shock Gap!',
        },
      },
      intermediate: {
        summary:
          'Random K-Fold + globaler Scaler auf Zeitreihen erzeugen 16%+ Deployment-Schock. Wechsle auf TimeSeriesSplit und Pipeline-Scoping.',
        codeLines: [
          '# Jede zustandsbehaftete Transformation in Pipeline + Group/Time CV',
          'from sklearn.model_selection import GroupKFold',
          'pipe = Pipeline([("scale", StandardScaler()), ("clf", HistGradientBoostingClassifier())])',
          'cv = GroupKFold(n_splits=5)  # 0 Nutzer-Überlappung zwischen Train & Val!',
          'auc = cross_val_score(pipe, X, y, groups=user_ids, cv=cv, scoring="roc_auc")',
          'print("Leckfreie Group AUC:", round(auc.mean(), 3))',
        ],
        challenge: {
          prompt:
            'Deployment-Schock schließen: Random K-Fold + Volldaten-Scaler verursachten 16% Absturz! Erreiche Leaks = 0 und Shock Gap <= 1.5%.',
          successFeedback: 'Ehrliche Evaluation wiederhergestellt! CV liegt nun unter 1% an Live-Prod.',
          hintFeedback: 'Behalte Zeitreihe + Nutzergruppen; wähle TimeSeriesSplit / GroupKFold und Innerhalb CV-Pipeline.',
        },
      },
      advanced: {
        summary:
          'Der Dreifach-Leak (Random K-Fold + globaler Scaler + Post-Outcome-Spalte) täuscht 99.4% CV vor und stürzt auf 62.9% Prod ab! Schließe alle 3 Lecks.',
        codeLines: [
          '# Staff Leakage-Audit: Temporal Split + Pipeline + PIT-Vertrag',
          'assert all(col.available_at <= event_ts for col in feature_cols), "Ziel-Leak!"',
          'tscv = TimeSeriesSplit(n_splits=5, gap=24)  # 24h Embargo-Lücke!',
          'pipe = make_pipeline(StandardScaler(), lgb.LGBMClassifier())',
          'cv_auc = cross_val_score(pipe, X_pit, y, cv=tscv, scoring="roc_auc").mean()',
          'print("Produktionstreue CV AUC:", round(cv_auc, 3))',
        ],
        challenge: {
          prompt:
            'Staff Dreifach-Leak Forensik: 99.4% CV stürzten auf 62.9% Prod (36.5% Schock)! Erreiche LEAK-FREE, Prod AUC >= 86% und Shock Gap <= 1.5%!',
          successFeedback: 'Forensisches Audit abgeschlossen! Alle 3 Lecks beseitigt — echte Prod AUC stieg auf 87.4%!',
          hintFeedback: 'Behalte Zeitreihe + Gruppen; aktiviere TimeSeriesSplit, Innerhalb CV-Pipeline und Strikt PIT-Features.',
        },
      },
    },
  },
};
