export default {
  'sft-instruction-formatting': {
    title: 'Supervised Fine-Tuning (SFT)',
    summary:
      'Inspiziere 3D-Chat-Tokenströme: maskiere Nutzer-Prompts auf -100, packe Sequenzen mit block-diagonaler Attention und stoppe vor katastrophalem Vergessen.',
    params: {
      promptLossMask: {
        label: 'Prompt-Loss-Maskierung',
        options: { 0: 'Unmaskiert (Trainiert auf Prompt!)', 1: 'Nur-Assistent-Loss-Maske' },
      },
      seqPacking: {
        label: 'Sequenz-Packing',
        options: { 0: 'Gepaddete Batches (38 % Util)', 1: 'Gepackt + Block-Diag-Maske' },
      },
      epochs: { label: 'SFT-Epochen' },
      dataQuality: {
        label: 'Datensatz-Kuratierung',
        options: { 0: 'Rauschender 500K-Web-Scrape', 1: 'Kuratierte 10K Gold (LIMA)' },
      },
    },
    architecture: {
      title: 'Produktive SFT-Pipeline: Assistent-Loss-Maske (-100) + Block-Diagonales Packing',
      nodes: {
        tmpl: { label: 'Kuratierte ChatML-Züge', role: '10K vielfältige, geprüfte Instruktionspaare' },
        mask: { label: 'Prompt-Maske (-100)', role: 'Nullt Loss über System-/Nutzer-Prompts' },
        pack: { label: 'Block-Diag-Packing', role: '94 % GPU-Auslastung ohne Cross-Doc-Bleed' },
        step: { label: '2–3 Kosinus-Epochen', role: 'Verhindert Auswendiglernen & Vergessensdrift' },
        eval: { label: '96 % Ausgerichtetes SFT', role: 'Hohe Instruktionsgüte · <= 4 % Vergessen' },
      },
    },
    tiers: {
      basic: {
        summary:
          'SFT richtet ein Basis-LLM auf Chat-Vorlagen aus, indem Cross-Entropy-Loss ausschließlich auf Assistenten-Tokens berechnet wird (Prompts auf -100 maskiert).',
        codeLines: [
          '# Supervised Fine-Tuning mit Nur-Assistent-Loss-Maske (-100)',
          'tokens = tokenizer.apply_chat_template(messages, tokenize=True)',
          'labels = tokens.clone()',
          'labels[:assistant_start_idx] = -100  # Prompt-Tokens im CE-Loss ignorieren!',
          'loss = F.cross_entropy(logits[:, :-1], labels[:, 1:], ignore_index=-100)',
          '# Trainiert Antwortstil & Format ohne Nutzereingaben auswendig zu lernen!',
        ],
        challenge: {
          prompt:
            'Warum maskieren produktive SFT-Pipelines Nutzer-/System-Prompt-Tokens mit `ignore_index = -100` im Cross-Entropy-Loss?',
          choices: {
            assistant_mask: 'Damit Gradienten dem Modell beibringen, Assistenten-Antworten zu erzeugen, statt Kapazität für das Vorhersagen von Nutzerprompts zu verschwenden',
            more_epochs: 'Weil Prompt-Maskierung 50 Trainings-Epochen ohne Overfitting erlaubt',
            zero_pad: 'Weil Transformer keine Attention über Tokens mit Label -100 berechnen können',
          },
          successFeedback: 'Volltreffer! Prompt-Tokens bleiben im Attention-Kontext sichtbar, während Gradienten zu 100 % auf Antworten zielen!',
          hintFeedback: 'Vergleiche Unmaskiert (PROMPT LEAKAGE!) mit Nur-Assistent-Loss-Maske im 3D-Tokenstrom!',
        },
      },
      intermediate: {
        summary:
          'Unmaskierte Prompts und Zero-Padding verschwenden 82 % der Rechenleistung (38 % GPU-Util)! Aktiviere Nur-Assistent-Maske und Gepackt + Block-Diag-Maske.',
        codeLines: [
          '# 62 % Padding-Verschwendung mit FlashAttention varlen Packing beseitigen',
          'packed_ids, cu_seqlens = pack_samples_to_max_len(dataset, max_len=4096)',
          'out = flash_attn_varlen_func(q, k, v, cu_seqlens, causal=True)',
          '# Block-diagonale cu_seqlens verhindern Cross-Sample-Attention-Leaks!',
          'loss = masked_assistant_ce_loss(out, packed_labels, ignore_index=-100)',
          '# Hebt GPU-Auslastung von 38 % -> 94 % bei sauberen Gradienten!',
        ],
        challenge: {
          prompt:
            'SFT-Effizienz heilen: Unmaskierte + gepaddete Batches erreichten nur 38 % GPU-Util! Erreiche GPU Util >= 90 % und Instruct Acc >= 90 %.',
          successFeedback: 'Gepacktes SFT aktiv! 94 % GPU-Auslastung ohne Prompt-Loss-Leakage.',
          hintFeedback: 'Wähle Nur-Assistent-Loss-Maske und Gepackt + Block-Diag-Maske.',
        },
      },
      advanced: {
        summary:
          'Ein rauschender 500K-Scrape über 9 Epochen ohne Maske/Packing führt zu 68 % katastrophalem Vergessen! Kuratiere 10K Gold, maskiere Prompts, packe Batches und begrenze auf 2–3 Epochen.',
        codeLines: [
          '# Staff SFT-Rezept (LIMA-Qualität + Varlen-Packing + Kosinus-Stopp)',
          'ds = filter_dedupe_gold_sft(raw_500k, target_n=10_000)',
          'cfg = SFTConfig(packing=True, assistant_only_loss=True, num_epochs=3)',
          'trainer = SFTTrainer(model, train_dataset=ds, args=cfg, lr=2e-5)',
          'assert metrics.gpu_util >= 90 and metrics.forgetting_pct <= 8',
          '# 96 % Instruct Acc · 94 % GPU Util · 4 % Vergessen · SFT OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Staff SFT-Rettung: Heile das 9-Epochen-Vergessens-Desaster zu SFT OPTIMAL (Instruct >= 92 %, Forgetting <= 8 %, GPU Util >= 90 %)!',
          successFeedback: 'SFT gemeistert! Kuratierte Golddaten + Assistent-Maske + Packing + 2–3 Epochen trafen 96 % & 4 % Vergessen!',
          hintFeedback: 'Aktiviere Assistent-Maske, Block-Diag-Packing, Kuratierte 10K Gold und senke Epochen auf 2–3.',
        },
      },
    },
  },
  'lora-geometry': {
    title: 'LoRA Niedrigrang-Adapter-Geometrie',
    summary:
      'Visualisiere eine eingefrorene Basismatrix W₀ neben dem Niedrigrang-Flaschenhals A → B: justiere Rang r, alle linearen Module, α/r-Skalierung und latenzfreies Mergen.',
    params: {
      rankR: {
        label: 'Adapter-Rang r',
        options: { 0: 'Rang r = 1 (Unterfit)', 1: 'Rang r = 16 (Sweet Spot)', 2: 'Rang r = 128 (Schwer)', 3: 'Full Fine-Tune (100 % W)' },
      },
      targetModules: {
        label: 'Ziel-Projektionen',
        options: { 0: 'Nur Q / V Attention', 1: 'Alle Linears (Attn + MLP)' },
      },
      alphaRatio: {
        label: 'Skalierungsfaktor α / r',
        options: { 0: 'α/r = 0.125 (Schwach)', 1: 'α/r = 2.0 (Balanciert)', 2: 'α/r = 16.0 (Divergenz!)' },
      },
      mergeWeights: {
        label: 'Deployment-Merge',
        options: { 0: 'Ungemergter Zweig (+18 %)', 1: 'Gemergt W₀ + BA (0 % Overhead)' },
      },
    },
    architecture: {
      title: 'LoRA Niedrigrang-Adaption: Gefrorenes W₀ + (α/r)·B·A → Latenzfreies Mergen',
      nodes: {
        frozen: { label: 'Gefrorene Basis W₀', role: '4096×4096 Basisgewichte · 0 Optimizer-RAM' },
        loraA: { label: 'Down-Proj A (r×d)', role: 'Gauß-Init projiziert in Rang-16-Kern' },
        loraB: { label: 'Up-Proj B (d×r)', role: 'Null-Init auf alle Attn + MLP Linears' },
        scale: { label: 'Skalier-Strahl (α/r)', role: 'Balanciertes α=32, r=16 stabilisiert Updates' },
        merge: { label: "Gemergtes W' (0 % +ms)", role: 'Faltet BA für 0 % Inferenz-Latenz in W₀' },
      },
    },
    tiers: {
      basic: {
        summary:
          'LoRA friert W₀ ein und lernt ein winziges Niedrigrang-Update ΔW = (α/r)·B·A (r ≪ d), spart ~99 % trainierbare Parameter und faltet sich latenzfrei in W₀.',
        codeLines: [
          '# LoRA Forward + latenzfreier Gewichts-Merge fürs Serving',
          'A = nn.Parameter(torch.randn(r, d_in) * (1 / r**0.5))',
          'B = nn.Parameter(torch.zeros(d_out, r))  # Null-Init -> ΔW=0 bei Schritt 0',
          'y = F.linear(x, W0) + (alpha / r) * F.linear(F.linear(x, A), B)',
          'W_merged = W0 + (alpha / r) * (B @ A)   # Ein einziger Matmul im Serving!',
          '# 0.88 % Parameter · 21.5 GB VRAM · 0 % Inferenz-Overhead!',
        ],
        challenge: {
          prompt:
            'Wie erreicht LoRA nahezu Full-Fine-Tuning-Qualität bei < 1 % trainierbaren Parametern und 0 % Inferenz-Latenz-Overhead?',
          choices: {
            low_rank_ba: 'Es friert W₀ ein, trainiert Niedrigrang-Faktoren B·A (r ≪ d) auf linearen Schichten und faltet (α/r)BA vor dem Deployment direkt in W₀',
            prune_w: 'Es löscht 99 % der Gewichte in W₀ während des Trainings dauerhaft',
            extra_layers: 'Es hängt 16 zusätzliche Transformer-Blöcke sequenziell an die Inferenz an',
          },
          successFeedback: 'Volltreffer! Niedrigrang-Faktorisierung spart Optimizer-RAM und faltet sich ohne Extra-Matmul in W₀!',
          hintFeedback: 'Vergleiche Full Fine-Tune (112 GB VRAM!) mit Rang r=16 + Gemergt W₀ + BA (21.5 GB, +0 % Latenz)!',
        },
      },
      intermediate: {
        summary:
          'Full Fine-Tuning braucht 112 GB VRAM für ein 7B-Modell! Wechsle auf LoRA Rang r=16 über Alle Linears (Attn + MLP) für <= 26 GB VRAM und >= 90 % Qualität.',
        codeLines: [
          '# 112 GB Full FT durch All-Linear LoRA (r=16, alpha=32) ersetzen',
          'cfg = LoraConfig(',
          '    r=16, lora_alpha=32, lora_dropout=0.05,',
          '    target_modules=["q_proj","k_proj","v_proj","o_proj","gate_proj","up_proj","down_proj"]',
          ')',
          '# Senkt VRAM von 112 GB -> 21.5 GB bei gleicher Qualität!',
        ],
        challenge: {
          prompt:
            'Full-FT VRAM-OOM beheben: 112 GB sprengen eine GPU! Nutze LoRA auf Allen Linears für VRAM <= 26 GB und Adapt Qual >= 90 %.',
          successFeedback: 'VRAM um 5× gesenkt! All-Linear LoRA passt bequem auf eine 24-GB-GPU bei 97 % Qualität.',
          hintFeedback: 'Setze Adapter-Rang auf r = 16 und Ziel-Projektionen auf Alle Linears (Attn + MLP).',
        },
      },
      advanced: {
        summary:
          'Rang r=1 nur auf Q/V mit α/r = 16.0 und ungemergtem Serving divergiert und kostet +18 % Latenz! Stelle r=16, Alle Linears, α/r=2.0 und Gemergt W₀ + BA ein.',
        codeLines: [
          '# Staff LoRA Produktions-Tuning & Gewichts-Merge-Prüfung',
          'model = get_peft_model(base, LoraConfig(r=16, lora_alpha=32, target_modules="all-linear"))',
          'trainer.train()  # Balanciertes alpha/r = 2.0 verhindert Logit-Divergenz',
          'merged_model = model.merge_and_unload()  # W\' = W0 + 2.0 * (B @ A)',
          'assert infer_overhead_pct == 0 and adapt_quality >= 95',
          '# 97 % Qualität · 0.88 % Parameter · 21.5 GB VRAM · 0 % Overhead!',
        ],
        challenge: {
          prompt:
            'Staff LoRA-Stabilisierung: Heile Rang-1-Divergenz + 18 % Overhead zu LORA OPTIMAL (Qual >= 95 %, +ms = +0 %, VRAM <= 26 GB)!',
          successFeedback: 'LoRA-Geometrie gemeistert! r=16 auf allen Linears mit α/r=2.0 und Merge erreichte 97 % & 0 % Overhead!',
          hintFeedback: 'Wähle Rang r = 16, Alle Linears (Attn + MLP), α/r = 2.0 und Gemergt W₀ + BA.',
        },
      },
    },
  },
  'qlora-nf4': {
    title: 'QLoRA, NF4 & Speichereffizientes Tuning',
    summary:
      'Passe ein 70B-LLM-Fine-Tuning auf eine einzige 48-GB-GPU: inspiziere Gauß-optimale 4-Bit-NormalFloat-Bins (NF4), Double Quantization, Paged 8-Bit AdamW und Checkpointing.',
    params: {
      basePrecision: {
        label: 'Basisgewichts-Quantisierung',
        options: { 0: 'FP16 Basis (140 GB OOM!)', 1: 'Uniformes INT4 (Gekappt!)', 2: 'NF4 NormalFloat (Gauß)' },
      },
      doubleQuant: {
        label: 'Double Quantization',
        options: { 0: 'Aus (FP32 Block-Skalen)', 1: 'An (FP8 Quantisierte Skalen)' },
      },
      pagedOptim: {
        label: 'Optimizer-Paging',
        options: { 0: 'Standard AdamW (Spikes!)', 1: 'Paged 8-Bit AdamW' },
      },
      gradCheckpoint: {
        label: 'Aktivierungs-Checkpointing',
        options: { 0: 'Aus (22 GB Aktivierungen)', 1: 'An (2.6 GB Checkpoints)' },
      },
    },
    architecture: {
      title: 'QLoRA 70B-auf-48GB-Stack: NF4-Speicher + Double Quant + BF16-Compute + Paged Optim',
      nodes: {
        nf4: { label: '4-Bit NF4 Basis', role: 'Flächengleiche Gauß-Bins · 99.2 % FP16' },
        dq: { label: 'Double Quant (FP8)', role: 'Komprimiert Block-Skalen (spart 2.4 GB)' },
        dequant: { label: 'BF16 Compute LoRA', role: 'Dequantisiert Blöcke live für Matmuls' },
        paged: { label: 'Paged 8-Bit AdamW', role: 'Lagert RAM-Spikes aus + Checkpointing' },
        vram: { label: '40.8 GB / 48 GB Fit', role: 'Trainiert 70B sauber auf 1 GPU' },
      },
    },
    tiers: {
      basic: {
        summary:
          'QLoRA speichert die gefrorene Basis in optimalem 4-Bit NormalFloat (NF4), dequantisiert live zu BF16 beim Rechnen und trainiert BF16-LoRA-Adapter.',
        codeLines: [
          '# QLoRA 70B Single-GPU-Rezept (NF4 + Double Quant + Paged AdamW)',
          'bnb_cfg = BitsAndBytesConfig(',
          '    load_in_4bit=True, bnb_4bit_quant_type="nf4",',
          '    bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16',
          ')',
          '# Passt 70B-Fine-Tuning in 40.8 GB VRAM bei 99.2 % FP16-Erhalt!',
        ],
        challenge: {
          prompt:
            'Warum bewahrt 4-Bit NormalFloat (NF4) ~99 % der FP16-Qualität, während uniformes INT4 ~12 % verliert?',
          choices: {
            gaussian_bins: 'Vortrainierte Gewichte folgen einer zentrierten Normalverteilung, sodass NF4 seine 16 Bins auf gleiche Gauß-Quantile legt',
            drop_weights: 'NF4 setzt die kleinsten 50 % der Gewichte dauerhaft auf Null',
            fp64_scales: 'NF4 speichert heimlich jedes Gewicht in 64-Bit-Float im CPU-RAM',
          },
          successFeedback: 'Volltreffer! Flächengleiche Gauß-Quantile platzieren die höchste Präzision genau dort, wo Gewichte dicht liegen!',
          hintFeedback: 'Vergleiche Uniformes INT4 (87.4 %) mit NF4 NormalFloat (99.2 %) auf der 3D-Glockenkurve!',
        },
      },
      intermediate: {
        summary:
          'FP16-70B-Tuning braucht 178.5 GB VRAM! Aktiviere 4-Bit-Quantisierung, Paged 8-Bit AdamW und Checkpointing für <= 48 GB auf einer GPU.',
        codeLines: [
          '# 70B-Fine-Tuning von 178.5 GB -> < 48 GB Single-GPU schrumpfen',
          'model = AutoModelForCausalLM.from_pretrained(id, quantization_config=bnb_cfg)',
          'model.gradient_checkpointing_enable()',
          'args = TrainingArguments(optim="paged_adamw_8bit", bf16=True)',
          'assert peak_vram_gb <= 48.0',
          '# Eine einzige 48-GB-GPU trainiert jetzt 70B ohne OOM!',
        ],
        challenge: {
          prompt:
            '48-GB-VRAM-Wand durchbrechen: 178.5 GB führten sofort zu CUDA OOM! Konfiguriere 4-Bit + Sparmaßnahmen für 70B VRAM <= 48 GB.',
          successFeedback: '70B passt auf 1 GPU! Du hast VRAM sauber unter die 48-GB-Decke gesenkt.',
          hintFeedback: 'Wähle NF4 NormalFloat und aktiviere Paged 8-Bit AdamW sowie Aktivierungs-Checkpointing.',
        },
      },
      advanced: {
        summary:
          'Uniformes INT4 ohne Double Quant, Paged Optim oder Checkpointing erzeugt 76 GB OOM und kappt Qualität auf 87.4 %! Aktiviere alle 4 QLoRA-Säulen für QLORA OPTIMAL.',
        codeLines: [
          '# Staff QLoRA Komplett-Stack (NF4 + Double Quant + Paged + Checkpoint)',
          'assert bnb_cfg.bnb_4bit_quant_type == "nf4" and bnb_cfg.bnb_4bit_use_double_quant',
          'assert optim == "paged_adamw_8bit" and model.is_gradient_checkpointing',
          'trainer.train()  # Dequantisiert NF4 -> BF16 pro Matmul-Kachel',
          'assert peak_vram_gb <= 42.0 and fp16_retention_pct >= 99.0',
          '# 40.8 GB VRAM · 99.2 % FP16-Erhalt · QLORA OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Staff 70B Single-GPU-Meisterschaft: Heile INT4-Clipping & 76 GB OOM zu QLORA OPTIMAL (VRAM <= 42 GB, FP16 Retain >= 99 %)!',
          successFeedback: 'QLoRA gemeistert! NF4 + Double Quant + Paged AdamW + Checkpointing trafen 40.8 GB & 99.2 % Erhalt!',
          hintFeedback: 'Aktiviere NF4 NormalFloat, Double Quantization, Paged 8-Bit AdamW und Aktivierungs-Checkpointing.',
        },
      },
    },
  },
  'rlhf-reward-models': {
    title: 'RLHF & Reward-Model-Dynamik',
    summary:
      'Sieh einen elastischen 3D-KL-Anker die PPO-Policy an π_ref binden: löse den Anker (β = 0) für Goodharts Gesetz, bei dem Proxy-Reward steigt während menschliche Güte kollabiert.',
    params: {
      klBeta: {
        label: 'KL-Strafanker (β)',
        options: { 0: 'β = 0.0 (Kein KL-Anker!)', 1: 'β = 0.05 (Balancierter Anker)', 2: 'β = 1.0 (Eingefrorene Policy)' },
      },
      rmQuality: {
        label: 'Reward-Model-Kalibrierung',
        options: { 0: 'Rauschendes Längen-Bias-RM', 1: 'Entzerrtes Bradley–Terry-RM' },
      },
      ppoClip: {
        label: 'PPO-Policy-Clipping',
        options: { 0: 'Ungeclippte Schritte (Volatil!)', 1: 'PPO Clip ε = 0.2' },
      },
      trainStepsK: { label: 'RL-Rollout-Schritte (K)' },
    },
    architecture: {
      title: 'RLHF PPO-Pipeline: Entzerrtes Bradley–Terry-RM + Geclippte Policy + KL-Anker an π_ref',
      nodes: {
        pref: { label: 'Entzerrte Präf.-Paare', role: 'Längenkontrollierte y_w > y_l Paare' },
        rm: { label: 'Bradley–Terry-RM', role: 'Bewertet Antwortkandidaten r_φ(x, y)' },
        ppo: { label: 'PPO Geclippte Policy', role: 'Trust-Region ε=0.2 Ratio-Clipping' },
        kl: { label: 'KL-Anker β·KL(π||π₀)', role: 'Verhindert Goodhart-Drift von SFT-Basis' },
        human: { label: '95 % Mensch-Aligned', role: 'Hohe Win-Rate · Kontrollierte KL ~3.9' },
      },
    },
    tiers: {
      basic: {
        summary:
          'RLHF trainiert ein Bradley–Terry-Reward-Model auf Präferenzpaaren und optimiert die Policy per PPO, gesichert durch eine KL-Strafe zur eingefrorenen SFT-Referenz gegen Reward Hacking.',
        codeLines: [
          '# RLHF Gesamt-Reward = Proxy-Reward minus KL-Anker zu gefrorenem π_ref',
          'bt_loss = -F.logsigmoid(rm(x, y_win) - rm(x, y_lose)).mean()',
          'kl_div = (logp_policy - logp_ref).sum(dim=-1)',
          'total_reward = rm(x, y) - beta_kl * kl_div  # Goodhart-Schutz!',
          'ppo_loss = -torch.min(ratio * adv, ratio.clamp(0.8, 1.2) * adv).mean()',
          '# Hält KL-Drift bei ~3.9 nats und hebt echte Win-Rate auf 95 %!',
        ],
        challenge: {
          prompt:
            'Warum ist die KL-Divergenz-Strafe `−β · KL(π_θ || π_ref)` während der RLHF-Policy-Optimierung unverzichtbar?',
          choices: {
            kl_tether: 'Sie ankert die Policy nahe flüssigem SFT-Verhalten, sodass PPO keine blinden Flecken des Reward-Models ausbeuten kann (Reward Hacking)',
            higher_lr: 'Sie verdoppelt die Lernrate bei jedem Schritt für schnelleres Training',
            zero_ref: 'Sie löscht die SFT-Referenzgewichte, sodass die Policy bei Zufallsrauschen startet',
          },
          successFeedback: 'Volltreffer! Ohne KL-Anker explodiert der Proxy-Reward, während echte menschliche Qualität kollabiert!',
          hintFeedback: 'Schalte den KL-Strafanker zwischen β = 0.0 (REWARD HACKING!) und β = 0.05 (RLHF OPTIMAL) um!',
        },
      },
      intermediate: {
        summary:
          'Bei β = 0 über 14K Schritte schießt der KL-Drift auf 38.1 und stürzt ins Reward Hacking! Aktiviere den balancierten KL-Anker (β = 0.05) und zähme die Schrittzahl.',
        codeLines: [
          '# KL-Anker wieder einklinken, um Goodhart-Reward-Hacking zu stoppen',
          'beta_kl = 0.05  # Adaptives KL-Ziel <= 6.0 nats',
          'shaped_r = rm_score - beta_kl * (logp_pi - logp_ref)',
          'if kl_est > 6.0: beta_kl *= 1.5  # Frühstopp oder Anker anziehen',
          'assert not reward_hacked and human_gold_score >= 88',
          '# Stellt echtes menschliches Alignment sauber wieder her!',
        ],
        challenge: {
          prompt:
            'Reward Hacking stoppen: β = 0 trieb KL-Drift auf 38.1! Erreiche Goodhart = Clean, KL Drift <= 8 und Human Gold >= 88 %.',
          successFeedback: 'Reward Hacking gestoppt! Der KL-Anker brachte den Drift unter Kontrolle und stellte echte Qualität her.',
          hintFeedback: 'Setze KL-Strafanker auf β = 0.05 und wähle moderate Schritte (4–10K).',
        },
      },
      advanced: {
        summary:
          'β = 0 + Längen-Bias-RM + ungeclipptes PPO über 16K Schritte führt zum totalen Goodhart-Kollaps! Aktiviere Entzerrtes RM, PPO Clip ε=0.2, β=0.05 und 4–10K Schritte.',
        codeLines: [
          '# Staff RLHF-Stabilisierung: Entzerrtes RM + PPO ε=0.2 + β=0.05',
          'rm = train_bradley_terry(pairs, length_penalty_debiased=True)',
          'cfg = PPOConfig(kl_coef=0.05, cliprange=0.2, target_kl=5.0)',
          'policy = run_ppo(sft_model, rm, cfg, max_steps_k=6)',
          'assert eval.human_gold >= 93 and eval.kl_drift <= 6.0',
          '# 95 % Human Gold · KL 3.9 · Clean Goodhart · RLHF OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Staff RLHF-Rettung: Heile Längen-Bias-RM + ungeclipptes PPO + β=0-Kollaps zu RLHF OPTIMAL (Human Gold >= 93 %, KL <= 6.0)!',
          successFeedback: 'RLHF-Dynamik gemeistert! Entzerrtes RM + PPO-Clipping + balancierter KL-Anker trafen 95 % Human Gold!',
          hintFeedback: 'Wähle β = 0.05, Entzerrtes Bradley–Terry-RM, PPO Clip ε = 0.2 und 4–10K Rollout-Schritte.',
        },
      },
    },
  },
  'dpo-grpo-alignment': {
    title: 'DPO- & GRPO-Alignment',
    summary:
      'Erkunde Critic-freies Alignment in 3D: vergleiche 4-Modell-PPO mit geschlossener DPO-Präferenzmarge und GRPO-Gruppenvorteilen über G verifizierbare Rollouts.',
    params: {
      algoMode: {
        label: 'Alignment-Algorithmus',
        options: { 0: 'PPO + Value-Critic (4 Modelle)', 1: 'DPO (Geschlossene Paare)', 2: 'GRPO (Gruppen-Relatives RL)' },
      },
      betaTemp: {
        label: 'KL- / Margen-Temperatur β',
        options: { 0: 'β = 0.01 (Kollaps!)', 1: 'β = 0.1 (Balanciert)', 2: 'β = 1.0 (Unter-Shift)' },
      },
      groupSizeG: { label: 'GRPO Gruppengröße G' },
      verifierOn: {
        label: 'Präferenz- / Verifier-Signal',
        options: { 0: 'Rauschende ungeprüfte Labels', 1: 'Saubere Paare / Exakter Verifier' },
      },
    },
    architecture: {
      title: 'Critic-freies Alignment: Impliziter DPO-Reward & GRPO Verifizierbares Gruppen-RL',
      nodes: {
        rollout: { label: 'G = 8 Rollout-Gruppe', role: 'Sampelt diverse CoT-Kandidaten pro Prompt' },
        ref: { label: '2-Modell-VRAM (Kein Critic)', role: 'Entfernt Value-LLM — 50 % weniger VRAM' },
        adv: { label: 'Gruppen-Norm A_i=(r-μ)/σ', role: 'Exakter Mathe-/Code-Verifier bewertet' },
        loss: { label: 'Balanciertes β = 0.1 Gate', role: 'Verhindert Likelihood-Kollaps vs π_ref' },
        eval: { label: '96 % Reasoning-Gewinn', role: 'Hack-resistentes verifizierbares RL' },
      },
    },
    tiers: {
      basic: {
        summary:
          'DPO leitet einen geschlossenen Präferenz-Loss direkt aus Policy und π_ref ab, während GRPO PPOs riesigen Value-Critic durch Gruppenvorteile A_i = (r_i − μ)/σ über G Rollouts ersetzt.',
        codeLines: [
          '# GRPO Critic-freier Gruppenvorteil + geschlossener DPO-Loss',
          'rewards = torch.tensor([exact_verifier(y) for y in group_rollouts])',
          'adv = (rewards - rewards.mean()) / (rewards.std() + 1e-8)',
          'dpo_margin = beta * ((logp_w - ref_w) - (logp_l - ref_l))',
          'dpo_loss = -F.logsigmoid(dpo_margin).mean()',
          '# Kein Value-Critic -> 50 % VRAM & 96 % verifizierbares Reasoning!',
        ],
        challenge: {
          prompt:
            'Welchen zentralen Architektur-Engpass von klassischem PPO-RLHF beseitigen sowohl DPO als auch GRPO?',
          choices: {
            critic_free: 'Sie eliminieren das separate gelernte Value-Critic-Netz (halbieren Alignment-VRAM und entfernen Critic-Schätzvarianz)',
            no_ref_model: 'Sie entfernen die Transformer-Attention-Köpfe während des Fine-Tunings',
            supervised_only: 'Sie ersetzen Gradient Descent durch k-Nearest-Neighbor-Tabellen',
          },
          successFeedback: 'Volltreffer! Der Wegfall des Value-Critics halbiert den VRAM und treibt moderne Reasoning-Modelle per GRPO an!',
          hintFeedback: 'Vergleiche VRAM-Modelle für PPO (4 Modelle) vs DPO / GRPO (2 Modelle)!',
        },
      },
      intermediate: {
        summary:
          '4-Modell-PPO frisst 2.1× Alignment-VRAM! Wechsle auf Critic-freies DPO oder GRPO (2 Modelle) bei Reasoning >= 85 %.',
        codeLines: [
          '# 4-Modell-PPO durch Critic-freies 2-Modell-DPO oder GRPO ersetzen',
          'cfg = GRPOConfig(num_generations=8, beta=0.1, bf16=True)',
          'trainer = GRPOTrainer(model, reward_funcs=[math_code_verifier], args=cfg)',
          'assert models_in_vram == 2  # Nur noch Policy + Gefrorene Referenz!',
          'assert eval.reasoning_gain_pct >= 85',
          '# Halbiert Alignment-VRAM und steigert die Reasoning-Genauigkeit!',
        ],
        challenge: {
          prompt:
            'Schweren Value-Critic abschaffen: PPO benötigt 4 Modelle im VRAM! Erreiche VRAM Models = 2 und Reasoning >= 85 %.',
          successFeedback: 'Critic abgeschafft! Du hast Alignment-VRAM halbiert bei >= 85 % Reasoning.',
          hintFeedback: 'Wechsle auf DPO oder GRPO (bei GRPO Gruppengröße G >= 8 wählen).',
        },
      },
      advanced: {
        summary:
          'GRPO mit G = 2, β = 0.01 und verrauschten Rewards kollabiert! Aktiviere Exakten Verifier, β = 0.1 und Gruppengröße G >= 8 für GRPO OPTIMAL (96 % Reasoning).',
        codeLines: [
          '# Staff GRPO Reasoning-Rezept (G >= 8, β = 0.1, Exakter Verifier)',
          'rollouts = sample_group(policy, prompt, G=8, temp=0.9)',
          'r = [1.0 if unit_test_passes(y) else 0.0 for y in rollouts]',
          'A = (r - mean(r)) / (std(r) + 1e-8)  # Stabile Baseline ab G >= 8',
          'loss = grpo_clipped_objective(policy, ref, rollouts, A, beta=0.1)',
          '# 96 % Reasoning · 2 VRAM-Modelle · Stabile Marge · GRPO OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Staff GRPO-Tuning: Heile G=2 verrauschten β-Kollaps zu GRPO OPTIMAL (Reasoning >= 94 %, VRAM Models = 2, Margin = Stable)!',
          successFeedback: 'GRPO gemeistert! G >= 8 Rollouts + Exakter Verifier + β=0.1 erreichten 96 % Reasoning ohne Value-Critic!',
          hintFeedback: 'Behalte GRPO, wähle β = 0.1, Exakter Verifier und erhöhe Gruppengröße G >= 8.',
        },
      },
    },
  },
  'synthetic-distillation': {
    title: 'Synthetische Daten & Distillation',
    summary:
      'Sieh einen 3D-Frontier-Teacher Wissen durch ein Verifier-, MinHash-Dedupe- und 13-Gramm-Dekontaminationssieb in einen schnellen Student destillieren — ohne Model Collapse.',
    params: {
      distillSource: {
        label: 'Distillations-Signal',
        options: { 0: 'Ungefilterter Self-Loop (Kollaps!)', 1: 'Teacher Rejection Sampling', 2: 'Teacher-Logits + Verifier-Filter' },
      },
      diversityDedupe: {
        label: 'Diversität & Deduplizierung',
        options: { 0: 'Aus (Mode Collapse)', 1: 'MinHash + Semantik-Dedupe' },
      },
      decontamCheck: {
        label: 'Benchmark-Dekontamination',
        options: { 0: 'Aus (28 % Test-Leak!)', 1: '13-Gramm-Dekontamination' },
      },
      studentSizeB: {
        label: 'Student-Modellgröße',
        options: { 0: '3B Student (18× Schneller)', 1: '8B Student (9.5× Schneller)', 2: '14B Student (5.2× Schneller)' },
      },
    },
    architecture: {
      title: 'Produktive Distillations-Pipeline: Teacher-Logits → Verifier → Dedupe → Decontam → 8B Student',
      nodes: {
        teacher: { label: 'Frontier Teacher', role: 'Erzeugt weiche Logits & CoT-Trajektorien' },
        filter: { label: 'Verifier-Rejection', role: 'Behält nur geprüfte Ground-Truth-Spuren' },
        dedupe: { label: 'MinHash + Sem-Dedupe', role: 'Verhindert Tail-Verlust & Mode Collapse' },
        decontam: { label: '13-Gramm-Decontam', role: 'Garantiert 0 % Eval-Benchmark-Leakage' },
        student: { label: '8B Student (9.5×)', role: 'Hält 95 % Teacher-Güte bei 1/10 Kosten' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Distillation überträgt Fähigkeiten eines Frontier-Teachers in einen 10× günstigeren Student durch Teacher-Logits, strikte Verifikation, Diversitäts-Dedupe und Dekontamination.',
        codeLines: [
          '# Verifizierte Teacher-zu-Student Distillation mit Dedupe & Decontam',
          'traces = [y for y in teacher.sample(prompts, n=8) if verifier(y)]',
          'clean = minhash_semantic_dedupe(traces, sim_thresh=0.85)',
          'safe = decontaminate_ngrams(clean, eval_suites, n=13)',
          'loss = 0.5 * ce_loss(student, safe) + 0.5 * kl_div(student_logits, teacher_logits)',
          '# 8B Student hält 95 % Teacher-Qualität bei 9.5x geringeren Kosten!',
        ],
        challenge: {
          prompt:
            'Was verhindert, dass synthetische Datenpipelines unter „Model Collapse“ (Verlust von Verteilungs-Tails und Diversität) leiden?',
          choices: {
            verify_diverse: 'Synthetische Ausgaben mit externen Verifiern absichern, echte/Teacher-Daten mischen und semantische Diversitäts-Deduplizierung erzwingen',
            raw_self_loop: 'Ein Modell 10 Generationen lang rekursiv nur auf eigenen ungefilterten Ausgaben trainieren',
            skip_decontam: 'Direkt auf den Test-Benchmarks ohne Dekontamination trainieren',
          },
          successFeedback: 'Volltreffer! Externe Verifikation + semantische Diversität halten die Student-Verteilung scharf und gesund!',
          hintFeedback: 'Vergleiche Ungefilterter Self-Loop (MODEL COLLAPSE! 46 %) mit Teacher-Logits + Verifier + Dedupe (95 %)!',
        },
      },
      intermediate: {
        summary:
          'Ungefilterte Self-Loops lassen den Student auf 46 % kollabieren! Wechsle auf eine Teacher-Quelle und aktiviere MinHash + Semantik-Dedupe für >= 86 % Erhalt.',
        codeLines: [
          '# Model Collapse brechen: Verifiziertes Teacher-Sampling + Dedupe',
          'verified = rejection_sample(teacher, prompts, verifier=exact_oracle)',
          'diverse = semantic_dedupe(verified, minhash_bands=16)',
          'student = finetune_student(base_8b, diverse)',
          'assert not model_collapse and teacher_retain_pct >= 86',
          '# Stellt volle Tails wieder her und hebt Erhalt von 46 % -> 87 %+!',
        ],
        challenge: {
          prompt:
            'Model Collapse heilen: Self-Loop fiel auf 46 %! Aktiviere Teacher-Quelle + Deduplizierung für Healthy und Teacher Retain >= 86 %.',
          successFeedback: 'Model Collapse geheilt! Verifizierte Teacher-Daten + Dedupe stellten die Tail-Abdeckung wieder her.',
          hintFeedback: 'Wähle Teacher Rejection Sampling oder Teacher-Logits + Verifier sowie MinHash + Semantik-Dedupe.',
        },
      },
      advanced: {
        summary:
          'Ein 3B ungefilterter Self-Loop ohne Dedupe/Decontam erleidet Model Collapse (46 %) UND 28 % Benchmark-Leakage! Upgrade auf Teacher-Logits + Verifier, Dedupe, 13-Gramm-Decontam und >= 8B Student.',
        codeLines: [
          '# Staff Distillations-Pipeline (0 % Leak · Kein Kollaps · 95 % Erhalt)',
          'kd_data = verify_and_dedupe(teacher_logits_and_traces, sim_max=0.85)',
          'kd_data = remove_13gram_overlaps(kd_data, eval_benchmarks)',
          'student = distill_kl_ce(base="8B", dataset=kd_data, temp=2.0)',
          'assert bench_leak_pct == 0 and teacher_retain_pct >= 93',
          '# 95 % Erhalt · 9.5x Speedup · 0 % Bench Leak · DISTILL OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Staff Distillations-Meisterschaft: Heile Kollaps + 28 % Test-Leak zu DISTILL OPTIMAL (Teacher Retain >= 93 %, Bench Leak = 0 %)!',
          successFeedback: 'Distillation gemeistert! Teacher-Logits + Dedupe + 13-Gramm-Decontam trafen 95 % Erhalt bei 0 % Leak!',
          hintFeedback: 'Aktiviere Teacher-Logits + Verifier, MinHash + Semantik-Dedupe, 13-Gramm-Decontam und 8B oder 14B Student.',
        },
      },
    },
  },
};
