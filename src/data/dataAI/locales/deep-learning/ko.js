export default {
  'backprop-autodiff': {
    title: '자동미분과 리버스 모드 역전파',
    summary:
      '3D DAG에서 순전파 활성화와 역전파 VJP를 추적하고, Activation Checkpointing + BF16으로 O(L) OOM을 O(√L)로 압축합니다.',
    params: {
      adMode: {
        label: '자동미분 방향',
        options: { 0: '포워드 모드 JVP (느림)', 1: '리버스 모드 역전파 (VJP)' },
      },
      checkpointOn: {
        label: 'Activation Checkpointing',
        options: { 0: '끄기 (전체 O(L) 보관)', 1: '켜기 (재계산 O(√L))' },
      },
      mixedPrecOn: {
        label: '연산 정밀도 형식',
        options: { 0: 'FP32 (4바이트)', 1: 'BF16 혼합 정밀도 (2바이트)' },
      },
      numLayers: { label: '네트워크 깊이 (L)' },
    },
    architecture: {
      title: '리버스 모드 자동미분 DAG, VJP 테이프 및 활성화 체크포인팅',
      nodes: {
        forward: { label: '순전파 DAG', role: '연산 실행 및 Autograd 계산 그래프 기록' },
        tape: { label: '체크포인트 테이프', role: '구간 경계 활성화 O(√L)만 저장' },
        vjp: { label: '역방향 VJP 연쇄', role: '1회 패스로 모든 P개 가중치 기울기 계산' },
        recompute: { label: '구간 재계산', role: '+33% 연산량으로 GPU VRAM 3–5배 절감' },
        eval: { label: '24 GB VRAM 관문', role: 'CUDA OOM 없이 초심층 LLM 학습' },
      },
    },
    tiers: {
      basic: {
        summary:
          '역전파는 리버스 모드 자동미분입니다. 스칼라 손실에서 벡터-야코비안 곱(VJP)으로 연쇄 법칙을 역추적해 1회 패스로 모든 기울기를 구합니다.',
        codeLines: [
          '# PyTorch 리버스 모드 역전파 + Activation Checkpointing',
          'from torch.utils.checkpoint import checkpoint',
          'with torch.autocast("cuda", dtype=torch.bfloat16):',
          '    for block in model.layers:',
          '        x = checkpoint(block, x, use_reentrant=False)  # O(√L) VRAM!',
          'loss = criterion(x, y); loss.backward()  # 1회 VJP 패스로 모든 기울기 산출!',
        ],
        challenge: {
          prompt:
            '딥러닝이 포워드 모드 대신 리버스 모드 자동미분(역전파)을 보편적으로 사용하는 이유는 무엇인가요?',
          choices: {
            onepass: '신경망은 수백만 가중치 P를 1개 스칼라 손실로 매핑하므로, 리버스 모드는 P번이 아닌 1회 패스로 모든 P개 기울기를 계산한다',
            approx: '포워드 모드 자동미분은 부정확한 유한 차분 근사치만 제공하기 때문이다',
            nochain: '리버스 모드 역전파는 미적분학의 연쇄 법칙을 전혀 사용하지 않기 때문이다',
          },
          successFeedback: '정답! 리버스 모드는 매개변수 P가 아니라 출력 차원 O(1)에 비례해 1회 패스로 끝납니다!',
          hintFeedback: '포워드 모드 JVP로 바꿔 Grad Passes가 1에서 4096으로 폭증하는 모습을 확인하세요!',
        },
      },
      intermediate: {
        summary:
          '64층 FP32 모델은 83.2 GB VRAM을 요구해 24 GB GPU에서 OOM이 발생합니다. Checkpointing과 BF16을 켜 O(√L)로 줄이세요.',
        codeLines: [
          '# CUDA OOM 해결: Transformer 블록을 checkpoint()로 감싸기',
          'def forward_with_ckpt(layers, x):',
          '    for layer in layers:',
          '        x = checkpoint(layer, x, use_reentrant=False)',
          '    return x  # 활성화 메모리를 O(L)에서 O(sqrt(L))로 압축!',
          '# 단 +33% 재계산 FLOPs만으로 64층 이상을 24 GB에 수용',
        ],
        challenge: {
          prompt:
            'CUDA OOM 해결: 64층 FP32가 83.2 GB를 초과! 24 GB GPU 안에 맞추세요 (Act VRAM <= 16 GB, FITS).',
          successFeedback: 'OOM 해결! Checkpointing + BF16이 83.2 GB를 약 9.2 GB까지 압축했습니다.',
          hintFeedback: '깊이 >= 64를 유지한 채 Activation Checkpointing과 BF16 혼합 정밀도를 켜세요.',
        },
      },
      advanced: {
        summary:
          '24 GB 카드에서 96층을 학습하려면 리버스 모드 VJP(1회 패스), Checkpointing(O(√L)), BF16(2바이트)의 조합이 필수입니다.',
        codeLines: [
          '# Staff 96층 메모리 스택: 리버스 VJP + BF16 + Checkpointing',
          'scaler_free_ctx = torch.amp.autocast("cuda", dtype=torch.bfloat16)',
          'with scaler_free_ctx:',
          '    h = checkpoint_sequential(model.layers, segments=10, input=x)',
          '    loss = F.cross_entropy(lm_head(h), targets)',
          'loss.backward()  # 단순 124.8 GB 대신 약 11.3 GB 활성화 VRAM 사용!',
        ],
        challenge: {
          prompt:
            'Staff 96층 학습: 포워드 모드 + FP32 + O(L) OOM을 수정해 CHECKPOINT OPTIMAL (Passes = 1, Act VRAM <= 14 GB)을 달성하세요!',
          successFeedback: '메모리 최적 역전파 달성! 96층이 약 11.3 GB 활성화 VRAM에 안정적으로 들어갔습니다.',
          hintFeedback: '깊이 = 96을 유지하고 리버스 모드 역전파, Checkpointing, BF16을 모두 켜세요.',
        },
      },
    },
  },
  'activations-gradients-init': {
    title: '활성화 함수, 기울기 흐름과 초기화',
    summary:
      '48층 3D 스택에서 활성화 분산과 야코비안을 추적합니다 — Sigmoid 소실(0.25^L), N(0,1) 폭주와 GELU/SwiGLU + He 초기화의 안정성 비교.',
    params: {
      activation: {
        label: '활성화 함수',
        options: { 0: 'Sigmoid (기울기 소실)', 1: 'ReLU (죽은 뉴런)', 2: 'GELU / SwiGLU (부드러움)' },
      },
      initScheme: {
        label: '가중치 초기화 방식',
        options: { 0: '극소 N(0, 0.01)', 1: '과대 N(0, 1.0)', 2: 'He / Kaiming √(2/n)' },
      },
      depth: { label: '네트워크 깊이 (L)' },
    },
    architecture: {
      title: '분산 보존 초기화 및 부드러운 게이트 신호 전파',
      nodes: {
        init: { label: 'He / Kaiming 초기화', role: '가중치 표준편차를 √(2 / fan_in)로 조정' },
        act: { label: 'GELU / SwiGLU', role: '죽은 뉴런 0%의 매끄러운 비선형 게이트' },
        var: { label: '순전파 분산 ≈ 1.0', role: '신호 붕괴와 NaN 폭주를 동시에 차단' },
        grad: { label: '야코비안 곱', role: '48층에 걸쳐 ∏‖J_l‖을 1 부근으로 유지' },
        eval: { label: '학습 가능 심층망', role: '1층까지 건강한 기울기를 안정 전달' },
      },
    },
    tiers: {
      basic: {
        summary:
          '심층 신호 전파는 L개 층의 곱입니다: 1 미만은 소실되고 1 초과는 폭주합니다. He 초기화 + GELU/SwiGLU가 분산을 1.0으로 지킵니다.',
        codeLines: [
          '# 현대 LLM FFN 블록: SwiGLU + Kaiming 초기화',
          'class SwiGLU(nn.Module):',
          '    def __init__(self, d, hidden):',
          '        super().__init__(); self.w12 = nn.Linear(d, 2*hidden); self.w3 = nn.Linear(hidden, d)',
          '        nn.init.kaiming_normal_(self.w12.weight, nonlinearity="relu")',
          '    def forward(self, x): a, b = self.w12(x).chunk(2, -1); return self.w3(F.silu(a) * b)',
        ],
        challenge: {
          prompt:
            '깊은 Sigmoid 신경망의 초기 층에서 치명적인 기울기 소실이 발생하는 원인은 무엇인가요?',
          choices: {
            quarter: '도함수 σ′(z)가 모든 구간에서 <= 0.25이므로 24층을 곱하면 기울기가 ~0.25²⁴ ≈ 10⁻¹⁵로 지수적 축소되기 때문이다',
            negative: 'Sigmoid가 음수 값을 출력해 양수 가중치를 전부 상쇄해 버리기 때문이다',
            memory: 'Sigmoid 함수는 리버스 모드 자동미분으로 미분할 수 없기 때문이다',
          },
          successFeedback: '정답! Sigmoid 층을 하나 지날 때마다 기울기가 최소 1/4로 줄어 1층은 학습이 멈춥니다!',
          hintFeedback: '활성화 함수를 Sigmoid로 바꾸고 Grad Norm이 <1e-4 (VANISH!)로 급락하는 걸 확인하세요!',
        },
      },
      intermediate: {
        summary:
          '32층에서 Sigmoid나 과대한 N(0, 1.0) 초기화는 신호를 파괴합니다. He/Kaiming 초기화와 비포화 활성화 함수로 전환하세요.',
        codeLines: [
          '# 소실·폭주하는 초기화를 He/Kaiming으로 교체',
          'for m in model.modules():',
          '    if isinstance(m, nn.Linear):',
          '        nn.init.kaiming_normal_(m.weight, mode="fan_in", nonlinearity="relu")',
          '        nn.init.zeros_(m.bias)',
          '# 32층 이상에서도 순전파·역전파 분산을 ~1.0으로 고정!',
        ],
        challenge: {
          prompt:
            '심층 신호 구조: 32층에서 Sigmoid + N(0,1)이 실패! 소실·폭주 없이 Act Var ≈ 1.0을 달성하세요.',
          successFeedback: '신호 복구 완료! He/Kaiming + 비포화 활성화로 분산이 ~1.0에서 안정되었습니다.',
          hintFeedback: '깊이 >= 32를 유지하고 ReLU 또는 GELU/SwiGLU와 He / Kaiming √(2/n)을 선택하세요.',
        },
      },
      advanced: {
        summary:
          '48층에서는 ReLU에도 죽은 뉴런이 남습니다. GELU/SwiGLU + He/Kaiming으로 죽은 뉴런 0%와 건강한 단위 분산을 완성하세요.',
        codeLines: [
          '# 48층 Transformer FFN: SwiGLU + 분산 스케일 초기화',
          'def init_deep_mlp(module, depth=48):',
          '    nn.init.kaiming_normal_(module.w_in.weight, nonlinearity="relu")',
          '    # 48층 잔차 누적을 막기 위해 출력 투영을 1/sqrt(2*depth)로 축소',
          '    nn.init.normal_(module.w_out.weight, std=(2 * depth) ** -0.5)',
          '# 결과: 죽은 뉴런 0% 및 1층까지 기울기 노름 ~1.0 유지!',
        ],
        challenge: {
          prompt:
            'Staff 48층 신호 흐름: ReLU + N(0,1) 폭주를 수정해 SWIGLU HEALTHY (죽은 뉴런 0%, 안정 기울기)를 달성하세요!',
          successFeedback: '완벽한 48층 전파! GELU/SwiGLU + He 초기화로 죽은 뉴런 0%를 달성했습니다.',
          hintFeedback: '깊이 = 48을 유지한 채 GELU / SwiGLU와 He / Kaiming √(2/n)을 선택하세요.',
        },
      },
    },
  },
  'norm-batch-layer-rms': {
    title: 'BatchNorm, LayerNorm과 RMSNorm',
    summary:
      '3D [B×T×D] 텐서를 배치 축 대 특징 축으로 자르며 소배치에서의 BatchNorm 붕괴와 Pre-LN RMSNorm이 LLM 표준인 이유를 확인합니다.',
    params: {
      normType: {
        label: '정규화 레이어',
        options: { 0: 'BatchNorm (배치 축)', 1: 'LayerNorm (특징 축)', 2: 'RMSNorm (고속 LLM)' },
      },
      placement: {
        label: '잔차 블록 배치',
        options: { 0: 'Post-LN (2017 방식)', 1: 'Pre-LN (현대 LLM)' },
      },
      microBatch: { label: '마이크로배치 크기 (B)' },
      depth: { label: '모델 깊이 (L)' },
    },
    architecture: {
      title: '3D 텐서 [B×T×D] 정규화 축 및 Pre-LN RMSNorm 블록',
      nodes: {
        axis: { label: '[B×T×D] 슬라이서', role: '배치 축 B 대 토큰별 특징 축 D 비교' },
        stats: { label: 'RMS / Layer 통계', role: '평균 중심화 생략으로 커널 ~1.38배 가속' },
        place: { label: 'Pre-LN 잔차', role: 'x + F(RMSNorm(x))로 스킵 경로 보호' },
        'eval-sync': { label: '학습/추론 일치', role: 'B = 1에서도 이동 평균 드리프트 없음' },
        eval: { label: '안정 LLM 블록', role: '배치 독립적 60층 고속·안정 수렴' },
      },
    },
    tiers: {
      basic: {
        summary:
          'BatchNorm은 배치 축을, LayerNorm은 토큰별 특징 축 D를 정규화합니다. RMSNorm은 평균 계산을 생략해 LLM 커널을 가속합니다.',
        codeLines: [
          '# 현대 LLM Pre-LN RMSNorm 블록 (Llama / Gemma / Qwen)',
          'class RMSNorm(nn.Module):',
          '    def __init__(self, d, eps=1e-6):',
          '        super().__init__(); self.w = nn.Parameter(torch.ones(d)); self.eps = eps',
          '    def forward(self, x):',
          '        return x * torch.rsqrt(x.pow(2).mean(-1, keepdim=True) + self.eps) * self.w',
        ],
        challenge: {
          prompt:
            'Transformer와 LLM이 BatchNorm 대신 LayerNorm이나 RMSNorm을 사용하는 이유는 무엇인가요?',
          choices: {
            token: '가변 길이 시퀀스와 작은 마이크로배치(B = 1–4)에서는 배치 통계가 무너지므로 각 토큰별 특징 축 D를 독립 정규화한다',
            params: 'BatchNorm은 LayerNorm보다 학습 가능한 매개변수가 100배 더 많기 때문이다',
            noeval: 'LayerNorm은 학습 중에만 작동하고 추론 시에는 완전히 꺼지기 때문이다',
          },
          successFeedback: '정답! 토큰별 특징 축 D 정규화는 B = 1이든 B = 1024든 완전히 동일하게 작동합니다!',
          hintFeedback: '마이크로배치 B = 2에서 BatchNorm을 고르면 SMALL-B FAIL!로 바뀌는 걸 확인하세요!',
        },
      },
      intermediate: {
        summary:
          'B = 2, 48층에서 BatchNorm + Post-LN은 통계 노이즈와 기울기 스파이크를 동시에 일으킵니다. 특징 축 정규화 + Pre-LN으로 전환하세요.',
        codeLines: [
          '# Pre-LN Transformer 블록: 깨끗한 무정규화 스킵 경로 유지',
          'def forward(self, x):',
          '    x = x + self.attn(self.norm1(x))  # Pre-LN이 스킵 경로를 보호!',
          '    x = x + self.mlp(self.norm2(x))',
          '    return x',
          '# micro_batch=1, 48층 이상에서도 흔들림 없이 안정적!',
        ],
        challenge: {
          prompt:
            '소배치 붕괴 해결: B = 2, 48층에서 BatchNorm + Post-LN이 깨졌습니다! Batch Indep = YES, Stability = STABLE을 달성하세요.',
          successFeedback: '완벽히 안정화! 특징 축 정규화 + Pre-LN이 소배치 잡음과 기울기 스파이크를 제거했습니다.',
          hintFeedback: 'B <= 2, 깊이 >= 48을 유지한 채 LayerNorm 또는 RMSNorm과 Pre-LN을 선택하세요.',
        },
      },
      advanced: {
        summary:
          '60층 B = 1 환경에서 Pre-LN RMSNorm은 학습/추론 완벽 일치, 60층 안정성, ~1.38배 빠른 퓨즈드 커널 속도를 동시에 제공합니다.',
        codeLines: [
          '# PyTorch 2.4+ Fused RMSNorm 60층 Pre-LN LLM',
          'norm = nn.RMSNorm(d_model, eps=1e-6)  # LayerNorm 대비 ~1.38배 고속!',
          'def llm_layer(x, attn, swiglu):',
          '    x = x + attn(norm(x))',
          '    return x + swiglu(norm(x))',
          '# 배치 의존성 제로 · 평균 계산 오버헤드 제로!',
        ],
        challenge: {
          prompt:
            'Staff 60층 LLM 정규화: B = 1, 깊이 = 60에서 LLM OPTIMAL (Batch Indep = YES, Kernel Spd >= 1.3x, STABLE)을 달성하세요!',
          successFeedback: 'LLM 최적 구성! Pre-LN RMSNorm으로 B = 1 일치, 60층 안정성, 1.38배 커널 속도를 확보했습니다.',
          hintFeedback: 'B = 1, 깊이 = 60을 유지하고 RMSNorm (고속 LLM)과 Pre-LN을 선택하세요.',
        },
      },
    },
  },
  'residual-skip-highways': {
    title: '잔차 연결과 스킵 하이웨이',
    summary:
      '일반 스택이 붕괴하는 동안 황금빛 3D 항등 고속도로(I + ∂F/∂x)를 따라 역전파 기울기가 120층을 질주하는 모습을 시각화합니다.',
    params: {
      skipMode: {
        label: '잔차 토폴로지',
        options: { 0: '일반 스택 (스킵 없음)', 1: 'Post-LN 잔차', 2: 'Pre-LN 항등 하이웨이' },
      },
      resScaleOn: {
        label: '분기 스케일 1/√(2L)',
        options: { 0: '끄기 (무스케일 합산)', 1: '켜기 (GPT-2 / DeepNet 스케일)' },
      },
      depth: { label: '네트워크 깊이 (L)' },
    },
    architecture: {
      title: 'Pre-LN 항등 기울기 하이웨이 및 1/√(2L) 분기 스케일링',
      nodes: {
        input: { label: '초기 임베딩 x₀', role: '항등 경로로 직접 기울기 수신' },
        branch: { label: '스케일된 F(x)', role: '출력 투영에 1/√(2L) 스케일 적용' },
        highway: { label: '항등 하이웨이 (+x)', role: '2^L 경로 앙상블의 무저항 간선' },
        backgrad: { label: '역전파 I + ∂F/∂x', role: '120층 통과 후에도 소실 없는 기울기' },
        eval: { label: '120층 심층망', role: '높은 정확도와 1.08배 제한 분산 드리프트' },
      },
    },
    tiers: {
      basic: {
        summary:
          'ResNet 이전에는 60층 일반망이 20층보다 못했습니다. y = x + F(x) 스킵 연결이 신호와 역전파 기울기를 위한 항등 고속도로를 엽니다.',
        codeLines: [
          '# GPT-2 1/sqrt(2*L) 분기 스케일이 적용된 Pre-LN 잔차 블록',
          'class ResidualBlock(nn.Module):',
          '    def __init__(self, d, n_layers):',
          '        super().__init__(); self.norm = nn.RMSNorm(d); self.ff = MLP(d)',
          '        self.ff.out_proj.weight.data *= (2 * n_layers) ** -0.5',
          '    def forward(self, x): return x + self.ff(self.norm(x))',
        ],
        challenge: {
          prompt:
            '잔차 블록 미분 ∂y/∂x = I + ∂F/∂x에서 100층 신경망의 1층까지 기울기가 막힘없이 흐르게 만드는 핵심 항은 무엇인가요?',
          choices: {
            identity: '덧셈 항등행렬 "+ I"가 ∂F/∂x가 작아도 초기 층까지 직접 도달하는 무저항 기울기 고속도로를 형성한다',
            dropout: '잔차 연결은 역전파 시 분기 블록 F(x)의 기울기 계산을 아예 생략한다',
            pooling: '스킵 연결은 맥스 풀링을 사용해 매 층마다 기울기를 2배로 증폭한다',
          },
          successFeedback: '정답! 덧셈 항 "+ I" 덕분에 기울기가 100층 이상을 방해받지 않고 역류할 수 있습니다!',
          hintFeedback: '일반 스택과 Pre-LN 항등 하이웨이를 전환하며 Layer-1 Grad 차이를 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          '60층 일반 스택은 검증 정확도 54.8%(1층 기울기 0.0001)로 추락합니다. 스킵 하이웨이로 기울기와 92% 이상 정확도를 되찾으세요.',
        codeLines: [
          '# 성능 저하가 심한 일반 스택을 잔차 블록으로 교체',
          'for block in self.blocks:',
          '    # 일반: x = block(x)           -> Layer-1 기울기 ~ 0.0001!',
          '    x = x + block(self.norm(x))    # 항등 하이웨이 -> 기울기 ~ 0.96!',
          'return x',
          '# 펼치면 2^L개 경로의 앙상블로 작동!',
        ],
        challenge: {
          prompt:
            '심층 열화 극복: 60층 일반 스택이 54.8%로 무너졌습니다! Layer-1 Grad >= 0.75, Val Acc >= 92%를 달성하세요.',
          successFeedback: '열화 돌파! 스킵 하이웨이가 1층 기울기와 92% 이상의 정확도를 복원했습니다.',
          hintFeedback: '깊이 >= 60을 유지하고 잔차 토폴로지를 Pre-LN 항등 하이웨이로 바꾸세요.',
        },
      },
      advanced: {
        summary:
          '120층에서는 무스케일 잔차도 분산이 6.4배로 팽창합니다. Pre-LN + 1/√(2L) 분기 스케일링으로 분산을 1.08배에 묶어두세요.',
        codeLines: [
          '# Staff 120층 DeepNet / GPT-2 잔차 분기 스케일링',
          'scale = 1.0 / math.sqrt(2.0 * num_layers)  # 1 / sqrt(240) ≈ 0.065',
          'for block in model.blocks:',
          '    block.attn.o_proj.weight.data.mul_(scale)',
          '    block.mlp.down_proj.weight.data.mul_(scale)',
          '# 120층 이상에서도 잔차 분산 드리프트를 ~1.08x로 엄격 제어!',
        ],
        challenge: {
          prompt:
            'Staff 120층 백본: 깊이 120 무스케일 Post-LN을 SUPERHIGHWAY (Layer-1 Grad >= 0.90, Drift <= 1.2x)로 업그레이드하세요!',
          successFeedback: '120층 슈퍼하이웨이 완성! Pre-LN + 1/√(2L)로 0.96 기울기와 1.08배 드리프트를 달성했습니다.',
          hintFeedback: '깊이 = 120을 유지하고 Pre-LN 항등 하이웨이와 분기 스케일 1/√(2L) 켜기를 선택하세요.',
        },
      },
    },
  },
  'convolutions-receptive-fields': {
    title: '합성곱과 수용 영역 피라미드',
    summary:
      '적층·팽창 커널로 3D 수용 영역 피라미드가 커지는 원리와 Depthwise Separable Conv가 파라미터를 ~8배 줄이는 과정을 탐구합니다.',
    params: {
      convType: {
        label: '레이어 아키텍처',
        options: { 0: '밀집 MLP (가중치 공유 없음)', 1: '표준 2D 합성곱', 2: 'Depthwise Separable 합성곱' },
      },
      kernelSize: { label: '커널 크기 (k)' },
      numLayers: { label: '적층 수 (L)' },
      dilation: { label: '팽창률 Dilation (d)' },
    },
    architecture: {
      title: '팽창 Depthwise Separable 합성곱 및 수용 영역 피라미드',
      nodes: {
        kernel: { label: '공유 커널', role: '평행이동 등변성을 갖춘 국소 공간 필터' },
        factor: { label: 'DW k×k + PW 1×1', role: '공간 필터링과 채널 혼합 분리 (~8배 절감)' },
        rf: { label: '팽창 수용 영역', role: '정확히 1 + L·(k−1)·d 공식으로 확장' },
        pyramid: { label: '다중 스케일 맵', role: '에지 → 텍스처 → 전역 객체 추상화' },
        eval: { label: '에지 비전 관문', role: '초경량 예산으로 넓은 문맥 확보' },
      },
    },
    tiers: {
      basic: {
        summary:
          '합성곱은 가중치 공유로 평행이동 등변성을 얻습니다. 3×3 적층과 팽창으로 수용 영역을 넓히고 Depthwise Separable로 ~8배 경량화합니다.',
        codeLines: [
          '# MobileNet / ConvNeXt 스타일 팽창 Depthwise Separable 합성곱',
          'dw = nn.Conv2d(256, 256, kernel_size=3, padding=2, dilation=2, groups=256)',
          'pw = nn.Conv2d(256, 256, kernel_size=1)  # 1x1 채널 혼합',
          'block = nn.Sequential(dw, nn.GELU(), pw)',
          '# 표준 3x3 대비 약 8.6배 적은 파라미터로 RF = 1 + L*(k-1)*d 달성!',
          'out = block(img_feat)',
        ],
        challenge: {
          prompt:
            'Depthwise Separable 합성곱(Depthwise 3×3 + Pointwise 1×1)이 표준 3×3(256→256)보다 파라미터와 연산을 약 8–9배 줄이는 이유는?',
          choices: {
            factor: '공간 필터링(k²·C)과 채널 혼합(C_in·C_out)을 분리해 k²·C²를 k²·C + C²로 인수분해하기 때문이다',
            drop: '합성곱을 수행하기 전에 입력 이미지 픽셀의 85%를 영구 삭제하기 때문이다',
            stride: 'Depthwise 합성곱은 구조상 3×3 커널을 사용할 수 없기 때문이다',
          },
          successFeedback: '정답! 공간과 채널 필터를 분리함으로써 거의 k² 배(약 8.6배)의 비용을 절감합니다!',
          hintFeedback: '표준 2D 합성곱과 Depthwise Separable 합성곱을 오가며 Efficiency 지표를 확인하세요!',
        },
      },
      intermediate: {
        summary:
          '이미지에 밀집 MLP를 쓰면 평행이동 등변성도 없이 58M 파라미터가 폭발합니다. 가중치 공유 2D 합성곱 + 팽창으로 2.5M 이하로 줄이세요.',
        codeLines: [
          '# 비대한 밀집 MLP를 가중치 공유 3x3 합성곱으로 교체',
          'backbone = nn.Sequential(',
          '    *[nn.Conv2d(256, 256, kernel_size=3, padding=1) for _ in range(4)]',
          ')  # 58.5M MLP를 2.36M으로 줄이면서 평행이동 등변성 확보!',
          'feat = backbone(x)',
          '# 유효 수용 영역 = 9x9 (dilation=2 적용 시 17x17)',
        ],
        challenge: {
          prompt:
            '파라미터 폭주 차단: 밀집 MLP가 등변성 없이 58.5M 소비! Equivariant = YES, RF >= 17×17, Params <= 2.5M을 달성하세요.',
          successFeedback: '탄탄한 비전 백본 완성! 가중치 공유와 팽창으로 2.5M 미만에서 넓은 수용 영역을 얻었습니다.',
          hintFeedback: '표준 또는 Depthwise Separable 합성곱을 고르고 적층 수 >= 4, 팽창률 >= 2로 맞추세요.',
        },
      },
      advanced: {
        summary:
          '에지 비전에서는 0.5M 이하의 파라미터로 넓은 수용 영역(RF >= 25×25)이 필요합니다. Depthwise Separable + 팽창률 d >= 3을 조합하세요.',
        codeLines: [
          '# 에지 비전 백본: 팽창 Depthwise Separable (< 0.5M Params)',
          'def dw_sep(c, k=3, d=3):',
          '    return nn.Sequential(nn.Conv2d(c, c, k, padding=d, dilation=d, groups=c),',
          '                         nn.Conv2d(c, c, 1), nn.GELU())',
          'net = nn.Sequential(*[dw_sep(256, k=3, d=3) for _ in range(4)])',
          '# 단 0.27M 파라미터(8.6배 절감)로 25x25 수용 영역 달성!',
        ],
        challenge: {
          prompt:
            'Staff 에지 예산: 무거운 6.55M 5×5 합성곱을 EDGE OPTIMAL (RF >= 25×25, Params <= 0.5M, Efficiency >= 8x)로 최적화하세요!',
          successFeedback: '완벽한 에지 설계! 팽창 Depthwise Separable로 0.5M 미만에서 >= 25×25 수용 영역을 달성했습니다.',
          hintFeedback: 'Depthwise Separable 합성곱, 커널 k = 3, 적층 수 4–6, 팽창률 d >= 3을 설정하세요.',
        },
      },
    },
  },
  'recurrent-ssm-sequences': {
    title: 'RNN, LSTM과 상태 공간 모델 (SSM)',
    summary:
      '직렬 3D RNN/LSTM 체인과 내용 기반 게이팅·O(1) 추론 상태를 갖춘 선택적 SSM(Mamba)의 병렬 프리픽스 스캔 트리를 대조합니다.',
    params: {
      seqArch: {
        label: '시퀀스 아키텍처',
        options: { 0: '바닐라 RNN (기울기 소실)', 1: 'LSTM / GRU (직렬 O(T))', 2: '선택적 SSM / Mamba' },
      },
      selectiveGate: {
        label: 'SSM 선택 게이팅',
        options: { 0: '정적 LTI (S4)', 1: '선택적 Δ(x), B(x), C(x)' },
      },
      seqLen: { label: '시퀀스 길이 (T)' },
    },
    architecture: {
      title: '선택적 상태 공간 모델 (Mamba): 병렬 스캔과 O(1) 추론 상태',
      nodes: {
        seq: { label: '장문 토큰 스트림', role: '8K+ 구간 속 희소 핵심 토큰 추적' },
        gate: { label: '선택적 Δ(x), B, C', role: '입력 내용에 따라 기억 기록·망각 제어' },
        scan: { label: '병렬 스캔 트리', role: '결합 법칙으로 O(log T) GPU 병렬 학습' },
        infer: { label: 'O(1) 고정 상태 hₜ', role: 'KV 캐시 팽창 없는 상수 메모리 디코딩' },
        eval: { label: '장문맥 엔진', role: '고속 병렬 학습과 선형 O(T) 확장성' },
      },
    },
    tiers: {
      basic: {
        summary:
          '바닐라 RNN은 금세 잊고 직렬 학습에 묶입니다. LSTM도 직렬 O(T)입니다. 선택적 SSM(Mamba)은 병렬 스캔 학습과 O(1) 추론을 동시에 이룹니다.',
        codeLines: [
          '# 선택적 SSM 점화식: h_t = A_bar(x_t)*h_{t-1} + B_bar(x_t)*x_t',
          'delta = F.softplus(proj_dt(x))   # 입력 내용 의존적 타임스텝!',
          'A_bar = torch.exp(delta * A)     # 선택적 상태 감쇠',
          'B_bar = delta * proj_B(x)        # 상태 h에 선택적 쓰기',
          'h = parallel_associative_scan(A_bar, B_bar * x)  # O(log T) 병렬 스캔!',
          'y = (h * proj_C(x)).sum(-1)      # 추론 시 O(1) 상수 메모리!',
        ],
        challenge: {
          prompt:
            '선택적 SSM(Mamba)이 4,096 토큰 병렬 학습과 O(1) 상수 메모리 추론을 모두 가능케 한 핵심 돌파구는 무엇인가요?',
          choices: {
            assoc: 'hₜ = Āₜhₜ₋₁ + B̄ₜxₜ가 hₜ₋₁에 대해 선형이라 결합 법칙이 성립하므로, 학습은 O(log T) 병렬 스캔·추론은 O(1) 갱신이 가능하다',
            drop_h: 'SSM은 학습 도중 은닉 상태 벡터를 완전히 삭제하고 독립 계산하기 때문이다',
            kv: 'SSM은 추론 시 O(T²) 크기의 전체 어텐션 행렬을 메모리에 저장하기 때문이다',
          },
          successFeedback: '정답! 결합적 선형 점화식이 GPU 병렬 학습과 O(1) 추론을 완벽히 결합했습니다!',
          hintFeedback: 'LSTM에서 선택적 SSM / Mamba로 전환해 Train Scan이 PARALLEL로 바뀌는 걸 확인하세요!',
        },
      },
      intermediate: {
        summary:
          '2,048 토큰에서 바닐라 RNN은 회상률이 ~8%로 추락하고 직렬 병목에 갇힙니다. 선택적 SSM으로 병렬 학습과 90%+ 회상을 여세요.',
        codeLines: [
          '# 직렬 바닐라 RNN을 하드웨어 최적화 선택적 SSM으로 교체',
          'from mamba_ssm import Mamba',
          'layer = Mamba(d_model=512, d_state=16, d_conv=4, expand=2).cuda()',
          'y = layer(x_2048)  # 퓨즈드 GPU 병렬 스캔 + O(1) 고정 상태!',
          '# 직렬 O(T) BPTT 병목을 근본적으로 해소',
          'assert y.shape == x_2048.shape',
        ],
        challenge: {
          prompt:
            '직렬 BPTT 장벽 돌파: T = 2048에서 바닐라 RNN이 무너졌습니다! Train Scan = PARALLEL, Long Recall >= 90%를 달성하세요.',
          successFeedback: '병렬 스캔 개방! 선택적 SSM이 94% 장거리 회상률을 달성했습니다.',
          hintFeedback: '시퀀스 길이 >= 2048을 유지하고 선택적 SSM / Mamba와 선택 게이팅 켜기를 고르세요.',
        },
      },
      advanced: {
        summary:
          '8,192 토큰 스트림에서 정적 LTI SSM(S4)은 잡음 필터링에 실패하고 LSTM은 직렬 정체에 빠집니다. 선택적 SSM + Δ(x), B(x), C(x)를 조합하세요.',
        codeLines: [
          '# Staff 8K 스트리밍: 선택적 Mamba + 하이브리드 어텐션',
          'for step_block in hybrid_mamba_transformer_stack:',
          '    # Mamba (O(1) 상태) 6층 대 어텐션 1층 하이브리드 비율!',
          '    x = step_block(x)  # 8K 병렬 스캔 + 94% 연상 회상률',
          '# 장문맥 추론 KV 캐시 VRAM 약 6배 절감!',
          'print("8K Streaming Decode: O(1) state per Mamba layer")',
        ],
        challenge: {
          prompt:
            'Staff 8K 벤치마크: T = 8192에서 상태를 MAMBA OPTIMAL (PARALLEL >= 40x, Long Recall >= 92%)로 맞추세요!',
          successFeedback: 'Mamba 최적 8K 엔진 완성! 병렬 스캔 + 선택 게이팅으로 48배속과 94% 회상을 기록했습니다.',
          hintFeedback: '시퀀스 길이 = 8192를 유지하고 선택적 SSM / Mamba와 선택적 Δ(x), B(x), C(x)를 모두 선택하세요.',
        },
      },
    },
  },
};
