export default {
  'backprop-autodiff': {
    title: 'Autodiff & Rétropropagation Inverse',
    summary:
      'Suivez activations directes et Produits Vecteur-Jacobien (VJP) sur un DAG 3D, puis activez Activation Checkpointing + BF16 pour passer d’O(L) OOM à O(√L).',
    params: {
      adMode: {
        label: 'Direction Autodiff',
        options: { 0: 'Mode Direct JVP (Lent!)', 1: 'Backprop Mode Inverse (VJP)' },
      },
      checkpointOn: {
        label: 'Activation Checkpointing',
        options: { 0: 'Off (Tout garder O(L))', 1: 'On (Recalculer O(√L))' },
      },
      mixedPrecOn: {
        label: 'Format Précision',
        options: { 0: 'FP32 (4 Octets)', 1: 'BF16 Précision Mixte (2O)' },
      },
      numLayers: { label: 'Profondeur Réseau (L)' },
    },
    architecture: {
      title: 'DAG Autodiff Inverse, Ruban VJP & Activation Checkpointing',
      nodes: {
        forward: { label: 'DAG Forward', role: 'Exécute les ops et trace le graphe autograd' },
        tape: { label: 'Ruban Checkpoints', role: 'Ne stocke que O(√L) activations frontières' },
        vjp: { label: 'Chaîne VJP Inverse', role: '1 passe donne tous les P gradients' },
        recompute: { label: 'Recalcul Local', role: '+33% FLOPs économisent 3–5× VRAM GPU' },
        eval: { label: 'Porte 24 Go VRAM', role: 'Entraîne des LLMs profonds sans CUDA OOM' },
      },
    },
    tiers: {
      basic: {
        summary:
          'La rétropropagation est la différentiation en mode inverse : elle remonte de la perte scalaire via des VJP pour obtenir tous les gradients en 1 seule passe.',
        codeLines: [
          '# Rétropropagation Mode Inverse + Activation Checkpointing (PyTorch)',
          'from torch.utils.checkpoint import checkpoint',
          'with torch.autocast("cuda", dtype=torch.bfloat16):',
          '    for block in model.layers:',
          '        x = checkpoint(block, x, use_reentrant=False)  # O(√L) VRAM!',
          'loss = criterion(x, y); loss.backward()  # 1 passe VJP pour tous!',
        ],
        challenge: {
          prompt:
            'Pourquoi le deep learning utilise-t-il universellement l’autodiff en Mode Inverse (backprop) plutôt qu’en Mode Direct ?',
          choices: {
            onepass: 'Un réseau projette des millions de poids P vers 1 perte scalaire ; le Mode Inverse calcule les P gradients en 1 passe au lieu de P passes',
            approx: 'Le Mode Direct ne donne que des approximations par différences finies',
            nochain: 'Le Mode Inverse n’utilise pas la règle de dérivation composée',
          },
          successFeedback: 'Exact ! Le Mode Inverse coûte O(sorties) = 1 passe contre O(paramètres) = millions.',
          hintFeedback: 'Passez en Mode Direct JVP et observez Grad Passes bondir de 1 à 4096.',
        },
      },
      intermediate: {
        summary:
          'Un modèle FP32 de 64 couches consomme 83.2 Go et échoue sur GPU 24 Go. Activez Checkpointing + BF16 pour descendre en O(√L).',
        codeLines: [
          '# Résoudre CUDA OOM en encapsulant les blocs avec checkpoint()',
          'def forward_with_ckpt(layers, x):',
          '    for layer in layers:',
          '        x = checkpoint(layer, x, use_reentrant=False)',
          '    return x  # Ramène mémoire d’activation O(L) -> O(sqrt(L))!',
          '# Seulement +33% de FLOPs pour 64+ couches sur 24 Go',
        ],
        challenge: {
          prompt:
            'Corrigez CUDA OOM : 64 couches FP32 prennent 83.2 Go ! Rentrez dans 24 Go (Act VRAM <= 16 GB, FITS).',
          successFeedback: 'OOM résolu ! Checkpointing + BF16 ont comprimé 83.2 Go à ~9.2 Go.',
          hintFeedback: 'Gardez Profondeur >= 64 ; activez Activation Checkpointing et BF16.',
        },
      },
      advanced: {
        summary:
          'Entraîner 96 couches sur 24 Go exige le trio complet : Mode Inverse VJP (1 passe), Checkpointing O(√L) et BF16 (2 octets).',
        codeLines: [
          '# Pile Mémoire Staff 96 Couches : VJP Inverse + BF16 + Checkpointing',
          'scaler_free_ctx = torch.amp.autocast("cuda", dtype=torch.bfloat16)',
          'with scaler_free_ctx:',
          '    h = checkpoint_sequential(model.layers, segments=10, input=x)',
          '    loss = F.cross_entropy(lm_head(h), targets)',
          'loss.backward()  # ~11.3 Go VRAM contre 124.8 Go naïf!',
        ],
        challenge: {
          prompt:
            'Entraînement Staff 96 Couches : Corrigez Mode Direct + FP32 + OOM vers CHECKPOINT OPTIMAL (Passes = 1, Act VRAM <= 14 GB) !',
          successFeedback: 'Backprop optimal en mémoire ! 96 couches tiennent dans ~11.3 Go VRAM.',
          hintFeedback: 'Gardez Profondeur = 96 ; activez Mode Inverse, Checkpointing et BF16.',
        },
      },
    },
  },
  'activations-gradients-init': {
    title: 'Activations, Gradients & Initialisation',
    summary:
      'Suivez variance et Jacobiens sur 48 couches 3D — évanescents sous Sigmoïde (0.25^L), explosifs sous N(0,1), stables avec GELU/SwiGLU + He.',
    params: {
      activation: {
        label: 'Fonction d’Activation',
        options: { 0: 'Sigmoïde (S’évanouit!)', 1: 'ReLU (Unités mortes)', 2: 'GELU / SwiGLU (Lisse)' },
      },
      initScheme: {
        label: 'Initialisation Poids',
        options: { 0: 'Faible N(0, 0.01)', 1: 'Forte N(0, 1.0)', 2: 'He / Kaiming √(2/n)' },
      },
      depth: { label: 'Profondeur Réseau (L)' },
    },
    architecture: {
      title: 'Initialisation Préservant la Variance & Flux Non Linéaire Lisse',
      nodes: {
        init: { label: 'Init He / Kaiming', role: 'Échelle W std = √(2 / fan_in)' },
        act: { label: 'GELU / SwiGLU', role: 'Non-linéarité lisse (0% mortes)' },
        var: { label: 'Variance Fwd ~ 1.0', role: 'Empêche effondrement et NaN' },
        grad: { label: 'Chaîne Jacobienne', role: 'Maintient ∏‖J_l‖ ≈ 1 sur 48 couches' },
        eval: { label: 'Réseau Profond Sain', role: 'Gradients intacts jusqu’à la Couche 1' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Le signal profond est un produit sur L couches : < 1 s’évanouit, > 1 explose. He/Kaiming + GELU/SwiGLU stabilisent le gain près de 1.0.',
        codeLines: [
          '# Bloc FFN LLM moderne : SwiGLU + Initialisation Kaiming',
          'class SwiGLU(nn.Module):',
          '    def __init__(self, d, hidden):',
          '        super().__init__(); self.w12 = nn.Linear(d, 2*hidden); self.w3 = nn.Linear(hidden, d)',
          '        nn.init.kaiming_normal_(self.w12.weight, nonlinearity="relu")',
          '    def forward(self, x): a, b = self.w12(x).chunk(2, -1); return self.w3(F.silu(a) * b)',
        ],
        challenge: {
          prompt:
            'Pourquoi les réseaux profonds avec Sigmoïde souffrent-ils d’une disparition sévère du gradient dans les premières couches ?',
          choices: {
            quarter: 'La dérivée σ′(z) <= 0.25 partout ; multipliée sur 24 couches, elle écrase le gradient à ~0.25²⁴ ≈ 10⁻¹⁵',
            negative: 'Sigmoïde produit des valeurs négatives qui annulent les poids',
            memory: 'Sigmoïde n’est pas différentiable en mode inverse',
          },
          successFeedback: 'Exact ! Chaque couche Sigmoïde divise au moins par 4 le gradient — la Couche 1 s’éteint.',
          hintFeedback: 'Choisissez Sigmoïde et observez Grad Norm plonger sous <1e-4 (VANISH!).',
        },
      },
      intermediate: {
        summary:
          'Sigmoïde ou N(0, 1.0) sur 32 couches détruisent le signal avant même l’entraînement. Passez à He/Kaiming + activation non saturante.',
        codeLines: [
          '# Corriger disparition/explosion via échelle He/Kaiming',
          'for m in model.modules():',
          '    if isinstance(m, nn.Linear):',
          '        nn.init.kaiming_normal_(m.weight, mode="fan_in", nonlinearity="relu")',
          '        nn.init.zeros_(m.bias)',
          '# Variances directes & inverses stables autour de 1.0 sur 32+ couches!',
        ],
        challenge: {
          prompt:
            'Restaurez le signal : Sigmoïde + Forte N(0,1) ont échoué sur 32 couches ! Atteignez Act Var ≈ 1.0 sans disparition ni explosion.',
          successFeedback: 'Signal restauré ! He/Kaiming + activation non saturante ont préservé la variance unitaire.',
          hintFeedback: 'Gardez Profondeur >= 32 ; sélectionnez ReLU ou GELU/SwiGLU et He / Kaiming √(2/n).',
        },
      },
      advanced: {
        summary:
          'À 48 couches, ReLU garde des unités mortes et N(0,1) explose. Associez GELU/SwiGLU (0% mortes) + He/Kaiming pour un flux net.',
        codeLines: [
          '# FFN Transformer 48 couches : SwiGLU + init calibrée',
          'def init_deep_mlp(module, depth=48):',
          '    nn.init.kaiming_normal_(module.w_in.weight, nonlinearity="relu")',
          '    # Échelle résiduelle 1/sqrt(2*depth) pour 48+ couches',
          '    nn.init.normal_(module.w_out.weight, std=(2 * depth) ** -0.5)',
          '# Résultat : 0% neurones morts et norme ~1.0 jusqu’à Couche 1!',
        ],
        challenge: {
          prompt:
            'Propagation Staff 48 Couches : Corrigez ReLU + N(0,1) vers SWIGLU HEALTHY (0% Dead Units, Grad Norm stable) !',
          successFeedback: 'Propagation 48 couches impeccable ! GELU/SwiGLU + He maintiennent 0% neurones morts.',
          hintFeedback: 'Gardez Profondeur = 48 ; choisissez GELU / SwiGLU et He / Kaiming √(2/n).',
        },
      },
    },
  },
  'norm-batch-layer-rms': {
    title: 'BatchNorm, LayerNorm & RMSNorm',
    summary:
      'Découpez un tenseur 3D [B×T×D] selon l’axe Batch vs. Feature, voyez BatchNorm casser à petit B et pourquoi Pre-LN RMSNorm équipe les LLMs.',
    params: {
      normType: {
        label: 'Couche de Norm',
        options: { 0: 'BatchNorm (Axe Batch)', 1: 'LayerNorm (Axe Feature)', 2: 'RMSNorm (LLM Rapide)' },
      },
      placement: {
        label: 'Position Résiduelle',
        options: { 0: 'Post-LN (2017)', 1: 'Pre-LN (LLM Moderne)' },
      },
      microBatch: { label: 'Micro-Batch (B)' },
      depth: { label: 'Profondeur Modèle (L)' },
    },
    architecture: {
      title: 'Axes de Normalisation [B×T×D] & Bloc Pre-LN RMSNorm',
      nodes: {
        axis: { label: 'Découpeur [B×T×D]', role: 'Axe Batch vs axe Feature D par token' },
        stats: { label: 'Stats RMS / Layer', role: 'Évite le centrage moyenne (~1.38× plus vite)' },
        place: { label: 'Résiduel Pre-LN', role: 'x + F(RMSNorm(x)) garde le raccourci pur' },
        'eval-sync': { label: 'Parité Train/Eval', role: 'Zéro dérive de moyenne mobile à B = 1' },
        eval: { label: 'Bloc LLM Stable', role: 'Rapide et indépendant de la taille du lot' },
      },
    },
    tiers: {
      basic: {
        summary:
          'BatchNorm normalise sur le lot (idéal en CNN) ; LayerNorm par token sur D ; RMSNorm supprime le centrage pour accélérer les LLMs.',
        codeLines: [
          '# Bloc LLM moderne Pre-LN RMSNorm (Llama / Gemma / Qwen)',
          'class RMSNorm(nn.Module):',
          '    def __init__(self, d, eps=1e-6):',
          '        super().__init__(); self.w = nn.Parameter(torch.ones(d)); self.eps = eps',
          '    def forward(self, x):',
          '        return x * torch.rsqrt(x.pow(2).mean(-1, keepdim=True) + self.eps) * self.w',
        ],
        challenge: {
          prompt:
            'Pourquoi les Transformers et LLMs adoptent-ils LayerNorm ou RMSNorm plutôt que BatchNorm ?',
          choices: {
            token: 'Les longueurs variables et petits micro-batches (B = 1–4) bruitent les stats de lot ; LayerNorm/RMSNorm normalisent par token sur D',
            params: 'BatchNorm comporte 100× plus de paramètres entraînables que LayerNorm',
            noeval: 'LayerNorm ne fonctionne qu’à l’entraînement et s’éteint en inférence',
          },
          successFeedback: 'Exact ! Normaliser chaque token sur D reste identique que B soit 1 ou 1024.',
          hintFeedback: 'Passez en BatchNorm à Micro-Batch B = 2 et observez SMALL-B FAIL!.',
        },
      },
      intermediate: {
        summary:
          'BatchNorm + Post-LN à B = 2 et 48 couches cassent statistiques et stabilité. Adoptez Norm par Feature + Pre-LN.',
        codeLines: [
          '# Bloc Transformer Pre-LN : autoroute résiduelle intacte',
          'def forward(self, x):',
          '    x = x + self.attn(self.norm1(x))  # Pre-LN préserve le skip!',
          '    x = x + self.mlp(self.norm2(x))',
          '    return x',
          '# Stable même à micro_batch=1 et 48+ couches!',
        ],
        challenge: {
          prompt:
            'Réparez l’instabilité petit batch : BatchNorm + Post-LN ont échoué à B = 2 & 48L ! Atteignez Batch Indep = YES et STABLE.',
          successFeedback: 'Stabilité retrouvée ! Norm par token + Pre-LN ont éliminé bruit de lot et pics profonds.',
          hintFeedback: 'Gardez B <= 2 et Profondeur >= 48 ; choisissez LayerNorm ou RMSNorm et Pre-LN.',
        },
      },
      advanced: {
        summary:
          'À 60 couches et B = 1, Pre-LN RMSNorm offre parité train/eval, stabilité complète et noyaux ~1.38× plus rapides.',
        codeLines: [
          '# PyTorch 2.4+ RMSNorm fusionné dans un LLM Pre-LN 60 couches',
          'norm = nn.RMSNorm(d_model, eps=1e-6)  # ~1.38x plus vite que LayerNorm!',
          'def llm_layer(x, attn, swiglu):',
          '    x = x + attn(norm(x))',
          '    return x + swiglu(norm(x))',
          '# Zéro dépendance batch · Zéro coût de centrage moyenne!',
        ],
        challenge: {
          prompt:
            'Norm Staff 60 Couches : À B = 1 & Profondeur = 60 atteignez LLM OPTIMAL (Batch Indep = YES, Kernel Spd >= 1.3x, STABLE) !',
          successFeedback: 'Normalisation LLM optimale ! Pre-LN RMSNorm assure parité B=1, stabilité et gain 1.38×.',
          hintFeedback: 'Gardez B = 1 & Profondeur = 60 ; choisissez RMSNorm et Pre-LN.',
        },
      },
    },
  },
  'residual-skip-highways': {
    title: 'Connexions Résiduelles & Autoroutes Skip',
    summary:
      'Voyez les gradients inverses filer sur une autoroute identité dorée 3D (I + ∂F/∂x) sur 120 couches alors que les piles simples s’effondrent.',
    params: {
      skipMode: {
        label: 'Topologie Résiduelle',
        options: { 0: 'Pile Simple (Sans Skip!)', 1: 'Résiduel Post-LN', 2: 'Autoroute Identité Pre-LN' },
      },
      resScaleOn: {
        label: 'Échelle Branche 1/√(2L)',
        options: { 0: 'Off (Somme brute)', 1: 'On (Échelle GPT-2 / DeepNet)' },
      },
      depth: { label: 'Profondeur Réseau (L)' },
    },
    architecture: {
      title: 'Autoroute Gradient Identité Pre-LN & Échelle 1/√(2L)',
      nodes: {
        input: { label: 'Embedding Initial x₀', role: 'Reçoit le signal gradient identité direct' },
        branch: { label: 'Branche Échelonnée F(x)', role: 'Échelle 1/√(2L) sur projection finale' },
        highway: { label: 'Autoroute (+x)', role: 'Colonne d’ensemble de 2^L chemins' },
        backgrad: { label: 'Backward I + ∂F/∂x', role: 'Zéro disparition sur 120 couches' },
        eval: { label: 'Réseau 120 Couches', role: 'Haute précision & variance bornée 1.08×' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Avant ResNet, 60 couches simples performaient PIRE que 20 ! Ajouter y = x + F(x) crée une autoroute identité pour signal et gradient.',
        codeLines: [
          '# Bloc Résiduel Pre-LN avec échelle GPT-2 1/sqrt(2*L)',
          'class ResidualBlock(nn.Module):',
          '    def __init__(self, d, n_layers):',
          '        super().__init__(); self.norm = nn.RMSNorm(d); self.ff = MLP(d)',
          '        self.ff.out_proj.weight.data *= (2 * n_layers) ** -0.5',
          '    def forward(self, x): return x + self.ff(self.norm(x))',
        ],
        challenge: {
          prompt:
            'Dans y = x + F(x), quel terme de ∂y/∂x = I + ∂F/∂x permet au gradient d’atteindre la Couche 1 d’un réseau de 100 couches ?',
          choices: {
            identity: 'La matrice identité additive "+ I" trace une autoroute directe jusqu’aux premières couches même si ∂F/∂x est minuscule',
            dropout: 'Les connexions résiduelles désactivent la rétropropagation dans F(x)',
            pooling: 'Les raccourcis doublent la norme du gradient par max-pooling',
          },
          successFeedback: 'Exact ! Le terme "+ I" laisse le gradient traverser 100+ couches sans obstacle.',
          hintFeedback: 'Alternez Pile Simple et Autoroute Identité Pre-LN et observez Layer-1 Grad.',
        },
      },
      intermediate: {
        summary:
          'Une pile simple de 60 couches chute à 54.8% Val Acc (Grad 0.0001). L’autoroute résiduelle rétablit instantanément le flux au-delà de 92%.',
        codeLines: [
          '# Remplacer pile simple fragile par blocs résiduels',
          'for block in self.blocks:',
          '    # Simple : x = block(x)        -> Layer-1 Grad ~ 0.0001!',
          '    x = x + block(self.norm(x))    # Autoroute -> Grad ~ 0.96!',
          'return x',
          '# Se déploie en un ensemble de 2^L chemins!',
        ],
        challenge: {
          prompt:
            'Brisez la dégradation : La pile simple 60 couches est tombée à 54.8% ! Atteignez Layer-1 Grad >= 0.75 et Val Acc >= 92%.',
          successFeedback: 'Dégradation vaincue ! L’autoroute skip a hissé gradients et précision au-dessus de 92%.',
          hintFeedback: 'Gardez Profondeur >= 60 et choisissez Autoroute Identité Pre-LN.',
        },
      },
      advanced: {
        summary:
          'À 120 couches, des sommes résiduelles brutes dérivent à 6.4× de variance. Pre-LN + échelle 1/√(2L) la tiennent à 1.08×.',
        codeLines: [
          '# Échelle résiduelle Staff 120 couches (DeepNet / GPT-2)',
          'scale = 1.0 / math.sqrt(2.0 * num_layers)  # 1 / sqrt(240) ≈ 0.065',
          'for block in model.blocks:',
          '    block.attn.o_proj.weight.data.mul_(scale)',
          '    block.mlp.down_proj.weight.data.mul_(scale)',
          '# Garde la variance bornée (~1.08x) sur 120+ couches!',
        ],
        challenge: {
          prompt:
            'Backbone Staff 120 Couches : Faites passer Post-LN brut à SUPERHIGHWAY (Layer-1 Grad >= 0.90, Drift <= 1.2x) !',
          successFeedback: 'Superautoroute 120 couches active ! Pre-LN + 1/√(2L) obtiennent 0.96 grad et 1.08× dérive.',
          hintFeedback: 'Gardez Profondeur = 120 ; choisissez Autoroute Identité Pre-LN et Échelle 1/√(2L) ON.',
        },
      },
    },
  },
  'convolutions-receptive-fields': {
    title: 'Convolutions & Champs Réceptifs',
    summary:
      'Voyez une pyramide 3D de Champ Réceptif s’étendre via noyaux empilés et dilatation pendant que Depthwise Separable divise les poids par ~8×.',
    params: {
      convType: {
        label: 'Architecture Couche',
        options: { 0: 'MLP Dense (Sans partage!)', 1: 'Conv 2D Standard', 2: 'Conv Depthwise Séparable' },
      },
      kernelSize: { label: 'Taille Noyau (k)' },
      numLayers: { label: 'Couches Empilées (L)' },
      dilation: { label: 'Taux Dilatation (d)' },
    },
    architecture: {
      title: 'Convolution Depthwise Séparable Dilatée & Pyramide Champ Réceptif',
      nodes: {
        kernel: { label: 'Noyau Partagé', role: 'Filtre spatial équivariant en translation' },
        factor: { label: 'DW k×k + PW 1×1', role: 'Découple spatial et canaux (~8× plus léger)' },
        rf: { label: 'Pyramide RF Dilatée', role: 'Croît comme 1 + L·(k−1)·d sans perte' },
        pyramid: { label: 'Cartes Multi-Échelles', role: 'Bords → textures → objets globaux' },
        eval: { label: 'Porte Vision Edge', role: 'Large contexte sous budget mobile réduit' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Les convolutions assurent l’équivariance par partage de poids. Empiler 3×3 avec dilatation agrandit le Champ Réceptif ; Depthwise économise ~8×.',
        codeLines: [
          '# Convolution Depthwise Séparable Dilatée (MobileNet / ConvNeXt)',
          'dw = nn.Conv2d(256, 256, kernel_size=3, padding=2, dilation=2, groups=256)',
          'pw = nn.Conv2d(256, 256, kernel_size=1)  # mixage 1x1 des canaux',
          'block = nn.Sequential(dw, nn.GELU(), pw)',
          '# RF = 1 + L*(k-1)*d tout en réduisant les poids ~8.6x!',
          'out = block(img_feat)',
        ],
        challenge: {
          prompt:
            'Pourquoi Depthwise Séparable (Depthwise 3×3 + Pointwise 1×1) réduit-elle de près de 8–9× paramètres et MACs face à une Conv 3×3 (256→256) ?',
          choices: {
            factor: 'Elle sépare filtrage spatial (k²·C) et mélange de canaux (C_in·C_out), réduisant k²·C² à k²·C + C²',
            drop: 'Elle supprime définitivement 85% des pixels avant le filtrage',
            stride: 'Les convolutions Depthwise n’acceptent pas les noyaux 3×3',
          },
          successFeedback: 'Exact ! Séparer espace et canaux économise près d’un facteur k² (~8.6×).',
          hintFeedback: 'Alternez Conv 2D Standard et Depthwise Séparable et vérifiez Efficiency (8.6x).',
        },
      },
      intermediate: {
        summary:
          'Un MLP Dense sur image gaspille 58.5M paramètres sans équivariance. Passez aux Convolutions 2D dilatées sous 2.5M paramètres.',
        codeLines: [
          '# Remplacer le MLP dense massif par une pile Conv 3x3 partagée',
          'backbone = nn.Sequential(',
          '    *[nn.Conv2d(256, 256, kernel_size=3, padding=1) for _ in range(4)]',
          ')  # 2.36M params vs 58.5M MLP + équivariance spatiale!',
          'feat = backbone(x)',
          '# Champ Réceptif = 9x9 (ou 17x17 avec dilation=2)',
        ],
        challenge: {
          prompt:
            'Stoppez l’explosion de paramètres : MLP Dense brûle 58.5M sans équivariance ! Atteignez Equivariant = YES, RF >= 17×17 et Params <= 2.5M.',
          successFeedback: 'Backbone spatial affûté ! Partage de poids + dilatation couvrent >= 17×17 sous 2.5M.',
          hintFeedback: 'Choisissez Conv 2D Standard ou Depthwise Séparable, >= 4 couches et Dilatation >= 2.',
        },
      },
      advanced: {
        summary:
          'La vision Edge exige un large contexte (RF >= 25×25) sous <= 0.5M paramètres. Associez Depthwise Séparable et dilatation d >= 3.',
        codeLines: [
          '# Backbone Edge : Depthwise Séparable Dilatée (< 0.5M params)',
          'def dw_sep(c, k=3, d=3):',
          '    return nn.Sequential(nn.Conv2d(c, c, k, padding=d, dilation=d, groups=c),',
          '                         nn.Conv2d(c, c, 1), nn.GELU())',
          'net = nn.Sequential(*[dw_sep(256, k=3, d=3) for _ in range(4)])',
          '# RF = 1 + 4*(2)*3 = 25x25 pour seulement 0.27M params (8.6x)!',
        ],
        challenge: {
          prompt:
            'Budget Edge Staff : Remplacez la Conv 5×5 de 6.55M par EDGE OPTIMAL (RF >= 25×25, Params <= 0.5M, Efficiency >= 8x) !',
          successFeedback: 'Perfection Edge ! Depthwise Séparable dilatée atteint >= 25×25 RF sous 0.5M paramètres.',
          hintFeedback: 'Choisissez Depthwise Séparable, Noyau k = 3, Couches = 4–6 et Dilatation d >= 3.',
        },
      },
    },
  },
  'recurrent-ssm-sequences': {
    title: 'RNN, LSTM & Modèles Espace-État',
    summary:
      'Opposez chaînes sérielles RNN/LSTM 3D à un arbre parallèle Prefix-Scan pour SSM Sélectifs (Mamba) avec filtrage sélectif et état O(1).',
    params: {
      seqArch: {
        label: 'Architecture Séquentielle',
        options: { 0: 'RNN Simple (S’évanouit!)', 1: 'LSTM / GRU (Sériel O(T))', 2: 'SSM Sélectif / Mamba' },
      },
      selectiveGate: {
        label: 'Sélectivité SSM',
        options: { 0: 'LTI Statique (S4)', 1: 'Sélectif Δ(x), B(x), C(x)' },
      },
      seqLen: { label: 'Longueur Séquence (T)' },
    },
    architecture: {
      title: 'Modèle Espace-État Sélectif (Mamba) : Prefix Scan Parallèle & État O(1)',
      nodes: {
        seq: { label: 'Flux Long Tokens', role: 'Horizon 8K+ à indices rares' },
        gate: { label: 'Sélectif Δ(x), B, C', role: 'Écriture et oubli selon le contenu' },
        scan: { label: 'Prefix Scan Parallèle', role: 'Arbre GPU O(log T) sur récurrence linéaire' },
        infer: { label: 'État Fixe O(1) hₜ', role: 'Sans KV-cache croissant au décodage' },
        eval: { label: 'Moteur Long Contexte', role: 'Entraînement rapide + complexité O(T)' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Les RNN oublient et s’exécutent en série ; LSTM garde mieux mais reste sériel O(T). Les SSM Sélectifs (Mamba) s’entraînent par scan parallèle et décodent en O(1).',
        codeLines: [
          '# Récurrence SSM Sélective : h_t = A_bar(x_t)*h_{t-1} + B_bar(x_t)*x_t',
          'delta = F.softplus(proj_dt(x))   # pas sélectif dépendant de x!',
          'A_bar = torch.exp(delta * A)     # décroissance sélective de l’état',
          'B_bar = delta * proj_B(x)        # écriture sélective dans h',
          'h = parallel_associative_scan(A_bar, B_bar * x)  # Scan GPU O(log T)!',
          'y = (h * proj_C(x)).sum(-1)      # Mémoire O(1) au décodage!',
        ],
        challenge: {
          prompt:
            'Quelle percée permet aux SSM Sélectifs (Mamba) de s’entraîner en parallèle sur 4 096 tokens tout en décodant en mémoire constante O(1) ?',
          choices: {
            assoc: 'La récurrence hₜ = Āₜhₜ₋₁ + B̄ₜxₜ étant linéaire en hₜ₋₁, elle est associative : prefix-scan parallèle O(log T) à l’entraînement et pas O(1) en inférence',
            drop_h: 'Les SSM suppriment totalement l’état caché pendant l’entraînement',
            kv: 'Les SSM conservent une matrice d’attention O(T²) à l’inférence',
          },
          successFeedback: 'Exact ! La récurrence linéaire associative réunit parallélisme GPU et inférence O(1).',
          hintFeedback: 'Passez de LSTM à SSM Sélectif / Mamba et voyez Train Scan sauter à PARALLEL.',
        },
      },
      intermediate: {
        summary:
          'À 2 048 tokens, un RNN simple tombe à ~8% de rappel et rampe en série. Un SSM Sélectif débloque le scan parallèle et > 90% de rappel.',
        codeLines: [
          '# Remplacer RNN sériel par SSM Sélectif optimisé GPU',
          'from mamba_ssm import Mamba',
          'layer = Mamba(d_model=512, d_state=16, d_conv=4, expand=2).cuda()',
          'y = layer(x_2048)  # Scan parallèle fusionné + état O(1)!',
          '# Supprime totalement le goulot sériel O(T) de BPTT',
          'assert y.shape == x_2048.shape',
        ],
        challenge: {
          prompt:
            'Brisez le mur BPTT sériel : RNN s’effondre à T = 2048 ! Atteignez Train Scan = PARALLEL et Long Recall >= 90%.',
          successFeedback: 'Scan parallèle activé ! SSM Sélectif obtient 94% de rappel longue portée.',
          hintFeedback: 'Gardez Longueur >= 2048 ; choisissez SSM Sélectif / Mamba avec Sélectivité ON.',
        },
      },
      advanced: {
        summary:
          'Sur 8 192 tokens, les SSM statiques (S4) filtrent mal le bruit et LSTM bloque en série. Combinez SSM Sélectif + Δ(x), B(x), C(x).',
        codeLines: [
          '# Streaming 8K Staff : Mamba Sélectif + Attention Hybride',
          'for step_block in hybrid_mamba_transformer_stack:',
          '    # Ratio 6:1 de couches Mamba (état O(1)) pour Attention!',
          '    x = step_block(x)  # Scan parallèle 8K + 94% rappel associatif',
          '# Divise la VRAM KV-cache par ~6x en contexte long!',
          'print("Décodage 8K : état O(1) par couche Mamba")',
        ],
        challenge: {
          prompt:
            'Benchmark 8K Staff : À T = 8192 atteignez MAMBA OPTIMAL (PARALLEL >= 40x, Long Recall >= 92%) !',
          successFeedback: 'Moteur 8K Mamba optimal ! Scan parallèle + sélectivité livrent 48× vitesse et 94% rappel.',
          hintFeedback: 'Gardez Longueur = 8192 ; choisissez SSM Sélectif / Mamba ET Sélectif Δ(x), B(x), C(x).',
        },
      },
    },
  },
};
