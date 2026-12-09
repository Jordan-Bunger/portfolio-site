export default {
  'sft-instruction-formatting': {
    title: 'Fine-Tuning Supervisionado (SFT)',
    summary:
      'Inspecione fluxos 3D de tokens de chat: mascare prompts do usuário para -100, empacote sequências com atenção bloco-diagonal e evite esquecimento catastrófico.',
    params: {
      promptLossMask: {
        label: 'Máscara de Perda no Prompt',
        options: { 0: 'Sem máscara (Treina no Prompt!)', 1: 'Máscara Apenas-Assistente' },
      },
      seqPacking: {
        label: 'Empacotamento de Sequências',
        options: { 0: 'Lotes com Padding (38% Util)', 1: 'Empacotado + Máscara Bloco-Diag' },
      },
      epochs: { label: 'Épocas SFT' },
      dataQuality: {
        label: 'Curadoria do Dataset',
        options: { 0: 'Scrape Web Ruidoso 500K', 1: '10K Ouro Curado (LIMA)' },
      },
    },
    architecture: {
      title: 'Pipeline SFT de Produção: Máscara Assistente (-100) + Packing Bloco-Diagonal',
      nodes: {
        tmpl: { label: 'Turnos ChatML Curados', role: '10K pares diversos e verificados' },
        mask: { label: 'Máscara Prompt (-100)', role: 'Zera a perda sobre prompts do usuário' },
        pack: { label: 'Packing Bloco-Diag', role: '94% uso GPU sem vazamento entre docs' },
        step: { label: '2–3 Épocas Cosseno', role: 'Evita memorização e esquecimento' },
        eval: { label: '96% SFT Alinhado', role: 'Alta qualidade · <= 4% esquecimento' },
      },
    },
    tiers: {
      basic: {
        summary:
          'SFT alinha um LLM base a templates de chat calculando cross-entropy APENAS nos tokens de resposta do assistente (mascarando prompts para -100).',
        codeLines: [
          '# Fine-Tuning Supervisionado com máscara apenas-assistente (-100)',
          'tokens = tokenizer.apply_chat_template(messages, tokenize=True)',
          'labels = tokens.clone()',
          'labels[:assistant_start_idx] = -100  # Ignorar prompt na perda CE!',
          'loss = F.cross_entropy(logits[:, :-1], labels[:, 1:], ignore_index=-100)',
          '# Treina estilo e formato sem memorizar entradas do usuário!',
        ],
        challenge: {
          prompt:
            'Por que pipelines SFT de produção mascaram tokens de prompt com `ignore_index = -100` na perda cross-entropy?',
          choices: {
            assistant_mask: 'Para que os gradientes ensinem o modelo a gerar respostas do assistente em vez de desperdiçar capacidade prevendo prompts do usuário',
            more_epochs: 'Porque mascarar prompts permite treinar 50 épocas sem overfitting',
            zero_pad: 'Porque transformers não conseguem calcular atenção sobre tokens com rótulo -100',
          },
          successFeedback: 'Na mosca! Os prompts continuam visíveis na atenção, enquanto os gradientes focam 100% nas respostas!',
          hintFeedback: 'Compare Sem máscara (PROMPT LEAKAGE!) com Máscara Apenas-Assistente no fluxo 3D!',
        },
      },
      intermediate: {
        summary:
          'Prompts sem máscara e padding desperdiçam 82% do compute (38% uso GPU)! Ative Máscara Apenas-Assistente e Empacotado + Máscara Bloco-Diag.',
        codeLines: [
          '# Eliminar 62% de desperdício de padding com FlashAttention varlen',
          'packed_ids, cu_seqlens = pack_samples_to_max_len(dataset, max_len=4096)',
          'out = flash_attn_varlen_func(q, k, v, cu_seqlens, causal=True)',
          '# cu_seqlens bloco-diagonal impede vazamento de atenção entre amostras!',
          'loss = masked_assistant_ce_loss(out, packed_labels, ignore_index=-100)',
          '# Eleva utilização da GPU de 38% -> 94% com gradientes limpos!',
        ],
        challenge: {
          prompt:
            'Corrigir Eficiência SFT: Sem máscara + Padding bateu só 38% GPU! Alcance GPU Util >= 90% e Instruct Acc >= 90%.',
          successFeedback: 'SFT empacotado ativo! 94% uso GPU sem vazamento de perda nos prompts.',
          hintFeedback: 'Ative Máscara Apenas-Assistente e Empacotado + Máscara Bloco-Diag.',
        },
      },
      advanced: {
        summary:
          'Scrape ruidoso de 500K por 9 épocas sem máscara ou packing causa 68% de esquecimento catastrófico! Cure para 10K Ouro, mascare, empacote e limite a 2–3 épocas.',
        codeLines: [
          '# Receita SFT Staff (Qualidade LIMA + Varlen Packing + Parada Cosseno)',
          'ds = filter_dedupe_gold_sft(raw_500k, target_n=10_000)',
          'cfg = SFTConfig(packing=True, assistant_only_loss=True, num_epochs=3)',
          'trainer = SFTTrainer(model, train_dataset=ds, args=cfg, lr=2e-5)',
          'assert metrics.gpu_util >= 90 and metrics.forgetting_pct <= 8',
          '# 96% Instruct Acc · 94% GPU Util · 4% Esquecimento · SFT OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Resgate SFT Staff: Corrija o desastre de esquecimento em 9 épocas até SFT OPTIMAL (Instruct >= 92%, Forgetting <= 8%, GPU >= 90%)!',
          successFeedback: 'SFT dominado! Dados ouro + máscara assistente + packing + 2–3 épocas bateram 96% e 4% esquecimento!',
          hintFeedback: 'Ative Máscara Apenas-Assistente, Empacotado Bloco-Diag, 10K Ouro Curado e baixe Épocas para 2–3.',
        },
      },
    },
  },
  'lora-geometry': {
    title: 'Geometria de Adaptadores LoRA',
    summary:
      'Visualize uma matriz base congelada W₀ ao lado do gargalo A → B de baixo posto: ajuste posto r, camadas lineares, escala α/r e fusão sem latência.',
    params: {
      rankR: {
        label: 'Posto do Adaptador r',
        options: { 0: 'Posto r = 1 (Subajuste)', 1: 'Posto r = 16 (Ideal)', 2: 'Posto r = 128 (Pesado)', 3: 'Full Fine-Tune (100% W)' },
      },
      targetModules: {
        label: 'Projeções Alvo',
        options: { 0: 'Apenas Atenção Q / V', 1: 'Todas as Lineares (Attn + MLP)' },
      },
      alphaRatio: {
        label: 'Fator de Escala α / r',
        options: { 0: 'α/r = 0.125 (Fraco)', 1: 'α/r = 2.0 (Equilibrado)', 2: 'α/r = 16.0 (Diverge!)' },
      },
      mergeWeights: {
        label: 'Fusão no Deploy',
        options: { 0: 'Ramo Separado (+18%)', 1: 'Mesclado W₀ + BA (0% Extra)' },
      },
    },
    architecture: {
      title: 'Adaptação LoRA Baixo Posto: W₀ Congelado + (α/r)·B·A → Fusão Latência Zero',
      nodes: {
        frozen: { label: 'Base Congelada W₀', role: 'Pesos 4096×4096 · 0 RAM de otimizador' },
        loraA: { label: 'Down-Proj A (r×d)', role: 'Init Gaussiana projeta no núcleo posto 16' },
        loraB: { label: 'Up-Proj B (d×r)', role: 'Init zero em todas camadas Attn + MLP' },
        scale: { label: 'Feixe Escala (α/r)', role: 'α=32, r=16 estabiliza atualizações' },
        merge: { label: "W' Mesclado (0% +ms)", role: 'Dobra BA em W₀ com zero latência extra' },
      },
    },
    tiers: {
      basic: {
        summary:
          'LoRA congela W₀ e aprende uma atualização compacta ΔW = (α/r)·B·A (r ≪ d), cortando parâmetros treináveis em ~99% e fundindo-se em W₀ sem latência.',
        codeLines: [
          '# Forward LoRA + fusão de pesos com sobrecarga zero',
          'A = nn.Parameter(torch.randn(r, d_in) * (1 / r**0.5))',
          'B = nn.Parameter(torch.zeros(d_out, r))  # Init zero -> ΔW=0 no passo 0',
          'y = F.linear(x, W0) + (alpha / r) * F.linear(F.linear(x, A), B)',
          'W_merged = W0 + (alpha / r) * (B @ A)   # Único matmul na inferência!',
          '# 0.88% treináveis · 21.5 GB VRAM · 0% overhead de inferência!',
        ],
        challenge: {
          prompt:
            'Como o LoRA alcança qualidade próxima ao fine-tuning completo com < 1% de parâmetros e 0% de latência extra na inferência?',
          choices: {
            low_rank_ba: 'Congela W₀, treina fatores de baixo posto B·A (r ≪ d) nas camadas lineares e dobra (α/r)BA de volta em W₀ antes do deploy',
            prune_w: 'Remove permanentemente 99% dos pesos dentro de W₀ durante o treino',
            extra_layers: 'Adiciona 16 blocos transformer sequenciais extras na inferência',
          },
          successFeedback: 'Na mosca! A fatoração de baixo posto reduz estados do otimizador e se funde em W₀ sem matmuls extras!',
          hintFeedback: 'Compare Full Fine-Tune (112 GB VRAM!) vs Posto r=16 + Mesclado (21.5 GB, +0% latência)!',
        },
      },
      intermediate: {
        summary:
          'Full Fine-Tuning precisa de 112 GB de VRAM para 7B! Mude para LoRA r=16 em Todas as Lineares (Attn + MLP) para <= 26 GB e qualidade >= 90%.',
        codeLines: [
          '# Trocar 112 GB Full FT por LoRA All-Linear (r=16, alpha=32)',
          'cfg = LoraConfig(',
          '    r=16, lora_alpha=32, lora_dropout=0.05,',
          '    target_modules=["q_proj","k_proj","v_proj","o_proj","gate_proj","up_proj","down_proj"]',
          ')',
          '# Corta VRAM 112 GB -> 21.5 GB mantendo qualidade Full-FT!',
        ],
        challenge: {
          prompt:
            'Curar OOM Full-FT: 112 GB estouram uma GPU! Mude para LoRA em Todas as Lineares para VRAM <= 26 GB e Qualidade >= 90%.',
          successFeedback: 'VRAM cortada 5×! LoRA all-linear cabe numa GPU 24 GB com 97% de qualidade.',
          hintFeedback: 'Escolha Posto r = 16 e Projeções Alvo em Todas as Lineares (Attn + MLP).',
        },
      },
      advanced: {
        summary:
          'Posto r=1 só em Q/V com α/r = 16.0 e ramo sem fusão diverge e adiciona +18% de latência! Ajuste para r=16, Todas as Lineares, α/r=2.0 e Mesclado W₀ + BA.',
        codeLines: [
          '# Ajuste Produção LoRA Staff e Verificação de Fusão',
          'model = get_peft_model(base, LoraConfig(r=16, lora_alpha=32, target_modules="all-linear"))',
          'trainer.train()  # alpha/r = 2.0 equilibrado evita divergência',
          'merged_model = model.merge_and_unload()  # W\' = W0 + 2.0 * (B @ A)',
          'assert infer_overhead_pct == 0 and adapt_quality >= 95',
          '# 97% Qualidade · 0.88% Treináveis · 21.5 GB VRAM · 0% Overhead!',
        ],
        challenge: {
          prompt:
            'Estabilização LoRA Staff: Corrija divergência r=1 + 18% latência até LORA OPTIMAL (Qual >= 95%, +ms = +0%, VRAM <= 26 GB)!',
          successFeedback: 'Geometria LoRA dominada! r=16 all-linear + α/r=2.0 + fusão atingiram 97% e 0% overhead!',
          hintFeedback: 'Escolha Posto r = 16, Todas as Lineares, α/r = 2.0 e Mesclado W₀ + BA.',
        },
      },
    },
  },
  'qlora-nf4': {
    title: 'QLoRA, NF4 e Ajuste Eficiente em Memória',
    summary:
      'Faça um fine-tune 70B caber numa única GPU 48 GB: inspecione quantis Gaussianos 4-bit NormalFloat (NF4), Dupla Quantização, Paged 8-bit AdamW e checkpointing.',
    params: {
      basePrecision: {
        label: 'Quantização dos Pesos Base',
        options: { 0: 'Base FP16 (140 GB OOM!)', 1: 'INT4 Uniforme (Cortado!)', 2: 'NF4 NormalFloat (Gaussiano)' },
      },
      doubleQuant: {
        label: 'Dupla Quantização',
        options: { 0: 'Off (Escalas FP32)', 1: 'On (Escalas FP8)' },
      },
      pagedOptim: {
        label: 'Paginação do Otimizador',
        options: { 0: 'AdamW Padrão (Picos!)', 1: 'Paged 8-bit AdamW' },
      },
      gradCheckpoint: {
        label: 'Checkpointing de Ativações',
        options: { 0: 'Off (22 GB Ativações)', 1: 'On (2.6 GB Checkpoints)' },
      },
    },
    architecture: {
      title: 'Stack QLoRA 70B-em-48GB: Armazenamento NF4 + Dupla Quant + Cálculo BF16 + Paged Optim',
      nodes: {
        nf4: { label: 'Base NF4 4-Bit', role: 'Bins Gaussianos equiprováveis · 99.2% FP16' },
        dq: { label: 'Dupla Quant (FP8)', role: 'Comprime escalas de bloco (poupa 2.4 GB)' },
        dequant: { label: 'LoRA Cálculo BF16', role: 'Desquantiza na hora para matmuls exatos' },
        paged: { label: 'Paged 8-Bit AdamW', role: 'Descarrega picos para CPU + checkpointing' },
        vram: { label: '40.8 GB / 48 GB OK', role: 'Treina 70B com folga em 1 única GPU' },
      },
    },
    tiers: {
      basic: {
        summary:
          'QLoRA guarda a base congelada em 4-bit NormalFloat (NF4), desquantiza na hora para BF16 no cálculo e treina adaptadores LoRA em BF16.',
        codeLines: [
          '# Receita QLoRA 70B em 1 GPU (NF4 + Dupla Quant + Paged AdamW)',
          'bnb_cfg = BitsAndBytesConfig(',
          '    load_in_4bit=True, bnb_4bit_quant_type="nf4",',
          '    bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16',
          ')',
          '# Fine-tuning 70B em 40.8 GB VRAM com 99.2% retenção FP16!',
        ],
        challenge: {
          prompt:
            'Por que 4-bit NormalFloat (NF4) preserva ~99% da qualidade FP16 enquanto INT4 uniforme perde ~12%?',
          choices: {
            gaussian_bins: 'Pesos pré-treinados seguem distribuição normal centrada em zero, logo NF4 coloca seus 16 bins em quantis Gaussianos equiprováveis',
            drop_weights: 'NF4 zera permanentemente os 50% menores pesos da rede neural',
            fp64_scales: 'NF4 guarda secretamente cada peso em float 64 bits na RAM da CPU',
          },
          successFeedback: 'Perfeito! Bins Gaussianos equiprováveis dão máxima precisão onde os pesos realmente se concentram!',
          hintFeedback: 'Compare INT4 Uniforme (87.4%) vs NF4 NormalFloat (99.2%) na curva em sino 3D!',
        },
      },
      intermediate: {
        summary:
          'FP16 para 70B exige 178.5 GB VRAM! Ative quantização 4-bit, Paged 8-bit AdamW e Checkpointing para caber abaixo de 48 GB.',
        codeLines: [
          '# Encolher fine-tune 70B de 178.5 GB -> < 48 GB em 1 GPU',
          'model = AutoModelForCausalLM.from_pretrained(id, quantization_config=bnb_cfg)',
          'model.gradient_checkpointing_enable()',
          'args = TrainingArguments(optim="paged_adamw_8bit", bf16=True)',
          'assert peak_vram_gb <= 48.0',
          '# Uma única GPU de 48 GB agora ajusta um LLM 70B sem OOM!',
        ],
        challenge: {
          prompt:
            'Vencer o Muro de 48 GB: 178.5 GB causou CUDA OOM! Configure 4-bit + economia de memória para 70B VRAM <= 48 GB.',
          successFeedback: '70B coube em 1 GPU! Você baixou a VRAM abaixo do teto de 48 GB.',
          hintFeedback: 'Selecione NF4 NormalFloat e ative Paged 8-bit AdamW e Checkpointing de Ativações.',
        },
      },
      advanced: {
        summary:
          'INT4 uniforme sem Dupla Quant, Paged Optim ou Checkpointing bate 76 GB OOM e cai para 87.4%! Ative os 4 pilares QLoRA até QLORA OPTIMAL.',
        codeLines: [
          '# Stack QLoRA Completo Staff (NF4 + Dupla Quant + Paged + Checkpoint)',
          'assert bnb_cfg.bnb_4bit_quant_type == "nf4" and bnb_cfg.bnb_4bit_use_double_quant',
          'assert optim == "paged_adamw_8bit" and model.is_gradient_checkpointing',
          'trainer.train()  # Desquantiza NF4 -> BF16 por bloco matmul',
          'assert peak_vram_gb <= 42.0 and fp16_retention_pct >= 99.0',
          '# 40.8 GB VRAM · 99.2% Retenção FP16 · QLORA OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Maestria 70B 1-GPU Staff: Corrija corte INT4 e 76 GB OOM até QLORA OPTIMAL (VRAM <= 42 GB, Retenção FP16 >= 99%)!',
          successFeedback: 'QLoRA dominado! NF4 + Dupla Quant + Paged AdamW + Checkpointing bateram 40.8 GB e 99.2%!',
          hintFeedback: 'Ative NF4 NormalFloat, Dupla Quantização, Paged 8-bit AdamW e Checkpointing.',
        },
      },
    },
  },
  'rlhf-reward-models': {
    title: 'RLHF e Dinâmica de Modelos de Recompensa',
    summary:
      'Veja uma âncora KL 3D elástica prender a política PPO a π_ref: solte-a (β = 0) para observar a Lei de Goodhart, onde a recompensa proxy dispara e a qualidade humana colapsa.',
    params: {
      klBeta: {
        label: 'Âncora de Penalidade KL (β)',
        options: { 0: 'β = 0.0 (Sem Âncora KL!)', 1: 'β = 0.05 (Âncora Equilibrada)', 2: 'β = 1.0 (Política Congelada)' },
      },
      rmQuality: {
        label: 'Calibração do Modelo RM',
        options: { 0: 'RM Ruidoso c/ Viés de Tamanho', 1: 'RM Bradley–Terry Sem Viés' },
      },
      ppoClip: {
        label: 'Clipping de Política PPO',
        options: { 0: 'Passos Sem Clip (Volátil!)', 1: 'Clip PPO ε = 0.2' },
      },
      trainStepsK: { label: 'Passos de Rollout RL (K)' },
    },
    architecture: {
      title: 'Pipeline RLHF PPO: RM Bradley–Terry Sem Viés + Política Clippada + Âncora KL',
      nodes: {
        pref: { label: 'Pares Sem Viés', role: 'Pares humanos y_w > y_l controlados' },
        rm: { label: 'RM Bradley–Terry', role: 'Pontua respostas candidatas r_φ(x, y)' },
        ppo: { label: 'Política PPO Clip', role: 'Clipping de região de confiança ε = 0.2' },
        kl: { label: 'Âncora β·KL(π||π₀)', role: 'Impede deriva Goodhart longe do SFT' },
        human: { label: '95% Alinhado Humano', role: 'Alta win-rate · KL controlada ~3.9' },
      },
    },
    tiers: {
      basic: {
        summary:
          'RLHF treina um modelo de recompensa Bradley–Terry em pares de preferência e otimiza a política via PPO ancorada a π_ref por penalidade KL contra reward hacking.',
        codeLines: [
          '# Recompensa total RLHF = proxy menos âncora KL para π_ref congelado',
          'bt_loss = -F.logsigmoid(rm(x, y_win) - rm(x, y_lose)).mean()',
          'kl_div = (logp_policy - logp_ref).sum(dim=-1)',
          'total_reward = rm(x, y) - beta_kl * kl_div  # Proteção Goodhart!',
          'ppo_loss = -torch.min(ratio * adv, ratio.clamp(0.8, 1.2) * adv).mean()',
          '# Mantém deriva KL ~3.9 nats e eleva qualidade humana a 95%!',
        ],
        challenge: {
          prompt:
            'Por que a penalidade de divergência KL `−β · KL(π_θ || π_ref)` é essencial na otimização PPO de RLHF?',
          choices: {
            kl_tether: 'Ancora a política perto do SFT fluente para que o PPO não explore pontos cegos do modelo de recompensa (reward hacking)',
            higher_lr: 'Dobra a taxa de aprendizado a cada passo para terminar mais rápido',
            zero_ref: 'Apaga os pesos de referência SFT para começar de ruído aleatório',
          },
          successFeedback: 'Na mosca! Sem a âncora KL, o proxy dispara enquanto a qualidade humana real desaba!',
          hintFeedback: 'Alterne Âncora KL entre β = 0.0 (REWARD HACKING!) e β = 0.05 (RLHF OPTIMAL)!',
        },
      },
      intermediate: {
        summary:
          'Com β = 0 por 14K passos, a deriva KL explode a 38.1 e cai em reward hacking! Reengate a âncora equilibrada (β = 0.05) e modere os passos.',
        codeLines: [
          '# Reconectar âncora KL para travar reward hacking de Goodhart',
          'beta_kl = 0.05  # Alvo adaptativo KL <= 6.0 nats',
          'shaped_r = rm_score - beta_kl * (logp_pi - logp_ref)',
          'if kl_est > 6.0: beta_kl *= 1.5  # Parada antecipada ou aperto KL',
          'assert not reward_hacked and human_gold_score >= 88',
          '# Restaura alinhamento humano real sem perder o sinal!',
        ],
        challenge: {
          prompt:
            'Frear Reward Hacking: β = 0 levou KL a 38.1! Alcance Goodhart = Clean, KL Drift <= 8 e Human Gold >= 88%.',
          successFeedback: 'Reward hacking freado! A âncora KL controlou a deriva e recuperou a qualidade real.',
          hintFeedback: 'Configure Âncora KL em β = 0.05 e passos moderados (4–10K).',
        },
      },
      advanced: {
        summary:
          'β = 0 + RM enviesado por tamanho + PPO sem clip em 16K passos causa colapso total! Ative RM Sem Viés, PPO Clip ε=0.2, β=0.05 e 4–10K passos.',
        codeLines: [
          '# Estabilização RLHF Staff: RM Sem Viés + PPO ε=0.2 + β=0.05',
          'rm = train_bradley_terry(pairs, length_penalty_debiased=True)',
          'cfg = PPOConfig(kl_coef=0.05, cliprange=0.2, target_kl=5.0)',
          'policy = run_ppo(sft_model, rm, cfg, max_steps_k=6)',
          'assert eval.human_gold >= 93 and eval.kl_drift <= 6.0',
          '# 95% Human Gold · KL 3.9 · Clean Goodhart · RLHF OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Recuperação RLHF Staff: Cure RM enviesado + PPO sem clip + β=0 até RLHF OPTIMAL (Human Gold >= 93%, KL <= 6.0)!',
          successFeedback: 'Dinâmica RLHF dominada! RM sem viés + clip PPO + âncora KL bateram 95% Human Gold!',
          hintFeedback: 'Ative β = 0.05, RM Bradley–Terry Sem Viés, Clip PPO ε = 0.2 e 4–10K passos.',
        },
      },
    },
  },
  'dpo-grpo-alignment': {
    title: 'Alinhamento DPO e GRPO',
    summary:
      'Explore alinhamento sem crítico em 3D: compare PPO de 4 modelos com margens fechadas DPO e vantagens de grupo GRPO sobre G rollouts verificáveis.',
    params: {
      algoMode: {
        label: 'Algoritmo de Alinhamento',
        options: { 0: 'PPO + Crítico de Valor (4 Modelos)', 1: 'DPO (Pares Forma Fechada)', 2: 'GRPO (RL Relativo por Grupo)' },
      },
      betaTemp: {
        label: 'Temperatura KL / Margem β',
        options: { 0: 'β = 0.01 (Colapso!)', 1: 'β = 0.1 (Equilibrado)', 2: 'β = 1.0 (Sub-Desloc.)' },
      },
      groupSizeG: { label: 'Tamanho de Grupo GRPO (G)' },
      verifierOn: {
        label: 'Sinal Preferência / Verificador',
        options: { 0: 'Rótulos Ruidosos Sem Verificar', 1: 'Pares Limpos / Verificador Exato' },
      },
    },
    architecture: {
      title: 'Alinhamento Sem Crítico: Recompensa Implícita DPO e RL Verificável GRPO',
      nodes: {
        rollout: { label: 'Grupo Rollout G = 8', role: 'Amostra CoTs diversas por prompt' },
        ref: { label: '2 Modelos VRAM (0 Crítico)', role: 'Remove LLM Crítico — 50% menos VRAM' },
        adv: { label: 'Norma Grupo A_i=(r-μ)/σ', role: 'Verificador exato math/código pontua' },
        loss: { label: 'Porta β = 0.1 Estável', role: 'Evita colapso de verossimilhança' },
        eval: { label: '96% Ganho Raciocínio', role: 'RL verificável imune a hacking' },
      },
    },
    tiers: {
      basic: {
        summary:
          'DPO deriva uma perda fechada direta entre política e π_ref, enquanto GRPO troca o Crítico gigante do PPO por vantagens normalizadas A_i = (r_i − μ)/σ em G rollouts.',
        codeLines: [
          '# Vantagem de grupo GRPO sem crítico + perda fechada DPO',
          'rewards = torch.tensor([exact_verifier(y) for y in group_rollouts])',
          'adv = (rewards - rewards.mean()) / (rewards.std() + 1e-8)',
          'dpo_margin = beta * ((logp_w - ref_w) - (logp_l - ref_l))',
          'dpo_loss = -F.logsigmoid(dpo_margin).mean()',
          '# Zero rede Crítico -> 50% VRAM e 96% raciocínio verificável!',
        ],
        challenge: {
          prompt:
            'Qual gargalo arquitetural central do PPO-RLHF clássico tanto DPO quanto GRPO eliminam?',
          choices: {
            critic_free: 'Removem a rede Crítico de Valor separada (cortando pela metade a VRAM de alinhamento e a variância do crítico)',
            no_ref_model: 'Removem as cabeças de atenção do transformer durante o ajuste',
            supervised_only: 'Substituem descida de gradiente por tabelas k-NN',
          },
          successFeedback: 'Na mosca! Remover o Crítico corta a VRAM pela metade e impulsiona modelos de raciocínio via GRPO!',
          hintFeedback: 'Compare VRAM Models no PPO (4 Modelos) vs DPO / GRPO (2 Modelos)!',
        },
      },
      intermediate: {
        summary:
          'PPO de 4 modelos consome 2.1× VRAM! Troque para DPO ou GRPO sem crítico (2 modelos) mantendo Reasoning >= 85%.',
        codeLines: [
          '# Trocar PPO 4 modelos por DPO ou GRPO 2 modelos sem crítico',
          'cfg = GRPOConfig(num_generations=8, beta=0.1, bf16=True)',
          'trainer = GRPOTrainer(model, reward_funcs=[math_code_verifier], args=cfg)',
          'assert models_in_vram == 2  # Apenas Política + Referência congelada!',
          'assert eval.reasoning_gain_pct >= 85',
          '# Corta VRAM pela metade enquanto eleva o raciocínio!',
        ],
        challenge: {
          prompt:
            'Eliminar Crítico Pesado: PPO carrega 4 modelos na VRAM! Alcance VRAM Models = 2 e Reasoning >= 85%.',
          successFeedback: 'Crítico eliminado! Você cortou a VRAM pela metade mantendo >= 85% em raciocínio.',
          hintFeedback: 'Mude para DPO ou GRPO (com Tamanho de Grupo G >= 8 para GRPO).',
        },
      },
      advanced: {
        summary:
          'GRPO com G = 2, β = 0.01 e recompensas ruidosas colapsa! Restaure Verificador Exato, β = 0.1 e Grupo G >= 8 para GRPO OPTIMAL (96%).',
        codeLines: [
          '# Receita GRPO Staff de Raciocínio (G >= 8, β = 0.1, Verificador)',
          'rollouts = sample_group(policy, prompt, G=8, temp=0.9)',
          'r = [1.0 if unit_test_passes(y) else 0.0 for y in rollouts]',
          'A = (r - mean(r)) / (std(r) + 1e-8)  # Baseline estável com G >= 8',
          'loss = grpo_clipped_objective(policy, ref, rollouts, A, beta=0.1)',
          '# 96% Raciocínio · 2 Modelos VRAM · Margem Estável · GRPO OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Ajuste GRPO Staff: Corrija o colapso ruidoso G=2 até GRPO OPTIMAL (Reasoning >= 94%, VRAM Models = 2, Margin = Stable)!',
          successFeedback: 'GRPO dominado! G >= 8 rollouts + verificador exato + β=0.1 atingiram 96% sem crítico!',
          hintFeedback: 'Mantenha GRPO, escolha β = 0.1, Verificador Exato e suba Tamanho de Grupo G >= 8.',
        },
      },
    },
  },
  'synthetic-distillation': {
    title: 'Dados Sintéticos e Destilação',
    summary:
      'Veja um Professor 3D destilar conhecimento por uma peneira de Verificador, MinHash Dedupe e Descontaminação 13-gramas para um Aluno rápido — sem Model Collapse.',
    params: {
      distillSource: {
        label: 'Sinal de Destilação',
        options: { 0: 'Auto-Loop Sem Filtro (Colapso!)', 1: 'Amostragem Rejeição Professor', 2: 'Logits Professor + Verificador' },
      },
      diversityDedupe: {
        label: 'Diversidade e Deduplicação',
        options: { 0: 'Off (Colapso de Modos)', 1: 'MinHash + Dedupe Semântico' },
      },
      decontamCheck: {
        label: 'Descontaminação de Benchmarks',
        options: { 0: 'Off (28% Vazamento Teste!)', 1: 'Descontaminação 13-Gramas' },
      },
      studentSizeB: {
        label: 'Tamanho do Modelo Aluno',
        options: { 0: 'Aluno 3B (18× Rápido)', 1: 'Aluno 8B (9.5× Rápido)', 2: 'Aluno 14B (5.2× Rápido)' },
      },
    },
    architecture: {
      title: 'Pipeline Destilação: Logits Professor → Verificador → Dedupe → Decontam → Aluno 8B',
      nodes: {
        teacher: { label: 'Professor Fronteira', role: 'Gera logits suaves e trajetórias CoT' },
        filter: { label: 'Filtro Verificador', role: 'Mantém apenas traços exatos verificados' },
        dedupe: { label: 'MinHash + Sem Dedupe', role: 'Evita corte de caudas e colapso modal' },
        decontam: { label: 'Decontam 13-Gramas', role: 'Garante 0% vazamento de benchmarks' },
        student: { label: 'Aluno 8B (9.5×)', role: 'Retém 95% da qualidade a 1/10 do custo' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Destilação transfere capacidades de um professor fronteira para um aluno 10× mais barato combinando logits/traços com verificação, deduplicação e descontaminação.',
        codeLines: [
          '# Destilação Professor->Aluno verificada com Dedupe e Decontam',
          'traces = [y for y in teacher.sample(prompts, n=8) if verifier(y)]',
          'clean = minhash_semantic_dedupe(traces, sim_thresh=0.85)',
          'safe = decontaminate_ngrams(clean, eval_suites, n=13)',
          'loss = 0.5 * ce_loss(student, safe) + 0.5 * kl_div(student_logits, teacher_logits)',
          '# Aluno 8B retém 95% qualidade do Professor a 9.5x menor custo!',
        ],
        challenge: {
          prompt:
            'O que impede pipelines de dados sintéticos de sofrer «Model Collapse» (perda das caudas de distribuição e diversidade)?',
          choices: {
            verify_diverse: 'Validar saídas sintéticas com verificadores externos, misturar dados reais/professor e aplicar deduplicação semântica',
            raw_self_loop: 'Treinar recursivamente um modelo só nas próprias saídas sem filtro por 10 gerações',
            skip_decontam: 'Treinar diretamente nos benchmarks de teste sem descontaminar',
          },
          successFeedback: 'Na mosca! Verificação externa + diversidade semântica mantêm a distribuição do aluno saudável!',
          hintFeedback: 'Compare Auto-Loop Sem Filtro (MODEL COLLAPSE! 46%) vs Logits Professor + Verificador + Dedupe (95%)!',
        },
      },
      intermediate: {
        summary:
          'Auto-loops sem filtro derrubam a retenção para 46%! Mude para uma fonte Professor e ative MinHash + Dedupe Semântico para >= 86%.',
        codeLines: [
          '# Quebrar Model Collapse: Amostragem Professor Verificada + Dedupe',
          'verified = rejection_sample(teacher, prompts, verifier=exact_oracle)',
          'diverse = semantic_dedupe(verified, minhash_bands=16)',
          'student = finetune_student(base_8b, diverse)',
          'assert not model_collapse and teacher_retain_pct >= 86',
          '# Restaura caudas da distribuição e eleva retenção 46% -> 87%+!',
        ],
        challenge: {
          prompt:
            'Curar Model Collapse: Auto-loop caiu para 46%! Ative fonte Professor + Dedupe para Healthy e Teacher Retain >= 86%.',
          successFeedback: 'Model Collapse curado! Dados verificados do professor + dedupe restauraram a diversidade.',
          hintFeedback: 'Escolha Amostragem Rejeição ou Logits Professor + Verificador e ative MinHash + Dedupe Semântico.',
        },
      },
      advanced: {
        summary:
          'Auto-loop 3B sem dedupe nem descontaminação sofre Colapso (46%) E 28% vazamento de benchmark! Atualize para Logits Professor + Verificador, Dedupe, 13-Gramas e Aluno >= 8B.',
        codeLines: [
          '# Pipeline Destilação Staff (0% Vazam. · Zero Colapso · 95% Retenção)',
          'kd_data = verify_and_dedupe(teacher_logits_and_traces, sim_max=0.85)',
          'kd_data = remove_13gram_overlaps(kd_data, eval_benchmarks)',
          'student = distill_kl_ce(base="8B", dataset=kd_data, temp=2.0)',
          'assert bench_leak_pct == 0 and teacher_retain_pct >= 93',
          '# 95% Retenção · 9.5x Velocidade · 0% Vazam. · DISTILL OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Maestria Destilação Staff: Corrija colapso + 28% vazamento até DISTILL OPTIMAL (Teacher Retain >= 93%, Bench Leak = 0%)!',
          successFeedback: 'Destilação dominada! Logits verificados + dedupe + 13-gramas bateram 95% com 0% vazamento!',
          hintFeedback: 'Ative Logits Professor + Verificador, MinHash Dedupe, 13-Gramas e escolha Aluno 8B ou 14B.',
        },
      },
    },
  },
};
