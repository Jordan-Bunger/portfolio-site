export default {
  'sft-instruction-formatting': {
    title: 'Fine-Tuning Supervisé (SFT)',
    summary:
      'Inspectez les flux 3D de tokens chat : masquez les prompts utilisateur à -100, packez les séquences en attention bloc-diagonale et stoppez l’oubli catastrophique.',
    params: {
      promptLossMask: {
        label: 'Masquage de Perte Prompt',
        options: { 0: 'Non masqué (Entraîne sur Prompt !)', 1: 'Masque Assistant Uniquement' },
      },
      seqPacking: {
        label: 'Packing de Séquences',
        options: { 0: 'Lots Paddés (38 % Util)', 1: 'Packé + Masque Bloc-Diag' },
      },
      epochs: { label: 'Époques SFT' },
      dataQuality: {
        label: 'Curation du Dataset',
        options: { 0: 'Scrape Web Bruité 500K', 1: '10K Or Curaté (LIMA)' },
      },
    },
    architecture: {
      title: 'Pipeline SFT Production : Masque Assistant (-100) + Packing Bloc-Diagonal',
      nodes: {
        tmpl: { label: 'Tours ChatML Curatés', role: '10K paires d’instructions vérifiées' },
        mask: { label: 'Masque Prompt (-100)', role: 'Annule la perte sur les prompts utilisateur' },
        pack: { label: 'Packing Bloc-Diag', role: '94 % GPU sans fuite inter-documents' },
        step: { label: '2–3 Époques Cosinus', role: 'Évite mémorisation et oubli catastrophique' },
        eval: { label: '96 % SFT Aligné', role: 'Haute qualité · <= 4 % oubli de base' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Le SFT aligne un LLM de base aux gabarits chat en calculant la cross-entropy UNIQUEMENT sur les tokens de réponse de l’assistant (prompts masqués à -100).',
        codeLines: [
          '# Fine-Tuning Supervisé avec masquage assistant uniquement (-100)',
          'tokens = tokenizer.apply_chat_template(messages, tokenize=True)',
          'labels = tokens.clone()',
          'labels[:assistant_start_idx] = -100  # Ignorer le prompt dans la CE !',
          'loss = F.cross_entropy(logits[:, :-1], labels[:, 1:], ignore_index=-100)',
          '# Entraîne le style de réponse sans mémoriser les entrées utilisateur !',
        ],
        challenge: {
          prompt:
            'Pourquoi les pipelines SFT en production masquent-ils les tokens de prompt avec `ignore_index = -100` dans la perte cross-entropy ?',
          choices: {
            assistant_mask: 'Pour que les gradients apprennent à générer les réponses de l’assistant plutôt que de gaspiller la capacité à prédire les prompts utilisateur',
            more_epochs: 'Parce que masquer les prompts permet d’entraîner 50 époques sans surapprentissage',
            zero_pad: 'Parce que les transformers ne peuvent pas calculer l’attention sur un token -100',
          },
          successFeedback: 'Exact ! Les prompts restent visibles dans l’attention, tandis que les gradients ciblent 100 % les réponses !',
          hintFeedback: 'Comparez Non masqué (PROMPT LEAKAGE!) et Masque Assistant Uniquement dans le flux 3D !',
        },
      },
      intermediate: {
        summary:
          'Les prompts non masqués et le padding gaspillent 82 % du calcul (38 % GPU) ! Activez Masque Assistant Uniquement et Packing Bloc-Diagonal.',
        codeLines: [
          '# Éliminer 62 % de perte padding via FlashAttention varlen packing',
          'packed_ids, cu_seqlens = pack_samples_to_max_len(dataset, max_len=4096)',
          'out = flash_attn_varlen_func(q, k, v, cu_seqlens, causal=True)',
          '# cu_seqlens bloc-diagonal empêche toute fuite entre exemples !',
          'loss = masked_assistant_ce_loss(out, packed_labels, ignore_index=-100)',
          '# Passe l’utilisation GPU de 38 % -> 94 % avec des gradients propres !',
        ],
        challenge: {
          prompt:
            'Corriger l’Efficacité SFT : Non masqué + Paddé plafonne à 38 % GPU ! Atteignez GPU Util >= 90 % et Instruct Acc >= 90 %.',
          successFeedback: 'SFT packé actif ! 94 % d’utilisation GPU sans fuite de perte sur les prompts.',
          hintFeedback: 'Sélectionnez Masque Assistant Uniquement et Packé + Masque Bloc-Diag.',
        },
      },
      advanced: {
        summary:
          'Un scrape bruité de 500K sur 9 époques sans masque ni packing provoque 68 % d’oubli catastrophique ! Passez à 10K Or, masque, packing et 2–3 époques.',
        codeLines: [
          '# Recette SFT Staff (Qualité LIMA + Varlen Packing + Arrêt Cosinus)',
          'ds = filter_dedupe_gold_sft(raw_500k, target_n=10_000)',
          'cfg = SFTConfig(packing=True, assistant_only_loss=True, num_epochs=3)',
          'trainer = SFTTrainer(model, train_dataset=ds, args=cfg, lr=2e-5)',
          'assert metrics.gpu_util >= 90 and metrics.forgetting_pct <= 8',
          '# 96 % Instruct Acc · 94 % GPU Util · 4 % Oubli · SFT OPTIMAL !',
        ],
        challenge: {
          prompt:
            'Sauvetage SFT Staff : Corrigez le désastre d’oubli en 9 époques jusqu’à SFT OPTIMAL (Instruct >= 92 %, Forgetting <= 8 %, GPU >= 90 %) !',
          successFeedback: 'SFT maîtrisé ! Données or + masque assistant + packing + 2–3 époques ont atteint 96 % et 4 % d’oubli !',
          hintFeedback: 'Activez Masque Assistant, Packing Bloc-Diag, 10K Or Curaté et réduisez Époques à 2–3.',
        },
      },
    },
  },
  'lora-geometry': {
    title: 'Géométrie des Adaptateurs LoRA',
    summary:
      'Visualisez une matrice gelée W₀ flanquée du goulot bas-rang A → B : réglez le rang r, toutes les couches linéaires, α/r et la fusion sans latence.',
    params: {
      rankR: {
        label: 'Rang de l’Adaptateur r',
        options: { 0: 'Rang r = 1 (Sous-ajusté)', 1: 'Rang r = 16 (Optimal)', 2: 'Rang r = 128 (Lourd)', 3: 'Full Fine-Tune (100 % W)' },
      },
      targetModules: {
        label: 'Projections Cibles',
        options: { 0: 'Attention Q / V Seulement', 1: 'Toutes Linéaires (Attn + MLP)' },
      },
      alphaRatio: {
        label: 'Facteur d’Échelle α / r',
        options: { 0: 'α/r = 0.125 (Faible)', 1: 'α/r = 2.0 (Équilibré)', 2: 'α/r = 16.0 (Diverge !)' },
      },
      mergeWeights: {
        label: 'Fusion Déploiement',
        options: { 0: 'Branche Séparée (+18 %)', 1: 'Fusionné W₀ + BA (0 % Surcoût)' },
      },
    },
    architecture: {
      title: 'Adaptation LoRA Bas-Rang : W₀ Gelé + (α/r)·B·A → Fusion Latence Zéro',
      nodes: {
        frozen: { label: 'Base Gelée W₀', role: 'Poids 4096×4096 · 0 RAM optimiseur' },
        loraA: { label: 'Down-Proj A (r×d)', role: 'Init Gaussienne vers noyau rang 16' },
        loraB: { label: 'Up-Proj B (d×r)', role: 'Init zéro sur toutes les couches Attn+MLP' },
        scale: { label: 'Faisceau Échelle (α/r)', role: 'α=32, r=16 stabilise les mises à jour' },
        merge: { label: "W' Fusionné (0 % +ms)", role: 'Replie BA dans W₀ sans latence d’inférence' },
      },
    },
    tiers: {
      basic: {
        summary:
          'LoRA gèle W₀ et apprend une mise à jour bas-rang ΔW = (α/r)·B·A (r ≪ d), divisant par ~100 les paramètres entraînables et fusionnant dans W₀ sans surcoût.',
        codeLines: [
          '# Forward LoRA + fusion de poids à surcoût nul en inférence',
          'A = nn.Parameter(torch.randn(r, d_in) * (1 / r**0.5))',
          'B = nn.Parameter(torch.zeros(d_out, r))  # Init zéro -> ΔW=0 au pas 0',
          'y = F.linear(x, W0) + (alpha / r) * F.linear(F.linear(x, A), B)',
          'W_merged = W0 + (alpha / r) * (B @ A)   # Un seul matmul au service !',
          '# 0.88 % paramètres · 21.5 Go VRAM · 0 % surcoût inférence !',
        ],
        challenge: {
          prompt:
            'Comment LoRA atteint-il une qualité proche du fine-tuning complet avec < 1 % de paramètres et 0 % de latence supplémentaire ?',
          choices: {
            low_rank_ba: 'Il gèle W₀, entraîne les facteurs bas-rang B·A (r ≪ d) sur les couches linéaires et replie (α/r)BA dans W₀ avant déploiement',
            prune_w: 'Il supprime définitivement 99 % des poids dans W₀ pendant l’entraînement',
            extra_layers: 'Il ajoute 16 blocs transformer séquentiels supplémentaires à l’inférence',
          },
          successFeedback: 'Bravo ! La factorisation bas-rang compresse les états d’optimiseur et se fond dans W₀ sans matmul extra !',
          hintFeedback: 'Comparez Full Fine-Tune (112 Go VRAM !) et Rang r=16 + Fusionné (21.5 Go, +0 % latence) !',
        },
      },
      intermediate: {
        summary:
          'Le Full Fine-Tuning exige 112 Go de VRAM pour un 7B ! Passez à LoRA r=16 sur Toutes les Linéaires (Attn + MLP) pour <= 26 Go et qualité >= 90 %.',
        codeLines: [
          '# Remplacer 112 Go Full FT par LoRA All-Linear (r=16, alpha=32)',
          'cfg = LoraConfig(',
          '    r=16, lora_alpha=32, lora_dropout=0.05,',
          '    target_modules=["q_proj","k_proj","v_proj","o_proj","gate_proj","up_proj","down_proj"]',
          ')',
          '# Réduit VRAM 112 Go -> 21.5 Go à qualité équivalente !',
        ],
        challenge: {
          prompt:
            'Corriger OOM Full-FT : 112 Go saturent un GPU ! Utilisez LoRA sur Toutes les Linéaires pour VRAM <= 26 Go et Qualité >= 90 %.',
          successFeedback: 'VRAM divisée par 5 ! LoRA all-linear tient sur un GPU 24 Go avec 97 % de qualité.',
          hintFeedback: 'Réglez Rang r = 16 et Projections Cibles sur Toutes Linéaires (Attn + MLP).',
        },
      },
      advanced: {
        summary:
          'Rang r=1 sur Q/V avec α/r = 16.0 et branche non fusionnée diverge et ajoute +18 % de latence ! Réglez r=16, Toutes Linéaires, α/r=2.0 et Fusionné W₀ + BA.',
        codeLines: [
          '# Réglage Production LoRA Staff & Vérification de Fusion',
          'model = get_peft_model(base, LoraConfig(r=16, lora_alpha=32, target_modules="all-linear"))',
          'trainer.train()  # alpha/r = 2.0 évite toute divergence de logits',
          'merged_model = model.merge_and_unload()  # W\' = W0 + 2.0 * (B @ A)',
          'assert infer_overhead_pct == 0 and adapt_quality >= 95',
          '# 97 % Qualité · 0.88 % Entraînables · 21.5 Go VRAM · 0 % Surcoût !',
        ],
        challenge: {
          prompt:
            'Stabilisation LoRA Staff : Corrigez divergence r=1 + 18 % latence vers LORA OPTIMAL (Qual >= 95 %, +ms = +0 %, VRAM <= 26 Go) !',
          successFeedback: 'Géométrie LoRA maîtrisée ! r=16 all-linear + α/r=2.0 + fusion atteignent 97 % et 0 % surcoût !',
          hintFeedback: 'Choisissez Rang r = 16, Toutes Linéaires, α/r = 2.0 et Fusionné W₀ + BA.',
        },
      },
    },
  },
  'qlora-nf4': {
    title: 'QLoRA, NF4 et Ajustement Économe en Mémoire',
    summary:
      'Faites tenir un fine-tuning 70B sur un seul GPU 48 Go : explorez les quantiles Gaussiens 4-bit NormalFloat (NF4), Double Quantification, Paged 8-bit AdamW et checkpointing.',
    params: {
      basePrecision: {
        label: 'Quantification Poids Base',
        options: { 0: 'Base FP16 (140 Go OOM !)', 1: 'INT4 Uniforme (Écrêté !)', 2: 'NF4 NormalFloat (Gaussien)' },
      },
      doubleQuant: {
        label: 'Double Quantification',
        options: { 0: 'Désactivée (Échelles FP32)', 1: 'Activée (Échelles FP8)' },
      },
      pagedOptim: {
        label: 'Pagination Optimiseur',
        options: { 0: 'AdamW Standard (Pics !)', 1: 'Paged 8-bit AdamW' },
      },
      gradCheckpoint: {
        label: 'Checkpointing d’Activations',
        options: { 0: 'Désactivé (22 Go Activations)', 1: 'Activé (2.6 Go Checkpoints)' },
      },
    },
    architecture: {
      title: 'Stack QLoRA 70B-sur-48Go : Stockage NF4 + Double Quant + Calcul BF16 + Paged Optim',
      nodes: {
        nf4: { label: 'Base NF4 4-Bit', role: 'Bins Gaussiens équiprobables · 99.2 % FP16' },
        dq: { label: 'Double Quant (FP8)', role: 'Compresse échelles de blocs (-2.4 Go)' },
        dequant: { label: 'LoRA Calcul BF16', role: 'Déquantifie à la volée pour les matmuls' },
        paged: { label: 'Paged 8-Bit AdamW', role: 'Décharge pics vers CPU + checkpointing' },
        vram: { label: '40.8 Go / 48 Go OK', role: 'Fine-tune 70B proprement sur 1 GPU' },
      },
    },
    tiers: {
      basic: {
        summary:
          'QLoRA stocke le modèle gelé en 4-bit NormalFloat (NF4), déquantifie à la volée en BF16 lors du calcul et entraîne des adaptateurs LoRA en BF16.',
        codeLines: [
          '# Recette QLoRA 70B sur 1 GPU (NF4 + Double Quant + Paged AdamW)',
          'bnb_cfg = BitsAndBytesConfig(',
          '    load_in_4bit=True, bnb_4bit_quant_type="nf4",',
          '    bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16',
          ')',
          '# Fine-tuning 70B en 40.8 Go VRAM avec 99.2 % de rétention FP16 !',
        ],
        challenge: {
          prompt:
            'Pourquoi 4-bit NormalFloat (NF4) préserve-t-il ~99 % de la qualité FP16 là où INT4 uniforme perd ~12 % ?',
          choices: {
            gaussian_bins: 'Les poids préentraînés suivent une loi normale centrée en zéro, donc NF4 place ses 16 niveaux sur des quantiles Gaussiens équiprobables',
            drop_weights: 'NF4 met définitivement à zéro les 50 % de poids les plus petits',
            fp64_scales: 'NF4 stocke secrètement chaque poids en flottant 64 bits en RAM CPU',
          },
          successFeedback: 'Parfait ! Des bins Gaussiens équiprobables placent la finesse maximale là où vivent les poids !',
          hintFeedback: 'Comparez INT4 Uniforme (87.4 %) et NF4 NormalFloat (99.2 %) sur la cloche 3D !',
        },
      },
      intermediate: {
        summary:
          'Le fine-tuning 70B en FP16 demande 178.5 Go VRAM ! Activez quantification 4-bit, Paged 8-bit AdamW et Checkpointing pour passer sous 48 Go.',
        codeLines: [
          '# Réduire un fine-tune 70B de 178.5 Go -> < 48 Go sur 1 GPU',
          'model = AutoModelForCausalLM.from_pretrained(id, quantization_config=bnb_cfg)',
          'model.gradient_checkpointing_enable()',
          'args = TrainingArguments(optim="paged_adamw_8bit", bf16=True)',
          'assert peak_vram_gb <= 48.0',
          '# Un seul GPU 48 Go entraîne désormais un LLM 70B sans OOM !',
        ],
        challenge: {
          prompt:
            'Franchir le mur 48 Go : 178.5 Go provoquent un OOM immédiat ! Configurez 4-bit + économies mémoire pour 70B VRAM <= 48 Go.',
          successFeedback: '70B tient sur 1 GPU ! Vous avez ramené la VRAM sous le plafond des 48 Go.',
          hintFeedback: 'Passez à NF4 NormalFloat et activez Paged 8-bit AdamW ainsi que Checkpointing.',
        },
      },
      advanced: {
        summary:
          'INT4 uniforme sans Double Quant, Paged Optim ni Checkpointing explose à 76 Go OOM et chute à 87.4 % ! Activez les 4 piliers QLoRA pour QLORA OPTIMAL.',
        codeLines: [
          '# Stack QLoRA Complet Staff (NF4 + Double Quant + Paged + Checkpoint)',
          'assert bnb_cfg.bnb_4bit_quant_type == "nf4" and bnb_cfg.bnb_4bit_use_double_quant',
          'assert optim == "paged_adamw_8bit" and model.is_gradient_checkpointing',
          'trainer.train()  # Déquantifie NF4 -> BF16 par tuile matmul',
          'assert peak_vram_gb <= 42.0 and fp16_retention_pct >= 99.0',
          '# 40.8 Go VRAM · 99.2 % Rétention FP16 · QLORA OPTIMAL !',
        ],
        challenge: {
          prompt:
            'Maîtrise 70B 1-GPU Staff : Corrigez écrêtage INT4 et 76 Go OOM vers QLORA OPTIMAL (VRAM <= 42 Go, Rétention FP16 >= 99 %) !',
          successFeedback: 'QLoRA maîtrisé ! NF4 + Double Quant + Paged AdamW + Checkpointing atteignent 40.8 Go et 99.2 % !',
          hintFeedback: 'Activez NF4 NormalFloat, Double Quantification, Paged 8-bit AdamW et Checkpointing.',
        },
      },
    },
  },
  'rlhf-reward-models': {
    title: 'RLHF & Dynamique des Modèles de Récompense',
    summary:
      'Observez une ancre KL 3D élastique retenir la politique PPO à π_ref : détachez-la (β = 0) pour voir la Loi de Goodhart où le score proxy grimpe tandis que la qualité humaine s’effondre.',
    params: {
      klBeta: {
        label: 'Ancre de Pénalité KL (β)',
        options: { 0: 'β = 0.0 (Sans Ancre KL !)', 1: 'β = 0.05 (Ancre Équilibrée)', 2: 'β = 1.0 (Politique Figée)' },
      },
      rmQuality: {
        label: 'Calibration du Modèle RM',
        options: { 0: 'RM Bruité Biaisé Longueur', 1: 'RM Bradley–Terry Débiaisé' },
      },
      ppoClip: {
        label: 'Clipping Politique PPO',
        options: { 0: 'Pas Non Clippés (Instable !)', 1: 'Clip PPO ε = 0.2' },
      },
      trainStepsK: { label: 'Pas de Rollout RL (K)' },
    },
    architecture: {
      title: 'Pipeline RLHF PPO : RM Bradley–Terry Débiaisé + Politique Clippée + Ancre KL',
      nodes: {
        pref: { label: 'Paires Débiaisées', role: 'Paires humaines y_w > y_l contrôlées' },
        rm: { label: 'RM Bradley–Terry', role: 'Note les réponses candidates r_φ(x, y)' },
        ppo: { label: 'Politique PPO Clip', role: 'Clipping région de confiance ε = 0.2' },
        kl: { label: 'Ancre β·KL(π||π₀)', role: 'Empêche la dérive Goodhart loin de SFT' },
        human: { label: '95 % Aligné Humain', role: 'Haut taux de victoire · KL maîtrisée ~3.9' },
      },
    },
    tiers: {
      basic: {
        summary:
          'RLHF entraîne un modèle de récompense Bradley–Terry sur des paires de préférences, puis optimise la politique par PPO en l’ancrant à π_ref via une pénalité KL contre le reward hacking.',
        codeLines: [
          '# Récompense totale RLHF = proxy moins ancre KL vers π_ref gelé',
          'bt_loss = -F.logsigmoid(rm(x, y_win) - rm(x, y_lose)).mean()',
          'kl_div = (logp_policy - logp_ref).sum(dim=-1)',
          'total_reward = rm(x, y) - beta_kl * kl_div  # Garde-fou Goodhart !',
          'ppo_loss = -torch.min(ratio * adv, ratio.clamp(0.8, 1.2) * adv).mean()',
          '# Garde dérive KL ~3.9 nats et hisse la qualité humaine à 95 % !',
        ],
        challenge: {
          prompt:
            'Pourquoi la pénalité de divergence KL `−β · KL(π_θ || π_ref)` est-elle essentielle pendant l’optimisation PPO en RLHF ?',
          choices: {
            kl_tether: 'Elle ancre la politique près du SFT fluide pour empêcher PPO d’exploiter les angles morts du modèle de récompense (reward hacking)',
            higher_lr: 'Elle double le taux d’apprentissage à chaque pas pour aller plus vite',
            zero_ref: 'Elle efface les poids SFT de référence pour repartir de bruit aléatoire',
          },
          successFeedback: 'Exact ! Sans ancre KL, la récompense proxy explose tandis que la vraie qualité humaine s’effondre !',
          hintFeedback: 'Basculez Ancre KL entre β = 0.0 (REWARD HACKING!) et β = 0.05 (RLHF OPTIMAL) !',
        },
      },
      intermediate: {
        summary:
          'Avec β = 0 sur 14K pas, la dérive KL bondit à 38.1 et plonge dans le reward hacking ! Réactivez l’ancre équilibrée (β = 0.05) et modérez les pas.',
        codeLines: [
          '# Rétablir l’ancre KL pour stopper le reward hacking de Goodhart',
          'beta_kl = 0.05  # Cible adaptative KL <= 6.0 nats',
          'shaped_r = rm_score - beta_kl * (logp_pi - logp_ref)',
          'if kl_est > 6.0: beta_kl *= 1.5  # Arrêt anticipé ou serrage KL',
          'assert not reward_hacked and human_gold_score >= 88',
          '# Restaure l’alignement humain réel sans perdre le signal !',
        ],
        challenge: {
          prompt:
            'Stopper le Reward Hacking : β = 0 a poussé la KL à 38.1 ! Atteignez Goodhart = Clean, KL Drift <= 8 et Human Gold >= 88 %.',
          successFeedback: 'Reward hacking stoppé ! L’ancre KL a maîtrisé la dérive et restauré la vraie qualité.',
          hintFeedback: 'Réglez Ancre KL sur β = 0.05 et modérez les pas de rollout (4–10K).',
        },
      },
      advanced: {
        summary:
          'β = 0 + RM biaisé longueur + PPO non clippé sur 16K pas provoque l’effondrement total ! Activez RM Débiaisé, Clip PPO ε=0.2, β=0.05 et 4–10K pas.',
        codeLines: [
          '# Stabilisation RLHF Staff : RM Débiaisé + PPO ε=0.2 + β=0.05',
          'rm = train_bradley_terry(pairs, length_penalty_debiased=True)',
          'cfg = PPOConfig(kl_coef=0.05, cliprange=0.2, target_kl=5.0)',
          'policy = run_ppo(sft_model, rm, cfg, max_steps_k=6)',
          'assert eval.human_gold >= 93 and eval.kl_drift <= 6.0',
          '# 95 % Human Gold · KL 3.9 · Clean Goodhart · RLHF OPTIMAL !',
        ],
        challenge: {
          prompt:
            'Récupération RLHF Staff : Corrigez RM biaisé + PPO non clippé + β=0 vers RLHF OPTIMAL (Human Gold >= 93 %, KL <= 6.0) !',
          successFeedback: 'Dynamique RLHF maîtrisée ! RM débiaisé + clipping PPO + ancre KL atteignent 95 % Human Gold !',
          hintFeedback: 'Activez β = 0.05, RM Bradley–Terry Débiaisé, Clip PPO ε = 0.2 et 4–10K pas.',
        },
      },
    },
  },
  'dpo-grpo-alignment': {
    title: 'Alignement DPO & GRPO',
    summary:
      'Explorez l’alignement sans critique en 3D : comparez PPO 4 modèles aux marges analytiques DPO et aux avantages de groupe GRPO sur G rollouts vérifiables.',
    params: {
      algoMode: {
        label: 'Algorithme d’Alignement',
        options: { 0: 'PPO + Critique Valeur (4 Modèles)', 1: 'DPO (Paires Analytiques)', 2: 'GRPO (RL Relatif de Groupe)' },
      },
      betaTemp: {
        label: 'Température KL / Marge β',
        options: { 0: 'β = 0.01 (Effondrement !)', 1: 'β = 0.1 (Équilibré)', 2: 'β = 1.0 (Sous-Décalage)' },
      },
      groupSizeG: { label: 'Taille de Groupe GRPO (G)' },
      verifierOn: {
        label: 'Signal Préférence / Vérifieur',
        options: { 0: 'Labels Bruités Non Vérifiés', 1: 'Paires Propres / Vérifieur Exact' },
      },
    },
    architecture: {
      title: 'Alignement Sans Critique : Récompense Implicite DPO & RL Vérifiable GRPO',
      nodes: {
        rollout: { label: 'Groupe Rollout G = 8', role: 'Échantillonne des CoT variées par prompt' },
        ref: { label: '2 Modèles VRAM (0 Critique)', role: 'Supprime le LLM Critique — -50 % VRAM' },
        adv: { label: 'Norme Groupe A_i=(r-μ)/σ', role: 'Vérifieur exact math/code note le groupe' },
        loss: { label: 'Porte β = 0.1 Stable', role: 'Évite l’effondrement de vraisemblance' },
        eval: { label: '96 % Gain Raisonnement', role: 'RL vérifiable résistant au hacking' },
      },
    },
    tiers: {
      basic: {
        summary:
          'DPO dérive une perte analytique directe entre politique et π_ref, tandis que GRPO remplace le Critique PPO par des avantages normalisés A_i = (r_i − μ)/σ sur G rollouts.',
        codeLines: [
          '# Avantage de groupe GRPO sans critique + perte analytique DPO',
          'rewards = torch.tensor([exact_verifier(y) for y in group_rollouts])',
          'adv = (rewards - rewards.mean()) / (rewards.std() + 1e-8)',
          'dpo_margin = beta * ((logp_w - ref_w) - (logp_l - ref_l))',
          'dpo_loss = -F.logsigmoid(dpo_margin).mean()',
          '# Zéro réseau Critique -> 50 % VRAM et 96 % raisonnement vérifiable !',
        ],
        challenge: {
          prompt:
            'Quel goulot d’étranglement architectural majeur du PPO-RLHF classique DPO et GRPO éliminent-ils tous deux ?',
          choices: {
            critic_free: 'Ils suppriment le réseau Critique de Valeur séparé (divisant par deux la VRAM d’alignement et la variance du critique)',
            no_ref_model: 'Ils suppriment les têtes d’attention du transformer pendant le fine-tuning',
            supervised_only: 'Ils remplacent la descente de gradient par des tables k-NN',
          },
          successFeedback: 'Exact ! Supprimer le Critique divise la VRAM par deux et propulse les modèles de raisonnement via GRPO !',
          hintFeedback: 'Comparez VRAM Models pour PPO (4 Modèles) vs DPO / GRPO (2 Modèles) !',
        },
      },
      intermediate: {
        summary:
          'PPO à 4 modèles consomme 2.1× VRAM ! Passez à DPO ou GRPO sans critique (2 modèles) tout en gardant Reasoning >= 85 %.',
        codeLines: [
          '# Remplacer PPO 4 modèles par DPO ou GRPO 2 modèles sans critique',
          'cfg = GRPOConfig(num_generations=8, beta=0.1, bf16=True)',
          'trainer = GRPOTrainer(model, reward_funcs=[math_code_verifier], args=cfg)',
          'assert models_in_vram == 2  # Politique + Référence gelée uniquement !',
          'assert eval.reasoning_gain_pct >= 85',
          '# Divise la VRAM par deux tout en augmentant le raisonnement !',
        ],
        challenge: {
          prompt:
            'Supprimer le Critique Lourd : PPO charge 4 modèles en VRAM ! Atteignez VRAM Models = 2 et Reasoning >= 85 %.',
          successFeedback: 'Critique éliminé ! Vous avez divisé la VRAM par deux tout en gardant >= 85 % en raisonnement.',
          hintFeedback: 'Passez à DPO ou GRPO (avec Taille de Groupe G >= 8 pour GRPO).',
        },
      },
      advanced: {
        summary:
          'GRPO avec G = 2, β = 0.01 et récompenses bruitées s’effondre ! Activez Vérifieur Exact, β = 0.1 et Groupe G >= 8 pour GRPO OPTIMAL (96 %).',
        codeLines: [
          '# Recette GRPO Staff Raisonnement (G >= 8, β = 0.1, Vérifieur Exact)',
          'rollouts = sample_group(policy, prompt, G=8, temp=0.9)',
          'r = [1.0 if unit_test_passes(y) else 0.0 for y in rollouts]',
          'A = (r - mean(r)) / (std(r) + 1e-8)  # Baseline stable dès G >= 8',
          'loss = grpo_clipped_objective(policy, ref, rollouts, A, beta=0.1)',
          '# 96 % Raisonnement · 2 Modèles VRAM · Marge Stable · GRPO OPTIMAL !',
        ],
        challenge: {
          prompt:
            'Réglage GRPO Staff : Corrigez l’effondrement bruité G=2 vers GRPO OPTIMAL (Reasoning >= 94 %, VRAM Models = 2, Margin = Stable) !',
          successFeedback: 'GRPO maîtrisé ! G >= 8 rollouts + vérifieur exact + β=0.1 atteignent 96 % sans critique !',
          hintFeedback: 'Gardez GRPO, réglez β = 0.1, Vérifieur Exact et montez Taille de Groupe G >= 8.',
        },
      },
    },
  },
  'synthetic-distillation': {
    title: 'Données Synthétiques & Distillation',
    summary:
      'Observez un Enseignant 3D distiller son savoir à travers un tamis Vérifieur, MinHash Dedupe et Décontamination 13-grammes vers un Étudiant rapide — sans Model Collapse.',
    params: {
      distillSource: {
        label: 'Signal de Distillation',
        options: { 0: 'Auto-Boucle Non Filtrée (Collapse !)', 1: 'Rejection Sampling Enseignant', 2: 'Logits Enseignant + Vérifieur' },
      },
      diversityDedupe: {
        label: 'Diversité & Déduplication',
        options: { 0: 'Désactivée (Mode Collapse)', 1: 'MinHash + Dédupe Sémantique' },
      },
      decontamCheck: {
        label: 'Décontamination Benchmarks',
        options: { 0: 'Désactivée (28 % Fuite Test !)', 1: 'Décontamination 13-Grammes' },
      },
      studentSizeB: {
        label: 'Taille du Modèle Étudiant',
        options: { 0: 'Étudiant 3B (18× Rapide)', 1: 'Étudiant 8B (9.5× Rapide)', 2: 'Étudiant 14B (5.2× Rapide)' },
      },
    },
    architecture: {
      title: 'Pipeline Distillation : Logits Enseignant → Vérifieur → Dédupe → Décontam → Étudiant 8B',
      nodes: {
        teacher: { label: 'Enseignant Frontière', role: 'Produit logits souples et traces CoT' },
        filter: { label: 'Filtre Vérifieur', role: 'Ne garde que les traces exactes vérifiées' },
        dedupe: { label: 'MinHash + Sem Dédupe', role: 'Préserve les queues contre le collapse' },
        decontam: { label: 'Décontam 13-Grammes', role: 'Garantit 0 % fuite de benchmarks d’éval' },
        student: { label: 'Étudiant 8B (9.5×)', role: 'Retient 95 % de qualité à 1/10 du coût' },
      },
    },
    tiers: {
      basic: {
        summary:
          'La distillation transfère les capacités d’un enseignant frontière vers un étudiant 10× moins cher en combinant logits/traces, vérification, déduplication et décontamination.',
        codeLines: [
          '# Distillation Enseignant->Étudiant vérifiée avec Dédupe & Décontam',
          'traces = [y for y in teacher.sample(prompts, n=8) if verifier(y)]',
          'clean = minhash_semantic_dedupe(traces, sim_thresh=0.85)',
          'safe = decontaminate_ngrams(clean, eval_suites, n=13)',
          'loss = 0.5 * ce_loss(student, safe) + 0.5 * kl_div(student_logits, teacher_logits)',
          '# Étudiant 8B retient 95 % qualité Enseignant à 9.5x moindre coût !',
        ],
        challenge: {
          prompt:
            'Qu’est-ce qui empêche les pipelines synthétiques de subir le « Model Collapse » (perte des queues de distribution et de diversité) ?',
          choices: {
            verify_diverse: 'Ancrer les sorties synthétiques par vérifieurs externes, mêler données réelles/enseignant et imposer une déduplication sémantique',
            raw_self_loop: 'Réentraîner récursivement un modèle uniquement sur ses propres sorties non filtrées pendant 10 générations',
            skip_decontam: 'Entraîner directement sur les benchmarks de test sans décontamination',
          },
          successFeedback: 'Exact ! Vérification externe + diversité sémantique gardent la distribution de l’étudiant vive et saine !',
          hintFeedback: 'Comparez Auto-Boucle Non Filtrée (MODEL COLLAPSE! 46 %) et Logits Enseignant + Vérifieur + Dédupe (95 %) !',
        },
      },
      intermediate: {
        summary:
          'L’auto-boucle non filtrée fait chuter la rétention à 46 % ! Passez à une source Enseignant et activez MinHash + Dédupe Sémantique pour >= 86 %.',
        codeLines: [
          '# Briser le Model Collapse : Sampling Enseignant Vérifié + Dédupe',
          'verified = rejection_sample(teacher, prompts, verifier=exact_oracle)',
          'diverse = semantic_dedupe(verified, minhash_bands=16)',
          'student = finetune_student(base_8b, diverse)',
          'assert not model_collapse and teacher_retain_pct >= 86',
          '# Restaure les queues et hisse la rétention de 46 % -> 87 %+ !',
        ],
        challenge: {
          prompt:
            'Guérir le Model Collapse : l’auto-boucle est tombée à 46 % ! Activez Enseignant + Dédupe pour Healthy et Teacher Retain >= 86 %.',
          successFeedback: 'Model Collapse guéri ! Les données vérifiées + dédupe ont restauré la couverture des queues.',
          hintFeedback: 'Choisissez Rejection Sampling ou Logits Enseignant + Vérifieur et activez MinHash + Dédupe Sémantique.',
        },
      },
      advanced: {
        summary:
          'Une auto-boucle 3B sans dédupe ni décontam subit Collapse (46 %) ET 28 % fuite benchmark ! Passez aux Logits Enseignant + Vérifieur, Dédupe, 13-Grammes et Étudiant >= 8B.',
        codeLines: [
          '# Pipeline Distillation Staff (0 % Fuite · Zéro Collapse · 95 % Rétention)',
          'kd_data = verify_and_dedupe(teacher_logits_and_traces, sim_max=0.85)',
          'kd_data = remove_13gram_overlaps(kd_data, eval_benchmarks)',
          'student = distill_kl_ce(base="8B", dataset=kd_data, temp=2.0)',
          'assert bench_leak_pct == 0 and teacher_retain_pct >= 93',
          '# 95 % Rétention · 9.5x Vitesse · 0 % Fuite · DISTILL OPTIMAL !',
        ],
        challenge: {
          prompt:
            'Maîtrise Distillation Staff : Corrigez collapse + 28 % fuite vers DISTILL OPTIMAL (Teacher Retain >= 93 %, Bench Leak = 0 %) !',
          successFeedback: 'Distillation maîtrisée ! Logits vérifiés + dédupe + 13-grammes atteignent 95 % avec 0 % fuite !',
          hintFeedback: 'Activez Logits Enseignant + Vérifieur, MinHash Dédupe, 13-Grammes et choisissez Étudiant 8B ou 14B.',
        },
      },
    },
  },
};
