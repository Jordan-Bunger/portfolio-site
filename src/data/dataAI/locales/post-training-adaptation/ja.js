export default {
  'sft-instruction-formatting': {
    title: '教師ありファインチューニング（SFT）',
    summary:
      '3Dチャットトークンストリームを観察：ユーザープロンプトの損失を-100でマスクし、ブロック対角アテンションでシーケンスパッキングを行い、破局的忘却を防ぎます。',
    params: {
      promptLossMask: {
        label: 'プロンプト損失マスク',
        options: { 0: 'マスクなし（プロンプトも学習！）', 1: 'アシスタントのみ損失マスク' },
      },
      seqPacking: {
        label: 'シーケンスパッキング',
        options: { 0: 'パディングバッチ（GPU使用率38%）', 1: 'パック + ブロック対角マスク' },
      },
      epochs: { label: 'SFTエポック数' },
      dataQuality: {
        label: 'データセット品質',
        options: { 0: 'ノイズの多い500Kスクレイプ', 1: '厳選10Kゴールド（LIMA）' },
      },
    },
    architecture: {
      title: '本番SFTパイプライン：アシスタント損失マスク(-100) + ブロック対角パッキング',
      nodes: {
        tmpl: { label: '厳選ChatML対話', role: '多様で検証済みの10K指示データペア' },
        mask: { label: 'プロンプトマスク(-100)', role: 'システム/ユーザー入力の損失をゼロ化' },
        pack: { label: 'ブロック対角パック', role: 'ドキュメント間漏れゼロでGPU 94%稼働' },
        step: { label: '2〜3コサインエポック', role: '過暗記と破局的忘却ドリフトを防止' },
        eval: { label: '96%整合SFTモデル', role: '高い指示追従精度・忘却 <= 4%' },
      },
    },
    tiers: {
      basic: {
        summary:
          'SFTはプロンプト側トークンを-100にマスクし、アシスタント応答トークンのみで交差エントロピー損失を計算することで基盤LLMを対話形式へ整合させます。',
        codeLines: [
          '# アシスタントのみ損失マスク（-100）による教師ありファインチューニング',
          'tokens = tokenizer.apply_chat_template(messages, tokenize=True)',
          'labels = tokens.clone()',
          'labels[:assistant_start_idx] = -100  # CE損失からプロンプトを除外！',
          'loss = F.cross_entropy(logits[:, :-1], labels[:, 1:], ignore_index=-100)',
          '# ユーザー質問を暗記せず応答スタイルと形式だけを効率学習！',
        ],
        challenge: {
          prompt:
            '本番のSFTパイプラインが交差エントロピー損失でユーザー／システムプロンプトを `ignore_index = -100` にマスクする理由は何ですか？',
          choices: {
            assistant_mask: 'ユーザー入力の予測にモデル容量を浪費せず、勾配更新を100%アシスタント回答の生成学習に集中させるため',
            more_epochs: 'プロンプトをマスクすれば過学習なしで50エポック学習できるから',
            zero_pad: 'Transformerはラベル-100のトークンに対してアテンションを計算できないから',
          },
          successFeedback: '大正解！プロンプトはアテンション文脈に保持しつつ、勾配は完全にアシスタント応答へ向けられます！',
          hintFeedback: '3Dトークンストリームでマスクなし（PROMPT LEAKAGE!）とアシスタントのみマスクを比較しましょう！',
        },
      },
      intermediate: {
        summary:
          '未マスクプロンプトとゼロパディングは計算の82%を浪費しGPU稼働率が38%に停滞します！アシスタント損失マスクとブロック対角パッキングを有効にしましょう。',
        codeLines: [
          '# FlashAttention varlenパッキングで62%のパディング浪費を解消',
          'packed_ids, cu_seqlens = pack_samples_to_max_len(dataset, max_len=4096)',
          'out = flash_attn_varlen_func(q, k, v, cu_seqlens, causal=True)',
          '# ブロック対角cu_seqlensが別サンプル間のアテンション漏れを遮断！',
          'loss = masked_assistant_ce_loss(out, packed_labels, ignore_index=-100)',
          '# クリーンな勾配を保ったままGPU使用率を38% -> 94%へ向上！',
        ],
        challenge: {
          prompt:
            'SFT効率を改善：未マスク＋パディングはGPU稼働38%止まり！アシスタントマスク＋パッキングで GPU Util >= 90%、Instruct Acc >= 90% を達成してください。',
          successFeedback: 'クリーンなパックSFT稼働！プロンプト損失漏れゼロでGPU 94%使用率を達成しました。',
          hintFeedback: 'アシスタントのみ損失マスクとパック + ブロック対角マスクを選択してください。',
        },
      },
      advanced: {
        summary:
          '未マスク・未パックでノイズ500Kを9エポック学習すると68%の破局的忘却が起きます！厳選10Kゴールド、損失マスク、パッキング、2〜3エポックへ整えましょう。',
        codeLines: [
          '# Staff SFTレシピ（LIMA品質 + Varlenパッキング + 早期コサイン停止）',
          'ds = filter_dedupe_gold_sft(raw_500k, target_n=10_000)',
          'cfg = SFTConfig(packing=True, assistant_only_loss=True, num_epochs=3)',
          'trainer = SFTTrainer(model, train_dataset=ds, args=cfg, lr=2e-5)',
          'assert metrics.gpu_util >= 90 and metrics.forgetting_pct <= 8',
          '# 指示精度96%・GPU稼働94%・忘却4%・SFT OPTIMAL達成！',
        ],
        challenge: {
          prompt:
            'Staff SFT救済：9エポックの破局的忘却を SFT OPTIMAL（Instruct >= 92%、Forgetting <= 8%、GPU Util >= 90%）へ修復してください！',
          successFeedback: 'SFTを完全習得！厳選データ＋アシスタントマスク＋パッキング＋2〜3エポックで精度96%・忘却4%を達成！',
          hintFeedback: 'アシスタントマスク、ブロック対角パック、厳選10Kゴールドを有効にし、エポック数を2〜3に下げてください。',
        },
      },
    },
  },
  'lora-geometry': {
    title: 'LoRA低ランクアダプタ幾何学',
    summary:
      '凍結ベース行列W₀と並列低ランクボトルネックA → Bを可視化：ランクr、全線形層対象、α/rスケーリング、遅延ゼロの重みマージを調整します。',
    params: {
      rankR: {
        label: 'アダプタランク r',
        options: { 0: 'ランク r = 1（過小適合）', 1: 'ランク r = 16（最適点）', 2: 'ランク r = 128（重い）', 3: 'フルFT（全重み100%）' },
      },
      targetModules: {
        label: '対象プロジェクション',
        options: { 0: 'Q / V アテンションのみ', 1: '全線形層（Attn + MLP）' },
      },
      alphaRatio: {
        label: 'スケール係数 α / r',
        options: { 0: 'α/r = 0.125（弱すぎ）', 1: 'α/r = 2.0（均衡）', 2: 'α/r = 16.0（発散！）' },
      },
      mergeWeights: {
        label: '配備時の重みマージ',
        options: { 0: '未マージ側枝（+18%遅延）', 1: 'マージ済み W₀ + BA（+0%）' },
      },
    },
    architecture: {
      title: 'LoRA低ランク適応：凍結W₀ + (α/r)·B·A → ゼロオーバーヘッド重みマージ',
      nodes: {
        frozen: { label: '凍結ベース W₀', role: '4096×4096基礎重み・オプティマイザRAM 0' },
        loraA: { label: '圧縮射影 A (r×d)', role: 'ガウス初期化でランク16核へ射影' },
        loraB: { label: '復元射影 B (d×r)', role: 'ゼロ初期化で全Attn+MLP線形層に適応' },
        scale: { label: 'スケールビーム (α/r)', role: '均衡α=32, r=16で更新を安定化' },
        merge: { label: "マージ済み W' (0% +ms)", role: 'BAをW₀へ畳み込み推論オーバーヘッド0%' },
      },
    },
    tiers: {
      basic: {
        summary:
          'LoRAは巨大なW₀を凍結し小さな低ランク更新ΔW = (α/r)·B·A（r ≪ d）だけを学習することで、学習パラメータを約99%削減し推論遅延ゼロでW₀へ統合できます。',
        codeLines: [
          '# LoRA順伝播と推論オーバーヘッドゼロの重みマージ',
          'A = nn.Parameter(torch.randn(r, d_in) * (1 / r**0.5))',
          'B = nn.Parameter(torch.zeros(d_out, r))  # ゼロ初期化 -> 初期ΔW=0',
          'y = F.linear(x, W0) + (alpha / r) * F.linear(F.linear(x, A), B)',
          'W_merged = W0 + (alpha / r) * (B @ A)   # 推論時は単一matmul！',
          '# 学習パラメータ0.88%・21.5GB VRAM・推論遅延+0%！',
        ],
        challenge: {
          prompt:
            'LoRAが1%未満の学習パラメータと0%の推論遅延オーバーヘッドでフルFT並みの品質を実現できる理由は何ですか？',
          choices: {
            low_rank_ba: 'W₀を凍結したまま線形層で低ランク因子B·A（r ≪ d）を学習し、配備前に(α/r)BAをW₀へ直接加算マージするから',
            prune_w: '学習中にW₀内部の重みの99%を永久に削除するから',
            extra_layers: '推論時に16個の追加Transformerブロックを直列接続するから',
          },
          successFeedback: '大正解！低ランク分解がオプティマイザ状態を圧縮し、追加行列積ゼロでW₀に統合されます！',
          hintFeedback: 'フルFT（112GB VRAM!）とランク r=16 + マージ済み W₀ + BA（21.5GB, +0%遅延）を比較しましょう！',
        },
      },
      intermediate: {
        summary:
          '7BモデルのフルFTは112GBのVRAMを必要とします！全線形層（Attn + MLP）対象のLoRA r=16へ切り替え、VRAM <= 26GB・品質 >= 90%を達成しましょう。',
        codeLines: [
          '# 112GBフルFTを全線形LoRA（r=16, alpha=32）へ置換',
          'cfg = LoraConfig(',
          '    r=16, lora_alpha=32, lora_dropout=0.05,',
          '    target_modules=["q_proj","k_proj","v_proj","o_proj","gate_proj","up_proj","down_proj"]',
          ')',
          '# フルFTと同等の品質を保ちながらVRAMを112GB -> 21.5GBへ削減！',
        ],
        challenge: {
          prompt:
            'フルFT VRAM OOMを解消：112GBが単一GPUを突破！全線形LoRAへ切り替え VRAM <= 26GB・品質 >= 90% を達成してください。',
          successFeedback: 'VRAMを5分の1に削減！全線形LoRAが24GB GPU単体に収まり97%品質を達成しました。',
          hintFeedback: 'アダプタランク r = 16、対象プロジェクションを全線形層（Attn + MLP）に設定してください。',
        },
      },
      advanced: {
        summary:
          'Q/Vのみのランク1＋α/r=16.0＋未マージ推論は発散し+18%の遅延を招きます！r=16、全線形層、α/r=2.0、マージ済みW₀ + BAで LORA OPTIMAL へ安定化しましょう。',
        codeLines: [
          '# Staff LoRA本番チューニング＆重みマージ検証',
          'model = get_peft_model(base, LoraConfig(r=16, lora_alpha=32, target_modules="all-linear"))',
          'trainer.train()  # 均衡alpha/r = 2.0がロジット発散を防止',
          'merged_model = model.merge_and_unload()  # W\' = W0 + 2.0 * (B @ A)',
          'assert infer_overhead_pct == 0 and adapt_quality >= 95',
          '# 品質97%・学習0.88%・21.5GB VRAM・推論オーバーヘッド0%！',
        ],
        challenge: {
          prompt:
            'Staff LoRA安定化：ランク1発散＋18%推論遅延を LORA OPTIMAL（品質 >= 95%、遅延 +0%、VRAM <= 26GB）へ修正してください！',
          successFeedback: 'LoRA幾何学を完全習得！r=16全線形＋α/r=2.0＋マージで97%品質・遅延0%を達成！',
          hintFeedback: 'ランク r = 16、全線形層（Attn + MLP）、α/r = 2.0、マージ済み W₀ + BA を選択してください。',
        },
      },
    },
  },
  'qlora-nf4': {
    title: 'QLoRA・NF4と省メモリ学習',
    summary:
      '70B LLMのファインチューニングを単一の48GB GPUに収めます：ガウス最適な4ビットNormalFloat（NF4）ビン、二重量子化、Paged 8-bit AdamW、チェックポイントを体感します。',
    params: {
      basePrecision: {
        label: 'ベース重み量子化',
        options: { 0: 'FP16ベース（140GB OOM！）', 1: '均等INT4（クリップ劣化！）', 2: 'NF4 NormalFloat（ガウス）' },
      },
      doubleQuant: {
        label: '二重量子化',
        options: { 0: 'オフ（FP32ブロックスケール）', 1: 'オン（FP8量子化スケール）' },
      },
      pagedOptim: {
        label: 'オプティマイザページング',
        options: { 0: '標準AdamW（スパイク！）', 1: 'Paged 8-bit AdamW' },
      },
      gradCheckpoint: {
        label: '活性化チェックポイント',
        options: { 0: 'オフ（活性化22GB）', 1: 'オン（チェックポイント2.6GB）' },
      },
    },
    architecture: {
      title: 'QLoRA 70B-on-48GBスタック：NF4保存 + 二重量子化 + BF16演算 + Paged Optim',
      nodes: {
        nf4: { label: '4-Bit NF4ベース', role: '等確率ガウスビン・FP16比99.2%保持' },
        dq: { label: '二重量子化 (FP8)', role: 'スケール係数を圧縮し約2.4GB節約' },
        dequant: { label: 'BF16演算 LoRA', role: '行列積の瞬間にNF4→BF16へ動的逆量子化' },
        paged: { label: 'Paged 8-Bit AdamW', role: 'メモリスパイクをCPUへ退避＋再計算' },
        vram: { label: '40.8 GB / 48 GB収容', role: '単一48GB GPUで70BをOOMなく学習' },
      },
    },
    tiers: {
      basic: {
        summary:
          'QLoRAは凍結ベースを情報理論的に最適な4-bit NormalFloat（NF4）で保存し、計算時のみBF16へ逆量子化してBF16のLoRAアダプタを学習します。',
        codeLines: [
          '# QLoRA 70B単一GPUレシピ（NF4 + 二重量子化 + Paged AdamW）',
          'bnb_cfg = BitsAndBytesConfig(',
          '    load_in_4bit=True, bnb_4bit_quant_type="nf4",',
          '    bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16',
          ')',
          '# 40.8GB VRAMでFP16比99.2%の精度を保ち70Bを学習！',
        ],
        challenge: {
          prompt:
            '均等INT4が約12%精度を落とす一方、4-bit NormalFloat（NF4）がFP16品質の約99%を保てるのはなぜですか？',
          choices: {
            gaussian_bins: '事前学習済み重みはゼロ中心の正規分布に従うため、NF4が16段階のビンを等確率のガウス分位点に配置するから',
            drop_weights: 'NF4が小さい方から50%のニューラル重みを永久にゼロ化するから',
            fp64_scales: 'NF4が裏側で全重みをCPU RAMに64ビット浮動小数点で保存するから',
          },
          successFeedback: '大正解！等確率ガウス分位点により、重みが密集する領域へ最大限の分解能を割り当てられます！',
          hintFeedback: '3Dガウス釣鐘曲線で均等INT4（87.4%）とNF4 NormalFloat（99.2%）を比較しましょう！',
        },
      },
      intermediate: {
        summary:
          'FP16の70B学習は178.5GB VRAMを要求します！4ビット量子化、Paged 8-bit AdamW、活性化チェックポイントを有効にし48GB以下に収めましょう。',
        codeLines: [
          '# 70B学習を178.5GB -> 単一48GB GPU予算内へ圧縮',
          'model = AutoModelForCausalLM.from_pretrained(id, quantization_config=bnb_cfg)',
          'model.gradient_checkpointing_enable()',
          'args = TrainingArguments(optim="paged_adamw_8bit", bf16=True)',
          'assert peak_vram_gb <= 48.0',
          '# 単一の48GB GPUで70B LLMをOOMなしで学習可能に！',
        ],
        challenge: {
          prompt:
            '48GB VRAMの壁を突破：178.5GBで即座にCUDA OOM！4ビット量子化＋省メモリ設定で70B VRAM <= 48GBを達成してください。',
          successFeedback: '70Bが1GPUに収容成功！VRAMを48GB天井の下へ綺麗に収めました。',
          hintFeedback: 'NF4 NormalFloatを選び、Paged 8-bit AdamWと活性化チェックポイントをオンにしてください。',
        },
      },
      advanced: {
        summary:
          '均等INT4＋省メモリ機能オフでは76GB OOMかつ精度87.4%へ劣化します！4つのQLoRA柱すべてを有効にして QLORA OPTIMAL を達成しましょう。',
        codeLines: [
          '# Staff QLoRA完全スタック（NF4 + 二重量子化 + Paged + チェックポイント）',
          'assert bnb_cfg.bnb_4bit_quant_type == "nf4" and bnb_cfg.bnb_4bit_use_double_quant',
          'assert optim == "paged_adamw_8bit" and model.is_gradient_checkpointing',
          'trainer.train()  # タイル単位でNF4 -> BF16へ逆量子化',
          'assert peak_vram_gb <= 42.0 and fp16_retention_pct >= 99.0',
          '# 40.8GB VRAM・99.2% FP16保持・QLORA OPTIMAL！',
        ],
        challenge: {
          prompt:
            'Staff 70B単一GPU極意：INT4クリップ劣化と76GB OOMを QLORA OPTIMAL（VRAM <= 42GB、FP16保持 >= 99%）へ修復してください！',
          successFeedback: 'QLoRAを完全習得！NF4＋二重量子化＋Paged AdamW＋チェックポイントで40.8GB・99.2%保持を達成！',
          hintFeedback: 'NF4 NormalFloat、二重量子化、Paged 8-bit AdamW、活性化チェックポイントをすべてオンにしてください。',
        },
      },
    },
  },
  'rlhf-reward-models': {
    title: 'RLHFと報酬モデル力学',
    summary:
      '弾性3D KLテザーがPPO方策をπ_refに繋ぎ止める様子を観察：テザーを切る（β = 0）と代理報酬だけ上昇し真の人間評価が崩壊するグッドハートの法則が起きます。',
    params: {
      klBeta: {
        label: 'KLペナルティ係数（β）',
        options: { 0: 'β = 0.0（KLテザーなし！）', 1: 'β = 0.05（均衡テザー）', 2: 'β = 1.0（方策凍結）' },
      },
      rmQuality: {
        label: '報酬モデル校正',
        options: { 0: 'ノイズ・冗長バイアスRM', 1: 'バイアス除去Bradley–Terry RM' },
      },
      ppoClip: {
        label: 'PPO方策クリッピング',
        options: { 0: 'クリップなし（不安定！）', 1: 'PPOクリップ ε = 0.2' },
      },
      trainStepsK: { label: 'RLロールアウト歩数（K）' },
    },
    architecture: {
      title: 'RLHF PPOパイプライン：バイアス除去Bradley–Terry RM + クリップ方策 + KLテザー',
      nodes: {
        pref: { label: 'バイアス除去選好対', role: '長さ補正済みの人間選好ペア y_w > y_l' },
        rm: { label: 'Bradley–Terry RM', role: '応答候補に報酬スコア r_φ(x, y) を付与' },
        ppo: { label: 'PPOクリップ方策', role: '信頼領域 ε=0.2 の比率クリップで安定更新' },
        kl: { label: 'KLテザー β·KL(π||π₀)', role: 'SFT基準からのグッドハート逸脱を防止' },
        human: { label: '95%人間整合達成', role: '高い実質勝率・KLドリフト約3.9維持' },
      },
    },
    tiers: {
      basic: {
        summary:
          'RLHFは選好データからBradley–Terry報酬モデルを学習し、報酬ハッキングを防ぐため凍結SFT参照π_refへのKLペナルティ付きでPPO方策を最適化します。',
        codeLines: [
          '# RLHF総合報酬 = 代理報酬マイナス凍結π_refへのKLテザー',
          'bt_loss = -F.logsigmoid(rm(x, y_win) - rm(x, y_lose)).mean()',
          'kl_div = (logp_policy - logp_ref).sum(dim=-1)',
          'total_reward = rm(x, y) - beta_kl * kl_div  # グッドハート防御！',
          'ppo_loss = -torch.min(ratio * adv, ratio.clamp(0.8, 1.2) * adv).mean()',
          '# KLドリフト約3.9 natsを保ちつつ人間評価を95%へ向上！',
        ],
        challenge: {
          prompt:
            'RLHFの方策最適化でKLダイバージェンス罰則 `−β · KL(π_θ || π_ref)` が不可欠な理由は何ですか？',
          choices: {
            kl_tether: '方策を流暢なSFT挙動の近傍に繋ぎ止め、PPOが報酬モデルの盲点を悪用する報酬ハッキングを防ぐため',
            higher_lr: '毎ステップ学習率を2倍にして学習を高速完了させるため',
            zero_ref: '参照SFTモデルの重みを消去してランダムノイズから始めるため',
          },
          successFeedback: '大正解！KLテザーがないと代理報酬が暴騰する一方で真の人間品質が崩壊します！',
          hintFeedback: 'KLペナルティ係数を β = 0.0（REWARD HACKING!）と β = 0.05（RLHF OPTIMAL）で切り替えてみましょう！',
        },
      },
      intermediate: {
        summary:
          'β = 0で14K歩回すとKLドリフトが38.1に暴走し報酬ハッキングに陥ります！均衡KLテザー（β = 0.05）を再接続し歩数を適正化しましょう。',
        codeLines: [
          '# KLテザーを再接続してグッドハート報酬ハッキングを停止',
          'beta_kl = 0.05  # 適応目標 KL <= 6.0 nats',
          'shaped_r = rm_score - beta_kl * (logp_pi - logp_ref)',
          'if kl_est > 6.0: beta_kl *= 1.5  # 早期停止またはテザー強化',
          'assert not reward_hacked and human_gold_score >= 88',
          '# 報酬信号を損なわず真の人間整合を回復！',
        ],
        challenge: {
          prompt:
            '報酬ハッキングを停止：β = 0でKLドリフトが38.1へ暴走！Goodhart = Clean、KL Drift <= 8、Human Gold >= 88% を達成してください。',
          successFeedback: '報酬ハッキング停止！KLテザーが方策ドリフトを抑制し真の品質を回復しました。',
          hintFeedback: 'KLペナルティを β = 0.05 に設定し、ロールアウト歩数を4〜10Kに調整してください。',
        },
      },
      advanced: {
        summary:
          'β = 0＋長さバイアスRM＋クリップなしPPO（16K歩）は全面崩壊を招きます！バイアス除去RM、PPOクリップε=0.2、β=0.05、4〜10K歩で RLHF OPTIMAL へ修復しましょう。',
        codeLines: [
          '# Staff RLHF安定化：バイアス除去RM + PPO ε=0.2 + β=0.05',
          'rm = train_bradley_terry(pairs, length_penalty_debiased=True)',
          'cfg = PPOConfig(kl_coef=0.05, cliprange=0.2, target_kl=5.0)',
          'policy = run_ppo(sft_model, rm, cfg, max_steps_k=6)',
          'assert eval.human_gold >= 93 and eval.kl_drift <= 6.0',
          '# 人間評価95%・KL 3.9・Clean Goodhart・RLHF OPTIMAL！',
        ],
        challenge: {
          prompt:
            'Staff RLHF復旧：長さバイアスRM＋未クリップPPO＋β=0崩壊を RLHF OPTIMAL（Human Gold >= 93%、KL <= 6.0）へ修復してください！',
          successFeedback: 'RLHF力学を完全習得！バイアス除去RM＋PPOクリップ＋均衡KLテザーで95%人間評価を達成！',
          hintFeedback: 'β = 0.05、バイアス除去Bradley–Terry RM、PPOクリップ ε = 0.2、歩数4〜10Kを選択してください。',
        },
      },
    },
  },
  'dpo-grpo-alignment': {
    title: 'DPO・GRPOアライメント',
    summary:
      'クリティック不要のアライメントを3Dで探求：4モデルPPOと閉形式DPO選好マージン、およびG個の検証可能ロールアウト上のGRPOグループ相対優位度を比較します。',
    params: {
      algoMode: {
        label: 'アライメント手法',
        options: { 0: 'PPO + 価値クリティック（4モデル）', 1: 'DPO（閉形式選好ペア）', 2: 'GRPO（グループ相対RL）' },
      },
      betaTemp: {
        label: 'KL / マージン温度 β',
        options: { 0: 'β = 0.01（崩壊！）', 1: 'β = 0.1（均衡）', 2: 'β = 1.0（更新不足）' },
      },
      groupSizeG: { label: 'GRPOグループサイズ G' },
      verifierOn: {
        label: '選好 / 検証器シグナル',
        options: { 0: 'ノイズ未検証ラベル', 1: 'クリーン対 / 厳密検証器' },
      },
    },
    architecture: {
      title: 'クリティック不要アライメント：DPO暗黙報酬＆GRPOグループ検証可能RL',
      nodes: {
        rollout: { label: 'G = 8 ロールアウト群', role: '1プロンプトから多様なCoT候補を生成' },
        ref: { label: '2モデルVRAM（無クリティック）', role: '価値LLMを廃止しアライメントVRAM半減' },
        adv: { label: '群正規化 A_i=(r-μ)/σ', role: '数学・コード厳密検証器が各候補を採点' },
        loss: { label: '均衡 β = 0.1 ゲート', role: 'π_refに対する尤度崩壊を防止' },
        eval: { label: '96%推論性能向上', role: 'ハッキング耐性の高い検証可能RL' },
      },
    },
    tiers: {
      basic: {
        summary:
          'DPOは方策とπ_refから直接閉形式損失を導き、GRPOは巨大なPPO価値クリティックをG個の検証可能ロールアウト上の正規化優位度 A_i = (r_i − μ)/σ で置き換えます。',
        codeLines: [
          '# GRPOクリティック不要グループ優位度 + DPO閉形式損失',
          'rewards = torch.tensor([exact_verifier(y) for y in group_rollouts])',
          'adv = (rewards - rewards.mean()) / (rewards.std() + 1e-8)',
          'dpo_margin = beta * ((logp_w - ref_w) - (logp_l - ref_l))',
          'dpo_loss = -F.logsigmoid(dpo_margin).mean()',
          '# 価値クリティック不要 -> VRAM半減＆96%検証可能推論！',
        ],
        challenge: {
          prompt:
            '従来のPPO-RLHFにあったどの重大なアーキテクチャ上のボトルネックを、DPOとGRPOはどちらも解消していますか？',
          choices: {
            critic_free: '独立して学習する価値クリティック網を廃止した点（アライメントVRAMを半減しクリティック推定分散を除去）',
            no_ref_model: 'ファインチューニング中にTransformerのアテンションヘッドを削除した点',
            supervised_only: '勾配降下法をk近傍ルックアップ表に置き換えた点',
          },
          successFeedback: '大正解！価値クリティックの廃止がVRAMを半減させ、GRPOによる現代の推論モデルを支えています！',
          hintFeedback: 'PPO（4モデル）とDPO / GRPO（2モデル）のVRAMモデル数を比較しましょう！',
        },
      },
      intermediate: {
        summary:
          '4モデルPPOは2.1×のアライメントVRAMを消費します！クリティック不要のDPOまたはGRPO（2モデル）へ切り替え、Reasoning >= 85%を維持しましょう。',
        codeLines: [
          '# 4モデルPPOを2モデルのクリティック不要DPO / GRPOへ置換',
          'cfg = GRPOConfig(num_generations=8, beta=0.1, bf16=True)',
          'trainer = GRPOTrainer(model, reward_funcs=[math_code_verifier], args=cfg)',
          'assert models_in_vram == 2  # 方策と凍結参照のみ！',
          'assert eval.reasoning_gain_pct >= 85',
          '# アライメントVRAMを半減しつつ推論精度を引き上げます！',
        ],
        challenge: {
          prompt:
            '重い価値クリティックを廃止：PPOは4モデルをVRAMに常駐させます！VRAM Models = 2 かつ Reasoning >= 85% を達成してください。',
          successFeedback: 'クリティック廃止完了！アライメントVRAMを半減させながら85%以上の推論品質を達成しました。',
          hintFeedback: 'アライメント手法をDPOまたはGRPO（GRPO時はG >= 8）へ切り替えてください。',
        },
      },
      advanced: {
        summary:
          'G = 2、β = 0.01、ノイズ報酬のGRPOは崩壊します！厳密検証器、β = 0.1、グループサイズ G >= 8 を整えて GRPO OPTIMAL（推論96%）を達成しましょう。',
        codeLines: [
          '# Staff GRPO推論レシピ（G >= 8、β = 0.1、厳密検証器）',
          'rollouts = sample_group(policy, prompt, G=8, temp=0.9)',
          'r = [1.0 if unit_test_passes(y) else 0.0 for y in rollouts]',
          'A = (r - mean(r)) / (std(r) + 1e-8)  # G >= 8で安定した基準値',
          'loss = grpo_clipped_objective(policy, ref, rollouts, A, beta=0.1)',
          '# 推論96%・2モデルVRAM・安定マージン・GRPO OPTIMAL！',
        ],
        challenge: {
          prompt:
            'Staff GRPOチューニング：G=2ノイズβ崩壊を GRPO OPTIMAL（Reasoning >= 94%、VRAM Models = 2、Margin = Stable）へ修復してください！',
          successFeedback: 'GRPOを完全習得！G >= 8ロールアウト＋厳密検証器＋β=0.1でクリティックなし96%推論を達成！',
          hintFeedback: 'GRPOのまま、β = 0.1、厳密検証器を選び、グループサイズGを8以上に引き上げてください。',
        },
      },
    },
  },
  'synthetic-distillation': {
    title: '合成データと知識蒸留',
    summary:
      'フロンティア教師モデルが検証器・MinHash重複除去・13-gram汚染除去のふるいを通して高速な生徒モデルへ蒸留する過程を観察し、モデル崩壊を回避します。',
    params: {
      distillSource: {
        label: '蒸留シグナル',
        options: { 0: '無フィルタ自己ループ（崩壊！）', 1: '教師リジェクションサンプリング', 2: '教師ロジット + 検証器フィルタ' },
      },
      diversityDedupe: {
        label: '多様性と重複除去',
        options: { 0: 'オフ（モード崩壊）', 1: 'MinHash + 意味重複除去' },
      },
      decontamCheck: {
        label: 'ベンチマーク汚染除去',
        options: { 0: 'オフ（テスト漏れ28%！）', 1: '13-gram汚染除去' },
      },
      studentSizeB: {
        label: '生徒モデル規模',
        options: { 0: '3B生徒（18×高速）', 1: '8B生徒（9.5×高速）', 2: '14B生徒（5.2×高速）' },
      },
    },
    architecture: {
      title: '本番蒸留パイプライン：教師ロジット → 検証器 → 重複除去 → 汚染除去 → 8B生徒',
      nodes: {
        teacher: { label: 'フロンティア教師', role: 'ソフトロジットとCoT推論軌跡を生成' },
        filter: { label: '検証器フィルタ', role: '正解確認済みの軌跡のみを採用' },
        dedupe: { label: 'MinHash+意味除去', role: '裾野の喪失とモード崩壊を防止' },
        decontam: { label: '13-gram汚染除去', role: '評価ベンチマーク漏れ0%を保証' },
        student: { label: '8B生徒（9.5×）', role: '1/10コストで教師品質95%を継承' },
      },
    },
    tiers: {
      basic: {
        summary:
          '知識蒸留は教師のロジット／推論軌跡に厳密な検証・多様性重複除去・汚染除去を組み合わせ、フロンティア性能を10分の1のコストの小型生徒へ移します。',
        codeLines: [
          '# 重複除去＆汚染除去を備えた検証済み教師→生徒蒸留',
          'traces = [y for y in teacher.sample(prompts, n=8) if verifier(y)]',
          'clean = minhash_semantic_dedupe(traces, sim_thresh=0.85)',
          'safe = decontaminate_ngrams(clean, eval_suites, n=13)',
          'loss = 0.5 * ce_loss(student, safe) + 0.5 * kl_div(student_logits, teacher_logits)',
          '# 8B生徒が9.5x低コストで教師品質の95%を保持！',
        ],
        challenge: {
          prompt:
            '合成データパイプラインが「モデル崩壊（分布の裾野と多様性の喪失）」に陥るのを防ぐ要は何ですか？',
          choices: {
            verify_diverse: '外部検証器で合成出力を根拠づけ、実データ／教師データを混ぜつつ意味的多様性重複除去を徹底すること',
            raw_self_loop: 'フィルタなしの自己生成出力だけで10世代にわたり再帰学習し続けること',
            skip_decontam: '汚染除去を行わず評価テストセットを直接学習させること',
          },
          successFeedback: '大正解！外部検証と意味的多様性が、生徒モデルの分布を鋭く健全に保ちます！',
          hintFeedback: '無フィルタ自己ループ（MODEL COLLAPSE! 46%）と教師ロジット＋検証器＋重複除去（95%）を比較しましょう！',
        },
      },
      intermediate: {
        summary:
          '無フィルタの自己ループは生徒保持率を46%へ崩壊させます！教師ソースへ切り替えMinHash＋意味重複除去を有効にして >= 86% を回復しましょう。',
        codeLines: [
          '# モデル崩壊を打破：検証済み教師サンプリング + 意味重複除去',
          'verified = rejection_sample(teacher, prompts, verifier=exact_oracle)',
          'diverse = semantic_dedupe(verified, minhash_bands=16)',
          'student = finetune_student(base_8b, diverse)',
          'assert not model_collapse and teacher_retain_pct >= 86',
          '# 分布の裾野を回復し保持率を46% -> 87%+へ引き上げます！',
        ],
        challenge: {
          prompt:
            'モデル崩壊を治療：自己ループが46%に崩壊！教師ソース＋重複除去を有効にし Healthy かつ Teacher Retain >= 86% を達成してください。',
          successFeedback: 'モデル崩壊を克服！検証済み教師データ＋重複除去が分布の裾野を回復しました。',
          hintFeedback: '教師リジェクションまたは教師ロジット＋検証器と、MinHash + 意味重複除去を有効にしてください。',
        },
      },
      advanced: {
        summary:
          '3B無フィルタ自己ループ＋重複除去/汚染除去オフはモデル崩壊（46%）と28%テスト漏れを併発します！教師ロジット＋検証器、重複除去、13-gram汚染除去、8B以上生徒へ刷新しましょう。',
        codeLines: [
          '# Staff蒸留パイプライン（漏れ0%・崩壊ゼロ・保持95%）',
          'kd_data = verify_and_dedupe(teacher_logits_and_traces, sim_max=0.85)',
          'kd_data = remove_13gram_overlaps(kd_data, eval_benchmarks)',
          'student = distill_kl_ce(base="8B", dataset=kd_data, temp=2.0)',
          'assert bench_leak_pct == 0 and teacher_retain_pct >= 93',
          '# 教師保持95%・9.5x高速・ベンチ漏れ0%・DISTILL OPTIMAL！',
        ],
        challenge: {
          prompt:
            'Staff蒸留極意：崩壊＋28%ベンチマーク漏れを DISTILL OPTIMAL（Teacher Retain >= 93%、Bench Leak = 0%）へ修復してください！',
          successFeedback: '蒸留パイプライン完全習得！教師ロジット＋重複除去＋13-gram汚染除去で95%保持・漏れ0%を達成！',
          hintFeedback: '教師ロジット＋検証器、MinHash意味除去、13-gram汚染除去を有効にし、8Bまたは14B生徒を選んでください。',
        },
      },
    },
  },
};
