export default {
  'prefill-vs-decode': {
    title: 'プリフィル対デコード領域',
    summary:
      '3D GPUルーフラインを登る：計算律速のプリフィル（TTFT）とHBM帯域律速のデコード（TPOT）を対比し、プレフィックスキャッシュと分離配備で干渉を断ちます。',
    params: {
      serveArch: {
        label: 'プリフィル／デコード構成',
        options: { 0: '混在・非チャンク（停止発生！）', 1: 'チャンク化プリフィル（共有GPU）', 2: 'プリフィル／デコード分離配備' },
      },
      batchSize: { label: 'デコードバッチサイズ (B)' },
      promptLenK: { label: 'プロンプト長（Kトークン）' },
      prefixCache: {
        label: 'プレフィックスKVキャッシュ',
        options: { 0: 'オフ（プロンプト再計算）', 1: 'プレフィックスKVヒット' },
      },
    },
    architecture: {
      title: '分離LLMサービング：プレフィックスキャッシュ済みプリフィル → KV転送 → バッチデコード',
      nodes: {
        prefill: { label: '計算プリフィル群', role: 'プロンプトGEMMでTensor Coreを飽和' },
        cache: { label: 'プレフィックスKV', role: '共通システムプロンプトの再計算を省略' },
        split: { label: 'RDMA KV転送', role: 'TTFTスパイクからデコードTPOTを隔離' },
        decode: { label: 'バッチデコード群', role: 'HBM重み読込をBストリーム間で償却' },
        eval: { label: 'ルーフラインSLA門', role: 'TTFT <= 350ms・TPOT <= 20ms・高稼働' },
      },
    },
    tiers: {
      basic: {
        summary:
          'LLM推論は正反対の2領域に分かれます：プリフィルは並列GEMMによる計算律速、デコードは1トークンごとに全重みをHBMから読むメモリ帯域律速です。',
        codeLines: [
          '# ルーフライン演算強度：プリフィル (GEMM) vs デコード (GEMV)',
          'prefill_ai = (2 * prompt_len * d * d) / (2 * d * d)  # ~prompt_len（計算！）',
          'decode_ai  = (2 * batch_size * d * d) / (2 * d * d)   # ~batch_size（HBM帯域！）',
          'ttft_ms = prefill_flops / gpu_peak_tflops',
          'tpot_ms = (weight_bytes + kv_bytes) / hbm_bandwidth_gbps',
          '# バッチ化でデコードAIを上げ、プレフィックスキャッシュと分離でSLA保護！',
        ],
        challenge: {
          prompt:
            '単一リクエストの自己回帰LLMデコード（バッチ B = 1）がTensor Core FLOPsではなくGPU HBMメモリ帯域に強く律速される理由は何ですか？',
          choices: {
            bw_bound_decode: '1トークン生成するたびに全モデル重みとKVキャッシュをHBMから読み込むため、Tensor Coreが約90%待機状態になるから',
            cpu_bound: 'トークン生成がGPUメモリを使わずすべてホストCPU上で動くから',
            no_kv_read: 'プリフィル完了後、デコードは二度とHBMから重みを読まないから',
          },
          successFeedback: '大正解！1トークンごとに数十億バイトの重みを流すため、B=1デコードは完全にHBM帯域律速になります！',
          hintFeedback: '3Dルーフライン上でバッチ B = 1（MEM-BW STARVED!）と B = 16+ を比較しましょう！',
        },
      },
      intermediate: {
        summary:
          '混在・非チャンクB=1はGPU稼働19%に低迷しTPOTが55.6msに詰まります！バッチ >= 8へ引き上げ、チャンク化または分離配備を有効にしましょう。',
        codeLines: [
          '# バッチ化でHBM読込を償却し、プリフィルによるデコード停止を解消',
          'engine = ServingEngine(mode="chunked_prefill", max_num_seqs=16)',
          'assert decode_batch_size >= 8  # 演算強度をルーフライン頂点へ引き上げ！',
          'assert tpot_ms <= 25.0 and gpu_util_pct >= 45',
          '# トークン間遅延を滑らかにしつつGPU稼働率を3倍化！',
          'print(f"TPOT={tpot_ms}ms, Util={gpu_util_pct}%")',
        ],
        challenge: {
          prompt:
            'HBM枯渇を脱出：混在B=1は55.6ms TPOTで停滞！Batch >= 8、TPOT <= 25ms、GPU Util >= 45% を達成してください。',
          successFeedback: 'ルーフライン上昇！バッチ化＋停止なしプリフィルでTPOTを25ms未満へ抑えました。',
          hintFeedback: '構成をチャンク化または分離配備にし、デコードバッチサイズを8以上にしてください。',
        },
      },
      advanced: {
        summary:
          '16Kプロンプトを非チャンクB=1で流すとTTFTが2,000ms超・TPOTも78.4msに悪化します！Prompt >= 16Kを維持し、分離配備＋プレフィックスKV＋Batch >= 12で ROOFLINE OPTIMAL を達成しましょう。',
        codeLines: [
          '# Staff 16Kプロンプト向け分離プリフィル／デコード + プレフィックスKV',
          'prefill_pool = PrefillWorkers(prefix_cache=True, chunk_size=512)',
          'decode_pool  = DecodeWorkers(target_batch=16, rdma_kv_import=True)',
          'assert prompt_k >= 16 and ttft_ms <= 350 and tpot_ms <= 20',
          'assert status == "ROOFLINE OPTIMAL"',
          '# 16Kプロンプトを TTFT 236ms・TPOT 12.6ms・稼働62%で捌きます！',
        ],
        challenge: {
          prompt:
            'Staff 16Kルーフライン：Prompt >= 16K を維持したまま ROOFLINE OPTIMAL（TTFT <= 350ms、TPOT <= 20ms）を達成してください！',
          successFeedback: 'ルーフライン完全習得！分離プール＋プレフィックスKV＋B>=12で16K入力を236ms/12.6msに制圧しました！',
          hintFeedback: 'Prompt >= 16Kのまま、プリフィル／デコード分離配備、プレフィックスKVヒット、バッチ >= 12を選択してください。',
        },
      },
    },
  },
  'quantization-fp8-int4': {
    title: '量子化（FP8 / INT8 / INT4 / AWQ）',
    summary:
      '70B LLMを140GB FP16から単一80GB H100へ圧縮し3.4×高速化：活性化外れ値スパイク、AWQ 1%重要チャネルスケーリング、Group-128、FP8 KVキャッシュを学びます。',
    params: {
      quantScheme: {
        label: '重み量子化方式',
        options: { 0: 'FP16ベース（140GB）', 1: '素朴テンソルINT4（崩壊！）', 2: 'FP8 W8A8（H100 TensorCore）', 3: 'AWQ INT4 Group-128' },
      },
      groupSize: {
        label: 'スケール粒度',
        options: { 0: 'テンソル単位（粗い）', 1: 'Group-128 微細スケール' },
      },
      outlierProtect: {
        label: '外れ値保護',
        options: { 0: 'オフ（外れ値クリップ！）', 1: 'AWQ重要1% / SmoothQuant' },
      },
      kvQuant: {
        label: 'KVキャッシュ精度',
        options: { 0: 'FP16 KVキャッシュ', 1: 'FP8 KVキャッシュ（2×バッチ）' },
      },
    },
    architecture: {
      title: '本番量子化スタック：活性化外れ値解析 → AWQ 1%スケール → Group-128 + FP8 KV',
      nodes: {
        calib: { label: '活性化プロファイラ', role: '極端な外れ値を持つ上位1%チャネルを特定' },
        salient: { label: 'AWQチャネルスケール', role: '4ビット丸め前に W·s と X/s を均衡変換' },
        group: { label: 'Group-128 INT4', role: '70B重みを140GB → 39.5GB VRAMへ圧縮' },
        kernel: { label: 'Marlin + FP8 KV', role: '融合逆量子化GEMM + KV容量2倍化' },
        eval: { label: '3.39×・+0.6% PPL', role: '1×H100に品質ほぼ無劣化で70B収容' },
      },
    },
    tiers: {
      basic: {
        summary:
          'デコード速度はHBMから読む重みバイト数に反比例します。FP8やAWQ INT4は上位1%の重要外れ値チャネルを保護しつつ70Bを単一80GB GPUに収めます。',
        codeLines: [
          '# 活性化認識重み量子化（AWQ）+ FP8 KVキャッシュ',
          's = activation_rms.pow(alpha)           # 上位1%重要チャネルを保護',
          'W_scaled = W * s                        # 等価変換：(W*s) @ (X/s) == W @ X',
          'W_q, scales = quantize_group128_int4(W_scaled)',
          'out = marlin_fused_w4a16_gemm(X / s, W_q, scales)',
          '# 39.5GB VRAM・3.39xデコード高速化・PPL劣化わずか+0.6%！',
        ],
        challenge: {
          prompt:
            '素朴なテンソル単位INT4がPPLを+28.5%も崩壊させる中、AWQが4ビットでFP16並みの精度を保てる理由は何ですか？',
          choices: {
            protect_outliers: '大きな活性化外れ値が通る約1%の重要チャネルを特定し、微細なGroup-128スケールで事前スケーリングしてから丸めるから',
            round_zero: '絶対値が1.0を超えるすべての重みをゼロに切り捨てるから',
            skip_scales: 'すべてのスケール係数を省いて単一の整数グリッドを共有するから',
          },
          successFeedback: '大正解！わずか1%の活性化重要チャネルを保護するだけで4ビット崩壊を完全に防げます！',
          hintFeedback: '素朴テンソルINT4（+28.5% PPL!）とAWQ INT4 Group-128（+0.6% PPL）を比較しましょう！',
        },
      },
      intermediate: {
        summary:
          'FP16 70Bは140GB（2GPU以上）が必要です！FP8 W8A8またはAWQ INT4 Group-128＋外れ値保護で単一80GB H100に収めPPL劣化 <= 1.5%に抑えましょう。',
        codeLines: [
          '# PPL劣化 < 1.5% で70Bを1x80GB H100に収容',
          'llm = vLLM(model="Llama-70B-AWQ", quantization="awq_marlin",',
          '           kv_cache_dtype="fp8", tensor_parallel_size=1)',
          'assert vram_gb <= 80.0 and ppl_degrade_pct <= 1.5',
          '# GPU台数を半減させつつメモリ帯域律速デコードを大幅加速！',
          'print(f"Single H100 Fit: {vram_gb} GB")',
        ],
        challenge: {
          prompt:
            '1×80GB GPUに70Bを収容：FP16は140GB必要でした！1×80GB = FITS かつ PPL Loss <= 1.5% を達成してください。',
          successFeedback: '単一GPU 70Bサービング達成！ほぼ無劣化のままVRAMを80GB未満に圧縮しました。',
          hintFeedback: 'FP8 W8A8またはAWQ INT4 Group-128（Group-128 + AWQ重要1%オン）を選択してください。',
        },
      },
      advanced: {
        summary:
          '保護なしの素朴INT4はPPLを+28.5%崩壊させます！AWQ INT4 Group-128＋微細スケール＋AWQ重要1%＋FP8 KVを組み合わせて QUANT OPTIMAL（3.39×、<= 45GB、<= 1% PPL）を達成しましょう。',
        codeLines: [
          '# Staff 3.4x単一GPU 70B量子化スタック（AWQ + Group-128 + FP8 KV）',
          'cfg = QuantConfig(method="awq", bits=4, group_size=128, salient_pct=1.0)',
          'engine = Engine(weights=quantize(model_70b, cfg), kv_dtype="fp8")',
          'assert vram_gb <= 45.0 and ppl_degrade_pct <= 1.0 and decode_speedup >= 3.0',
          '# 39.5GB VRAM・3.39x高速化・+0.6% PPL・QUANT OPTIMAL！',
          'assert status == "QUANT OPTIMAL"',
        ],
        challenge: {
          prompt:
            'Staff 4ビット極意：+28.5%外れ値崩壊を QUANT OPTIMAL（VRAM <= 45GB、Speed >= 3.0×、PPL <= 1.0%）へ修復してください！',
          successFeedback: '4ビットサービング完全習得！AWQ Group-128＋重要保護＋FP8 KVで39.5GB・3.39×・+0.6% PPLを達成！',
          hintFeedback: 'AWQ INT4 Group-128、Group-128微細スケール、AWQ重要1%、FP8 KVキャッシュをすべて選択してください。',
        },
      },
    },
  },
  'continuous-batching': {
    title: '連続／インフライトバッチング',
    summary:
      '3D GPUレーンが途切れず埋まる様子を観察：静的バッチの68%バブル浪費をイテレーション単位の退避とチャンク化プリフィルへ置換し、2,840+ tok/s・P99 24msを達成します。',
    params: {
      schedulerMode: {
        label: 'バッチスケジューラ',
        options: { 0: '静的バッチング（最長待ち！）', 1: '連続イテレーションバッチング' },
      },
      chunkedPrefill: {
        label: 'チャンク化プリフィル',
        options: { 0: 'オフ（プリフィルがデコード阻害！）', 1: 'チャンク化プリフィル（512-tok）' },
      },
      maxBatchTokens: { label: '最大バッチトークン / ステップ' },
      reqSkew: {
        label: '出力長分布',
        options: { 0: '均一な出力長', 1: '10×出力長偏り（50 vs 500 tok）' },
      },
    },
    architecture: {
      title: 'インフライト連続バッチング：イテレーション即時退避 + 512-Tokチャンク化プリフィル',
      nodes: {
        queue: { label: '10×偏りリクエスト列', role: '50トークン短文と500トークン長文が混在' },
        iter: { label: 'イテレーション制御', role: 'EOS完了スロットを毎ステップ即時入替' },
        chunk: { label: 'チャンク化プリフィル', role: '512-tokプリフィルをデコードへ相乗り' },
        slot: { label: '4096トークン予算', role: 'P99悪化を抑えつつGPUを完全飽和' },
        eval: { label: '2,841 t/s・24ms P99', role: 'バブル浪費6%・静的バッチ比6.7×' },
      },
    },
    tiers: {
      basic: {
        summary:
          '静的バッチは最も遅いリクエストのEOSを待つため68%のスロットが遊休します。連続バッチングは1トークンごとに完了枠を解放し待機中プロンプトを即投入します。',
        codeLines: [
          '# イテレーション単位の連続バッチング + チャンク化プリフィルループ',
          'while active_reqs or waiting_queue:',
          '    active_reqs = [r for r in active_reqs if not r.finished]  # 即時解放！',
          '    batch = pack_decode_plus_prefill_chunks(active_reqs, waiting_queue, budget=4096)',
          '    next_tokens = model.step_ragged_batch(batch)',
          '# 68%の静的パディングバブルを解消し6.7xスループット向上！',
        ],
        challenge: {
          prompt:
            '現実の偏ったLLMトラフィックで、連続（インフライト）バッチングが静的バッチングより5〜8×高いスループットを出す理由は何ですか？',
          choices: {
            slot_evict: '1トークンごとのイテレーション単位でスケジュールし、EOS完了シーケンスを即退避して待機リクエストを波待ちゼロで補充するから',
            pad_all: 'すべての短いリクエストを最大コンテキスト長までダミートークンで埋めるから',
            one_by_one: 'GPUに厳格に1リクエストずつFIFO順で処理させるから',
          },
          successFeedback: '大正解！イテレーション単位の退避が末尾の遊休バブルを根絶します！',
          hintFeedback: '静的バッチング（バブル68%！）と連続イテレーションバッチング（6%）を比較しましょう！',
        },
      },
      intermediate: {
        summary:
          '10×偏り負荷の静的バッチは68%を浪費し466 tok/sに低迷します！連続バッチングを有効にしバブル <= 20%・スループット >= 2,000 t/sを達成しましょう。',
        codeLines: [
          '# 静的ウェーブをイテレーション単位スケジューリングへ置換',
          'scheduler = ContinuousBatchScheduler(max_num_batched_tokens=2048)',
          'for step in engine_loop:',
          '    scheduler.evict_eos_and_admit_waiting()',
          'assert bubble_waste_pct <= 20 and throughput_tok_s >= 2000',
          '# 偏り負荷のスループットを即座に5倍超へ引き上げます！',
        ],
        challenge: {
          prompt:
            '静的バブルを解消：68%スロットが遊休！連続バッチングで Bubble Waste <= 20% かつ Throughput >= 2,000 t/s を達成してください。',
          successFeedback: '静的バブル消滅！連続スケジューラが2,300 tok/s超を達成しました。',
          hintFeedback: 'バッチスケジューラを 連続イテレーションバッチング へ切り替えてください。',
        },
      },
      advanced: {
        summary:
          '静的バッチ＋非チャンク＋512予算は284 tok/s・P99 145msに詰まります！連続バッチ＋チャンク化プリフィル＋2048〜6144予算で BATCHING OPTIMAL を達成しましょう。',
        codeLines: [
          '# Staff vLLM / Sarathi-Serve 本番スケジューラ調整',
          'cfg = EngineArgs(enable_chunked_prefill=True, max_num_batched_tokens=4096)',
          '# 512-tokプリフィルを稼働中デコードバッチへシームレス相乗り！',
          'assert bubble_waste_pct <= 8 and p99_itl_ms <= 30.0',
          'assert throughput_tok_s >= 2500',
          '# 2,841 tok/s・24.0ms P99 ITL・バブル6%・BATCHING OPTIMAL！',
        ],
        challenge: {
          prompt:
            'Staffスケジューラ極意：145ms停止と284 t/sを BATCHING OPTIMAL（Throughput >= 2,500 t/s、P99 ITL <= 30ms）へ修復してください！',
          successFeedback: '連続バッチング完全習得！チャンク化プリフィル＋2048〜6144予算で2,841 t/s・24ms P99を達成！',
          hintFeedback: '連続イテレーションバッチング、チャンク化プリフィル、最大トークン2048〜6144を選択してください。',
        },
      },
    },
  },
  'paged-attention': {
    title: 'PagedAttentionとブロックテーブル',
    summary:
      'OS仮想記憶風の3Dブロックテーブルが16トークンKVページを非連続HBMへ配置し、68%の断片化を3.5%へ削減しつつCopy-on-Writeでプレフィックス共有する様子を見ます。',
    params: {
      kvAllocMode: {
        label: 'KVキャッシュ割当方式',
        options: { 0: '連続Max-Len予約（68%浪費！）', 1: 'PagedAttention仮想ブロック' },
      },
      blockSizeTok: {
        label: 'KVページサイズ',
        options: { 0: '16トークン / ページ（浪費3.5%）', 1: '256トークン / ページ（浪費24%）' },
      },
      prefixCow: {
        label: 'Copy-on-Writeプレフィックス共有',
        options: { 0: 'オフ（プロンプト重複）', 1: 'オン（参照カウント共有ページ）' },
      },
      concurrentReqs: { label: '同時実行リクエスト数' },
    },
    architecture: {
      title: 'vLLM PagedAttention：論理KVブロック → ブロックテーブル → 非連続物理HBM + CoW',
      nodes: {
        logical: { label: '論理KVビュー', role: 'リクエストごとの連続トークン番号空間' },
        table: { label: 'ブロックテーブル', role: '論理ページiを物理HBMフレームへ写像' },
        pool: { label: '16-Tok物理プール', role: 'オンデマンド割当・内部断片化3.5%' },
        cow: { label: 'プレフィックスCoW', role: '共通システムプロンプトを参照カウント共有' },
        eval: { label: '最大122バッチ（5.5×）', role: '外部断片化ゼロ・プレフィックス42%削減' },
      },
    },
    tiers: {
      basic: {
        summary:
          'PagedAttentionはOSの仮想ページングをKVキャッシュへ応用し、固定16トークンブロックを非連続HBMへ動的割当することで68%の浪費を4%未満へ削減します。',
        codeLines: [
          '# PagedAttention：OS仮想ページング + Copy-on-Writeプレフィックス',
          'block_table[req_id] = [phys_shared_p0, phys_shared_p1, alloc_free_block()]',
          'for logical_blk, phys_id in enumerate(block_table[req_id]):',
          '    k_blk, v_blk = physical_kv_pool[phys_id]  # 非連続ギャザー！',
          '    attn_out = paged_attention_kernel(q, k_blk, v_blk)',
          '# KV断片化を68% -> 3.5%へ圧縮し5.5x大きいバッチを解放！',
        ],
        challenge: {
          prompt:
            'PagedAttentionが連続事前割当の約68%ものKVキャッシュ浪費を解消できる仕組みは何ですか？',
          choices: {
            virtual_pages: 'KVキャッシュを小さな固定サイズページへ分割し、論理→物理ブロックテーブル経由で必要分だけ動的確保して予約末尾と外部断片化を消すから',
            shrink_heads: 'サービング前にTransformerのアテンションヘッドを70%削除するから',
            disk_swap: '各トークンのKVベクトルをGPU HBMではなくSSDへ書き込むから',
          },
          successFeedback: '大正解！仮想ブロックテーブルが断片化を消し、同時にCopy-on-Writeプレフィックス共有を実現します！',
          hintFeedback: '連続Max-Len予約（浪費68%！）とPagedAttention仮想ブロック（3.5%）を比較しましょう！',
        },
      },
      intermediate: {
        summary:
          '連続割当は最大22で頭打ちとなり32並列でOOMします！PagedAttention（16-tokページ）へ切り替え Healthy かつ 浪費 <= 5% にしましょう。',
        codeLines: [
          '# 連続事前割当からPagedAttention（16-tokページ）へ移行',
          'kv_mgr = PagedBlockManager(block_size=16, num_gpu_blocks=4096)',
          'for req in active_32_reqs:',
          '    kv_mgr.allocate_on_demand(req)  # 必要な16-tok枠だけ確保',
          'assert not kv_oom and frag_waste_pct <= 5.0',
          '# 同一GPU VRAMのまま最大バッチを22 -> 84+へ拡張！',
        ],
        challenge: {
          prompt:
            '連続KV OOMを解消：32並列が22枠を突破！PagedAttentionで KV Pool = Healthy かつ Waste <= 5% を達成してください。',
          successFeedback: 'KV断片化解消！16トークン仮想枠が32並列を浪費3.5%で綺麗に収容しました。',
          hintFeedback: 'KVキャッシュ割当方式を PagedAttention仮想ブロック に変更してください。',
        },
      },
      advanced: {
        summary:
          '96並列エージェントは連続割当も256-tokページもOOMさせます！同時実行 >= 96 を保ち、PagedAttention＋16-Tok＋Copy-on-Writeで PAGED OPTIMAL を達成しましょう。',
        codeLines: [
          '# Staff 96エージェント高並列KVプール（16-Tok + プレフィックスCoW）',
          'cfg = CacheConfig(block_size=16, enable_prefix_caching=True)',
          'pool = PagedKVPool(cfg)  # 共通4Kシステムプロンプトを参照カウント共有',
          'assert concurrent_reqs >= 96 and max_batch >= 120 and frag_waste <= 4.0',
          '# 最大122バッチ・断片化3.5%・プレフィックス42%削減・PAGED OPTIMAL！',
          'assert status == "PAGED OPTIMAL"',
        ],
        challenge: {
          prompt:
            'Staff 96エージェント並列：同時実行 >= 96 を維持したまま PAGED OPTIMAL（Healthy、Frag Waste <= 4%）を達成してください！',
          successFeedback: 'PagedAttention完全習得！16-tokフレーム＋CoWプレフィックス共有が122並列を支えます！',
          hintFeedback: '同時実行 >= 96のまま、PagedAttention、16トークン/ページ、Copy-on-Writeを有効にしてください。',
        },
      },
    },
  },
  'speculative-decoding': {
    title: '投機的デコーディングと検証',
    summary:
      '高速3Dドラフトモデルが提案したγトークンをターゲットが1回の並列順伝播で検証：受理率αと先読みγを最適化し2.76×の完全無劣化高速化を実現します。',
    params: {
      draftPolicy: {
        label: 'ドラフト提案モデル',
        options: { 0: 'なし（自己回帰 1.0×）', 1: '未整合弱ドラフト（α = 0.25）', 2: '整合小型 / EAGLE（α = 0.82）' },
      },
      gammaK: { label: '投機先読みトークン数 (γ)' },
      exactVerify: {
        label: '検証サンプリング',
        options: { 0: '貪欲近似（分布ドリフト！）', 1: '厳密修正リジェクション' },
      },
    },
    architecture: {
      title: '完全無劣化投機デコーディング：高速ドラフト γ → 1並列ターゲット検証 → 厳密リジェクション',
      nodes: {
        draft: { label: '整合ドラフト (γ=5)', role: '小型/EAGLEヘッドが5トークンを安価に提案' },
        target: { label: '1×並列ターゲット検証', role: '1回のHBM掃引でγ+1位置を同時採点' },
        verify: { label: '厳密リジェクション門', role: '確率 min(1, p/q) で受理・品質劣化0%' },
        bonus: { label: '無料ボーナストークン', role: '1ステップ期待値3.87トークンを生成' },
        eval: { label: '2.76×完全無劣化', role: 'ターゲット分布 p(x) を数学的に厳密保持' },
      },
    },
    tiers: {
      basic: {
        summary:
          '投機的デコーディングはデコード時の余剰FLOPsを活用します：小型ドラフトがγトークンを提案し、大型ターゲットが1回の並列処理と厳密リジェクションで全検証します。',
        codeLines: [
          '# 厳密修正リジェクションによる完全無劣化・投機デコーディング',
          'draft_toks, q = draft_model.propose(ctx, gamma=5)',
          'p = target_model.forward_parallel(ctx + draft_toks)  # 1回HBM掃引！',
          'for x_i, p_i, q_i in zip(draft_toks, p, q):',
          '    if rand() < min(1.0, p_i[x_i] / q_i[x_i]): accept(x_i)',
          '    else: emit(sample(norm(relu(p_i - q_i)))); break  # 厳密p(x)！',
        ],
        challenge: {
          prompt:
            '投機的デコーディングが数学的な出力品質の劣化ゼロで70B LLMを2.5〜3×高速化できる理由は何ですか？',
          choices: {
            parallel_verify: 'γ個のドラフトトークン並列検証が1トークン分と同じHBM重み読込に乗り、修正リジェクションサンプリングが厳密なターゲット分布p(x)を保証するから',
            lower_precision: '毎ステップごとにターゲットモデルを1ビット二値重みへ変換するから',
            skip_target: '中間確認なしに100トークンに1回しかターゲットモデルを呼ばないから',
          },
          successFeedback: '大正解！並列検証で遊休Tensor Coreを活かしつつ、厳密リジェクションがp(x)を守ります！',
          hintFeedback: '自己回帰1.0×と整合小型 / EAGLE γ=5 + 厳密リジェクション（2.76×）を比較しましょう！',
        },
      },
      intermediate: {
        summary:
          '自己回帰デコードは1.0×で頭打ちです！整合ドラフト＋厳密リジェクションを有効にし >= 2.2× の無劣化高速化を達成しましょう。',
        codeLines: [
          '# 整合ドラフト投機（EAGLE / 蒸留1Bドラフト）を有効化',
          'engine = SpeculativeEngine(target="70B", draft="EAGLE-70B", gamma=5)',
          'out = engine.generate(prompt, exact_rejection=True)',
          'assert out.lossless and out.wall_speedup_x >= 2.2',
          '# 単一ストリーム対話レイテンシを約3倍高速化！',
          'print(f"Lossless Speedup={out.wall_speedup_x}x")',
        ],
        challenge: {
          prompt:
            '1.0×自己回帰の壁を突破：Exact Target = Lossless かつ Wall Speedup >= 2.2× を達成してください。',
          successFeedback: '投機的高速化稼働！2.5×超の完全無劣化デコードを達成しました。',
          hintFeedback: 'ドラフト提案モデルを 整合小型 / EAGLE (α = 0.82) にし、厳密修正リジェクションを維持してください。',
        },
      },
      advanced: {
        summary:
          '弱ドラフト（α=0.25）＋過剰先読みγ=12＋近似検証は分布ドリフトと0.68×減速を招きます！整合ドラフト＋γ=4〜7＋厳密リジェクションで SPECULATIVE OPTIMAL を達成しましょう。',
        codeLines: [
          '# Staff投機チューニング：最適先読みγ=5 + 厳密リジェクション',
          'alpha = measure_draft_acceptance(draft, target)  # >= 0.75必須！',
          'gamma_opt = argmax_k(expected_tokens(alpha, k) / (1 + k * c_draft))',
          'assert gamma_opt in range(4, 8) and exact_rejection is True',
          'assert wall_speedup_x >= 2.6 and lossless is True',
          '# 2.76x高速化・期待3.87tok/step・無劣化・SPECULATIVE OPTIMAL！',
        ],
        challenge: {
          prompt:
            'Staff投機調整：0.68×減速と分布ドリフトを SPECULATIVE OPTIMAL（Lossless、Wall Speedup >= 2.6×）へ改善してください！',
          successFeedback: '投機デコーディング完全習得！整合ドラフト＋γ=4〜7＋厳密検証で2.76×無劣化高速化を達成！',
          hintFeedback: '整合小型 / EAGLE、厳密修正リジェクションを選び、先読みγを4〜7に調整してください。',
        },
      },
    },
  },
  'latency-throughput-routing': {
    title: 'レイテンシ対スループットとルーティング',
    summary:
      '3Dパレートフロンティアを攻略：セマンティックキャッシュ、8B→70Bカスケード、KVキューオートスケール、最適バッチでSLA内コストを6.8分の1に削減します。',
    params: {
      routingTier: {
        label: 'モデルルーティング戦略',
        options: { 0: '全トラフィック → 70B ($2.85/1M)', 1: '難易度ルータ + 8B→70Bカスケード' },
      },
      semanticCache: {
        label: 'セマンティック＆プレフィックスキャッシュ',
        options: { 0: 'オフ（毎回GPU再計算）', 1: 'セマンティック + プレフィックスキャッシュ' },
      },
      autoscaleMetric: {
        label: 'オートスケール指標',
        options: { 0: 'ホストCPU %（KVキューに盲目！）', 1: 'KVキャッシュ% + 待機キュー長' },
      },
      targetBatch: { label: '目標バッチ動作点' },
    },
    architecture: {
      title: 'パレートLLMゲートウェイ：意味キャッシュ → 8B→70Bカスケード → 最適バッチ → KVスケール',
      nodes: {
        cache: { label: '意味キャッシュ', role: '32%即時ヒット（<15ms・GPU費$0）' },
        router: { label: '難易度ルータ', role: '易しい75%の質問を高速8B層へ振分け' },
        cascade: { label: '8B→70Bカスケード', role: '低確信度のみ70Bフロンティアへ昇格' },
        scale: { label: 'KVキューオートスケール', role: 'KV 75%到達でSLA超過前にレプリカ増設' },
        eval: { label: '$0.42/1M・87ms P95', role: '6.8×低コスト・品質96%・SLA達成' },
      },
    },
    tiers: {
      basic: {
        summary:
          '本番LLMゲートウェイはパレート境界そのものを押し広げます：意味キャッシュ、確信度ゲート8B→70Bカスケード、KV圧力ベースのスケーリングを統合します。',
        codeLines: [
          '# パレート最適LLMゲートウェイ：意味キャッシュ + 8B->70Bカスケード',
          'if (hit := semantic_cache.lookup(query, sim>=0.96)): return hit',
          'ans, conf = fast_8b_pool.generate_with_logprob(query)',
          'if conf < 0.82: ans = frontier_70b_pool.generate(query)  # カスケード！',
          'autoscale_on(metrics=["gpu_kv_cache_pct", "num_waiting_reqs"])',
          '# コストを$2.85 -> $0.42 / 1Mへ削減しつつ87ms P95・品質96%！',
        ],
        challenge: {
          prompt:
            '本番LLMゲートウェイがP95レイテンシ250ms未満・品質約96%を保ったままサービング費用を約6分の1に削減できる仕組みは何ですか？',
          choices: {
            cascade_cache: 'セマンティック／プレフィックスキャッシュと確信度ベースの8B→70Bカスケードを組み合わせ、GPU KVキャッシュ使用率と待機キュー長でオートスケールするから',
            always_largest: '100%のクエリをバッチ128で70Bモデルへ強制送信するから',
            cpu_autoscale: 'キャッシュを無効化しホストCPUが90%を超えた時だけGPUを増設するから',
          },
          successFeedback: '大正解！キャッシュ＋8B→70Bカスケード＋KV監視オートスケールがパレート境界を刷新します！',
          hintFeedback: '全トラフィック → 70B（$2.85/1M）と難易度ルータ＋意味キャッシュ（$0.42/1M）を比較しましょう！',
        },
      },
      intermediate: {
        summary:
          'バッチ64で全件70B送信すると$2.85/1Mかつ646msで250ms SLAに違反します！カスケードルーティングを有効にし目標バッチ <= 32 へ抑えましょう。',
        codeLines: [
          '# カスケード + 屈曲点バッチでコスト5分の1 & 250ms SLA復旧',
          'gateway = Router(fast_tier="8B", fallback="70B", conf_thresh=0.82)',
          'pool.set_target_batch(24)  # P95遅延が跳ねる手前に維持！',
          'assert cost_per_1m_usd <= 0.70 and p95_ttft_ms <= 250',
          '# 96%品質を保ちながら月間GPU費用を約80%削減！',
          'print(f"Cost=${cost_per_1m_usd}/1M, P95={p95_ttft_ms}ms")',
        ],
        challenge: {
          prompt:
            '$2.85/1M高コスト＆SLA違反を修復：Cost <= $0.70/1M かつ 250ms SLA = PASS を達成してください。',
          successFeedback: 'SLA復旧＆コスト大幅削減！カスケード＋最適バッチで$0.70/1M未満を達成しました。',
          hintFeedback: '難易度ルータ + 8B→70Bカスケードを選び、目標バッチを32以下に下げてください。',
        },
      },
      advanced: {
        summary:
          '70B単一＋キャッシュオフ＋CPUスケール＋バッチ64はP95 926ms・$2.85/1Mへ悪化します！4つのパレート施策すべてを有効にして PARETO OPTIMAL を達成しましょう。',
        codeLines: [
          '# StaffグローバルLLMゲートウェイ（PARETO OPTIMAL: $0.42/1M・87ms）',
          'gw = LLMGateway(cache="semantic+prefix", cascade="8B->70B")',
          'hpa = Autoscaler(metric="vllm:gpu_cache_usage_perc", target=0.75)',
          'gw.set_batch_knee(24)  # >32のキュー遅延崖を回避',
          'assert cost_per_1m_usd <= 0.50 and p95_ttft_ms <= 180',
          '# $0.42/1M・87ms P95 TTFT・96%品質・PARETO OPTIMAL！',
        ],
        challenge: {
          prompt:
            'Staffパレート最適：CPU遅延926ms＆$2.85/1Mを PARETO OPTIMAL（Cost <= $0.50/1M、P95 TTFT <= 180ms）へ最適化してください！',
          successFeedback: 'パレート最適完全習得！カスケード＋意味キャッシュ＋KVスケール＋バッチ<=32で$0.42/1M・87msを達成！',
          hintFeedback: '8B→70Bカスケード、意味キャッシュ、KVキャッシュ% + 待機キュー長を有効にしバッチ <= 32に設定してください。',
        },
      },
    },
  },
};
