export default {
  'gradient-descent-schedules': {
    title: '勾配降下法とLRスケジュール',
    summary:
      'η < 2/L 安定限界の前後で3D損失ボウルを降下（または発散）する軌跡を可視化し、Linear WarmupとCosine Annealingで最小点へ着地させます。',
    params: {
      scheduleType: {
        label: 'LRスケジュール',
        options: { 0: '定数LR', 1: 'ステップ減衰', 2: 'コサインアニーリング' },
      },
      warmupOn: {
        label: '線形ウォームアップ',
        options: { 0: '無効 (即ピークLR)', 1: '有効 (段階的上昇)' },
      },
      lr: { label: 'ピーク学習率 η' },
      sharpInit: {
        label: '初期曲率',
        options: { 0: '滑らかな開始 (L = 4.8)', 1: '急峻なTransformer開始' },
      },
    },
    architecture: {
      title: '線形ウォームアップ＋コサインアニーリング勾配降下ループ',
      nodes: {
        warmup: { label: '線形ウォームアップ', role: '初期急勾配での発散スパイクを防止' },
        step: { label: '安定境界 2/L', role: '歩幅ηを収束条件内へ維持' },
        scheduler: { label: 'コサイン制御器', role: 'ηをη_minへ滑らかに減衰' },
        basin: { label: '谷底収束', role: '最小点付近のSGD揺らぎを沈静化' },
        eval: { label: '最終損失ゲート', role: '低損失かつ安定した着地を検証' },
      },
    },
    tiers: {
      basic: {
        summary:
          '勾配降下法は η < 2/L の範囲でのみ収束します。Linear WarmupとCosine Annealingを併用すると序盤は高速に下り終盤は精密に収束します。',
        codeLines: [
          '# PyTorch 線形ウォームアップ＋コサインアニーリング',
          'warmup = LinearLR(opt, start_factor=0.1, total_iters=warmup_steps)',
          'cosine = CosineAnnealingLR(opt, T_max=total_steps - warmup_steps, eta_min=1e-5)',
          'sched = SequentialLR(opt, [warmup, cosine], milestones=[warmup_steps])',
          'for batch in loader:',
          '    loss.backward(); opt.step(); sched.step(); opt.zero_grad()',
        ],
        challenge: {
          prompt:
            '曲率Lの二次関数ボウル上で、定数ステップ幅ηを厳密に 2 / L より大きく設定すると何が起こりますか？',
          choices: {
            diverge: '一歩ごとに対岸のより高い壁へ跳ね返り振幅が指数増大して最終的にNaNへ発散する',
            faster: '勾配降下法がたった1ステップで大域最小点へ直接到達する',
            freeze: '勾配が即座にゼロになり重みがまったく動かなくなる',
          },
          successFeedback: '正解です！η > 2/L では縮小係数 |1 − ηL| > 1 となり誤差が毎ステップ指数的に膨張します。',
          hintFeedback: 'ピーク学習率ηを0.44以上へ上げ、StabilityがDIVERGED! (NaN)になる様子を見ましょう。',
        },
      },
      intermediate: {
        summary:
          '定数LR 0.64は2/L限界を超えてNaNへ発散します。ηを安定帯(0.12〜0.24)へ下げ、Cosine Annealingで滑らかに谷底へ導きます。',
        codeLines: [
          '# 不安定な定数LRを安全なピーク＋Cosine Annealingへ置換',
          'opt = torch.optim.SGD(model.parameters(), lr=0.16)',
          'sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=100)',
          'for step in range(100):',
          '    opt.zero_grad(); loss = criterion(model(x), y)',
          '    loss.backward(); opt.step(); sched.step()',
        ],
        challenge: {
          prompt:
            'NaN爆発を止めよ：定数η = 0.64が2/Lを突破しました！STABLEかつFinal Loss <= 0.11を達成してください。',
          successFeedback: '滑らかに収束しました！2/L以内＋LR減衰によりFinal Lossが0.11未満へ低下しました。',
          hintFeedback: 'ピーク学習率ηを0.12〜0.24へ下げ、コサインアニーリングを選んでください。',
        },
      },
      advanced: {
        summary:
          'Transformerは初期曲率が極めて急峻なため開始直後にピークLRを当てると発散します。Linear Warmup＋Cosine Annealingで最適収束へ導きます。',
        codeLines: [
          '# Transformer標準：5%線形ウォームアップ -> 0.1xピークへのCosine',
          'def lr_lambda(step):',
          '    if step < warmup_steps: return (step + 1) / warmup_steps',
          '    prog = (step - warmup_steps) / max(1, total_steps - warmup_steps)',
          '    return 0.1 + 0.45 * (1.0 + math.cos(math.pi * prog))',
          'sched = torch.optim.lr_scheduler.LambdaLR(opt, lr_lambda)',
        ],
        challenge: {
          prompt:
            'スタッフTransformer調整：急峻な開始下でCOSINE OPTIMAL（Final Loss <= 0.085、STABLE、Warmup ON）を達成してください！',
          successFeedback: '理想的なLLMスケジュール！Linear Warmup＋Cosine Annealingで急峻な開始を安定突破しました。',
          hintFeedback: '急峻なTransformer開始を維持し、Warmup有効・コサインアニーリング・η ≈ 0.16〜0.20を設定してください。',
        },
      },
    },
  },
  'momentum-rmsprop-adam': {
    title: 'Momentum・RMSPropとAdamW',
    summary:
      '100:1異方性峡谷でSGD・Momentum・結合Adam・分離AdamWを3D比較し、√v̂ₜ正規化と分離重み減衰が深層学習を制する理由を体感します。',
    params: {
      optimizer: {
        label: 'オプティマイザ',
        options: { 0: '通常SGD', 1: 'SGD + Momentum', 2: 'Adam (結合L2)', 3: 'AdamW (分離WD)' },
      },
      beta1: { label: 'モメンタム β₁' },
      weightDecay: { label: '重み減衰 λ' },
      ravineOn: {
        label: '曲率ジオメトリ',
        options: { 0: '等方ボウル (1:1)', 1: '異方性峡谷 (100:1)' },
      },
    },
    architecture: {
      title: 'AdamW 適応的1次/2次モーメント＆分離重み減衰ループ',
      nodes: {
        grad: { label: 'ミニバッチ勾配 gₜ', role: '軸ごとに曲率が異なる勾配を算出' },
        mom: { label: '1次モーメント m̂ₜ', role: 'EMA β₁で峡谷のジグザグ振動を相殺' },
        adapt: { label: '2次モーメント √v̂ₜ', role: 'パラメータごとの曲率スケールを均一化' },
        decay: { label: '分離WD λθ', role: '√v̂ₜの外側で全重みへ均一にL2適用' },
        eval: { label: '汎化ゲート', role: '高速収束と狭い検証ギャップを確認' },
      },
    },
    tiers: {
      basic: {
        summary:
          'MomentumはEMA(mₜ)でジグザグを打ち消し、Adamは√vₜで軸曲率を正規化、AdamWは重み減衰を適応スケーリングから分離して汎化を高めます。',
        codeLines: [
          '# 深層学習・LLMの標準オプティマイザ：PyTorch AdamW',
          'opt = torch.optim.AdamW(',
          '    model.parameters(), lr=3e-4,',
          '    betas=(0.9, 0.95), eps=1e-8,',
          '    weight_decay=0.04,  # 適応 √v̂ から分離！',
          ')',
        ],
        challenge: {
          prompt:
            '損失にL2ペナルティを足す従来Adamより、重み減衰を分離したAdamWの方が確実に高い汎化性能を出す理由は？',
          choices: {
            decouple: '従来Adamではλwが√v̂ₜで割られて大勾配重みの正則化が弱まるのに対し、AdamWは直接均等に重みを減衰させるため',
            nomom: 'AdamWが1次モーメントβ₁を完全に削除して計算を簡略化しているため',
            exact: 'AdamWが毎ステップで完全なヘッセ逆行列を厳密計算しているため',
          },
          successFeedback: '正解です！分離重み減衰は勾配スケールに左右されず全パラメータへ均等にL2収縮を効かせます。',
          hintFeedback: 'Adam (結合L2)とAdamW (分離WD)を切り替えてGen Gapの違いを確認しましょう。',
        },
      },
      intermediate: {
        summary:
          '100:1の細長い峡谷では通常SGDが460ステップもジグザグ往復します。MomentumまたはAdamWなら85ステップ以下へ激減します。',
        codeLines: [
          '# 100:1異方性峡谷をMomentumまたはAdamWで突破',
          'opt = torch.optim.SGD(model.parameters(), lr=0.05, momentum=0.90, weight_decay=0.04)',
          '# あるいはAdamWによる軸ごとの適応スケーリング：',
          'opt_adamw = torch.optim.AdamW(model.parameters(), lr=3e-4, betas=(0.9, 0.999), weight_decay=0.04)',
          'loss.backward(); opt_adamw.step(); opt_adamw.zero_grad()',
          '# 収束ステップが 460 (SGD) -> ~44 (AdamW) へ激減！',
        ],
        challenge: {
          prompt:
            '峡谷ジグザグを解消：通常SGDが460ステップ停滞中！Steps <= 85かつVal Loss <= 0.14を達成してください。',
          successFeedback: 'ジグザグを粉砕しました！Momentum／適応スケーリングが谷底を一直線に滑降しました。',
          hintFeedback: '100:1峡谷を維持し、SGD + MomentumまたはAdamWを選んでβ₁ >= 0.85へ上げてください。',
        },
      },
      advanced: {
        summary:
          '結合Adamは速いものの汎化ギャップ0.056を残します。AdamW＋β₁ >= 0.85＋分離λ ∈ [0.02, 0.08]で最速かつ最小ギャップを達成します。',
        codeLines: [
          '# スタッフLLM処方：重み減衰グループを分けたAdamW',
          'decay_params = [p for n, p in model.named_parameters() if p.ndim >= 2]',
          'nodecay_params = [p for n, p in model.named_parameters() if p.ndim < 2]',
          'opt = torch.optim.AdamW([',
          '    {"params": decay_params, "weight_decay": 0.04},',
          '    {"params": nodecay_params, "weight_decay": 0.0}], lr=3e-4, betas=(0.9, 0.95))',
        ],
        challenge: {
          prompt:
            'スタッフAdamW極意：100:1峡谷の結合Adamを修正しADAMW OPTIMAL（Steps <= 55、Gen Gap <= 0.025）を達成してください！',
          successFeedback: '最適なAdamW設定です！約44ステップ収束と0.018のタイトな汎化ギャップを両立しました。',
          hintFeedback: '100:1峡谷を保ち、AdamW (分離WD)・β₁ >= 0.85・重み減衰λ = 0.04を設定してください。',
        },
      },
    },
  },
  'loss-landscapes-conditioning': {
    title: '損失地形と条件付け',
    summary:
      'ヘッセ断崖・鞍点・鋭い最小点対平坦最小点が並ぶ3D非凸地形を、勾配クリッピングとLayerNorm条件付けで安全に航行します。',
    params: {
      gradClipOn: {
        label: '勾配クリッピング',
        options: { 0: '無効 (断崖爆発!)', 1: 'clip_grad_norm_(1.0)' },
      },
      precondOn: {
        label: '正規化・前処理',
        options: { 0: '未正規化 (κ = 2400)', 1: 'LayerNorm / Residual (κ = 14)' },
      },
      batchSize: { label: 'ミニバッチサイズ' },
      steepCliff: {
        label: '断崖ハザード',
        options: { 0: '穏やかな地形', 1: '急峻な非凸断崖' },
      },
    },
    architecture: {
      title: '条件付け損失地形・グローバルノルムクリップ＆平坦最小点探索',
      nodes: {
        hessian: { label: 'ヘッセスペクトル', role: '正規化によりκ = λ_max / λ_minを低減' },
        saddle: { label: '確率的ミニバッチ', role: '揺らぎノイズで鞍点や鋭い罠を脱出' },
        clip: { label: 'グローバルクリップ', role: '断崖でも‖g‖ <= 1.0へ安全制限' },
        basin: { label: '平坦最小点ボウル', role: '分布シフトに強い広い低曲率谷' },
        eval: { label: 'テスト汎化評価', role: 'テストシフト下でも低損失を維持' },
      },
    },
    tiers: {
      basic: {
        summary:
          '深層損失地形には鞍点・急崖・幅の異なる谷が存在します。勾配クリッピングで発散を防ぎ、確率的ノイズで広い平坦最小点へ導きます。',
        codeLines: [
          '# 深層学習の安定化定番：グローバル勾配ノルムクリッピング',
          'loss = criterion(model(x), y)',
          'loss.backward()',
          'grad_norm = torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)',
          'optimizer.step()  # 急峻な非凸断崖でも安全に更新！',
          'optimizer.zero_grad(set_to_none=True)',
        ],
        challenge: {
          prompt:
            '同じ訓練損失の深さであっても、「狭く鋭い最小点」より「広く平坦な最小点」の方がテスト汎化性能が高い理由は？',
          choices: {
            shift: '訓練とテストの損失地形がわずかにずれると鋭い谷では損失が急騰するが平坦な谷ではほぼ変化しないため',
            lower: '鋭い最小点の方が常に訓練データ上の損失値が高くなるため',
            memory: '平坦な最小点は推論時のGPU VRAM使用量を半分に減らせるため',
          },
          successFeedback: '正解です！谷の平坦さは訓練→テスト間の分布シフトに対する幾何学的な頑健性そのものです。',
          hintFeedback: 'ミニバッチ64 (FLAT MINIMUM) と512 (SHARP TRAP) のTest Lossを比べてみましょう。',
        },
      },
      intermediate: {
        summary:
          'clip_grad_norm_(1.0)なしで急崖に衝突すると‖g‖が28超へ跳ね上がりNaNへ吹き飛びます。グローバルクリッピングを有効化しましょう。',
        codeLines: [
          '# ‖g‖ > max_norm のときに全勾配ベクトルを方向維持で縮小',
          'total_norm = torch.nn.utils.clip_grad_norm_(',
          '    model.parameters(), max_norm=1.0, norm_type=2.0',
          ')',
          'if total_norm > 5.0: log_warning("断崖スパイクを制限!", total_norm)',
          'optimizer.step()',
        ],
        challenge: {
          prompt:
            '断崖を生き残れ：未クリップ勾配が28.0へ爆発しました！‖g‖ <= 1.0かつTest Loss <= 0.12を達成してください。',
          successFeedback: '断崖を制御しました！勾配方向を保ったままNaN発散を完全に防ぎました。',
          hintFeedback: '急峻な非凸断崖を維持し、clip_grad_norm_(1.0)を有効にしてください。',
        },
      },
      advanced: {
        summary:
          '完全な安定にはLayerNorm条件付け(κ=14)＋グローバルクリッピング(‖g‖<=1.0)＋確率的バッチ(<=128)の三本柱が不可欠です。',
        codeLines: [
          '# 完全な幾何安定化スタック：Norm＋Clip＋平坦ボウル用バッチ',
          'model = PreNormResidualNet(d_model=512)  # ヘッセκ -> 14へ平滑化',
          'loader = DataLoader(ds, batch_size=64, shuffle=True)  # 平坦探索ノイズ',
          'for x, y in loader:',
          '    loss = loss_fn(model(x), y); loss.backward()',
          '    clip_grad_norm_(model.parameters(), 1.0); opt.step(); opt.zero_grad()',
        ],
        challenge: {
          prompt:
            'スタッフ地形制覇：急崖下でκ=2400・Sharp Trap・爆発を突破しFLAT & STABLE（FLAT MINIMUM、Test Loss <= 0.12）を達成してください！',
          successFeedback: '完璧な航行です！前処理＋クリップ＋確率的バッチで安全な平坦最小点へ着地しました。',
          hintFeedback: '急崖ONのまま、clip_grad_norm_(1.0)とLayerNormを有効にしバッチサイズを128以下へ下げてください。',
        },
      },
    },
  },
  'roc-pr-threshold-tradeoffs': {
    title: 'ROC / PR曲線としきい値最適化',
    summary:
      '1%希少不正データにおける3D ROC対PR曲線を並べてROCの錯覚を暴き、非対称コスト行列でビジネス損失最小のτを探ります。',
    params: {
      classWeightOn: {
        label: '少数クラス目的関数',
        options: { 0: '重みなし損失 (PR弱)', 1: 'コスト重み付け / PR最適' },
      },
      threshold: { label: '決定しきい値 τ' },
      posRatePct: { label: '陽性ベース率 %' },
      fnCostMult: { label: '見逃し不正コスト (×FP)' },
    },
    architecture: {
      title: '不均衡ランキング評価 (PR-AUC) ＆コスト感応型動作点エンジン',
      nodes: {
        prior: { label: '1%希少クラス事前', role: '99:1負例過多がFPR分母を支配' },
        curves: { label: 'ROC対PR曲線', role: 'PR-AUCは真陰性を排し正直に評価' },
        thresh: { label: 'しきい値 τ', role: '適合率と再現率の動作点を決定' },
        cost: { label: 'コスト行列エンジン', role: 'FP·c_FP + FN·c_FN を直接最小化' },
        eval: { label: 'ビジネス意思決定', role: '損失最小の監視アラート規則を展開' },
      },
    },
    tiers: {
      basic: {
        summary:
          '1%希少不正では99%の真陰性が誤警報を隠すためROC-AUCが過大評価されます。必ずPR-AUCとビジネスコスト行列でτを決めます。',
        codeLines: [
          '# 希少事象分類をPR-AUC＋明示コスト行列で評価',
          'from sklearn.metrics import average_precision_score, precision_recall_curve',
          'pr_auc = average_precision_score(y_val, probs)',
          'prec, rec, thresh = precision_recall_curve(y_val, probs)',
          'best_tau = min(thresh, key=lambda t: expected_cost(y_val, probs >= t, fn_mult=10))',
          'print(f"PR-AUC={pr_auc:.2f}, コスト最適tau={best_tau:.2f}")',
        ],
        challenge: {
          prompt:
            '陽性率1%の不正検知でROC-AUC = 0.93なのに本物1件につき誤報9件が出る場合、ROC-AUCが高く見えた理由は？',
          choices: {
            tn_dom: '99%が陰性のためFPRがわずか1%でも大量の誤警報が発生しROCは鈍感だが、PR曲線は真陰性を除き適合率低下を露呈するため',
            bug: '陽性率5%未満ではROC-AUCの数学的定義が成り立たないため',
            thresh: 'ROC-AUCはしきい値0.50単体での正解率しか測らないため',
          },
          successFeedback: '正解です！希少陽性タスクではPR-AUCこそがROC-AUCの隠す誤報コストを正直に映し出します。',
          hintFeedback: '陽性1%・重みなしでROC / PRを確認するとROC = 0.93に対しPR = 0.46です！',
        },
      },
      intermediate: {
        summary:
          'しきい値τ = 0.80は希少不正の大半を見逃して甚大な損失を生みます。コスト重み付け学習と低いτで損失を大幅に削減します。',
        codeLines: [
          '# コスト重み付け学習＆期待損失最小しきい値の掃引',
          'clf = LogisticRegression(class_weight={0: 1, 1: 10}).fit(X_tr, y_tr)',
          'probs = clf.predict_proba(X_val)[:, 1]',
          'costs = [fp_cost(probs >= t) + 10 * fn_cost(probs >= t) for t in grid]',
          'tau_opt = grid[int(np.argmin(costs))]',
          'print("最適動作しきい値:", tau_opt)',
        ],
        challenge: {
          prompt:
            '不正見逃し損失を止めよ：陽性1%・10倍FNコストでτ = 0.80は大損害！PR-AUC >= 0.78、Recall >= 85%、Biz Cost <= $42kを達成してください。',
          successFeedback: '最適動作点を捕捉しました！コスト重み付け＋τ調整で再現率85%超と低損失を両立しました。',
          hintFeedback: '1%・10倍コストを維持し、コスト重み付けを有効にしてτを0.25〜0.40へ下げてください。',
        },
      },
      advanced: {
        summary:
          '見逃しコストが調査の18倍に達するとベイズ最適しきい値はさらに低下します。高いPR-AUCと低τで再現率88%以上を守ります。',
        codeLines: [
          '# ベイズ最適規則：P(fraud|x) >= c_FP / (c_FP + c_FN) で検知',
          'c_fp, c_fn = 15.0, 15.0 * 18.0',
          'bayes_tau = c_fp / (c_fp + c_fn)  # 0.50より大幅に低くシフト！',
          'flags = (calibrated_probs >= bayes_tau).astype(int)',
          'print("Recall:", recall_score(y_val, flags), "PR-AUC:", average_precision_score(y_val, calibrated_probs))',
          '# 確率較正と組み合わせることでベイズτが厳密に機能！',
        ],
        challenge: {
          prompt:
            'スタッフ不正動作点：1%・18倍以上FNコストでCOST OPTIMAL（PR-AUC >= 0.78、Recall >= 88%、Biz Cost <= $42k）を達成してください！',
          successFeedback: 'ベイズ最適ポリシー達成！高PR-AUC＋コスト最適しきい値で最小損失かつ高再現率を実現しました。',
          hintFeedback: '1%・18倍以上を維持し、コスト重み付けON・τを0.20〜0.35へ設定してください。',
        },
      },
    },
  },
  'calibration-brier-ece': {
    title: '確率較正とECE・ブライアスコア',
    summary:
      '3D信頼度ダイアグラムを45°完全較正線へ戻し、ECEとブライアスコアを最小化、温度スケーリングとアイソトニック回帰を比較します。',
    params: {
      calMethod: {
        label: '較正アルゴリズム',
        options: { 0: '未較正 (生Softmax)', 1: '温度スケーリング (z/T)', 2: 'アイソトニック回帰' },
      },
      temperatureT: { label: '温度パラメータ T' },
      calibSamples: { label: '較正ホールドアウト N' },
      overconfident: {
        label: 'モデル過信度',
        options: { 0: '適切に較正済み', 1: '過信した深層ネット' },
      },
    },
    architecture: {
      title: '事後温度スケーリング・信頼度ダイアグラム＆ブライア較正',
      nodes: {
        logits: { label: '生深層ロジット', role: '過信気味な未較正ソフトマックス出力' },
        bins: { label: '信頼度ビン集計', role: '予測確率と実正答率の乖離を計測' },
        calibrator: { label: '温度スケーラ (z/T)', role: '単一スカラーTでTop-1順位を100%保持' },
        brier: { label: 'ECE & ブライア計', role: '適正スコア規則による較正品質検証' },
        eval: { label: '較正済み確率', role: 'リスク判断・ベイズτに信頼できる確率' },
      },
    },
    tiers: {
      basic: {
        summary:
          '80%と予測した事象が本当に80%当たる状態が較正済みです。深層ネットの過信は事後温度スケーリング σ(z/T) で綺麗に直せます。',
        codeLines: [
          '# 検証NLL上で単一スカラー温度Tを最適化 (PyTorch)',
          'T = torch.nn.Parameter(torch.ones(1) * 1.5)',
          'opt = torch.optim.LBFGS([T], lr=0.05, max_iter=50)',
          'def closure(): opt.zero_grad(); loss = F.cross_entropy(logits / T, y); loss.backward(); return loss',
          'opt.step(closure)',
          'cal_probs = torch.softmax(test_logits / T.detach(), dim=-1)  # Argmax不変！',
        ],
        challenge: {
          prompt:
            '現代の深層ネットやLLMで温度スケーリング(logits / T)が標準採用される最大の数学的特長は何ですか？',
          choices: {
            rank: '全ロジットを正のスカラーTで割る変換は厳密単調であり、過信確率を和らげつつTop-1のargmax予測を100%変えないため',
            retrain: '温度スケーリングはニューラルネットの全重みを一から再学習するため',
            binary: '温度スケーリングは決定木専用でありニューラルネットには使えないため',
          },
          successFeedback: '正解です！1パラメータTだけなので過学習しにくく、Top-1精度も一切損ないません。',
          hintFeedback: '較正アルゴリズムを温度スケーリングへ切り替えTop-1 Kept = 100%を確認しましょう。',
        },
      },
      intermediate: {
        summary:
          '過信深層ネットは45°対角線より大きく沈みECE 14.8%に達します。温度スケーリングでT ≈ 2.0へ調整し対角線へ戻します。',
        codeLines: [
          '# 較正前後のECEとブライアスコアを比較測定',
          'from sklearn.metrics import brier_score_loss',
          'raw_brier = brier_score_loss(y_val, raw_probs)',
          'cal_probs = sigmoid(val_logits / best_T)',
          'cal_brier = brier_score_loss(y_val, cal_probs)',
          'print(f"Brier改善: {raw_brier:.3f} -> {cal_brier:.3f}")',
        ],
        challenge: {
          prompt:
            '過信を矯正せよ：生SoftmaxはECE 14.8%・Brier 0.221です！CALIBRATED（ECE <= 2.5%、Brier <= 0.12）を達成してください。',
          successFeedback: '見事に較正されました！温度スケーリングで信頼度バーが45°線へピタリと揃いました。',
          hintFeedback: '温度スケーリング(z/T)を選び、温度パラメータTを1.8〜2.2付近に調整してください。',
        },
      },
      advanced: {
        summary:
          '較正データが100件しかない場合、柔軟なアイソトニック回帰は過学習(ECE 8.4%)してTop-1精度まで落とします。1パラメータ温度スケーリングなら盤石です。',
        codeLines: [
          '# 少量ホールドアウトN=100：温度スケーリングがアイソトニックを圧倒！',
          'assert len(y_cal) < 300, "少量データではアイソトニックが過学習する！"',
          'best_T = minimize_scalar(lambda t: nll(val_logits / t, y_cal), bounds=(0.5, 5.0)).x',
          'cal_probs = sigmoid(test_logits / best_T)',
          'assert (cal_probs.argmax(-1) == raw_logits.argmax(-1)).all()',
          'print(f"1パラメータ T={best_T:.2f} -> N=100でも ECE < 2%！")',
        ],
        challenge: {
          prompt:
            'スタッフ少量較正：N = 100でアイソトニックが過学習 (ISO OVERFIT!)！CALIBRATED（ECE <= 2.0%、Top-1 Kept = 100%）を達成してください！',
          successFeedback: '少量較正を制覇！単一パラメータ温度スケーリングで100件でもECE 2%以下・Top-1完全維持を達成しました。',
          hintFeedback: 'ホールドアウトN = 100を維持し、温度スケーリング(z/T)＋温度T = 2.0に設定してください。',
        },
      },
    },
  },
  'cross-validation-leakage': {
    title: '交差検証とデータリーク監査',
    summary:
      '因果的3D TimeSeriesSplitと未来リークするRandom K-Foldを対比し、前処理パイプライン隔離とPIT監査で本番デプロイ墜落を根絶します。',
    params: {
      splitStrategy: {
        label: 'CV分割戦略',
        options: { 0: 'Random K-Fold (リーク!)', 1: 'Stratified K-Fold', 2: 'TimeSeriesSplit / GroupKFold' },
      },
      scalerInPipe: {
        label: '前処理適用範囲',
        options: { 0: '全データ一括fit (リーク!)', 1: 'CVパイプライン内部 (安全)' },
      },
      cleanFeatures: {
        label: 'PIT特徴量監査',
        options: { 0: '結果後リーク列あり!', 1: '厳格PIT特徴量のみ' },
      },
      temporalGrouped: {
        label: 'データ構造',
        options: { 0: 'IIDテーブルデータ', 1: '時系列＋ユーザー群' },
      },
    },
    architecture: {
      title: 'リークゼロ TimeSeriesSplit / GroupKFold ＆分割内パイプライン検証',
      nodes: {
        splitter: { label: '時系列・群CV分割', role: '未来データと同一ユーザー混入を防止' },
        pipeline: { label: '分割内パイプライン', role: '各訓練フォールド内だけでScalerをfit' },
        pit: { label: 'PIT特徴量ガード', role: '結果確定後に判明するリーク列を遮断' },
        prod: { label: '本番整合チェック', role: '|CV − Prod| 乖離ショックを1.5%以内へ' },
        eval: { label: '信頼評価ゲート', role: '誠実なモデル選定と安全な本番投入' },
      },
    },
    tiers: {
      basic: {
        summary:
          '交差検証が本番精度を正しく予言するのは、各検証フォールドが真の未知未来を模倣するときだけです。ランダム混在・事前スケーリング・結果後列は厳禁です。',
        codeLines: [
          '# リークゼロ TimeSeriesSplit ＋ Pipeline内前処理',
          'from sklearn.model_selection import TimeSeriesSplit, cross_val_score',
          'pipe = make_pipeline(SimpleImputer(), StandardScaler(), LogisticRegression())',
          'tscv = TimeSeriesSplit(n_splits=5)',
          'scores = cross_val_score(pipe, X_sorted, y_sorted, cv=tscv, scoring="roc_auc")',
          'print("誠実な時系列CV AUC:", round(scores.mean(), 3))',
        ],
        challenge: {
          prompt:
            'cross_val_score()の前にデータ全体へStandardScaler().fit_transform(X)をかけるとデータリークになる理由は？',
          choices: {
            stats: '検証フォールドの平均と標準偏差が訓練側の正規化へ漏れ込み、検証スコアを過大に見せてしまうため',
            rows: 'StandardScalerがテスト集合の重複行を自動削除してしまうため',
            labels: 'StandardScalerが目的変数yのラベル値を書き換えてしまうため',
          },
          successFeedback: '正解です！Scaler・Imputer・Encoderは必ずPipelineで包み各フォールドの訓練分割内のみでfitします。',
          hintFeedback: '前処理適用範囲を切り替えてShock Gapの変化を確認しましょう。',
        },
      },
      intermediate: {
        summary:
          '時系列＋ユーザー群データでRandom K-Foldと全体fitを使うと16%以上の本番墜落を招きます。TimeSeriesSplitとPipeline内部fitへ修正しましょう。',
        codeLines: [
          '# すべての状態付き変換をPipeline＋Group/Time CVへ隔離',
          'from sklearn.model_selection import GroupKFold',
          'pipe = Pipeline([("scale", StandardScaler()), ("clf", HistGradientBoostingClassifier())])',
          'cv = GroupKFold(n_splits=5)  # 訓練と検証のユーザー重複ゼロ！',
          'auc = cross_val_score(pipe, X, y, groups=user_ids, cv=cv, scoring="roc_auc")',
          'print("リークゼロGroup AUC:", round(auc.mean(), 3))',
        ],
        challenge: {
          prompt:
            '本番ショック解消：Random K-Fold＋全体fitで16%墜落！Leaks = 0かつShock Gap <= 1.5%を達成してください。',
          successFeedback: '誠実な評価を回復しました！オフラインCVが本番AUCと1%以内で一致しています。',
          hintFeedback: '時系列＋ユーザー群を保ち、TimeSeriesSplit / GroupKFoldとCVパイプライン内部を選択してください。',
        },
      },
      advanced: {
        summary:
          '三重リーク（Random K-Fold＋全体Scaler＋結果後列）はCV 99.4%を見せかけて本番62.9%へ墜落します！3つすべてを根絶してください。',
        codeLines: [
          '# スタッフ・リーク監査：時系列分割＋Pipeline＋PIT契約',
          'assert all(col.available_at <= event_ts for col in feature_cols), "ターゲットリーク！"',
          'tscv = TimeSeriesSplit(n_splits=5, gap=24)  # 24時間エンバーゴ間隔！',
          'pipe = make_pipeline(StandardScaler(), lgb.LGBMClassifier())',
          'cv_auc = cross_val_score(pipe, X_pit, y, cv=tscv, scoring="roc_auc").mean()',
          'print("本番忠実CV AUC:", round(cv_auc, 3))',
        ],
        challenge: {
          prompt:
            'スタッフ三重リーク調査：99.4% CVが本番62.9%へ暴落！全3リークを排除しLEAK-FREE・Prod AUC >= 86%・Shock Gap <= 1.5%を達成してください！',
          successFeedback: 'フォレンジック監査完了！全3リーク根絶で本番AUCが87.4%へ向上し乖離1%未満を実現しました。',
          hintFeedback: '時系列＋ユーザー群を維持し、TimeSeriesSplit・CVパイプライン内部・厳格PIT特徴量を有効にしてください。',
        },
      },
    },
  },
};
