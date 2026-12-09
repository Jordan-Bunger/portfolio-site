export default {
  'gradient-descent-schedules': {
    title: 'Descente de Gradient & Plannings LR',
    summary:
      'Suivez une trajectoire 3D descendre (ou exploser) autour de la borne η < 2/L, avec Linear Warmup et Cosine Annealing vers le minimum.',
    params: {
      scheduleType: {
        label: 'Planning LR',
        options: { 0: 'LR Constante', 1: 'Décroissance par Paliers', 2: 'Cosine Annealing' },
      },
      warmupOn: {
        label: 'Warmup Linéaire',
        options: { 0: 'Désactivé (Pic direct)', 1: 'Activé (Rampe douce)' },
      },
      lr: { label: 'Taux d’Apprentissage Pic η' },
      sharpInit: {
        label: 'Courbure Initiale',
        options: { 0: 'Départ Doux (L = 4.8)', 1: 'Départ Raide Transformer' },
      },
    },
    architecture: {
      title: 'Boucle d’Optimisation Warmup Linéaire + Cosine Annealing',
      nodes: {
        warmup: { label: 'Warmup Linéaire', role: 'Protège les gradients raides initiaux' },
        step: { label: 'Borne Stabilité 2/L', role: 'Garde η dans la zone de convergence' },
        scheduler: { label: 'Cosine Scheduler', role: 'Décroît η doucement vers η_min' },
        basin: { label: 'Fond de Vallée', role: 'Amortit le bruit SGD au minimum' },
        eval: { label: 'Garde Perte Finale', role: 'Vérifie un minimum stable bas' },
      },
    },
    tiers: {
      basic: {
        summary:
          'La descente de gradient ne converge que pour η < 2/L. Warmup Linéaire + Cosine Annealing descend vite au début et se stabilise finement à la fin.',
        codeLines: [
          '# Planning PyTorch : Warmup Linéaire + Cosine Annealing',
          'warmup = LinearLR(opt, start_factor=0.1, total_iters=warmup_steps)',
          'cosine = CosineAnnealingLR(opt, T_max=total_steps - warmup_steps, eta_min=1e-5)',
          'sched = SequentialLR(opt, [warmup, cosine], milestones=[warmup_steps])',
          'for batch in loader:',
          '    loss.backward(); opt.step(); sched.step(); opt.zero_grad()',
        ],
        challenge: {
          prompt:
            'Sur un bol quadratique de courbure L, que se passe-t-il si le taux constant η dépasse strictement 2 / L ?',
          choices: {
            diverge: 'Chaque pas rebondit plus haut sur la paroi opposée avec une amplitude croissante jusqu’à exploser en NaN',
            faster: 'La descente atteint le minimum global en un seul pas',
            freeze: 'Les gradients s’annulent aussitôt et les poids restent figés',
          },
          successFeedback: 'Exact ! Au-delà de 2/L, |1 − ηL| > 1 amplifie l’erreur exponentiellement.',
          hintFeedback: 'Montez le Taux Pic η au-dessus de 0.44 et observez Stability passer à DIVERGED! (NaN).',
        },
      },
      intermediate: {
        summary:
          'Un taux constant de 0.64 franchit 2/L et diverge en NaN. Ramenez η dans 0.12–0.24 et activez Cosine Annealing.',
        codeLines: [
          '# Remplacer LR constante instable par pic sûr + Cosine',
          'opt = torch.optim.SGD(model.parameters(), lr=0.16)',
          'sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=100)',
          'for step in range(100):',
          '    opt.zero_grad(); loss = criterion(model(x), y)',
          '    loss.backward(); opt.step(); sched.step()',
        ],
        challenge: {
          prompt:
            'Stoppez l’explosion NaN : η = 0.64 a dépassé 2/L ! Stabilisez pour obtenir STABLE et Final Loss <= 0.11.',
          successFeedback: 'Convergence fluide ! Rester sous 2/L avec décroissance a réduit Final Loss sous 0.11.',
          hintFeedback: 'Abaissez η vers 0.12–0.24 et choisissez Cosine Annealing.',
        },
      },
      advanced: {
        summary:
          'Les Transformers démarrent dans des zones raides où la LR pic explose. Le Warmup Linéaire protège le début pour que Cosine atteigne le bassin.',
        codeLines: [
          '# Planning Transformer : 5% Warmup Linéaire -> Cosine à 0.1x pic',
          'def lr_lambda(step):',
          '    if step < warmup_steps: return (step + 1) / warmup_steps',
          '    prog = (step - warmup_steps) / max(1, total_steps - warmup_steps)',
          '    return 0.1 + 0.45 * (1.0 + math.cos(math.pi * prog))',
          'sched = torch.optim.lr_scheduler.LambdaLR(opt, lr_lambda)',
        ],
        challenge: {
          prompt:
            'Planning Transformer Staff : Sous Départ Raide atteignez COSINE OPTIMAL (Final Loss <= 0.085, STABLE, Warmup ON) !',
          successFeedback: 'Planning LLM modèle ! Warmup Linéaire + Cosine Annealing ont stabilisé le départ raide.',
          hintFeedback: 'Gardez Départ Raide ; activez Warmup, choisissez Cosine Annealing et réglez η ≈ 0.16–0.20.',
        },
      },
    },
  },
  'momentum-rmsprop-adam': {
    title: 'Momentum, RMSProp & AdamW',
    summary:
      'Faites courir SGD, Momentum, Adam couplé et AdamW découplé dans un ravin 3D 100:1 pour voir pourquoi √v̂ₜ et le découplage règnent.',
    params: {
      optimizer: {
        label: 'Optimiseur',
        options: { 0: 'SGD Simple', 1: 'SGD + Momentum', 2: 'Adam (L2 Couplé)', 3: 'AdamW (WD Découplé)' },
      },
      beta1: { label: 'Momentum β₁' },
      weightDecay: { label: 'Weight Decay λ' },
      ravineOn: {
        label: 'Géométrie de Courbure',
        options: { 0: 'Bol Isotrope (1:1)', 1: 'Ravin Anisotrope (100:1)' },
      },
    },
    architecture: {
      title: 'Boucle AdamW 1er/2e Moment Adaptatif & Weight Decay Découplé',
      nodes: {
        grad: { label: 'Gradient gₜ', role: 'Calcule les gradients anisotropes' },
        mom: { label: '1er Moment m̂ₜ', role: 'EMA β₁ amortit les zig-zags du ravin' },
        adapt: { label: '2e Moment √v̂ₜ', role: 'Normalise la courbure par paramètre' },
        decay: { label: 'WD Découplé λθ', role: 'Applique L2 hors du dénominateur √v̂ₜ' },
        eval: { label: 'Garde Généralisation', role: 'Convergence rapide et faible écart val' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Momentum annule les oscillations via EMA (mₜ) ; RMSProp/Adam normalise chaque axe par √vₜ ; AdamW découple le weight decay de l’échelle adaptative.',
        codeLines: [
          '# Optimiseur standard Deep Learning / LLM : PyTorch AdamW',
          'opt = torch.optim.AdamW(',
          '    model.parameters(), lr=3e-4,',
          '    betas=(0.9, 0.95), eps=1e-8,',
          '    weight_decay=0.04,  # découplé de √v̂!',
          ')',
        ],
        challenge: {
          prompt:
            'Pourquoi AdamW (Weight Decay Découplé) généralise-t-il mieux qu’Adam classique avec L2 dans la perte ?',
          choices: {
            decouple: 'Dans Adam classique λw est divisé par √v̂ₜ et sous-régularise les gros gradients ; AdamW décroît directement les poids',
            nomom: 'AdamW supprime totalement le momentum du premier ordre β₁',
            exact: 'AdamW inverse exactement la matrice Hessienne à chaque pas',
          },
          successFeedback: 'Exact ! Le découplage régularise tous les paramètres uniformément quelle que soit l’échelle du gradient.',
          hintFeedback: 'Alternez Adam (L2 Couplé) et AdamW (WD Découplé) et comparez Gen Gap.',
        },
      },
      intermediate: {
        summary:
          'Dans un ravin 100:1, SGD oscille 460 pas ! Momentum ou l’échelle adaptative √v̂ₜ ramènent la convergence sous 85 pas.',
        codeLines: [
          '# Sortir du ravin 100:1 avec Momentum ou AdamW',
          'opt = torch.optim.SGD(model.parameters(), lr=0.05, momentum=0.90, weight_decay=0.04)',
          '# Ou normalisation adaptative par axe avec AdamW :',
          'opt_adamw = torch.optim.AdamW(model.parameters(), lr=3e-4, betas=(0.9, 0.999), weight_decay=0.04)',
          'loss.backward(); opt_adamw.step(); opt_adamw.zero_grad()',
          '# Les pas chutent de 460 (SGD) -> ~44 (AdamW)!',
        ],
        challenge: {
          prompt:
            'Brisez le zig-zag : SGD met 460 pas dans le ravin 100:1 ! Atteignez Steps <= 85 et Val Loss <= 0.14.',
          successFeedback: 'Zig-zag brisé ! Momentum / échelle adaptative glissent droit dans la vallée.',
          hintFeedback: 'Gardez Ravin 100:1 ; passez à SGD + Momentum ou AdamW et β₁ >= 0.85.',
        },
      },
      advanced: {
        summary:
          'Adam couplé converge vite mais laisse un écart de 0.056. Passez à AdamW avec β₁ >= 0.85 et λ ∈ [0.02, 0.08] pour une généralisation optimale.',
        codeLines: [
          '# Recette Staff LLM : AdamW avec groupes de weight decay dédiés',
          'decay_params = [p for n, p in model.named_parameters() if p.ndim >= 2]',
          'nodecay_params = [p for n, p in model.named_parameters() if p.ndim < 2]',
          'opt = torch.optim.AdamW([',
          '    {"params": decay_params, "weight_decay": 0.04},',
          '    {"params": nodecay_params, "weight_decay": 0.0}], lr=3e-4, betas=(0.9, 0.95))',
        ],
        challenge: {
          prompt:
            'Maîtrise AdamW Staff : Corrigez Adam couplé dans le Ravin 100:1 vers ADAMW OPTIMAL (Steps <= 55, Gen Gap <= 0.025) !',
          successFeedback: 'AdamW optimal ! √v̂ₜ + WD découplé ont résolu le ravin en ~44 pas avec 0.018 Gen Gap.',
          hintFeedback: 'Gardez Ravin 100:1 ; choisissez AdamW, β₁ >= 0.85 et Weight Decay λ = 0.04.',
        },
      },
    },
  },
  'loss-landscapes-conditioning': {
    title: 'Paysages de Perte & Conditionnement',
    summary:
      'Naviguez un relief 3D non convexe entre falaises Hessiennes, points-selles et minima aigus vs. plats grâce au Gradient Clipping et LayerNorm.',
    params: {
      gradClipOn: {
        label: 'Gradient Clipping',
        options: { 0: 'Désactivé (Risque!)', 1: 'clip_grad_norm_(1.0)' },
      },
      precondOn: {
        label: 'Norm / Préconditionnement',
        options: { 0: 'Non normalisé (κ = 2400)', 1: 'LayerNorm / Résiduel (κ = 14)' },
      },
      batchSize: { label: 'Taille Mini-Batch' },
      steepCliff: {
        label: 'Falaise de Perte',
        options: { 0: 'Terrain Doux', 1: 'Falaise Non Convexe' },
      },
    },
    architecture: {
      title: 'Paysage Conditionné, Global Norm Clipping & Bassins Plats',
      nodes: {
        hessian: { label: 'Spectre Hessien', role: 'Réduit κ = λ_max / λ_min via Norm' },
        saddle: { label: 'Batch Stochastique', role: 'Le bruit échappe aux selles et fosses' },
        clip: { label: 'Global Norm Clip', role: 'Plafonne ‖g‖ <= 1.0 sur falaises' },
        basin: { label: 'Minimum Plat', role: 'Faible courbure résiste au shift test' },
        eval: { label: 'Généraliseur Test', role: 'Perte basse sous décalage de domaine' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Les paysages profonds mêlent points-selles, falaises et minima plus ou moins larges. Le clipping bloque les explosions ; le bruit trouve les bassins plats.',
        codeLines: [
          '# Stabilité standard Deep Learning : Global Gradient Norm Clipping',
          'loss = criterion(model(x), y)',
          'loss.backward()',
          'grad_norm = torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)',
          'optimizer.step()  # Sûr même le long de falaises raides!',
          'optimizer.zero_grad(set_to_none=True)',
        ],
        challenge: {
          prompt:
            'Pourquoi les minima LARGES ET PLATS généralisent-ils bien mieux en test que les minima ÉTROITS ET AIGUS de même profondeur ?',
          choices: {
            shift: 'Un léger décalage entre train et test fait exploser la perte dans un canyon aigu mais la change à peine dans un bassin plat',
            lower: 'Les minima aigus ont toujours une perte d’entraînement plus élevée',
            memory: 'Les minima plats consomment moitié moins de VRAM GPU',
          },
          successFeedback: 'Exact ! La platitude offre une robustesse géométrique face au décalage train→test.',
          hintFeedback: 'Comparez Batch 64 (FLAT MINIMUM) vs 512 (SHARP TRAP) et suivez Test Loss.',
        },
      },
      intermediate: {
        summary:
          'Frapper une falaise sans clip_grad_norm_(1.0) projette ‖g‖ au-delà de 28 et expédie les poids vers NaN. Activez le clipping global.',
        codeLines: [
          '# Redimensionner le vecteur gradient global dès que ‖g‖ > max_norm',
          'total_norm = torch.nn.utils.clip_grad_norm_(',
          '    model.parameters(), max_norm=1.0, norm_type=2.0',
          ')',
          'if total_norm > 5.0: log_warning("Pic de falaise écrêté!", total_norm)',
          'optimizer.step()',
        ],
        challenge: {
          prompt:
            'Survivez à la falaise : Les gradients ont explosé à 28.0 ! Atteignez ‖g‖ <= 1.0 et Test Loss <= 0.12.',
          successFeedback: 'Falaise domptée ! Le clipping global a conservé la direction sans basculer en NaN.',
          hintFeedback: 'Gardez Falaise active et activez clip_grad_norm_(1.0).',
        },
      },
      advanced: {
        summary:
          'La stabilité complète unit LayerNorm (κ = 14), clip_grad_norm_(1.0) et batches stochastiques (<= 128) pour atteindre un Minimum Plat.',
        codeLines: [
          '# Pile géométrique complète : Norm + Clip + Batch bassin plat',
          'model = PreNormResidualNet(d_model=512)  # lisse Hessien κ -> 14',
          'loader = DataLoader(ds, batch_size=64, shuffle=True)  # bruit plat',
          'for x, y in loader:',
          '    loss = loss_fn(model(x), y); loss.backward()',
          '    clip_grad_norm_(model.parameters(), 1.0); opt.step(); opt.zero_grad()',
        ],
        challenge: {
          prompt:
            'Maîtrise Staff : Échappez à κ=2400 + Sharp Trap + Explosion vers FLAT & STABLE (FLAT MINIMUM, Test Loss <= 0.12) !',
          successFeedback: 'Navigation magistrale ! Préconditionnement + Clipping + batch stochastique ont trouvé le bassin plat.',
          hintFeedback: 'Gardez Falaise ; activez Clipping, LayerNorm et abaissez Mini-Batch <= 128.',
        },
      },
    },
  },
  'roc-pr-threshold-tradeoffs': {
    title: 'Courbes ROC / PR & Seuils',
    summary:
      'Comparez les rubans 3D ROC et Précision–Rappel à 1% d’événements rares, dévoilez l’illusion ROC-AUC et ajustez τ au coût métier minimal.',
    params: {
      classWeightOn: {
        label: 'Objectif Minoritaire',
        options: { 0: 'Non pondéré (PR faible)', 1: 'Pondéré Coût / PR' },
      },
      threshold: { label: 'Seuil de Décision τ' },
      posRatePct: { label: 'Taux de Base Positif %' },
      fnCostMult: { label: 'Coût Fraude Manquée (×FP)' },
    },
    architecture: {
      title: 'Évaluation Déséquilibrée (PR-AUC) & Point de Fonctionnement par Coût',
      nodes: {
        prior: { label: 'Classe Rare 1%', role: 'Déséquilibre 99:1 domine le FPR' },
        curves: { label: 'Courbes ROC vs PR', role: 'PR-AUC exclut les Vrais Négatifs' },
        thresh: { label: 'Curseur Seuil τ', role: 'Choisit le couple Précision / Rappel' },
        cost: { label: 'Matrice de Coût', role: 'Minimise directement FP·c_FP + FN·c_FN' },
        eval: { label: 'Décision Métier', role: 'Déploie la politique d’alerte optimale' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Sous 1% de fraude, ROC-AUC paraît flatteur car 99% de négatifs masquent les fausses alertes. Évaluez par PR-AUC et choisissez τ selon les coûts.',
        codeLines: [
          '# Évaluer les événements rares via PR-AUC + matrice de coût',
          'from sklearn.metrics import average_precision_score, precision_recall_curve',
          'pr_auc = average_precision_score(y_val, probs)',
          'prec, rec, thresh = precision_recall_curve(y_val, probs)',
          'best_tau = min(thresh, key=lambda t: expected_cost(y_val, probs >= t, fn_mult=10))',
          'print(f"PR-AUC={pr_auc:.2f}, tau optimal={best_tau:.2f}")',
        ],
        challenge: {
          prompt:
            'Avec 1% de fraude, un modèle affiche ROC-AUC = 0.93 mais déclenche 9 fausses alertes pour 1 fraude réelle. Pourquoi ROC-AUC est-il si flatteur ?',
          choices: {
            tn_dom: 'Comme 99% des cas sont négatifs, 1% de FPR inonde les alertes sans presque bouger ROC ; la courbe PR ignore les Vrais Négatifs',
            bug: 'ROC-AUC est impossible à calculer sous 5% de positifs',
            thresh: 'ROC-AUC ne mesure la précision qu’au seuil fixe 0.50',
          },
          successFeedback: 'Exact ! Sur classes rares, PR-AUC révèle la vraie précision que ROC-AUC dissimule.',
          hintFeedback: 'Comparez ROC / PR en Non pondéré à 1% : ROC = 0.93 contre PR = 0.46.',
        },
      },
      intermediate: {
        summary:
          'Un seuil élevé (τ = 0.80) manque presque toute fraude. Activez l’entraînement pondéré et baissez τ pour réduire le coût total.',
        codeLines: [
          '# Entraîner un modèle pondéré et balayer τ pour coût minimal',
          'clf = LogisticRegression(class_weight={0: 1, 1: 10}).fit(X_tr, y_tr)',
          'probs = clf.predict_proba(X_val)[:, 1]',
          'costs = [fp_cost(probs >= t) + 10 * fn_cost(probs >= t) for t in grid]',
          'tau_opt = grid[int(np.argmin(costs))]',
          'print("Seuil opérationnel optimal:", tau_opt)',
        ],
        challenge: {
          prompt:
            'Coupez les pertes fraude : À 1% et coût 10× FN, τ = 0.80 rate presque tout ! Visez PR-AUC >= 0.78, Recall >= 85% et Biz Cost <= $42k.',
          successFeedback: 'Point opérationnel parfait ! Pondération + τ abaissé ont effondré le coût métier.',
          hintFeedback: 'Gardez 1% et 10× coût ; activez Pondéré Coût et baissez τ vers 0.25–0.40.',
        },
      },
      advanced: {
        summary:
          'Si une fraude manquée coûte 18× plus qu’une revue, le seuil optimal de Bayes descend encore plus pour maximiser la protection.',
        codeLines: [
          '# Règle Bayes optimale : alerter si P(fraude|x) >= c_FP / (c_FP + c_FN)',
          'c_fp, c_fn = 15.0, 15.0 * 18.0',
          'bayes_tau = c_fp / (c_fp + c_fn)  # nettement sous 0.50!',
          'flags = (calibrated_probs >= bayes_tau).astype(int)',
          'print("Recall:", recall_score(y_val, flags), "PR-AUC:", average_precision_score(y_val, calibrated_probs))',
          '# Associer à la calibration pour un τ de Bayes exact!',
        ],
        challenge: {
          prompt:
            'Point Staff Fraude : Sous 1% et >= 18× coût FN atteignez COST OPTIMAL (PR-AUC >= 0.78, Recall >= 88%, Biz Cost <= $42k) !',
          successFeedback: 'Politique Bayes optimale ! PR-AUC élevée + seuil coût ont capté >= 88% au coût plancher.',
          hintFeedback: 'Gardez 1% et >= 18× coût ; activez Pondéré Coût et réglez τ sur 0.20–0.35.',
        },
      },
    },
  },
  'calibration-brier-ece': {
    title: 'Calibration de Probabilités & ECE',
    summary:
      'Alignez un Diagramme de Fiabilité 3D sur la diagonale 45°, réduisez ECE & Brier Score et comparez Temperature Scaling à Isotonic.',
    params: {
      calMethod: {
        label: 'Méthode de Calibration',
        options: { 0: 'Non Calibré (Softmax brut)', 1: 'Temperature Scaling (z/T)', 2: 'Régression Isotonique' },
      },
      temperatureT: { label: 'Température T' },
      calibSamples: { label: 'Échantillons Holdout N' },
      overconfident: {
        label: 'Confiance du Modèle',
        options: { 0: 'Bien calibré', 1: 'Réseau Profond Surconfiant' },
      },
    },
    architecture: {
      title: 'Temperature Scaling Post-Hoc, Fiabilité & Score de Brier',
      nodes: {
        logits: { label: 'Logits Bruts', role: 'Scores softmax surconfiants non calibrés' },
        bins: { label: 'Bins Fiabilité', role: 'Compare confiance prédite vs précision' },
        calibrator: { label: 'Scaler Temp (z/T)', role: '1 scalaire T préserve l’argmax Top-1' },
        brier: { label: 'Mesure ECE/Brier', role: 'Vérification par règle de score propre' },
        eval: { label: 'Probs Calibrées', role: 'Probabilités fiables pour décisions' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un modèle est calibré si ses prédictions à 80% ont raison 80% du temps. Temperature Scaling σ(z/T) corrige la surconfiance sans toucher au Top-1.',
        codeLines: [
          '# Ajuster le scalaire unique Température T sur NLL de validation',
          'T = torch.nn.Parameter(torch.ones(1) * 1.5)',
          'opt = torch.optim.LBFGS([T], lr=0.05, max_iter=50)',
          'def closure(): opt.zero_grad(); loss = F.cross_entropy(logits / T, y); loss.backward(); return loss',
          'opt.step(closure)',
          'cal_probs = torch.softmax(test_logits / T.detach(), dim=-1)  # Argmax inchangé!',
        ],
        challenge: {
          prompt:
            'Quelle propriété unique fait de Temperature Scaling (logits / T) la référence pour les réseaux profonds et les LLMs ?',
          choices: {
            rank: 'Diviser tous les logits par T > 0 est strictement monotone : adoucit la surconfiance tout en préservant 100% des prédictions Top-1',
            retrain: 'Temperature Scaling réentraîne tous les poids du réseau',
            binary: 'Temperature Scaling ne fonctionne que sur les arbres de décision',
          },
          successFeedback: 'Exact ! Un seul scalaire T évite le surapprentissage et ne change jamais le Top-1.',
          hintFeedback: 'Activez Temperature Scaling et vérifiez Top-1 Kept = 100%.',
        },
      },
      intermediate: {
        summary:
          'Un réseau surconfiant tombe loin sous la diagonale 45° (ECE 14.8%). Appliquez Temperature Scaling avec T ≈ 2.0 pour recoller à la diagonale.',
        codeLines: [
          '# Comparer ECE et Brier Score avant vs après calibration',
          'from sklearn.metrics import brier_score_loss',
          'raw_brier = brier_score_loss(y_val, raw_probs)',
          'cal_probs = sigmoid(val_logits / best_T)',
          'cal_brier = brier_score_loss(y_val, cal_probs)',
          'print(f"Brier amélioré: {raw_brier:.3f} -> {cal_brier:.3f}")',
        ],
        challenge: {
          prompt:
            'Soignez la surconfiance : Softmax brut donne ECE 14.8% & Brier 0.221 ! Atteignez CALIBRATED avec ECE <= 2.5% et Brier <= 0.12.',
          successFeedback: 'Calibration impeccable ! Temperature Scaling a collé les barres sur la diagonale 45°.',
          hintFeedback: 'Choisissez Temperature Scaling (z/T) et réglez T entre 1.8 et 2.2.',
        },
      },
      advanced: {
        summary:
          'Sur un petit holdout N = 100, Isotonic surapprend (ECE 8.4%) et dégrade le Top-1. Temperature Scaling à 1 paramètre reste solide.',
        codeLines: [
          '# Petit holdout N=100 : Temperature Scaling bat Isotonic!',
          'assert len(y_cal) < 300, "Isotonic surapprend sur petits jeux!"',
          'best_T = minimize_scalar(lambda t: nll(val_logits / t, y_cal), bounds=(0.5, 5.0)).x',
          'cal_probs = sigmoid(test_logits / best_T)',
          'assert (cal_probs.argmax(-1) == raw_logits.argmax(-1)).all()',
          'print(f"T={best_T:.2f} -> ECE < 2% même avec N=100!")',
        ],
        challenge: {
          prompt:
            'Calibration Staff N=100 : Isotonic surapprend (ISO OVERFIT!) ! Atteignez CALIBRATED avec ECE <= 2.0% et Top-1 Kept = 100% !',
          successFeedback: 'Maîtrise en faible échantillon ! Temperature Scaling a atteint <= 2% ECE et 100% Top-1 sur 100 lignes.',
          hintFeedback: 'Gardez Holdout N = 100 ; choisissez Temperature Scaling (z/T) avec T = 2.0.',
        },
      },
    },
  },
  'cross-validation-leakage': {
    title: 'Validation Croisée & Fuite de Données',
    summary:
      'Inspectez les plis 3D causaux TimeSeriesSplit vs Random K-Fold fuyard, isolez vos pipelines et stoppez les fuites cibles avant la prod.',
    params: {
      splitStrategy: {
        label: 'Stratégie Split CV',
        options: { 0: 'Random K-Fold (Fuite!)', 1: 'Stratified K-Fold', 2: 'TimeSeriesSplit / GroupKFold' },
      },
      scalerInPipe: {
        label: 'Portée Prétraitement',
        options: { 0: 'Fit Jeu Complet (Fuite!)', 1: 'Dans le Pipeline CV (Propre)' },
      },
      cleanFeatures: {
        label: 'Features Point-in-Time',
        options: { 0: 'Colonne Fuite Cible!', 1: 'Features PIT Strictes' },
      },
      temporalGrouped: {
        label: 'Structure Données',
        options: { 0: 'Tabulaire IID', 1: 'Série Temporelle + Utilisateurs' },
      },
    },
    architecture: {
      title: 'Validation Sans Fuite : TimeSeriesSplit / GroupKFold & Pipeline Isolé',
      nodes: {
        splitter: { label: 'TimeSeries / Group CV', role: 'Bloque fuites futures et même utilisateur' },
        pipeline: { label: 'Pipeline par Pli', role: 'Ajuste scalers dans chaque pli d’entraînement' },
        pit: { label: 'Garde PIT', role: 'Rejette les colonnes post-résultat' },
        prod: { label: 'Parité Prod', role: 'Maintient le choc |CV − Prod| <= 1.5%' },
        eval: { label: 'Porte Fiable', role: 'Sélection honnête et mise en prod sûre' },
      },
    },
    tiers: {
      basic: {
        summary:
          'La validation croisée ne reflète la prod que si chaque pli imite le futur inconnu — sans mélange temporel, scaler global ni fuite cible.',
        codeLines: [
          '# TimeSeriesSplit sans fuite + prétraitement dans Pipeline',
          'from sklearn.model_selection import TimeSeriesSplit, cross_val_score',
          'pipe = make_pipeline(SimpleImputer(), StandardScaler(), LogisticRegression())',
          'tscv = TimeSeriesSplit(n_splits=5)',
          'scores = cross_val_score(pipe, X_sorted, y_sorted, cv=tscv, scoring="roc_auc")',
          'print("AUC Temporelle Honnête:", round(scores.mean(), 3))',
        ],
        challenge: {
          prompt:
            'Pourquoi appeler StandardScaler().fit_transform(X) sur tout le jeu AVANT cross_val_score() introduit-il une fuite de données ?',
          choices: {
            stats: 'La moyenne et l’écart-type du pli de validation fuient dans la normalisation d’entraînement et gonflent artificiellement la CV',
            rows: 'StandardScaler supprime les lignes en double du jeu de test',
            labels: 'StandardScaler modifie le vecteur cible y',
          },
          successFeedback: 'Exact ! Encapsulez toujours scalers, imputateurs et encodeurs dans un Pipeline par pli.',
          hintFeedback: 'Basculez Portée Prétraitement et observez Shock Gap.',
        },
      },
      intermediate: {
        summary:
          'Random K-Fold + scaler global sur séries temporelles créent 16%+ de choc de déploiement. Passez à TimeSeriesSplit et Pipeline par pli.',
        codeLines: [
          '# Isoler toute transformation à état dans Pipeline + Group/Time CV',
          'from sklearn.model_selection import GroupKFold',
          'pipe = Pipeline([("scale", StandardScaler()), ("clf", HistGradientBoostingClassifier())])',
          'cv = GroupKFold(n_splits=5)  # zéro chevauchement d’utilisateurs!',
          'auc = cross_val_score(pipe, X, y, groups=user_ids, cv=cv, scoring="roc_auc")',
          'print("AUC Groupe sans fuite:", round(auc.mean(), 3))',
        ],
        challenge: {
          prompt:
            'Fermez le choc de déploiement : Random K-Fold + scaler global créent 16% de chute ! Visez Leaks = 0 et Shock Gap <= 1.5%.',
          successFeedback: 'Évaluation honnête restaurée ! La CV reflète la prod à moins de 1%.',
          hintFeedback: 'Gardez Série Temporelle + Utilisateurs ; choisissez TimeSeriesSplit et Dans le Pipeline CV.',
        },
      },
      advanced: {
        summary:
          'La triple fuite (Random K-Fold + Scaler global + Colonne post-résultat) affiche 99.4% CV puis chute à 62.9% en Prod ! Éliminez les 3 fuites.',
        codeLines: [
          '# Audit Staff : Split Temporel + Pipeline + Contrat PIT',
          'assert all(col.available_at <= event_ts for col in feature_cols), "Fuite Cible!"',
          'tscv = TimeSeriesSplit(n_splits=5, gap=24)  # embargo 24h!',
          'pipe = make_pipeline(StandardScaler(), lgb.LGBMClassifier())',
          'cv_auc = cross_val_score(pipe, X_pit, y, cv=tscv, scoring="roc_auc").mean()',
          'print("CV fidèle à la prod:", round(cv_auc, 3))',
        ],
        challenge: {
          prompt:
            'Forensique Triple Fuite Staff : 99.4% CV s’écrasent à 62.9% en Prod ! Atteignez LEAK-FREE, Prod AUC >= 86% et Shock Gap <= 1.5% !',
          successFeedback: 'Audit complet ! Supprimer les 3 fuites a porté l’AUC réelle en Prod à 87.4% (< 1% de choc).',
          hintFeedback: 'Gardez Série Temporelle ; activez TimeSeriesSplit, Dans le Pipeline et Features PIT Strictes.',
        },
      },
    },
  },
};
