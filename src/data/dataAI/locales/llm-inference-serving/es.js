export default {
  'prefill-vs-decode': {
    title: 'Regímenes de Prefill vs. Decode',
    summary:
      'Escala la Roofline 3D de GPU: contrasta el Prefill limitado por cómputo (TTFT) frente al Decode limitado por ancho de banda HBM (TPOT) con caché de prefijos y desagregación.',
    params: {
      serveArch: {
        label: 'Arquitectura Prefill / Decode',
        options: { 0: 'Co-Ubicado Sin Chunks (Bloqueos!)', 1: 'Prefill por Chunks (GPU Compartida)', 2: 'Prefill / Decode Desagregado' },
      },
      batchSize: { label: 'Tamaño de Lote Decode (B)' },
      promptLenK: { label: 'Longitud de Prompt (K Tokens)' },
      prefixCache: {
        label: 'Caché KV de Prefijos',
        options: { 0: 'No (Recalcular Prompt)', 1: 'Acierto Caché KV de Prefijos' },
      },
    },
    architecture: {
      title: 'Serving Desagregado: Pool Prefill con Caché → Transferencia KV → Pool Decode en Lote',
      nodes: {
        prefill: { label: 'Pool Prefill Cómputo', role: 'Satura Tensor Cores con GEMMs de prompt' },
        cache: { label: 'Caché KV Prefijos', role: 'Evita recalcular prompts de sistema' },
        split: { label: 'Transferencia RDMA KV', role: 'Aísla picos TTFT del TPOT de decode' },
        decode: { label: 'Pool Decode Lotes', role: 'Amortiza lecturas HBM entre B flujos' },
        eval: { label: 'Puerta Roofline SLA', role: 'TTFT <= 350ms · TPOT <= 20ms · Alta Util' },
      },
    },
    tiers: {
      basic: {
        summary:
          'La inferencia LLM divide el hardware en dos regímenes opuestos: Prefill está limitado por cómputo paralelo y Decode por el ancho de banda HBM al leer todos los pesos por token.',
        codeLines: [
          '# Intensidad Aritmética Roofline: Prefill (GEMM) vs Decode (GEMV)',
          'prefill_ai = (2 * prompt_len * d * d) / (2 * d * d)  # ~prompt_len (Cómputo!)',
          'decode_ai  = (2 * batch_size * d * d) / (2 * d * d)   # ~batch_size (HBM BW!)',
          'ttft_ms = prefill_flops / gpu_peak_tflops',
          'tpot_ms = (weight_bytes + kv_bytes) / hbm_bandwidth_gbps',
          '# Lotes suben AI de decode; caché de prefijos y desagregación cuidan SLA!',
        ],
        challenge: {
          prompt:
            '¿Por qué el decoding autorregresivo de una sola petición (Lote B = 1) está fuertemente limitado por el ancho de banda HBM y no por los FLOPs de Tensor Cores?',
          choices: {
            bw_bound_decode: 'Cada token generado lee todos los pesos y KV-cache desde HBM para una sola multiplicación vector-matriz, dejando los Tensor Cores ~90% ociosos',
            cpu_bound: 'La generación de tokens corre completamente en la CPU sin usar memoria GPU',
            no_kv_read: 'Decode nunca vuelve a leer pesos del modelo desde HBM tras el prefill',
          },
          successFeedback: '¡Exacto! Leer miles de millones de bytes de pesos por cada token hace que B=1 dependa por completo del ancho de banda HBM!',
          hintFeedback: 'Compara Lote B = 1 (MEM-BW STARVED!) vs B = 16+ en la Roofline 3D!',
        },
      },
      intermediate: {
        summary:
          'Co-ubicado sin chunks con B = 1 infrautiliza la GPU (19%) y traba TPOT en 55.6 ms! Sube Lote >= 8 y activa Prefill por Chunks o Desagregado.',
        codeLines: [
          '# Amortizar lecturas HBM con lotes + eliminar bloqueos de prefill',
          'engine = ServingEngine(mode="chunked_prefill", max_num_seqs=16)',
          'assert decode_batch_size >= 8  # Sube intensidad aritmética hacia la cresta!',
          'assert tpot_ms <= 25.0 and gpu_util_pct >= 45',
          '# Suaviza latencia entre tokens y triplica utilización GPU!',
          'print(f"TPOT={tpot_ms}ms, Util={gpu_util_pct}%")',
        ],
        challenge: {
          prompt:
            'Escapar del Cuello HBM: B=1 co-ubicado alcanzó 55.6 ms TPOT! Logra Batch >= 8, TPOT <= 25 ms y GPU Util >= 45%.',
          successFeedback: '¡Roofline superada! Lotes + prefill sin bloqueos bajaron TPOT bajo 25 ms.',
          hintFeedback: 'Cambia Arquitectura a Prefill por Chunks o Desagregado y sube Lote Decode >= 8.',
        },
      },
      advanced: {
        summary:
          'Un prompt de 16K sin chunks en B=1 dispara TTFT > 2,000 ms y TPOT a 78.4 ms! Mantén Prompt >= 16K y logra ROOFLINE OPTIMAL con Desagregado, Caché de Prefijos y Lote >= 12.',
        codeLines: [
          '# Staff Prefill/Decode Desagregado + Caché KV para Prompts 16K',
          'prefill_pool = PrefillWorkers(prefix_cache=True, chunk_size=512)',
          'decode_pool  = DecodeWorkers(target_batch=16, rdma_kv_import=True)',
          'assert prompt_k >= 16 and ttft_ms <= 350 and tpot_ms <= 20',
          'assert status == "ROOFLINE OPTIMAL"',
          '# Prompts 16K en 236ms TTFT · 12.6ms TPOT · 62% Uso GPU!',
        ],
        challenge: {
          prompt:
            'Roofline 16K Staff: Mantén Prompt >= 16K y alcanza ROOFLINE OPTIMAL (TTFT <= 350 ms, TPOT <= 20 ms)!',
          successFeedback: '¡Roofline dominada! Pools desagregados + caché KV + B>=12 domaron 16K prompts en 236 ms TTFT y 12.6 ms TPOT!',
          hintFeedback: 'Mantén Prompt >= 16K; elige Prefill/Decode Desagregado, Caché KV de Prefijos y Lote >= 12.',
        },
      },
    },
  },
  'quantization-fp8-int4': {
    title: 'Cuantización (FP8 / INT8 / INT4 / AWQ)',
    summary:
      'Reduce un LLM 70B de 140 GB FP16 a una sola H100 de 80 GB a 3.4× velocidad: explora outliers de activación, escalado AWQ del 1% saliente, Group-128 y KV-cache FP8.',
    params: {
      quantScheme: {
        label: 'Esquema de Cuantización',
        options: { 0: 'Base FP16 (140 GB)', 1: 'INT4 Por-Tensor Ingenuo (Crash!)', 2: 'FP8 W8A8 (H100 TensorCore)', 3: 'AWQ INT4 Group-128' },
      },
      groupSize: {
        label: 'Granularidad de Escala',
        options: { 0: 'Por-Tensor (Grueso)', 1: 'Escalas Finas Group-128' },
      },
      outlierProtect: {
        label: 'Protección de Outliers',
        options: { 0: 'No (Recorta Outliers!)', 1: 'AWQ Saliente 1% / SmoothQuant' },
      },
      kvQuant: {
        label: 'Precisión KV-Cache',
        options: { 0: 'KV-Cache FP16', 1: 'KV-Cache FP8 (2× Lote)' },
      },
    },
    architecture: {
      title: 'Stack Cuantización: Perfilado Outliers → Escalado AWQ 1% → Group-128 + FP8 KV',
      nodes: {
        calib: { label: 'Perfil Activaciones', role: 'Detecta 1% de canales con picos extremos' },
        salient: { label: 'Escala Canal AWQ', role: 'Escala W·s y X/s antes de redondear 4-bit' },
        group: { label: 'Group-128 INT4', role: 'Reduce pesos 70B de 140 GB → 39.5 GB VRAM' },
        kernel: { label: 'Marlin + FP8 KV', role: 'GEMM fusionado + doble capacidad KV' },
        eval: { label: '3.39× · +0.6% PPL', role: 'Cabe 70B en 1×H100 sin pérdida visible' },
      },
    },
    tiers: {
      basic: {
        summary:
          'La velocidad de decode crece al reducir los bytes leídos de HBM. FP8 o AWQ INT4 mete 70B en una sola GPU de 80 GB protegiendo el 1% de canales con outliers.',
        codeLines: [
          '# Cuantización AWQ Consciente de Activaciones + KV-Cache FP8',
          's = activation_rms.pow(alpha)           # Proteger top 1% canales salientes',
          'W_scaled = W * s                        # Equivalente: (W*s) @ (X/s) == W @ X',
          'W_q, scales = quantize_group128_int4(W_scaled)',
          'out = marlin_fused_w4a16_gemm(X / s, W_q, scales)',
          '# 39.5 GB VRAM · 3.39x aceleración · solo +0.6% perplejidad!',
        ],
        challenge: {
          prompt:
            '¿Por qué AWQ conserva casi toda la precisión FP16 en 4 bits mientras INT4 ingenuo por tensor colapsa la perplejidad (+28.5%)?',
          choices: {
            protect_outliers: 'Identifica el ~1% de canales salientes con grandes outliers de activación y los reescala con grupos finos de 128 antes de redondear',
            round_zero: 'Pone a cero todos los pesos con magnitud mayor a 1.0',
            skip_scales: 'Elimina todos los factores de escala para compartir una sola rejilla entera',
          },
          successFeedback: '¡Diana! Proteger apenas el 1% de canales salientes elimina el colapso de 4 bits!',
          hintFeedback: 'Compara INT4 Ingenuo (+28.5% PPL!) vs AWQ INT4 Group-128 (+0.6% PPL)!',
        },
      },
      intermediate: {
        summary:
          'FP16 70B exige 140 GB VRAM (2+ GPUs)! Cambia a FP8 W8A8 o AWQ INT4 Group-128 con protección de outliers para caber en 1×80 GB con PPL <= 1.5%.',
        codeLines: [
          '# Servir 70B en 1x80GB H100 con < 1.5% degradación PPL',
          'llm = vLLM(model="Llama-70B-AWQ", quantization="awq_marlin",',
          '           kv_cache_dtype="fp8", tensor_parallel_size=1)',
          'assert vram_gb <= 80.0 and ppl_degrade_pct <= 1.5',
          '# Reduce GPUs a la mitad y acelera el decode limitado por HBM!',
          'print(f"Single H100 Fit: {vram_gb} GB")',
        ],
        challenge: {
          prompt:
            'Ajustar 70B en 1×80 GB: ¡FP16 pidió 140 GB! Logra 1×80GB = FITS y PPL Loss <= 1.5%.',
          successFeedback: '¡70B en 1 sola GPU desbloqueado! VRAM bajo 80 GB con perplejidad casi intacta.',
          hintFeedback: 'Cambia Esquema a FP8 W8A8 o AWQ INT4 Group-128 (con Group-128 + AWQ Saliente 1%).',
        },
      },
      advanced: {
        summary:
          'INT4 ingenuo sin protección colapsa la perplejidad (+28.5%)! Sube a AWQ INT4 Group-128 + Escalas Finas + AWQ Saliente 1% + KV FP8 para QUANT OPTIMAL (3.39×, <= 45 GB, <= 1% PPL).',
        codeLines: [
          '# Stack Cuantización 70B 3.4x Staff (AWQ + Group-128 + FP8 KV)',
          'cfg = QuantConfig(method="awq", bits=4, group_size=128, salient_pct=1.0)',
          'engine = Engine(weights=quantize(model_70b, cfg), kv_dtype="fp8")',
          'assert vram_gb <= 45.0 and ppl_degrade_pct <= 1.0 and decode_speedup >= 3.0',
          '# 39.5 GB VRAM · 3.39x Velocidad · +0.6% PPL · QUANT OPTIMAL!',
          'assert status == "QUANT OPTIMAL"',
        ],
        challenge: {
          prompt:
            'Maestría 4-Bit Staff: Corrige el colapso +28.5% hasta QUANT OPTIMAL (VRAM <= 45 GB, Speed >= 3.0×, PPL <= 1.0%)!',
          successFeedback: '¡Serving 4-bit dominado! AWQ Group-128 + salientes + FP8 KV lograron 39.5 GB, 3.39× y +0.6% PPL!',
          hintFeedback: 'Elige AWQ INT4 Group-128, Escalas Finas Group-128, AWQ Saliente 1% y KV-Cache FP8.',
        },
      },
    },
  },
  'continuous-batching': {
    title: 'Continuous / In-Flight Batching',
    summary:
      'Observa carriles 3D de GPU siempre llenos: reemplaza el 68% de burbujas del batching estático por desalojo por iteración y chunked prefill para 2,840+ tok/s a 24 ms P99.',
    params: {
      schedulerMode: {
        label: 'Modo de Planificador',
        options: { 0: 'Batching Estático (Espera al Largo!)', 1: 'Batching Continuo por Iteración' },
      },
      chunkedPrefill: {
        label: 'Chunked Prefill',
        options: { 0: 'No (Prefill Bloquea Decode!)', 1: 'Chunked Prefill (512-tok)' },
      },
      maxBatchTokens: { label: 'Máx. Tokens / Iteración' },
      reqSkew: {
        label: 'Distribución de Longitudes',
        options: { 0: 'Longitudes Uniformes', 1: 'Sesgo 10× (50 vs 500 tok)' },
      },
    },
    architecture: {
      title: 'Batching Continuo In-Flight: Desalojo por Iteración + Chunked Prefill 512-Tok',
      nodes: {
        queue: { label: 'Cola con Sesgo 10×', role: 'Mezcla de flujos de 50 y 500 tokens' },
        iter: { label: 'Planificador Iteración', role: 'Desaloja EOS y rellena en cada paso' },
        chunk: { label: 'Chunked Prefill', role: 'Intercala chunks 512-tok con decode activo' },
        slot: { label: 'Presupuesto 4096 Tok', role: 'Satura GPU sin disparar latencia P99' },
        eval: { label: '2,841 t/s · 24ms P99', role: '6% burbujas · 6.7× sobre estático' },
      },
    },
    tiers: {
      basic: {
        summary:
          'El batching estático espera a que termine la petición más lenta (68% ocioso). El batching continuo libera ranuras EOS en cada token e inyecta nuevas peticiones al instante.',
        codeLines: [
          '# Bucle Continuous Batching por Iteración + Chunked Prefill',
          'while active_reqs or waiting_queue:',
          '    active_reqs = [r for r in active_reqs if not r.finished]  # Libre ya!',
          '    batch = pack_decode_plus_prefill_chunks(active_reqs, waiting_queue, budget=4096)',
          '    next_tokens = model.step_ragged_batch(batch)',
          '# Elimina 68% de burbujas estáticas -> 6.7x mayor rendimiento!',
        ],
        challenge: {
          prompt:
            '¿Cómo logra el Continuous (In-Flight) Batching multiplicar 5–8× el rendimiento frente al batching estático con tráfico sesgado?',
          choices: {
            slot_evict: 'Planifica a nivel de cada iteración de token, desalojando al instante secuencias EOS terminadas y admitiendo peticiones en espera sin barreras',
            pad_all: 'Rellena todas las peticiones cortas con tokens ficticios hasta el contexto máximo',
            one_by_one: 'Obliga a la GPU a procesar estrictamente una petición a la vez en FIFO',
          },
          successFeedback: '¡Exacto! El desalojo por iteración elimina por completo las burbujas de cola ociosa!',
          hintFeedback: 'Compara Batching Estático (68% Burbujas!) vs Batching Continuo (6%)!',
        },
      },
      intermediate: {
        summary:
          'El batching estático con sesgo 10× desperdicia 68% de ranuras (466 tok/s)! Activa Batching Continuo para Waste <= 20% y Throughput >= 2,000 t/s.',
        codeLines: [
          '# Sustituir Olas Estáticas por Planificación por Iteración',
          'scheduler = ContinuousBatchScheduler(max_num_batched_tokens=2048)',
          'for step in engine_loop:',
          '    scheduler.evict_eos_and_admit_waiting()',
          'assert bubble_waste_pct <= 20 and throughput_tok_s >= 2000',
          '# Multiplica >5x el throughput inmediatamente!',
        ],
        challenge: {
          prompt:
            'Reventar Burbujas Estáticas: ¡68% de ranuras desperdiciadas! Activa Batching Continuo para Waste <= 20% y Throughput >= 2,000 t/s.',
          successFeedback: '¡Adiós burbujas! El planificador continuo superó los 2,300 tok/s.',
          hintFeedback: 'Cambia Modo de Planificador a Batching Continuo por Iteración.',
        },
      },
      advanced: {
        summary:
          'Batching estático sin chunked prefill y presupuesto 512 frena a 284 tok/s y 145 ms P99! Activa Continuo + Chunked Prefill + 2048–6144 Tok/Iter para BATCHING OPTIMAL.',
        codeLines: [
          '# Ajuste Producción vLLM / Sarathi-Serve Staff',
          'cfg = EngineArgs(enable_chunked_prefill=True, max_num_batched_tokens=4096)',
          '# Empaqueta chunks 512-tok junto a decodes activos!',
          'assert bubble_waste_pct <= 8 and p99_itl_ms <= 30.0',
          'assert throughput_tok_s >= 2500',
          '# 2,841 tok/s · 24.0 ms P99 ITL · 6% Burbujas · BATCHING OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Maestría Planificador Staff: Corrige bloqueos de 145 ms y 284 t/s hasta BATCHING OPTIMAL (Throughput >= 2,500 t/s, P99 ITL <= 30 ms)!',
          successFeedback: '¡Continuous batching dominado! Chunked prefill + 2048–6144 presupuesto lograron 2,841 t/s a 24 ms P99!',
          hintFeedback: 'Activa Batching Continuo, Chunked Prefill (512-tok) y Máx. Tokens entre 2048 y 6144.',
        },
      },
    },
  },
  'paged-attention': {
    title: 'PagedAttention y Tablas de Bloques',
    summary:
      'Observa una Tabla de Bloques virtual 3D estilo SO distribuir páginas KV de 16 tokens en HBM: reduce la fragmentación de 68% a 3.5% y comparte prefijos Copy-on-Write.',
    params: {
      kvAllocMode: {
        label: 'Asignador KV-Cache',
        options: { 0: 'Contiguo Max-Len (68% Desperdicio!)', 1: 'PagedAttention Bloques Virtuales' },
      },
      blockSizeTok: {
        label: 'Tamaño de Página KV',
        options: { 0: '16 Tokens / Página (3.5% Waste)', 1: '256 Tokens / Página (24% Waste)' },
      },
      prefixCow: {
        label: 'Prefijos Compartidos Copy-on-Write',
        options: { 0: 'No (Duplicar Prompts)', 1: 'Sí (Páginas Compartidas Ref-Count)' },
      },
      concurrentReqs: { label: 'Peticiones Concurrentes Activas' },
    },
    architecture: {
      title: 'vLLM PagedAttention: Bloques Lógicos → Tabla de Bloques → Pool Físico HBM + CoW',
      nodes: {
        logical: { label: 'Vistas KV Lógicas', role: 'Índice contiguo de tokens por petición' },
        table: { label: 'Tabla de Bloques', role: 'Mapea página lógica i → marco físico HBM' },
        pool: { label: 'Pool Físico 16-Tok', role: 'Asignación bajo demanda · 3.5% residuo' },
        cow: { label: 'Copy-on-Write Prefijo', role: 'Comparte prompts de sistema con ref-count' },
        eval: { label: '122 Lote Máx (5.5×)', role: 'Cero frag externa · 42% ahorro prefijos' },
      },
    },
    tiers: {
      basic: {
        summary:
          'PagedAttention aplica memoria virtual de SO al KV-cache: divide cada secuencia en bloques fijos de 16 tokens no contiguos en HBM, bajando el desperdicio de 68% a <4%.',
        codeLines: [
          '# PagedAttention: Paginación virtual SO + Prefijos Copy-on-Write',
          'block_table[req_id] = [phys_shared_p0, phys_shared_p1, alloc_free_block()]',
          'for logical_blk, phys_id in enumerate(block_table[req_id]):',
          '    k_blk, v_blk = physical_kv_pool[phys_id]  # Lectura no contigua!',
          '    attn_out = paged_attention_kernel(q, k_blk, v_blk)',
          '# Reduce fragmentación KV 68% -> 3.5% y habilita lotes 5.5x mayores!',
        ],
        challenge: {
          prompt:
            '¿Cómo elimina PagedAttention el ~68% de desperdicio de memoria KV de la preasignación contigua?',
          choices: {
            virtual_pages: 'Divide el KV-cache en páginas pequeñas fijas asignadas bajo demanda vía tabla de bloques, eliminando colas reservadas y fragmentación externa',
            shrink_heads: 'Elimina el 70% de las cabezas de atención antes de servir',
            disk_swap: 'Escribe los vectores KV de cada token en SSD en vez de HBM',
          },
          successFeedback: '¡Diana! Las tablas virtuales eliminan fragmentación Y permiten compartir prefijos Copy-on-Write!',
          hintFeedback: 'Compara Contiguo Max-Len (68% Desperdicio!) vs PagedAttention (3.5%)!',
        },
      },
      intermediate: {
        summary:
          'La asignación contigua topea en 22 y da OOM con 32 peticiones! Cambia a PagedAttention (16-tok) para Pool Healthy y Waste <= 5%.',
        codeLines: [
          '# Pasar de Preasignación Contigua -> PagedAttention (páginas 16-tok)',
          'kv_mgr = PagedBlockManager(block_size=16, num_gpu_blocks=4096)',
          'for req in active_32_reqs:',
          '    kv_mgr.allocate_on_demand(req)  # Asigna solo marcos 16-tok usados',
          'assert not kv_oom and frag_waste_pct <= 5.0',
          '# Sube lote máximo 22 -> 84+ en la misma GPU VRAM!',
        ],
        challenge: {
          prompt:
            'Curar OOM KV Contiguo: ¡32 peticiones desbordaron 22 ranuras! Activa PagedAttention para KV Pool = Healthy y Waste <= 5%.',
          successFeedback: '¡Fragmentación KV resuelta! Marcos de 16 tokens absorbieron las 32 peticiones con 3.5% residuo.',
          hintFeedback: 'Cambia Asignador KV-Cache a PagedAttention Bloques Virtuales (mantén 16 Tokens / Página).',
        },
      },
      advanced: {
        summary:
          '96 agentes concurrentes desbordan la asignación contigua y bloques de 256 tokens! Mantén Concurrentes >= 96 y activa PagedAttention + 16-Tok + Copy-on-Write para PAGED OPTIMAL.',
        codeLines: [
          '# Pool KV 96-Agentes Staff (Páginas 16-Tok + Prefix CoW)',
          'cfg = CacheConfig(block_size=16, enable_prefix_caching=True)',
          'pool = PagedKVPool(cfg)  # Comparte páginas del prompt 4K por ref-count',
          'assert concurrent_reqs >= 96 and max_batch >= 120 and frag_waste <= 4.0',
          '# 122 Lote Máx · 3.5% Frag · 42% Ahorro Prefijo · PAGED OPTIMAL!',
          'assert status == "PAGED OPTIMAL"',
        ],
        challenge: {
          prompt:
            'Concurrencia 96-Agentes Staff: Mantén Concurrentes >= 96 y logra PAGED OPTIMAL (KV Pool Healthy, Waste <= 4%)!',
          successFeedback: '¡PagedAttention dominado! Marcos de 16 tokens + prefijos CoW soportan 122 agentes limpios!',
          hintFeedback: 'Mantén Concurrentes >= 96; activa PagedAttention, 16 Tokens / Página y Copy-on-Write.',
        },
      },
    },
  },
  'speculative-decoding': {
    title: 'Decodificación Especulativa y Verificación',
    summary:
      'Observa un borrador rápido 3D proponer γ tokens verificados en un solo paso paralelo del modelo objetivo: alcanza 2.76× de aceleración matemáticamente sin pérdidas.',
    params: {
      draftPolicy: {
        label: 'Modelo Borrador (Draft)',
        options: { 0: 'Ninguno (Autorregresivo 1.0×)', 1: 'Borrador Débil Desalineado (α = 0.25)', 2: 'Borrador Alineado / EAGLE (α = 0.82)' },
      },
      gammaK: { label: 'Anticipación Especulativa (γ)' },
      exactVerify: {
        label: 'Muestreo de Verificación',
        options: { 0: 'Aproximación Greedy (Deriva!)', 1: 'Rechazo Modificado Exacto' },
      },
    },
    architecture: {
      title: 'Decodificación Especulativa Sin Pérdidas: Draft γ → 1 Paso Paralelo Objetivo → Rechazo Exacto',
      nodes: {
        draft: { label: 'Draft Alineado (γ=5)', role: 'Modelo rápido/EAGLE propone 5 tokens' },
        target: { label: '1× Verificación Paralela', role: 'Evalúa γ+1 posiciones en 1 barrido HBM' },
        verify: { label: 'Puerta Rechazo Exacto', role: 'Acepta min(1, p/q) — 0% deriva calidad' },
        bonus: { label: 'Token Bono Gratis', role: 'Emite 3.87 tokens esperados por paso' },
        eval: { label: '2.76× Sin Pérdidas', role: 'Distribución exacta p(x) garantizada' },
      },
    },
    tiers: {
      basic: {
        summary:
          'La decodificación especulativa aprovecha los FLOPs libres del decode: un borrador rápido propone γ tokens y el objetivo los verifica todos en UN paso paralelo con rechazo exacto.',
        codeLines: [
          '# Decodificación Especulativa Sin Pérdidas con Rechazo Exacto',
          'draft_toks, q = draft_model.propose(ctx, gamma=5)',
          'p = target_model.forward_parallel(ctx + draft_toks)  # 1 barrido HBM!',
          'for x_i, p_i, q_i in zip(draft_toks, p, q):',
          '    if rand() < min(1.0, p_i[x_i] / q_i[x_i]): accept(x_i)',
          '    else: emit(sample(norm(relu(p_i - q_i)))); break  # Exacto p(x)!',
        ],
        challenge: {
          prompt:
            '¿Por qué la Decodificación Especulativa acelera un LLM 70B en 2.5–3× con CERO degradación matemática en la calidad?',
          choices: {
            parallel_verify: 'Verificar γ tokens en paralelo usa el mismo barrido HBM que 1 token, y el muestreo de rechazo modificado garantiza la distribución exacta p(x)',
            lower_precision: 'Convierte el modelo objetivo a pesos binarios de 1 bit en cada paso',
            skip_target: 'Solo ejecuta el modelo objetivo una vez cada 100 tokens sin verificar',
          },
          successFeedback: '¡Exacto! La verificación paralela llena los Tensor Cores ociosos y el rechazo exacto conserva p(x)!',
          hintFeedback: 'Compara Autorregresivo 1.0× vs Borrador Alineado γ=5 + Rechazo Exacto (2.76× Sin Pérdidas)!',
        },
      },
      intermediate: {
        summary:
          'El decode autorregresivo se atasca en 1.0×! Activa el Borrador Alineado con Rechazo Exacto para alcanzar >= 2.2× sin pérdidas.',
        codeLines: [
          '# Activar Especulación con Borrador Alineado (EAGLE / Draft 1B)',
          'engine = SpeculativeEngine(target="70B", draft="EAGLE-70B", gamma=5)',
          'out = engine.generate(prompt, exact_rejection=True)',
          'assert out.lossless and out.wall_speedup_x >= 2.2',
          '# Latencia interactiva casi 3x más rápida en flujo único!',
          'print(f"Lossless Speedup={out.wall_speedup_x}x")',
        ],
        challenge: {
          prompt:
            'Romper el Muro 1.0×: Activa decodificación especulativa alineada para Exact Target = Lossless y Wall Speedup >= 2.2×.',
          successFeedback: '¡Aceleración especulativa activa! Superaste 2.5× sin pérdidas matemáticas.',
          hintFeedback: 'Cambia Modelo Borrador a Borrador Alineado / EAGLE (α = 0.82) y mantén Rechazo Exacto.',
        },
      },
      advanced: {
        summary:
          'Un borrador débil (α=0.25) con γ=12 y verificación aproximada causa deriva Y frena a 0.68×! Ajusta a Borrador Alineado, γ=4–7 y Rechazo Exacto para SPECULATIVE OPTIMAL.',
        codeLines: [
          '# Ajuste Especulativo Staff: Punto Dulce γ=5 + Rechazo Exacto',
          'alpha = measure_draft_acceptance(draft, target)  # Debe ser >= 0.75!',
          'gamma_opt = argmax_k(expected_tokens(alpha, k) / (1 + k * c_draft))',
          'assert gamma_opt in range(4, 8) and exact_rejection is True',
          'assert wall_speedup_x >= 2.6 and lossless is True',
          '# 2.76x Speedup · 3.87 E[Tok/Step] · Lossless · SPECULATIVE OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Ajuste Especulativo Staff: Corrige freno 0.68× y deriva hasta SPECULATIVE OPTIMAL (Lossless, Wall Speedup >= 2.6×)!',
          successFeedback: '¡Decodificación especulativa dominada! Draft alineado + γ=4–7 + rechazo exacto lograron 2.76×!',
          hintFeedback: 'Elige Borrador Alineado / EAGLE, Rechazo Exacto y ajusta γ entre 4 y 7.',
        },
      },
    },
  },
  'latency-throughput-routing': {
    title: 'Latencia vs. Rendimiento y Enrutamiento',
    summary:
      'Navega la frontera de Pareto 3D: combina caché semántica, cascada 8B→70B, autoescalado por cola KV y batching en el codo para reducir costos 6.8× bajo SLA.',
    params: {
      routingTier: {
        label: 'Estrategia de Enrutamiento',
        options: { 0: 'Todo el Tráfico → 70B ($2.85/1M)', 1: 'Router Complejidad + Cascada 8B→70B' },
      },
      semanticCache: {
        label: 'Caché Semántica y Prefijos',
        options: { 0: 'No (Recalcular Cada Consulta)', 1: 'Caché Semántica + Prefijos' },
      },
      autoscaleMetric: {
        label: 'Señal de Autoescalado',
        options: { 0: 'CPU Host % (Ciego a Cola KV!)', 1: 'KV-Cache % + Profundidad Cola' },
      },
      targetBatch: { label: 'Lote Objetivo de Operación' },
    },
    architecture: {
      title: 'Gateway LLM Pareto: Caché Semántica → Cascada 8B→70B → Codo Lote → Autoescalado KV',
      nodes: {
        cache: { label: 'Caché Semántica', role: '32% aciertos instantáneos en <15ms y $0 GPU' },
        router: { label: 'Router Complejidad', role: 'Envía 75% fáciles al nivel rápido 8B' },
        cascade: { label: 'Cascada 8B→70B', role: 'Escala respuestas inciertas hacia 70B' },
        scale: { label: 'Autoescalador KV', role: 'Escala réplicas al 75% KV antes del SLA' },
        eval: { label: '$0.42/1M · 87ms P95', role: '6.8× más barato · 96% calidad · SLA PASS' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Un gateway LLM de producción desplaza la frontera de Pareto: caché semántica para repetidos, cascada 8B→70B para ahorrar ~80% y autoescalado basado en KV-cache.',
        codeLines: [
          '# Gateway LLM Óptimo de Pareto: Caché Semántica + Cascada 8B->70B',
          'if (hit := semantic_cache.lookup(query, sim>=0.96)): return hit',
          'ans, conf = fast_8b_pool.generate_with_logprob(query)',
          'if conf < 0.82: ans = frontier_70b_pool.generate(query)  # Cascada!',
          'autoscale_on(metrics=["gpu_kv_cache_pct", "num_waiting_reqs"])',
          '# Baja costo $2.85 -> $0.42 / 1M tok a 87ms P95 y 96% calidad!',
        ],
        challenge: {
          prompt:
            '¿Cómo recorta ~6× el costo un gateway LLM en producción manteniendo latencia P95 bajo 250 ms y calidad ~96%?',
          choices: {
            cascade_cache: 'Combina caché semántica/prefijos con una cascada 8B→70B por confianza y autoescala según uso KV-cache + cola',
            always_largest: 'Fuerza el 100% de las consultas a un modelo 70B con lote 128',
            cpu_autoscale: 'Desactiva caché y escala pods GPU únicamente cuando la CPU supera 90%',
          },
          successFeedback: '¡Exacto! Caché + cascada 8B→70B + autoescalado KV desplazan toda la frontera de Pareto!',
          hintFeedback: 'Compara Todo → 70B ($2.85/1M) vs Router Complejidad + Caché Semántica ($0.42/1M)!',
        },
      },
      intermediate: {
        summary:
          'Enviar 100% a 70B en lote 64 cuesta $2.85/1M Y rompe el SLA de 250 ms (646 ms)! Activa Enrutamiento en Cascada y baja Lote <= 32 para pasar SLA bajo $0.70/1M.',
        codeLines: [
          '# Bajar Costo 5x y Restaurar SLA 250ms TTFT con Cascada + Codo',
          'gateway = Router(fast_tier="8B", fallback="70B", conf_thresh=0.82)',
          'pool.set_target_batch(24)  # Mantenerse antes del codo P95!',
          'assert cost_per_1m_usd <= 0.70 and p95_ttft_ms <= 250',
          '# Mantiene 96% calidad recortando ~80% del gasto GPU!',
          'print(f"Cost=${cost_per_1m_usd}/1M, P95={p95_ttft_ms}ms")',
        ],
        challenge: {
          prompt:
            'Corregir Gasto $2.85/1M y SLA: Activa cascada y ajusta lote para Cost <= $0.70/1M y 250ms SLA = PASS.',
          successFeedback: '¡SLA restaurado y costo recortado! Cascada + lote óptimo bajaron de $0.70/1M.',
          hintFeedback: 'Activa Router Complejidad + Cascada 8B→70B y reduce Lote Objetivo <= 32.',
        },
      },
      advanced: {
        summary:
          'Solo 70B + sin caché + autoescalado CPU + lote 64 dispara P95 a 926 ms y $2.85/1M! Activa las 4 palancas (Cascada, Caché Semántica, Autoescalado KV, Lote <= 32) para PARETO OPTIMAL.',
        codeLines: [
          '# Gateway LLM Global Staff (PARETO OPTIMAL: $0.42/1M · 87ms P95)',
          'gw = LLMGateway(cache="semantic+prefix", cascade="8B->70B")',
          'hpa = Autoscaler(metric="vllm:gpu_cache_usage_perc", target=0.75)',
          'gw.set_batch_knee(24)  # Evita el precipicio de colas >32',
          'assert cost_per_1m_usd <= 0.50 and p95_ttft_ms <= 180',
          '# $0.42/1M · 87ms P95 TTFT · 96% Calidad · PARETO OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Frontera Pareto Staff: Corrige cuello CPU 926 ms y $2.85/1M hasta PARETO OPTIMAL (Cost <= $0.50/1M, P95 TTFT <= 180 ms)!',
          successFeedback: '¡Frontera Pareto dominada! Cascada + caché + autoescalado KV + lote <= 32 lograron $0.42/1M y 87 ms!',
          hintFeedback: 'Activa Cascada 8B→70B, Caché Semántica, Autoescalado KV-Cache % + Cola y Lote <= 32.',
        },
      },
    },
  },
};
