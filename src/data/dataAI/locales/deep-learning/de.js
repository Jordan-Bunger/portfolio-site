export default {
  'backprop-autodiff': {
    title: 'Autodiff & Reverse-Mode Backprop',
    summary:
      'Verfolge Vorwärts-Aktivierungen vs. Reverse-Mode VJPs auf einem 3D-DAG und schalte Activation Checkpointing + BF16 ein, um O(L) OOM auf O(√L) zu drücken.',
    params: {
      adMode: {
        label: 'Autodiff-Richtung',
        options: { 0: 'Forward-Mode JVP (Langsam!)', 1: 'Reverse-Mode Backprop (VJP)' },
      },
      checkpointOn: {
        label: 'Activation Checkpointing',
        options: { 0: 'Aus (Alles O(L) halten)', 1: 'An (Neuberechnen O(√L))' },
      },
      mixedPrecOn: {
        label: 'Präzisionsformat',
        options: { 0: 'FP32 (4 Bytes)', 1: 'BF16 Mixed Precision (2B)' },
      },
      numLayers: { label: 'Netztiefe (L)' },
    },
    architecture: {
      title: 'Reverse-Mode Autodiff-DAG, VJP-Tape & Activation Checkpointing',
      nodes: {
        forward: { label: 'Forward-DAG', role: 'Führt Ops aus & zeichnet Autograd-Graph auf' },
        tape: { label: 'Checkpoint-Tape', role: 'Speichert nur O(√L) Grenzaktivierungen' },
        vjp: { label: 'Reverse VJP-Kette', role: '1 Durchlauf liefert alle P Gewichtsgradienten' },
        recompute: { label: 'Segment-Recompute', role: '+33% FLOPs sparen 3–5× GPU-VRAM' },
        eval: { label: '24 GB VRAM-Gate', role: 'Trainiert tiefe LLMs ohne CUDA OOM' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Backpropagation ist Reverse-Mode Autodiff: Die Kettenregel läuft über Vector-Jacobian-Products rückwärts vom skalaren Loss und liefert alle Gradienten in 1 Pass.',
        codeLines: [
          '# PyTorch Reverse-Mode Backprop + Activation Checkpointing',
          'from torch.utils.checkpoint import checkpoint',
          'with torch.autocast("cuda", dtype=torch.bfloat16):',
          '    for block in model.layers:',
          '        x = checkpoint(block, x, use_reentrant=False)  # O(√L) VRAM!',
          'loss = criterion(x, y); loss.backward()  # 1 VJP-Pass für alle Gewichte!',
        ],
        challenge: {
          prompt:
            'Warum nutzt Deep Learning universell Reverse-Mode Autodiff (Backprop) statt Forward-Mode Autodiff?',
          choices: {
            onepass: 'Ein Netz bildet Millionen Gewichte P auf 1 skalaren Loss ab; Reverse-Mode liefert alle P Gradienten in 1 Pass statt P Pässen',
            approx: 'Forward-Mode liefert nur ungenaue finite Differenzen',
            nochain: 'Reverse-Mode benötigt keine Kettenregel der Analysis',
          },
          successFeedback: 'Genau! Reverse-Mode skaliert mit O(Ausgaben) = 1 statt O(Parameter) = Millionen!',
          hintFeedback: 'Wechsle auf Forward-Mode JVP und sieh Grad Passes von 1 auf 4096 explodieren!',
        },
      },
      intermediate: {
        summary:
          'Ein 64-Layer-FP32-Modell belegt 83.2 GB VRAM und sprengt eine 24-GB-GPU. Aktiviere Activation Checkpointing + BF16 für O(√L)-Speicher.',
        codeLines: [
          '# CUDA OOM lösen: Transformer-Blöcke mit checkpoint() kapseln',
          'def forward_with_ckpt(layers, x):',
          '    for layer in layers:',
          '        x = checkpoint(layer, x, use_reentrant=False)',
          '    return x  # Senkt O(L) Aktivierungsspeicher auf O(sqrt(L))!',
          '# Kostet nur +33% Recompute-FLOPs für 64+ Schichten auf 24 GB',
        ],
        challenge: {
          prompt:
            'CUDA OOM beheben: 64 Schichten in FP32 brauchen 83.2 GB! Passe das Modell in die 24-GB-GPU (Act VRAM <= 16 GB, FITS).',
          successFeedback: 'OOM geheilt! Activation Checkpointing + BF16 drückten 83.2 GB auf ~9.2 GB.',
          hintFeedback: 'Behalte Tiefe >= 64; aktiviere Activation Checkpointing und BF16 Mixed Precision.',
        },
      },
      advanced: {
        summary:
          '96-Layer-Training auf einer 24-GB-Karte vereint Reverse-Mode VJP (1 Pass), Activation Checkpointing (O(√L)) und BF16 (2 Bytes).',
        codeLines: [
          '# Staff 96-Layer Speicher-Stack: Reverse VJP + BF16 + Checkpointing',
          'scaler_free_ctx = torch.amp.autocast("cuda", dtype=torch.bfloat16)',
          'with scaler_free_ctx:',
          '    h = checkpoint_sequential(model.layers, segments=10, input=x)',
          '    loss = F.cross_entropy(lm_head(h), targets)',
          'loss.backward()  # ~11.3 GB VRAM statt 124.8 GB naiv!',
        ],
        challenge: {
          prompt:
            'Staff 96-Layer-Training: Korrigiere Forward-Mode + FP32 + O(L) OOM auf CHECKPOINT OPTIMAL (Passes = 1, Act VRAM <= 14 GB)!',
          successFeedback: 'Speicheroptimales Backprop! 96 Schichten passen in ~11.3 GB VRAM.',
          hintFeedback: 'Behalte Tiefe = 96; aktiviere Reverse-Mode Backprop, Checkpointing und BF16.',
        },
      },
    },
  },
  'activations-gradients-init': {
    title: 'Aktivierungen, Gradienten & Init',
    summary:
      'Sieh Aktivierungsvarianz & Jacobians über 48 3D-Schichten — verschwindend bei Sigmoid (0.25^L), explodierend bei N(0,1), stabil mit GELU/SwiGLU + He-Init.',
    params: {
      activation: {
        label: 'Aktivierungsfunktion',
        options: { 0: 'Sigmoid (Verschwindet!)', 1: 'ReLU (Tote Neuronen)', 2: 'GELU / SwiGLU (Glatt)' },
      },
      initScheme: {
        label: 'Gewichts-Initialisierung',
        options: { 0: 'Klein N(0, 0.01)', 1: 'Groß N(0, 1.0)', 2: 'He / Kaiming √(2/n)' },
      },
      depth: { label: 'Netztiefe (L)' },
    },
    architecture: {
      title: 'Varianzerhaltende Initialisierung & Glatter Signalfluss',
      nodes: {
        init: { label: 'He / Kaiming Init', role: 'Skaliert W std = √(2 / fan_in)' },
        act: { label: 'GELU / SwiGLU', role: 'Glatte gegatete Nichtlinearität (0% tot)' },
        var: { label: 'Forward Var ~ 1.0', role: 'Verhindert Kollaps und NaN-Explosion' },
        grad: { label: 'Jacobian-Produkt', role: 'Hält ∏‖J_l‖ nahe 1 über 48 Schichten' },
        eval: { label: 'Trainierbares Netz', role: 'Gesunde Gradienten bis Schicht 1' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Tiefe Signalausbreitung ist ein Produkt über L Schichten: Faktoren < 1 verschwinden, > 1 explodieren. He-Init + GELU/SwiGLU halten die Varianz bei 1.0.',
        codeLines: [
          '# Moderner LLM-FFN-Block: SwiGLU + Kaiming-Initialisierung',
          'class SwiGLU(nn.Module):',
          '    def __init__(self, d, hidden):',
          '        super().__init__(); self.w12 = nn.Linear(d, 2*hidden); self.w3 = nn.Linear(hidden, d)',
          '        nn.init.kaiming_normal_(self.w12.weight, nonlinearity="relu")',
          '    def forward(self, x): a, b = self.w12(x).chunk(2, -1); return self.w3(F.silu(a) * b)',
        ],
        challenge: {
          prompt:
            'Warum leiden tiefe Sigmoid-Netze unter extremem Vanishing Gradient in frühen Schichten?',
          choices: {
            quarter: 'Die Ableitung σ′(z) <= 0.25 überall; Multiplikation über 24 Schichten schrumpft Gradienten auf ~0.25²⁴ ≈ 10⁻¹⁵',
            negative: 'Sigmoid liefert negative Werte, die positive Gewichte auslöschen',
            memory: 'Sigmoid lässt sich nicht per Reverse-Mode differenzieren',
          },
          successFeedback: 'Genau! Jede Sigmoid-Schicht viertelt den Gradienten mindestens — Schicht 1 verhungert exponentiell!',
          hintFeedback: 'Wähle Sigmoid und sieh Grad Norm auf <1e-4 (VANISH!) stürzen!',
        },
      },
      intermediate: {
        summary:
          'Sigmoid oder naives N(0, 1.0) zerstören über 32 Schichten den Signalfluss. Wechsle auf He/Kaiming-Init + nicht-sättigende Aktivierung.',
        codeLines: [
          '# Verschwindende/explodierende Init mit He/Kaiming reparieren',
          'for m in model.modules():',
          '    if isinstance(m, nn.Linear):',
          '        nn.init.kaiming_normal_(m.weight, mode="fan_in", nonlinearity="relu")',
          '        nn.init.zeros_(m.bias)',
          '# Vorwärts- & Rückwärtsvarianz bleiben über 32+ Schichten ~1.0!',
        ],
        challenge: {
          prompt:
            'Tiefensignal retten: Sigmoid + Groß N(0,1) versagten bei 32 Schichten! Erreiche Act Var ≈ 1.0 ohne Vanish/Explode.',
          successFeedback: 'Signal gerettet! He/Kaiming + nicht-sättigende Aktivierung hielten Varianz ~1.0.',
          hintFeedback: 'Behalte Tiefe >= 32; wähle ReLU oder GELU/SwiGLU sowie He / Kaiming √(2/n).',
        },
      },
      advanced: {
        summary:
          'Bei 48 Schichten lässt ReLU noch tote Einheiten zurück; GELU/SwiGLU + He/Kaiming erreichen 0% tote Neuronen und saubere Einheitsvarianz.',
        codeLines: [
          '# 48-Layer Transformer-FFN: SwiGLU + varianzskalierte Init',
          'def init_deep_mlp(module, depth=48):',
          '    nn.init.kaiming_normal_(module.w_in.weight, nonlinearity="relu")',
          '    # Skaliere Residual-Ausgang um 1/sqrt(2*depth) für 48+ Schichten',
          '    nn.init.normal_(module.w_out.weight, std=(2 * depth) ** -0.5)',
          '# Ergebnis: 0% tote Neuronen & ~1.0 Gradientennorm bis Schicht 1!',
        ],
        challenge: {
          prompt:
            'Staff 48-Layer Signalfluss: Korrigiere ReLU + N(0,1) Explosion auf SWIGLU HEALTHY (0% Dead Units, stabile Grad Norm)!',
          successFeedback: 'Makellose 48-Schicht-Ausbreitung! GELU/SwiGLU + He-Init hielten 0% tote Neuronen.',
          hintFeedback: 'Behalte Tiefe = 48; wähle GELU / SwiGLU und He / Kaiming √(2/n).',
        },
      },
    },
  },
  'norm-batch-layer-rms': {
    title: 'BatchNorm, LayerNorm & RMSNorm',
    summary:
      'Schneide einen 3D [B×T×D]-Tensor entlang Batch- vs. Feature-Achse, sieh BatchNorm bei kleinem B scheitern und warum Pre-LN RMSNorm LLMs antreibt.',
    params: {
      normType: {
        label: 'Norm-Schicht',
        options: { 0: 'BatchNorm (Batch-Achse)', 1: 'LayerNorm (Feature-Achse)', 2: 'RMSNorm (Schnelles LLM)' },
      },
      placement: {
        label: 'Residual-Position',
        options: { 0: 'Post-LN (2017)', 1: 'Pre-LN (Modernes LLM)' },
      },
      microBatch: { label: 'Micro-Batch-Größe (B)' },
      depth: { label: 'Modell-Tiefe (L)' },
    },
    architecture: {
      title: '3D-Tensor [B×T×D] Normierungsachsen & Pre-LN RMSNorm-Block',
      nodes: {
        axis: { label: '[B×T×D] Slicer', role: 'Batch-Achse vs. pro-Token Feature-Achse D' },
        stats: { label: 'RMS / Layer Stats', role: 'Spart Mittelwert-Pass für ~1.38× Tempo' },
        place: { label: 'Pre-LN Residual', role: 'x + F(RMSNorm(x)) hält Skip-Spur sauber' },
        'eval-sync': { label: 'Train/Eval-Parität', role: 'Kein Running-Stats-Drift bei B = 1' },
        eval: { label: 'Stabiler LLM-Block', role: 'Schnelle, batch-freie 60-Layer-Stabilität' },
      },
    },
    tiers: {
      basic: {
        summary:
          'BatchNorm normiert über den Batch (super für große CNN-Batches); LayerNorm pro Token über D; RMSNorm spart die Mittelwert-Zentrierung für schnellere LLMs.',
        codeLines: [
          '# Moderner LLM Pre-LN RMSNorm-Block (Llama / Gemma / Qwen)',
          'class RMSNorm(nn.Module):',
          '    def __init__(self, d, eps=1e-6):',
          '        super().__init__(); self.w = nn.Parameter(torch.ones(d)); self.eps = eps',
          '    def forward(self, x):',
          '        return x * torch.rsqrt(x.pow(2).mean(-1, keepdim=True) + self.eps) * self.w',
        ],
        challenge: {
          prompt:
            'Warum nutzen Transformer und LLMs LayerNorm oder RMSNorm statt BatchNorm?',
          choices: {
            token: 'Variable Sequenzlängen und winzige Micro-Batches (B = 1–4) machen Batch-Statistiken instabil; LayerNorm/RMSNorm normieren strikt pro Token über D',
            params: 'BatchNorm besitzt 100× mehr lernbare Parameter als LayerNorm',
            noeval: 'LayerNorm läuft nur im Training und schaltet in der Inferenz ab',
          },
          successFeedback: 'Genau! Pro-Token-Normierung über D funktioniert identisch bei B = 1 wie bei B = 1024!',
          hintFeedback: 'Wähle BatchNorm bei Micro-Batch B = 2 und sieh Status auf SMALL-B FAIL! springen!',
        },
      },
      intermediate: {
        summary:
          'BatchNorm + Post-LN bei Micro-Batch B = 2 und 48 Schichten brechen sowohl Statistik als auch Tiefe. Nutze Feature-Norm + Pre-LN.',
        codeLines: [
          '# Pre-LN Transformer-Block: saubere unnormierte Skip-Spur',
          'def forward(self, x):',
          '    x = x + self.attn(self.norm1(x))  # Pre-LN schützt Skip-Pfad!',
          '    x = x + self.mlp(self.norm2(x))',
          '    return x',
          '# Stabil selbst bei micro_batch=1 und 48+ Schichten!',
        ],
        challenge: {
          prompt:
            'Klein-Batch-Instabilität lösen: BatchNorm + Post-LN brachen bei B = 2 & 48L! Erreiche Batch Indep = YES und Stability = STABLE.',
          successFeedback: 'Felsenfest! Feature-Norm + Pre-LN beseitigten sowohl Klein-Batch-Rauschen als auch Gradientenspikes.',
          hintFeedback: 'Behalte B <= 2 & Tiefe >= 48; wähle LayerNorm oder RMSNorm und Pre-LN.',
        },
      },
      advanced: {
        summary:
          'Bei 60 Schichten und B = 1 liefert Pre-LN RMSNorm exakte Train/Eval-Parität, volle Stabilität und ~1.38× schnellere Norm-Kernel.',
        codeLines: [
          '# PyTorch 2.4+ Fused RMSNorm in einem 60-Layer Pre-LN LLM',
          'norm = nn.RMSNorm(d_model, eps=1e-6)  # ~1.38x schneller als LayerNorm!',
          'def llm_layer(x, attn, swiglu):',
          '    x = x + attn(norm(x))',
          '    return x + swiglu(norm(x))',
          '# Null Batch-Abhängigkeit · Null Mittelwert-Overhead!',
        ],
        challenge: {
          prompt:
            'Staff 60-Layer LLM-Norm: Erreiche bei B = 1 & Tiefe = 60 Status = LLM OPTIMAL (Batch Indep = YES, Kernel Spd >= 1.3x, STABLE)!',
          successFeedback: 'LLM-optimal! Pre-LN RMSNorm schaffte B=1-Parität, 60-Layer-Stabilität und 1.38× Tempo.',
          hintFeedback: 'Behalte B = 1 & Tiefe = 60; wähle RMSNorm (Schnelles LLM) und Pre-LN.',
        },
      },
    },
  },
  'residual-skip-highways': {
    title: 'Residual-Verbindungen & Skip-Highways',
    summary:
      'Sieh Rückwärts-Gradienten über eine goldene 3D-Identitäts-Autobahn (I + ∂F/∂x) durch 120 Schichten rasen, während flache Stapel kollabieren.',
    params: {
      skipMode: {
        label: 'Residual-Topologie',
        options: { 0: 'Flacher Stapel (Kein Skip!)', 1: 'Post-LN Residual', 2: 'Pre-LN Identitäts-Highway' },
      },
      resScaleOn: {
        label: 'Zweig-Skalierung 1/√(2L)',
        options: { 0: 'Aus (Unskalierte Summe)', 1: 'An (GPT-2 / DeepNet Scale)' },
      },
      depth: { label: 'Netztiefe (L)' },
    },
    architecture: {
      title: 'Pre-LN Identitäts-Gradienten-Highway & 1/√(2L) Skalierung',
      nodes: {
        input: { label: 'Frühes Embedding x₀', role: 'Erhält direkten Identitäts-Gradienten' },
        branch: { label: 'Skaliertes F(x)', role: '1/√(2L) Ausgangsprojektions-Skalierung' },
        highway: { label: 'Identitäts-Highway (+x)', role: 'Freie 2^L Pfad-Ensemble-Achse' },
        backgrad: { label: 'Backward I + ∂F/∂x', role: 'Kein Verschwinden über 120 Schichten' },
        eval: { label: '120-Layer Deep Net', role: 'Hohe Güte & 1.08× begrenzte Varianz' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Vor ResNet waren 60 flache Schichten schlechter als 20! Ein Skip y = x + F(x) schafft eine Identitäts-Autobahn für Signale und Rückwärtsgradienten.',
        codeLines: [
          '# Pre-LN Residual-Block mit GPT-2 1/sqrt(2*L) Zweigskalierung',
          'class ResidualBlock(nn.Module):',
          '    def __init__(self, d, n_layers):',
          '        super().__init__(); self.norm = nn.RMSNorm(d); self.ff = MLP(d)',
          '        self.ff.out_proj.weight.data *= (2 * n_layers) ** -0.5',
          '    def forward(self, x): return x + self.ff(self.norm(x))',
        ],
        challenge: {
          prompt:
            'Welcher Term in der Ableitung ∂y/∂x = I + ∂F/∂x eines Residual-Blocks lässt Gradienten sauber bis Schicht 1 eines 100-Layer-Netzes fließen?',
          choices: {
            identity: 'Die additive Einheitsmatrix "+ I" bildet eine freie Gradienten-Autobahn bis zu frühen Schichten, selbst wenn ∂F/∂x klein ist',
            dropout: 'Residual-Verbindungen deaktivieren Backprop durch F(x)',
            pooling: 'Skip-Verbindungen verdoppeln Gradienten per Max-Pooling',
          },
          successFeedback: 'Genau! Dank "+ I" fließen Gradienten ungehindert rückwärts durch 100+ Schichten!',
          hintFeedback: 'Wechsle zwischen Flacher Stapel und Pre-LN Identitäts-Highway und sieh Layer-1 Grad!',
        },
      },
      intermediate: {
        summary:
          'Ein 60-Layer Flacher Stapel stürzt auf 54.8% Val Acc ab (Layer-1 Grad 0.0001). Ein Skip-Highway stellt Gradienten und > 92% sofort wieder her.',
        codeLines: [
          '# Fragilen flachen Stapel durch Residual-Blöcke ersetzen',
          'for block in self.blocks:',
          '    # Flach: x = block(x)          -> Layer-1 Grad ~ 0.0001!',
          '    x = x + block(self.norm(x))    # Identitäts-Highway -> Grad ~ 0.96!',
          'return x',
          '# Entfaltet sich zu einem Ensemble aus 2^L Pfaden!',
        ],
        challenge: {
          prompt:
            'Tiefendegradation brechen: Der 60-Layer-Stapel fiel auf 54.8%! Erreiche Layer-1 Grad >= 0.75 und Val Acc >= 92%.',
          successFeedback: 'Degradation gebrochen! Der Skip-Highway hob Gradienten und Genauigkeit über 92%.',
          hintFeedback: 'Behalte Tiefe >= 60 und wähle Pre-LN Identitäts-Highway.',
        },
      },
      advanced: {
        summary:
          'Bei 120 Schichten driften unskalierte Residuals auf 6.4× Varianz! Pre-LN + 1/√(2L)-Skalierung halten die Varianz straff bei 1.08×.',
        codeLines: [
          '# Staff 120-Layer DeepNet / GPT-2 Residual-Skalierung',
          'scale = 1.0 / math.sqrt(2.0 * num_layers)  # 1 / sqrt(240) ≈ 0.065',
          'for block in model.blocks:',
          '    block.attn.o_proj.weight.data.mul_(scale)',
          '    block.mlp.down_proj.weight.data.mul_(scale)',
          '# Hält Residual-Varianz (~1.08x) auch bei 120+ Schichten stabil!',
        ],
        challenge: {
          prompt:
            'Staff 120-Layer Backbone: Upgrade Post-LN Unskaliert bei Tiefe 120 auf SUPERHIGHWAY (Layer-1 Grad >= 0.90, Drift <= 1.2x)!',
          successFeedback: '120-Layer Superhighway aktiv! Pre-LN + 1/√(2L) erzielten 0.96 Grad und 1.08× Drift.',
          hintFeedback: 'Behalte Tiefe = 120; wähle Pre-LN Identitäts-Highway und Zweig-Skalierung 1/√(2L) AN.',
        },
      },
    },
  },
  'convolutions-receptive-fields': {
    title: 'Faltungen & Rezeptive Felder',
    summary:
      'Sieh eine 3D-Rezeptivfeld-Pyramide über gestapelte & dilatierte Kernel wachsen, während Depthwise Separable Convs Parameter ~8× schrumpfen.',
    params: {
      convType: {
        label: 'Schicht-Architektur',
        options: { 0: 'Dense MLP (Kein Sharing!)', 1: 'Standard 2D Conv', 2: 'Depthwise Separable Conv' },
      },
      kernelSize: { label: 'Kernel-Größe (k)' },
      numLayers: { label: 'Schichten (L)' },
      dilation: { label: 'Dilation-Rate (d)' },
    },
    architecture: {
      title: 'Dilatierte Depthwise Separable Faltung & Rezeptivfeld-Pyramide',
      nodes: {
        kernel: { label: 'Geteilter Kernel', role: 'Translationsäquivarianter Ortsfilter' },
        factor: { label: 'DW k×k + PW 1×1', role: 'Trennt Raum- & Kanalmischung (~8×)' },
        rf: { label: 'Dilatierte RF-Pyramide', role: 'Wächst exakt wie 1 + L·(k−1)·d' },
        pyramid: { label: 'Multi-Scale-Karten', role: 'Kanten → Texturen → globale Objekte' },
        eval: { label: 'Edge-Vision-Gate', role: 'Großer Kontext im kleinen Mobile-Budget' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Faltungen erzwingen Translationsäquivarianz per Weight Sharing. Gestapelte 3×3-Kernel mit Dilation weiten das Rezeptive Feld, Depthwise Separable spart ~8×.',
        codeLines: [
          '# MobileNet / ConvNeXt Depthwise Separable Dilated Conv',
          'dw = nn.Conv2d(256, 256, kernel_size=3, padding=2, dilation=2, groups=256)',
          'pw = nn.Conv2d(256, 256, kernel_size=1)  # 1x1 Kanalmischung',
          'block = nn.Sequential(dw, nn.GELU(), pw)',
          '# RF = 1 + L*(k-1)*d bei ~8.6x weniger Parametern als Standard 3x3!',
          'out = block(img_feat)',
        ],
        challenge: {
          prompt:
            'Warum senkt Depthwise Separable Conv (Depthwise 3×3 + Pointwise 1×1) Parameter & MACs gegenüber Standard 3×3 (256→256) um fast 8–9×?',
          choices: {
            factor: 'Sie trennt Raumfilterung (k²·C) von Kanalmischung (C_in·C_out) und reduziert k²·C² auf k²·C + C²',
            drop: 'Sie löscht 85% der Eingabepixel dauerhaft vor dem Filtern',
            stride: 'Depthwise-Faltungen erlauben keine 3×3-Kernel',
          },
          successFeedback: 'Genau! Entkopplung von Raum- und Kanalfilterung spart etwa den Faktor k² (~8.6×)!',
          hintFeedback: 'Wechsle zwischen Standard 2D Conv und Depthwise Separable Conv und prüfe Efficiency!',
        },
      },
      intermediate: {
        summary:
          'Ein Dense MLP auf Bildern sprengt 58M Parameter ohne Translationsäquivarianz. Nutze geteilte 2D-Faltungen + Dilation unter 2.5M Parametern.',
        codeLines: [
          '# Massives Dense MLP durch geteilte 3x3-Convs ersetzen',
          'backbone = nn.Sequential(',
          '    *[nn.Conv2d(256, 256, kernel_size=3, padding=1) for _ in range(4)]',
          ')  # 2.36M Params statt 58.5M Dense MLP + translationsäquivariant!',
          'feat = backbone(x)',
          '# Effektives RF = 9x9 (oder 17x17 mit dilation=2)',
        ],
        challenge: {
          prompt:
            'Parameter-Explosion stoppen: Dense MLP verbraucht 58.5M ohne Äquivarianz! Erreiche Equivariant = YES, RF >= 17×17 und Params <= 2.5M.',
          successFeedback: 'Schlankes Vision-Backbone! Weight Sharing + Dilation erreichten breiten Kontext unter 2.5M.',
          hintFeedback: 'Wähle Standard oder Depthwise Separable Conv, >= 4 Schichten und Dilation >= 2.',
        },
      },
      advanced: {
        summary:
          'Edge-Vision braucht weiten Kontext (RF >= 25×25) unter <= 0.5M Parametern. Kombiniere Depthwise Separable Conv mit Dilation d >= 3.',
        codeLines: [
          '# Edge-Vision-Backbone: Dilated Depthwise Separable (< 0.5M Params)',
          'def dw_sep(c, k=3, d=3):',
          '    return nn.Sequential(nn.Conv2d(c, c, k, padding=d, dilation=d, groups=c),',
          '                         nn.Conv2d(c, c, 1), nn.GELU())',
          'net = nn.Sequential(*[dw_sep(256, k=3, d=3) for _ in range(4)])',
          '# RF = 1 + 4*(2)*3 = 25x25 mit nur 0.27M Parametern (8.6x schlanker)!',
        ],
        challenge: {
          prompt:
            'Staff Edge-Budget: Ersetze die schwere 6.55M 5×5-Conv durch EDGE OPTIMAL (RF >= 25×25, Params <= 0.5M, Efficiency >= 8x)!',
          successFeedback: 'Perfektes Edge-Design! Dilated Depthwise Separable erreichten >= 25×25 RF unter 0.5M.',
          hintFeedback: 'Wähle Depthwise Separable Conv, Kernel k = 3, Schichten = 4–6 und Dilation d >= 3.',
        },
      },
    },
  },
  'recurrent-ssm-sequences': {
    title: 'RNNs, LSTMs & State-Space-Modelle',
    summary:
      'Stelle serielle 3D RNN/LSTM-Ketten einem parallelen Prefix-Scan-Baum für Selective SSMs (Mamba) mit inhaltsabhängigem Gating und O(1)-Zustand gegenüber.',
    params: {
      seqArch: {
        label: 'Sequenz-Architektur',
        options: { 0: 'Vanilla RNN (Verschwindet!)', 1: 'LSTM / GRU (Seriell O(T))', 2: 'Selective SSM / Mamba' },
      },
      selectiveGate: {
        label: 'SSM-Selektivität',
        options: { 0: 'Statisches LTI (S4)', 1: 'Selektiv Δ(x), B(x), C(x)' },
      },
      seqLen: { label: 'Sequenzlänge (T)' },
    },
    architecture: {
      title: 'Selective State-Space Model (Mamba): Paralleler Prefix-Scan & O(1)-Zustand',
      nodes: {
        seq: { label: 'Langer Tokenstrom', role: '8K+ Horizont mit seltenen Schlüsseln' },
        gate: { label: 'Selektiv Δ(x), B, C', role: 'Inhaltsabhängiges Schreiben & Vergessen' },
        scan: { label: 'Paralleler Prefix-Scan', role: 'O(log T) GPU-Baum assoziativer Rekurrenz' },
        infer: { label: 'O(1) Fester Zustand hₜ', role: 'Kein wachsender KV-Cache beim Decodieren' },
        eval: { label: 'Langkontext-Engine', role: 'Schnelles Training + lineare O(T)-Skala' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Vanilla RNNs vergessen früh und trainieren seriell; LSTMs gaten besser, bleiben aber seriell O(T). Selective SSMs (Mamba) trainieren parallel per Scan & decodieren in O(1).',
        codeLines: [
          '# Selective SSM Rekurrenz: h_t = A_bar(x_t)*h_{t-1} + B_bar(x_t)*x_t',
          'delta = F.softplus(proj_dt(x))   # inhaltsabhängige Schrittweite!',
          'A_bar = torch.exp(delta * A)     # selektiver Zustandszerfall',
          'B_bar = delta * proj_B(x)        # selektives Schreiben in h',
          'h = parallel_associative_scan(A_bar, B_bar * x)  # O(log T) GPU-Scan!',
          'y = (h * proj_C(x)).sum(-1)      # O(1) Speicher beim Decodieren!',
        ],
        challenge: {
          prompt:
            'Welcher Durchbruch erlaubt Selective SSMs (Mamba) paralleles Training über 4.096 Tokens UND konstanten O(1)-Speicher in der Inferenz?',
          choices: {
            assoc: 'Da hₜ = Āₜhₜ₋₁ + B̄ₜxₜ linear in hₜ₋₁ ist, ist die Rekurrenz assoziativ — O(log T) Parallel-Scan im Training und O(1)-Schritt in der Inferenz',
            drop_h: 'SSMs löschen den versteckten Zustand während des Trainings vollständig',
            kv: 'SSMs speichern bei der Inferenz eine O(T²)-Attention-Matrix',
          },
          successFeedback: 'Genau! Assoziative lineare Rekurrenz vereint paralleles GPU-Training mit O(1)-Inferenz!',
          hintFeedback: 'Wechsle von LSTM zu Selective SSM / Mamba und sieh Train Scan auf PARALLEL springen!',
        },
      },
      intermediate: {
        summary:
          'Bei 2.048 Tokens fällt ein Vanilla RNN auf ~8% Recall ab und kriecht seriell. Ein Selective SSM entfesselt paralleles Training und > 90% Recall.',
        codeLines: [
          '# Serielles Vanilla RNN durch Hardware-optimiertes Selective SSM ersetzen',
          'from mamba_ssm import Mamba',
          'layer = Mamba(d_model=512, d_state=16, d_conv=4, expand=2).cuda()',
          'y = layer(x_2048)  # Fused Parallel-GPU-Scan + O(1) Zustand!',
          '# Beseitigt seriellen O(T) BPTT-Engpass vollständig',
          'assert y.shape == x_2048.shape',
        ],
        challenge: {
          prompt:
            'Serielle BPTT-Mauer brechen: Vanilla RNN scheiterte bei T = 2048! Erreiche Train Scan = PARALLEL und Long Recall >= 90%.',
          successFeedback: 'Parallel-Scan freigeschaltet! Selective SSM erreichte 94% Langzeit-Recall.',
          hintFeedback: 'Behalte Sequenzlänge >= 2048; wähle Selective SSM / Mamba mit Selektivität AN.',
        },
      },
      advanced: {
        summary:
          'Auf 8.192-Token-Strömen scheitern statische LTI-SSMs (S4) am Rauschfilter, während LSTMs seriell blockieren. Kombiniere Selective SSM + Δ(x), B(x), C(x).',
        codeLines: [
          '# Staff 8K Streaming: Selective Mamba + Hybrid-Attention',
          'for step_block in hybrid_mamba_transformer_stack:',
          '    # 6:1 Verhältnis von Mamba (O(1) State) zu Attention-Schichten!',
          '    x = step_block(x)  # Paralleler 8K-Scan + 94% assoziativer Recall',
          '# Senkt Inferenz-KV-Cache VRAM ~6x bei langen Kontexten!',
          'print("8K Streaming Decode: O(1) Zustand pro Mamba-Schicht")',
        ],
        challenge: {
          prompt:
            'Staff 8K-Benchmark: Erreiche bei T = 8192 Status = MAMBA OPTIMAL (PARALLEL >= 40x, Long Recall >= 92%)!',
          successFeedback: 'Mamba-optimale 8K-Engine! Paralleler Scan + selektives Gating erreichten 48× Tempo & 94% Recall.',
          hintFeedback: 'Behalte Sequenzlänge = 8192; wähle Selective SSM / Mamba UND Selektiv Δ(x), B(x), C(x).',
        },
      },
    },
  },
};
