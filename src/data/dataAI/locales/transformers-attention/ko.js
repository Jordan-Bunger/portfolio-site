export default {
  'scaled-dot-product-attention': {
    title: '스케일드 닷프로덕트 & 멀티헤드 어텐션',
    summary:
      'Q, K, V 텐서를 3D 뉴럴 어텐션 격자로 시각화하고 1/√d_k 스케일링, 인과 마스크, 소프트맥스 엔트로피 및 KV 캐시를 분석합니다.',
    params: {
      dK: { label: '헤드 차원 (d_k)' },
      numHeads: { label: '어텐션 헤드 수 (h)' },
      temperature: { label: '소프트맥스 온도 (τ)' },
      causalMask: {
        label: '인과 마스크',
        options: { 1: '인과 (디코더)', 0: '양방향 (인코더)' },
      },
      applyScale: {
        label: '1 / √d_k 스케일링',
        options: { 1: '활성 (스케일됨)', 0: '비활성 (원본 내적)' },
      },
    },
    architecture: {
      title: '멀티헤드 트랜스포머 어텐션 블록',
      nodes: {
        qkv: { label: '선형 Q / K / V + RoPE', role: '은닉 차원을 h개 헤드로 분할' },
        scores: { label: '스케일 행렬곱 QKᵀ/√d_k', role: '토큰 쌍별 유사도 행렬' },
        mask: { label: '인과 / 패딩 마스크', role: '미래 위치에 -∞ 마스킹' },
        softmax: { label: '안전 Softmax & Dropout', role: '행 확률 심플렉스 Δ^(N-1)' },
        concat: { label: 'A·V 결합 → W_O + Norm', role: '잔차 스트림으로 병합' },
      },
    },
    tiers: {
      basic: {
        summary:
          '어텐션은 각 토큰이 Query(Q)와 Key(K)의 유사도를 계산하고 Softmax로 정규화한 가중치로 Value(V)를 동적으로 통합하게 합니다.',
        codeLines: [
          '# 기본 스케일드 닷프로덕트 어텐션 (PyTorch)',
          'Q, K, V = x @ W_q, x @ W_k, x @ W_v      # 토큰 투영',
          'scores = Q @ K.transpose(-2, -1)         # 쌍별 내적 점수',
          'scores = scores / math.sqrt(d_k)         # 분산 ~ 1.0 유지',
          'scores = scores.masked_fill(mask, -inf)  # 인과 마스크 (선택)',
          'attn = torch.softmax(scores, dim=-1)     # 행 가중치 합 = 1',
          'out = attn @ V                           # 가중 Value 컨텍스트',
        ],
        challenge: {
          prompt: '트랜스포머가 Softmax 전에 Q·Kᵀ를 √d_k로 나누는 이유는 무엇인가요?',
          choices: {
            speed: '행렬 곱셈 FLOPs를 절반으로 줄이기 위해',
            variance: 'O(d_k) 분산 증가를 상쇄해 Softmax 포화와 기울기 소실을 방지하기 위해',
            mask: '자동으로 자기회귀 인과 마스킹을 적용하기 위해',
          },
          successFeedback:
            '정답입니다! q, k ~ N(0, 1)일 때 Var(q·k) = d_k이므로 √d_k로 나누어 건강한 기울기를 유지합니다.',
          hintFeedback:
            'd_k = 64에서 1/√d_k 스케일링을 끄고 Peak Attn %가 포화되는 현상을 확인해 보세요.',
        },
      },
      intermediate: {
        summary:
          '멀티헤드 어텐션은 h개의 병렬 부분공간으로 역할을 분담하며, 인과 마스크는 디코딩 시 미래 토큰 유출을 차단합니다.',
        codeLines: [
          '# 헤드 분할 기반 멀티헤드 셀프 어텐션',
          'q, k, v = split_heads(x @ W_qkv, num_heads=h)',
          'logits = torch.einsum("bhid,bhjd->bhij", q, k)',
          'logits = logits / (math.sqrt(d_k) * temperature)',
          'if causal: logits = logits.masked_fill(triu_mask, -1e9)',
          'weights = F.softmax(logits, dim=-1)      # 엔트로피 H(p)',
          'out = merge_heads(weights @ v) @ W_o     # 출력 투영',
        ],
        challenge: {
          prompt:
            '파이프라인 수정: 현재 어텐션 스케일링이 꺼져 있습니다! 1/√d_k를 켜고 인과 모드에서 평균 엔트로피 H가 0.90~1.65 bits가 되도록 조절하세요.',
          successFeedback:
            '완벽히 보정되었습니다! 1/√d_k 복원과 적절한 온도로 기울기 붕괴 없이 선명한 집중을 얻었습니다.',
          hintFeedback:
            '1/√d_k를 켜고 인과 마스크를 유지한 채 온도 τ를 0.9~1.3 부근으로 맞춰 보세요.',
        },
      },
      advanced: {
        summary:
          '긴 컨텍스트에서는 KV 캐시가 O(2 · L · h_kv · d_k · bytes)로 증가합니다. GQA/MQA와 FlashAttention SRAM 타일링이 HBM 병목을 해소합니다.',
        codeLines: [
          '# 메모리 인식 GQA 어텐션 & KV 캐시 계산',
          'q, k, v = project_gqa(x, n_heads=h, n_kv_heads=h_kv)',
          'scores = (q @ k.transpose(-2, -1)) / (math.sqrt(d_k) * tau)',
          '# FlashAttention은 SRAM 타일 연산으로 N×N을 HBM에 기록하지 않음',
          'm_i = torch.maximum(m_prev, scores.max(dim=-1).values)',
          'attn = safe_online_softmax(scores, m_i, causal=causal)',
          'kv_bytes_per_tok = 2 * h_kv * d_k * 2  # FP16 K+V 캐시',
        ],
        challenge: {
          prompt:
            '시스템 최적화 챌린지: 1/√d_k와 인과 마스크 ON, 헤드 >= 4를 유지하면서 KV / Tok ≤ 256 B를 달성하세요.',
          successFeedback:
            '메모리 예산 달성! 헤드 수와 d_k 균형 조정으로 고속 디코딩용 KV 대역폭을 확보했습니다.',
          hintFeedback:
            '1/√d_k ON, 인과 ON, Heads >= 4 상태에서 KV / Tok ≤ 256 B가 되도록 d_k를 낮추세요.',
        },
      },
    },
  },
  'bpe-unigram-tokenization': {
    title: 'BPE 및 Unigram 토크나이징',
    summary:
      'UTF-8 바이트가 3D BPE 서브워드 피라미드로 병합되는 과정, OOV 붕괴 대 문자 팽창, 128K 다국어 어휘와 단일 숫자 분할을 탐구합니다.',
    params: {
      algo: {
        label: '토크나이저 전략',
        options: { 0: '문자 단위 (병합 없음)', 1: '단어 단위 (OOV <unk>!)', 2: '바이트 레벨 BPE (GPT/Llama)' },
      },
      vocabK: { label: '어휘 크기 (K)' },
      langMix: {
        label: '텍스트 말뭉치',
        options: { 0: '영어 산문', 1: '다국어 + 코드 + 이모지' },
      },
      digitSplit: {
        label: '숫자 분할 방식',
        options: { 0: '탐욕 다자리 (1234→123+4)', 1: '단일 숫자 분할 (Llama-3)' },
      },
    },
    architecture: {
      title: '바이트 레벨 BPE 사전 토크나이저, 병합 피라미드 및 임베딩 테이블',
      nodes: {
        pretok: { label: '정규식 사전 분할', role: '공백과 단일 숫자를 깔끔히 분리' },
        bytes: { label: '256 UTF-8 바이트 기저', role: '모든 입력에서 OOV <unk> 0% 보장' },
        merge: { label: '128K BPE 병합 테이블', role: '다국어·코드 서브워드를 고밀도 압축' },
        embed: { label: '임베딩 행렬 [V×D]', role: '어휘 메모리 대 시퀀스 길이² 균형' },
        eval: { label: '토큰 ID 스트림', role: 'OOV 없는 초경량 LLM 입력' },
      },
    },
    tiers: {
      basic: {
        summary:
          '바이트 레벨 BPE는 256개 UTF-8 바이트(0% <unk>)에서 시작해 빈출 쌍을 서브워드로 병합함으로써 OOV 붕괴와 문자 팽창을 동시에 해결합니다.',
        codeLines: [
          '# tiktoken / Llama-3 바이트 레벨 BPE + 단일 숫자 분할 정규식',
          'import tiktoken',
          'enc = tiktoken.get_encoding("o200k_base")  # 200K 다국어 BPE',
          'ids = enc.encode("Transformer 2026 🚀 日本語")  # 0% <unk>!',
          'fertility = len(ids) / 4  # 모든 문자 체계에서 압축된 서브워드',
          'assert enc.decode(ids) == "Transformer 2026 🚀 日本語"',
        ],
        challenge: {
          prompt:
            '현대 LLM(GPT-4, Llama 3, Qwen)이 단어 단위나 순수 문자 단위 대신 바이트 레벨 BPE를 쓰는 이유는 무엇인가요?',
          choices: {
            byte_bpe: 'UTF-8 바이트 폴백으로 0% <unk>를 보장하면서 빈출 서브워드를 병합해 시퀀스 길이를 짧게 유지하기 때문이다',
            fixed_len: '단어 단위 토크나이징은 영어 공백이나 문장 부호를 처리할 수 없기 때문이다',
            no_embed: '바이트 레벨 BPE는 임베딩 테이블 자체를 완전히 제거하기 때문이다',
          },
          successFeedback: '정답! UTF-8 바이트 폴백으로 미등록어를 없애고 서브워드 병합으로 시퀀스를 압축합니다!',
          hintFeedback: '단어 단위(OOV <unk>!)와 문자 단위(SEQ BLOAT!)를 바이트 레벨 BPE와 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          '문자 단위 인코딩은 Fertility를 5.4 tok/단어(약 18.7배 어텐션 비용!)로 폭증시킵니다. 어휘 >= 64K 바이트 레벨 BPE로 전환하세요.',
        codeLines: [
          '# 문자 팽창을 64K–128K 바이트 레벨 BPE로 교체',
          'from tokenizers import Tokenizer, models, trainers, pre_tokenizers',
          'tok = Tokenizer(models.BPE())',
          'tok.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)',
          'tok.train(files, trainers.BpeTrainer(vocab_size=65536))',
          '# 시퀀스 길이 ~4배 단축 -> 이차 어텐션 비용 ~16배 절감!',
        ],
        challenge: {
          prompt:
            '시퀀스 팽창 해소: 문자 단위가 5.4 tok/w에 도달! OOV = 0% 및 Fertility <= 1.45 tok/w를 달성하세요.',
          successFeedback: '시퀀스 압축 완료! 바이트 레벨 BPE가 <unk> 0%로 1.45 tok/w 이하를 달성했습니다.',
          hintFeedback: '바이트 레벨 BPE로 전환하고 어휘 크기를 64K 이상으로 높이세요.',
        },
      },
      advanced: {
        summary:
          '다국어+코드+이모지에서는 32K 어휘의 Fertility가 2.3을 넘고 탐욕 숫자 분할이 산술을 깨뜨립니다. 128K 바이트 BPE + 단일 숫자 분할로 업그레이드하세요.',
        codeLines: [
          '# Llama-3 / Qwen 128K 다국어 바이트 BPE + 단일 숫자 분할',
          'PAT_STR = r"(?i:\'s|\'t|\'re|\'ve|\'m|\'ll|\'d)|[^\\r\\n\\p{L}\\p{N}]?\\p{L}+|\\p{N}{1}|..."',
          '# \\p{N}{1}이 1자리 = 1토큰을 강제해 자릿수·올림 정렬을 유지!',
          'vocab_size = 128_256  # 한중일/코드 Fertility를 2.5 -> 1.38 tok/w로 축소',
          'tokens = bpe_encode(multilingual_code_prompt, pat=PAT_STR)',
          '# 0% <unk> · 1.38 tok/w · 96% 숫자 자릿수 정렬!',
        ],
        challenge: {
          prompt:
            'Staff 다국어 토크나이저: 다국어 + 코드 + 이모지에서 단어 + 탐욕 숫자를 LLAMA-3 OPTIMAL (0% OOV, Fertility <= 1.45, 정렬 >= 95%)로 수정하세요!',
          successFeedback: 'Llama-3급 토크나이저 완성! 128K 바이트 BPE + 단일 숫자 분할로 0% OOV, 1.38 tok/w, 96% 정렬을 달성했습니다.',
          hintFeedback: '말뭉치를 다국어 + 코드 + 이모지로 유지하고 바이트 레벨 BPE, 어휘 128K, 단일 숫자 분할을 선택하세요.',
        },
      },
    },
  },
  'positional-rope-alibi': {
    title: '사인파, RoPE 및 ALiBi 위치 인코딩',
    summary:
      'Q/K 벡터가 3D 복소평면 RoPE 페이저 시계 위에서 회전하는 모습, 학습 절대 위치의 4K 충돌, 고 θ RoPE + YaRN의 128K 확장을 체험합니다.',
    params: {
      posMethod: {
        label: '위치 인코딩 방식',
        options: { 0: '학습 절대 위치 (GPT-2)', 1: 'ALiBi 선형 편향', 2: 'RoPE 회전 위상' },
      },
      ropeBaseK: { label: 'RoPE 기저 θ (K)' },
      ctxLenK: { label: '컨텍스트 길이 (K)' },
      yarnOn: {
        label: 'YaRN / NTK 스케일링',
        options: { 0: '끄기 (단순 외삽)', 1: '켜기 (YaRN / NTK 확장)' },
      },
    },
    architecture: {
      title: '복소평면 RoPE 페이저, 상대 내적 기하 및 YaRN 장문맥 확장',
      nodes: {
        freq: { label: '기저 θ = 500K 대역', role: '기하급수적 회전 주파수 스펙트럼 θᵢ' },
        rotate: { label: '복소 회전 R_m', role: '(q, k) 쌍을 각도 m·θᵢ만큼 회전' },
        dot: { label: '상대 내적 qᵀR_(n−m)k', role: '순수 상대 거리 (m − n) 어텐션 점수' },
        yarn: { label: 'YaRN NTK-by-Parts', role: '에일리어싱 없이 저주파 파장만 신장' },
        eval: { label: '128K 니들 관문', role: '128K 토큰 전역에서 96% 검색 회상률' },
      },
    },
    tiers: {
      basic: {
        summary:
          '위치 정보가 없으면 셀프 어텐션은 순서에 무감각합니다. RoPE는 2D (q, k) 쌍을 복소평면에서 회전시켜 내적이 오직 상대 거리 (m − n)에만 의존하게 만듭니다.',
        codeLines: [
          '# 복소수 형태의 Rotary Position Embedding (RoPE, PyTorch)',
          'freqs = 1.0 / (rope_base ** (torch.arange(0, d_k, 2) / d_k))',
          'angles = torch.outer(positions, freqs)   # m * theta_i',
          'cis = torch.polar(torch.ones_like(angles), angles)  # e^(i*m*theta)',
          'q_rot = torch.view_as_real(torch.view_as_complex(q) * cis)',
          'k_rot = torch.view_as_real(torch.view_as_complex(k) * cis)',
        ],
        challenge: {
          prompt:
            'RoPE(회전 위치 임베딩)가 Q·Kᵀ 내적 안에 상대 거리 (m − n)를 직접 인코딩하는 원리는 무엇인가요?',
          choices: {
            rot_rel: 'q_m을 mθ, k_n을 nθ 회전하면 (R_m q)ᵀ(R_n k) = qᵀ R_(n−m) k가 되어 순수 상대 오프셋 (m − n)에만 의존한다',
            add_bias: 'RoPE는 모든 Value 벡터 V에 고정된 스칼라 상수를 더하기 때문이다',
            drop_q: 'RoPE는 Query 투영을 제거해 Key끼리만 내적하게 만들기 때문이다',
          },
          successFeedback: '정답! 직교 회전 행렬의 성질 R_mᵀ R_n = R_(n−m)이 정확한 상대 기하를 주입합니다!',
          hintFeedback: '학습 절대 위치(4K 초과 시 CRASH)와 RoPE 회전 위상을 비교하며 Relative = YES를 확인하세요!',
        },
      },
      intermediate: {
        summary:
          '학습 절대 위치는 학습 길이 4K를 넘으면 IndexError로 즉시 멈춥니다. 상대 인코딩 RoPE나 ALiBi로 바꿔 매끄럽게 외삽하세요.',
        codeLines: [
          '# 4K 한계 충돌 수정: 학습 W_pos를 RoPE 또는 ALiBi로 교체',
          '# 절대 위치: x = tok_emb(ids) + pos_emb(pos)  # len > 4096 시 충돌!',
          'freqs = compute_rope_freqs(dim=d_k, base=100_000, max_seq=32_768)',
          'q, k = apply_rotary_emb(q, k, freqs[:seq_len])',
          '# IndexError 제로 및 16K+ 컨텍스트에서 안정적 퍼플렉시티!',
          'attn = F.scaled_dot_product_attention(q, k, v, is_causal=True)',
        ],
        challenge: {
          prompt:
            '16K 충돌 복구: 학습 절대 위치가 16K에서 멈췄습니다! Context >= 16K를 유지하며 충돌 없이 PPL <= 8.5를 달성하세요.',
          successFeedback: '외삽 개방! 상대 인코딩이 4K 상한을 없애고 16K 퍼플렉시티를 안정시켰습니다.',
          hintFeedback: 'Context >= 16K를 유지하고 ALiBi 또는 RoPE(Base θ >= 50K 또는 YaRN ON)를 고르세요.',
        },
      },
      advanced: {
        summary:
          'θ = 10K로 128K까지 밀면 위상 에일리어싱이 발생합니다. θ → 500K(Llama-3) + YaRN NTK-by-Parts로 128K 니들 회상률 96%를 달성하세요.',
        codeLines: [
          '# Staff 128K 장문맥 RoPE: 기저 θ=500K + YaRN NTK-by-Parts',
          'rope_theta = 500_000.0  # Llama-3 / Qwen 장문맥 회전 기저',
          'yarn_freqs = apply_yarn_ramp(base_freqs, scale_factor=32.0)',
          '# 고주파 국소 구문은 선명히 유지하고 저주파 파장만 확장!',
          'q, k = apply_rotary_emb(q, k, yarn_freqs[:131_072])',
          '# 128K 컨텍스트: PPL = 6.1 · 건초더미 바늘 찾기 회상률 96%!',
        ],
        challenge: {
          prompt:
            'Staff 128K 문맥 확장: Context = 128K에서 θ=10K 위상 붕괴를 128K ROPE OPTIMAL (PPL <= 6.8, Needle Recall >= 92%)로 수정하세요!',
          successFeedback: '128K RoPE 최적화! 고 θ 기저 + YaRN이 에일리어싱을 막아 96% 니들 회상을 달성했습니다.',
          hintFeedback: 'Context = 128K를 유지하고 RoPE, 기저 θ >= 250K, YaRN / NTK 켜기를 선택하세요.',
        },
      },
    },
  },
  'causal-masking-gqa-mqa': {
    title: '인과 마스킹, MQA와 GQA',
    summary:
      '하삼각 인과 마스크와 3D Query→KV 헤드 공유 그룹(MHA 32:32 → GQA 32:8/4 → MQA 32:1)을 조작해 80 GB H100에서 Batch 128을 서빙합니다.',
    params: {
      maskMode: {
        label: '어텐션 마스크',
        options: { 0: '양방향 (미래 누수!)', 1: '인과 하삼각 마스크' },
      },
      attnVariant: {
        label: 'KV 헤드 공유 (32 Q)',
        options: { 0: 'MHA (32 KV · 1×)', 1: 'GQA-8 (8 KV · 4×)', 2: 'GQA-4 (4 KV · 8×)', 3: 'MQA (1 KV · 32×)' },
      },
      batchSize: { label: '동시 배치 크기 (B)' },
    },
    architecture: {
      title: '그룹 쿼리 어텐션 (GQA) 팬인 및 자기회귀 인과 마스크',
      nodes: {
        qkv: { label: '32 Q / H_kv K,V 투영', role: '비대칭 K/V 투영으로 가중치·캐시 절감' },
        group: { label: 'GQA 그룹 팬인', role: '4–8개 Q 헤드가 1개 KV 헤드 공유' },
        mask: { label: '인과 Triu(-∞) 마스크', role: '미래 토큰 j > i 누수를 원천 차단' },
        cache: { label: '8배 경량 KV 캐시', role: '80 GB H100 안에 Batch 128 수용' },
        eval: { label: 'Llama-3 서빙 관문', role: 'GQA 메모리로 MHA급 품질 유지' },
      },
    },
    tiers: {
      basic: {
        summary:
          '인과 마스크는 미래 토큰 훔쳐보기를 차단합니다. GQA는 32개 Q 헤드가 4–8개 KV 헤드를 공유해 품질 손실 거의 없이 KV 캐시를 4–8배 줄입니다.',
        codeLines: [
          '# PyTorch 그룹 쿼리 어텐션 GQA (Llama-3 스타일)',
          'q = W_q(x).view(B, T, 32, d_k)         # 32개 Query 헤드',
          'k = W_k(x).view(B, T, 8, d_k)          # 단 8개 KV 헤드 (4배 절감!)',
          'v = W_v(x).view(B, T, 8, d_k)',
          'out = F.scaled_dot_product_attention(q, k, v, is_causal=True, enable_gqa=True)',
          '# HBM KV 복제 제로 + 정확한 인과 마스킹!',
        ],
        challenge: {
          prompt:
            'Llama 3와 Gemma 2가 채택한 GQA(Grouped-Query Attention)가 품질 손실을 거의 내지 않고 KV 캐시를 4–8배 줄이는 비결은?',
          choices: {
            share_kv: '그룹당 여러 Query 헤드가 하나의 Key·Value 헤드를 공유해 다양성을 유지하면서 KV 용량을 H_q / H_kv만큼 줄이기 때문이다',
            drop_v: 'GQA는 Value 행렬 V를 제거하고 Key를 바로 출력으로 재사용하기 때문이다',
            mask_kv: 'GQA는 인과 삼각형 내 과거 토큰의 75%를 마스킹해 버리기 때문이다',
          },
          successFeedback: '정답! 그룹 단위 KV 공유가 MHA 품질과 MQA 메모리 절약의 최적 균형점을 맞춥니다!',
          hintFeedback: 'MHA(32 KV), GQA-8, GQA-4, MQA(1 KV)의 KV VRAM과 Quality Δ를 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          '양방향 마스크는 미래 토큰을 누출하고 MHA는 Batch 64에서 80 GB를 초과합니다(137 GB KV!). 인과 마스크와 GQA를 복구하세요.',
        codeLines: [
          '# 디코더 미래 누수 + MHA KV 캐시 OOM 해결',
          'causal_mask = torch.triu(torch.full((T, T), float("-inf")), diagonal=1)',
          'k = k.repeat_interleave(num_q_heads // num_kv_heads, dim=1)',
          'v = v.repeat_interleave(num_q_heads // num_kv_heads, dim=1)',
          'scores = (q @ k.transpose(-2, -1)) / math.sqrt(d_k) + causal_mask',
          '# 미래 누수 제로 + 4x–8x 더 슬림한 KV 캐시!',
        ],
        challenge: {
          prompt:
            '누수와 OOM 해결: 양방향 MHA가 미래를 누출하고 Batch = 64에서 OOM! 인과, 80 GB 수용, Quality Δ >= -0.5%를 달성하세요.',
          successFeedback: '누수 봉쇄 및 OOM 해소! 인과 GQA가 Batch 64를 80 GB에 안정적으로 수용했습니다.',
          hintFeedback: 'Batch >= 64를 유지하고 인과 마스크 ON 및 GQA-8 또는 GQA-4를 선택하세요.',
        },
      },
      advanced: {
        summary:
          '80 GB H100에서 Batch 128을 돌리면 MHA와 GQA-8은 OOM이 나고 MQA는 -2.4% 품질이 하락합니다. GQA-4(8배 압축)가 정확히 해답입니다!',
        codeLines: [
          '# Staff 80 GB H100 Batch-128 서빙: GQA-4 (32 Q : 4 KV -> 8배 절감)',
          'kv_vram_gb = batch * seq_len * n_layers * 2 * 4 * d_k * 2 / 1e9  # 34.4 GB!',
          'total_vram = kv_vram_gb + 16.0  # 50.4 GB <= 80 GB H100 예산',
          'out = flash_attn_with_kvcache(q, k_cache, v_cache, causal=True)',
          '# MQA -2.4% 저하를 피하면서 Batch 128을 쾌적하게 서빙!',
          'assert total_vram <= 80.0',
        ],
        challenge: {
          prompt:
            'Staff Batch-128 서빙: Batch = 128을 유지하며 80 GB H100에서 GQA OPTIMAL (인과, 80 GB 수용, Quality Δ >= -0.5%)을 달성하세요!',
          successFeedback: 'H100 Batch-128 정복! GQA-4가 KV를 8배 압축(34.4 GB)해 -0.3% 델타로 서빙했습니다.',
          hintFeedback: 'Batch = 128, 인과 ON을 유지하고 MQA 대신 GQA-4(4 KV · 8×)를 고르세요.',
        },
      },
    },
  },
  'kv-cache-memory-bottlenecks': {
    title: 'KV 캐시와 메모리 대역폭 병목',
    summary:
      '3D GPU 루프라인 고원에서 Batch 1 디코딩이 H100 HBM 대역폭에 굶주리는 이유를 확인하고 KV 캐시, 배치화, FP8 양자화를 결합합니다.',
    params: {
      kvCacheOn: {
        label: 'KV 캐시 모드',
        options: { 0: '끄기 (O(N²) 재계산!)', 1: '켜기 (O(N) 캐시 디코드)' },
      },
      kvPrecision: {
        label: 'KV 캐시 정밀도',
        options: { 0: 'FP16 (2바이트)', 1: 'FP8 / INT8 KV (1바이트)' },
      },
      decodeBatch: { label: '디코드 배치 (B)' },
      ctxTokensK: { label: '컨텍스트 길이 (K)' },
    },
    architecture: {
      title: 'H100 루프라인 모델, HBM 대역폭 장벽 및 FP8 KV 캐시 디코딩',
      nodes: {
        weights: { label: '14 GB 가중치 스트림', role: 'B개 배치 요청에 걸쳐 가중치 읽기 분산' },
        kv: { label: 'FP8 KV 캐시 풀', role: 'HBM 바이트 절반 축소 · 최대 배치 2배' },
        roofline: { label: 'H100 루프라인 경사', role: '릿지 포인트 ≈ 295 FLOPs / HBM 바이트' },
        decode: { label: '배치 Tensor Core', role: '처리량 1,600+ tok/s 달성' },
        eval: { label: '80 GB 서빙 관문', role: 'HBM OOM 없는 고속 추론' },
      },
    },
    tiers: {
      basic: {
        summary:
          '과거 K/V를 캐싱하면 O(N²) 재계산이 O(N)이 되지만, 토큰 1개 생성마다 수 GB를 HBM에서 읽어야 하므로 디코딩은 메모리 대역폭 병목에 걸립니다.',
        codeLines: [
          '# 영구 KV 캐시를 활용한 자기회귀 디코드 스텝',
          'k_new, v_new = W_k(x_t), W_v(x_t)       # 새 토큰 t만 투영',
          'k_cache[:, t] = k_new.to(torch.float8_e4m3fn)  # FP8로 HBM 절반!',
          'v_cache[:, t] = v_new.to(torch.float8_e4m3fn)',
          'out = sdpa(W_q(x_t), k_cache[:, :t+1], v_cache[:, :t+1])',
          '# B개 요청을 묶어 가중치 읽기를 B개 토큰으로 분산!',
        ],
        challenge: {
          prompt:
            'H100 GPU에서 단일 요청(Batch = 1) LLM 디코딩이 연산 병목이 아닌 심각한 메모리 대역폭 병목인 이유는 무엇인가요?',
          choices: {
            hbm_wall: '토큰 1개를 생성하려고 수 GB의 전체 가중치 + KV를 HBM에서 읽어 1회 벡터-행렬 곱만 수행해 산술 강도가 ~1 FLOP/Byte(릿지 ~295 대비 극저)이기 때문이다',
            no_matmul: '자기회귀 디코딩은 GPU에서 행렬 곱셈을 전혀 실행하지 않기 때문이다',
            cpu_only: 'KV 캐시 조회마다 매 토큰 호스트 CPU로 데이터를 옮겨야 하기 때문이다',
          },
          successFeedback: '정답! 벡터 1개 곱셈을 위해 14+ GB HBM을 읽는 동안 Tensor Core의 98% 이상이 유휴 상태입니다!',
          hintFeedback: '디코드 배치 = 1로 두고 Arith Int (F/B)와 BANDWIDTH STARVED 상태를 확인하세요!',
        },
      },
      intermediate: {
        summary:
          'KV 캐시가 꺼지면 8K 디코드가 과거 전체를 재계산해 ~20 tok/s로 추락합니다! KV 캐시 ON + Batch >= 16으로 1,200 tok/s를 돌파하세요.',
        codeLines: [
          '# KV 캐시 + 연속 배치화로 1,200 tok/s 돌파',
          'past_key_values = StaticCache(max_batch_size=32, max_cache_len=8192)',
          'for step in range(max_new_tokens):',
          '    logits = model(next_tokens, past_key_values=past_key_values, use_cache=True)',
          '    next_tokens = sample(logits[:, -1])',
          '# O(N^2) 접두사 재계산을 없애고 HBM 대역폭을 효율 활용!',
        ],
        challenge: {
          prompt:
            'O(N²) 재계산 해결: 8K에서 KV 캐시가 OFF! 캐시를 켜고 배치를 키워 80 GB 내 Throughput >= 1,200 tok/s를 달성하세요.',
          successFeedback: '처리량 해방! KV 캐시와 배치화가 80 GB 내에서 디코드 속도를 비약적으로 끌어올렸습니다.',
          hintFeedback: 'Context >= 8K를 유지하고 KV 캐시 켜기, 디코드 배치 >= 16으로 높이세요.',
        },
      },
      advanced: {
        summary:
          '80 GB H100 32K 컨텍스트에서 Batch 1은 대역폭 기아(~180 tok/s), FP16 Batch 32는 OOM(81 GB)! FP8 KV + Batch 32–48로 ROOFLINE OPTIMAL에 도달하세요.',
        codeLines: [
          '# Staff 32K 장문맥 서빙: FP8 KV 캐시 + Batch 32–48',
          'engine = AsyncLLMEngine(model="llama-3-8b", kv_cache_dtype="fp8",',
          '                        max_model_len=32768, max_num_seqs=48)',
          '# FP8 KV가 32K 캐시를 67 GB -> 33.5 GB로 반감 (80 GB 수용!)',
          '# 처리량이 ~180 tok/s (B=1) -> ~2,000+ tok/s로 도약!',
          'assert total_vram_gb <= 80.0 and throughput_tok_s >= 1600',
        ],
        challenge: {
          prompt:
            'Staff 32K 루프라인 튜닝: Context = 32K를 유지하며 ROOFLINE OPTIMAL (FP8 KV, <= 80 GB, Throughput >= 1,600 tok/s)을 달성하세요!',
          successFeedback: '루프라인 최적! FP8 KV가 80 GB 내 배치 용량을 2배로 넓혀 32K에서 1,600 tok/s를 돌파했습니다!',
          hintFeedback: 'Context = 32K, KV 캐시 ON을 유지하고 FP8 KV 선택 후 Batch ~28–48(<= 80 GB)로 맞추세요.',
        },
      },
    },
  },
  'flash-attention-sram': {
    title: 'FlashAttention 타일링과 SRAM',
    summary:
      '느린 HBM에서 고속 온칩 3D SRAM 스테이지로 Q/K/V 타일을 흘려 온라인 안전 소프트맥스를 수행해 32K의 O(N²) HBM OOM을 해결합니다.',
    params: {
      kernelType: {
        label: '어텐션 커널',
        options: { 0: '표준 (HBM N×N!)', 1: 'FlashAttention-2 (SRAM 타일)' },
      },
      tileSize: {
        label: 'SRAM 블록 타일',
        options: { 0: '소형 (32×32 · 48 KB)', 1: '최적 (128×64 · 144 KB)', 2: '과대 (256×256 · 스필!)' },
      },
      seqLenK: { label: '시퀀스 길이 (K)' },
      causalSkip: {
        label: '인과 블록 스킵',
        options: { 0: '전체 밀집 그리드', 1: '인과 블록 스킵 (~2×)' },
      },
    },
    architecture: {
      title: 'IO 인식 FlashAttention-2: HBM ↔ 온칩 SRAM 타일링 및 온라인 Softmax',
      nodes: {
        hbm: { label: 'HBM3 (3.35 TB/s)', role: 'O(N) Q, K, V만 보관 — N×N은 절대 미기록!' },
        sram: { label: 'SM SRAM (19 TB/s)', role: '128×64 타일이 192 KB 예산 안에 깔끔 수용' },
        softmax: { label: '온라인 Softmax (m, l)', role: 'K/V 블록 간 정확한 스트리밍 재스케일링' },
        out: { label: '퓨즈드 O 누산기', role: '레지스터 합산 후 HBM에 O(N) 단 1회 기록' },
        eval: { label: '32K IO 인식 관문', role: '7배 고속화 및 128배 HBM 메모리 절감' },
      },
    },
    tiers: {
      basic: {
        summary:
          '표준 어텐션은 거대한 N×N 행렬을 느린 HBM에 씁니다. FlashAttention은 고속 온칩 SRAM 안에서 타일링 + 온라인 Softmax를 융합해 O(N)으로 정확 계산합니다.',
        codeLines: [
          '# FlashAttention-2 온라인 안전 소프트맥스 타일 루프 (개념)',
          'for k_blk, v_blk in tile_kv(K, V, block_n=64):   # SRAM으로 로드',
          '    s_ij = (q_blk @ k_blk.T) / math.sqrt(d_k)    # SRAM 밖으로 미유출!',
          '    m_new = torch.maximum(m_i, s_ij.max(-1).values)',
          '    o_i = o_i * torch.exp(m_i - m_new) + torch.exp(s_ij - m_new) @ v_blk',
          '    l_i, m_i = l_i * torch.exp(m_i - m_new) + p_sum, m_new',
        ],
        challenge: {
          prompt:
            'FlashAttention이 표준 어텐션을 전혀 근사하지 않고도 O(N²) HBM 메모리 병목을 제거할 수 있는 이유는 무엇인가요?',
          choices: {
            online_tile: 'Q, K, V를 고속 온칩 SRAM에 블록 타일링하고 실행 최댓값 m과 합 l을 추적하는 온라인 Softmax로 N×N을 HBM에 쓰지 않기 때문이다',
            drop_tokens: '내적 계산 전에 Key 토큰의 90%를 무작위로 버리기 때문이다',
            int2_approx: 'Softmax를 정규화 없는 선형 ReLU 층으로 근사하기 때문이다',
          },
          successFeedback: '정답! 온라인 안전 소프트맥스 재스케일링으로 O(N) HBM에서도 수학적 100% 정확도를 지킵니다!',
          hintFeedback: '16K–32K에서 표준(HBM N×N!)과 FlashAttention-2를 전환하며 Attn HBM이 100배 줄어드는 걸 확인하세요!',
        },
      },
      intermediate: {
        summary:
          '16K 표준 어텐션은 HBM에 34.4 GB의 N×N 행렬을 생성합니다! FlashAttention-2와 최적 128×64 타일로 1 GB 미만까지 줄이세요.',
        codeLines: [
          '# PyTorch 2+ SDPA는 FlashAttention-2 커널을 자동 실행',
          'from torch.nn.attention import SDPBackend, sdpa_kernel',
          'with sdpa_kernel(SDPBackend.FLASH_ATTENTION):',
          '    out = F.scaled_dot_product_attention(q, k, v, is_causal=True)',
          '# 16K Attn HBM: 34.4 GB -> 0.54 GB (64배 경량 & 3.8배+ 가속)!',
          'assert out.shape == q.shape',
        ],
        challenge: {
          prompt:
            '16K HBM OOM 해결: 표준 어텐션이 34.4 GB를 소모! Seq >= 16K 유지, Attn HBM <= 1.0 GB, 스필 제로, Speedup >= 3.5×를 달성하세요.',
          successFeedback: 'HBM OOM 제거! FlashAttention-2가 근사 없이 34.4 GB를 0.54 GB로 압축했습니다.',
          hintFeedback: '시퀀스 >= 16K를 유지하고 FlashAttention-2와 최적(128×64) 타일을 선택하세요.',
        },
      },
      advanced: {
        summary:
          '32K에서 표준 커널은 137.4 GB로 폭주하고 256×256 과대 타일은 192 KB SM SRAM을 넘칩니다. FlashAttention-2 + 128×64 + 인과 블록 스킵을 조합하세요!',
        codeLines: [
          '# Staff 32K FlashAttention-2: 128x64 SRAM 타일 + 인과 블록 스킵',
          'from flash_attn import flash_attn_func',
          '# 최적 128x64 블록은 144 KB <= 192 KB H100 SRAM에 수용 (스필 0)',
          'out = flash_attn_func(q, k, v, causal=True)  # 상삼각 50% 블록 스킵!',
          '# 32K 컨텍스트: 137.4 GB -> 1.07 GB (128배 경량) & 7.0배 가속!',
          'assert not sram_spill and speedup >= 6.5',
        ],
        challenge: {
          prompt:
            'Staff 32K 커널 튜닝: Seq = 32K를 유지하며 HBM OOM과 SRAM 스필을 FLASH-2 OPTIMAL (Attn HBM <= 1.5 GB, Speedup >= 6.5×)로 수정하세요!',
          successFeedback: 'Flash-2 최적 달성! 128×64 SRAM 타일링 + 인과 스킵으로 128배 메모리 절감과 7.0배 가속을 기록했습니다!',
          hintFeedback: '시퀀스 = 32K를 유지하고 FlashAttention-2, 최적(128×64), 인과 블록 스킵을 모두 선택하세요.',
        },
      },
    },
  },
};
