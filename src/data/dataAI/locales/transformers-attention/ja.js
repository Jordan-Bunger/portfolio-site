export default {
  'scaled-dot-product-attention': {
    title: 'スケール化内積＆マルチヘッド・アテンション',
    summary:
      'Q・K・V テンソルを 3D ニューラル注意格子で可視化し、1/√d_k スケーリング・因果マスク・Softmax エントロピー・KV キャッシュを検証します。',
    params: {
      dK: { label: 'ヘッド次元 (d_k)' },
      numHeads: { label: 'ヘッド数 (h)' },
      temperature: { label: 'Softmax 温度 (τ)' },
      causalMask: {
        label: '因果マスク',
        options: { 1: '因果 (デコーダ)', 0: '双方向 (エンコーダ)' },
      },
      applyScale: {
        label: '1 / √d_k スケーリング',
        options: { 1: '有効 (スケール済)', 0: '無効 (生の内積)' },
      },
    },
    architecture: {
      title: 'マルチヘッド Transformer アテンションブロック',
      nodes: {
        qkv: { label: '線形 Q / K / V + RoPE', role: '隠れ次元を h ヘッドに分割' },
        scores: { label: 'スケール化 QKᵀ/√d_k', role: 'トークン間の類似度行列' },
        mask: { label: '因果 / パディングマスク', role: '未来位置に -∞ を加算' },
        softmax: { label: '安全 Softmax & Dropout', role: '行ごとの確率単体 Δ^(N-1)' },
        concat: { label: 'A·V 結合 → W_O + Norm', role: '残差ストリームへ統合' },
      },
    },
    tiers: {
      basic: {
        summary:
          'アテンションは各トークンが Query (Q) と Key (K) の一致度から Softmax 重みを作り、Value (V) を動的に統合する仕組みです。',
        codeLines: [
          '# 基本スケール化内積アテンション (PyTorch)',
          'Q, K, V = x @ W_q, x @ W_k, x @ W_v      # トークン射影',
          'scores = Q @ K.transpose(-2, -1)         # 全ペア内積スコア',
          'scores = scores / math.sqrt(d_k)         # 分散を約 1.0 に保持',
          'scores = scores.masked_fill(mask, -inf)  # 因果マスク（任意）',
          'attn = torch.softmax(scores, dim=-1)     # 行和を 1 に正規化',
          'out = attn @ V                           # 重み付き Value 文脈',
        ],
        challenge: {
          prompt: 'Transformer が Softmax 前に Q·Kᵀ を √d_k で割る理由は？',
          choices: {
            speed: '行列積の FLOPs を半分に削減するため',
            variance: 'O(d_k) の分散膨張を抑え、Softmax 飽和による勾配消失を防ぐため',
            mask: '自己回帰の因果マスクを自動適用するため',
          },
          successFeedback:
            '正解！q, k ~ N(0, 1) のとき Var(q·k) = d_k となるため、√d_k で割ることで勾配を健全に保ちます。',
          hintFeedback:
            'd_k = 64 で 1/√d_k スケーリングを OFF にして Peak Attn % の飽和を確認してみてください。',
        },
      },
      intermediate: {
        summary:
          'マルチヘッドは h 個の並列部分空間で構文・参照・誘導パターンを分担します。因果マスクは推論時の未来トークン漏洩を防ぎます。',
        codeLines: [
          '# ヘッド分割によるマルチヘッド自己注意',
          'q, k, v = split_heads(x @ W_qkv, num_heads=h)',
          'logits = torch.einsum("bhid,bhjd->bhij", q, k)',
          'logits = logits / (math.sqrt(d_k) * temperature)',
          'if causal: logits = logits.masked_fill(triu_mask, -1e9)',
          'weights = F.softmax(logits, dim=-1)      # エントロピー H(p)',
          'out = merge_heads(weights @ v) @ W_o     # 出力射影',
        ],
        challenge: {
          prompt:
            'パイプライン修正：スケーリングが OFF です！1/√d_k を有効化し、因果モードで平均エントロピー H を 0.90〜1.65 bits に調整してください。',
          successFeedback:
            '適切なキャリブレーション！1/√d_k と適度な温度により勾配崩壊を防ぎつつ焦点を保てました。',
          hintFeedback:
            '1/√d_k 有効、因果マスク有効のまま温度 τ を 0.9〜1.3 付近に調整してみましょう。',
        },
      },
      advanced: {
        summary:
          '長文脈では KV キャッシュが O(2 · L · h_kv · d_k · bytes) で増大します。GQA/MQA と FlashAttention の SRAM タイリングが HBM 律速を解消します。',
        codeLines: [
          '# メモリ配慮型 GQA アテンション＆KV キャッシュ試算',
          'q, k, v = project_gqa(x, n_heads=h, n_kv_heads=h_kv)',
          'scores = (q @ k.transpose(-2, -1)) / (math.sqrt(d_k) * tau)',
          '# FlashAttention は SRAM でタイル処理し N×N を HBM に書かない',
          'm_i = torch.maximum(m_prev, scores.max(dim=-1).values)',
          'attn = safe_online_softmax(scores, m_i, causal=causal)',
          'kv_bytes_per_tok = 2 * h_kv * d_k * 2  # FP16 K+V キャッシュ',
        ],
        challenge: {
          prompt:
            'システム最適化課題：1/√d_k と因果マスクを ON、ヘッド数 >= 4 を維持しつつ KV / Tok を 256 B 以下に抑えてください。',
          successFeedback:
            'メモリ予算達成！ヘッド数と d_k のバランス設計によりデコード帯域を軽量化できました。',
          hintFeedback:
            '1/√d_k ON・因果 ON・Heads >= 4 のまま d_k を下げて KV / Tok ≤ 256 B にしてください。',
        },
      },
    },
  },
  'bpe-unigram-tokenization': {
    title: 'BPE・Unigram トークン化',
    summary:
      'UTF-8 バイトが 3D BPE サブワードピラミッドへ統合される過程と、OOV 崩壊・文字肥大の対比、128K 多言語語彙＋単一桁分割を体感します。',
    params: {
      algo: {
        label: 'トークナイザー方式',
        options: { 0: '文字単位（マージなし）', 1: '単語単位（OOV <unk>）', 2: 'バイトレベル BPE（GPT/Llama）' },
      },
      vocabK: { label: '語彙サイズ (K)' },
      langMix: {
        label: 'テキストコーパス',
        options: { 0: '英語散文', 1: '多言語 + コード + 絵文字' },
      },
      digitSplit: {
        label: '数値の分割規則',
        options: { 0: '貪欲な複数桁（1234→123+4）', 1: '単一桁分割（Llama-3）' },
      },
    },
    architecture: {
      title: 'バイトレベル BPE 前処理・マージピラミッド・埋め込みテーブル',
      nodes: {
        pretok: { label: '正規表現前処理', role: '空白と単一桁数値を綺麗に分離' },
        bytes: { label: '256 UTF-8 バイト基底', role: 'あらゆる入力で OOV <unk> 0% を保証' },
        merge: { label: '128K BPE マージ表', role: '多言語・コードのサブワードを高圧縮' },
        embed: { label: '埋め込み行列 [V×D]', role: '語彙 RAM と系列長²コストの最適化' },
        eval: { label: 'トークン ID 列', role: 'OOV ゼロかつコンパクトな LLM 入力' },
      },
    },
    tiers: {
      basic: {
        summary:
          'バイトレベル BPE は 256 個の UTF-8 バイト（<unk> 0%）から頻出ペアをサブワードへ統合し、未知語崩壊と文字単位の系列肥大を同時に解決します。',
        codeLines: [
          '# tiktoken / Llama-3 バイトレベル BPE + 単一桁分割正規表現',
          'import tiktoken',
          'enc = tiktoken.get_encoding("o200k_base")  # 200K 多言語 BPE',
          'ids = enc.encode("Transformer 2026 🚀 日本語")  # <unk> 0%!',
          'fertility = len(ids) / 4  # 全言語でコンパクトなサブワード表現',
          'assert enc.decode(ids) == "Transformer 2026 🚀 日本語"',
        ],
        challenge: {
          prompt:
            '現代の LLM（GPT-4、Llama 3、Qwen）が単語単位や純粋な文字単位ではなくバイトレベル BPE を採用する理由は何ですか？',
          choices: {
            byte_bpe: 'UTF-8 バイトフォールバックにより <unk> 0% を保証しつつ、頻出サブワード統合で系列長を短く保てるため',
            fixed_len: '単語単位のトークン化では英語の空白や句読点を一切処理できないため',
            no_embed: 'バイトレベル BPE を使うと埋め込みテーブル自体が完全に不要になるため',
          },
          successFeedback: '正解！バイトフォールバックで未知語を根絶し、サブワード統合で計算量を抑えます！',
          hintFeedback: '単語単位（OOV <unk>!）と文字単位（SEQ BLOAT!）をバイトレベル BPE と比べてみよう！',
        },
      },
      intermediate: {
        summary:
          '文字単位の符号化は Fertility を 5.4 tok/語（約 18.7倍の二乗コスト！）へ膨張させます。語彙 >= 64K のバイトレベル BPE へ切り替えましょう。',
        codeLines: [
          '# 文字肥大を 64K–128K バイトレベル BPE に置換',
          'from tokenizers import Tokenizer, models, trainers, pre_tokenizers',
          'tok = Tokenizer(models.BPE())',
          'tok.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)',
          'tok.train(files, trainers.BpeTrainer(vocab_size=65536))',
          '# 系列長を約 4分の1 へ短縮 -> 二乗 Attention を約 16倍削減!',
        ],
        challenge: {
          prompt:
            '系列肥大を解消せよ：文字単位が 5.4 tok/w に到達！OOV = 0% かつ Fertility <= 1.45 tok/w を達成せよ。',
          successFeedback: '系列を大幅圧縮！バイトレベル BPE で <unk> ゼロかつ 1.45 tok/w 以下を達成しました。',
          hintFeedback: '方式をバイトレベル BPE にし、語彙サイズを 64K 以上へ引き上げてください。',
        },
      },
      advanced: {
        summary:
          '多言語＋コード＋絵文字では 32K 語彙だと Fertility が 2.3 を超え、貪欲な桁分割が算術を壊します。128K バイト BPE＋単一桁分割へアップグレードしましょう。',
        codeLines: [
          '# Llama-3 / Qwen 流 128K 多言語バイト BPE + 単一桁分割',
          'PAT_STR = r"(?i:\'s|\'t|\'re|\'ve|\'m|\'ll|\'d)|[^\\r\\n\\p{L}\\p{N}]?\\p{L}+|\\p{N}{1}|..."',
          '# \\p{N}{1} が 1桁 = 1トークンを強制し桁揃えと繰上げ精度を向上!',
          'vocab_size = 128_256  # 日本語・コードの Fertility を 2.5 -> 1.38 へ圧縮',
          'tokens = bpe_encode(multilingual_code_prompt, pat=PAT_STR)',
          '# OOV 0% · 1.38 tok/w · 桁整合率 96%!',
        ],
        challenge: {
          prompt:
            'Staff 多言語トークナイザー：多言語＋コード＋絵文字で単語単位＋貪欲分割を修復し、LLAMA-3 OPTIMAL（OOV 0%, Fertility <= 1.45, 桁整合 >= 95%）を達成せよ！',
          successFeedback: 'Llama-3 級トークナイザー完成！128K バイト BPE ＋単一桁分割で OOV 0%・1.38 tok/w・96% 整合を達成。',
          hintFeedback: 'コーパスは多言語＋コード＋絵文字のまま、バイトレベル BPE・語彙 128K・単一桁分割を選択してください。',
        },
      },
    },
  },
  'positional-rope-alibi': {
    title: 'Sinusoidal・RoPE・ALiBi 位置符号化',
    summary:
      'Q/K ベクトルが 3D 複素平面 RoPE フェーザ時計で回転する様子と、学習絶対位置の 4K 崩壊、高 θ RoPE＋YaRN による 128K 拡張を可視化します。',
    params: {
      posMethod: {
        label: '位置エンコーディング',
        options: { 0: '学習済み絶対位置（GPT-2）', 1: 'ALiBi 線形バイアス', 2: 'RoPE 回転位相' },
      },
      ropeBaseK: { label: 'RoPE 基底 θ (K)' },
      ctxLenK: { label: 'コンテキスト長 (K)' },
      yarnOn: {
        label: 'YaRN / NTK スケーリング',
        options: { 0: 'オフ（素朴な外挿）', 1: 'オン（YaRN / NTK 拡張）' },
      },
    },
    architecture: {
      title: '複素平面 RoPE フェーザ・相対内積・YaRN 長文脈拡張',
      nodes: {
        freq: { label: '基底 θ = 500K 帯域', role: '幾何級数的な回転周波数スペクトル θᵢ' },
        rotate: { label: '複素回転 R_m', role: '(q, k) ペアを角度 m·θᵢ だけ回転' },
        dot: { label: '相対内積 qᵀR_(n−m)k', role: '純粋な相対距離 (m − n) スコアを生成' },
        yarn: { label: 'YaRN NTK-by-Parts', role: 'エイリアシングなしで低周波波長を伸長' },
        eval: { label: '128K Needle 関門', role: '128K トークン全域で 96% 検索再現率' },
      },
    },
    tiers: {
      basic: {
        summary:
          '位置情報なしの自己注意は順列不変です。RoPE は 2D (q, k) ペアを複素平面で回転させ、内積が相対距離 (m − n) のみに依存するようにします。',
        codeLines: [
          '# 複素数形式による Rotary Position Embedding (RoPE, PyTorch)',
          'freqs = 1.0 / (rope_base ** (torch.arange(0, d_k, 2) / d_k))',
          'angles = torch.outer(positions, freqs)   # m * theta_i',
          'cis = torch.polar(torch.ones_like(angles), angles)  # e^(i*m*theta)',
          'q_rot = torch.view_as_real(torch.view_as_complex(q) * cis)',
          'k_rot = torch.view_as_real(torch.view_as_complex(k) * cis)',
        ],
        challenge: {
          prompt:
            'RoPE（Rotary Position Embedding）が Q·Kᵀ の内積内部に直接相対距離 (m − n) を埋め込める理由は何ですか？',
          choices: {
            rot_rel: 'q_m を mθ、k_n を nθ 回転すると (R_m q)ᵀ(R_n k) = qᵀ R_(n−m) k となり相対差 (m − n) のみに依存するため',
            add_bias: 'RoPE はすべての Value ベクトル V に固定スカラー定数を加算するため',
            drop_q: 'RoPE は Query 射影を削除して Key 同士だけを照合するため',
          },
          successFeedback: '正解！直交回転行列の性質 R_mᵀ R_n = R_(n−m) により厳密な相対幾何が生まれます！',
          hintFeedback: '学習済み絶対位置（4K 超で CRASH）と RoPE 回転位相を切り替えて Relative = YES を確認しよう！',
        },
      },
      intermediate: {
        summary:
          '学習済み絶対位置は学習上限 4K を超えると IndexError で即座にクラッシュします。相対位置型の RoPE または ALiBi へ切り替えて外挿しましょう。',
        codeLines: [
          '# 4K 上限クラッシュ修正: 学習 W_pos を RoPE / ALiBi へ置換',
          '# 絶対位置: x = tok_emb(ids) + pos_emb(pos)  # len > 4096 で崩壊!',
          'freqs = compute_rope_freqs(dim=d_k, base=100_000, max_seq=32_768)',
          'q, k = apply_rotary_emb(q, k, freqs[:seq_len])',
          '# IndexError ゼロかつ 16K+ でも滑らかなパープレキシティ!',
          'attn = F.scaled_dot_product_attention(q, k, v, is_causal=True)',
        ],
        challenge: {
          prompt:
            '16K クラッシュを修復せよ：学習済み絶対位置が 16K で停止！Context >= 16K を保ちクラッシュなし・PPL <= 8.5 を達成せよ。',
          successFeedback: '外挿解禁！相対エンコーディングが 4K の壁を取り払い 16K パープレキシティを安定させました。',
          hintFeedback: 'Context >= 16K のまま ALiBi または RoPE（Base θ >= 50K または YaRN ON）を選んでください。',
        },
      },
      advanced: {
        summary:
          'θ = 10K のまま 128K へ伸ばすと位相エイリアシングで崩壊します。θ → 500K（Llama-3）＋ YaRN NTK-by-Parts で 128K Needle 再現率 96% を達成しましょう。',
        codeLines: [
          '# Staff 128K 長文脈 RoPE: 基底 θ=500K + YaRN NTK-by-Parts',
          'rope_theta = 500_000.0  # Llama-3 / Qwen の長文脈ベース周波数',
          'yarn_freqs = apply_yarn_ramp(base_freqs, scale_factor=32.0)',
          '# 局所構文の高周波を保ちつつ大域波長だけを滑らかに伸長!',
          'q, k = apply_rotary_emb(q, k, yarn_freqs[:131_072])',
          '# 128K コンテキスト: PPL = 6.1 · Needle-in-a-Haystack 再現率 96%!',
        ],
        challenge: {
          prompt:
            'Staff 128K 文脈拡張：Context = 128K で θ=10K の位相崩壊を修正し、128K ROPE OPTIMAL（PPL <= 6.8, Needle Recall >= 92%）を達成せよ！',
          successFeedback: '128K RoPE 最適化完了！高 θ 基底＋YaRN によりエイリアシングを防ぎ 96% の Needle 検索を達成しました。',
          hintFeedback: 'Context = 128K のまま RoPE、基底 θ >= 250K、YaRN / NTK スケーリング ON を選んでください。',
        },
      },
    },
  },
  'causal-masking-gqa-mqa': {
    title: '因果マスク・MQA・GQA',
    summary:
      '下三角因果マスクと 3D Query→KV ヘッド共有グループ（MHA 32:32 → GQA 32:8/4 → MQA 32:1）を操作し、80 GB H100 に Batch 128 を収容します。',
    params: {
      maskMode: {
        label: 'アテンションマスク',
        options: { 0: '双方向（未来リーク！）', 1: '下三角因果マスク' },
      },
      attnVariant: {
        label: 'KV ヘッド共有（32 Q）',
        options: { 0: 'MHA（32 KV · 1×）', 1: 'GQA-8（8 KV · 4×）', 2: 'GQA-4（4 KV · 8×）', 3: 'MQA（1 KV · 32×）' },
      },
      batchSize: { label: '同時バッチ数 (B)' },
    },
    architecture: {
      title: 'Grouped-Query Attention (GQA) 集約と自己回帰因果マスク',
      nodes: {
        qkv: { label: '32 Q / H_kv K,V 射影', role: '非対称な K/V 重み行列でメモリ削減' },
        group: { label: 'GQA グループ共有', role: '4〜8 個の Q ヘッドが 1 KV を共有' },
        mask: { label: '因果 Triu(-∞) マスク', role: '未来トークン j > i の参照を完全遮断' },
        cache: { label: '8倍軽量 KV キャッシュ', role: '80 GB H100 内に Batch 128 を収容' },
        eval: { label: 'Llama-3 サービング関門', role: 'GQA メモリで MHA 級の品質を維持' },
      },
    },
    tiers: {
      basic: {
        summary:
          '因果マスクは未来トークンの盗み見を防ぎます。GQA は 32 Q ヘッド間で 4〜8 KV ヘッドを共有し、品質劣化ほぼゼロで KV キャッシュを 4〜8倍削減します。',
        codeLines: [
          '# PyTorch による Grouped-Query Attention (GQA, Llama-3 式)',
          'q = W_q(x).view(B, T, 32, d_k)         # 32 Query ヘッド',
          'k = W_k(x).view(B, T, 8, d_k)          # KV ヘッドはわずか 8 個 (4倍軽量!)',
          'v = W_v(x).view(B, T, 8, d_k)',
          'out = F.scaled_dot_product_attention(q, k, v, is_causal=True, enable_gqa=True)',
          '# HBM への KV 複製ゼロ + 厳密な因果マスキング!',
        ],
        challenge: {
          prompt:
            'Llama 3 や Gemma 2 が採用する GQA（Grouped-Query Attention）は、なぜ品質をほぼ落とさず KV キャッシュを 4〜8倍削減できるのですか？',
          choices: {
            share_kv: '複数の Query ヘッドがグループごとに1組の Key・Value ヘッドを共有し、多様性を保ったまま KV 容量を H_q / H_kv 縮小するため',
            drop_v: 'GQA は Value 行列 V を削除して Key をそのまま出力として再利用するため',
            mask_kv: 'GQA は因果三角形内の過去トークンの 75% を強制的にマスクするため',
          },
          successFeedback: '正解！グループ単位の KV 共有が MHA の品質と MQA の省メモリの黄金比を実現します！',
          hintFeedback: 'MHA・GQA-8・GQA-4・MQA の KV VRAM と Quality Δ の違いを比較しよう！',
        },
      },
      intermediate: {
        summary:
          '双方向マスクは未来トークンを漏洩させ、MHA は Batch 64 で 80 GB を突破します（137 GB KV!）。因果マスクと GQA を有効にして修復しましょう。',
        codeLines: [
          '# デコーダ未来リーク + MHA KV キャッシュ OOM を修正',
          'causal_mask = torch.triu(torch.full((T, T), float("-inf")), diagonal=1)',
          'k = k.repeat_interleave(num_q_heads // num_kv_heads, dim=1)',
          'v = v.repeat_interleave(num_q_heads // num_kv_heads, dim=1)',
          'scores = (q @ k.transpose(-2, -1)) / math.sqrt(d_k) + causal_mask',
          '# 未来リークゼロ + 4〜8倍小さい KV キャッシュ!',
        ],
        challenge: {
          prompt:
            'リークと OOM を修復せよ：双方向 MHA が Batch = 64 で破綻！因果マスク、80 GB 収容、Quality Δ >= -0.5% を達成せよ。',
          successFeedback: 'リーク遮断＆OOM 解消！因果 GQA で Batch 64 を 80 GB に収めました。',
          hintFeedback: 'Batch >= 64 のまま下三角因果マスクを有効にし、GQA-8 または GQA-4 を選んでください。',
        },
      },
      advanced: {
        summary:
          '80 GB H100 上の Batch 128 では MHA も GQA-8 も OOM し、MQA は -2.4% 品質劣化します。GQA-4（8倍圧縮）が唯一の最適解です！',
        codeLines: [
          '# Staff 80 GB H100 Batch-128 推論: GQA-4 (32 Q : 4 KV -> 8倍圧縮)',
          'kv_vram_gb = batch * seq_len * n_layers * 2 * 4 * d_k * 2 / 1e9  # 34.4 GB!',
          'total_vram = kv_vram_gb + 16.0  # 50.4 GB <= 80 GB H100 予算内',
          'out = flash_attn_with_kvcache(q, k_cache, v_cache, causal=True)',
          '# MQA の -2.4% 劣化を避けつつ Batch 128 を余裕でサービング!',
          'assert total_vram <= 80.0',
        ],
        challenge: {
          prompt:
            'Staff Batch-128 推論：Batch = 128 を保ち 80 GB H100 で GQA OPTIMAL（因果、80 GB 収容、Quality Δ >= -0.5%）を達成せよ！',
          successFeedback: 'H100 Batch-128 制覇！GQA-4 が KV を 8倍圧縮（34.4 GB）し劣化を -0.3% に抑えました。',
          hintFeedback: 'Batch = 128・因果 ON のまま、MQA ではなく GQA-4（4 KV · 8×）を選択してください。',
        },
      },
    },
  },
  'kv-cache-memory-bottlenecks': {
    title: 'KV キャッシュとメモリ帯域律速',
    summary:
      '3D GPU ルーフライン上で Batch 1 デコードが H100 の HBM 帯域に飢える理由を解き明かし、KV キャッシュ＋バッチ化＋FP8 KV 量子化を組み合わせます。',
    params: {
      kvCacheOn: {
        label: 'KV キャッシュ動作',
        options: { 0: 'オフ（O(N²) 再計算！）', 1: 'オン（O(N) キャッシュ推論）' },
      },
      kvPrecision: {
        label: 'KV キャッシュ精度',
        options: { 0: 'FP16（2バイト）', 1: 'FP8 / INT8 KV（1バイト）' },
      },
      decodeBatch: { label: 'デコードバッチ (B)' },
      ctxTokensK: { label: 'コンテキスト長 (K)' },
    },
    architecture: {
      title: 'H100 ルーフラインモデル・HBM 帯域の壁・FP8 KV キャッシュ推論',
      nodes: {
        weights: { label: '14 GB 重みストリーム', role: 'B 個の同時リクエストで読出しを償却' },
        kv: { label: 'FP8 KV プール', role: 'HBM 帯域消費を半減し最大バッチを倍増' },
        roofline: { label: 'H100 ルーフライン斜面', role: 'リッジ点 ≈ 295 FLOPs / HBM バイト' },
        decode: { label: 'バッチ化 Tensor Core', role: 'スループット 1,600 tok/s 超へ到達' },
        eval: { label: '80 GB サービング関門', role: 'HBM OOM なしで高スループット維持' },
      },
    },
    tiers: {
      basic: {
        summary:
          '過去の K/V を保持すれば O(N²) 再計算は O(N) になりますが、1トークン生成ごとに数 GB の重みを HBM から読むためデコードはメモリ帯域律速になります。',
        codeLines: [
          '# 永続 KV キャッシュを用いた自己回帰デコードステップ',
          'k_new, v_new = W_k(x_t), W_v(x_t)       # 新トークン t のみ射影',
          'k_cache[:, t] = k_new.to(torch.float8_e4m3fn)  # FP8 で HBM 半減!',
          'v_cache[:, t] = v_new.to(torch.float8_e4m3fn)',
          'out = sdpa(W_q(x_t), k_cache[:, :t+1], v_cache[:, :t+1])',
          '# B リクエストをバッチ化して重み読出しを B トークンで共有!',
        ],
        challenge: {
          prompt:
            'H100 GPU 上で単一リクエスト（Batch = 1）の LLM デコードが演算律速ではなく深刻なメモリ帯域律速になるのはなぜですか？',
          choices: {
            hbm_wall: '1トークン生成のたびに数 GB の全重み＋KV を HBM から読み込むため演算強度が ~1 FLOP/Byte に留まり、GPU リッジ点 ~295 を大きく下回るため',
            no_matmul: '自己回帰デコードは GPU 上で行列乗算を一切実行しないため',
            cpu_only: 'KV キャッシュ参照のたびにホスト CPU へメモリ転送が必要なため',
          },
          successFeedback: '正解！14 GB 超の HBM を1本のベクトルのために読む間、Tensor Core の 98% 以上が待機しています！',
          hintFeedback: 'デコードバッチ = 1 にして Arith Int (F/B) と BANDWIDTH STARVED 状態を確認しよう！',
        },
      },
      intermediate: {
        summary:
          'KV キャッシュなしでは 8K デコードが過去全トークンを再計算して ~20 tok/s に沈みます。KV キャッシュ ON＋Batch >= 16 で 1,200 tok/s 超へ引き上げましょう。',
        codeLines: [
          '# KV キャッシュ + 連続バッチ化で 1,200 tok/s 超を実現',
          'past_key_values = StaticCache(max_batch_size=32, max_cache_len=8192)',
          'for step in range(max_new_tokens):',
          '    logits = model(next_tokens, past_key_values=past_key_values, use_cache=True)',
          '    next_tokens = sample(logits[:, -1])',
          '# O(N^2) 再計算を撤廃し HBM 帯域を効率的に活用!',
        ],
        challenge: {
          prompt:
            'O(N²) 再計算を解消せよ：8K 文脈で KV キャッシュが OFF！ON にしてバッチ拡大し、80 GB 以内で 1,200 tok/s 以上を達成せよ。',
          successFeedback: 'スループット解放！KV キャッシュ＋バッチ化で 80 GB 内のまま速度を劇的に向上しました。',
          hintFeedback: 'Context >= 8K のまま KV キャッシュを ON にし、デコードバッチ >= 16 に上げてください。',
        },
      },
      advanced: {
        summary:
          '80 GB H100 の 32K 文脈では Batch 1 が帯域飢餓（~180 tok/s）、FP16 Batch 32 が OOM（81 GB）になります。FP8 KV＋Batch 32〜48 で ROOFLINE OPTIMAL を狙え！',
        codeLines: [
          '# Staff 32K 長文脈推論: FP8 KV キャッシュ + Batch 32–48',
          'engine = AsyncLLMEngine(model="llama-3-8b", kv_cache_dtype="fp8",',
          '                        max_model_len=32768, max_num_seqs=48)',
          '# FP8 KV が 32K キャッシュを 67 GB -> 33.5 GB へ半減（80 GB に収容!）',
          '# スループットが ~180 tok/s (B=1) -> 2,000+ tok/s へ急上昇!',
          'assert total_vram_gb <= 80.0 and throughput_tok_s >= 1600',
        ],
        challenge: {
          prompt:
            'Staff 32K ルーフライン最適化：Context = 32K を保ち ROOFLINE OPTIMAL（FP8 KV, 80 GB 以内, Throughput >= 1,600 tok/s）を達成せよ！',
          successFeedback: 'ルーフライン最適！FP8 KV がバッチ許容量を倍増し 32K で 1,600 tok/s 超を達成しました！',
          hintFeedback: 'Context = 32K・KV キャッシュ ON のまま FP8 KV を選び、80 GB 以下で Batch ~28–48 に調整してください。',
        },
      },
    },
  },
  'flash-attention-sram': {
    title: 'FlashAttention タイリングと SRAM',
    summary:
      '遅い HBM から高速オンチップ 3D SRAM ステージへ Q/K/V タイルを流し、オンライン安全ソフトマックスで 32K の O(N²) HBM OOM を解消します。',
    params: {
      kernelType: {
        label: 'アテンションカーネル',
        options: { 0: '標準（HBM N×N！）', 1: 'FlashAttention-2（SRAM タイル）' },
      },
      tileSize: {
        label: 'SRAM ブロックタイル',
        options: { 0: '小（32×32 · 48 KB）', 1: '最適（128×64 · 144 KB）', 2: '過大（256×256 · スピル！）' },
      },
      seqLenK: { label: '系列長 (K)' },
      causalSkip: {
        label: '因果ブロックスキップ',
        options: { 0: '全密グリッド計算', 1: '因果ブロックスキップ（約 2倍）' },
      },
    },
    architecture: {
      title: 'IO 認識型 FlashAttention-2：HBM ↔ オンチップ SRAM タイル＆オンライン Softmax',
      nodes: {
        hbm: { label: 'HBM3 (3.35 TB/s)', role: 'O(N) の Q, K, V のみ保持し N×N は書かない' },
        sram: { label: 'SM SRAM (19 TB/s)', role: '128×64 タイルが 192 KB 予算に綺麗に収まる' },
        softmax: { label: 'オンライン Softmax (m, l)', role: 'K/V ブロック間で厳密な逐次再スケーリング' },
        out: { label: '融合 O アキュムレータ', role: 'レジスタ集約後に HBM へ O(N) で1回書込み' },
        eval: { label: '32K IO 認識関門', role: '7倍高速化と 128倍の HBM 節約を同時達成' },
      },
    },
    tiers: {
      basic: {
        summary:
          '標準アテンションは巨大な N×N 行列を遅い HBM に書き出します。FlashAttention は高速 SRAM 内でタイル分割＋オンライン Softmax を融合し O(N) で厳密計算します。',
        codeLines: [
          '# FlashAttention-2 オンライン安全ソフトマックス・タイルループ（概念）',
          'for k_blk, v_blk in tile_kv(K, V, block_n=64):   # オンチップ SRAM へ読込',
          '    s_ij = (q_blk @ k_blk.T) / math.sqrt(d_k)    # SRAM から外に出さない!',
          '    m_new = torch.maximum(m_i, s_ij.max(-1).values)',
          '    o_i = o_i * torch.exp(m_i - m_new) + torch.exp(s_ij - m_new) @ v_blk',
          '    l_i, m_i = l_i * torch.exp(m_i - m_new) + p_sum, m_new',
        ],
        challenge: {
          prompt:
            'FlashAttention が標準アテンションを近似することなく O(N²) HBM メモリボトルネックを撤廃できた仕組みは何ですか？',
          choices: {
            online_tile: 'Q, K, V を高速オンチップ SRAM にタイル分割し、最大値 m と正規化和 l を逐次更新するオンライン Softmax で N×N を HBM に書かないため',
            drop_tokens: '内積を計算する前に Key トークンの 90% をランダムに破棄しているため',
            int2_approx: 'Softmax を正規化なしの線形 ReLU レイヤーで粗く近似しているため',
          },
          successFeedback: '正解！オンライン安全ソフトマックスにより、O(N) HBM のまま数学的に 100% 厳密な出力を得ます！',
          hintFeedback: '16K〜32K で標準（HBM N×N!）と FlashAttention-2 を切り替えて Attn HBM が 100倍減るのを見よう！',
        },
      },
      intermediate: {
        summary:
          '16K での標準アテンションは 34.4 GB もの N×N 行列を HBM に展開します。FlashAttention-2 と最適 128×64 タイルで 1 GB 未満へ圧縮しましょう。',
        codeLines: [
          '# PyTorch 2+ SDPA は FlashAttention-2 カーネルを自動ディスパッチ',
          'from torch.nn.attention import SDPBackend, sdpa_kernel',
          'with sdpa_kernel(SDPBackend.FLASH_ATTENTION):',
          '    out = F.scaled_dot_product_attention(q, k, v, is_causal=True)',
          '# 16K Attn HBM: 34.4 GB -> 0.54 GB（64倍省メモリ & 3.8倍以上高速!）',
          'assert out.shape == q.shape',
        ],
        challenge: {
          prompt:
            '16K HBM OOM を解消せよ：標準アテンションが 34.4 GB に到達！Seq >= 16K を保ち Attn HBM <= 1.0 GB、スピルなし、Speedup >= 3.5× を達成せよ。',
          successFeedback: 'HBM OOM 撤廃！FlashAttention-2 が近似ゼロで 34.4 GB を 0.54 GB まで圧縮しました。',
          hintFeedback: '系列長 >= 16K のまま FlashAttention-2 と最適（128×64）タイルを選んでください。',
        },
      },
      advanced: {
        summary:
          '32K では標準カーネルが 137.4 GB で爆発し、256×256 過大タイルは 192 KB SM SRAM から溢れます。FlashAttention-2＋128×64＋因果ブロックスキップを完成させよう！',
        codeLines: [
          '# Staff 32K FlashAttention-2: 128x64 SRAM タイル + 因果ブロックスキップ',
          'from flash_attn import flash_attn_func',
          '# 最適 128x64 ブロックは 144 KB <= 192 KB H100 SRAM に収容（スピル 0）',
          'out = flash_attn_func(q, k, v, causal=True)  # 上三角 50% を完全スキップ!',
          '# 32K 文脈: 137.4 GB -> 1.07 GB（128倍軽量）& 7.0倍高速化!',
          'assert not sram_spill and speedup >= 6.5',
        ],
        challenge: {
          prompt:
            'Staff 32K カーネル調整：Seq = 32K で HBM OOM と SRAM スピルを解消し、FLASH-2 OPTIMAL（Attn HBM <= 1.5 GB, Speedup >= 6.5×）を達成せよ！',
          successFeedback: 'Flash-2 最適化完了！128×64 SRAM タイル＋因果スキップで 128倍省メモリ・7.0倍速を達成しました！',
          hintFeedback: '系列長 = 32K のまま FlashAttention-2・最適（128×64）・因果ブロックスキップをすべて選んでください。',
        },
      },
    },
  },
};
