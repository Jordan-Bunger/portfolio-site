export default {
  'linear-logistic-geometry': {
    title: '선형 및 로지스틱 회귀',
    summary:
      '3D에서 OLS 직교 투영과 시그모이드 로그-오즈 초평면을 비교하고, StandardScaler로 조건수 κ를 안정화하며 결정 임계값 τ를 보정합니다.',
    params: {
      modelType: {
        label: '모델 계열',
        options: { 0: 'OLS 선형 (범위 이탈!)', 1: 'Huber 로버스트 선형', 2: '로지스틱 시그모이드 (MLE)' },
      },
      featureScaled: {
        label: '피처 스케일링',
        options: { 0: '미스케일링 (1e4배 편차)', 1: 'StandardScaler (z-점수)' },
      },
      outlierPct: { label: '이상치 비율 %' },
      threshold: { label: '결정 임계값 τ' },
    },
    architecture: {
      title: '표준화 피처 파이프라인 → 선형 투영 → 시그모이드 MLE 분류기',
      nodes: {
        scaler: { label: 'StandardScaler', role: '평균 0·분산 1 정규화로 조건수 κ 개선' },
        proj: { label: '선형 투영', role: '부호 있는 마진 z = wᵀx + b 계산' },
        sigmoid: { label: '시그모이드 σ(z)', role: '로그-오즈를 유효한 (0, 1) 확률로 변환' },
        boundary: { label: '임계 초평면 τ', role: '정밀도와 재현율 트레이드오프 조정' },
        eval: { label: '교차 엔트로피 MLE', role: '볼록 최적화로 전역 최솟값 수렴' },
      },
    },
    tiers: {
      basic: {
        summary:
          'OLS는 y를 X의 열 공간에 직교 투영합니다. 이진 분류에서는 선형 점수를 시그모이드 σ(wᵀx + b)에 통과시켜 보정된 확률을 얻습니다.',
        codeLines: [
          '# 표준화 로지스틱 회귀 파이프라인 (scikit-learn)',
          'from sklearn.pipeline import make_pipeline',
          'from sklearn.preprocessing import StandardScaler',
          'from sklearn.linear_model import LogisticRegression',
          'clf = make_pipeline(StandardScaler(), LogisticRegression(C=1.0))',
          'probs = clf.fit(X_train, y_train).predict_proba(X_test)[:, 1]',
        ],
        challenge: {
          prompt:
            '이진 분류(y ∈ {0, 1})에서 로지스틱 회귀보다 OLS 선형 회귀가 부적합한 이유는 무엇인가요?',
          choices: {
            unbounded: 'OLS 예측값이 [0, 1]을 벗어나고 극단적 이상치가 제곱오차 직선을 기울여 결정 경계를 왜곡하기 때문',
            nonconvex: 'OLS는 비볼록 최적화인 반면 로지스틱 회귀는 전역 최솟값이 없기 때문',
            slow: 'OLS는 원-핫 인코딩 없이 수치형 피처를 입력받지 못하기 때문',
          },
          successFeedback: '정답입니다! 로지스틱 회귀는 출력을 (0, 1)로 제한하고 볼록 교차 엔트로피로 이상치 영향을 제어합니다.',
          hintFeedback: '모델 계열을 OLS 선형으로 전환해 Bounds가 OUT [0,1]!로 변하는지 확인하세요.',
        },
      },
      intermediate: {
        summary:
          '피처 단위가 1만 배 차이 나면 조건수 κ가 18,500으로 폭증해 수렴이 막힙니다. 반드시 학습 폴드 안에서 StandardScaler를 적합하세요.',
        codeLines: [
          '# 데이터 누수 방지를 위해 스케일러는 학습 데이터에만 fit',
          'scaler = StandardScaler().fit(X_train)',
          'X_tr_z = scaler.transform(X_train)  # κ가 18,500 -> 4.2로 급감!',
          'model = LogisticRegression(solver="lbfgs", max_iter=500)',
          'model.fit(X_tr_z, y_train)',
          'print("수렴 Log-loss:", log_loss(y_val, model.predict_proba(X_val_z)))',
        ],
        challenge: {
          prompt:
            '악조건 분류기 복구: 이상치 10%의 미스케일링 OLS가 κ = 18.5k를 냈습니다! CONVERGED, Cond κ = WELL, Log-Loss <= 0.35를 달성하세요.',
          successFeedback: '깔끔하게 수렴했습니다! StandardScaler로 κ를 4.2로 낮추고 시그모이드 MLE로 손실을 줄였습니다.',
          hintFeedback: '이상치 % >= 10을 유지하고 로지스틱 시그모이드 (MLE)와 StandardScaler를 켜세요.',
        },
      },
      advanced: {
        summary:
          '조건수가 좋아도 임계값 τ = 0.80이 어긋나면 F1이 무너집니다. 스케일링·시그모이드 MLE·임계값 τ를 함께 최적화하세요.',
        codeLines: [
          '# 검증 정밀도-재현율 곡선에서 최적 결정 임계값 τ 탐색',
          'probs = clf.predict_proba(X_val)[:, 1]',
          'best_t = max(np.linspace(0.2, 0.8, 13),',
          '             key=lambda t: f1_score(y_val, probs >= t))',
          'preds = (clf.predict_proba(X_test)[:, 1] >= best_t).astype(int)',
          'print(f"최적 tau={best_t:.2f}, F1={f1_score(y_test, preds):.2f}")',
        ],
        challenge: {
          prompt:
            '스태프 튜닝: 이상치 15% 환경에서 OLS + τ = 0.80을 교정해 CONVERGED, Log-Loss <= 0.35, F1 Score >= 0.82를 달성하세요!',
          successFeedback: '운영급 분류기 완성! StandardScaler + 시그모이드 + τ = 0.50으로 이상치 15%에서도 높은 F1을 달성했습니다.',
          hintFeedback: '이상치 15% 이상을 유지하고 로지스틱 시그모이드, StandardScaler, τ ≈ 0.50으로 조정하세요.',
        },
      },
    },
  },
  'decision-trees-splitting': {
    title: '의사결정나무 및 불순도 분할',
    summary:
      '지니 불순도와 섀넌 정보 이득으로 3D 피처 공간을 축 평행 분할하고, 깊은 트리의 암기 과적합을 ccp_alpha 가지치기로 해결합니다.',
    params: {
      criterion: {
        label: '불순도 지표',
        options: { 0: '지니 불순도 (1 − Σp²)', 1: '섀넌 엔트로피 (−Σp log p)' },
      },
      maxDepth: { label: 'max_depth' },
      minSamplesLeaf: { label: 'min_samples_leaf' },
      ccpAlpha: {
        label: '비용-복잡도 가지치기',
        options: { 0: '꺼짐 (0)', 1: '약함 (0.01)', 2: '강함 (0.08)' },
      },
    },
    architecture: {
      title: 'CART 탐욕 불순도 분할기 및 비용-복잡도 가지치기 파이프라인',
      nodes: {
        root: { label: '루트 표본 풀', role: '부모 노드 지니 / 엔트로피 계산' },
        splitter: { label: '축 임계 스캐너', role: '가중 불순도 감소 최대 분할점 선택' },
        grower: { label: '재귀 분할 엔진', role: 'max_depth 및 min_samples_leaf 적용' },
        pruner: { label: 'CCP Alpha 가지치기', role: '과적합된 약한 서브트리 통합 제거' },
        eval: { label: '일반화 게이트', role: '학습 대 검증 정확도 격차 감시' },
      },
    },
    tiers: {
      basic: {
        summary:
          'CART 의사결정나무는 축에 평행한 초평면으로 공간을 재귀 분할하며 지니 불순도나 섀넌 엔트로피를 가장 많이 줄이는 기준을 고릅니다.',
        codeLines: [
          '# 규제된 CART 의사결정나무 (scikit-learn)',
          'from sklearn.tree import DecisionTreeClassifier',
          'tree = DecisionTreeClassifier(',
          '    criterion="gini", max_depth=4,',
          '    min_samples_leaf=5, ccp_alpha=0.01,',
          ').fit(X_train, y_train)',
        ],
        challenge: {
          prompt:
            '레이블 노이즈가 10% 섞인 데이터에 max_depth=None, min_samples_leaf=1로 트리를 학습시키면 어떤 일이 생기나요?',
          choices: {
            memorize: '표본 1개짜리 리프를 잔뜩 만들어 모든 노이즈를 암기(학습 약 100%)하고 검증 정확도가 급락한다',
            underfit: '트리가 분할을 거부하고 모든 입력에 다수 클래스만 예측한다',
            linear: '트리가 자동으로 하나의 대각선 초평면으로 단순화된다',
          },
          successFeedback: '정답입니다! 제약 없는 깊은 트리는 분산이 폭발하므로 깊이·리프 크기·ccp_alpha로 반드시 제어합니다.',
          hintFeedback: 'max_depth를 9, min_samples_leaf를 1로 올린 뒤 Train Acc와 Val Acc를 비교하세요.',
        },
      },
      intermediate: {
        summary:
          'max_depth와 min_samples_leaf 사전 가지치기는 이상치 전용 미세 상자를 차단해 학습–검증 격차를 줄여 줍니다.',
        codeLines: [
          '# 사전 가지치기: 트리 깊이와 리프 최소 표본 수 제한',
          'tree = DecisionTreeClassifier(',
          '    criterion="gini", max_depth=5,',
          '    min_samples_leaf=8, random_state=42,',
          ').fit(X_train, y_train)',
          'print("Gap:", round(tree.score(X_train, y_train) - tree.score(X_val, y_val), 3))',
        ],
        challenge: {
          prompt:
            '과적합 치료: 깊이 9 + min_samples_leaf = 1이 20% 이상 격차를 냈습니다! Overfit Gap <= 6%, Val Acc >= 88%를 달성하세요.',
          successFeedback: '과적합 해소! 사전 가지치기로 리프 밀도를 유지하며 검증 정확도 88% 이상을 달성했습니다.',
          hintFeedback: 'max_depth를 4~5로 낮추고 min_samples_leaf >= 5 또는 약한 CCP 가지치기를 켜세요.',
        },
      },
      advanced: {
        summary:
          '비용-복잡도 가지치기는 R_α(T) = R(T) + α|T|를 최소화해 실질적 정보 이득이 있는 서브트리만 남깁니다.',
        codeLines: [
          '# 사후 가지치기: 비용-복잡도 경로 (ccp_alpha) 탐색',
          'path = DecisionTreeClassifier(criterion="entropy").cost_complexity_pruning_path(X_tr, y_tr)',
          'best_alpha = min(path.ccp_alphas, key=lambda a: val_err(a))',
          'pruned = DecisionTreeClassifier(criterion="entropy", max_depth=5,',
          '                                min_samples_leaf=6, ccp_alpha=best_alpha)',
          'pruned.fit(X_tr, y_tr)  # 간결·해석 가능·높은 검증 정확도!',
        ],
        challenge: {
          prompt:
            '스태프 가지치기: 깊이 10 과적합 트리를 PRUNED OPTIMAL(Leaves <= 14, Gap <= 5%, Val Acc >= 89%, CCP ON)로 만드세요!',
          successFeedback: '정교한 가지치기 완료! ccp_alpha와 리프 규제로 14리프 이하·검증 89% 이상을 달성했습니다.',
          hintFeedback: '약한 CCP 가지치기(0.01)를 켜고 max_depth = 4~5, min_samples_leaf >= 5로 맞추세요.',
        },
      },
    },
  },
  'bagging-random-forests': {
    title: '배깅 및 랜덤 포레스트',
    summary:
      '3D 트리 앙상블이 ρσ² + (1−ρ)σ²/B 공식으로 분산을 줄이고 sqrt(p) 피처 서브샘플링으로 상관관계를 깨며 OOB(36.8%)를 무료 평가합니다.',
    params: {
      maxFeaturesMode: {
        label: '분할 후보 피처',
        options: { 0: '전체 피처 (순수 배깅)', 1: 'sqrt(p) 서브샘플링 (RF)' },
      },
      bootstrapOn: {
        label: '부트스트랩 리샘플링',
        options: { 0: '꺼짐 (전체 데이터)', 1: '켜짐 (63.2% 학습 / 36.8% OOB)' },
      },
      numTrees: { label: '포레스트 크기 (B)' },
      dominantFeature: {
        label: '지배적 피처 유무',
        options: { 0: '균형 잡힌 피처', 1: '강력한 지배적 피처 1개' },
      },
    },
    architecture: {
      title: '병렬 부트스트랩 포레스트·피처 비상관화 및 OOB 검증기',
      nodes: {
        bootstrap: { label: '부트스트랩 샘플러', role: '63.2% 인-백 표본 + 36.8% OOB 생성' },
        subsampler: { label: 'sqrt(p) 피처 마스크', role: '분할마다 후보를 제한해 트리 상관 ρ 감소' },
        forest: { label: '병렬 트리 스웜', role: 'B개의 독립된 저편향 깊은 트리' },
        vote: { label: '분산 평균 집계기', role: 'ρσ² + (1−ρ)σ²/B 분산 축소 수행' },
        oob: { label: 'OOB 검증기', role: '추가 검증 분할 없는 무료 일반화 추정' },
      },
    },
    tiers: {
      basic: {
        summary:
          '독립된 B개 트리를 평균하면 분산이 1/B로 줄지만 트리 간 상관이 높으면 ρσ² 하한에 걸립니다. 랜덤 포레스트는 sqrt(p) 추출로 ρ를 무너뜨립니다.',
        codeLines: [
          '# sqrt(p) 비상관화 + 무료 OOB 평가 랜덤 포레스트',
          'from sklearn.ensemble import RandomForestClassifier',
          'rf = RandomForestClassifier(',
          '    n_estimators=100, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, n_jobs=-1,',
          ').fit(X_train, y_train)',
        ],
        challenge: {
          prompt:
            '강력한 지배적 피처가 있을 때 100개 트리에서도 순수 배깅보다 랜덤 포레스트(max_features="sqrt")가 우월한 이유는?',
          choices: {
            decorrelate: '지배적 피처를 확률적으로 가려 트리 간 상관계수 ρ를 낮춤으로써 ρσ² 분산 하한을 깨기 때문',
            bias: '피처 서브샘플링이 모델의 학습 편향을 완전히 0으로 없애주기 때문',
            sequential: '랜덤 포레스트는 잔차를 순차 학습하고 배깅만 병렬 학습하기 때문',
          },
          successFeedback: '정답입니다! 트리 쌍 사이의 상관계수 ρ를 낮추는 것이 랜덤 포레스트의 핵심 수학 원리입니다.',
          hintFeedback: '강력한 지배적 피처가 켜진 상태에서 분할 후보 피처를 전환해 Tree Corr ρ를 보세요.',
        },
      },
      intermediate: {
        summary:
          '순수 배깅은 지배적 피처 아래 ρ = 0.74에 갇혀 트리를 늘려도 한계가 뚜렷합니다. sqrt(p) 서브샘플링과 충분한 B를 조합하세요.',
        codeLines: [
          '# max_features="sqrt"로 ρσ² 분산 하한 돌파',
          'rf = RandomForestClassifier(',
          '    n_estimators=60, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, random_state=42,',
          ').fit(X_train, y_train)',
          'print("OOB 정확도:", round(rf.oob_score_ * 100, 1))',
        ],
        challenge: {
          prompt:
            '상관 하한 돌파: 순수 배깅(11트리)이 ρ = 0.74에 갇혔습니다! Tree Corr ρ <= 0.30, Var Drop >= 72%, OOB Acc >= 92%를 달성하세요.',
          successFeedback: '상관 벽을 부쉈습니다! sqrt(p)가 ρ를 0.24로 낮추고 OOB 정확도를 92% 이상으로 끌어올렸습니다.',
          hintFeedback: '지배적 피처를 유지한 채 sqrt(p) 서브샘플링을 켜고 포레스트 크기를 >= 41로 올리세요.',
        },
      },
      advanced: {
        summary:
          '부트스트랩 OOB(36.8%) + sqrt(p) 비상관화 + B >= 80 병렬 트리를 결합하면 별도 검증 분할 없이 점근적 분산 축소에 도달합니다.',
        codeLines: [
          '# 점근적 분산 축소: Var = rho * s^2 + (1 - rho) * s^2 / B',
          'rf = RandomForestClassifier(',
          '    n_estimators=91, max_features="sqrt",',
          '    bootstrap=True, oob_score=True, n_jobs=-1,',
          ').fit(X_train, y_train)',
          'assert rf.oob_score_ >= 0.93, "B를 늘리거나 비상관화를 점검하세요"',
        ],
        challenge: {
          prompt:
            '스태프 포레스트 설계: 지배적 피처 조건에서 Bootstrap + sqrt(p) + B >= 80으로 DECORRELATED 및 Var Drop >= 75%를 달성하세요!',
          successFeedback: '교과서적 랜덤 포레스트! Bootstrap OOB + sqrt(p) + 80+ 트리로 분산을 75% 이상 줄였습니다.',
          hintFeedback: '지배적 피처를 유지하고 부트스트랩 ON, sqrt(p) ON, 포레스트 크기 >= 81로 설정하세요.',
        },
      },
    },
  },
  'gradient-boosted-trees': {
    title: '그레이디언트 부스팅 트리 (GBDT)',
    summary:
      '순차적 잔차 파동이 뉴턴 2차 리프 가중치·256빈 히스토그램 분할·학습률 η·조기 종료로 3D 오차를 평탄화하는 과정을 시각화합니다.',
    params: {
      splitAlgo: {
        label: '분할 탐색기',
        options: { 0: '정확 정렬 탐색 (느림)', 1: '256-빈 히스토그램 (빠름)' },
      },
      earlyStopping: {
        label: '조기 종료',
        options: { 0: '꺼짐 (전체 라운드 실행)', 1: '켜짐 (최적 검증에서 중단)' },
      },
      learningRate: { label: '학습률 η' },
      maxDepth: { label: '트리 깊이 max_depth' },
      numRounds: { label: '부스팅 라운드 수' },
    },
    architecture: {
      title: '2차 히스토그램 GBDT (XGBoost / LightGBM) 잔차 파이프라인',
      nodes: {
        base: { label: '기본 점수 F₀', role: '초기 사전 확률 예측값' },
        grads: { label: '뉴턴 gᵢ / hᵢ', role: '1차·2차 테일러 잔차 기울기 계산' },
        hist: { label: '256-빈 히스토그램', role: 'O(N) 분위 버킷 고속 분할 탐색' },
        shrink: { label: '축소 스텝 η·hₘ', role: '작은 규제 가산 스텝으로 부드럽게 하강' },
        early: { label: '조기 종료 게이트', role: '검증 손실 최솟점에서 학습 고정' },
      },
    },
    tiers: {
      basic: {
        summary:
          '병렬 랜덤 포레스트와 달리 그레이디언트 부스팅은 이전 앙상블이 남긴 음의 기울기(잔차)를 얕은 트리로 순차 보정합니다.',
        codeLines: [
          '# 히스토그램 GBDT (XGBoost / LightGBM / HistGradientBoosting)',
          'import xgboost as xgb',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist", learning_rate=0.10,',
          '    max_depth=4, n_estimators=120, early_stopping_rounds=15,',
          ').fit(X_tr, y_tr, eval_set=[(X_val, y_val)], verbose=False)',
        ],
        challenge: {
          prompt:
            '랜덤 포레스트가 깊은 트리를 쓰는 반면 GBDT가 작은 학습률 η와 얕은 약학습기(max_depth = 3~5)를 선호하는 이유는?',
          choices: {
            residuals: '부스팅은 편향을 순차적으로 줄이므로 깊은 트리를 쓰면 초반에 노이즈 잔차를 암기해 심하게 과적합되기 때문',
            cannot: 'XGBoost와 LightGBM이 수학적으로 깊이 5 초과 트리를 금지하기 때문',
            slower: '얕은 트리를 쓰면 랜덤 포레스트가 병렬 학습을 못 하기 때문',
          },
          successFeedback: '정답입니다! 랜덤 포레스트는 깊은 트리로 분산을 상쇄하고, GBDT는 얕은 트리를 쌓아 편향을 줄입니다.',
          hintFeedback: 'max_depth를 8, 학습률 η를 0.45로 올려 Val Loss가 뛰는 모습을 확인하세요.',
        },
      },
      intermediate: {
        summary:
          '큰 학습률(0.45)과 깊이 8은 잔차를 과도하게 넘어서고 정확 정렬은 수백만 행에서 느려집니다. 256-빈 히스토그램과 작은 η로 전환하세요.',
        codeLines: [
          '# GBDT 과적합 제어 및 테이블 학습 5배 이상 가속',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist",      # 256-빈 O(N) 고속 분할',
          '    learning_rate=0.10,      # 부드러운 축소 스텝',
          '    max_depth=4, reg_lambda=2.0,',
          ').fit(X_tr, y_tr)',
        ],
        challenge: {
          prompt:
            '폭주 부스팅 제어: 정확 정렬 + η=0.45 + 깊이 8은 느리고 과적합됩니다! Val Loss <= 0.22 및 Speedup >= 4.5x를 달성하세요.',
          successFeedback: '날카로운 GBDT 완성! 256-빈 히스토그램 + 작은 η + 얕은 깊이로 속도와 손실을 모두 잡았습니다.',
          hintFeedback: '256-빈 히스토그램을 선택하고 η <= 0.15, max_depth <= 5로 낮추세요.',
        },
      },
      advanced: {
        summary:
          '1천만 행 운영 테이블에서는 256-빈 히스토그램 + η <= 0.10 + 깊이 <= 5 + 조기 종료 조합이 5배 속도로 최저 손실을 달성합니다.',
        codeLines: [
          '# 스태프 운영 GBDT: Hist + L2 리프 규제 + 조기 종료',
          'model = xgb.XGBClassifier(',
          '    tree_method="hist", max_bin=256, learning_rate=0.05,',
          '    max_depth=4, n_estimators=200, subsample=0.8,',
          '    early_stopping_rounds=20, eval_metric="logloss",',
          ').fit(X_tr, y_tr, eval_set=[(X_val, y_val)])',
        ],
        challenge: {
          prompt:
            '스태프 테이블 벤치마크: >= 120 라운드에서 OPTIMAL GBDT(Val Loss <= 0.20, Speedup >= 5.0x, 조기 종료 ON)를 달성하세요!',
          successFeedback: '스태프급 GBDT! 히스토그램 + 작은 η + 깊이 <= 4 + 조기 종료로 최고 속도와 최저 손실을 달성했습니다.',
          hintFeedback: '>= 120 라운드를 유지하고 히스토그램·조기 종료 ON, η <= 0.10, max_depth <= 4로 맞추세요.',
        },
      },
    },
  },
  'bias-variance-regularization': {
    title: '편향–분산 및 L1/L2 정규화',
    summary:
      '타원형 손실 등고선과 맞닿는 3D L1 Lasso 정팔면체 대 L2 Ridge 구를 관찰하고 Test MSE를 Bias² + Variance + σ²로 분해합니다.',
    params: {
      regType: {
        label: '정규화 방식',
        options: { 0: '없음 (비정규화)', 1: 'L2 Ridge (구면)', 2: 'L1 Lasso (다이아몬드)' },
      },
      polyDegree: { label: '다항식 차수' },
      lambdaVal: { label: '패널티 강도 λ' },
      noiseFeatures: { label: '무관 노이즈 피처 수' },
    },
    architecture: {
      title: '편향–분산 일반화 분해 및 L1/L2 노름 볼 기하학',
      nodes: {
        features: { label: '다항식 기저', role: '차수 d 표현력과 무관 노이즈 열' },
        penalty: { label: 'L1 / L2 노름 볼', role: '다이아몬드 꼭짓점 희소성 vs 부드러운 구' },
        bias: { label: 'Bias² 추정기', role: '구조적 과소적합 오차 성분' },
        variance: { label: 'Variance 추정기', role: '표본 변동성과 노이즈 추종 오차' },
        mse: { label: '기대 테스트 MSE', role: 'Bias² + Variance + σ² 최적 최솟값' },
      },
    },
    tiers: {
      basic: {
        summary:
          '기대 테스트 MSE는 Bias² + Variance + 줄일 수 없는 노이즈 σ²로 분해됩니다. 정규화는 작은 편향을 감수해 거대한 분산을 꺾습니다.',
        codeLines: [
          '# L2 Ridge (균등 축소) vs L1 Lasso (정확한 0 희소 선택)',
          'from sklearn.linear_model import Ridge, Lasso',
          'ridge = Ridge(alpha=3.0).fit(X_tr, y_tr)   # 모든 가중치 축소',
          'lasso = Lasso(alpha=0.15).fit(X_tr, y_tr)  # 노이즈 가중치 정확히 0!',
          'zero_pct = (lasso.coef_ == 0).mean() * 100',
          'print(f"Lasso가 노이즈 계수의 {zero_pct:.0f}%를 0으로 제거")',
        ],
        challenge: {
          prompt:
            '기하학적으로 L2(Ridge)는 가중치를 0 근처로만 줄이는 반면, L1(Lasso)이 무관 피처 가중치를 정확히 0으로 만드는 이유는?',
          choices: {
            corners: 'L1 제약 영역이 좌표축(w_j = 0) 위에 뾰족한 꼭짓점을 가진 다이아몬드/정팔면체라 손실 타원이 축 꼭짓점에 먼저 닿기 때문',
            random: 'Lasso가 경사하강 시작 전에 가중치 50%를 무작위로 삭제하기 때문',
            larger: 'L1이 항상 L2보다 큰 학습률을 사용하기 때문',
          },
          successFeedback: '정답입니다! 확장되는 타원형 손실 등고선이 좌표축 위의 L1 다이아몬드 꼭짓점에 먼저 접해 정확한 희소성이 생깁니다.',
          hintFeedback: 'L2 Ridge와 L1 Lasso를 번갈아 선택해 Zero Wts가 0%에서 67%로 뛰는 걸 보세요!',
        },
      },
      intermediate: {
        summary:
          '비정규화 9차 다항식은 편향이 거의 없지만 분산이 폭주합니다. 차수와 λ를 조절해 U자 곡선 최저점에 안착하세요.',
        codeLines: [
          '# 교차 검증으로 편향-분산 최적점 alpha 탐색',
          'from sklearn.linear_model import RidgeCV',
          'model = make_pipeline(PolynomialFeatures(4), StandardScaler(),',
          '                      RidgeCV(alphas=[0.1, 1.0, 3.0, 10.0]))',
          'model.fit(X_train, y_train)',
          'print("균형 Test MSE:", mean_squared_error(y_val, model.predict(X_val)))',
        ],
        challenge: {
          prompt:
            '분산 폭발 진압: 비정규화 9차 다항식이 분산을 폭주시켰습니다! Test MSE <= 0.24와 Variance <= 0.14를 달성하세요.',
          successFeedback: '스위트 스팟 도달! 정규화로 분산을 진압하면서 낮은 Bias²를 지켜냈습니다.',
          hintFeedback: 'L2 Ridge 또는 L1 Lasso를 선택하고 λ >= 2, 다항식 차수를 3~5로 낮추세요.',
        },
      },
      advanced: {
        summary:
          '16개 이상의 무관 노이즈 피처가 섞이면 L2 Ridge는 모든 노이즈를 살려 둡니다. L1 Lasso로 60% 이상을 0으로 제거하세요.',
        codeLines: [
          '# LassoCV를 활용한 고차원 희소 피처 복원',
          'from sklearn.linear_model import LassoCV',
          'lasso = LassoCV(cv=5, max_iter=5000).fit(X_tr_scaled, y_tr)',
          'selected = np.where(np.abs(lasso.coef_) > 1e-6)[0]',
          'print(f"신호 피처 {len(selected)}/{X_tr.shape[1]}개 유지")',
          'print("희소 Test MSE:", mean_squared_error(y_val, lasso.predict(X_val_scaled)))',
        ],
        challenge: {
          prompt:
            '스태프 희소 복원: 무관 피처 >= 16개 조건에서 SPARSE OPTIMAL(Zero Wts >= 60%, Test MSE <= 0.21)을 달성하세요!',
          successFeedback: '희소 복원 성공! L1 다이아몬드 기하학이 노이즈 열을 제거하고 Test MSE를 최소화했습니다.',
          hintFeedback: '무관 피처 >= 16을 유지하고 L1 Lasso(다이아몬드), λ = 3~5, 차수 = 3~4로 설정하세요.',
        },
      },
    },
  },
  'pca-umap-clustering': {
    title: 'PCA, UMAP 및 클러스터링',
    summary:
      '선형 PCA SVD에서 비선형 UMAP 매니폴드 그래프로 3D 점군을 펼치고, 볼록 보로노이 k-Means와 밀도 기반 HDBSCAN 노이즈 격리를 비교합니다.',
    params: {
      embedMethod: {
        label: '차원 축소 기법',
        options: { 0: 'PCA (선형 SVD)', 1: 'UMAP (매니폴드 그래프)' },
      },
      clusterAlgo: {
        label: '클러스터링 알고리즘',
        options: { 0: 'k-Means (구형 분할)', 1: 'HDBSCAN (밀도 + 노이즈 격리)' },
      },
      manifoldShape: {
        label: '데이터 기하 구조',
        options: { 0: '가우시안 군집 (선형)', 1: '동심원 고리 + 이상치' },
      },
      nNeighbors: { label: 'UMAP n_neighbors' },
    },
    architecture: {
      title: '매니폴드 차원 축소 (PCA/UMAP) 및 밀도 기반 클러스터링 파이프라인',
      nodes: {
        highdim: { label: '고차원 임베딩', role: '밀집 벡터와 희소 이상치 노이즈' },
        embed: { label: 'PCA SVD / UMAP', role: '전역 분산 투영 vs 국소 측지선 그래프' },
        cluster: { label: 'k-Means / HDBSCAN', role: '볼록 보로노이 구 vs 임의 모양 밀도 군집' },
        noise: { label: '이상치 격리 (-1)', role: '저밀도 노이즈를 -1로 깨끗이 분리' },
        eval: { label: '실루엣 및 신뢰도', role: '군집 분리도와 이웃 보존율 검증' },
      },
    },
    tiers: {
      basic: {
        summary:
          'PCA는 상위 SVD 고유축으로 선형 투영해 전역 분산을 보존하고, UMAP은 굽은 매니폴드의 국소 이웃 구조를 지킵니다. HDBSCAN은 임의 형태와 노이즈를 분리합니다.',
        codeLines: [
          '# 비선형 UMAP 임베딩 + 밀도 기반 HDBSCAN 클러스터링',
          'import umap, hdbscan',
          'Z = umap.UMAP(n_neighbors=15, min_dist=0.1, n_components=2).fit_transform(X)',
          'labels = hdbscan.HDBSCAN(min_cluster_size=25).fit_predict(Z)',
          'noise_cnt = (labels == -1).sum()  # 이상치를 깔끔히 격리!',
          'print("클러스터 수:", len(set(labels) - {-1}), "노이즈:", noise_cnt)',
        ],
        challenge: {
          prompt:
            '공간상 뚜렷이 분리된 동심원 고리에서 k-Means는 실패하지만 HDBSCAN이 성공하는 이유는 무엇인가요?',
          choices: {
            voronoi: 'k-Means는 중심점 기준 볼록 보로노이 셀로 공간을 잘라 고리를 쪼개지만 HDBSCAN은 연결된 고밀도 영역을 따라가기 때문',
            supervised: 'HDBSCAN은 정답 레이블이 필요한 지도학습이고 k-Means만 비지도학습이기 때문',
            svd: 'k-Means는 1차원 배열에서만 동작하기 때문',
          },
          successFeedback: '정답입니다! 비볼록 구조나 이상치가 있는 공간에서는 밀도 기반 HDBSCAN이 k-Means를 압도합니다.',
          hintFeedback: '동심원 고리를 선택한 채 k-Means와 HDBSCAN의 Silhouette과 Noise Guard를 비교하세요.',
        },
      },
      intermediate: {
        summary:
          '선형 PCA + k-Means는 동심원을 뭉개 Silhouette 0.19로 무너집니다. UMAP + HDBSCAN으로 바꾸면 매니폴드가 깔끔히 분리됩니다.',
        codeLines: [
          '# 임베딩 이웃 보존율(Trustworthiness) 및 실루엣 검증',
          'from sklearn.manifold import trustworthiness',
          'from sklearn.metrics import silhouette_score',
          'Z = umap.UMAP(n_neighbors=15, random_state=42).fit_transform(X)',
          'labels = hdbscan.HDBSCAN(min_cluster_size=20).fit_predict(Z)',
          'print("Trust:", trustworthiness(X, Z), "Sil:", silhouette_score(Z[labels>=0], labels[labels>=0]))',
        ],
        challenge: {
          prompt:
            '동심원 매니폴드 풀기: PCA + k-Means로 Silhouette이 0.19까지 추락했습니다! Silhouette >= 0.78, Trustworthiness >= 90%를 달성하세요.',
          successFeedback: '매니폴드 전개 성공! UMAP이 국소 이웃을 살리고 HDBSCAN이 두 고리를 깨끗이 분리했습니다.',
          hintFeedback: '동심원 고리 + 이상치를 유지하고 UMAP과 HDBSCAN으로 전환하세요.',
        },
      },
      advanced: {
        summary:
          'UMAP의 n_neighbors는 국소와 전역의 균형입니다. 너무 작으면(5) 산산조각 나고 너무 크면(50) 곡률이 펴지므로 10~25로 튜닝하세요.',
        codeLines: [
          '# 운영 임베딩 클러스터링 파이프라인 (예: RAG 토픽 발굴)',
          'Z = umap.UMAP(n_neighbors=15, min_dist=0.0, metric="cosine").fit_transform(emb)',
          'clusterer = hdbscan.HDBSCAN(min_cluster_size=30, prediction_data=True)',
          'labels = clusterer.fit_predict(Z)',
          'assert (labels == -1).any(), "희소 이상치 격리 검증"',
          'print("발견된 깨끗한 매니폴드 군집:", len(set(labels) - {-1}))',
        ],
        challenge: {
          prompt:
            '스태프 매니폴드 발굴: 동심원 + 이상치에서 UMAP n_neighbors와 HDBSCAN을 튜닝해 MANIFOLD CLEAN(Sil >= 0.80, Trust >= 94%, Noise = 100%)을 달성하세요!',
          successFeedback: '완벽한 매니폴드 분리! UMAP(k ∈ [10,25]) + HDBSCAN이 신뢰도 96%, 실루엣 0.84, 이상치 격리 100%를 달성했습니다.',
          hintFeedback: '동심원 고리를 유지하고 UMAP + HDBSCAN을 선택한 뒤 n_neighbors를 10~25로 조정하세요.',
        },
      },
    },
  },
};
