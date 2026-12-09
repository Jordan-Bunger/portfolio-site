export default {
  'backprop-autodiff': {
    title: 'Autodiff y Backprop en Modo Inverso',
    summary:
      'Traza activaciones directas vs. Productos Vector-Jacobiano inversos en un DAG 3D y activa Activation Checkpointing + BF16 para pasar de O(L) OOM a O(√L).',
    params: {
      adMode: {
        label: 'Dirección Autodiff',
        options: { 0: 'Modo Directo JVP (Lento!)', 1: 'Backprop Modo Inverso (VJP)' },
      },
      checkpointOn: {
        label: 'Activation Checkpointing',
        options: { 0: 'Off (Guardar todo O(L))', 1: 'On (Recalcular O(√L))' },
      },
      mixedPrecOn: {
        label: 'Formato Precisión',
        options: { 0: 'FP32 (4 Bytes)', 1: 'BF16 Precisión Mixta (2B)' },
      },
      numLayers: { label: 'Profundidad Red (L)' },
    },
    architecture: {
      title: 'DAG Autodiff Modo Inverso, Cinta VJP y Activation Checkpointing',
      nodes: {
        forward: { label: 'DAG Directo', role: 'Ejecuta operaciones y graba grafo autograd' },
        tape: { label: 'Cinta Checkpoints', role: 'Conserva solo O(√L) activaciones clave' },
        vjp: { label: 'Cadena VJP Inversa', role: '1 pasada calcula todos los P gradientes' },
        recompute: { label: 'Recálculo Local', role: '+33% FLOPs ahorran 3–5× VRAM GPU' },
        eval: { label: 'Puerta 24 GB VRAM', role: 'Entrena LLMs profundos sin CUDA OOM' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Backpropagation es Diferenciación Automática en Modo Inverso: propaga la regla de la cadena desde la pérdida escalar con VJPs en una sola pasada.',
        codeLines: [
          '# Backprop en Modo Inverso + Activation Checkpointing (PyTorch)',
          'from torch.utils.checkpoint import checkpoint',
          'with torch.autocast("cuda", dtype=torch.bfloat16):',
          '    for block in model.layers:',
          '        x = checkpoint(block, x, use_reentrant=False)  # O(√L) VRAM!',
          'loss = criterion(x, y); loss.backward()  # 1 pasada VJP para todo!',
        ],
        challenge: {
          prompt:
            '¿Por qué el deep learning utiliza diferenciación en Modo Inverso (backprop) en lugar de Modo Directo?',
          choices: {
            onepass: 'Una red mapea millones de pesos P a 1 pérdida escalar; el Modo Inverso calcula los P gradientes en 1 sola pasada en vez de P pasadas',
            approx: 'El Modo Directo solo produce aproximaciones numéricas por diferencias finitas',
            nochain: 'El Modo Inverso no necesita aplicar la regla de la cadena',
          },
          successFeedback: '¡Exacto! El Modo Inverso cuesta O(salidas) = 1 pasada frente a O(pesos) = millones.',
          hintFeedback: 'Cambia a Modo Directo JVP y observa Grad Passes dispararse de 1 a 4096.',
        },
      },
      intermediate: {
        summary:
          'Una red FP32 de 64 capas ocupa 83.2 GB y rompe una GPU de 24 GB. Activa Activation Checkpointing + BF16 para bajar a O(√L).',
        codeLines: [
          '# Curar CUDA OOM envolviendo bloques Transformer con checkpoint()',
          'def forward_with_ckpt(layers, x):',
          '    for layer in layers:',
          '        x = checkpoint(layer, x, use_reentrant=False)',
          '    return x  # Reduce memoria de activaciones O(L) -> O(sqrt(L))!',
          '# Solo cuesta +33% de cómputo para entrenar 64+ capas en 24 GB',
        ],
        challenge: {
          prompt:
            'Soluciona CUDA OOM: 64 capas en FP32 consumen 83.2 GB. Haz que quepa en 24 GB (Act VRAM <= 16 GB, FITS).',
          successFeedback: '¡OOM resuelto! Checkpointing + BF16 redujeron 83.2 GB a ~9.2 GB.',
          hintFeedback: 'Mantén Profundidad >= 64; activa Activation Checkpointing y BF16.',
        },
      },
      advanced: {
        summary:
          'Entrenar 96 capas en 24 GB exige la tríada completa: Backprop Modo Inverso (1 pasada), Checkpointing O(√L) y BF16 (2 bytes).',
        codeLines: [
          '# Pila Staff 96 Capas: VJP Inverso + BF16 + Checkpointing',
          'scaler_free_ctx = torch.amp.autocast("cuda", dtype=torch.bfloat16)',
          'with scaler_free_ctx:',
          '    h = checkpoint_sequential(model.layers, segments=10, input=x)',
          '    loss = F.cross_entropy(lm_head(h), targets)',
          'loss.backward()  # ~11.3 GB VRAM frente a 124.8 GB ingenuos!',
        ],
        challenge: {
          prompt:
            'Entrenamiento Staff 96 Capas: Corrige Modo Directo + FP32 + O(L) OOM hacia CHECKPOINT OPTIMAL (Passes = 1, Act VRAM <= 14 GB)!',
          successFeedback: '¡Backprop óptimo en memoria! 96 capas entraron en ~11.3 GB de VRAM.',
          hintFeedback: 'Mantén Profundidad = 96; activa Backprop Inverso, Checkpointing y BF16.',
        },
      },
    },
  },
  'activations-gradients-init': {
    title: 'Activaciones, Gradientes e Inicialización',
    summary:
      'Observa varianza y Jacobianos en 48 capas 3D: desvaneciéndose con Sigmoide (0.25^L), explotando con N(0,1) y firmes con GELU/SwiGLU + He.',
    params: {
      activation: {
        label: 'Función de Activación',
        options: { 0: 'Sigmoide (Desvanece!)', 1: 'ReLU (Neuronas muertas)', 2: 'GELU / SwiGLU (Suave)' },
      },
      initScheme: {
        label: 'Inicialización de Pesos',
        options: { 0: 'Pequeña N(0, 0.01)', 1: 'Grande N(0, 1.0)', 2: 'He / Kaiming √(2/n)' },
      },
      depth: { label: 'Profundidad Red (L)' },
    },
    architecture: {
      title: 'Inicialización Conservadora de Varianza y Flujo No Lineal Suave',
      nodes: {
        init: { label: 'Init He / Kaiming', role: 'Escala W std = √(2 / fan_in)' },
        act: { label: 'GELU / SwiGLU', role: 'No linealidad suave con 0% muertas' },
        var: { label: 'Varianza Fwd ~ 1.0', role: 'Evita colapso a cero o explosión NaN' },
        grad: { label: 'Cadena Jacobiana', role: 'Mantiene ∏‖J_l‖ ≈ 1 en 48 capas' },
        eval: { label: 'Red Profunda Sana', role: 'Gradientes limpios hasta la Capa 1' },
      },
    },
    tiers: {
      basic: {
        summary:
          'La señal profunda es un producto en L capas: < 1 desaparece, > 1 explota. He/Kaiming + GELU/SwiGLU fijan la ganancia en ~1.0.',
        codeLines: [
          '# Bloque FFN moderno en LLMs: SwiGLU + Inicialización Kaiming',
          'class SwiGLU(nn.Module):',
          '    def __init__(self, d, hidden):',
          '        super().__init__(); self.w12 = nn.Linear(d, 2*hidden); self.w3 = nn.Linear(hidden, d)',
          '        nn.init.kaiming_normal_(self.w12.weight, nonlinearity="relu")',
          '    def forward(self, x): a, b = self.w12(x).chunk(2, -1); return self.w3(F.silu(a) * b)',
        ],
        challenge: {
          prompt:
            '¿Por qué las redes profundas con activación Sigmoide sufren desvanecimiento severo de gradientes en capas iniciales?',
          choices: {
            quarter: 'La derivada σ′(z) <= 0.25 en todo punto; multiplicarla 24 capas seguidas reduce el gradiente a ~0.25²⁴ ≈ 10⁻¹⁵',
            negative: 'Sigmoide devuelve negativos que anulan pesos positivos',
            memory: 'Sigmoide no puede diferenciarse en modo inverso',
          },
          successFeedback: '¡Exacto! Cada capa Sigmoide recorta al menos 4× el gradiente dejando sin señal la Capa 1.',
          hintFeedback: 'Elige Sigmoide y mira Grad Norm caer a <1e-4 (VANISH!).',
        },
      },
      intermediate: {
        summary:
          'Combinar Sigmoide o N(0, 1.0) en 32 capas destruye la señal antes de entrenar. Cambia a Init He/Kaiming y activación no saturante.',
        codeLines: [
          '# Corregir desvanecimiento/explosión con escala He/Kaiming',
          'for m in model.modules():',
          '    if isinstance(m, nn.Linear):',
          '        nn.init.kaiming_normal_(m.weight, mode="fan_in", nonlinearity="relu")',
          '        nn.init.zeros_(m.bias)',
          '# Varianza directa e inversa estables cerca de 1.0 en 32+ capas!',
        ],
        challenge: {
          prompt:
            'Restaura la señal profunda: Sigmoide + Grande N(0,1) fallaron en 32 capas. Logra Act Var ≈ 1.0 sin desvanecer ni explotar.',
          successFeedback: '¡Señal restaurada! He/Kaiming + activación no saturante preservaron la varianza unitaria.',
          hintFeedback: 'Mantén Profundidad >= 32; elige ReLU o GELU/SwiGLU e Init He / Kaiming √(2/n).',
        },
      },
      advanced: {
        summary:
          'Con 48 capas, ReLU aún genera neuronas muertas y N(0,1) explota. Une GELU/SwiGLU (0% muertas) + He/Kaiming para propagación impecable.',
        codeLines: [
          '# FFN Transformer 48 capas: SwiGLU + inicialización escalada',
          'def init_deep_mlp(module, depth=48):',
          '    nn.init.kaiming_normal_(module.w_in.weight, nonlinearity="relu")',
          '    # Escalar salida residual por 1/sqrt(2*depth) en 48+ capas',
          '    nn.init.normal_(module.w_out.weight, std=(2 * depth) ** -0.5)',
          '# Resultado: 0% neuronas muertas y gradiente ~1.0 hasta Capa 1!',
        ],
        challenge: {
          prompt:
            'Propagación Staff 48 Capas: Corrige ReLU + N(0,1) hacia SWIGLU HEALTHY (Dead Units = 0%, Grad Norm estable)!',
          successFeedback: '¡Propagación impecable! GELU/SwiGLU + He lograron 0% neuronas muertas en 48 capas.',
          hintFeedback: 'Mantén Profundidad = 48; selecciona GELU / SwiGLU e Init He / Kaiming √(2/n).',
        },
      },
    },
  },
  'norm-batch-layer-rms': {
    title: 'BatchNorm, LayerNorm y RMSNorm',
    summary:
      'Corta un tensor 3D [B×T×D] por el eje Batch vs. Feature, observa fallar BatchNorm en micro-batches pequeños y por qué Pre-LN RMSNorm domina los LLMs.',
    params: {
      normType: {
        label: 'Capa de Norm',
        options: { 0: 'BatchNorm (Eje Batch)', 1: 'LayerNorm (Eje Feature)', 2: 'RMSNorm (LLM Rápido)' },
      },
      placement: {
        label: 'Posición Residual',
        options: { 0: 'Post-LN (2017)', 1: 'Pre-LN (LLM Moderno)' },
      },
      microBatch: { label: 'Micro-Batch (B)' },
      depth: { label: 'Profundidad Modelo (L)' },
    },
    architecture: {
      title: 'Ejes de Normalización [B×T×D] y Bloque Pre-LN RMSNorm',
      nodes: {
        axis: { label: 'Cortador [B×T×D]', role: 'Eje Batch vs eje Feature D por token' },
        stats: { label: 'Estadísticas RMS', role: 'Omite centrado de media (~1.38× más rápido)' },
        place: { label: 'Residual Pre-LN', role: 'x + F(RMSNorm(x)) mantiene el atajo limpio' },
        'eval-sync': { label: 'Paridad Train/Eval', role: 'Cero deriva de medias móviles en B = 1' },
        eval: { label: 'Bloque LLM Estable', role: 'Rápido e independiente del tamaño de lote' },
      },
    },
    tiers: {
      basic: {
        summary:
          'BatchNorm normaliza a través del lote (ideal en CNN grandes); LayerNorm normaliza por token en D; RMSNorm elimina la media para acelerar LLMs.',
        codeLines: [
          '# Bloque moderno LLM Pre-LN RMSNorm (Llama / Gemma / Qwen)',
          'class RMSNorm(nn.Module):',
          '    def __init__(self, d, eps=1e-6):',
          '        super().__init__(); self.w = nn.Parameter(torch.ones(d)); self.eps = eps',
          '    def forward(self, x):',
          '        return x * torch.rsqrt(x.pow(2).mean(-1, keepdim=True) + self.eps) * self.w',
        ],
        challenge: {
          prompt:
            '¿Por qué los Transformers y LLMs utilizan LayerNorm o RMSNorm en lugar de BatchNorm?',
          choices: {
            token: 'Longitudes variables y micro-batches pequeños (B = 1–4) vuelven ruidosas las estadísticas de lote; LayerNorm/RMSNorm normalizan por token en D',
            params: 'BatchNorm tiene 100× más parámetros entrenables que LayerNorm',
            noeval: 'LayerNorm solo funciona al entrenar y se apaga en inferencia',
          },
          successFeedback: '¡Exacto! Normalizar cada token sobre D funciona idéntico con B = 1 o B = 1024.',
          hintFeedback: 'Elige BatchNorm con Micro-Batch B = 2 y mira Status saltar a SMALL-B FAIL!.',
        },
      },
      intermediate: {
        summary:
          'BatchNorm + Post-LN en B = 2 y 48 capas fallan tanto en estadística como en estabilidad profunda. Pasa a Norm en eje Feature + Pre-LN.',
        codeLines: [
          '# Bloque Transformer Pre-LN: autopista residual limpia',
          'def forward(self, x):',
          '    x = x + self.attn(self.norm1(x))  # Pre-LN protege el atajo!',
          '    x = x + self.mlp(self.norm2(x))',
          '    return x',
          '# Estable incluso con micro_batch=1 y 48+ capas!',
        ],
        challenge: {
          prompt:
            'Repara la inestabilidad en lote pequeño: BatchNorm + Post-LN fallaron en B = 2 y 48L. Logra Batch Indep = YES y STABLE.',
          successFeedback: '¡Estabilidad sólida! Norm por token + Pre-LN eliminaron ruido de lote y picos profundos.',
          hintFeedback: 'Mantén B <= 2 y Profundidad >= 48; selecciona LayerNorm o RMSNorm y Pre-LN.',
        },
      },
      advanced: {
        summary:
          'A 60 capas y B = 1, Pre-LN RMSNorm brinda paridad exacta train/eval, estabilidad total y kernels ~1.38× más veloces.',
        codeLines: [
          '# PyTorch 2.4+ RMSNorm fusionado en LLM Pre-LN de 60 capas',
          'norm = nn.RMSNorm(d_model, eps=1e-6)  # ~1.38x más rápido que LayerNorm!',
          'def llm_layer(x, attn, swiglu):',
          '    x = x + attn(norm(x))',
          '    return x + swiglu(norm(x))',
          '# Cero dependencia del batch · Cero costo de centrado de media!',
        ],
        challenge: {
          prompt:
            'Norm Staff 60 Capas: Con B = 1 y Profundidad = 60 logra LLM OPTIMAL (Batch Indep = YES, Kernel Spd >= 1.3x, STABLE)!',
          successFeedback: '¡Normalización óptima LLM! Pre-LN RMSNorm dio paridad B=1, estabilidad y 1.38× rapidez.',
          hintFeedback: 'Mantén B = 1 y Profundidad = 60; elige RMSNorm y Pre-LN.',
        },
      },
    },
  },
  'residual-skip-highways': {
    title: 'Conexiones Residuales y Autopistas Skip',
    summary:
      'Observa gradientes inversos recorrer una autopista identidad dorada 3D (I + ∂F/∂x) en 120 capas mientras pilas planas se degradan.',
    params: {
      skipMode: {
        label: 'Topología Residual',
        options: { 0: 'Pila Plana (Sin Skip!)', 1: 'Residual Post-LN', 2: 'Autopista Identidad Pre-LN' },
      },
      resScaleOn: {
        label: 'Escalado Rama 1/√(2L)',
        options: { 0: 'Off (Suma sin escalar)', 1: 'On (Escala GPT-2 / DeepNet)' },
      },
      depth: { label: 'Profundidad Red (L)' },
    },
    architecture: {
      title: 'Autopista de Gradiente Identidad Pre-LN y Escalado 1/√(2L)',
      nodes: {
        input: { label: 'Embedding Inicial x₀', role: 'Recibe gradiente directo por identidad' },
        branch: { label: 'Rama Escalada F(x)', role: 'Escalado 1/√(2L) en proyección final' },
        highway: { label: 'Autopista (+x)', role: 'Columna de ensamble de 2^L rutas' },
        backgrad: { label: 'Backward I + ∂F/∂x', role: 'Cero desvanecimiento en 120 capas' },
        eval: { label: 'Red 120 Capas', role: 'Alta precisión y varianza acotada 1.08×' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Antes de ResNet, 60 capas planas rendían PEOR que 20. Añadir y = x + F(x) crea una autopista identidad para señal y gradiente.',
        codeLines: [
          '# Bloque Residual Pre-LN con escalado GPT-2 1/sqrt(2*L)',
          'class ResidualBlock(nn.Module):',
          '    def __init__(self, d, n_layers):',
          '        super().__init__(); self.norm = nn.RMSNorm(d); self.ff = MLP(d)',
          '        self.ff.out_proj.weight.data *= (2 * n_layers) ** -0.5',
          '    def forward(self, x): return x + self.ff(self.norm(x))',
        ],
        challenge: {
          prompt:
            'En y = x + F(x), ¿qué término de la derivada inversa ∂y/∂x = I + ∂F/∂x permite al gradiente alcanzar la Capa 1 de una red de 100 capas?',
          choices: {
            identity: 'La matriz identidad aditiva "+ I" crea una autopista directa hasta capas iniciales incluso si ∂F/∂x es diminuto',
            dropout: 'Las conexiones residuales apagan backpropagation en F(x)',
            pooling: 'Los atajos aplican max-pooling para duplicar la norma del gradiente',
          },
          successFeedback: '¡Exacto! Gracias al término "+ I", el gradiente viaja sin obstáculos por 100+ capas.',
          hintFeedback: 'Alterna entre Pila Plana y Autopista Identidad Pre-LN y mira Layer-1 Grad.',
        },
      },
      intermediate: {
        summary:
          'Una pila plana de 60 capas colapsa a 54.8% Val Acc (Grad 0.0001). Activar la autopista residual restaura el gradiente y supera 92%.',
        codeLines: [
          '# Reemplazar pila plana frágil por bloques residuales',
          'for block in self.blocks:',
          '    # Plana: x = block(x)          -> Layer-1 Grad ~ 0.0001!',
          '    x = x + block(self.norm(x))    # Autopista -> Grad ~ 0.96!',
          'return x',
          '# Se despliega en un ensamble de 2^L rutas!',
        ],
        challenge: {
          prompt:
            'Rompe la degradación profunda: La pila plana de 60 capas cayó a 54.8%. Logra Layer-1 Grad >= 0.75 y Val Acc >= 92%.',
          successFeedback: '¡Degradación vencida! La autopista residual elevó precisión y gradiente sobre 92%.',
          hintFeedback: 'Mantén Profundidad >= 60 y cambia Topología Residual a Autopista Identidad Pre-LN.',
        },
      },
      advanced: {
        summary:
          'A 120 capas, las sumas residuales sin escalar derivan 6.4× en varianza. Pre-LN + escalado 1/√(2L) la fijan en 1.08×.',
        codeLines: [
          '# Escalado residual Staff 120 capas (DeepNet / GPT-2)',
          'scale = 1.0 / math.sqrt(2.0 * num_layers)  # 1 / sqrt(240) ≈ 0.065',
          'for block in model.blocks:',
          '    block.attn.o_proj.weight.data.mul_(scale)',
          '    block.mlp.down_proj.weight.data.mul_(scale)',
          '# Mantiene varianza acotada (~1.08x) en 120+ capas!',
        ],
        challenge: {
          prompt:
            'Backbone Staff 120 Capas: Lleva Post-LN sin escalar a SUPERHIGHWAY (Layer-1 Grad >= 0.90, Drift <= 1.2x)!',
          successFeedback: '¡Superautopista de 120 capas lista! Pre-LN + 1/√(2L) lograron 0.96 grad y 1.08× deriva.',
          hintFeedback: 'Mantén Profundidad = 120; elige Autopista Identidad Pre-LN y Escalado 1/√(2L) ON.',
        },
      },
    },
  },
  'convolutions-receptive-fields': {
    title: 'Convoluciones y Campos Receptivos',
    summary:
      'Mira crecer una pirámide 3D de Campo Receptivo con núcleos apilados y dilatación mientras Depthwise Separable recorta parámetros ~8×.',
    params: {
      convType: {
        label: 'Arquitectura de Capa',
        options: { 0: 'MLP Denso (Sin compartir!)', 1: 'Conv 2D Estándar', 2: 'Conv Depthwise Separable' },
      },
      kernelSize: { label: 'Tamaño Kernel (k)' },
      numLayers: { label: 'Capas Apiladas (L)' },
      dilation: { label: 'Tasa Dilatación (d)' },
    },
    architecture: {
      title: 'Convolución Depthwise Separable Dilatada y Pirámide de Campo Receptivo',
      nodes: {
        kernel: { label: 'Kernel Compartido', role: 'Filtro espacial equivariante a traslación' },
        factor: { label: 'DW k×k + PW 1×1', role: 'Separa mezcla espacial y de canales (~8×)' },
        rf: { label: 'Pirámide RF Dilatada', role: 'Crece como 1 + L·(k−1)·d sin perder detalle' },
        pyramid: { label: 'Mapas Multiescala', role: 'Bordes → texturas → objetos completos' },
        eval: { label: 'Puerta Visión Edge', role: 'Amplio contexto bajo presupuesto móvil' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Las convoluciones garantizan equivariancia a traslación compartiendo pesos. Apilar 3×3 con dilatación amplía el Campo Receptivo y Depthwise ahorra ~8×.',
        codeLines: [
          '# Convolución Depthwise Separable Dilatada (MobileNet / ConvNeXt)',
          'dw = nn.Conv2d(256, 256, kernel_size=3, padding=2, dilation=2, groups=256)',
          'pw = nn.Conv2d(256, 256, kernel_size=1)  # mezcla 1x1 de canales',
          'block = nn.Sequential(dw, nn.GELU(), pw)',
          '# RF = 1 + L*(k-1)*d reduciendo parámetros ~8.6x vs 3x3 estándar!',
          'out = block(img_feat)',
        ],
        challenge: {
          prompt:
            '¿Por qué Depthwise Separable Conv (3×3 Depthwise + 1×1 Pointwise) recorta casi 8–9× parámetros y MACs frente a una 3×3 estándar (256→256)?',
          choices: {
            factor: 'Factoriza el filtrado espacial (k²·C) y la mezcla de canales (C_in·C_out), pasando de k²·C² a k²·C + C²',
            drop: 'Borra permanentemente el 85% de los píxeles de entrada antes de filtrar',
            stride: 'Las convoluciones Depthwise no admiten kernels 3×3',
          },
          successFeedback: '¡Exacto! Separar espacio y canales reduce cómputo casi en un factor k² (~8.6×).',
          hintFeedback: 'Alterna Conv 2D Estándar y Depthwise Separable y mira Efficiency (8.6x).',
        },
      },
      intermediate: {
        summary:
          'Un MLP Denso en imágenes gasta 58.5M parámetros sin equivariancia. Cambia a Convoluciones 2D con dilatación bajo 2.5M parámetros.',
        codeLines: [
          '# Sustituir MLP denso gigante por pila Conv 3x3 compartida',
          'backbone = nn.Sequential(',
          '    *[nn.Conv2d(256, 256, kernel_size=3, padding=1) for _ in range(4)]',
          ')  # 2.36M params vs 58.5M MLP + equivariancia espacial!',
          'feat = backbone(x)',
          '# Campo Receptivo = 9x9 (o 17x17 con dilation=2)',
        ],
        challenge: {
          prompt:
            'Frena la explosión de parámetros: MLP Denso consume 58.5M sin equivariancia. Logra Equivariant = YES, RF >= 17×17 y Params <= 2.5M.',
          successFeedback: '¡Backbone espacial ligero! Pesos compartidos + dilatación lograron amplio RF bajo 2.5M.',
          hintFeedback: 'Elige Conv 2D Estándar o Depthwise Separable, >= 4 capas y Dilatación >= 2.',
        },
      },
      advanced: {
        summary:
          'Visión en borde requiere amplio contexto (RF >= 25×25) con <= 0.5M parámetros. Combina Depthwise Separable con dilatación d >= 3.',
        codeLines: [
          '# Backbone Visión Edge: Depthwise Separable Dilatada (< 0.5M params)',
          'def dw_sep(c, k=3, d=3):',
          '    return nn.Sequential(nn.Conv2d(c, c, k, padding=d, dilation=d, groups=c),',
          '                         nn.Conv2d(c, c, 1), nn.GELU())',
          'net = nn.Sequential(*[dw_sep(256, k=3, d=3) for _ in range(4)])',
          '# RF = 1 + 4*(2)*3 = 25x25 con solo 0.27M params (8.6x más ligero)!',
        ],
        challenge: {
          prompt:
            'Presupuesto Edge Staff: Reemplaza la Conv 5×5 de 6.55M por EDGE OPTIMAL (RF >= 25×25, Params <= 0.5M, Efficiency >= 8x)!',
          successFeedback: '¡Diseño Edge perfecto! Depthwise Separable dilatada alcanzó >= 25×25 RF bajo 0.5M.',
          hintFeedback: 'Selecciona Depthwise Separable, Kernel k = 3, Capas = 4–6 y Dilatación d >= 3.',
        },
      },
    },
  },
  'recurrent-ssm-sequences': {
    title: 'RNNs, LSTMs y Modelos Estado-Espacio',
    summary:
      'Contrasta cadenas seriales RNN/LSTM 3D contra un árbol paralelo Prefix-Scan en SSM Selectivos (Mamba) con compuertas selectivas y estado O(1).',
    params: {
      seqArch: {
        label: 'Arquitectura Secuencial',
        options: { 0: 'RNN Clásica (Desvanece!)', 1: 'LSTM / GRU (Serial O(T))', 2: 'SSM Selectivo / Mamba' },
      },
      selectiveGate: {
        label: 'Selectividad SSM',
        options: { 0: 'LTI Estático (S4)', 1: 'Selectivo Δ(x), B(x), C(x)' },
      },
      seqLen: { label: 'Longitud Secuencia (T)' },
    },
    architecture: {
      title: 'Modelo Estado-Espacio Selectivo (Mamba): Prefix Scan Paralelo y Estado O(1)',
      nodes: {
        seq: { label: 'Flujo Largo Tokens', role: 'Horizonte 8K+ con pistas dispersas' },
        gate: { label: 'Selectivo Δ(x), B, C', role: 'Escribe y olvida según contenido' },
        scan: { label: 'Prefix Scan Paralelo', role: 'Árbol GPU O(log T) sobre recurrencia lineal' },
        infer: { label: 'Estado Fijo O(1) hₜ', role: 'Sin KV-cache creciente al decodificar' },
        eval: { label: 'Motor Contexto Largo', role: 'Entrenamiento veloz + escala lineal O(T)' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Las RNN olvidan y entrenan en serie; LSTM mejora memoria pero sigue serial O(T). Los SSM Selectivos (Mamba) entrenan en paralelo por scan y decodifican en O(1).',
        codeLines: [
          '# Recurrencia SSM Selectiva: h_t = A_bar(x_t)*h_{t-1} + B_bar(x_t)*x_t',
          'delta = F.softplus(proj_dt(x))   # tamaño de paso selectivo!',
          'A_bar = torch.exp(delta * A)     # decaimiento dependiente del contenido',
          'B_bar = delta * proj_B(x)        # escritura selectiva en h',
          'h = parallel_associative_scan(A_bar, B_bar * x)  # Scan GPU O(log T)!',
          'y = (h * proj_C(x)).sum(-1)      # Memoria O(1) en decodificación!',
        ],
        challenge: {
          prompt:
            '¿Qué avance permite a los SSM Selectivos (Mamba) entrenar en paralelo sobre 4.096 tokens y decodificar con memoria constante O(1)?',
          choices: {
            assoc: 'Al ser hₜ = Āₜhₜ₋₁ + B̄ₜxₜ lineal en hₜ₋₁, es asociativa: permite prefix-scan paralelo O(log T) al entrenar y paso recurrente O(1) al inferir',
            drop_h: 'Los SSM eliminan el estado oculto durante el entrenamiento',
            kv: 'Los SSM almacenan una matriz de atención O(T²) en inferencia',
          },
          successFeedback: '¡Exacto! La recurrencia lineal asociativa une entrenamiento GPU paralelo e inferencia O(1).',
          hintFeedback: 'Cambia de LSTM a SSM Selectivo / Mamba y observa Train Scan pasar a PARALLEL.',
        },
      },
      intermediate: {
        summary:
          'Con 2.048 tokens, la RNN clásica cae a ~8% de recuerdo y entrena en serie. Un SSM Selectivo desbloquea paralelismo y > 90% de recuerdo.',
        codeLines: [
          '# Reemplazar RNN serial por SSM Selectivo optimizado para GPU',
          'from mamba_ssm import Mamba',
          'layer = Mamba(d_model=512, d_state=16, d_conv=4, expand=2).cuda()',
          'y = layer(x_2048)  # Scan paralelo fusionado + estado O(1)!',
          '# Elimina por completo el cuello serial O(T) de BPTT',
          'assert y.shape == x_2048.shape',
        ],
        challenge: {
          prompt:
            'Rompe el muro BPTT serial: RNN falló en T = 2048! Logra Train Scan = PARALLEL y Long Recall >= 90%.',
          successFeedback: '¡Scan paralelo activado! SSM Selectivo alcanzó 94% de recuerdo a largo plazo.',
          hintFeedback: 'Mantén Longitud >= 2048; selecciona SSM Selectivo / Mamba con Selectividad ON.',
        },
      },
      advanced: {
        summary:
          'En flujos de 8.192 tokens, los SSM estáticos (S4) no filtran relleno y LSTM es serial. Combina SSM Selectivo + Δ(x), B(x), C(x).',
        codeLines: [
          '# Streaming 8K Staff: Mamba Selectivo + Atención Híbrida',
          'for step_block in hybrid_mamba_transformer_stack:',
          '    # Relación 6:1 de capas Mamba (estado O(1)) a Atención!',
          '    x = step_block(x)  # Scan paralelo 8K + 94% recuerdo asociativo',
          '# Reduce VRAM de KV-cache ~6x en contextos extensos!',
          'print("Decodificación 8K: estado O(1) por capa Mamba")',
        ],
        challenge: {
          prompt:
            'Benchmark 8K Staff: Con T = 8192 alcanza MAMBA OPTIMAL (PARALLEL >= 40x, Long Recall >= 92%)!',
          successFeedback: '¡Motor 8K Mamba óptimo! Scan paralelo + compuertas selectivas lograron 48× velocidad y 94% recuerdo.',
          hintFeedback: 'Mantén Longitud = 8192; elige SSM Selectivo / Mamba Y Selectivo Δ(x), B(x), C(x).',
        },
      },
    },
  },
};
