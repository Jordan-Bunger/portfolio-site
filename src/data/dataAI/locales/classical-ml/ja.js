export default {
  'linear-logistic-geometry': {
    title: '線形回帰とロジスティック回帰',
    summary:
      'OLS直交射影とシグモイド対数オッズ超平面を3Dで対比し、StandardScalerで条件数κを安定化させて決定しきい値τを校正します。',
    params: {
      modelType: {
        label: 'モデル種別',
        options: { 0: 'OLS線形回帰 (範囲外あり!)', 1: 'Huberロバスト線形', 2: 'ロジスティック・シグモイド (MLE)' },
      },
      featureScaled: {
        label: '特徴量スケーリング',
        options: { 0: '未スケーリング (1e4倍差)', 1: 'StandardScaler (z標準化)' },
      },
      outlierPct: { label: '外れ値割合 %' },
      threshold: { label: '決定しきい値 τ' },
    },
    architecture: {
      title: '標準化パイプライン → 線形射影 → シグモイドMLE分類器',
      nodes: {
        scaler: { label: 'StandardScaler', role: '平均0・分散1へ揃え条件数κを改善' },
        proj: { label: '線形射影', role: '符号付きマージン z = wᵀx + b を算出' },
        sigmoid: { label: 'シグモイド σ(z)', role: '対数オッズを(0, 1)の確率へ変換' },
        boundary: { label: '決定しきい値 τ', role: '適合率と再現率のバランスを制御' },
        eval: { label: '交差エントロピーMLE', role: '凸最適化による大域的最小解へ収束' },
      },
    },
    tiers: {
      basic: {
        summary:
          'OLS線形回帰はyをXの列空間へ直交射影します。二値分類ではシグモイドσ(wᵀx+b)に通すことで較正済みの確率を得られます。',
        codeLines: [
          '# 標準化ロジスティック回帰パイプライン (scikit-learn)',
          'from sklearn.pipeline import make_pipeline',
          'from sklearn.preprocessing import StandardScaler',
          'from sklearn.linear_model import LogisticRegression',
          'clf = make_pipeline(StandardScaler(), LogisticRegression(C=1.0))',
          'probs = clf.fit(X_train, y_train).predict_proba(X_test)[:, 1]',
        ],
        challenge: {
          prompt:
            '二値分類（y ∈ {0, 1}）において、ロジスティック回帰よりOLS線形回帰が不向きな理由は何ですか？',
          choices: {
            unbounded: 'OLSの予測値が[0, 1]をはみ出し、極端な外れ値に二乗誤差直線が引っ張られて決定境界が歪むため',
            nonconvex: 'OLSは非凸最適化である一方、ロジスティック回帰には大域最小解が存在しないため',
            slow: 'OLSはワンホット符号化なしでは数値特徴量を一切受け付けないため',
          },
          successFeedback: '正解です！ロジスティック回帰は出力を(0, 1)へ収め、凸な交差エントロピー損失で外れ値の影響を抑えます。',
          hintFeedback: 'モデル種別をOLS線形回帰に変え、BoundsがOUT [0,1]!になるのを確認しましょう。',
        },
      },
      intermediate: {
        summary:
          '特徴量スケールが1万倍異なると条件数κが18,500へ爆発し収束が停滞します。必ず訓練データ上でStandardScalerを適用します。',
        codeLines: [
          '# リーク防止のためスケーラーは訓練分割のみでfitする',
          'scaler = StandardScaler().fit(X_train)',
          'X_tr_z = scaler.transform(X_train)  # κが18,500 -> 4.2へ改善！',
          'model = LogisticRegression(solver="lbfgs", max_iter=500)',
          'model.fit(X_tr_z, y_train)',
          'print("収束Log-loss:", log_loss(y_val, model.predict_proba(X_val_z)))',
        ],
        challenge: {
          prompt:
            '悪条件分類器を修復：未スケーリングOLS＋外れ値10%でκ = 18.5kです！CONVERGED、Cond κ = WELL、Log-Loss <= 0.35を達成してください。',
          successFeedback: '美しく収束しました！StandardScalerでκを4.2へ落とし、シグモイドMLEで損失を抑えました。',
          hintFeedback: '外れ値% >= 10を維持し、ロジスティック・シグモイドとStandardScalerを有効にしてください。',
        },
      },
      advanced: {
        summary:
          '条件が良好でもしきい値τ = 0.80がずれていればF1が崩れます。標準化・シグモイドMLE・決定しきい値τを一体で最適化しましょう。',
        codeLines: [
          '# 検証PR曲線上で最適な決定しきい値 τ を探索',
          'probs = clf.predict_proba(X_val)[:, 1]',
          'best_t = max(np.linspace(0.2, 0.8, 13),',
          '             key=lambda t: f1_score(y_val, probs >= t))',
          'preds = (clf.predict_proba(X_test)[:, 1] >= best_t).astype(int)',
          'print(f"最適tau={best_t:.2f}, F1={f1_score(y_test, preds):.2f}")',
        ],
        challenge: {
          prompt:
            'スタッフ調整：外れ値15%環境でOLS＋τ = 0.80を修正し、CONVERGED・Log-Loss <= 0.35・F1 Score >= 0.82を達成してください！',
          successFeedback: '本番品質の分類器が完成しました！StandardScaler＋シグモイド＋τ = 0.50で高F1を達成しています。',
          hintFeedback: '外れ値15%以上を保ち、ロジスティック・シグモイド、StandardScaler、τ ≈ 0.50を設定してください。',
        },
      },
    },
  },
  'decision-trees-splitting': {
    title: '決定木と不純度分割',
    summary:
      'ジニ不純度とシャノン情報利得で3D特徴空間を軸平行に分割し、深い木の丸暗記を可視化、ccp_alpha枝刈りで汎化性能を回復します。',
    params: {
      criterion: {
        label: '不純度指標',
        options: { 0: 'ジニ不純度 (1 − Σp²)', 1: 'シャノンエントロピー (−Σp log p)' },
      },
      maxDepth: { label: 'max_depth' },
      minSamplesLeaf: { label: 'min_samples_leaf' },
      ccpAlpha: {
        label: 'コスト複雑度枝刈り',
        options: { 0: '無効 (0)', 1: '軽度 (0.01)', 2: '強度 (0.08)' },
      },
    },
    architecture: {
      title: 'CART貪欲不純度分割器＆コスト複雑度枝刈りパイプライン',
      nodes: {
        root: { label: 'ルート標本プール', role: '親ノードのジニ・エントロピーを計測' },
        splitter: { label: '軸しきい値走査', role: '加重不純度減少が最大の分割点を選択' },
        grower: { label: '再帰分割エンジン', role: 'max_depthとmin_samples_leafを強制' },
        pruner: { label: 'CCP Alpha枝刈り', role: '過学習した部分木を段階的に統合' },
        eval: { label: '汎化ギャップ監査', role: '訓練精度と検証精度の乖離を監視' },
      },
    },
    tiers: {
      basic: {
        summary:
          'CART決定木は軸に平行な超平面で空間を再帰分割し、ジニ不純度またはエントロピーを最も減らすしきい値を貪欲に選びます。',
        codeLines: [
          '# 正則化付きCART決定木 (scikit-learn)',
          'from sklearn.tree import DecisionTreeClassifier',
          'tree = DecisionTreeClassifier(',
          '    criterion="gini", max_depth=4,',
          '    min_samples_leaf=5, ccp_alpha=0.01,',
          ').fit(X_train, y_train)',
        ],
        challenge: {
          prompt:
            'ラベルノイズが10%混じるデータに対し、max_depth=Noneかつmin_samples_leaf=1で決定木を学習すると何が起こりますか？',
          choices: {
            memorize: '1標本だけの極小葉を乱立させてノイズまで完全暗記（訓練約100%）し検証精度が急落する',
            underfit: '決定木が一度も分割できず常に多数派クラスだけを予測し続ける',
            linear: '決定木が自動的に1枚の斜め超平面へ単純化される',
          },
          successFeedback: '正解です！無制限の決定木はバイアスが極小な反面バリアンスが爆発するため深さや葉サイズを制限します。',
          hintFeedback: 'max_depthを9、min_samples_leafを1に設定してTrain AccとVal Accの差を見てみましょう。',
        },
      },
      intermediate: {
        summary:
          'max_depthとmin_samples_leafによる事前枝刈りで極小ノイズ箱の生成を防ぎ、訓練と検証の乖離を大幅に縮められます。',
        codeLines: [
          '# 事前枝刈り：深さ上限と葉の最小標本数を設定',
          'tree = DecisionTreeClassifier(',
          '    criterion="gini", max_depth=5,',
          '    min_samples_leaf=8, random_state=42,',
          ').fit(X_train, y_train)',
          'print("Gap:", round(tree.score(X_train, y_train) - tree.score(X_val, y_val), 3))',
        ],
        challenge: {
          prompt:
            '過学習を解消：深さ9＋min_samples_leaf=1で乖離が20%超！Overfit Gap <= 6%かつVal Acc >= 88%を達成してください。',
          successFeedback: '過学習を克服しました！事前枝刈りで統計的に安定した葉を保ち検証88%超を実現しました。',
          hintFeedback: 'max_depthを4〜5へ下げ、min_samples_leaf >= 5または軽度CCP枝刈りを試してください。',
        },
      },
      advanced: {
        summary:
          'コスト複雑度枝刈りは R_α(T) = R(T) + α|T| を最小化し、真の情報利得を持つ部分木だけを残します。',
        codeLines: [
          '# 事後枝刈り：コスト複雑度パス (ccp_alpha) の探索',
          'path = DecisionTreeClassifier(criterion="entropy").cost_complexity_pruning_path(X_tr, y_tr)',
          'best_alpha = min(path.ccp_alphas, key=lambda a: val_err(a))',
          'pruned = DecisionTreeClassifier(criterion="entropy", max_depth=5,',
          '                                min_samples_leaf=6, ccp_alpha=best_alpha)',
          'pruned.fit(X_tr, y_tr)  # コンパクト・解釈可能・高検証精度！',
        ],
        challenge: {
          prompt:
            'スタッフ枝刈り：深さ10の過学習木をPRUNED OPTIMAL（Leaves <= 14、Gap <= 5%、Val Acc >= 89%、CCP ON）へ仕上げてください！',
          successFeedback: '外科的枝刈り完了！ccp_alphaと葉制約で14葉以下かつ検証89%以上を達成しました。',
          hintFeedback: '軽度CCP枝刈り(0.01)を有効にし、max_depthを4〜5、min_samples_leaf >= 5へ調整してください。',
        },
      },
    },
  },
  'bagging-random-forests': {
    title: 'バギングとランダムフォレスト',
    summary:
      '3D樹冠アンサンブルが ρσ² + (1−ρ)σ²/B で分散を縮め、sqrt(p)特徴サブサンプリングで相関を断ち、OOB(36.8%)で無料検証する仕組みを体験します。',
    params: {
      maxFeaturesMode: {
        label: '分割時の候補特徴量',
        options: { 0: '全特徴量 (純粋バギング)', 1: 'sqrt(p) サブサンプリング (RF)' },
      },
      bootstrapOn: {
        label: 'ブートストラップ抽出',
        options: { 0: '無効 (全データ使用)', 1: '有効 (63.2%訓練 / 36.8% OOB)' },
      },
      numTrees: { label: '決定木の本数 (B)' },
      dominantFeature: {
        label: '支配的特徴量の有無',
        options: { 0: '均衡した特徴量', 1: '強力な支配的特徴量あり' },
      },
    },
    architecture: {
      title: '並列ブートストラップ森・特徴相関破壊＆OOB検証基盤',
      nodes: {
        bootstrap: { label: 'ブートストラップ抽出', role: '63.2%訓練標本＋36.8%未使用OOB' },
        subsampler: { label: 'sqrt(p)特徴マスク', role: '分割ごとに候補を絞り木間相関ρを低減' },
        forest: { label: '並列決定木スウォーム', role: 'B本の低バイアス深木を並列育成' },
        vote: { label: '分散平均アグリゲータ', role: 'ρσ² + (1−ρ)σ²/B の分散圧縮を実行' },
        oob: { label: 'OOB検証モジュール', role: '追加分割不要の無料汎化誤差推定' },
      },
    },
    tiers: {
      basic: {
        summary:
          'B本の独立な木を平均すると分散は1/Bへ縮みますが、木同士が相関すると下限ρσ²で止まります。ランダムフォレストはsqrt(p)制限でρを劇的に下げます。',
        codeLines: [
          '# sqrt(p)無相関化＋無料OOB評価付きランダムフォレスト',
          'from sklearn.ensemble import RandomForestClassifier',
          'rf = RandomForestClassifier(',
          '    n_estimators=100, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, n_jobs=-1,',
          ').fit(X_train, y_train)',
        ],
        challenge: {
          prompt:
            '強力な支配的特徴量が1つあるとき、100本でも純粋バギングよりランダムフォレスト(max_features="sqrt")が勝つ理由は？',
          choices: {
            decorrelate: '支配的特徴量を確率的に隠すことで木間の相関ρを下げ、分散下限ρσ²を突き破れるため',
            bias: '特徴量サブサンプリングがモデルの訓練バイアスを完全にゼロへ消去するため',
            sequential: 'ランダムフォレストは残差を逐次学習しバギングだけが並列学習するため',
          },
          successFeedback: '正解です！木同士の相関ρを下げる工夫こそランダムフォレスト最大の数学的武器です。',
          hintFeedback: '強力な支配的特徴量ありのまま分割時の候補特徴量を切り替え、Tree Corr ρの変化を確認しましょう。',
        },
      },
      intermediate: {
        summary:
          '純粋バギングは支配的特徴量下でρ = 0.74に張り付き木を増やしても分散が減りません。sqrt(p)サブサンプリングを有効化しBを増やします。',
        codeLines: [
          '# max_features="sqrt" で ρσ² の分散下限を突破する',
          'rf = RandomForestClassifier(',
          '    n_estimators=60, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, random_state=42,',
          ').fit(X_train, y_train)',
          'print("OOB精度:", round(rf.oob_score_ * 100, 1))',
        ],
        challenge: {
          prompt:
            '相関の壁を突破：純粋バギング(11本)がρ = 0.74で停滞中！Tree Corr ρ <= 0.30、Var Drop >= 72%、OOB Acc >= 92%を達成してください。',
          successFeedback: '相関の壁を破りました！sqrt(p)によりρが0.24へ落ちOOB精度が92%超へ到達しました。',
          hintFeedback: '支配的特徴量ありを維持し、sqrt(p)サブサンプリング有効＋本数B >= 41へ増やしてください。',
        },
      },
      advanced: {
        summary:
          'ブートストラップOOB(36.8%)＋sqrt(p)無相関化＋80本以上の並列森を組み合わせれば、データ分割損ゼロで漸近的な分散削減が可能です。',
        codeLines: [
          '# 漸近的分散削減：Var = rho * s^2 + (1 - rho) * s^2 / B',
          'rf = RandomForestClassifier(',
          '    n_estimators=91, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, n_jobs=-1,',
          ').fit(X_train, y_train)',
          'assert rf.oob_score_ >= 0.93, "本数Bを増やすか無相関化を確認"',
        ],
        challenge: {
          prompt:
            'スタッフ森設計：支配的特徴量ありでBootstrap＋sqrt(p)＋B >= 80を揃え、DECORRELATEDかつVar Drop >= 75%を達成してください！',
          successFeedback: '理想的なランダムフォレストです！OOB＋sqrt(p)＋80本以上で分散を75%以上圧縮しました。',
          hintFeedback: '支配的特徴量ありを保ち、ブートストラップ有効・sqrt(p)有効・本数 >= 81を設定してください。',
        },
      },
    },
  },
  'gradient-boosted-trees': {
    title: '勾配ブースティング決定木 (GBDT)',
    summary:
      '残差を逐次削る3Dエラー波をニュートン2次重み・256ビンヒストグラム分割・学習率η・早期終了で高速最適化する仕組みを可視化します。',
    params: {
      splitAlgo: {
        label: '分割探索アルゴリズム',
        options: { 0: '厳密ソート探索 (低速)', 1: '256ビン・ヒストグラム (高速)' },
      },
      earlyStopping: {
        label: '早期終了 (Early Stop)',
        options: { 0: '無効 (全ラウンド実行)', 1: '有効 (最良検証で停止)' },
      },
      learningRate: { label: '学習率 η' },
      maxDepth: { label: '木の深さ max_depth' },
      numRounds: { label: 'ブースティング回数' },
    },
    architecture: {
      title: '2次勾配ヒストグラムGBDT (XGBoost / LightGBM) 残差最適化パイプライン',
      nodes: {
        base: { label: '初期スコア F₀', role: '事前分布による初期予測値' },
        grads: { label: 'ニュートン gᵢ / hᵢ', role: '1次・2次テイラー勾配の残差算出' },
        hist: { label: '256ビン・ヒストグラム', role: 'O(N)分位バケットによる高速分割' },
        shrink: { label: '縮小ステップ η·hₘ', role: '小さな正則化加算で滑らかに降下' },
        early: { label: '早期終了ゲート', role: '検証損失最小点で学習を凍結' },
      },
    },
    tiers: {
      basic: {
        summary:
          '並列なランダムフォレストと異なり、GBDTは浅い決定木を逐次積み上げ、前段アンサンブルが残した負勾配（残差）を順番に修正します。',
        codeLines: [
          '# ヒストグラムGBDT (XGBoost / LightGBM / HistGradientBoosting)',
          'import xgboost as xgb',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist", learning_rate=0.10,',
          '    max_depth=4, n_estimators=120, early_stopping_rounds=15,',
          ').fit(X_tr, y_tr, eval_set=[(X_val, y_val)], verbose=False)',
        ],
        challenge: {
          prompt:
            'ランダムフォレストが深い木を使うのに対し、GBDTが小さな学習率ηと「浅い弱学習器」(max_depth=3–5)を使う理由は？',
          choices: {
            residuals: 'ブースティングは逐次バイアスを削るため深い木だと初期ラウンドで残差ノイズを暗記し急激に過学習するため',
            cannot: 'XGBoostとLightGBMの仕様上、深さ5を超える木は数学的に構築できないため',
            slower: '浅い決定木を使うとランダムフォレストが並列処理できなくなるため',
          },
          successFeedback: '正解です！ランダムフォレストは深い木で分散を相殺し、GBDTは浅い木を積んでバイアスを体系的に削ります。',
          hintFeedback: 'max_depthを8、学習率ηを0.45へ上げてVal Lossが悪化する様子を確認しましょう。',
        },
      },
      intermediate: {
        summary:
          '大きすぎる学習率(0.45)と深さ8は残差を飛び越えて過学習し、厳密ソートは数百万行で失速します。ヒストグラム分割＋小さなηへ切り替えます。',
        codeLines: [
          '# GBDT過学習を抑えテーブル学習を5倍以上高速化',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist",      # 256ビン O(N)高速分割',
          '    learning_rate=0.10,      # 滑らかな縮小ステップ',
          '    max_depth=4, reg_lambda=2.0,',
          ').fit(X_tr, y_tr)',
        ],
        challenge: {
          prompt:
            '暴走ブースティングを修正：厳密ソート＋η=0.45＋深さ8は低速かつ過学習！Val Loss <= 0.22かつSpeedup >= 4.5xを達成してください。',
          successFeedback: '洗練されたGBDTです！256ビン・ヒストグラム＋小さなη＋浅い木で高速かつ低損失を実現しました。',
          hintFeedback: '256ビン・ヒストグラムを選び、学習率η <= 0.15・max_depth <= 5へ下げてください。',
        },
      },
      advanced: {
        summary:
          '1,000万行規模の本番テーブル学習では256ビン・ヒストグラム＋η <= 0.10＋浅い深さ<= 5＋早期終了の組み合わせが最高効率を叩き出します。',
        codeLines: [
          '# スタッフ本番GBDT：Hist＋L2葉正則化＋早期終了',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist", max_bin=256, learning_rate=0.05,',
          '    max_depth=4, n_estimators=200, subsample=0.8,',
          '    early_stopping_rounds=20, eval_metric="logloss",',
          ').fit(X_tr, y_tr, eval_set=[(X_val, y_val)])',
        ],
        challenge: {
          prompt:
            'スタッフ・ベンチマーク：ブースティング回数 >= 120でOPTIMAL GBDT（Val Loss <= 0.20、Speedup >= 5.0x、早期終了ON）を達成してください！',
          successFeedback: 'スタッフ品質のGBDTです！ヒストグラム＋小さなη＋深さ4以下＋早期終了で最高速・最小損失を両立しました。',
          hintFeedback: '回数120以上を保ち、ヒストグラムと早期終了をON、η <= 0.10・max_depth <= 4へ調整してください。',
        },
      },
    },
  },
  'bias-variance-regularization': {
    title: 'バイアス–バリアンスとL1/L2正則化',
    summary:
      '楕円損失等高線に接する3D L1正八面体とL2球を観察し、テストMSEをBias²＋Variance＋σ²へ分解して不要特徴量を厳密ゼロへ削ります。',
    params: {
      regType: {
        label: '正則化手法',
        options: { 0: 'なし (無制約)', 1: 'L2 Ridge (球制約)', 2: 'L1 Lasso (ダイヤ制約)' },
      },
      polyDegree: { label: '多項式次数' },
      lambdaVal: { label: '正則化強度 λ' },
      noiseFeatures: { label: '無関係ノイズ列数' },
    },
    architecture: {
      title: 'バイアス–バリアンス汎化分解＆L1/L2ノルム球幾何',
      nodes: {
        features: { label: '多項式基底', role: '次数dの表現力＋無関係ノイズ特徴列' },
        penalty: { label: 'L1 / L2ノルム球', role: 'ダイヤ角スパース vs 滑らかな球縮小' },
        bias: { label: 'Bias²推定器', role: '構造的な未学習誤差を定量化' },
        variance: { label: 'Variance推定器', role: '標本揺らぎとノイズ追従誤差を計測' },
        mse: { label: '期待テストMSE', role: 'Bias² + Variance + σ² の最適谷底' },
      },
    },
    tiers: {
      basic: {
        summary:
          '期待テストMSEは Bias² + Variance + 既約ノイズσ² に厳密分解されます。正則化はわずかなバイアスと引き換えに巨大な分散を劇的に抑えます。',
        codeLines: [
          '# L2 Ridge (一様縮小) vs L1 Lasso (厳密ゼロ選択)',
          'from sklearn.linear_model import Ridge, Lasso',
          'ridge = Ridge(alpha=3.0).fit(X_tr, y_tr)   # 全重みを滑らかに縮小',
          'lasso = Lasso(alpha=0.15).fit(X_tr, y_tr)  # ノイズ列を厳密0へ！',
          'zero_pct = (lasso.coef_ == 0).mean() * 100',
          'print(f"Lassoがノイズ係数の {zero_pct:.0f}% を厳密0化")',
        ],
        challenge: {
          prompt:
            '幾何学的に、L2(Ridge)が重みをゼロ付近へ縮めるだけなのに対し、L1(Lasso)が無関係な重みを厳密なゼロにする理由は？',
          choices: {
            corners: 'L1制約領域は座標軸上に鋭い頂点（w_j = 0）を持つダイヤ／正八面体であり損失楕円が軸頂点に接しやすいため',
            random: 'Lassoは勾配降下開始前に重みの50%をランダムに削除してしまうため',
            larger: 'L1正則化は常にL2正則化より大きな学習率を採用するため',
          },
          successFeedback: '正解です！広がる損失楕円は座標軸上の尖ったL1ダイヤ頂点に最初に触れるため厳密なスパース性が生まれます。',
          hintFeedback: '正則化手法をL2 RidgeとL1 Lassoで切り替え、Zero Wtsが0%から67%へ跳ねる様子を見ましょう。',
        },
      },
      intermediate: {
        summary:
          '無制約の9次多項式はバイアス極小でも分散が爆発します。多項式次数とλを調整しU字曲線の最小点へ収めましょう。',
        codeLines: [
          '# 交差検証でバイアス・バリアンス最適点となるalphaを探索',
          'from sklearn.linear_model import RidgeCV',
          'model = make_pipeline(PolynomialFeatures(4), StandardScaler(),',
          '                      RidgeCV(alphas=[0.1, 1.0, 3.0, 10.0]))',
          'model.fit(X_train, y_train)',
          'print("最適Test MSE:", mean_squared_error(y_val, model.predict(X_val)))',
        ],
        challenge: {
          prompt:
            '分散爆発を制御：無制約9次多項式がVarianceを跳ね上げました！Test MSE <= 0.24かつVariance <= 0.14を達成してください。',
          successFeedback: '最適スイートスポット到達！正則化で分散を押し下げつつ低いBias²を保ちました。',
          hintFeedback: 'L2 RidgeまたはL1 Lassoを選び、λ >= 2・多項式次数を3〜5へ調整してください。',
        },
      },
      advanced: {
        summary:
          '16列以上の無関係ノイズが混ざる高次元テーブルではL2 Ridgeではゼロ化できません。L1 Lassoで60%以上のノイズ重みを厳密0化します。',
        codeLines: [
          '# LassoCVによる高次元スパース特徴量復元',
          'from sklearn.linear_model import LassoCV',
          'lasso = LassoCV(cv=5, max_iter=5000).fit(X_tr_scaled, y_tr)',
          'selected = np.where(np.abs(lasso.coef_) > 1e-6)[0]',
          'print(f"有効信号特徴量: {len(selected)}/{X_tr.shape[1]}")',
          'print("スパースTest MSE:", mean_squared_error(y_val, lasso.predict(X_val_scaled)))',
        ],
        challenge: {
          prompt:
            'スタッフ・スパース復元：無関係ノイズ16列以上でSPARSE OPTIMAL（Zero Wts >= 60%、Test MSE <= 0.21）を達成してください！',
          successFeedback: 'スパース復元成功！L1ダイヤ幾何が不要列を削ぎ落としテストMSEを最小化しました。',
          hintFeedback: 'ノイズ列16以上を保ち、L1 Lasso (ダイヤ制約)・λ = 3〜5・次数 = 3〜4を設定してください。',
        },
      },
    },
  },
  'pca-umap-clustering': {
    title: 'PCA・UMAPとクラスタリング',
    summary:
      '線形PCA SVDからUMAP多様体展開へ3D点群を変形させ、凸ボロノイ分割のk-Meansと密度ベース外れ値隔離のHDBSCANを比較します。',
    params: {
      embedMethod: {
        label: '次元削減手法',
        options: { 0: 'PCA (線形SVD)', 1: 'UMAP (非線形多様体)' },
      },
      clusterAlgo: {
        label: 'クラスタリング手法',
        options: { 0: 'k-Means (球状分割)', 1: 'HDBSCAN (密度＋ノイズ隔離)' },
      },
      manifoldShape: {
        label: 'データ幾何構造',
        options: { 0: 'ガウス球塊 (線形)', 1: '同心円リング＋外れ値' },
      },
      nNeighbors: { label: 'UMAP n_neighbors' },
    },
    architecture: {
      title: '多様体次元削減 (PCA/UMAP) ＆密度ベースクラスタリング基盤',
      nodes: {
        highdim: { label: '高次元埋め込み', role: '密ベクトル群と疎な外れ値ノイズ' },
        embed: { label: 'PCA SVD / UMAP', role: '大域分散射影 vs 局所測地グラフ' },
        cluster: { label: 'k-Means / HDBSCAN', role: '凸ボロノイ球 vs 任意形状の密度連結' },
        noise: { label: '外れ値隔離 (-1)', role: '低密度ノイズをクラスタから分離' },
        eval: { label: 'シルエット＆忠実度', role: '分離度と近傍保存率を定量検証' },
      },
    },
    tiers: {
      basic: {
        summary:
          'PCAは上位SVD固有軸へ線形射影して大域分散を守り、UMAPは曲がった多様体の局所近傍構造を保ちます。HDBSCANは任意形状とノイズを分離します。',
        codeLines: [
          '# 非線形UMAP埋め込み＋密度ベースHDBSCANクラスタリング',
          'import umap, hdbscan',
          'Z = umap.UMAP(n_neighbors=15, min_dist=0.1, n_components=2).fit_transform(X)',
          'labels = hdbscan.HDBSCAN(min_cluster_size=25).fit_predict(Z)',
          'noise_cnt = (labels == -1).sum()  # 外れ値を-1として安全隔離！',
          'print("クラスタ数:", len(set(labels) - {-1}), "ノイズ:", noise_cnt)',
        ],
        challenge: {
          prompt:
            '空間上で明確に離れた同心円リングに対し、k-Meansが完全に失敗する一方でHDBSCANが成功する理由は？',
          choices: {
            voronoi: 'k-Meansは重心周りの凸ボロノイ領域で空間を真っ二つに切るのに対し、HDBSCANは連結した高密度領域を辿れるため',
            supervised: 'HDBSCANは教師あり正解ラベルを必要とし、k-Meansだけが教師なし手法であるため',
            svd: 'k-Meansは1次元配列しかクラスタリングできないため',
          },
          successFeedback: '正解です！非凸形状や外れ値を含む埋め込み空間では密度ベースHDBSCANがk-Meansを圧倒します。',
          hintFeedback: '同心円リングを選んだままk-MeansとHDBSCANのSilhouetteとNoise Guardを比べてみましょう。',
        },
      },
      intermediate: {
        summary:
          '線形PCA＋k-Meansは同心円を押し潰しSilhouette 0.19へ崩壊します。UMAP＋HDBSCANなら多様体を綺麗に展開分離できます。',
        codeLines: [
          '# 近傍保存率 (Trustworthiness) とクラスタ分離度 (Silhouette) を検証',
          'from sklearn.manifold import trustworthiness',
          'from sklearn.metrics import silhouette_score',
          'Z = umap.UMAP(n_neighbors=15, random_state=42).fit_transform(X)',
          'labels = hdbscan.HDBSCAN(min_cluster_size=20).fit_predict(Z)',
          'print("Trust:", trustworthiness(X, Z), "Sil:", silhouette_score(Z[labels>=0], labels[labels>=0]))',
        ],
        challenge: {
          prompt:
            '同心円多様体を解きほぐせ：PCA＋k-MeansでSilhouette 0.19に崩壊！Silhouette >= 0.78かつTrustworthiness >= 90%を達成してください。',
          successFeedback: '多様体展開に成功！UMAPが局所構造を守りHDBSCANが2つのリングを明確に分離しました。',
          hintFeedback: '同心円リング＋外れ値を保ち、UMAPとHDBSCANへ切り替えてください。',
        },
      },
      advanced: {
        summary:
          'UMAPのn_neighborsは局所と大域の釣り合いです。小さすぎ(5)ると粉砕し大きすぎ(50)ると平坦化するため10〜25へ調整します。',
        codeLines: [
          '# 本番埋め込みクラスタリング (RAGトピック自動発見など)',
          'Z = umap.UMAP(n_neighbors=15, min_dist=0.0, metric="cosine").fit_transform(emb)',
          'clusterer = hdbscan.HDBSCAN(min_cluster_size=30, prediction_data=True)',
          'labels = clusterer.fit_predict(Z)',
          'assert (labels == -1).any(), "疎な外れ値の隔離を確認"',
          'print("発見されたクリーン・クラスタ数:", len(set(labels) - {-1}))',
        ],
        challenge: {
          prompt:
            'スタッフ多様体発見：同心円＋外れ値でUMAP n_neighborsとHDBSCANを調整しMANIFOLD CLEAN（Sil >= 0.80、Trust >= 94%、Noise = 100%）を達成してください！',
          successFeedback: '完璧な多様体分離です！UMAP(k ∈ [10,25])＋HDBSCANで忠実度96%・Sil 0.84・外れ値隔離100%を達成しました。',
          hintFeedback: '同心円リングを維持し、UMAP＋HDBSCANを選択してn_neighborsを10〜25の範囲に調整してください。',
        },
      },
    },
  },
};
