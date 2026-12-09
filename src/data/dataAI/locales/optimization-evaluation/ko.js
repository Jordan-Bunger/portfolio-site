export default {
  'gradient-descent-schedules': {
    title: '경사하강법 및 학습률 스케줄',
    summary:
      'η < 2/L 안정 한계 주변에서 3D 손실 그릇을 하강(또는 발산)하는 궤적을 관찰하고 선형 워밍업과 코사인 어닐링으로 최솟점에 안착시킵니다.',
    params: {
      scheduleType: {
        label: 'LR 스케줄러',
        options: { 0: '고정 학습률', 1: '단계 감쇠 (Step)', 2: '코사인 어닐링 (Cosine)' },
      },
      warmupOn: {
        label: '선형 워밍업',
        options: { 0: '꺼짐 (즉시 피크)', 1: '켜짐 (부드러운 상승)' },
      },
      lr: { label: '피크 학습률 η' },
      sharpInit: {
        label: '초기 곡률',
        options: { 0: '완만한 시작 (L = 4.8)', 1: '가파른 트랜스포머 시작' },
      },
    },
    architecture: {
      title: '선형 워밍업 + 코사인 어닐링 경사하강 최적화 루프',
      nodes: {
        warmup: { label: '선형 워밍업', role: '초기 가파른 기울기 폭발 방지' },
        step: { label: '안정 한계 2/L', role: '보폭 η를 수렴 반경 이내로 유지' },
        scheduler: { label: '코사인 스케줄러', role: 'η를 η_min으로 부드럽게 감쇠' },
        basin: { label: '계곡 바닥 수렴', role: '최솟점 부근 SGD 진동 안정화' },
        eval: { label: '최종 손실 게이트', role: '안정적 저손실 수렴 여부 검증' },
      },
    },
    tiers: {
      basic: {
        summary:
          '경사하강법은 η < 2/L일 때만 수렴합니다. 선형 워밍업과 코사인 어닐링을 결합하면 초반엔 빠르게 내려가고 후반엔 정밀하게 안착합니다.',
        codeLines: [
          '# PyTorch 선형 워밍업 + 코사인 어닐링 LR 스케줄',
          'warmup = LinearLR(opt, start_factor=0.1, total_iters=warmup_steps)',
          'cosine = CosineAnnealingLR(opt, T_max=total_steps - warmup_steps, eta_min=1e-5)',
          'sched = SequentialLR(opt, [warmup, cosine], milestones=[warmup_steps])',
          'for batch in loader:',
          '    loss.backward(); opt.step(); sched.step(); opt.zero_grad()',
        ],
        challenge: {
          prompt:
            '곡률 L인 이차 손실 그릇에서 고정 학습률 η를 엄밀히 2 / L보다 크게 설정하면 어떤 일이 발생하나요?',
          choices: {
            diverge: '매 스텝 반대편 벽을 더 높이 넘어가며 진폭이 지수적으로 커져 결국 NaN으로 발산한다',
            faster: '경사하강법이 단 한 스텝 만에 전역 최솟점으로 바로 점프한다',
            freeze: '기울기가 즉시 0이 되어 가중치가 전혀 움직이지 않는다',
          },
          successFeedback: '정답입니다! η > 2/L에서는 수축 계수 |1 − ηL| > 1이 되어 오차가 매 스텝 기하급수적으로 커집니다.',
          hintFeedback: '피크 학습률 η를 0.44 이상으로 올려 Stability가 DIVERGED! (NaN)로 바뀌는지 확인하세요.',
        },
      },
      intermediate: {
        summary:
          '고정 학습률 0.64는 2/L을 넘어 NaN으로 폭발합니다. η를 안정 구간(0.12~0.24)으로 낮추고 코사인 어닐링으로 수렴시키세요.',
        codeLines: [
          '# 불안정한 고정 LR을 안전한 피크 + 코사인 어닐링으로 교체',
          'opt = torch.optim.SGD(model.parameters(), lr=0.16)',
          'sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=100)',
          'for step in range(100):',
          '    opt.zero_grad(); loss = criterion(model(x), y)',
          '    loss.backward(); opt.step(); sched.step()',
        ],
        challenge: {
          prompt:
            'NaN 폭발 중단: 고정 η = 0.64가 2/L을 돌파했습니다! STABLE 및 Final Loss <= 0.11을 달성하세요.',
          successFeedback: '부드럽게 수렴했습니다! 2/L 이내 유지와 감쇠로 Final Loss가 0.11 아래로 내려갔습니다.',
          hintFeedback: '피크 학습률 η를 0.12~0.24로 내리고 코사인 어닐링을 선택하세요.',
        },
      },
      advanced: {
        summary:
          '트랜스포머는 초기 곡률이 매우 가팔라 바로 피크 LR을 쓰면 발산합니다. 선형 워밍업 + 코사인 어닐링으로 최저 손실에 도달하세요.',
        codeLines: [
          '# 트랜스포머 표준: 5% 선형 워밍업 -> 피크 0.1x 코사인 감쇠',
          'def lr_lambda(step):',
          '    if step < warmup_steps: return (step + 1) / warmup_steps',
          '    prog = (step - warmup_steps) / max(1, total_steps - warmup_steps)',
          '    return 0.1 + 0.45 * (1.0 + math.cos(math.pi * prog))',
          'sched = torch.optim.lr_scheduler.LambdaLR(opt, lr_lambda)',
        ],
        challenge: {
          prompt:
            '스태프 트랜스포머 스케줄: 가파른 시작 조건에서 COSINE OPTIMAL(Final Loss <= 0.085, STABLE, Warmup ON)을 달성하세요!',
          successFeedback: '교과서적 LLM 스케줄! 선형 워밍업 + 코사인 어닐링이 가파른 초반을 안정 통과했습니다.',
          hintFeedback: '가파른 트랜스포머 시작을 유지하고 선형 워밍업 ON, 코사인 어닐링, η ≈ 0.16~0.20으로 설정하세요.',
        },
      },
    },
  },
  'momentum-rmsprop-adam': {
    title: '모멘텀, RMSProp 및 AdamW',
    summary:
      '3D 100:1 이방성 협곡에서 SGD·모멘텀·결합 Adam·분리 AdamW를 겨루어 √v̂ₜ 적응 스케일링과 분리 가중치 감쇠의 위력을 봅니다.',
    params: {
      optimizer: {
        label: '옵티마이저',
        options: { 0: '기본 SGD', 1: 'SGD + 모멘텀', 2: 'Adam (결합 L2)', 3: 'AdamW (분리 WD)' },
      },
      beta1: { label: '모멘텀 β₁' },
      weightDecay: { label: '가중치 감쇠 λ' },
      ravineOn: {
        label: '곡률 지형',
        options: { 0: '등방성 그릇 (1:1)', 1: '이방성 협곡 (100:1)' },
      },
    },
    architecture: {
      title: 'AdamW 적응 1차/2차 모멘트 및 분리 가중치 감쇠 루프',
      nodes: {
        grad: { label: '미니배치 기울기 gₜ', role: '축별 곡률이 다른 파라미터 기울기 계산' },
        mom: { label: '1차 모멘트 m̂ₜ', role: 'EMA β₁로 협곡 지그재그 진동 상쇄' },
        adapt: { label: '2차 모멘트 √v̂ₜ', role: '파라미터별 가파른/완만한 축 정규화' },
        decay: { label: '분리 감쇠 λθ', role: '√v̂ₜ 바깥에서 균일한 가중치 감쇠 적용' },
        eval: { label: '일반화 게이트', role: '빠른 수렴과 좁은 검증 격차 확보' },
      },
    },
    tiers: {
      basic: {
        summary:
          '모멘텀은 EMA(mₜ)로 지그재그를 상쇄하고 Adam은 √vₜ로 축별 곡률을 정규화하며, AdamW는 가중치 감쇠를 분리해 일반화를 끌어올립니다.',
        codeLines: [
          '# 딥러닝 / LLM 표준 옵티마이저: PyTorch AdamW',
          'opt = torch.optim.AdamW(',
          '    model.parameters(), lr=3e-4,',
          '    betas=(0.9, 0.95), eps=1e-8,',
          '    weight_decay=0.04,  # 적응 √v̂에서 완전 분리!',
          ')',
        ],
        challenge: {
          prompt:
            '손실에 L2 항을 더하는 기존 Adam보다 가중치 감쇠를 분리한 AdamW가 일반화에서 뚜렷이 우수한 이유는?',
          choices: {
            decouple: '기존 Adam에서는 λw가 적응 분모 √v̂ₜ로 나뉘어 큰 기울기 가중치의 규제가 약해지지만 AdamW는 직접 균등 감쇠하기 때문',
            nomom: 'AdamW가 1차 모멘텀 β₁을 완전히 제거하기 때문',
            exact: 'AdamW가 매 스텝 정확한 헤시안 역행렬을 계산하기 때문',
          },
          successFeedback: '정답입니다! 분리된 가중치 감쇠는 기울기 크기와 무관하게 모든 파라미터를 고르게 규제합니다.',
          hintFeedback: 'Adam (결합 L2)과 AdamW (분리 WD)를 오가며 Gen Gap을 비교해 보세요.',
        },
      },
      intermediate: {
        summary:
          '100:1 협곡에서 기본 SGD는 460스텝 동안 벽을 치며 진동합니다. 모멘텀이나 √v̂ₜ 스케일링으로 85스텝 이내에 돌파하세요.',
        codeLines: [
          '# 모멘텀 또는 AdamW로 100:1 이방성 협곡 탈출',
          'opt = torch.optim.SGD(model.parameters(), lr=0.05, momentum=0.90, weight_decay=0.04)',
          '# 또는 AdamW 기반 축별 적응 스케일링:',
          'opt_adamw = torch.optim.AdamW(model.parameters(), lr=3e-4, betas=(0.9, 0.999), weight_decay=0.04)',
          'loss.backward(); opt_adamw.step(); opt_adamw.zero_grad()',
          '# 수렴 스텝이 460 (SGD) -> ~44 (AdamW)로 급감!',
        ],
        challenge: {
          prompt:
            '협곡 지그재그 격파: SGD가 460스텝이나 걸립니다! Steps <= 85 및 Val Loss <= 0.14를 달성하세요.',
          successFeedback: '지그재그 해소! 모멘텀 / 적응 스케일링이 계곡 바닥을 곧장 내려갔습니다.',
          hintFeedback: '100:1 협곡을 유지하고 SGD + 모멘텀 또는 AdamW로 전환해 β₁ >= 0.85로 올리세요.',
        },
      },
      advanced: {
        summary:
          '결합 Adam은 빠르지만 일반화 격차 0.056을 남깁니다. AdamW + β₁ >= 0.85 + 분리 λ ∈ [0.02, 0.08]로 최고의 일반화를 달성하세요.',
        codeLines: [
          '# 스태프 LLM 레시피: 가중치 감쇠 파라미터 그룹을 분리한 AdamW',
          'decay_params = [p for n, p in model.named_parameters() if p.ndim >= 2]',
          'nodecay_params = [p for n, p in model.named_parameters() if p.ndim < 2]',
          'opt = torch.optim.AdamW([',
          '    {"params": decay_params, "weight_decay": 0.04},',
          '    {"params": nodecay_params, "weight_decay": 0.0}], lr=3e-4, betas=(0.9, 0.95))',
        ],
        challenge: {
          prompt:
            '스태프 AdamW 마스터리: 100:1 협곡의 결합 Adam을 교정해 ADAMW OPTIMAL(Steps <= 55, Gen Gap <= 0.025)을 달성하세요!',
          successFeedback: '최적 AdamW 완성! ~44스텝 수렴과 0.018 일반화 격차를 동시에 이뤄냈습니다.',
          hintFeedback: '100:1 협곡을 유지하고 AdamW(분리 WD), β₁ >= 0.85, 가중치 감쇠 λ = 0.04를 설정하세요.',
        },
      },
    },
  },
  'loss-landscapes-conditioning': {
    title: '손실 지형 및 조건화',
    summary:
      '헤시안 절벽·안장점·날카로운 vs 평탄한 최솟값이 공존하는 3D 비볼록 지형을 기울기 클리핑과 LayerNorm으로 안전하게 항해합니다.',
    params: {
      gradClipOn: {
        label: '기울기 클리핑',
        options: { 0: '꺼짐 (절벽 폭발!)', 1: 'clip_grad_norm_(1.0)' },
      },
      precondOn: {
        label: '정규화 / 전처리',
        options: { 0: '미정규화 (κ = 2400)', 1: 'LayerNorm / 잔차 (κ = 14)' },
      },
      batchSize: { label: '미니배치 크기' },
      steepCliff: {
        label: '손실 절벽 위험',
        options: { 0: '완만한 지형', 1: '가파른 비볼록 절벽' },
      },
    },
    architecture: {
      title: '조건화된 손실 지형, 글로벌 노름 클리핑 및 평탄 최솟값 탐색',
      nodes: {
        hessian: { label: '헤시안 스펙트럼', role: '정규화로 κ = λ_max / λ_min 대폭 완화' },
        saddle: { label: '확률적 미니배치', role: '노이즈로 안장점과 좁은 함정 탈출' },
        clip: { label: '글로벌 노름 클립', role: '가파른 절벽에서도 ‖g‖ <= 1.0 제한' },
        basin: { label: '평탄 최솟값 분지', role: '낮은 곡률로 테스트 분포 이동 방어' },
        eval: { label: '테스트 일반화', role: '분포 변화 속에서도 낮은 테스트 손실' },
      },
    },
    tiers: {
      basic: {
        summary:
          '심층 손실 지형에는 안장점·절벽·폭이 다른 골짜기가 흩어져 있습니다. 기울기 클리핑은 폭발을 막고 확률적 노이즈는 평탄한 분지를 찾습니다.',
        codeLines: [
          '# 딥러닝 학습 안정화 표준: 글로벌 기울기 노름 클리핑',
          'loss = criterion(model(x), y)',
          'loss.backward()',
          'grad_norm = torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)',
          'optimizer.step()  # 가파른 비볼록 절벽에서도 안전!',
          'optimizer.zero_grad(set_to_none=True)',
        ],
        challenge: {
          prompt:
            '학습 손실 깊이가 같을 때 "좁고 날카로운 최솟값"보다 "넓고 평탄한 최솟값"이 테스트 일반화에 훨씬 유리한 이유는?',
          choices: {
            shift: '학습과 테스트 손실 지형이 조금만 어긋나도 날카로운 협곡은 손실이 폭등하지만 평탄한 분지는 거의 변하지 않기 때문',
            lower: '날카로운 최솟값은 항상 학습 손실 자체가 더 높기 때문',
            memory: '평탄한 최솟값은 추론 시 GPU VRAM을 절반만 쓰기 때문',
          },
          successFeedback: '정답입니다! 평탄함은 학습→테스트 분포 이동을 견디는 기하학적 강건성입니다.',
          hintFeedback: '미니배치 64(FLAT MINIMUM)와 512(SHARP TRAP)의 Test Loss를 비교하세요.',
        },
      },
      intermediate: {
        summary:
          'clip_grad_norm_(1.0) 없이 절벽을 만나면 ‖g‖이 28을 넘어 가중치가 NaN으로 튕겨 나갑니다. 글로벌 노름 클리핑을 켜세요.',
        codeLines: [
          '# ‖g‖ > max_norm일 때 방향을 유지하며 전체 기울기 벡터 축소',
          'total_norm = torch.nn.utils.clip_grad_norm_(',
          '    model.parameters(), max_norm=1.0, norm_type=2.0',
          ')',
          'if total_norm > 5.0: log_warning("절벽 스파이크 클리핑!", total_norm)',
          'optimizer.step()',
        ],
        challenge: {
          prompt:
            '손실 절벽 생존: 클리핑 없는 기울기가 28.0으로 폭발했습니다! ‖g‖ <= 1.0 및 Test Loss <= 0.12를 달성하세요.',
          successFeedback: '절벽을 길들였습니다! 글로벌 클리핑이 방향을 지키면서 NaN 폭발을 막았습니다.',
          hintFeedback: '가파른 비볼록 절벽을 유지하고 clip_grad_norm_(1.0)을 활성화하세요.',
        },
      },
      advanced: {
        summary:
          '완벽한 기하학적 안정성은 LayerNorm(κ=14) + 글로벌 클리핑(‖g‖<=1.0) + 확률적 미니배치(<=128)의 결합으로 완성됩니다.',
        codeLines: [
          '# 풀 기하 안정화 스택: Norm + Clip + 평탄 분지 미니배치',
          'model = PreNormResidualNet(d_model=512)  # 헤시안 κ -> 14 완화',
          'loader = DataLoader(ds, batch_size=64, shuffle=True)  # 평탄 탐색 노이즈',
          'for x, y in loader:',
          '    loss = loss_fn(model(x), y); loss.backward()',
          '    clip_grad_norm_(model.parameters(), 1.0); opt.step(); opt.zero_grad()',
        ],
        challenge: {
          prompt:
            '스태프 지형 마스터리: 절벽 하에서 κ=2400·Sharp Trap·폭발을 넘어 FLAT & STABLE(FLAT MINIMUM, Test Loss <= 0.12)을 달성하세요!',
          successFeedback: '탁월한 항해! 전처리 + 클리핑 + 확률적 배치가 평탄 최솟값에 안착했습니다.',
          hintFeedback: '절벽 ON을 유지하고 클리핑·LayerNorm을 켠 뒤 미니배치를 128 이하로 내리세요.',
        },
      },
    },
  },
  'roc-pr-threshold-tradeoffs': {
    title: 'ROC / PR 곡선 및 임계값 최적화',
    summary:
      '1% 희귀 사기 불균형에서 3D ROC 대 PR 곡선을 나란히 비교해 ROC 착시를 드러내고 비대칭 비용 행렬로 최적 τ를 찾습니다.',
    params: {
      classWeightOn: {
        label: '소수 클래스 목적함수',
        options: { 0: '비가중 손실 (PR 취약)', 1: '비용 가중 / PR 최적화' },
      },
      threshold: { label: '결정 임계값 τ' },
      posRatePct: { label: '양성 기준 비율 %' },
      fnCostMult: { label: '미탐 사기 비용 (×FP)' },
    },
    architecture: {
      title: '불균형 순위 평가 (PR-AUC) 및 비용 민감 동작점 엔진',
      nodes: {
        prior: { label: '1% 희귀 클래스', role: '99:1 음성 편향이 FPR 분모를 지배' },
        curves: { label: 'ROC vs PR 곡선', role: 'PR-AUC는 진음성을 제외해 정직 평가' },
        thresh: { label: '임계값 슬라이더 τ', role: '정밀도와 재현율 동작점 선택' },
        cost: { label: '비용 행렬 엔진', role: 'FP·c_FP + FN·c_FN 기대 손실 최소화' },
        eval: { label: '비즈니스 결정', role: '총비용 최소 경보 정책 배포' },
      },
    },
    tiers: {
      basic: {
        summary:
          '1% 희귀 사기에서는 99% 진음성이 오탐을 가려 ROC-AUC가 과장됩니다. 반드시 PR-AUC와 비즈니스 비용 행렬로 τ를 정하세요.',
        codeLines: [
          '# 희귀 이벤트 분류기를 PR-AUC + 명시적 비용 행렬로 평가',
          'from sklearn.metrics import average_precision_score, precision_recall_curve',
          'pr_auc = average_precision_score(y_val, probs)',
          'prec, rec, thresh = precision_recall_curve(y_val, probs)',
          'best_tau = min(thresh, key=lambda t: expected_cost(y_val, probs >= t, fn_mult=10))',
          'print(f"PR-AUC={pr_auc:.2f}, 비용최적 tau={best_tau:.2f}")',
        ],
        challenge: {
          prompt:
            '1% 사기 데이터에서 ROC-AUC = 0.93인데 실제 사기 1건당 오탐 경보가 9건 울립니다. ROC-AUC가 높게 보인 이유는?',
          choices: {
            tn_dom: '99%가 음성이므로 FPR이 1%만 되어도 오탐이 폭주하지만 ROC는 둔감한 반면 PR 곡선은 진음성을 제외해 정밀도 급락을 노출하기 때문',
            bug: '양성 비율이 5% 미만이면 ROC-AUC를 수학적으로 계산할 수 없기 때문',
            thresh: 'ROC-AUC는 고정 임계값 0.50의 정확도만 측정하기 때문',
          },
          successFeedback: '정답입니다! 희귀 양성 문제에서는 PR-AUC가 ROC-AUC의 착시를 정확히 바로잡습니다.',
          hintFeedback: '1% 비율·비가중 상태에서 ROC / PR을 보면 ROC = 0.93, PR = 0.46입니다!',
        },
      },
      intermediate: {
        summary:
          '높은 임계값(τ = 0.80)은 희귀 사기 대부분을 놓쳐 큰 손실을 부릅니다. 비용 가중 학습과 낮은 τ로 재현율과 손실을 동시에 잡으세요.',
        codeLines: [
          '# 비용 가중 모델 학습 및 기대 손실 최소 임계값 탐색',
          'clf = LogisticRegression(class_weight={0: 1, 1: 10}).fit(X_tr, y_tr)',
          'probs = clf.predict_proba(X_val)[:, 1]',
          'costs = [fp_cost(probs >= t) + 10 * fn_cost(probs >= t) for t in grid]',
          'tau_opt = grid[int(np.argmin(costs))]',
          'print("최적 운영 임계값:", tau_opt)',
        ],
        challenge: {
          prompt:
            '미탐 손실 차단: 1% 비율·10배 FN 비용에서 τ = 0.80은 사기를 거의 놓칩니다! PR-AUC >= 0.78, Recall >= 85%, Biz Cost <= $42k를 달성하세요.',
          successFeedback: '최적 동작점 확보! 비용 가중 학습 + τ 하향으로 손실을 크게 줄이고 재현율 85%를 넘겼습니다.',
          hintFeedback: '1%·10배 비용을 유지하고 비용 가중 ON, 임계값 τ를 0.25~0.40으로 낮추세요.',
        },
      },
      advanced: {
        summary:
          '미탐 사기 비용이 검토 비용의 18배라면 베이즈 최적 임계값은 더 낮아집니다. 높은 PR-AUC와 낮은 τ로 88%+ 재현율을 지키세요.',
        codeLines: [
          '# 베이즈 최적 결정 규칙: P(fraud|x) >= c_FP / (c_FP + c_FN)이면 경보',
          'c_fp, c_fn = 15.0, 15.0 * 18.0',
          'bayes_tau = c_fp / (c_fp + c_fn)  # 0.50보다 훨씬 낮게 이동!',
          'flags = (calibrated_probs >= bayes_tau).astype(int)',
          'print("Recall:", recall_score(y_val, flags), "PR-AUC:", average_precision_score(y_val, calibrated_probs))',
          '# 확률 보정과 결합하면 베이즈 τ가 정확히 동작합니다!',
        ],
        challenge: {
          prompt:
            '스태프 사기 동작점: 1%·18배 이상 FN 비용에서 COST OPTIMAL(PR-AUC >= 0.78, Recall >= 88%, Biz Cost <= $42k)을 달성하세요!',
          successFeedback: '베이즈 최적 사기 방어 정책! 높은 PR-AUC + 비용 임계값으로 최소 손실에 88%+ 사기를 포착했습니다.',
          hintFeedback: '1%·18배 이상을 유지하고 비용 가중 ON, τ를 0.20~0.35로 맞추세요.',
        },
      },
    },
  },
  'calibration-brier-ece': {
    title: '확률 보정 및 ECE / 브라이어 점수',
    summary:
      '3D 신뢰도 다이어그램을 45° 완전 보정 대각선에 맞추고 ECE·브라이어 점수를 낮추며 온도 스케일링과 아이소토닉 회귀를 비교합니다.',
    params: {
      calMethod: {
        label: '보정 기법',
        options: { 0: '미보정 (원본 Softmax)', 1: '온도 스케일링 (z/T)', 2: '아이소토닉 회귀' },
      },
      temperatureT: { label: '온도 파라미터 T' },
      calibSamples: { label: '보정 홀드아웃 N' },
      overconfident: {
        label: '모델 과신도',
        options: { 0: '잘 보정됨', 1: '과신하는 심층 신경망' },
      },
    },
    architecture: {
      title: '사후 온도 스케일링, 신뢰도 다이어그램 및 브라이어 보정',
      nodes: {
        logits: { label: '원본 심층 로짓', role: '과신하는 미보정 소프트맥스 점수' },
        bins: { label: '신뢰도 구간 집계', role: '예측 확신도 대 실제 적중률 비교' },
        calibrator: { label: '온도 스케일러 (z/T)', role: '단일 스칼라 T로 Top-1 순위 100% 유지' },
        brier: { label: 'ECE & 브라이어 계측', role: '적정 점수 규칙 기반 보정 검증' },
        eval: { label: '보정된 확률', role: '위험 판단과 베이즈 τ에 신뢰할 확률' },
      },
    },
    tiers: {
      basic: {
        summary:
          '확률 80%로 예측했을 때 실제로 80% 맞혀야 보정된 모델입니다. 과신하는 신경망은 사후 온도 스케일링 σ(z/T)로 깔끔히 교정합니다.',
        codeLines: [
          '# 검증 NLL에서 단일 스칼라 온도 T 최적화 (PyTorch)',
          'T = torch.nn.Parameter(torch.ones(1) * 1.5)',
          'opt = torch.optim.LBFGS([T], lr=0.05, max_iter=50)',
          'def closure(): opt.zero_grad(); loss = F.cross_entropy(logits / T, y); loss.backward(); return loss',
          'opt.step(closure)',
          'cal_probs = torch.softmax(test_logits / T.detach(), dim=-1)  # Argmax 불변!',
        ],
        challenge: {
          prompt:
            '심층 신경망과 LLM에서 온도 스케일링(logits / T)이 표준 보정 기법으로 꼽히는 고유한 수학적 장점은?',
          choices: {
            rank: '모든 로짓을 양의 스칼라 T로 나누는 연산은 단조 변환이라 과신 확률을 완화하면서도 Top-1 argmax 예측을 100% 보존하기 때문',
            retrain: '온도 스케일링이 신경망의 모든 가중치를 처음부터 재학습하기 때문',
            binary: '온도 스케일링이 의사결정나무에서만 동작하기 때문',
          },
          successFeedback: '정답입니다! 스칼라 1개(T)만 학습해 과적합에 강하고 Top-1 정확도를 절대 해치지 않습니다.',
          hintFeedback: '보정 기법을 온도 스케일링으로 전환해 Top-1 Kept = 100%를 확인하세요.',
        },
      },
      intermediate: {
        summary:
          '과신 신경망은 45° 대각선 아래로 크게 처집니다(ECE 14.8%). 온도 스케일링을 켜고 T ≈ 2.0으로 맞추면 대각선에 딱 붙습니다.',
        codeLines: [
          '# 보정 전후 ECE와 브라이어 점수 비교',
          'from sklearn.metrics import brier_score_loss',
          'raw_brier = brier_score_loss(y_val, raw_probs)',
          'cal_probs = sigmoid(val_logits / best_T)',
          'cal_brier = brier_score_loss(y_val, cal_probs)',
          'print(f"Brier 개선: {raw_brier:.3f} -> {cal_brier:.3f}")',
        ],
        challenge: {
          prompt:
            '과신 교정: 원본 Softmax가 ECE 14.8%·Brier 0.221입니다! CALIBRATED(ECE <= 2.5%, Brier <= 0.12)를 달성하세요.',
          successFeedback: '정확히 보정되었습니다! 온도 스케일링으로 신뢰도 막대가 45° 선에 정렬되었습니다.',
          hintFeedback: '온도 스케일링(z/T)을 선택하고 온도 T를 1.8~2.2로 조절하세요.',
        },
      },
      advanced: {
        summary:
          '보정 홀드아웃이 100개뿐일 때 아이소토닉 회귀는 과적합(ECE 8.4%)하여 Top-1까지 떨어뜨립니다. 1-파라미터 온도 스케일링이 정답입니다.',
        codeLines: [
          '# 소표본 홀드아웃 N=100: 온도 스케일링이 아이소토닉 압도!',
          'assert len(y_cal) < 300, "소표본에서는 아이소토닉이 과적합합니다!"',
          'best_T = minimize_scalar(lambda t: nll(val_logits / t, y_cal), bounds=(0.5, 5.0)).x',
          'cal_probs = sigmoid(test_logits / best_T)',
          'assert (cal_probs.argmax(-1) == raw_logits.argmax(-1)).all()',
          'print(f"단일 파라미터 T={best_T:.2f} -> N=100에서도 ECE < 2%!")',
        ],
        challenge: {
          prompt:
            '스태프 소표본 보정: N = 100에서 아이소토닉이 과적합 (ISO OVERFIT!)! CALIBRATED(ECE <= 2.0%, Top-1 Kept = 100%)를 달성하세요!',
          successFeedback: '소표본 보정 완벽 마스터! 온도 1개로 100샘플에서도 ECE 2% 이하·Top-1 100%를 지켰습니다.',
          hintFeedback: '홀드아웃 N = 100을 유지하고 온도 스케일링(z/T), 온도 T = 2.0으로 설정하세요.',
        },
      },
    },
  },
  'cross-validation-leakage': {
    title: '교차 검증 및 데이터 누수 감사',
    summary:
      '인과적 3D TimeSeriesSplit과 미래 누수 Random K-Fold를 비교하고 파이프라인 내부 전처리와 PIT 감사로 배포 폭락을 막습니다.',
    params: {
      splitStrategy: {
        label: 'CV 분할 전략',
        options: { 0: 'Random K-Fold (누수!)', 1: 'Stratified K-Fold', 2: 'TimeSeriesSplit / GroupKFold' },
      },
      scalerInPipe: {
        label: '전처리 범위',
        options: { 0: '전체 데이터 fit (누수!)', 1: 'CV 파이프라인 내부 (안전)' },
      },
      cleanFeatures: {
        label: '시점 피처 (PIT)',
        options: { 0: '사후 타깃 누수 열 포함!', 1: '엄격한 PIT 피처만' },
      },
      temporalGrouped: {
        label: '데이터 구조',
        options: { 0: 'IID 테이블 데이터', 1: '시계열 + 사용자 그룹' },
      },
    },
    architecture: {
      title: '누수 제로 TimeSeriesSplit / GroupKFold 및 폴드 격리 파이프라인',
      nodes: {
        splitter: { label: '시계열/그룹 CV', role: '미래 시점 및 동일 사용자 중복 차단' },
        pipeline: { label: '폴드 격리 파이프라인', role: '각 학습 폴드 안에서만 스케일러 적합' },
        pit: { label: 'PIT 피처 가드', role: '결과 확정 후 생성되는 누수 열 차단' },
        prod: { label: '운영 일치 점검', role: '|CV − Prod| 충격 격차 <= 1.5% 유지' },
        eval: { label: '신뢰 평가 게이트', role: '정직한 모델 선정 및 안전한 배포' },
      },
    },
    tiers: {
      basic: {
        summary:
          '교차 검증이 운영 성능을 예측하려면 각 검증 폴드가 미지의 미래를 그대로 모방해야 합니다. 무작위 섞기·전역 스케일링·사후 피처는 금물입니다.',
        codeLines: [
          '# 누수 제로 TimeSeriesSplit + Pipeline 내부 전처리',
          'from sklearn.model_selection import TimeSeriesSplit, cross_val_score',
          'pipe = make_pipeline(SimpleImputer(), StandardScaler(), LogisticRegression())',
          'tscv = TimeSeriesSplit(n_splits=5)',
          'scores = cross_val_score(pipe, X_sorted, y_sorted, cv=tscv, scoring="roc_auc")',
          'print("정직한 시계열 CV AUC:", round(scores.mean(), 3))',
        ],
        challenge: {
          prompt:
            'cross_val_score() 이전에 전체 데이터셋에 StandardScaler().fit_transform(X)를 호출하면 데이터 누수가 생기는 이유는?',
          choices: {
            stats: '검증 폴드의 평균과 표준편차가 학습 폴드 정규화에 스며들어 교차 검증 점수를 인위적으로 부풀리기 때문',
            rows: 'StandardScaler가 테스트 세트의 중복 행을 삭제하기 때문',
            labels: 'StandardScaler가 정답 벡터 y 값을 변경하기 때문',
          },
          successFeedback: '정답입니다! 스케일러·결측 대치·인코더는 반드시 Pipeline에 감싸 폴드 내부에서만 fit해야 합니다.',
          hintFeedback: '전처리 범위를 전환하며 Shock Gap 변화를 확인하세요.',
        },
      },
      intermediate: {
        summary:
          '시계열 사용자 데이터에 Random K-Fold와 전체 스케일링을 쓰면 16% 이상 운영 폭락이 발생합니다. TimeSeriesSplit과 Pipeline으로 격리하세요.',
        codeLines: [
          '# 모든 상태 변환을 Pipeline + Group/Time CV 내부로 격리',
          'from sklearn.model_selection import GroupKFold',
          'pipe = Pipeline([("scale", StandardScaler()), ("clf", HistGradientBoostingClassifier())])',
          'cv = GroupKFold(n_splits=5)  # 학습·검증 간 사용자 중복 0!',
          'auc = cross_val_score(pipe, X, y, groups=user_ids, cv=cv, scoring="roc_auc")',
          'print("누수 제로 Group AUC:", round(auc.mean(), 3))',
        ],
        challenge: {
          prompt:
            '배포 충격 해소: Random K-Fold + 전체 스케일러로 16% 추락! Leaks = 0과 Shock Gap <= 1.5%를 달성하세요.',
          successFeedback: '정직한 평가 복구! 오프라인 CV가 실제 운영 AUC와 1% 이내로 일치합니다.',
          hintFeedback: '시계열 + 사용자 그룹을 유지하고 TimeSeriesSplit 및 CV 파이프라인 내부를 선택하세요.',
        },
      },
      advanced: {
        summary:
          '삼중 누수(Random K-Fold + 전역 스케일러 + 사후 타깃 열)는 99.4% CV를 보여주다 운영에서 62.9%로 무너집니다! 3가지 누수를 모두 차단하세요.',
        codeLines: [
          '# 스태프 누수 감사: 시계열 분할 + Pipeline + PIT 계약',
          'assert all(col.available_at <= event_ts for col in feature_cols), "타깃 누수!"',
          'tscv = TimeSeriesSplit(n_splits=5, gap=24)  # 24시간 엠바고 간격!',
          'pipe = make_pipeline(StandardScaler(), lgb.LGBMClassifier())',
          'cv_auc = cross_val_score(pipe, X_pit, y, cv=tscv, scoring="roc_auc").mean()',
          'print("운영 충실 CV AUC:", round(cv_auc, 3))',
        ],
        challenge: {
          prompt:
            '스태프 삼중 누수 포렌식: 99.4% CV가 운영 62.9%로 붕괴! 모든 3개 누수를 제거해 LEAK-FREE, Prod AUC >= 86%, Shock Gap <= 1.5%를 달성하세요!',
          successFeedback: '포렌식 감사 완료! 3개 누수를 모두 막아 실제 Prod AUC가 87.4%(격차 < 1%)로 올라섰습니다.',
          hintFeedback: '시계열 + 사용자 그룹 유지, TimeSeriesSplit + CV 파이프라인 내부 + 엄격한 PIT 피처를 켜세요.',
        },
      },
    },
  },
};
