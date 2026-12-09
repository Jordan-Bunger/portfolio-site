export default {
  'backprop-autodiff': {
    title: '自動微分とリバースモード誤差逆伝播',
    summary:
      '3D DAG上で順伝播活性化と逆伝播VJPを追跡し、Activation Checkpointing＋BF16でO(L)のOOMをO(√L)へ圧縮します。',
    params: {
      adMode: {
        label: '自動微分の方向',
        options: { 0: 'フォワードモード JVP（低速）', 1: 'リバースモード逆伝播（VJP）' },
      },
      checkpointOn: {
        label: 'Activation Checkpointing',
        options: { 0: 'オフ（全層 O(L) 保存）', 1: 'オン（再計算 O(√L)）' },
      },
      mixedPrecOn: {
        label: '演算精度フォーマット',
        options: { 0: 'FP32（4バイト）', 1: 'BF16 混合精度（2バイト）' },
      },
      numLayers: { label: 'ネットワーク深さ (L)' },
    },
    architecture: {
      title: 'リバースモード自動微分 DAG・VJP テープ・Activation Checkpointing',
      nodes: {
        forward: { label: '順伝播 DAG', role: '演算を実行し Autograd 計算グラフを記録' },
        tape: { label: 'チェックポイント層', role: '境界活性化 O(√L) のみを保持' },
        vjp: { label: '逆伝播 VJP 連鎖', role: '1パスで全 P 個の重み勾配を算出' },
        recompute: { label: '区間再計算', role: '+33% 計算量で GPU VRAM を 3〜5倍節約' },
        eval: { label: '24 GB VRAM 関門', role: 'CUDA OOM なしで深い LLM を学習' },
      },
    },
    tiers: {
      basic: {
        summary:
          '誤差逆伝播はリバースモード自動微分です。スカラー損失からベクトル・ヤコビ積で連鎖律を逆走し、1パスで全重みの勾配を得ます。',
        codeLines: [
          '# PyTorch リバースモード逆伝播 + Activation Checkpointing',
          'from torch.utils.checkpoint import checkpoint',
          'with torch.autocast("cuda", dtype=torch.bfloat16):',
          '    for block in model.layers:',
          '        x = checkpoint(block, x, use_reentrant=False)  # O(√L) VRAM!',
          'loss = criterion(x, y); loss.backward()  # 全重みを1回のVJPパスで計算!',
        ],
        challenge: {
          prompt:
            '深層学習でフォワードモードではなくリバースモード自動微分（誤差逆伝播）が一貫して使われるのはなぜですか？',
          choices: {
            onepass: '数百万の重みPから1個のスカラー損失へ写像するため、リバースモードならP回ではなく1パスで全P勾配を求められる',
            approx: 'フォワードモード自動微分は不正確な数値差分近似しか計算できないため',
            nochain: 'リバースモード誤差逆伝播は微積分の連鎖律を一切必要としないため',
          },
          successFeedback: '正解！リバースモードは出力次元 O(1) に比例するため、数百万パラメータでも1パスで済みます！',
          hintFeedback: 'フォワードモード JVP に切り替えて Grad Passes が 1 から 4096 に跳ね上がるのを確認しよう！',
        },
      },
      intermediate: {
        summary:
          '64層のFP32モデルは83.2 GBのVRAMを消費し24 GB GPUでOOMになります。CheckpointingとBF16を有効にしてO(√L)へ削減しましょう。',
        codeLines: [
          '# CUDA OOM 解消: Transformer ブロックを checkpoint() でラップ',
          'def forward_with_ckpt(layers, x):',
          '    for layer in layers:',
          '        x = checkpoint(layer, x, use_reentrant=False)',
          '    return x  # 活性化メモリを O(L) から O(sqrt(L)) へ大幅圧縮!',
          '# わずか +33% の再計算コストで 64層超を 24 GB に収容',
        ],
        challenge: {
          prompt:
            'CUDA OOM を解消せよ：64層 FP32 が 83.2 GB に膨張！24 GB GPU に収めよう（Act VRAM <= 16 GB、FITS）。',
          successFeedback: 'OOM 解消！Checkpointing ＋ BF16 で 83.2 GB を約 9.2 GB まで圧縮しました。',
          hintFeedback: '深さ >= 64 のまま、Activation Checkpointing と BF16 混合精度をオンにしてください。',
        },
      },
      advanced: {
        summary:
          '96層モデルを24 GB GPUで学習するには、リバースモード VJP（1パス）、Checkpointing（O(√L)）、BF16（2バイト）の三位一体が必須です。',
        codeLines: [
          '# Staff 96層メモリースタック: 逆伝播 VJP + BF16 + Checkpointing',
          'scaler_free_ctx = torch.amp.autocast("cuda", dtype=torch.bfloat16)',
          'with scaler_free_ctx:',
          '    h = checkpoint_sequential(model.layers, segments=10, input=x)',
          '    loss = F.cross_entropy(lm_head(h), targets)',
          'loss.backward()  # 素朴な 124.8 GB ではなく約 11.3 GB で学習可能!',
        ],
        challenge: {
          prompt:
            'Staff 96層学習：フォワードモード + FP32 + O(L) OOM を修正し、CHECKPOINT OPTIMAL（Passes = 1, Act VRAM <= 14 GB）を達成せよ！',
          successFeedback: 'メモリ最適な逆伝播を達成！96層が約 11.3 GB の活性化 VRAM に収まりました。',
          hintFeedback: '深さ = 96 のまま、リバースモード逆伝播・Checkpointing・BF16 をすべてオンにしてください。',
        },
      },
    },
  },
  'activations-gradients-init': {
    title: '活性化関数・勾配流・重み初期化',
    summary:
      '48層の3Dスタックで活性化分散とヤコビ行列を追跡し、Sigmoidの消失(0.25^L)やN(0,1)の爆発とGELU/SwiGLU＋He初期化の安定を比較します。',
    params: {
      activation: {
        label: '活性化関数',
        options: { 0: 'Sigmoid（勾配消失）', 1: 'ReLU（死滅ニューロン）', 2: 'GELU / SwiGLU（滑らか）' },
      },
      initScheme: {
        label: '重み初期化方式',
        options: { 0: '微小 N(0, 0.01)', 1: '過大 N(0, 1.0)', 2: 'He / Kaiming √(2/n)' },
      },
      depth: { label: 'ネットワーク深さ (L)' },
    },
    architecture: {
      title: '分散保存型初期化と滑らかなゲート付き信号伝播',
      nodes: {
        init: { label: 'He / Kaiming 初期化', role: '重みの標準偏差を √(2 / fan_in) に調整' },
        act: { label: 'GELU / SwiGLU', role: '死滅ニューロン 0% の滑らかな非線形性' },
        var: { label: '順伝播分散 ≈ 1.0', role: '信号の減衰と NaN 爆発を同時に防止' },
        grad: { label: 'ヤコビ積', role: '48層にわたり ∏‖J_l‖ を 1 近傍へ維持' },
        eval: { label: '学習可能な深層網', role: '第1層まで健全な勾配を到達させる' },
      },
    },
    tiers: {
      basic: {
        summary:
          '深層信号伝播はL層の積で決まるため、1未満は消失し1超は爆発します。He初期化とGELU/SwiGLUで分散を1.0に保ちます。',
        codeLines: [
          '# 現代の LLM FFN ブロック: SwiGLU + Kaiming 初期化',
          'class SwiGLU(nn.Module):',
          '    def __init__(self, d, hidden):',
          '        super().__init__(); self.w12 = nn.Linear(d, 2*hidden); self.w3 = nn.Linear(hidden, d)',
          '        nn.init.kaiming_normal_(self.w12.weight, nonlinearity="relu")',
          '    def forward(self, x): a, b = self.w12(x).chunk(2, -1); return self.w3(F.silu(a) * b)',
        ],
        challenge: {
          prompt:
            '深い Sigmoid ネットワークの初期層で深刻な勾配消失が起こる根本原因は何ですか？',
          choices: {
            quarter: '導関数 σ′(z) が常に 0.25 以下であり、24層掛け合わせると勾配が ~0.25²⁴ ≈ 10⁻¹⁵ へ指数的に潰れるため',
            negative: 'Sigmoid が負の出力を返すため正の重みを完全に相殺してしまうため',
            memory: 'Sigmoid 関数はリバースモード自動微分で解析的に微分できないため',
          },
          successFeedback: '正解！Sigmoid を1層通るごとに勾配は最低 1/4 になり、第1層は指数的に飢餓状態に陥ります！',
          hintFeedback: '活性化関数を Sigmoid にして Grad Norm が <1e-4（VANISH!）に落ちる様子を確認しよう！',
        },
      },
      intermediate: {
        summary:
          '32層で Sigmoid や過大な N(0, 1.0) 初期化を使うと信号が崩壊します。He/Kaiming 初期化と非飽和活性化へ切り替えましょう。',
        codeLines: [
          '# 勾配消失・爆発を引き起こす初期化を He/Kaiming で修正',
          'for m in model.modules():',
          '    if isinstance(m, nn.Linear):',
          '        nn.init.kaiming_normal_(m.weight, mode="fan_in", nonlinearity="relu")',
          '        nn.init.zeros_(m.bias)',
          '# 32層超でも順伝播・逆伝播の分散を ~1.0 に維持!',
        ],
        challenge: {
          prompt:
            '深層信号を救出せよ：32層で Sigmoid + 過大 N(0,1) が崩壊！消失・爆発なしで Act Var ≈ 1.0 を実現せよ。',
          successFeedback: '信号流を回復！He/Kaiming と非飽和活性化により分散が ~1.0 で安定しました。',
          hintFeedback: '深さ >= 32 のまま、ReLU または GELU/SwiGLU と He / Kaiming √(2/n) を選んでください。',
        },
      },
      advanced: {
        summary:
          '48層では ReLU でも死滅ニューロンが残ります。GELU/SwiGLU と He/Kaiming 初期化を組み合わせ、死滅率 0% と単位分散を達成します。',
        codeLines: [
          '# 48層 Transformer FFN: SwiGLU + 分散スケーリング初期化',
          'def init_deep_mlp(module, depth=48):',
          '    nn.init.kaiming_normal_(module.w_in.weight, nonlinearity="relu")',
          '    # 48層超での残差発散を防ぐため出力投影を 1/sqrt(2*depth) で縮小',
          '    nn.init.normal_(module.w_out.weight, std=(2 * depth) ** -0.5)',
          '# 結果: 死滅ニューロン 0% かつ第1層まで勾配ノルム ~1.0 を維持!',
        ],
        challenge: {
          prompt:
            'Staff 48層信号流：ReLU + N(0,1) の爆発を修復し、SWIGLU HEALTHY（死滅 0%、安定勾配）にせよ！',
          successFeedback: '完璧な48層伝播！GELU/SwiGLU ＋ He 初期化で死滅ニューロン 0% を達成しました。',
          hintFeedback: '深さ = 48 のまま、GELU / SwiGLU と He / Kaiming √(2/n) を選択してください。',
        },
      },
    },
  },
  'norm-batch-layer-rms': {
    title: 'BatchNorm・LayerNorm・RMSNorm',
    summary:
      '3D [B×T×D] テンソルをバッチ軸・特徴軸でスライスし、小バッチでの BatchNorm 破綻と Pre-LN RMSNorm が LLM の標準である理由を可視化します。',
    params: {
      normType: {
        label: '正規化レイヤー',
        options: { 0: 'BatchNorm（バッチ軸）', 1: 'LayerNorm（特徴軸）', 2: 'RMSNorm（高速 LLM）' },
      },
      placement: {
        label: '残差ブロック配置',
        options: { 0: 'Post-LN（2017年型）', 1: 'Pre-LN（現代 LLM 型）' },
      },
      microBatch: { label: 'マイクロバッチサイズ (B)' },
      depth: { label: 'モデル深さ (L)' },
    },
    architecture: {
      title: '3D テンソル [B×T×D] 正規化軸と Pre-LN RMSNorm ブロック',
      nodes: {
        axis: { label: '[B×T×D] スライサー', role: 'バッチ軸 B とトークン毎の特徴軸 D を比較' },
        stats: { label: 'RMS / Layer 統計', role: '平均減算を省き約 1.38倍のカーネル高速化' },
        place: { label: 'Pre-LN 残差接続', role: 'x + F(RMSNorm(x)) でスキップ経路を保護' },
        'eval-sync': { label: '学習/推論の一致', role: 'B = 1 でも移動平均ドリフトが発生しない' },
        eval: { label: '安定 LLM ブロック', role: 'バッチ非依存で60層を高速・安定学習' },
      },
    },
    tiers: {
      basic: {
        summary:
          'BatchNorm はバッチ方向、LayerNorm はトークン毎の特徴軸 D で正規化します。RMSNorm は平均中心化を省き LLM を高速化します。',
        codeLines: [
          '# 現代 LLM の Pre-LN RMSNorm ブロック (Llama / Gemma / Qwen)',
          'class RMSNorm(nn.Module):',
          '    def __init__(self, d, eps=1e-6):',
          '        super().__init__(); self.w = nn.Parameter(torch.ones(d)); self.eps = eps',
          '    def forward(self, x):',
          '        return x * torch.rsqrt(x.pow(2).mean(-1, keepdim=True) + self.eps) * self.w',
        ],
        challenge: {
          prompt:
            'Transformer や LLM が BatchNorm ではなく LayerNorm や RMSNorm を採用する理由は何ですか？',
          choices: {
            token: '可変長系列や極小マイクロバッチ（B = 1〜4）ではバッチ統計が崩壊するため、各トークン独立に特徴軸 D を正規化する',
            params: 'BatchNorm は LayerNorm に比べて学習パラメータが100倍多く必要になるため',
            noeval: 'LayerNorm は学習時のみ動作し推論時には完全にスキップできるため',
          },
          successFeedback: '正解！特徴軸 D へのトークン独立正規化なら B = 1 でも B = 1024 でも完全に同じ動作をします！',
          hintFeedback: 'マイクロバッチ B = 2 で BatchNorm を選ぶと SMALL-B FAIL! になるのを確認しよう！',
        },
      },
      intermediate: {
        summary:
          'マイクロバッチ B = 2・48層で BatchNorm + Post-LN を使うと統計ノイズと勾配スパイクの両方が発生します。特徴軸正規化＋Pre-LN へ切替えましょう。',
        codeLines: [
          '# Pre-LN Transformer ブロック: 無傷の残差スキップ経路を維持',
          'def forward(self, x):',
          '    x = x + self.attn(self.norm1(x))  # Pre-LN がスキップ経路を保護!',
          '    x = x + self.mlp(self.norm2(x))',
          '    return x',
          '# micro_batch=1・48層超でもウォームアップなしで安定!',
        ],
        challenge: {
          prompt:
            '小バッチ破綻を修復せよ：B = 2・48層で BatchNorm + Post-LN が崩壊！Batch Indep = YES かつ Stability = STABLE にせよ。',
          successFeedback: '安定化完了！特徴軸正規化 ＋ Pre-LN で小バッチノイズと勾配スパイクを一掃しました。',
          hintFeedback: 'B <= 2・深さ >= 48 のまま、LayerNorm または RMSNorm と Pre-LN を選んでください。',
        },
      },
      advanced: {
        summary:
          '60層・B = 1 環境では Pre-LN RMSNorm が学習/推論完全一致、60層安定性、そして約 1.38倍のカーネル速度を同時に達成します。',
        codeLines: [
          '# PyTorch 2.4+ 融合 RMSNorm による 60層 Pre-LN LLM',
          'norm = nn.RMSNorm(d_model, eps=1e-6)  # LayerNorm より約 1.38倍高速!',
          'def llm_layer(x, attn, swiglu):',
          '    x = x + attn(norm(x))',
          '    return x + swiglu(norm(x))',
          '# バッチ依存ゼロ · 平均計算オーバーヘッドゼロ!',
        ],
        challenge: {
          prompt:
            'Staff 60層 LLM 正規化：B = 1・深さ = 60 で LLM OPTIMAL（Batch Indep = YES, Kernel Spd >= 1.3x, STABLE）を達成せよ！',
          successFeedback: 'LLM 最適構成！Pre-LN RMSNorm で B = 1 一致・60層安定・1.38倍高速化を実現しました。',
          hintFeedback: 'B = 1・深さ = 60 のまま、RMSNorm（高速 LLM）と Pre-LN を選択してください。',
        },
      },
    },
  },
  'residual-skip-highways': {
    title: '残差接続とスキップ・ハイウェイ',
    summary:
      'プレーン層が崩壊する一方、黄金の3D恒等ハイウェイ(I + ∂F/∂x)を逆伝播勾配が120層駆け抜ける様子を可視化します。',
    params: {
      skipMode: {
        label: '残差トポロジー',
        options: { 0: 'プレーン積上げ（スキップなし）', 1: 'Post-LN 残差', 2: 'Pre-LN 恒等ハイウェイ' },
      },
      resScaleOn: {
        label: '分岐スケール 1/√(2L)',
        options: { 0: 'オフ（無スケーリング加算）', 1: 'オン（GPT-2 / DeepNet 式）' },
      },
      depth: { label: 'ネットワーク深さ (L)' },
    },
    architecture: {
      title: 'Pre-LN 恒等勾配ハイウェイと 1/√(2L) 分岐スケーリング',
      nodes: {
        input: { label: '初期埋め込み x₀', role: '恒等パス経由で直接勾配を受信' },
        branch: { label: 'スケール済 F(x)', role: '出力投影を 1/√(2L) で抑制' },
        highway: { label: '恒等ハイウェイ (+x)', role: '2^L 経路アンサンブルを成す無遮蔽軸' },
        backgrad: { label: '逆伝播 I + ∂F/∂x', role: '120層を通過しても勾配が消失しない' },
        eval: { label: '120層ディープ網', role: '高精度かつ分散ドリフト 1.08倍に抑制' },
      },
    },
    tiers: {
      basic: {
        summary:
          'ResNet 以前は60層プレーン網が20層に劣りました。y = x + F(x) のスキップ接続が信号と逆伝播勾配の恒等ハイウェイを作ります。',
        codeLines: [
          '# GPT-2 流 1/sqrt(2*L) スケーリング付き Pre-LN 残差ブロック',
          'class ResidualBlock(nn.Module):',
          '    def __init__(self, d, n_layers):',
          '        super().__init__(); self.norm = nn.RMSNorm(d); self.ff = MLP(d)',
          '        self.ff.out_proj.weight.data *= (2 * n_layers) ** -0.5',
          '    def forward(self, x): return x + self.ff(self.norm(x))',
        ],
        challenge: {
          prompt:
            '残差ブロックの微分 ∂y/∂x = I + ∂F/∂x のうち、100層ネットワークの第1層まで勾配を滑らかに届ける決定的な項はどれですか？',
          choices: {
            identity: '加法的恒等行列 "+ I" が、∂F/∂x が小さくても初期層へ直接届く無遮蔽の勾配ハイウェイを作るため',
            dropout: '残差接続は分岐ブロック F(x) 内部の誤差逆伝播をすべて無効化するため',
            pooling: 'スキップ接続がマックスプーリングを用いて毎層で勾配を2倍に増幅するため',
          },
          successFeedback: '正解！"+ I" があることで、勾配は100層以上を妨げられずに逆流できます！',
          hintFeedback: 'プレーン積上げと Pre-LN 恒等ハイウェイを切り替えて Layer-1 Grad を比べてみよう！',
        },
      },
      intermediate: {
        summary:
          '60層のプレーン積上げは検証精度 54.8%・第1層勾配 0.0001 に沈みます。スキップ・ハイウェイで勾配と 92% 超の精度を取り戻しましょう。',
        codeLines: [
          '# 劣化しやすいプレーン積上げを残差ブロックへ置換',
          'for block in self.blocks:',
          '    # プレーン: x = block(x)         -> Layer-1 勾配 ~ 0.0001!',
          '    x = x + block(self.norm(x))      # 恒等ハイウェイ -> 勾配 ~ 0.96!',
          'return x',
          '# 展開すると 2^L 本の経路アンサンブルとして機能!',
        ],
        challenge: {
          prompt:
            '深層劣化を打破せよ：60層プレーン網が 54.8% に墜落！Layer-1 Grad >= 0.75 かつ Val Acc >= 92% を達成せよ。',
          successFeedback: '劣化を突破！スキップ・ハイウェイが第1層勾配と 92% 超の検証精度を回復しました。',
          hintFeedback: '深さ >= 60 のまま、残差トポロジーを Pre-LN 恒等ハイウェイにしてください。',
        },
      },
      advanced: {
        summary:
          '120層では無スケーリング残差でも分散が 6.4倍に膨張します。Pre-LN ＋ 1/√(2L) スケーリングで分散ドリフトを 1.08倍に抑え込みます。',
        codeLines: [
          '# Staff 120層 DeepNet / GPT-2 残差分岐スケーリング',
          'scale = 1.0 / math.sqrt(2.0 * num_layers)  # 1 / sqrt(240) ≈ 0.065',
          'for block in model.blocks:',
          '    block.attn.o_proj.weight.data.mul_(scale)',
          '    block.mlp.down_proj.weight.data.mul_(scale)',
          '# 120層超でも残差分散ドリフトを ~1.08x に厳格抑制!',
        ],
        challenge: {
          prompt:
            'Staff 120層バックボーン：深さ 120 の無スケール Post-LN を SUPERHIGHWAY（Layer-1 Grad >= 0.90, Drift <= 1.2x）へ昇格せよ！',
          successFeedback: '120層スーパーハイウェイ完成！Pre-LN ＋ 1/√(2L) で勾配 0.96・ドリフト 1.08倍を達成。',
          hintFeedback: '深さ = 120 のまま、Pre-LN 恒等ハイウェイと分岐スケール 1/√(2L) オンを選択してください。',
        },
      },
    },
  },
  'convolutions-receptive-fields': {
    title: '畳み込みと受容野ピラミッド',
    summary:
      '積上げ＋膨張カーネルで3D受容野ピラミッドが拡大する仕組みと、Depthwise Separable Conv がパラメータを約8倍削減する原理を体感します。',
    params: {
      convType: {
        label: 'レイヤー構造',
        options: { 0: '密結合 MLP（重み共有なし）', 1: '標準 2D 畳み込み', 2: 'Depthwise Separable 畳み込み' },
      },
      kernelSize: { label: 'カーネルサイズ (k)' },
      numLayers: { label: '積層数 (L)' },
      dilation: { label: '膨張率 Dilation (d)' },
    },
    architecture: {
      title: '膨張 Depthwise Separable 畳み込みと受容野ピラミッド',
      nodes: {
        kernel: { label: '共有カーネル', role: '平行移動等変性を持つ局所空間フィルタ' },
        factor: { label: 'DW k×k + PW 1×1', role: '空間抽出とチャネル混合を分離し約8倍軽量化' },
        rf: { label: '膨張受容野', role: 'RF = 1 + L·(k−1)·d で幾何学的に拡大' },
        pyramid: { label: '多階層特徴マップ', role: 'エッジ → テクスチャ → 大域物体へ抽象化' },
        eval: { label: 'エッジ視覚関門', role: '小パラメータ予算で広域文脈を獲得' },
      },
    },
    tiers: {
      basic: {
        summary:
          '畳み込みは重み共有により平行移動等変性を獲得します。3×3積層と膨張で受容野を広げ、Depthwise Separable で約8倍軽量化できます。',
        codeLines: [
          '# MobileNet / ConvNeXt 流 Depthwise Separable 膨張畳み込み',
          'dw = nn.Conv2d(256, 256, kernel_size=3, padding=2, dilation=2, groups=256)',
          'pw = nn.Conv2d(256, 256, kernel_size=1)  # 1x1 チャネル混合',
          'block = nn.Sequential(dw, nn.GELU(), pw)',
          '# RF = 1 + L*(k-1)*d を標準 3x3 より約 8.6倍少ないパラメータで実現!',
          'out = block(img_feat)',
        ],
        challenge: {
          prompt:
            'Depthwise Separable 畳み込み（Depthwise 3×3 + Pointwise 1×1）が標準 3×3（256→256）より約8〜9倍軽量になる理由は何ですか？',
          choices: {
            factor: '空間フィルタリング（k²·C）とチャネル混合（C_in·C_out）を分解し、k²·C² を k²·C + C² へ削減するため',
            drop: '畳み込み演算の前に画像入力ピクセルの85%を永久に破棄してしまうため',
            stride: 'Depthwise 畳み込みは 3×3 カーネルを構造的に使用できないため',
          },
          successFeedback: '正解！空間とチャネルの分離により、ほぼ k² 倍（約8.6倍）の計算量とパラメータを削減できます！',
          hintFeedback: '標準 2D 畳み込みと Depthwise Separable 畳み込みを切り替えて Efficiency 指標を確認しよう！',
        },
      },
      intermediate: {
        summary:
          '画像への密結合 MLP は 58M パラメータを浪費し等変性もありません。重み共有 2D 畳み込み＋膨張で 2.5M 以下に収めましょう。',
        codeLines: [
          '# 肥大化した密結合 MLP を重み共有 3x3 畳み込みへ置換',
          'backbone = nn.Sequential(',
          '    *[nn.Conv2d(256, 256, kernel_size=3, padding=1) for _ in range(4)]',
          ')  # 58.5M の MLP を 2.36M に圧縮しつつ平行移動等変性を獲得!',
          'feat = backbone(x)',
          '# 実効受容野 = 9x9（dilation=2 なら 17x17）',
        ],
        challenge: {
          prompt:
            'パラメータ爆発を止めよ：密結合 MLP が等変性なしで 58.5M 消費！Equivariant = YES、RF >= 17×17、Params <= 2.5M を達成せよ。',
          successFeedback: '軽量ビジョン幹を構築！重み共有と膨張により 2.5M 以下で広い受容野を獲得しました。',
          hintFeedback: '標準または Depthwise Separable 畳み込みを選び、積層数 >= 4、膨張率 >= 2 にしてください。',
        },
      },
      advanced: {
        summary:
          'エッジ視覚モデルでは 0.5M 以下で広域受容野（RF >= 25×25）が必要です。Depthwise Separable Conv と膨張率 d >= 3 を組み合わせましょう。',
        codeLines: [
          '# エッジ視覚バックボーン: 膨張 Depthwise Separable (< 0.5M Params)',
          'def dw_sep(c, k=3, d=3):',
          '    return nn.Sequential(nn.Conv2d(c, c, k, padding=d, dilation=d, groups=c),',
          '                         nn.Conv2d(c, c, 1), nn.GELU())',
          'net = nn.Sequential(*[dw_sep(256, k=3, d=3) for _ in range(4)])',
          '# わずか 0.27M（8.6倍軽量）で RF = 1 + 4*(2)*3 = 25x25 を達成!',
        ],
        challenge: {
          prompt:
            'Staff エッジ予算：重い 6.55M 5×5 畳み込みを EDGE OPTIMAL（RF >= 25×25, Params <= 0.5M, Efficiency >= 8x）へ最適化せよ！',
          successFeedback: '完璧なエッジ設計！膨張 Depthwise Separable で 0.5M 未満かつ >= 25×25 の受容野を達成。',
          hintFeedback: 'Depthwise Separable 畳み込み、カーネル k = 3、積層数 4〜6、膨張率 d >= 3 を設定してください。',
        },
      },
    },
  },
  'recurrent-ssm-sequences': {
    title: 'RNN・LSTM・状態空間モデル (SSM)',
    summary:
      '直列な3D RNN/LSTM 連鎖と、内容依存ゲーティング・O(1)推論状態を備える選択的 SSM（Mamba）の並列プレフィックス・スキャン木を対比します。',
    params: {
      seqArch: {
        label: '系列アーキテクチャ',
        options: { 0: 'バニラ RNN（勾配消失）', 1: 'LSTM / GRU（直列 O(T)）', 2: '選択的 SSM / Mamba' },
      },
      selectiveGate: {
        label: 'SSM 選択ゲート',
        options: { 0: '静的 LTI（S4）', 1: '選択的 Δ(x), B(x), C(x)' },
      },
      seqLen: { label: '系列長 (T)' },
    },
    architecture: {
      title: '選択的状態空間モデル (Mamba)：並列スキャンと O(1) 推論状態',
      nodes: {
        seq: { label: '長文トークン列', role: '8K超の地平線に散らばる重要キーを処理' },
        gate: { label: '選択的 Δ(x), B, C', role: '入力内容に応じて記憶の保持と忘却を制御' },
        scan: { label: '並列スキャン木', role: '結合法則により O(log T) で GPU 並列学習' },
        infer: { label: 'O(1) 固定状態 hₜ', role: 'KV キャッシュ肥大なしの定数メモリ推論' },
        eval: { label: '長文脈エンジン', role: '高速並列学習と線形 O(T) スケーリング' },
      },
    },
    tiers: {
      basic: {
        summary:
          'RNN は記憶が消失し直列学習に縛られます。LSTM はゲートで改善しますが依然直列 O(T) です。Mamba は並列スキャン学習と O(1) 推論を両立します。',
        codeLines: [
          '# 選択的 SSM 漸化式: h_t = A_bar(x_t)*h_{t-1} + B_bar(x_t)*x_t',
          'delta = F.softplus(proj_dt(x))   # 入力依存のタイムステップ制御!',
          'A_bar = torch.exp(delta * A)     # 選択的な状態減衰',
          'B_bar = delta * proj_B(x)        # 状態 h への選択的書込み',
          'h = parallel_associative_scan(A_bar, B_bar * x)  # O(log T) 並列スキャン!',
          'y = (h * proj_C(x)).sum(-1)      # 推論デコードは O(1) メモリ!',
        ],
        challenge: {
          prompt:
            '選択的 SSM（Mamba）が 4,096 トークン並列学習と O(1) 定数メモリ推論の両立を実現できた数学的ブレークスルーは何ですか？',
          choices: {
            assoc: 'hₜ = Āₜhₜ₋₁ + B̄ₜxₜ が hₜ₋₁ に関して線形ゆえ結合法則が成り立ち、学習は O(log T) 並列スキャン・推論は O(1) 更新できるため',
            drop_h: 'SSM は学習フェーズ中に隠れ状態ベクトルを完全に破棄して独立処理するため',
            kv: 'SSM は推論時に O(T²) の全ペア Attention 行列をキャッシュし続けるため',
          },
          successFeedback: '正解！線形漸化式の結合性により、GPU 並列学習と O(1) 推論の両方を手に入れました！',
          hintFeedback: 'LSTM から選択的 SSM / Mamba に切り替えて Train Scan が PARALLEL になるのを確認しよう！',
        },
      },
      intermediate: {
        summary:
          '2,048 トークンではバニラ RNN の想起率が約 8% に落ち直列ボトルネックに詰まります。選択的 SSM で並列学習と 90% 超の想起を達成しましょう。',
        codeLines: [
          '# 直列バニラ RNN をハードウェア最適化された選択的 SSM へ置換',
          'from mamba_ssm import Mamba',
          'layer = Mamba(d_model=512, d_state=16, d_conv=4, expand=2).cuda()',
          'y = layer(x_2048)  # 融合並列 GPU スキャン + O(1) 推論状態!',
          '# 直列 O(T) BPTT ボトルネックを根本解消',
          'assert y.shape == x_2048.shape',
        ],
        challenge: {
          prompt:
            '直列 BPTT の壁を破れ：T = 2048 でバニラ RNN が撃沈！Train Scan = PARALLEL かつ Long Recall >= 90% を実現せよ。',
          successFeedback: '並列スキャン解禁！選択的 SSM が 94% の長距離想起を達成しました。',
          hintFeedback: '系列長 >= 2048 のまま、選択的 SSM / Mamba と選択ゲートオンを選んでください。',
        },
      },
      advanced: {
        summary:
          '8,192 トークン流では静的 LTI SSM（S4）は雑音選別に弱く、LSTM は直列で停滞します。選択的 SSM ＋ Δ(x), B(x), C(x) で突破しましょう。',
        codeLines: [
          '# Staff 8K ストリーミング: 選択的 Mamba + ハイブリッド Attention',
          'for step_block in hybrid_mamba_transformer_stack:',
          '    # Mamba (O(1) 状態) 6層に対し Attention 1層のハイブリッド構成!',
          '    x = step_block(x)  # 並列 8K スキャン + 94% 連想想起率',
          '# 長文脈推論の KV キャッシュ VRAM を約 6倍削減!',
          'print("8K Streaming Decode: O(1) state per Mamba layer")',
        ],
        challenge: {
          prompt:
            'Staff 8K ベンチマーク：T = 8192 でステータスを MAMBA OPTIMAL（PARALLEL >= 40x, Long Recall >= 92%）にせよ！',
          successFeedback: 'Mamba 最適 8K エンジン達成！並列スキャン＋選択ゲートで 48倍速・想起率 94% を記録。',
          hintFeedback: '系列長 = 8192 のまま、選択的 SSM / Mamba と選択的 Δ(x), B(x), C(x) を両方選んでください。',
        },
      },
    },
  },
};
