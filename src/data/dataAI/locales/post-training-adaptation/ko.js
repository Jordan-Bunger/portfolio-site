export default {
  'sft-instruction-formatting': {
    title: '지도 미세조정 (SFT)',
    summary:
      '3D 채팅 토큰 스트림을 점검합니다: 사용자 프롬프트 손실을 -100으로 마스킹하고 블록 대각 어텐션으로 시퀀스를 패킹해 파국적 망각을 방지합니다.',
    params: {
      promptLossMask: {
        label: '프롬프트 손실 마스킹',
        options: { 0: '마스킹 없음 (프롬프트도 학습!)', 1: '어시스턴트 전용 손실 마스크' },
      },
      seqPacking: {
        label: '시퀀스 패킹',
        options: { 0: '패딩 배치 (GPU 38% 활용)', 1: '패킹 + 블록 대각 마스크' },
      },
      epochs: { label: 'SFT 에폭 수' },
      dataQuality: {
        label: '데이터셋 큐레이션',
        options: { 0: '노이즈 500K 웹 스크랩', 1: '정선 10K 골드 (LIMA)' },
      },
    },
    architecture: {
      title: '프로덕션 SFT 파이프라인: 어시스턴트 손실 마스크(-100) + 블록 대각 패킹',
      nodes: {
        tmpl: { label: '정선 ChatML 대화', role: '다양하고 검증된 10K 지시 데이터 쌍' },
        mask: { label: '프롬프트 마스크(-100)', role: '시스템/사용자 입력의 손실을 0으로 차단' },
        pack: { label: '블록 대각 패킹', role: '문서 간 누출 없이 GPU 94% 가동' },
        step: { label: '2~3 코사인 에폭', role: '암기와 파국적 망각 드리프트 방지' },
        eval: { label: '96% 정렬 SFT', role: '높은 지시 정확도 · 망각 <= 4%' },
      },
    },
    tiers: {
      basic: {
        summary:
          'SFT는 프롬프트 토큰을 -100으로 마스킹하고 오직 어시스턴트 응답 토큰에서만 크로스 엔트로피 손실을 계산해 기반 LLM을 대화 형식으로 정렬합니다.',
        codeLines: [
          '# 어시스턴트 전용 손실 마스킹(-100) 기반 지도 미세조정',
          'tokens = tokenizer.apply_chat_template(messages, tokenize=True)',
          'labels = tokens.clone()',
          'labels[:assistant_start_idx] = -100  # CE 손실에서 프롬프트 제외!',
          'loss = F.cross_entropy(logits[:, :-1], labels[:, 1:], ignore_index=-100)',
          '# 사용자 입력을 외우지 않고 응답 형식과 품질만 깔끔히 학습!',
        ],
        challenge: {
          prompt:
            '프로덕션 SFT 파이프라인이 크로스 엔트로피 손실에서 사용자/시스템 프롬프트를 `ignore_index = -100`으로 마스킹하는 이유는 무엇인가요?',
          choices: {
            assistant_mask: '사용자 질문 예측에 용량을 낭비하지 않고 기울기 업데이트가 100% 어시스턴트 답변 생성을 학습하도록 하기 때문',
            more_epochs: '프롬프트를 마스킹하면 과적합 없이 50에폭을 학습할 수 있기 때문',
            zero_pad: '트랜스포머가 레이블 -100 토큰에 대해 어텐션을 계산할 수 없기 때문',
          },
          successFeedback: '정확합니다! 프롬프트는 어텐션 문맥으로 유지하되 기울기는 온전히 어시스턴트 응답에만 집중됩니다!',
          hintFeedback: '3D 토큰 스트림에서 마스킹 없음(PROMPT LEAKAGE!)과 어시스턴트 전용 마스크를 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          '미마스킹 프롬프트와 패딩은 연산의 82%를 낭비하며 GPU 활용률을 38%에 묶습니다! 어시스턴트 손실 마스크와 블록 대각 패킹을 활성화하세요.',
        codeLines: [
          '# FlashAttention varlen 패킹으로 62% 패딩 낭비 제거',
          'packed_ids, cu_seqlens = pack_samples_to_max_len(dataset, max_len=4096)',
          'out = flash_attn_varlen_func(q, k, v, cu_seqlens, causal=True)',
          '# 블록 대각 cu_seqlens가 샘플 간 어텐션 누출을 차단!',
          'loss = masked_assistant_ce_loss(out, packed_labels, ignore_index=-100)',
          '# 깔끔한 기울기로 GPU 활용률을 38% -> 94%로 끌어올립니다!',
        ],
        challenge: {
          prompt:
            'SFT 효율 복구: 미마스킹 + 패딩이 GPU 38%에 그쳤습니다! GPU Util >= 90% 및 Instruct Acc >= 90%를 달성하세요.',
          successFeedback: '패킹 SFT 가동! 프롬프트 손실 누출 없이 GPU 94% 활용률을 달성했습니다.',
          hintFeedback: '어시스턴트 전용 손실 마스크와 패킹 + 블록 대각 마스크를 선택하세요.',
        },
      },
      advanced: {
        summary:
          '노이즈 500K 데이터를 마스킹·패킹 없이 9에폭 학습하면 68%의 파국적 망각이 발생합니다! 정선 10K 골드, 마스크, 패킹, 2~3에폭으로 조정하세요.',
        codeLines: [
          '# Staff SFT 레시피 (LIMA 품질 + Varlen 패킹 + 조기 코사인 정지)',
          'ds = filter_dedupe_gold_sft(raw_500k, target_n=10_000)',
          'cfg = SFTConfig(packing=True, assistant_only_loss=True, num_epochs=3)',
          'trainer = SFTTrainer(model, train_dataset=ds, args=cfg, lr=2e-5)',
          'assert metrics.gpu_util >= 90 and metrics.forgetting_pct <= 8',
          '# 지시 정확도 96% · GPU 94% · 망각 4% · SFT OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Staff SFT 구조: 9에폭 노이즈 망각 참사를 SFT OPTIMAL(Instruct >= 92%, Forgetting <= 8%, GPU Util >= 90%)로 복구하세요!',
          successFeedback: 'SFT 완전 정복! 정선 데이터 + 어시스턴트 마스크 + 패킹 + 2~3에폭으로 96% 정확도와 4% 망각을 달성했습니다!',
          hintFeedback: '어시스턴트 마스크, 블록 대각 패킹, 정선 10K 골드를 켜고 에폭을 2~3으로 낮추세요.',
        },
      },
    },
  },
  'lora-geometry': {
    title: 'LoRA 저랭크 어댑터 기하학',
    summary:
      '동결된 기저 행렬 W₀와 병렬 저랭크 병목 A → B를 시각화합니다: 랭크 r, 전체 선형 계층, α/r 스케일링, 지연 없는 가중치 병합을 조율합니다.',
    params: {
      rankR: {
        label: '어댑터 랭크 r',
        options: { 0: '랭크 r = 1 (과소적합)', 1: '랭크 r = 16 (최적점)', 2: '랭크 r = 128 (무거움)', 3: '풀 미세조정 (100% W)' },
      },
      targetModules: {
        label: '대상 프로젝션',
        options: { 0: 'Q / V 어텐션만', 1: '전체 선형 계층 (Attn + MLP)' },
      },
      alphaRatio: {
        label: '스케일 계수 α / r',
        options: { 0: 'α/r = 0.125 (약함)', 1: 'α/r = 2.0 (균형)', 2: 'α/r = 16.0 (발산!)' },
      },
      mergeWeights: {
        label: '배포 가중치 병합',
        options: { 0: '미병합 분기 (+18% 지연)', 1: '병합 W₀ + BA (+0% 오버헤드)' },
      },
    },
    architecture: {
      title: 'LoRA 저랭크 적응: 동결 W₀ + (α/r)·B·A → 지연 없는 추론 병합',
      nodes: {
        frozen: { label: '동결 기저 W₀', role: '4096×4096 기본 가중치 · 옵티마이저 RAM 0' },
        loraA: { label: '축소 사영 A (r×d)', role: '가우시안 초기화로 랭크 16 코어로 투영' },
        loraB: { label: '확장 사영 B (d×r)', role: '영초기화로 전체 Attn + MLP 선형층 적응' },
        scale: { label: '스케일 빔 (α/r)', role: '균형 α=32, r=16으로 업데이트 안정화' },
        merge: { label: "병합 W' (0% +ms)", role: 'BA를 W₀에 합쳐 추론 지연 오버헤드 0%' },
      },
    },
    tiers: {
      basic: {
        summary:
          'LoRA는 거대한 W₀를 동결하고 작은 저랭크 업데이트 ΔW = (α/r)·B·A(r ≪ d)만 학습해 파라미터를 ~99% 줄이며, 배포 시 지연 없이 W₀에 병합합니다.',
        codeLines: [
          '# LoRA 순전파 및 추론 오버헤드 0% 가중치 병합',
          'A = nn.Parameter(torch.randn(r, d_in) * (1 / r**0.5))',
          'B = nn.Parameter(torch.zeros(d_out, r))  # 영초기화 -> 0스텝 ΔW=0',
          'y = F.linear(x, W0) + (alpha / r) * F.linear(F.linear(x, A), B)',
          'W_merged = W0 + (alpha / r) * (B @ A)   # 추론 시 단일 행렬곱!',
          '# 학습 파라미터 0.88% · 21.5 GB VRAM · 추론 오버헤드 0%!',
        ],
        challenge: {
          prompt:
            'LoRA가 1% 미만의 학습 파라미터와 0% 추론 지연 오버헤드로 풀 미세조정에 버금가는 품질을 내는 원리는 무엇인가요?',
          choices: {
            low_rank_ba: 'W₀를 동결한 채 선형 계층에서 저랭크 인자 B·A(r ≪ d)를 학습하고 배포 전 (α/r)BA를 W₀에 직접 더해 병합하기 때문',
            prune_w: '학습 중 W₀ 내부 가중치의 99%를 영구 삭제하기 때문',
            extra_layers: '추론 시 16개의 추가 트랜스포머 블록을 직렬로 덧붙이기 때문',
          },
          successFeedback: '정확합니다! 저랭크 분해로 옵티마이저 메모리를 압축하고 추가 행렬곱 없이 W₀에 통합됩니다!',
          hintFeedback: '풀 미세조정(112 GB VRAM!)과 랭크 r=16 + 병합 W₀ + BA(21.5 GB, +0% 지연)를 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          '7B 풀 미세조정은 112 GB VRAM이 필요합니다! 전체 선형(Attn + MLP) 대상 LoRA r=16으로 전환해 VRAM <= 26 GB 및 품질 >= 90%를 달성하세요.',
        codeLines: [
          '# 112 GB 풀 FT를 전체 선형 LoRA (r=16, alpha=32)로 교체',
          'cfg = LoraConfig(',
          '    r=16, lora_alpha=32, lora_dropout=0.05,',
          '    target_modules=["q_proj","k_proj","v_proj","o_proj","gate_proj","up_proj","down_proj"]',
          ')',
          '# 풀 FT 품질을 유지하며 VRAM을 112 GB -> 21.5 GB로 감축!',
        ],
        challenge: {
          prompt:
            '풀 FT VRAM OOM 해결: 112 GB가 단일 GPU를 초과했습니다! 전체 선형 LoRA로 VRAM <= 26 GB 및 품질 >= 90%를 달성하세요.',
          successFeedback: 'VRAM 5배 절감! 전체 선형 LoRA가 단일 24 GB GPU에 여유롭게 올라가며 97% 품질을 기록했습니다.',
          hintFeedback: '어댑터 랭크 r = 16, 대상 프로젝션을 전체 선형 계층(Attn + MLP)으로 설정하세요.',
        },
      },
      advanced: {
        summary:
          'Q/V 전용 랭크 1 + α/r = 16.0 + 미병합 배포는 발산하고 +18% 지연을 유발합니다! r=16, 전체 선형, α/r=2.0, 병합 W₀ + BA로 LORA OPTIMAL에 도달하세요.',
        codeLines: [
          '# Staff LoRA 프로덕션 튜닝 및 가중치 병합 검증',
          'model = get_peft_model(base, LoraConfig(r=16, lora_alpha=32, target_modules="all-linear"))',
          'trainer.train()  # 균형 alpha/r = 2.0이 로짓 발산을 차단',
          'merged_model = model.merge_and_unload()  # W\' = W0 + 2.0 * (B @ A)',
          'assert infer_overhead_pct == 0 and adapt_quality >= 95',
          '# 품질 97% · 학습 0.88% · 21.5 GB VRAM · 서빙 오버헤드 0%!',
        ],
        challenge: {
          prompt:
            'Staff LoRA 안정화: 랭크 1 발산 + 18% 서빙 지연을 LORA OPTIMAL(품질 >= 95%, 지연 +0%, VRAM <= 26 GB)로 복구하세요!',
          successFeedback: 'LoRA 기하학 완성! r=16 전체 선형 + α/r=2.0 + 병합으로 97% 품질과 0% 오버헤드를 달성했습니다!',
          hintFeedback: '랭크 r = 16, 전체 선형 계층, α/r = 2.0, 병합 W₀ + BA를 선택하세요.',
        },
      },
    },
  },
  'qlora-nf4': {
    title: 'QLoRA·NF4 및 메모리 효율 학습',
    summary:
      '70B LLM 미세조정을 단일 48 GB GPU에 수납합니다: 가우시안 최적 4비트 NormalFloat(NF4) 구간, 이중 양자화, Paged 8-bit AdamW, 활성화 체크포인트를 확인합니다.',
    params: {
      basePrecision: {
        label: '기저 가중치 양자화',
        options: { 0: 'FP16 기저 (140 GB OOM!)', 1: '균등 INT4 (클리핑 열화!)', 2: 'NF4 NormalFloat (가우시안)' },
      },
      doubleQuant: {
        label: '이중 양자화',
        options: { 0: '꺼짐 (FP32 블록 스케일)', 1: '켜짐 (FP8 양자화 스케일)' },
      },
      pagedOptim: {
        label: '옵티마이저 페이징',
        options: { 0: '표준 AdamW (스파이크!)', 1: 'Paged 8-bit AdamW' },
      },
      gradCheckpoint: {
        label: '활성화 체크포인트',
        options: { 0: '꺼짐 (활성화 22 GB)', 1: '켜짐 (체크포인트 2.6 GB)' },
      },
    },
    architecture: {
      title: 'QLoRA 70B-on-48GB 스택: NF4 저장 + 이중 양자화 + BF16 연산 + Paged Optim',
      nodes: {
        nf4: { label: '4-Bit NF4 기저', role: '등확률 가우시안 빈 · FP16 대비 99.2% 유지' },
        dq: { label: '이중 양자화 (FP8)', role: '블록 스케일 압축으로 약 2.4 GB 절감' },
        dequant: { label: 'BF16 연산 LoRA', role: '행렬곱 시점에 NF4→BF16 실시간 역양자화' },
        paged: { label: 'Paged 8-Bit AdamW', role: '메모리 스파이크 CPU 오프로드 + 재계산' },
        vram: { label: '40.8 GB / 48 GB 수납', role: '단일 48 GB GPU에서 70B OOM 없이 학습' },
      },
    },
    tiers: {
      basic: {
        summary:
          'QLoRA는 동결 기저를 정보이론 최적 4-bit NormalFloat(NF4)로 저장하고, 연산 시점에만 BF16으로 역양자화하며 BF16 LoRA 어댑터를 학습합니다.',
        codeLines: [
          '# QLoRA 70B 단일 GPU 레시피 (NF4 + 이중 양자화 + Paged AdamW)',
          'bnb_cfg = BitsAndBytesConfig(',
          '    load_in_4bit=True, bnb_4bit_quant_type="nf4",',
          '    bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16',
          ')',
          '# 40.8 GB VRAM으로 FP16 대비 99.2% 품질을 유지하며 70B 학습!',
        ],
        challenge: {
          prompt:
            '균등 INT4가 약 12% 정확도를 잃는 반면 4-bit NormalFloat(NF4)가 FP16 품질의 약 99%를 지키는 이유는 무엇인가요?',
          choices: {
            gaussian_bins: '사전학습 가중치가 0 중심 정규분포를 따르므로 NF4가 16개 구간을 등확률 가우시안 분위수에 배치하기 때문',
            drop_weights: 'NF4가 작은 50% 가중치를 영구적으로 0으로 만들기 때문',
            fp64_scales: 'NF4가 뒤에서 모든 가중치를 CPU RAM에 64비트 실수로 저장하기 때문',
          },
          successFeedback: '정확합니다! 등확률 가우시안 분위수가 가중치가 밀집한 영역에 최고 정밀도를 배분합니다!',
          hintFeedback: '3D 가우시안 종곡선에서 균등 INT4(87.4%)와 NF4 NormalFloat(99.2%)를 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          'FP16 70B 학습은 178.5 GB VRAM이 필요합니다! 4비트 양자화, Paged 8-bit AdamW, 활성화 체크포인트를 켜서 48 GB 이하에 수납하세요.',
        codeLines: [
          '# 70B 미세조정을 178.5 GB -> 단일 48 GB GPU 예산으로 압축',
          'model = AutoModelForCausalLM.from_pretrained(id, quantization_config=bnb_cfg)',
          'model.gradient_checkpointing_enable()',
          'args = TrainingArguments(optim="paged_adamw_8bit", bf16=True)',
          'assert peak_vram_gb <= 48.0',
          '# 단일 48 GB GPU로 70B LLM을 OOM 없이 미세조정!',
        ],
        challenge: {
          prompt:
            '48 GB VRAM 장벽 돌파: 178.5 GB에서 즉시 CUDA OOM 발생! 4비트 양자화 + 메모리 절감으로 70B VRAM <= 48 GB를 달성하세요.',
          successFeedback: '70B 단일 GPU 수납 성공! VRAM을 48 GB 상한 아래로 깔끔히 낮췄습니다.',
          hintFeedback: 'NF4 NormalFloat을 선택하고 Paged 8-bit AdamW 및 활성화 체크포인트를 켜세요.',
        },
      },
      advanced: {
        summary:
          '균등 INT4에 이중 양자화·페이징·체크포인트가 꺼지면 76 GB OOM과 87.4% 열화가 발생합니다! 4대 QLoRA 기둥을 모두 켜서 QLORA OPTIMAL을 달성하세요.',
        codeLines: [
          '# Staff QLoRA 완전 스택 (NF4 + 이중 양자화 + Paged + 체크포인트)',
          'assert bnb_cfg.bnb_4bit_quant_type == "nf4" and bnb_cfg.bnb_4bit_use_double_quant',
          'assert optim == "paged_adamw_8bit" and model.is_gradient_checkpointing',
          'trainer.train()  # 행렬곱 타일별 NF4 -> BF16 역양자화',
          'assert peak_vram_gb <= 42.0 and fp16_retention_pct >= 99.0',
          '# 40.8 GB VRAM · 99.2% FP16 유지 · QLORA OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Staff 70B 단일 GPU 마스터: INT4 클리핑과 76 GB OOM을 QLORA OPTIMAL(VRAM <= 42 GB, FP16 유지 >= 99%)로 복구하세요!',
          successFeedback: 'QLoRA 완전 정복! NF4 + 이중 양자화 + Paged AdamW + 체크포인트로 40.8 GB와 99.2%를 달성했습니다!',
          hintFeedback: 'NF4 NormalFloat, 이중 양자화, Paged 8-bit AdamW, 활성화 체크포인트를 모두 켜세요.',
        },
      },
    },
  },
  'rlhf-reward-models': {
    title: 'RLHF 및 보상 모델 역학',
    summary:
      '탄성 3D KL 테더가 PPO 정책을 π_ref에 묶어두는 모습을 관찰합니다: 테더를 끊으면(β = 0) 대리 보상만 치솟고 실제 인간 품질이 무너지는 굿하트 법칙이 발생합니다.',
    params: {
      klBeta: {
        label: 'KL 페널티 테더 (β)',
        options: { 0: 'β = 0.0 (KL 테더 없음!)', 1: 'β = 0.05 (균형 테더)', 2: 'β = 1.0 (정책 동결)' },
      },
      rmQuality: {
        label: '보상 모델 보정',
        options: { 0: '노이즈·길이 편향 RM', 1: '편향 제거 Bradley–Terry RM' },
      },
      ppoClip: {
        label: 'PPO 정책 클리핑',
        options: { 0: '클리핑 없음 (불안정!)', 1: 'PPO 클립 ε = 0.2' },
      },
      trainStepsK: { label: 'RL 롤아웃 스텝 (K)' },
    },
    architecture: {
      title: 'RLHF PPO 파이프라인: 편향 제거 Bradley–Terry RM + 클립 정책 + KL 앵커',
      nodes: {
        pref: { label: '편향 제거 선호 쌍', role: '길이 보정된 인간 선호 쌍 y_w > y_l' },
        rm: { label: 'Bradley–Terry RM', role: '후보 응답에 보상 점수 r_φ(x, y) 부여' },
        ppo: { label: 'PPO 클립 정책', role: '신뢰 영역 ε=0.2 비율 클리핑으로 안정화' },
        kl: { label: 'KL 앵커 β·KL(π||π₀)', role: 'SFT 기준선에서 굿하트 이탈을 차단' },
        human: { label: '95% 인간 정렬', role: '높은 실질 승률 · KL 드리프트 ~3.9 유지' },
      },
    },
    tiers: {
      basic: {
        summary:
          'RLHF는 선호 쌍으로 Bradley–Terry 보상 모델을 학습한 뒤, 보상 해킹을 막기 위해 동결된 SFT 기준 π_ref에 KL 페널티를 걸고 PPO로 정책을 최적화합니다.',
        codeLines: [
          '# RLHF 총 보상 = 대리 보상 마이너스 동결 π_ref KL 테더',
          'bt_loss = -F.logsigmoid(rm(x, y_win) - rm(x, y_lose)).mean()',
          'kl_div = (logp_policy - logp_ref).sum(dim=-1)',
          'total_reward = rm(x, y) - beta_kl * kl_div  # 굿하트 안전장치!',
          'ppo_loss = -torch.min(ratio * adv, ratio.clamp(0.8, 1.2) * adv).mean()',
          '# KL 드리프트 ~3.9 nats를 유지하며 실제 인간 승률을 95%로 향상!',
        ],
        challenge: {
          prompt:
            'RLHF 정책 최적화에서 KL 발산 페널티 `−β · KL(π_θ || π_ref)`가 필수적인 이유는 무엇인가요?',
          choices: {
            kl_tether: '정책을 유창한 SFT 근방에 묶어두어 PPO가 보상 모델의 사각지대를 악용하는 보상 해킹을 방지하기 때문',
            higher_lr: '매 스텝 학습률을 두 배로 키워 학습을 빨리 끝내기 때문',
            zero_ref: '참조 SFT 가중치를 지우고 무작위 노이즈에서 다시 시작하기 때문',
          },
          successFeedback: '정확합니다! KL 테더가 없으면 대리 보상은 폭등하는 반면 실제 인간 품질은 붕괴합니다!',
          hintFeedback: 'KL 페널티 테더를 β = 0.0(REWARD HACKING!)과 β = 0.05(RLHF OPTIMAL) 사이에서 전환해 보세요!',
        },
      },
      intermediate: {
        summary:
          'β = 0으로 14K 스텝을 돌리면 KL 드리프트가 38.1로 폭주하며 보상 해킹에 빠집니다! 균형 KL 테더(β = 0.05)를 다시 연결하고 스텝을 조절하세요.',
        codeLines: [
          '# KL 테더 재연결로 굿하트 보상 해킹 중단',
          'beta_kl = 0.05  # 적응 목표 KL <= 6.0 nats',
          'shaped_r = rm_score - beta_kl * (logp_pi - logp_ref)',
          'if kl_est > 6.0: beta_kl *= 1.5  # 조기 종료 또는 테더 강화',
          'assert not reward_hacked and human_gold_score >= 88',
          '# 보상 신호를 유지하면서 실제 인간 정렬을 복구합니다!',
        ],
        challenge: {
          prompt:
            '보상 해킹 중단: β = 0이 KL을 38.1까지 밀어 올렸습니다! Goodhart = Clean, KL Drift <= 8, Human Gold >= 88%를 달성하세요.',
          successFeedback: '보상 해킹 중단! KL 테더가 드리프트를 통제하고 실제 품질을 회복시켰습니다.',
          hintFeedback: 'KL 페널티를 β = 0.05로 설정하고 롤아웃 스텝을 적정 수준(4~10K)으로 맞추세요.',
        },
      },
      advanced: {
        summary:
          'β = 0 + 길이 편향 RM + 미클립 PPO(16K 스텝)는 전면 붕괴를 부릅니다! 편향 제거 RM, PPO 클립 ε=0.2, β=0.05, 4~10K 스텝으로 RLHF OPTIMAL을 회복하세요.',
        codeLines: [
          '# Staff RLHF 안정화: 편향 제거 RM + PPO ε=0.2 + β=0.05',
          'rm = train_bradley_terry(pairs, length_penalty_debiased=True)',
          'cfg = PPOConfig(kl_coef=0.05, cliprange=0.2, target_kl=5.0)',
          'policy = run_ppo(sft_model, rm, cfg, max_steps_k=6)',
          'assert eval.human_gold >= 93 and eval.kl_drift <= 6.0',
          '# 인간 평가 95% · KL 3.9 · Clean Goodhart · RLHF OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Staff RLHF 복구: 길이 편향 RM + 미클립 PPO + β=0 붕괴를 RLHF OPTIMAL(Human Gold >= 93%, KL <= 6.0)로 치유하세요!',
          successFeedback: 'RLHF 역학 마스터! 편향 제거 RM + PPO 클리핑 + 균형 KL 테더로 95% 인간 평가를 달성했습니다!',
          hintFeedback: 'β = 0.05, 편향 제거 Bradley–Terry RM, PPO 클립 ε = 0.2, 스텝 4~10K를 선택하세요.',
        },
      },
    },
  },
  'dpo-grpo-alignment': {
    title: 'DPO 및 GRPO 정렬',
    summary:
      '크리틱 없는 정렬을 3D로 탐구합니다: 4모델 PPO와 닫힌 형식 DPO 선호 마진, 그리고 G개 검증 가능 롤아웃의 GRPO 그룹 상대 이점을 비교합니다.',
    params: {
      algoMode: {
        label: '정렬 알고리즘',
        options: { 0: 'PPO + 가치 크리틱 (4모델)', 1: 'DPO (닫힌 형식 쌍)', 2: 'GRPO (그룹 상대 RL)' },
      },
      betaTemp: {
        label: 'KL / 마진 온도 β',
        options: { 0: 'β = 0.01 (붕괴!)', 1: 'β = 0.1 (균형)', 2: 'β = 1.0 (과소 이동)' },
      },
      groupSizeG: { label: 'GRPO 그룹 크기 G' },
      verifierOn: {
        label: '선호 / 검증기 신호',
        options: { 0: '노이즈 미검증 레이블', 1: '깨끗한 쌍 / 정확 검증기' },
      },
    },
    architecture: {
      title: '크리틱 없는 정렬: DPO 암묵적 보상 및 GRPO 그룹 검증 가능 RL',
      nodes: {
        rollout: { label: 'G = 8 롤아웃 그룹', role: '프롬프트당 다양한 CoT 후보를 샘플링' },
        ref: { label: '2모델 VRAM (크리틱 0)', role: '가치 LLM 제거 — 정렬 메모리 50% 절감' },
        adv: { label: '그룹 정규화 A_i=(r-μ)/σ', role: '수학·코드 정확 검증기가 후보 채점' },
        loss: { label: '균형 β = 0.1 게이트', role: 'π_ref 대비 우도 붕괴 방지' },
        eval: { label: '96% 추론 성능 향상', role: '해킹 내성 갖춘 검증 가능 RL' },
      },
    },
    tiers: {
      basic: {
        summary:
          'DPO는 정책과 π_ref로부터 닫힌 형식 손실을 유도하고, GRPO는 거대한 PPO 가치 크리틱을 G개 롤아웃의 그룹 정규화 이점 A_i = (r_i − μ)/σ로 대체합니다.',
        codeLines: [
          '# GRPO 크리틱 없는 그룹 이점 + DPO 닫힌 형식 손실',
          'rewards = torch.tensor([exact_verifier(y) for y in group_rollouts])',
          'adv = (rewards - rewards.mean()) / (rewards.std() + 1e-8)',
          'dpo_margin = beta * ((logp_w - ref_w) - (logp_l - ref_l))',
          'dpo_loss = -F.logsigmoid(dpo_margin).mean()',
          '# 가치 크리틱 0 -> VRAM 50% 절감 및 96% 검증 추론!',
        ],
        challenge: {
          prompt:
            'DPO와 GRPO가 공통으로 제거한 기존 PPO-RLHF의 핵심 아키텍처 병목은 무엇인가요?',
          choices: {
            critic_free: '별도로 학습하는 가치 크리틱 네트워크를 제거한 점 (정렬 VRAM 절반 감축 및 크리틱 추정 분산 제거)',
            no_ref_model: '미세조정 중 트랜스포머 어텐션 헤드를 제거한 점',
            supervised_only: '경사 하강법을 k-최근접 이웃 조회표로 바꾼 점',
          },
          successFeedback: '정확합니다! 가치 크리틱 제거로 VRAM이 절반이 되며, GRPO가 최신 추론 모델을 견인합니다!',
          hintFeedback: 'PPO(4모델)와 DPO / GRPO(2모델)의 VRAM 모델 수를 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          '4모델 PPO는 2.1× 정렬 VRAM을 점유합니다! 크리틱 없는 DPO 또는 GRPO(2모델)로 전환해 Reasoning >= 85%를 달성하세요.',
        codeLines: [
          '# 4모델 PPO를 2모델 크리틱 없는 DPO / GRPO로 교체',
          'cfg = GRPOConfig(num_generations=8, beta=0.1, bf16=True)',
          'trainer = GRPOTrainer(model, reward_funcs=[math_code_verifier], args=cfg)',
          'assert models_in_vram == 2  # 정책 + 동결 참조 모델만 상주!',
          'assert eval.reasoning_gain_pct >= 85',
          '# 정렬 VRAM을 절반으로 줄이면서 추론 정확도를 높입니다!',
        ],
        challenge: {
          prompt:
            '무거운 가치 크리틱 제거: PPO는 4개 모델을 VRAM에 올립니다! VRAM Models = 2 및 Reasoning >= 85%를 달성하세요.',
          successFeedback: '크리틱 제거 완료! 정렬 VRAM을 절반으로 줄이며 85%+ 추론 성능을 확보했습니다.',
          hintFeedback: '정렬 알고리즘을 DPO 또는 GRPO(GRPO는 그룹 크기 G >= 8)로 변경하세요.',
        },
      },
      advanced: {
        summary:
          'G = 2, β = 0.01, 노이즈 보상 조합의 GRPO는 붕괴합니다! 정확 검증기, β = 0.1, 그룹 크기 G >= 8로 GRPO OPTIMAL(96% 추론)에 도달하세요.',
        codeLines: [
          '# Staff GRPO 추론 레시피 (G >= 8, β = 0.1, 정확 검증기)',
          'rollouts = sample_group(policy, prompt, G=8, temp=0.9)',
          'r = [1.0 if unit_test_passes(y) else 0.0 for y in rollouts]',
          'A = (r - mean(r)) / (std(r) + 1e-8)  # G >= 8에서 안정적 기준선',
          'loss = grpo_clipped_objective(policy, ref, rollouts, A, beta=0.1)',
          '# 추론 96% · 2모델 VRAM · 안정 마진 · GRPO OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Staff GRPO 튜닝: G=2 노이즈 β 붕괴를 GRPO OPTIMAL(Reasoning >= 94%, VRAM Models = 2, Margin = Stable)로 복구하세요!',
          successFeedback: 'GRPO 완전 정복! G >= 8 롤아웃 + 정확 검증기 + β=0.1로 크리틱 없이 96% 추론을 달성했습니다!',
          hintFeedback: 'GRPO 유지 상태에서 β = 0.1, 정확 검증기를 켜고 그룹 크기 G를 8 이상으로 올리세요.',
        },
      },
    },
  },
  'synthetic-distillation': {
    title: '합성 데이터 및 지식 증류',
    summary:
      '프런티어 3D 교사 모델이 검증기·MinHash 중복 제거·13-gram 오염 제거 체를 거쳐 고속 학생 모델로 지식을 증류하며 모델 붕괴를 막는 과정을 관찰합니다.',
    params: {
      distillSource: {
        label: '증류 신호',
        options: { 0: '무필터 자가 루프 (붕괴!)', 1: '교사 거절 샘플링', 2: '교사 로짓 + 검증기 필터' },
      },
      diversityDedupe: {
        label: '다양성 및 중복 제거',
        options: { 0: '꺼짐 (모드 붕괴)', 1: 'MinHash + 시맨틱 중복 제거' },
      },
      decontamCheck: {
        label: '벤치마크 오염 제거',
        options: { 0: '꺼짐 (테스트 누출 28%!)', 1: '13-gram 오염 제거' },
      },
      studentSizeB: {
        label: '학생 모델 크기',
        options: { 0: '3B 학생 (18× 빠름)', 1: '8B 학생 (9.5× 빠름)', 2: '14B 학생 (5.2× 빠름)' },
      },
    },
    architecture: {
      title: '프로덕션 증류 파이프라인: 교사 로짓 → 검증기 → 중복 제거 → 오염 제거 → 8B 학생',
      nodes: {
        teacher: { label: '프런티어 교사', role: '소프트 로짓과 CoT 추론 궤적 생성' },
        filter: { label: '검증기 필터', role: '정답 검증을 통과한 궤적만 유지' },
        dedupe: { label: 'MinHash+시맨틱 제거', role: '분포 꼬리 절단 및 모드 붕괴 방지' },
        decontam: { label: '13-gram 오염 제거', role: '평가 벤치마크 누출 0% 보장' },
        student: { label: '8B 학생 (9.5×)', role: '1/10 비용으로 교사 품질 95% 계승' },
      },
    },
    tiers: {
      basic: {
        summary:
          '지식 증류는 교사 로짓·추론 궤적에 엄격한 검증, 다양성 중복 제거, 오염 제거를 결합해 10배 저렴한 학생 모델로 프런티어 역량을 이전합니다.',
        codeLines: [
          '# 중복 제거·오염 제거가 포함된 검증식 교사→학생 증류',
          'traces = [y for y in teacher.sample(prompts, n=8) if verifier(y)]',
          'clean = minhash_semantic_dedupe(traces, sim_thresh=0.85)',
          'safe = decontaminate_ngrams(clean, eval_suites, n=13)',
          'loss = 0.5 * ce_loss(student, safe) + 0.5 * kl_div(student_logits, teacher_logits)',
          '# 8B 학생이 9.5x 낮은 비용으로 교사 품질 95%를 유지!',
        ],
        challenge: {
          prompt:
            '합성 데이터 파이프라인이 “모델 붕괴”(분포 꼬리와 다양성 상실)에 빠지지 않도록 막아주는 핵심은 무엇인가요?',
          choices: {
            verify_diverse: '외부 검증기로 합성 출력을 근거화하고 실제/교사 데이터를 혼합하며 시맨틱 다양성 중복 제거를 강제하는 것',
            raw_self_loop: '필터 없는 자기 생성 출력만으로 10세대 연속 재귀 학습하는 것',
            skip_decontam: '오염 제거를 생략하고 평가 테스트 벤치마크를 직접 학습하는 것',
          },
          successFeedback: '정확합니다! 외부 검증과 시맨틱 다양성이 학생 모델의 분포를 선명하고 건강하게 지킵니다!',
          hintFeedback: '무필터 자가 루프(MODEL COLLAPSE! 46%)와 교사 로짓 + 검증기 + 중복 제거(95%)를 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          '무필터 자가 루프는 학생 유지율을 46%로 붕괴시킵니다! 교사 증류 소스로 전환하고 MinHash + 시맨틱 중복 제거를 켜서 >= 86%를 회복하세요.',
        codeLines: [
          '# 모델 붕괴 타파: 검증식 교사 샘플링 + 시맨틱 중복 제거',
          'verified = rejection_sample(teacher, prompts, verifier=exact_oracle)',
          'diverse = semantic_dedupe(verified, minhash_bands=16)',
          'student = finetune_student(base_8b, diverse)',
          'assert not model_collapse and teacher_retain_pct >= 86',
          '# 분포 꼬리를 복원하고 유지율을 46% -> 87%+로 회복!',
        ],
        challenge: {
          prompt:
            '모델 붕괴 치유: 자가 루프가 46%로 무너졌습니다! 교사 소스 + 중복 제거를 켜서 Healthy 및 Teacher Retain >= 86%를 달성하세요.',
          successFeedback: '모델 붕괴 치유 완료! 검증된 교사 데이터와 중복 제거로 분포 다양성을 회복했습니다.',
          hintFeedback: '교사 거절 샘플링 또는 교사 로짓 + 검증기를 선택하고 MinHash + 시맨틱 중복 제거를 켜세요.',
        },
      },
      advanced: {
        summary:
          '3B 무필터 자가 루프 + 중복/오염 제거 꺼짐은 모델 붕괴(46%)와 28% 테스트 누출을 동시 유발합니다! 교사 로짓 + 검증기, 중복 제거, 13-gram 오염 제거, 8B 이상 학생으로 복구하세요.',
        codeLines: [
          '# Staff 증류 파이프라인 (누출 0% · 붕괴 0 · 유지 95%)',
          'kd_data = verify_and_dedupe(teacher_logits_and_traces, sim_max=0.85)',
          'kd_data = remove_13gram_overlaps(kd_data, eval_benchmarks)',
          'student = distill_kl_ce(base="8B", dataset=kd_data, temp=2.0)',
          'assert bench_leak_pct == 0 and teacher_retain_pct >= 93',
          '# 교사 유지 95% · 9.5x 가속 · 누출 0% · DISTILL OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Staff 증류 마스터: 붕괴 + 28% 테스트 누출을 DISTILL OPTIMAL(Teacher Retain >= 93%, Bench Leak = 0%)로 복구하세요!',
          successFeedback: '증류 파이프라인 완전 정복! 교사 로짓 + 중복 제거 + 13-gram 오염 제거로 95% 유지와 0% 누출을 달성했습니다!',
          hintFeedback: '교사 로짓 + 검증기, MinHash 시맨틱 제거, 13-gram 오염 제거를 켜고 8B 또는 14B 학생을 선택하세요.',
        },
      },
    },
  },
};
