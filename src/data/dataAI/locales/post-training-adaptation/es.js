export default {
  'sft-instruction-formatting': {
    title: 'Fine-Tuning Supervisado (SFT)',
    summary:
      'Inspecciona flujos 3D de tokens de chat: enmascara los prompts del usuario a -100, empaqueta turnos con atención diagonal por bloques y detén el olvido catastrófico.',
    params: {
      promptLossMask: {
        label: 'Máscara de Pérdida en Prompt',
        options: { 0: 'Sin máscara (Entrena en Prompt!)', 1: 'Máscara Solo-Asistente' },
      },
      seqPacking: {
        label: 'Empaquetado de Secuencias',
        options: { 0: 'Lotes con Padding (38% Util)', 1: 'Empaquetado + Máscara Bloque-Diag' },
      },
      epochs: { label: 'Épocas SFT' },
      dataQuality: {
        label: 'Curación de Datos',
        options: { 0: 'Scrape Web Ruidoso 500K', 1: '10K Oro Curado (LIMA)' },
      },
    },
    architecture: {
      title: 'Pipeline SFT de Producción: Máscara Asistente (-100) + Empaquetado Bloque-Diagonal',
      nodes: {
        tmpl: { label: 'Turnos ChatML Curados', role: '10K pares diversos y verificados' },
        mask: { label: 'Máscara Prompt (-100)', role: 'Anula pérdida sobre prompts del usuario' },
        pack: { label: 'Packing Bloque-Diag', role: '94% uso GPU sin fuga entre documentos' },
        step: { label: '2–3 Épocas Coseno', role: 'Evita memorización y deriva de olvido' },
        eval: { label: '96% SFT Alineado', role: 'Alta precisión · <= 4% olvido base' },
      },
    },
    tiers: {
      basic: {
        summary:
          'SFT alinea un LLM base a plantillas de chat calculando la pérdida cross-entropy SOLO sobre tokens de respuesta del asistente (enmascarando el prompt a -100).',
        codeLines: [
          '# Fine-Tuning Supervisado con máscara solo-asistente (-100)',
          'tokens = tokenizer.apply_chat_template(messages, tokenize=True)',
          'labels = tokens.clone()',
          'labels[:assistant_start_idx] = -100  # Ignorar prompt en pérdida CE!',
          'loss = F.cross_entropy(logits[:, :-1], labels[:, 1:], ignore_index=-100)',
          '# Entrena estilo y formato sin memorizar las preguntas del usuario!',
        ],
        challenge: {
          prompt:
            '¿Por qué los pipelines SFT en producción enmascaran los tokens de prompt con `ignore_index = -100` en la pérdida cross-entropy?',
          choices: {
            assistant_mask: 'Para que los gradientes enseñen a generar respuestas del asistente en lugar de desperdiciar capacidad prediciendo prompts del usuario',
            more_epochs: 'Porque enmascarar prompts permite entrenar 50 épocas sin sobreajuste',
            zero_pad: 'Porque los transformers no pueden calcular atención sobre tokens con etiqueta -100',
          },
          successFeedback: '¡Exacto! El prompt sigue visible en la atención, mientras los gradientes se enfocan 100% en las respuestas!',
          hintFeedback: 'Compara Sin máscara (PROMPT LEAKAGE!) vs Máscara Solo-Asistente en el flujo 3D!',
        },
      },
      intermediate: {
        summary:
          'Los prompts sin máscara y el padding desperdician 82% del cómputo (38% uso GPU)! Activa Máscara Solo-Asistente y Empaquetado Bloque-Diagonal.',
        codeLines: [
          '# Eliminar 62% de desperdicio de padding con FlashAttention varlen',
          'packed_ids, cu_seqlens = pack_samples_to_max_len(dataset, max_len=4096)',
          'out = flash_attn_varlen_func(q, k, v, cu_seqlens, causal=True)',
          '# cu_seqlens bloque-diagonal evita fugas de atención entre muestras!',
          'loss = masked_assistant_ce_loss(out, packed_labels, ignore_index=-100)',
          '# Sube utilización de GPU de 38% -> 94% con gradientes limpios!',
        ],
        challenge: {
          prompt:
            'Corregir Eficiencia SFT: Sin máscara + Padding alcanzó solo 38% GPU! Logra GPU Util >= 90% e Instruct Acc >= 90%.',
          successFeedback: '¡SFT empaquetado activo! 94% uso GPU sin fuga de pérdida en prompts.',
          hintFeedback: 'Activa Máscara Solo-Asistente y Empaquetado + Máscara Bloque-Diag.',
        },
      },
      advanced: {
        summary:
          'Un scrape ruidoso de 500K durante 9 épocas sin máscara ni packing causa 68% de olvido catastrófico! Cura a 10K Oro, enmascara, empaqueta y limita a 2–3 épocas.',
        codeLines: [
          '# Receta SFT Staff (Calidad LIMA + Varlen Packing + Parada Coseno)',
          'ds = filter_dedupe_gold_sft(raw_500k, target_n=10_000)',
          'cfg = SFTConfig(packing=True, assistant_only_loss=True, num_epochs=3)',
          'trainer = SFTTrainer(model, train_dataset=ds, args=cfg, lr=2e-5)',
          'assert metrics.gpu_util >= 90 and metrics.forgetting_pct <= 8',
          '# 96% Instruct Acc · 94% GPU Util · 4% Olvido · SFT OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Rescate SFT Staff: Corrige el desastre de olvido en 9 épocas hasta SFT OPTIMAL (Instruct >= 92%, Forgetting <= 8%, GPU Util >= 90%)!',
          successFeedback: '¡SFT dominado! Datos oro + máscara asistente + packing + 2–3 épocas lograron 96% y 4% olvido!',
          hintFeedback: 'Activa Máscara Solo-Asistente, Empaquetado Bloque-Diag, 10K Oro Curado y baja Épocas a 2–3.',
        },
      },
    },
  },
  'lora-geometry': {
    title: 'Geometría de Adaptadores LoRA',
    summary:
      'Visualiza una matriz base congelada W₀ junto al cuello de botella A → B de bajo rango: ajusta rango r, capas lineales, escala α/r y fusión sin latencia.',
    params: {
      rankR: {
        label: 'Rango del Adaptador r',
        options: { 0: 'Rango r = 1 (Subajuste)', 1: 'Rango r = 16 (Óptimo)', 2: 'Rango r = 128 (Pesado)', 3: 'Full Fine-Tune (100% W)' },
      },
      targetModules: {
        label: 'Proyecciones Objetivo',
        options: { 0: 'Solo Atención Q / V', 1: 'Todas las Lineales (Attn + MLP)' },
      },
      alphaRatio: {
        label: 'Factor de Escala α / r',
        options: { 0: 'α/r = 0.125 (Débil)', 1: 'α/r = 2.0 (Equilibrado)', 2: 'α/r = 16.0 (Diverge!)' },
      },
      mergeWeights: {
        label: 'Fusión en Despliegue',
        options: { 0: 'Rama Separada (+18%)', 1: 'Fusionado W₀ + BA (0% Extra)' },
      },
    },
    architecture: {
      title: 'Adaptación LoRA de Bajo Rango: W₀ Congelado + (α/r)·B·A → Fusión Latencia Cero',
      nodes: {
        frozen: { label: 'Base Congelada W₀', role: 'Pesos 4096×4096 · 0 RAM de optimizador' },
        loraA: { label: 'Down-Proj A (r×d)', role: 'Init Gaussiana proyecta a núcleo rango 16' },
        loraB: { label: 'Up-Proj B (d×r)', role: 'Init cero en todas las capas Attn + MLP' },
        scale: { label: 'Haz de Escala (α/r)', role: 'α=32, r=16 estabiliza actualizaciones' },
        merge: { label: "W' Fusionado (0% +ms)", role: 'Pliega BA en W₀ con cero latencia extra' },
      },
    },
    tiers: {
      basic: {
        summary:
          'LoRA congela W₀ y aprende una actualización compacta ΔW = (α/r)·B·A (r ≪ d), reduciendo parámetros entrenables ~99% y fusionándose en W₀ sin latencia.',
        codeLines: [
          '# Forward LoRA + fusión de pesos con sobrecarga cero',
          'A = nn.Parameter(torch.randn(r, d_in) * (1 / r**0.5))',
          'B = nn.Parameter(torch.zeros(d_out, r))  # Init cero -> ΔW=0 en paso 0',
          'y = F.linear(x, W0) + (alpha / r) * F.linear(F.linear(x, A), B)',
          'W_merged = W0 + (alpha / r) * (B @ A)   # Un solo matmul en inferencia!',
          '# 0.88% entrenables · 21.5 GB VRAM · 0% sobrecarga inferencia!',
        ],
        challenge: {
          prompt:
            '¿Cómo logra LoRA una calidad cercana al fine-tuning completo con < 1% de parámetros y 0% de latencia extra en inferencia?',
          choices: {
            low_rank_ba: 'Congela W₀, entrena factores de bajo rango B·A (r ≪ d) en capas lineales y pliega (α/r)BA dentro de W₀ antes de servir',
            prune_w: 'Elimina permanentemente el 99% de los pesos dentro de W₀ al entrenar',
            extra_layers: 'Añade 16 bloques transformer secuenciales adicionales en inferencia',
          },
          successFeedback: '¡Diana! La factorización de bajo rango ahorra VRAM del optimizador y se pliega en W₀ sin matmuls extra!',
          hintFeedback: 'Compara Full Fine-Tune (112 GB VRAM!) vs Rango r=16 + Fusionado (21.5 GB, +0% latencia)!',
        },
      },
      intermediate: {
        summary:
          'Full Fine-Tuning exige 112 GB de VRAM para un modelo 7B! Cambia a LoRA r=16 en Todas las Lineales (Attn + MLP) para <= 26 GB y calidad >= 90%.',
        codeLines: [
          '# Sustituir 112 GB Full FT por LoRA All-Linear (r=16, alpha=32)',
          'cfg = LoraConfig(',
          '    r=16, lora_alpha=32, lora_dropout=0.05,',
          '    target_modules=["q_proj","k_proj","v_proj","o_proj","gate_proj","up_proj","down_proj"]',
          ')',
          '# Reduce VRAM 112 GB -> 21.5 GB igualando precisión Full-FT!',
        ],
        challenge: {
          prompt:
            'Resolver OOM de Full-FT: ¡112 GB desbordan una GPU! Cambia a LoRA en Todas las Lineales para VRAM <= 26 GB y Calidad >= 90%.',
          successFeedback: '¡VRAM reducida 5×! LoRA all-linear cabe en una GPU de 24 GB con 97% de calidad.',
          hintFeedback: 'Configura Rango r = 16 y Proyecciones Objetivo en Todas las Lineales (Attn + MLP).',
        },
      },
      advanced: {
        summary:
          'Rango r=1 solo en Q/V con α/r = 16.0 y rama sin fusionar diverge y suma +18% de latencia! Ajusta a r=16, Todas las Lineales, α/r=2.0 y Fusionado W₀ + BA.',
        codeLines: [
          '# Ajuste Producción LoRA Staff y Verificación de Fusión',
          'model = get_peft_model(base, LoraConfig(r=16, lora_alpha=32, target_modules="all-linear"))',
          'trainer.train()  # alpha/r = 2.0 equilibrado evita divergencia',
          'merged_model = model.merge_and_unload()  # W\' = W0 + 2.0 * (B @ A)',
          'assert infer_overhead_pct == 0 and adapt_quality >= 95',
          '# 97% Calidad · 0.88% Entrenables · 21.5 GB VRAM · 0% Sobrecarga!',
        ],
        challenge: {
          prompt:
            'Estabilización LoRA Staff: Corrige divergencia r=1 + 18% latencia hasta LORA OPTIMAL (Calidad >= 95%, +ms = +0%, VRAM <= 26 GB)!',
          successFeedback: '¡Geometría LoRA dominada! r=16 all-linear + α/r=2.0 + fusión lograron 97% y 0% latencia extra!',
          hintFeedback: 'Elige Rango r = 16, Todas las Lineales, α/r = 2.0 y Fusionado W₀ + BA.',
        },
      },
    },
  },
  'qlora-nf4': {
    title: 'QLoRA, NF4 y Ajuste Eficiente en Memoria',
    summary:
      'Ajusta un LLM 70B en una sola GPU de 48 GB: explora cuantiles Gaussianos 4-bit NormalFloat (NF4), Doble Cuantización, Paged 8-bit AdamW y checkpointing.',
    params: {
      basePrecision: {
        label: 'Cuantización de Pesos Base',
        options: { 0: 'Base FP16 (140 GB OOM!)', 1: 'INT4 Uniforme (Recortado!)', 2: 'NF4 NormalFloat (Gaussiano)' },
      },
      doubleQuant: {
        label: 'Doble Cuantización',
        options: { 0: 'No (Escalas FP32)', 1: 'Sí (Escalas FP8)' },
      },
      pagedOptim: {
        label: 'Paginación del Optimizador',
        options: { 0: 'AdamW Estándar (Picos!)', 1: 'Paged 8-bit AdamW' },
      },
      gradCheckpoint: {
        label: 'Checkpointing de Activaciones',
        options: { 0: 'No (22 GB Activaciones)', 1: 'Sí (2.6 GB Checkpoints)' },
      },
    },
    architecture: {
      title: 'Stack QLoRA 70B-en-48GB: Almacenaje NF4 + Doble Quant + Cómputo BF16 + Paged Optim',
      nodes: {
        nf4: { label: 'Base NF4 4-Bit', role: 'Bins Gaussianos equiprobables · 99.2% FP16' },
        dq: { label: 'Doble Quant (FP8)', role: 'Comprime escalas de bloque (ahorra 2.4 GB)' },
        dequant: { label: 'LoRA Cómputo BF16', role: 'Descuantiza al vuelo para matmuls precisos' },
        paged: { label: 'Paged 8-Bit AdamW', role: 'Descarga picos a CPU + checkpointing' },
        vram: { label: '40.8 GB / 48 GB OK', role: 'Entrena 70B limpiamente en 1 sola GPU' },
      },
    },
    tiers: {
      basic: {
        summary:
          'QLoRA almacena la base congelada en 4-bit NormalFloat (NF4), descuantiza al vuelo a BF16 al calcular y entrena adaptadores LoRA en BF16.',
        codeLines: [
          '# Receta QLoRA 70B en 1 GPU (NF4 + Doble Quant + Paged AdamW)',
          'bnb_cfg = BitsAndBytesConfig(',
          '    load_in_4bit=True, bnb_4bit_quant_type="nf4",',
          '    bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16',
          ')',
          '# Fine-tuning de 70B en 40.8 GB VRAM con 99.2% retención FP16!',
        ],
        challenge: {
          prompt:
            '¿Por qué 4-bit NormalFloat (NF4) conserva ~99% de la calidad FP16 mientras INT4 uniforme pierde ~12%?',
          choices: {
            gaussian_bins: 'Los pesos preentrenados siguen una distribución normal centrada en cero, por lo que NF4 ubica sus 16 bins en cuantiles Gaussianos equiprobables',
            drop_weights: 'NF4 pone a cero permanentemente el 50% más pequeño de los pesos',
            fp64_scales: 'NF4 guarda en secreto cada peso en flotante de 64 bits en RAM CPU',
          },
          successFeedback: '¡Exacto! Los bins Gaussianos equiprobables concentran precisión donde realmente viven los pesos!',
          hintFeedback: 'Compara INT4 Uniforme (87.4%) vs NF4 NormalFloat (99.2%) en la campana 3D!',
        },
      },
      intermediate: {
        summary:
          'FP16 para 70B requiere 178.5 GB de VRAM! Activa cuantización 4-bit, Paged 8-bit AdamW y Checkpointing de Activaciones para caber bajo 48 GB.',
        codeLines: [
          '# Reducir 70B de 178.5 GB -> < 48 GB en una sola GPU',
          'model = AutoModelForCausalLM.from_pretrained(id, quantization_config=bnb_cfg)',
          'model.gradient_checkpointing_enable()',
          'args = TrainingArguments(optim="paged_adamw_8bit", bf16=True)',
          'assert peak_vram_gb <= 48.0',
          '# Una sola GPU de 48 GB ahora ajusta un LLM 70B sin OOM!',
        ],
        challenge: {
          prompt:
            'Vencer el muro de 48 GB: ¡178.5 GB provocó CUDA OOM! Configura 4-bit + ahorros de memoria para 70B VRAM <= 48 GB.',
          successFeedback: '¡70B cabe en 1 GPU! Bajaste el consumo bajo el techo de 48 GB.',
          hintFeedback: 'Cambia Precisión Base a NF4 NormalFloat y activa Paged 8-bit AdamW y Checkpointing.',
        },
      },
      advanced: {
        summary:
          'INT4 uniforme sin Doble Quant, Paged Optim ni Checkpointing dispara 76 GB OOM y recorta precisión a 87.4%! Activa los 4 pilares QLoRA hasta QLORA OPTIMAL.',
        codeLines: [
          '# Stack QLoRA Completo Staff (NF4 + Doble Quant + Paged + Checkpoint)',
          'assert bnb_cfg.bnb_4bit_quant_type == "nf4" and bnb_cfg.bnb_4bit_use_double_quant',
          'assert optim == "paged_adamw_8bit" and model.is_gradient_checkpointing',
          'trainer.train()  # Descuantiza NF4 -> BF16 por bloque matmul',
          'assert peak_vram_gb <= 42.0 and fp16_retention_pct >= 99.0',
          '# 40.8 GB VRAM · 99.2% Retención FP16 · QLORA OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Maestría 70B 1-GPU Staff: Corrige recorte INT4 y 76 GB OOM hasta QLORA OPTIMAL (VRAM <= 42 GB, Retención FP16 >= 99%)!',
          successFeedback: '¡QLoRA dominado! NF4 + Doble Quant + Paged AdamW + Checkpointing lograron 40.8 GB y 99.2%!',
          hintFeedback: 'Activa NF4 NormalFloat, Doble Cuantización, Paged 8-bit AdamW y Checkpointing de Activaciones.',
        },
      },
    },
  },
  'rlhf-reward-models': {
    title: 'RLHF y Dinámica de Modelos de Recompensa',
    summary:
      'Observa un ancla KL 3D elástica sujetando la política PPO a π_ref: suéltala (β = 0) para ver la Ley de Goodhart donde sube la recompensa proxy mientras cae la calidad humana.',
    params: {
      klBeta: {
        label: 'Ancla de Penalización KL (β)',
        options: { 0: 'β = 0.0 (Sin Ancla KL!)', 1: 'β = 0.05 (Ancla Equilibrada)', 2: 'β = 1.0 (Política Congelada)' },
      },
      rmQuality: {
        label: 'Calibración del Modelo RM',
        options: { 0: 'RM Ruidoso con Sesgo de Longitud', 1: 'RM Bradley–Terry Sin Sesgo' },
      },
      ppoClip: {
        label: 'Recorte de Política PPO',
        options: { 0: 'Pasos Sin Recorte (Volátil!)', 1: 'Recorte PPO ε = 0.2' },
      },
      trainStepsK: { label: 'Pasos de Rollout RL (K)' },
    },
    architecture: {
      title: 'Pipeline RLHF PPO: RM Bradley–Terry Sin Sesgo + Política Recortada + Ancla KL',
      nodes: {
        pref: { label: 'Pares Sin Sesgo', role: 'Pares humanos y_w > y_l con control longitud' },
        rm: { label: 'RM Bradley–Terry', role: 'Puntúa respuestas candidatas r_φ(x, y)' },
        ppo: { label: 'Política PPO Clip', role: 'Recorte de región de confianza ε = 0.2' },
        kl: { label: 'Ancla β·KL(π||π₀)', role: 'Impide deriva Goodhart lejos de SFT' },
        human: { label: '95% Alineado Humano', role: 'Alta tasa de acierto · KL controlada ~3.9' },
      },
    },
    tiers: {
      basic: {
        summary:
          'RLHF entrena un modelo de recompensa Bradley–Terry sobre preferencias y optimiza la política con PPO anclada a π_ref mediante penalización KL contra el reward hacking.',
        codeLines: [
          '# Recompensa total RLHF = proxy menos ancla KL hacia π_ref congelado',
          'bt_loss = -F.logsigmoid(rm(x, y_win) - rm(x, y_lose)).mean()',
          'kl_div = (logp_policy - logp_ref).sum(dim=-1)',
          'total_reward = rm(x, y) - beta_kl * kl_div  # Escudo Goodhart!',
          'ppo_loss = -torch.min(ratio * adv, ratio.clamp(0.8, 1.2) * adv).mean()',
          '# Mantiene deriva KL ~3.9 nats y eleva calidad humana a 95%!',
        ],
        challenge: {
          prompt:
            '¿Por qué es esencial la penalización de divergencia KL `−β · KL(π_θ || π_ref)` durante la optimización PPO en RLHF?',
          choices: {
            kl_tether: 'Ancla la política cerca del SFT fluido para que PPO no explote puntos ciegos del modelo de recompensa (reward hacking)',
            higher_lr: 'Duplica la tasa de aprendizaje en cada paso para entrenar más rápido',
            zero_ref: 'Borra los pesos de referencia SFT para reiniciar desde ruido aleatorio',
          },
          successFeedback: '¡Exacto! Sin ancla KL, la recompensa proxy se dispara mientras la calidad humana real se desploma!',
          hintFeedback: 'Alterna Ancla KL entre β = 0.0 (REWARD HACKING!) y β = 0.05 (RLHF OPTIMAL)!',
        },
      },
      intermediate: {
        summary:
          'Con β = 0 durante 14K pasos, la deriva KL explota a 38.1 y cae en reward hacking! Reengancha el ancla equilibrada (β = 0.05) y modera los pasos.',
        codeLines: [
          '# Reenganchar ancla KL para frenar reward hacking de Goodhart',
          'beta_kl = 0.05  # Objetivo adaptativo KL <= 6.0 nats',
          'shaped_r = rm_score - beta_kl * (logp_pi - logp_ref)',
          'if kl_est > 6.0: beta_kl *= 1.5  # Parada temprana o refuerzo KL',
          'assert not reward_hacked and human_gold_score >= 88',
          '# Restaura alineación humana real sin perder señal de recompensa!',
        ],
        challenge: {
          prompt:
            'Detener Reward Hacking: ¡β = 0 disparó KL a 38.1! Logra Goodhart = Clean, KL Drift <= 8 y Human Gold >= 88%.',
          successFeedback: '¡Reward hacking detenido! El ancla KL controló la deriva y recuperó la calidad real.',
          hintFeedback: 'Ajusta Ancla KL a β = 0.05 y pasos de rollout moderados (4–10K).',
        },
      },
      advanced: {
        summary:
          'β = 0 + RM sesgado por longitud + PPO sin recorte en 16K pasos causa colapso total! Activa RM Sin Sesgo, PPO Clip ε=0.2, β=0.05 y 4–10K pasos.',
        codeLines: [
          '# Estabilización RLHF Staff: RM Sin Sesgo + PPO ε=0.2 + β=0.05',
          'rm = train_bradley_terry(pairs, length_penalty_debiased=True)',
          'cfg = PPOConfig(kl_coef=0.05, cliprange=0.2, target_kl=5.0)',
          'policy = run_ppo(sft_model, rm, cfg, max_steps_k=6)',
          'assert eval.human_gold >= 93 and eval.kl_drift <= 6.0',
          '# 95% Human Gold · KL 3.9 · Clean Goodhart · RLHF OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Recuperación RLHF Staff: Corrige RM sesgado + PPO sin recorte + β=0 hasta RLHF OPTIMAL (Human Gold >= 93%, KL <= 6.0)!',
          successFeedback: '¡Dinámica RLHF dominada! RM sin sesgo + recorte PPO + ancla KL equilibrada lograron 95%!',
          hintFeedback: 'Activa β = 0.05, RM Bradley–Terry Sin Sesgo, Recorte PPO ε = 0.2 y 4–10K pasos.',
        },
      },
    },
  },
  'dpo-grpo-alignment': {
    title: 'Alineación DPO y GRPO',
    summary:
      'Explora alineación sin crítico en 3D: compara PPO de 4 modelos con márgenes cerrados DPO y ventajas relativas de grupo GRPO sobre G trayectorias verificables.',
    params: {
      algoMode: {
        label: 'Algoritmo de Alineación',
        options: { 0: 'PPO + Crítico de Valor (4 Modelos)', 1: 'DPO (Pares Forma Cerrada)', 2: 'GRPO (RL Relativo por Grupo)' },
      },
      betaTemp: {
        label: 'Temperatura KL / Margen β',
        options: { 0: 'β = 0.01 (Colapso!)', 1: 'β = 0.1 (Equilibrado)', 2: 'β = 1.0 (Sub-Cambio)' },
      },
      groupSizeG: { label: 'Tamaño de Grupo GRPO (G)' },
      verifierOn: {
        label: 'Señal de Preferencia / Verificador',
        options: { 0: 'Etiquetas Ruidosas Sin Verificar', 1: 'Pares Limpios / Verificador Exacto' },
      },
    },
    architecture: {
      title: 'Alineación Sin Crítico: Recompensa Implícita DPO y RL Verificable GRPO',
      nodes: {
        rollout: { label: 'Grupo Rollout G = 8', role: 'Muestrea cadenas CoT diversas por prompt' },
        ref: { label: '2 Modelos VRAM (Sin Crítico)', role: 'Elimina LLM Crítico — 50% menos VRAM' },
        adv: { label: 'Norma Grupo A_i=(r-μ)/σ', role: 'Verificador exacto de código/mate evalúa' },
        loss: { label: 'Puerta β = 0.1 Estable', role: 'Evita colapso de verosimilitud vs π_ref' },
        eval: { label: '96% Ganancia Razon.', role: 'RL verificable resistente al hacking' },
      },
    },
    tiers: {
      basic: {
        summary:
          'DPO deriva una pérdida cerrada directa entre política y π_ref, mientras GRPO reemplaza al enorme Crítico PPO por ventajas normalizadas A_i = (r_i − μ)/σ en G rollouts.',
        codeLines: [
          '# Ventaja grupal sin crítico GRPO + pérdida cerrada DPO',
          'rewards = torch.tensor([exact_verifier(y) for y in group_rollouts])',
          'adv = (rewards - rewards.mean()) / (rewards.std() + 1e-8)',
          'dpo_margin = beta * ((logp_w - ref_w) - (logp_l - ref_l))',
          'dpo_loss = -F.logsigmoid(dpo_margin).mean()',
          '# Cero red Crítico -> 50% VRAM y 96% razonamiento verificable!',
        ],
        challenge: {
          prompt:
            '¿Qué cuello de botella arquitectónico clave del PPO-RLHF clásico eliminan tanto DPO como GRPO?',
          choices: {
            critic_free: 'Eliminan la red Crítico de Valor separada (reduciendo a la mitad la VRAM de alineación y la varianza del crítico)',
            no_ref_model: 'Eliminan las cabezas de atención del transformer durante el ajuste',
            supervised_only: 'Reemplazan el descenso de gradiente con tablas k-NN',
          },
          successFeedback: '¡Exacto! Quitar el Crítico de Valor reduce a la mitad la VRAM e impulsa modelos modernos de razonamiento con GRPO!',
          hintFeedback: 'Compara VRAM Models de PPO (4 Modelos) vs DPO / GRPO (2 Modelos)!',
        },
      },
      intermediate: {
        summary:
          'PPO de 4 modelos devora 2.1× VRAM! Cambia a DPO o GRPO sin crítico (2 modelos) manteniendo Razonamiento >= 85%.',
        codeLines: [
          '# Reemplazar PPO de 4 modelos por DPO o GRPO de 2 modelos',
          'cfg = GRPOConfig(num_generations=8, beta=0.1, bf16=True)',
          'trainer = GRPOTrainer(model, reward_funcs=[math_code_verifier], args=cfg)',
          'assert models_in_vram == 2  # Solo Política + Referencia congelada!',
          'assert eval.reasoning_gain_pct >= 85',
          '# Reduce VRAM a la mitad mientras eleva precisión de razonamiento!',
        ],
        challenge: {
          prompt:
            'Eliminar Crítico Pesado: ¡PPO requiere 4 modelos en VRAM! Logra VRAM Models = 2 y Reasoning >= 85%.',
          successFeedback: '¡Crítico eliminado! Redujiste la VRAM a la mitad con >= 85% en razonamiento.',
          hintFeedback: 'Cambia Algoritmo a DPO o GRPO (con Tamaño de Grupo G >= 8 para GRPO).',
        },
      },
      advanced: {
        summary:
          'GRPO con G = 2, β = 0.01 y recompensas ruidosas colapsa! Restaura Verificador Exacto, β = 0.1 y Grupo G >= 8 para GRPO OPTIMAL (96%).',
        codeLines: [
          '# Receta GRPO Staff de Razonamiento (G >= 8, β = 0.1, Verificador)',
          'rollouts = sample_group(policy, prompt, G=8, temp=0.9)',
          'r = [1.0 if unit_test_passes(y) else 0.0 for y in rollouts]',
          'A = (r - mean(r)) / (std(r) + 1e-8)  # Línea base estable con G >= 8',
          'loss = grpo_clipped_objective(policy, ref, rollouts, A, beta=0.1)',
          '# 96% Razonamiento · 2 Modelos VRAM · Margen Estable · GRPO OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Ajuste GRPO Staff: Corrige el colapso ruidoso G=2 hasta GRPO OPTIMAL (Reasoning >= 94%, VRAM Models = 2, Margin = Stable)!',
          successFeedback: '¡GRPO dominado! G >= 8 rollouts + verificador exacto + β=0.1 alcanzaron 96% sin crítico!',
          hintFeedback: 'Mantén GRPO, elige β = 0.1, Verificador Exacto y sube Tamaño de Grupo G >= 8.',
        },
      },
    },
  },
  'synthetic-distillation': {
    title: 'Datos Sintéticos y Destilación',
    summary:
      'Observa un Profesor 3D de frontera destilar conocimiento a través de un tamiz de Verificador, MinHash Dedupe y Descontaminación 13-gramas hacia un Estudiante veloz.',
    params: {
      distillSource: {
        label: 'Señal de Destilación',
        options: { 0: 'Bucle Propio Sin Filtro (Colapso!)', 1: 'Muestreo de Rechazo Profesor', 2: 'Logits Profesor + Verificador' },
      },
      diversityDedupe: {
        label: 'Diversidad y Deduplicación',
        options: { 0: 'No (Colapso de Modos)', 1: 'MinHash + Dedupe Semántico' },
      },
      decontamCheck: {
        label: 'Descontaminación de Benchmarks',
        options: { 0: 'No (28% Fuga de Test!)', 1: 'Descontaminación 13-Gramas' },
      },
      studentSizeB: {
        label: 'Tamaño del Estudiante',
        options: { 0: 'Estudiante 3B (18× Rápido)', 1: 'Estudiante 8B (9.5× Rápido)', 2: 'Estudiante 14B (5.2× Rápido)' },
      },
    },
    architecture: {
      title: 'Pipeline Destilación: Logits Profesor → Verificador → Dedupe → Decontam → Estudiante 8B',
      nodes: {
        teacher: { label: 'Profesor Frontera', role: 'Genera logits suaves y cadenas CoT' },
        filter: { label: 'Rechazo Verificado', role: 'Conserva solo trazas verificadas exactas' },
        dedupe: { label: 'MinHash + Sem Dedupe', role: 'Evita pérdida de colas y colapso modal' },
        decontam: { label: 'Decontam 13-Gramas', role: 'Garantiza 0% fuga de sets de evaluación' },
        student: { label: 'Estudiante 8B (9.5×)', role: 'Retiene 95% del profesor a 1/10 costo' },
      },
    },
    tiers: {
      basic: {
        summary:
          'La destilación transfiere capacidades de un profesor frontera a un estudiante 10× más barato combinando logits/trazas con verificación, deduplicación y descontaminación.',
        codeLines: [
          '# Destilación Profesor->Estudiante verificada con Dedupe y Decontam',
          'traces = [y for y in teacher.sample(prompts, n=8) if verifier(y)]',
          'clean = minhash_semantic_dedupe(traces, sim_thresh=0.85)',
          'safe = decontaminate_ngrams(clean, eval_suites, n=13)',
          'loss = 0.5 * ce_loss(student, safe) + 0.5 * kl_div(student_logits, teacher_logits)',
          '# Estudiante 8B retiene 95% de calidad a 9.5x menor costo!',
        ],
        challenge: {
          prompt:
            '¿Qué evita que los pipelines de datos sintéticos sufran «Colapso del Modelo» (pérdida de colas de distribución y diversidad)?',
          choices: {
            verify_diverse: 'Validar salidas sintéticas con verificadores externos, mezclar datos reales/profesor y aplicar deduplicación semántica',
            raw_self_loop: 'Entrenar recursivamente un modelo solo sobre sus propias salidas sin filtrar durante 10 generaciones',
            skip_decontam: 'Entrenar directamente sobre los benchmarks de prueba sin descontaminar',
          },
          successFeedback: '¡Diana! Verificación externa + diversidad semántica mantienen la distribución del estudiante sana!',
          hintFeedback: 'Compara Bucle Propio Sin Filtro (MODEL COLLAPSE! 46%) vs Logits Profesor + Verificador + Dedupe (95%)!',
        },
      },
      intermediate: {
        summary:
          'Los bucles propios sin filtro derrumban la retención a 46%! Cambia a una fuente Profesor y activa MinHash + Dedupe Semántico para >= 86%.',
        codeLines: [
          '# Romper Model Collapse: Muestreo Profesor Verificado + Dedupe',
          'verified = rejection_sample(teacher, prompts, verifier=exact_oracle)',
          'diverse = semantic_dedupe(verified, minhash_bands=16)',
          'student = finetune_student(base_8b, diverse)',
          'assert not model_collapse and teacher_retain_pct >= 86',
          '# Recupera colas de distribución y eleva retención 46% -> 87%+!',
        ],
        challenge: {
          prompt:
            'Curar Colapso del Modelo: ¡El bucle propio cayó a 46%! Activa fuente Profesor + Dedupe para estado Healthy y Teacher Retain >= 86%.',
          successFeedback: '¡Colapso curado! Datos verificados del profesor + dedupe restauraron la diversidad.',
          hintFeedback: 'Elige Muestreo de Rechazo o Logits Profesor + Verificador y activa MinHash + Dedupe Semántico.',
        },
      },
      advanced: {
        summary:
          'Un bucle propio 3B sin dedupe ni descontaminación sufre Colapso (46%) y 28% fuga de benchmarks! Sube a Logits Profesor + Verificador, Dedupe, 13-Gramas y Estudiante >= 8B.',
        codeLines: [
          '# Pipeline Destilación Staff (0% Fuga · Sin Colapso · 95% Retención)',
          'kd_data = verify_and_dedupe(teacher_logits_and_traces, sim_max=0.85)',
          'kd_data = remove_13gram_overlaps(kd_data, eval_benchmarks)',
          'student = distill_kl_ce(base="8B", dataset=kd_data, temp=2.0)',
          'assert bench_leak_pct == 0 and teacher_retain_pct >= 93',
          '# 95% Retención · 9.5x Velocidad · 0% Fuga · DISTILL OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Maestría Destilación Staff: Corrige colapso + 28% fuga hasta DISTILL OPTIMAL (Teacher Retain >= 93%, Bench Leak = 0%)!',
          successFeedback: '¡Destilación dominada! Logits verificados + dedupe + 13-gramas lograron 95% con 0% fuga!',
          hintFeedback: 'Activa Logits Profesor + Verificador, MinHash Dedupe, 13-Gramas y elige Estudiante 8B o 14B.',
        },
      },
    },
  },
};
