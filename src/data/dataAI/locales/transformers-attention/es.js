export default {
  'scaled-dot-product-attention': {
    title: 'Atención Producto Punto Escalado y Multicabeza',
    summary:
      'Visualiza tensores Q, K y V en una Red Neural de Atención 3D, alterna el escalado 1/√d_k y la máscara causal, y mide entropía softmax y caché KV.',
    params: {
      dK: { label: 'Dimensión Head (d_k)' },
      numHeads: { label: 'Cabezas de Atención (h)' },
      temperature: { label: 'Temperatura Softmax (τ)' },
      causalMask: {
        label: 'Máscara Causal',
        options: { 1: 'Causal (Decodificador)', 0: 'Bidireccional (Codificador)' },
      },
      applyScale: {
        label: 'Escalado 1 / √d_k',
        options: { 1: 'Activo (Escalado)', 0: 'Desactivado (Crudo)' },
      },
    },
    architecture: {
      title: 'Bloque de Atención Transformer Multicabeza',
      nodes: {
        qkv: { label: 'Lineal Q / K / V + RoPE', role: 'Divide dim oculta en h cabezas' },
        scores: { label: 'MatMul Escalado QKᵀ/√d_k', role: 'Matriz de afinidad entre tokens' },
        mask: { label: 'Máscara Causal / Padding', role: 'Suma -∞ en posiciones prohibidas' },
        softmax: { label: 'Softmax Seguro y Dropout', role: 'Símplex de probabilidad Δ^(N-1)' },
        concat: { label: 'Concat A·V → W_O + Norm', role: 'Fusiona cabezas al flujo residual' },
      },
    },
    tiers: {
      basic: {
        summary:
          'La atención permite a cada token recuperar contexto comparando Queries (Q) con Keys (K), normalizando vía softmax y combinando Values (V).',
        codeLines: [
          '# Atención Producto Punto Escalado básica (PyTorch)',
          'Q, K, V = x @ W_q, x @ W_k, x @ W_v      # Proyectar tokens',
          'scores = Q @ K.transpose(-2, -1)         # Productos punto por pares',
          'scores = scores / math.sqrt(d_k)         # Mantener varianza ~ 1.0',
          'scores = scores.masked_fill(mask, -inf)  # Máscara causal (opcional)',
          'attn = torch.softmax(scores, dim=-1)     # Filas suman 1',
          'out = attn @ V                           # Contexto ponderado de V',
        ],
        challenge: {
          prompt: '¿Por qué los Transformers dividen Q·Kᵀ por √d_k antes del softmax?',
          choices: {
            speed: 'Para reducir a la mitad los FLOPs de multiplicación matricial',
            variance: 'Para compensar el crecimiento O(d_k) de varianza y evitar que softmax sature con gradientes diminutos',
            mask: 'Para aplicar automáticamente el enmascaramiento causal autoregresivo',
          },
          successFeedback:
            '¡Exacto! Si q, k ~ N(0, 1), Var(q·k) = d_k. Dividir por √d_k restaura varianza unitaria y gradientes sanos.',
          hintFeedback:
            'Desactiva el escalado 1/√d_k con d_k = 64 y observa cómo Peak Attn % salta hacia la saturación.',
        },
      },
      intermediate: {
        summary:
          'La atención multicabeza proyecta en h subespacios paralelos especializados. La máscara causal impide filtrar tokens futuros durante generación.',
        codeLines: [
          '# Autoatención Multicabeza con división de cabezas',
          'q, k, v = split_heads(x @ W_qkv, num_heads=h)',
          'logits = torch.einsum("bhid,bhjd->bhij", q, k)',
          'logits = logits / (math.sqrt(d_k) * temperature)',
          'if causal: logits = logits.masked_fill(triu_mask, -1e9)',
          'weights = F.softmax(logits, dim=-1)      # Entropía H(p)',
          'out = merge_heads(weights @ v) @ W_o     # Proyección de salida',
        ],
        challenge: {
          prompt:
            'Repara el Pipeline: ¡La atención está SIN escalar! Activa 1/√d_k y ajusta τ para que la Entropía H esté entre 0.90 y 1.65 bits en modo Causal.',
          successFeedback:
            '¡Atención bien calibrada! Restaurar 1/√d_k y temperatura moderada mantiene gradientes estables.',
          hintFeedback:
            'Activa 1/√d_k, mantén Máscara Causal activa y ajusta Temperatura cerca de 0.9–1.3.',
        },
      },
      advanced: {
        summary:
          'En contextos largos, el caché KV escala como O(2 · L · h_kv · d_k · bytes). GQA/MQA y FlashAttention en SRAM eliminan cuellos de botella HBM.',
        codeLines: [
          '# Atención GQA consciente de memoria + contabilidad KV-cache',
          'q, k, v = project_gqa(x, n_heads=h, n_kv_heads=h_kv)',
          'scores = (q @ k.transpose(-2, -1)) / (math.sqrt(d_k) * tau)',
          '# FlashAttention opera por bloques en SRAM -> sin N×N en HBM',
          'm_i = torch.maximum(m_prev, scores.max(dim=-1).values)',
          'attn = safe_online_softmax(scores, m_i, causal=causal)',
          'kv_bytes_per_tok = 2 * h_kv * d_k * 2  # Caché K+V en FP16',
        ],
        challenge: {
          prompt:
            'Reto de Sistemas: Mantén 1/√d_k y Causal ACTIVOS, usa al menos 4 cabezas y ajusta d_k para que KV / Tok sea ≤ 256 B.',
          successFeedback:
            '¡Presupuesto de memoria cumplido! Equilibrar cabezas y d_k mantiene ligero el ancho de banda KV.',
          hintFeedback:
            'Activa 1/√d_k, Causal ON, Heads >= 4 y baja d_k hasta que KV / Tok ≤ 256 B.',
        },
      },
    },
  },
  'bpe-unigram-tokenization': {
    title: 'Tokenización BPE y Unigram',
    summary:
      'Observa bytes UTF-8 fusionarse en una pirámide 3D BPE, compara colapso OOV vs inflación de caracteres y ajusta vocabulario 128K + dígito individual.',
    params: {
      algo: {
        label: 'Estrategia de Tokenización',
        options: { 0: 'Por Carácter (Sin fusiones)', 1: 'Por Palabra (OOV <unk>!)', 2: 'BPE a Nivel de Byte (GPT/Llama)' },
      },
      vocabK: { label: 'Tamaño Vocabulario (K)' },
      langMix: {
        label: 'Corpus de Texto',
        options: { 0: 'Prosa en Inglés', 1: 'Multilingüe + Código + Emoji' },
      },
      digitSplit: {
        label: 'División de Números',
        options: { 0: 'Dígitos Codiciosos (1234→123+4)', 1: 'Dígito Individual (Llama-3)' },
      },
    },
    architecture: {
      title: 'Pre-Tokenizador Byte-BPE, Pirámide de Fusiones y Tabla de Embeddings',
      nodes: {
        pretok: { label: 'Pre-Tokenizador Regex', role: 'Separa espacios y dígitos individuales' },
        bytes: { label: 'Base 256 Bytes UTF-8', role: 'Garantiza 0% <unk> en cualquier entrada' },
        merge: { label: 'Tabla BPE de 128K', role: 'Comprime subpalabras entre idiomas' },
        embed: { label: 'Matriz Embed [V×D]', role: 'Equilibra RAM del vocab vs longitud²' },
        eval: { label: 'Flujo de Token IDs', role: 'Entrada LLM compacta y sin OOV' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Byte-Level BPE parte de 256 bytes UTF-8 (0% <unk>) y fusiona pares frecuentes en subpalabras, evitando tanto el colapso OOV como secuencias enormes.',
        codeLines: [
          '# Byte-Level BPE estilo tiktoken / Llama-3 con regex de dígito único',
          'import tiktoken',
          'enc = tiktoken.get_encoding("o200k_base")  # BPE multilingüe 200K',
          'ids = enc.encode("Transformer 2026 🚀 日本語")  # ¡0% <unk>!',
          'fertility = len(ids) / 4  # Subpalabras compactas en todos los idiomas',
          'assert enc.decode(ids) == "Transformer 2026 🚀 日本語"',
        ],
        challenge: {
          prompt:
            '¿Por qué los LLMs modernos (GPT-4, Llama 3, Qwen) usan Byte-Level BPE en lugar de tokenización por palabras o por caracteres?',
          choices: {
            byte_bpe: 'Byte-Level BPE garantiza 0% <unk> mediante respaldo de bytes UTF-8 y fusiona subpalabras frecuentes para mantener secuencias cortas',
            fixed_len: 'La tokenización por palabras no puede procesar espacios ni signos de puntuación',
            no_embed: 'Byte-Level BPE elimina completamente la necesidad de una tabla de embeddings',
          },
          successFeedback: '¡Exacto! El respaldo de bytes elimina <unk> y las fusiones mantienen corta la atención!',
          hintFeedback: 'Compara Por Palabra (OOV <unk>!) y Por Carácter (SEQ BLOAT!) con Byte-Level BPE!',
        },
      },
      intermediate: {
        summary:
          'Codificar por caracteres dispara la fertilidad a 5.4 tokens/palabra (~18.7× coste cuadrático). Cambia a Byte-Level BPE con Vocab >= 64K.',
        codeLines: [
          '# Reemplazar inflación por caracteres con Byte-Level BPE (64K–128K)',
          'from tokenizers import Tokenizer, models, trainers, pre_tokenizers',
          'tok = Tokenizer(models.BPE())',
          'tok.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)',
          'tok.train(files, trainers.BpeTrainer(vocab_size=65536))',
          '# Reduce longitud ~4x -> ~16x menos atención cuadrática!',
        ],
        challenge: {
          prompt:
            'Elimina la Inflación de Secuencia: Por Carácter llegó a 5.4 tok/w. Logra OOV = 0% y Fertilidad <= 1.45 tok/w.',
          successFeedback: '¡Secuencia comprimida! Byte-Level BPE redujo la fertilidad bajo 1.45 tok/w sin <unk>.',
          hintFeedback: 'Cambia a Byte-Level BPE y sube el Vocabulario a >= 64K.',
        },
      },
      advanced: {
        summary:
          'En corpus Multilingüe + Código + Emoji, 32K infla la fertilidad (>2.3 tok/w) y los dígitos codiciosos rompen la aritmética. Usa 128K Byte-BPE + Dígito Individual.',
        codeLines: [
          '# Llama-3 / Qwen 128K Byte-BPE Multilingüe + Dígito Individual',
          'PAT_STR = r"(?i:\'s|\'t|\'re|\'ve|\'m|\'ll|\'d)|[^\\r\\n\\p{L}\\p{N}]?\\p{L}+|\\p{N}{1}|..."',
          '# \\p{N}{1} fuerza 1 dígito = 1 token -> alineación posicional exacta!',
          'vocab_size = 128_256  # Baja fertilidad CJK/Código de 2.5 -> 1.38 tok/w',
          'tokens = bpe_encode(multilingual_code_prompt, pat=PAT_STR)',
          '# 0% <unk> · 1.38 tok/w · 96% alineación numérica!',
        ],
        challenge: {
          prompt:
            'Tokenizador Staff Multilingüe: En Multilingüe + Código + Emoji, corrige Palabra + Dígitos Codiciosos a LLAMA-3 OPTIMAL (0% OOV, Fertilidad <= 1.45, Alineación >= 95%)!',
          successFeedback: '¡Nivel Llama-3! 128K Byte-BPE + dígito individual logró 0% OOV, 1.38 tok/w y 96% alineación.',
          hintFeedback: 'Mantén Multilingüe + Código + Emoji; elige Byte-Level BPE, Vocab 128K y Dígito Individual.',
        },
      },
    },
  },
  'positional-rope-alibi': {
    title: 'Codificaciones Sinusoidal, RoPE y ALiBi',
    summary:
      'Mira vectores Q/K girar en relojes fasoriales 3D RoPE, observa fallar el absoluto aprendido tras 4K y escala a 128K con RoPE θ alto + YaRN.',
    params: {
      posMethod: {
        label: 'Codificación Posicional',
        options: { 0: 'Absoluto Aprendido (GPT-2)', 1: 'Sesgo Lineal ALiBi', 2: 'Fase Rotatoria RoPE' },
      },
      ropeBaseK: { label: 'Base RoPE θ (K)' },
      ctxLenK: { label: 'Longitud Contexto (K)' },
      yarnOn: {
        label: 'Escalado YaRN / NTK',
        options: { 0: 'Desactivado (Extrapolación Cruda)', 1: 'Activado (YaRN / NTK)' },
      },
    },
    architecture: {
      title: 'Fasores Complejos RoPE, Producto Relativo y Extensión de Contexto YaRN',
      nodes: {
        freq: { label: 'Banda Base θ = 500K', role: 'Espectro geométrico de frecuencias θᵢ' },
        rotate: { label: 'Rotación Compleja R_m', role: 'Gira pares (q, k) un ángulo m·θᵢ' },
        dot: { label: 'Relativo qᵀR_(n−m)k', role: 'Puntuación pura de desplazamiento (m − n)' },
        yarn: { label: 'YaRN NTK-by-Parts', role: 'Estira frecuencias bajas sin aliasing' },
        eval: { label: 'Compuerta Needle 128K', role: '96% recuperación en 128K tokens' },
      },
    },
    tiers: {
      basic: {
        summary:
          'La autoatención es invariante al orden sin posiciones. RoPE rota pares 2D (q, k) en el plano complejo para que el producto punto dependa solo de (m − n).',
        codeLines: [
          '# Rotary Position Embedding (RoPE) en forma compleja (PyTorch)',
          'freqs = 1.0 / (rope_base ** (torch.arange(0, d_k, 2) / d_k))',
          'angles = torch.outer(positions, freqs)   # m * theta_i',
          'cis = torch.polar(torch.ones_like(angles), angles)  # e^(i*m*theta)',
          'q_rot = torch.view_as_real(torch.view_as_complex(q) * cis)',
          'k_rot = torch.view_as_real(torch.view_as_complex(k) * cis)',
        ],
        challenge: {
          prompt:
            '¿Por qué RoPE codifica la distancia relativa (m − n) directamente dentro del producto punto Q·Kᵀ?',
          choices: {
            rot_rel: 'Rotar q_m por mθ y k_n por nθ hace que (R_m q)ᵀ(R_n k) = qᵀ R_(n−m) k dependa exclusivamente del desplazamiento relativo (m − n)',
            add_bias: 'RoPE suma una constante escalar fija a cada vector de Valor V',
            drop_q: 'RoPE elimina las proyecciones Query para que las Keys se atiendan entre sí',
          },
          successFeedback: '¡Exacto! Las matrices ortogonales cumplen R_mᵀ R_n = R_(n−m), dando geometría relativa exacta!',
          hintFeedback: 'Alterna entre Absoluto Aprendido (CRASH tras 4K) y Fase Rotatoria RoPE para ver Relative = YES!',
        },
      },
      intermediate: {
        summary:
          'Los embeddings absolutos aprendidos colapsan más allá de 4K (16K → IndexError!). Cambia a RoPE relativo o ALiBi para extrapolar limpiamente.',
        codeLines: [
          '# Corregir fallo 4K: sustituir W_pos aprendido por RoPE o ALiBi',
          '# Aprendido: x = tok_emb(ids) + pos_emb(pos)  # ¡FALLA si len > 4096!',
          'freqs = compute_rope_freqs(dim=d_k, base=100_000, max_seq=32_768)',
          'q, k = apply_rotary_emb(q, k, freqs[:seq_len])',
          '# Sin IndexError y perplejidad suave más allá de 16K!',
          'attn = F.scaled_dot_product_attention(q, k, v, is_causal=True)',
        ],
        challenge: {
          prompt:
            'Corrige el fallo 16K: Absoluto Aprendido colapsó en Contexto = 16K. Mantén Contexto >= 16K y logra PPL <= 8.5 sin fallo.',
          successFeedback: '¡Extrapolación desbloqueada! La codificación relativa eliminó el límite de 4K.',
          hintFeedback: 'Mantén Contexto >= 16K; elige ALiBi o RoPE (con Base θ >= 50K o YaRN ON).',
        },
      },
      advanced: {
        summary:
          'Extender RoPE a 128K con θ = 10K causa aliasing de fase. Subir θ → 500K (Llama-3) + YaRN NTK-by-Parts logra 96% de recuperación Needle en 128K.',
        codeLines: [
          '# Staff RoPE 128K: Base θ=500K + YaRN NTK-by-Parts',
          'rope_theta = 500_000.0  # Base de contexto largo Llama-3 / Qwen',
          'yarn_freqs = apply_yarn_ramp(base_freqs, scale_factor=32.0)',
          '# Mantiene nítida la sintaxis local y estira ondas globales!',
          'q, k = apply_rotary_emb(q, k, yarn_freqs[:131_072])',
          '# Contexto 128K: PPL = 6.1 · Recuperación Needle = 96%!',
        ],
        challenge: {
          prompt:
            'Extensión Staff 128K: En Contexto = 128K, corrige el colapso de fase a 128K ROPE OPTIMAL (PPL <= 6.8, Needle Recall >= 92%)!',
          successFeedback: '¡RoPE 128K óptimo! Base θ alta + YaRN evitaron aliasing con 96% de recuperación.',
          hintFeedback: 'Mantén Contexto = 128K; selecciona RoPE, sube Base θ >= 250K y activa YaRN / NTK.',
        },
      },
    },
  },
  'causal-masking-gqa-mqa': {
    title: 'Máscara Causal, MQA y GQA',
    summary:
      'Inspecciona la máscara triangular causal junto a grupos 3D Query→KV (MHA 32:32 → GQA 32:8/4 → MQA 32:1) para servir Batch 128 en una H100 de 80 GB.',
    params: {
      maskMode: {
        label: 'Máscara de Atención',
        options: { 0: 'Bidireccional (¡Fuga Futura!)', 1: 'Causal Triangular Inferior' },
      },
      attnVariant: {
        label: 'Compartición KV (32 Q)',
        options: { 0: 'MHA (32 KV · 1×)', 1: 'GQA-8 (8 KV · 4×)', 2: 'GQA-4 (4 KV · 8×)', 3: 'MQA (1 KV · 32×)' },
      },
      batchSize: { label: 'Lote Concurrente (B)' },
    },
    architecture: {
      title: 'Grouped-Query Attention (GQA) y Máscara Causal Autoregresiva',
      nodes: {
        qkv: { label: 'Proy. 32 Q / H_kv K,V', role: 'Pesos asimétricos de proyección K/V' },
        group: { label: 'Agrupación GQA', role: '4–8 cabezas Q comparten cada cabeza KV' },
        mask: { label: 'Máscara Triu(-∞)', role: 'Bloquea fuga de tokens futuros j > i' },
        cache: { label: 'Caché KV 8× Menor', role: 'Cabe Batch 128 dentro de H100 80 GB' },
        eval: { label: 'Compuerta Llama-3', role: 'Calidad MHA con memoria GQA' },
      },
    },
    tiers: {
      basic: {
        summary:
          'La máscara causal bloquea tokens futuros. Grouped-Query Attention (GQA) comparte 4–8 cabezas KV entre 32 Q, reduciendo 4–8× el caché KV casi sin perder calidad.',
        codeLines: [
          '# Grouped-Query Attention (GQA) en PyTorch (estilo Llama-3)',
          'q = W_q(x).view(B, T, 32, d_k)         # 32 cabezas Query',
          'k = W_k(x).view(B, T, 8, d_k)          # Solo 8 cabezas KV (4x menos!)',
          'v = W_v(x).view(B, T, 8, d_k)',
          'out = F.scaled_dot_product_attention(q, k, v, is_causal=True, enable_gqa=True)',
          '# ¡Sin duplicar KV en HBM + enmascaramiento causal exacto!',
        ],
        challenge: {
          prompt:
            '¿Cómo logra Grouped-Query Attention (GQA en Llama 3 y Gemma 2) reducir el caché KV 4–8× con pérdida de calidad casi nula?',
          choices: {
            share_kv: 'Varias cabezas Query comparten una sola cabeza Key y Value por grupo, reduciendo el caché KV en H_q / H_kv y manteniendo diversidad',
            drop_v: 'GQA elimina la matriz de Valores V y usa directamente las Keys como salida',
            mask_kv: 'GQA oculta el 75% de los tokens pasados dentro del triángulo causal',
          },
          successFeedback: '¡Exacto! Compartir cabezas KV por grupos logra el punto óptimo entre MHA y MQA!',
          hintFeedback: 'Compara MHA (32 KV), GQA-8, GQA-4 y MQA (1 KV) en KV VRAM y Quality Δ!',
        },
      },
      intermediate: {
        summary:
          'La máscara bidireccional filtra tokens futuros y MHA desborda 80 GB en Batch 64 (137 GB KV!). Restaura máscara Causal + GQA.',
        codeLines: [
          '# Corregir fuga futura del decodificador + OOM de caché KV MHA',
          'causal_mask = torch.triu(torch.full((T, T), float("-inf")), diagonal=1)',
          'k = k.repeat_interleave(num_q_heads // num_kv_heads, dim=1)',
          'v = v.repeat_interleave(num_q_heads // num_kv_heads, dim=1)',
          'scores = (q @ k.transpose(-2, -1)) / math.sqrt(d_k) + causal_mask',
          '# ¡Cero fugas futuras + caché KV 4x–8x más compacto!',
        ],
        challenge: {
          prompt:
            'Corrige Fuga y OOM: MHA bidireccional filtró futuro y colapsó en Batch = 64. Logra Causal, Cabe en 80 GB y Quality Δ >= -0.5%.',
          successFeedback: '¡Fuga sellada y OOM resuelto! GQA causal encajó Batch 64 en 80 GB.',
          hintFeedback: 'Mantén Batch >= 64; activa Máscara Causal y selecciona GQA-8 o GQA-4.',
        },
      },
      advanced: {
        summary:
          'En Batch 128 sobre H100 80 GB, MHA y GQA-8 desbordan memoria, mientras MQA pierde -2.4% calidad. GQA-4 (8×) clava el presupuesto!',
        codeLines: [
          '# Staff H100 80 GB Batch-128: GQA-4 (32 Q : 4 KV -> ahorro 8x)',
          'kv_vram_gb = batch * seq_len * n_layers * 2 * 4 * d_k * 2 / 1e9  # ¡34.4 GB!',
          'total_vram = kv_vram_gb + 16.0  # 50.4 GB <= presupuesto H100 80 GB',
          'out = flash_attn_with_kvcache(q, k_cache, v_cache, causal=True)',
          '# ¡Evita la caída -2.4% de MQA y sirve Batch 128 sin problemas!',
          'assert total_vram <= 80.0',
        ],
        challenge: {
          prompt:
            'Staff Serving Batch-128: Mantén Batch = 128 y logra GQA OPTIMAL dentro de H100 80 GB (Causal, Cabe 80 GB, Quality Δ >= -0.5%)!',
          successFeedback: '¡Batch-128 dominado! GQA-4 comprimió el caché KV 8× a 34.4 GB con solo -0.3% de delta.',
          hintFeedback: 'Mantén Batch = 128 y Causal ON; elige GQA-4 (4 KV · 8×) sin caer en MQA.',
        },
      },
    },
  },
  'kv-cache-memory-bottlenecks': {
    title: 'Caché KV y Ancho de Banda de Memoria',
    summary:
      'Recorre una meseta Roofline 3D: observa por qué Batch 1 ahoga los Tensor Cores de H100 por HBM, luego combina Caché KV, Batching y cuantización FP8.',
    params: {
      kvCacheOn: {
        label: 'Modo Caché KV',
        options: { 0: 'Desactivado (¡Recálculo O(N²)!)', 1: 'Activado (Decodificación O(N))' },
      },
      kvPrecision: {
        label: 'Precisión Caché KV',
        options: { 0: 'FP16 (2 Bytes)', 1: 'FP8 / INT8 KV (1 Byte)' },
      },
      decodeBatch: { label: 'Lote Decode (B)' },
      ctxTokensK: { label: 'Longitud Contexto (K)' },
    },
    architecture: {
      title: 'Modelo Roofline H100, Muro de Banda HBM y Decode con Caché KV FP8',
      nodes: {
        weights: { label: 'Flujo 14 GB Pesos', role: 'Amortizado entre B peticiones en lote' },
        kv: { label: 'Pool Caché KV FP8', role: 'Reduce HBM a la mitad y duplica el lote' },
        roofline: { label: 'Rampa Roofline H100', role: 'Punto de cresta ≈ 295 FLOPs / Byte HBM' },
        decode: { label: 'Tensor Cores en Lote', role: 'Escala rendimiento > 1,600 tok/s' },
        eval: { label: 'Compuerta 80 GB', role: 'Alto rendimiento sin OOM en HBM' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Guardar Keys y Values convierte el recálculo O(N²) en O(N), pero generar 1 token aún lee gigabytes de HBM, volviendo el decode limitado por ancho de banda.',
        codeLines: [
          '# Paso de decodificación autoregresiva con caché KV persistente',
          'k_new, v_new = W_k(x_t), W_v(x_t)       # Proyecta SOLO el token t',
          'k_cache[:, t] = k_new.to(torch.float8_e4m3fn)  # ¡FP8 reduce HBM 2x!',
          'v_cache[:, t] = v_new.to(torch.float8_e4m3fn)',
          'out = sdpa(W_q(x_t), k_cache[:, :t+1], v_cache[:, :t+1])',
          '# ¡Agrupar B solicitudes amortiza la lectura de pesos entre B tokens!',
        ],
        challenge: {
          prompt:
            '¿Por qué decodificar una sola petición LLM (Batch = 1) está fuertemente limitado por ancho de banda de memoria y no por cómputo en una H100?',
          choices: {
            hbm_wall: 'Generar 1 token lee todos los gigabytes de pesos + caché KV desde HBM para 1 producto vector-matriz (~1 FLOP/Byte frente al punto de cresta ~295 FLOP/Byte)',
            no_matmul: 'La decodificación autoregresiva no ejecuta multiplicaciones matriciales en la GPU',
            cpu_only: 'Las consultas del caché KV deben transferirse a la CPU en cada token',
          },
          successFeedback: '¡Exacto! Leer 14+ GB de HBM para un solo vector deja inactivos más del 98% de los Tensor Cores!',
          hintFeedback: 'Pon Lote Decode = 1 y revisa Arith Int (F/B) y el estado BANDWIDTH STARVED!',
        },
      },
      intermediate: {
        summary:
          'Sin caché KV, decodificar 8K recalcula todo el prefijo y cae a ~20 tok/s. Activa Caché KV y sube el Lote >= 16 para superar 1,200 tok/s.',
        codeLines: [
          '# Activar Caché KV + Continuous Batching para >1,200 tok/s',
          'past_key_values = StaticCache(max_batch_size=32, max_cache_len=8192)',
          'for step in range(max_new_tokens):',
          '    logits = model(next_tokens, past_key_values=past_key_values, use_cache=True)',
          '    next_tokens = sample(logits[:, -1])',
          '# ¡Elimina el recálculo O(N^2) y aprovecha HBM con eficiencia!',
        ],
        challenge: {
          prompt:
            'Cura el Recálculo O(N²): El Caché KV está OFF en 8K. Actívalo y escala el Lote para lograr Throughput >= 1,200 tok/s en <= 80 GB.',
          successFeedback: '¡Rendimiento desbloqueado! Caché KV + batching dispararon la velocidad en 80 GB.',
          hintFeedback: 'Mantén Contexto >= 8K; activa Caché KV y sube Lote Decode >= 16.',
        },
      },
      advanced: {
        summary:
          'A 32K en H100 80 GB, Batch 1 muere de hambre (~180 tok/s) y Batch 32 FP16 desborda (81 GB). Combina FP8 KV + Batch 32–48 para ROOFLINE OPTIMAL.',
        codeLines: [
          '# Staff Serving 32K: Caché KV FP8 + Lote 32–48',
          'engine = AsyncLLMEngine(model="llama-3-8b", kv_cache_dtype="fp8",',
          '                        max_model_len=32768, max_num_seqs=48)',
          '# FP8 KV baja el caché 32K de 67 GB -> 33.5 GB (¡cabe en 80 GB!)',
          '# El throughput salta de ~180 tok/s (B=1) -> ~2,000+ tok/s!',
          'assert total_vram_gb <= 80.0 and throughput_tok_s >= 1600',
        ],
        challenge: {
          prompt:
            'Ajuste Staff Roofline 32K: Mantén Contexto = 32K y logra ROOFLINE OPTIMAL (FP8 KV, Cabe 80 GB, Throughput >= 1,600 tok/s)!',
          successFeedback: '¡Roofline óptimo! FP8 KV duplicó la capacidad de lote en 80 GB superando 1,600 tok/s!',
          hintFeedback: 'Mantén Contexto = 32K y Caché KV ON; selecciona FP8 KV y Lote ~28–48 (<= 80 GB).',
        },
      },
    },
  },
  'flash-attention-sram': {
    title: 'Tiling FlashAttention y SRAM',
    summary:
      'Observa bloques Q/K/V fluir de HBM lenta a un escenario 3D SRAM en chip con softmax seguro en línea, eliminando el OOM O(N²) en 32K.',
    params: {
      kernelType: {
        label: 'Kernel de Atención',
        options: { 0: 'Estándar (¡HBM N×N!)', 1: 'FlashAttention-2 (Bloques SRAM)' },
      },
      tileSize: {
        label: 'Bloque SRAM',
        options: { 0: 'Pequeño (32×32 · 48 KB)', 1: 'Óptimo (128×64 · 144 KB)', 2: 'Excesivo (256×256 · ¡Derrame!)' },
      },
      seqLenK: { label: 'Longitud Secuencia (K)' },
      causalSkip: {
        label: 'Salto Causal de Bloques',
        options: { 0: 'Malla Densa Completa', 1: 'Salto Causal (~2×)' },
      },
    },
    architecture: {
      title: 'FlashAttention-2 IO-Aware: Tiling HBM ↔ SRAM en Chip y Softmax en Línea',
      nodes: {
        hbm: { label: 'HBM3 (3.35 TB/s)', role: 'Aloja O(N) Q, K, V — ¡nunca N×N!' },
        sram: { label: 'SRAM SM (19 TB/s)', role: 'Bloques 128×64 caben en 192 KB' },
        softmax: { label: 'Softmax en Línea (m, l)', role: 'Reescalado exacto por bloques K/V' },
        out: { label: 'Acumulador Fused O', role: 'Una sola escritura O(N) hacia HBM' },
        eval: { label: 'Compuerta IO 32K', role: '7× más rápido y 128× menos HBM' },
      },
    },
    tiers: {
      basic: {
        summary:
          'La atención estándar escribe enormes matrices N×N en HBM. FlashAttention fusiona tiling + softmax seguro en línea dentro de SRAM, logrando atención exacta en O(N).',
        codeLines: [
          '# Bucle FlashAttention-2 con Softmax Seguro en Línea (Concepto)',
          'for k_blk, v_blk in tile_kv(K, V, block_n=64):   # Cargar en SRAM',
          '    s_ij = (q_blk @ k_blk.T) / math.sqrt(d_k)    # ¡Nunca sale de SRAM!',
          '    m_new = torch.maximum(m_i, s_ij.max(-1).values)',
          '    o_i = o_i * torch.exp(m_i - m_new) + torch.exp(s_ij - m_new) @ v_blk',
          '    l_i, m_i = l_i * torch.exp(m_i - m_new) + p_sum, m_new',
        ],
        challenge: {
          prompt:
            '¿Cómo elimina FlashAttention el cuello de botella O(N²) en HBM sin aproximar la atención estándar?',
          choices: {
            online_tile: 'Divide Q, K, V en bloques dentro de SRAM ultrarrápida y usa reescalado softmax en línea (m, l) para jamás escribir N×N en HBM',
            drop_tokens: 'Descarta aleatoriamente el 90% de los tokens Key antes del producto punto',
            int2_approx: 'Aproxima softmax usando una capa lineal ReLU sin normalizar',
          },
          successFeedback: '¡Exacto! El reescalado en línea hace que FlashAttention sea 100% exacto en memoria O(N)!',
          hintFeedback: 'Alterna entre Estándar (HBM N×N!) y FlashAttention-2 en 16K–32K y ve caer Attn HBM 100×!',
        },
      },
      intermediate: {
        summary:
          'La atención estándar a 16K materializa 34.4 GB de matrices N×N en HBM. Activa FlashAttention-2 con bloque óptimo 128×64 para bajar de 1 GB.',
        codeLines: [
          '# PyTorch 2+ SDPA despacha automáticamente el kernel FlashAttention-2',
          'from torch.nn.attention import SDPBackend, sdpa_kernel',
          'with sdpa_kernel(SDPBackend.FLASH_ATTENTION):',
          '    out = F.scaled_dot_product_attention(q, k, v, is_causal=True)',
          '# 16K Attn HBM: 34.4 GB -> 0.54 GB (¡64x menos y 3.8x+ más rápido!)',
          'assert out.shape == q.shape',
        ],
        challenge: {
          prompt:
            'Cura el OOM HBM 16K: Atención Estándar llegó a 34.4 GB en Seq = 16K. Mantén Seq >= 16K y logra Attn HBM <= 1.0 GB, cero derrame SRAM y Speedup >= 3.5×.',
          successFeedback: '¡OOM HBM eliminado! FlashAttention-2 bajó 34.4 GB a 0.54 GB con matemática exacta.',
          hintFeedback: 'Mantén Secuencia >= 16K; elige FlashAttention-2 y bloque Óptimo (128×64).',
        },
      },
      advanced: {
        summary:
          'A 32K, Estándar estalla a 137.4 GB y bloques 256×256 derraman la SRAM de 192 KB. Combina FlashAttention-2 + 128×64 + Salto Causal!',
        codeLines: [
          '# Staff 32K FlashAttention-2: Bloque 128x64 + Salto Causal',
          'from flash_attn import flash_attn_func',
          '# Bloque óptimo 128x64 ocupa 144 KB <= 192 KB SRAM H100 (0 derrame)',
          'out = flash_attn_func(q, k, v, causal=True)  # ¡Salta el 50% superior!',
          '# Contexto 32K: 137.4 GB -> 1.07 GB (128x menos) y 7.0x más rápido!',
          'assert not sram_spill and speedup >= 6.5',
        ],
        challenge: {
          prompt:
            'Ajuste Staff Kernel 32K: Mantén Seq = 32K y corrige OOM HBM + Derrame SRAM a FLASH-2 OPTIMAL (Attn HBM <= 1.5 GB, Speedup >= 6.5×)!',
          successFeedback: '¡Flash-2 óptimo! Tiling 128×64 + Salto Causal lograron ahorro 128× y 7.0× de aceleración!',
          hintFeedback: 'Mantén Secuencia = 32K; activa FlashAttention-2, bloque Óptimo (128×64) y Salto Causal.',
        },
      },
    },
  },
};
