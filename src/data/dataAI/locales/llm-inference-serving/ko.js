export default {
  'prefill-vs-decode': {
    title: '프리필 대 디코드 구간',
    summary:
      '3D GPU 루프라인을 올라갑니다: 연산 병목 프롬프트 프리필(TTFT)과 HBM 대역폭 병목 디코드(TPOT)를 대조하고, 프리픽스 캐시와 분리 배치로 간섭을 제거합니다.',
    params: {
      serveArch: {
        label: '프리필 / 디코드 아키텍처',
        options: { 0: '혼합 비청크 (디코드 지연!)', 1: '청크 프리필 (공유 GPU)', 2: '프리필 / 디코드 분리 배치' },
      },
      batchSize: { label: '디코드 배치 크기 (B)' },
      promptLenK: { label: '프롬프트 길이 (K 토큰)' },
      prefixCache: {
        label: '프리픽스 KV 캐시',
        options: { 0: '꺼짐 (프롬프트 재계산)', 1: '프리픽스 KV 캐시 적중' },
      },
    },
    architecture: {
      title: '분리형 LLM 서빙: 프리픽스 캐시 프리필 풀 → RDMA KV 전송 → 배치 디코드 풀',
      nodes: {
        prefill: { label: '연산 프리필 풀', role: '프롬프트 GEMM으로 Tensor Core 포화' },
        cache: { label: '프리픽스 KV 캐시', role: '공유 시스템 프롬프트 재계산 생략' },
        split: { label: 'RDMA KV 전송', role: 'TTFT 급증으로부터 디코드 TPOT 격리' },
        decode: { label: '배치 디코드 풀', role: 'B개 스트림에 걸쳐 HBM 가중치 읽기 상각' },
        eval: { label: '루프라인 SLA 게이트', role: 'TTFT <= 350ms · TPOT <= 20ms · 고가동' },
      },
    },
    tiers: {
      basic: {
        summary:
          'LLM 추론은 정반대 두 구간으로 나뉩니다: 프리필은 병렬 GEMM 연산 병목이며, 디코드는 매 토큰마다 전체 가중치를 HBM에서 읽는 메모리 대역폭 병목입니다.',
        codeLines: [
          '# 루프라인 연산 강도: Prefill (GEMM) vs Decode (GEMV)',
          'prefill_ai = (2 * prompt_len * d * d) / (2 * d * d)  # ~prompt_len (연산!)',
          'decode_ai  = (2 * batch_size * d * d) / (2 * d * d)   # ~batch_size (대역폭!)',
          'ttft_ms = prefill_flops / gpu_peak_tflops',
          'tpot_ms = (weight_bytes + kv_bytes) / hbm_bandwidth_gbps',
          '# 배칭으로 디코드 AI를 높이고 프리픽스 캐시와 분리로 SLA를 지킵니다!',
        ],
        challenge: {
          prompt:
            '단일 요청 자기회귀 LLM 디코딩(배치 B = 1)이 Tensor Core FLOPs가 아닌 GPU HBM 메모리 대역폭에 강하게 묶이는 이유는 무엇인가요?',
          choices: {
            bw_bound_decode: '토큰 1개를 생성할 때마다 전체 모델 가중치와 KV 캐시를 HBM에서 읽어 단 한 번의 벡터-행렬 곱을 수행하므로 Tensor Core가 ~90% 유휴하기 때문',
            cpu_bound: '토큰 생성이 GPU 메모리 없이 호스트 CPU에서만 돌아가기 때문',
            no_kv_read: '프리필 이후 디코드는 HBM에서 모델 가중치를 다시 읽지 않기 때문',
          },
          successFeedback: '정확합니다! 단일 토큰마다 수십억 바이트의 가중치를 스트리밍해 B=1 디코드는 철저히 HBM 대역폭 병목입니다!',
          hintFeedback: '3D 루프라인에서 배치 B = 1(MEM-BW STARVED!)과 B = 16+를 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          '혼합 비청크 B=1은 GPU 활용률 19%에 머물고 TPOT가 55.6 ms로 막힙니다! 배치 >= 8로 올리고 청크 프리필 또는 분리 배치를 켜세요.',
        codeLines: [
          '# 배칭으로 HBM 읽기를 상각하고 프리필 디코드 멈춤 해소',
          'engine = ServingEngine(mode="chunked_prefill", max_num_seqs=16)',
          'assert decode_batch_size >= 8  # 연산 강도를 루프라인 능선으로 상승!',
          'assert tpot_ms <= 25.0 and gpu_util_pct >= 45',
          '# 토큰 간 지연을 매끄럽게 하고 GPU 활용률을 3배로 높입니다!',
          'print(f"TPOT={tpot_ms}ms, Util={gpu_util_pct}%")',
        ],
        challenge: {
          prompt:
            'HBM 기아 탈출: 혼합 B=1이 55.6 ms TPOT에 막혔습니다! Batch >= 8, TPOT <= 25 ms, GPU Util >= 45%를 달성하세요.',
          successFeedback: '루프라인 등반 성공! 배칭 + 무지연 프리필로 TPOT를 25 ms 아래로 낮췄습니다.',
          hintFeedback: '청크 프리필 또는 분리 배치를 선택하고 디코드 배치를 8 이상으로 올리세요.',
        },
      },
      advanced: {
        summary:
          '16K 프롬프트를 비청크 B=1로 처리하면 TTFT 2,000 ms 초과·TPOT 78.4 ms에 달합니다! Prompt >= 16K를 유지하고 분리 배치 + 프리픽스 KV + Batch >= 12로 ROOFLINE OPTIMAL을 달성하세요.',
        codeLines: [
          '# Staff 16K 프롬프트 분리 프리필/디코드 + 프리픽스 KV 캐시',
          'prefill_pool = PrefillWorkers(prefix_cache=True, chunk_size=512)',
          'decode_pool  = DecodeWorkers(target_batch=16, rdma_kv_import=True)',
          'assert prompt_k >= 16 and ttft_ms <= 350 and tpot_ms <= 20',
          'assert status == "ROOFLINE OPTIMAL"',
          '# 16K 프롬프트 236ms TTFT · 12.6ms TPOT · 62% GPU 활용!',
        ],
        challenge: {
          prompt:
            'Staff 16K 루프라인: Prompt >= 16K를 유지한 채 ROOFLINE OPTIMAL(TTFT <= 350 ms, TPOT <= 20 ms)을 달성하세요!',
          successFeedback: '루프라인 완전 정복! 분리 풀 + 프리픽스 KV + B>=12로 16K 프롬프트를 236 ms / 12.6 ms에 제압했습니다!',
          hintFeedback: 'Prompt >= 16K를 유지하고 프리필/디코드 분리 배치, 프리픽스 KV 적중, 배치 >= 12를 선택하세요.',
        },
      },
    },
  },
  'quantization-fp8-int4': {
    title: '양자화 (FP8 / INT8 / INT4 / AWQ)',
    summary:
      '70B LLM을 140 GB FP16에서 단일 80 GB H100으로 줄여 3.4× 가속합니다: 활성화 이상치 스파이크, AWQ 상위 1% 스케일링, Group-128, FP8 KV 캐시를 탐구합니다.',
    params: {
      quantScheme: {
        label: '가중치 양자화 기법',
        options: { 0: 'FP16 기준선 (140 GB)', 1: '단순 텐서 INT4 (붕괴!)', 2: 'FP8 W8A8 (H100 TensorCore)', 3: 'AWQ INT4 Group-128' },
      },
      groupSize: {
        label: '스케일 세분도',
        options: { 0: '텐서 단위 (거침)', 1: 'Group-128 미세 스케일' },
      },
      outlierProtect: {
        label: '이상치 보호',
        options: { 0: '꺼짐 (이상치 클리핑!)', 1: 'AWQ 핵심 1% / SmoothQuant' },
      },
      kvQuant: {
        label: 'KV 캐시 정밀도',
        options: { 0: 'FP16 KV 캐시', 1: 'FP8 KV 캐시 (2× 배치)' },
      },
    },
    architecture: {
      title: '프로덕션 양자화 스택: 활성화 프로파일 → AWQ 1% 스케일 → Group-128 + FP8 KV',
      nodes: {
        calib: { label: '활성화 프로파일러', role: '극단적 진폭의 상위 1% 이상치 채널 탐지' },
        salient: { label: 'AWQ 채널 스케일', role: '4비트 반올림 전 W·s, X/s 등가 스케일링' },
        group: { label: 'Group-128 INT4', role: '70B 가중치를 140 GB → 39.5 GB로 압축' },
        kernel: { label: 'Marlin + FP8 KV', role: '융합 역양자화 GEMM + 2배 KV 용량' },
        eval: { label: '3.39× · +0.6% PPL', role: '단일 H100에 사실상 무손실로 70B 탑재' },
      },
    },
    tiers: {
      basic: {
        summary:
          '디코드 속도는 HBM에서 읽는 가중치 바이트 수에 반비례합니다. FP8 또는 AWQ INT4는 1% 핵심 이상치 채널을 보호하며 70B를 단일 80 GB GPU에 수납합니다.',
        codeLines: [
          '# 활성화 인식 가중치 양자화(AWQ) + FP8 KV 캐시',
          's = activation_rms.pow(alpha)           # 상위 1% 핵심 채널 보호',
          'W_scaled = W * s                        # 등가식: (W*s) @ (X/s) == W @ X',
          'W_q, scales = quantize_group128_int4(W_scaled)',
          'out = marlin_fused_w4a16_gemm(X / s, W_q, scales)',
          '# 39.5 GB VRAM · 3.39x 디코드 가속 · 퍼플렉시티 단 +0.6%!',
        ],
        challenge: {
          prompt:
            '단순 텐서 단위 INT4가 퍼플렉시티를 +28.5% 붕괴시키는 반면 AWQ가 4비트에서 FP16에 근접한 정확도를 지키는 이유는 무엇인가요?',
          choices: {
            protect_outliers: '큰 활성화 이상치가 지나는 ~1% 핵심 채널을 찾아내 미세한 Group-128 스케일로 사전 스케일링한 뒤 반올림하기 때문',
            round_zero: '절댓값이 1.0보다 큰 모든 가중치를 0으로 만들기 때문',
            skip_scales: '모든 스케일 인자를 제거해 단일 정수 격자를 공유하기 때문',
          },
          successFeedback: '정확합니다! 활성화 핵심 1% 채널만 보호해도 4비트 정확도 붕괴를 완벽히 막을 수 있습니다!',
          hintFeedback: '단순 텐서 INT4(+28.5% PPL!)와 AWQ INT4 Group-128(+0.6% PPL)을 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          'FP16 70B는 140 GB(GPU 2장+)가 필요합니다! FP8 W8A8 또는 이상치 보호 AWQ INT4 Group-128로 1×80 GB H100에 수납하고 PPL <= 1.5%를 유지하세요.',
        codeLines: [
          '# < 1.5% PPL 손실로 70B를 단일 80GB H100에 서빙',
          'llm = vLLM(model="Llama-70B-AWQ", quantization="awq_marlin",',
          '           kv_cache_dtype="fp8", tensor_parallel_size=1)',
          'assert vram_gb <= 80.0 and ppl_degrade_pct <= 1.5',
          '# GPU 수를 절반으로 줄이며 대역폭 병목 디코드를 가속합니다!',
          'print(f"Single H100 Fit: {vram_gb} GB")',
        ],
        challenge: {
          prompt:
            '1×80 GB GPU에 70B 탑재: FP16은 140 GB가 필요했습니다! 1×80GB = FITS 및 PPL Loss <= 1.5%를 달성하세요.',
          successFeedback: '단일 GPU 70B 서빙 성공! 거의 무손실로 VRAM을 80 GB 미만으로 줄였습니다.',
          hintFeedback: 'FP8 W8A8 또는 AWQ INT4 Group-128(Group-128 + AWQ 핵심 1% 켜짐)을 선택하세요.',
        },
      },
      advanced: {
        summary:
          '보호 없는 단순 INT4는 퍼플렉시티를 +28.5% 붕괴시킵니다! AWQ INT4 Group-128 + 미세 스케일 + AWQ 핵심 1% + FP8 KV로 QUANT OPTIMAL(3.39×, <= 45 GB, <= 1% PPL)에 도달하세요.',
        codeLines: [
          '# Staff 3.4x 단일 GPU 70B 양자화 스택 (AWQ + Group-128 + FP8 KV)',
          'cfg = QuantConfig(method="awq", bits=4, group_size=128, salient_pct=1.0)',
          'engine = Engine(weights=quantize(model_70b, cfg), kv_dtype="fp8")',
          'assert vram_gb <= 45.0 and ppl_degrade_pct <= 1.0 and decode_speedup >= 3.0',
          '# 39.5 GB VRAM · 3.39x 가속 · +0.6% PPL · QUANT OPTIMAL!',
          'assert status == "QUANT OPTIMAL"',
        ],
        challenge: {
          prompt:
            'Staff 4비트 마스터: +28.5% 이상치 붕괴를 QUANT OPTIMAL(VRAM <= 45 GB, Speed >= 3.0×, PPL <= 1.0%)로 복구하세요!',
          successFeedback: '4비트 서빙 완성! AWQ Group-128 + 핵심 보호 + FP8 KV로 39.5 GB, 3.39×, +0.6% PPL을 달성했습니다!',
          hintFeedback: 'AWQ INT4 Group-128, Group-128 미세 스케일, AWQ 핵심 1%, FP8 KV 캐시를 모두 선택하세요.',
        },
      },
    },
  },
  'continuous-batching': {
    title: '연속 / 인플라이트 배칭',
    summary:
      '3D GPU 레인이 빈틈없이 채워지는 모습을 확인합니다: 정적 배칭의 68% 유휴 버블을 이터레이션 축출과 청크 프리필로 교체해 2,840+ tok/s · 24 ms P99를 달성합니다.',
    params: {
      schedulerMode: {
        label: '배치 스케줄러 모드',
        options: { 0: '정적 배칭 (최장 완료 대기!)', 1: '연속 이터레이션 배칭' },
      },
      chunkedPrefill: {
        label: '청크 프리필 병행',
        options: { 0: '꺼짐 (프리필이 디코드 차단!)', 1: '청크 프리필 (512-tok)' },
      },
      maxBatchTokens: { label: '이터레이션당 최대 배치 토큰' },
      reqSkew: {
        label: '출력 길이 분포',
        options: { 0: '균일한 길이', 1: '10× 길이 편차 (50 vs 500 tok)' },
      },
    },
    architecture: {
      title: '인플라이트 연속 배칭: 이터레이션 즉시 축출 + 512-Tok 청크 프리필',
      nodes: {
        queue: { label: '10× 편차 요청 큐', role: '50-tok 단문과 500-tok 장문 스트림 혼재' },
        iter: { label: '이터레이션 스케줄러', role: '매 스텝 EOS 슬롯을 즉각 회수하고 보충' },
        chunk: { label: '청크 프리필', role: '512-tok 프리필 청크를 활성 디코드에 합승' },
        slot: { label: '4096 토큰 예산', role: 'P99 급증 없이 GPU 연산을 완전 포화' },
        eval: { label: '2,841 t/s · 24ms P99', role: '버블 6% · 정적 배칭 대비 6.7× 처리량' },
      },
    },
    tiers: {
      basic: {
        summary:
          '정적 배칭은 가장 느린 요청의 EOS를 기다려 68%가 유휴합니다. 연속 배칭은 매 토큰 스텝마다 끝난 슬롯을 회수하고 대기 요청을 즉시 투입합니다.',
        codeLines: [
          '# 이터레이션 단위 연속 배칭 + 청크 프리필 루프',
          'while active_reqs or waiting_queue:',
          '    active_reqs = [r for r in active_reqs if not r.finished]  # 즉시 회수!',
          '    batch = pack_decode_plus_prefill_chunks(active_reqs, waiting_queue, budget=4096)',
          '    next_tokens = model.step_ragged_batch(batch)',
          '# 68% 정적 패딩 버블 제거 -> 6.7x 높은 처리량!',
        ],
        challenge: {
          prompt:
            '편차가 큰 실제 LLM 트래픽에서 연속(인플라이트) 배칭이 정적 배칭보다 5~8× 높은 처리량을 내는 이유는 무엇인가요?',
          choices: {
            slot_evict: '단일 토큰 이터레이션 단위로 스케줄링해 EOS가 끝난 시퀀스를 즉시 축출하고 대기 요청을 장벽 없이 투입하기 때문',
            pad_all: '모든 짧은 요청을 최대 컨텍스트 길이까지 더미 토큰으로 채우기 때문',
            one_by_one: 'GPU가 엄격히 FIFO 순으로 한 번에 1개 요청만 처리하게 하기 때문',
          },
          successFeedback: '정확합니다! 이터레이션 단위 축출이 꼬리 유휴 버블을 완전히 없앱니다!',
          hintFeedback: '정적 배칭(버블 68%!)과 연속 이터레이션 배칭(6%)을 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          '10× 편차 부하의 정적 배칭은 68% 슬롯을 낭비하며 466 tok/s에 그칩니다! 연속 배칭을 켜서 버블 <= 20% 및 처리량 >= 2,000 t/s를 달성하세요.',
        codeLines: [
          '# 정적 배치 웨이브를 이터레이션 스케줄링으로 교체',
          'scheduler = ContinuousBatchScheduler(max_num_batched_tokens=2048)',
          'for step in engine_loop:',
          '    scheduler.evict_eos_and_admit_waiting()',
          'assert bubble_waste_pct <= 20 and throughput_tok_s >= 2000',
          '# 편차 트래픽 처리량을 즉시 5배 이상 끌어올립니다!',
        ],
        challenge: {
          prompt:
            '정적 버블 제거: 68% 슬롯이 낭비되었습니다! 연속 배칭으로 Waste <= 20% 및 Throughput >= 2,000 t/s를 달성하세요.',
          successFeedback: '정적 버블 제거 완료! 연속 스케줄러가 2,300 tok/s를 돌파했습니다.',
          hintFeedback: '배치 스케줄러 모드를 연속 이터레이션 배칭으로 바꾸세요.',
        },
      },
      advanced: {
        summary:
          '정적 배칭 + 비청크 + 512 예산은 284 tok/s · P99 145 ms에 묶입니다! 연속 배칭 + 청크 프리필 + 2048~6144 예산으로 BATCHING OPTIMAL을 달성하세요.',
        codeLines: [
          '# Staff vLLM / Sarathi-Serve 프로덕션 스케줄러 튜닝',
          'cfg = EngineArgs(enable_chunked_prefill=True, max_num_batched_tokens=4096)',
          '# 512-tok 프리필 청크를 활성 디코드 스트림에 자연스럽게 합승!',
          'assert bubble_waste_pct <= 8 and p99_itl_ms <= 30.0',
          'assert throughput_tok_s >= 2500',
          '# 2,841 tok/s · 24.0 ms P99 ITL · 버블 6% · BATCHING OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Staff 스케줄러 마스터: 145 ms 멈춤과 284 t/s를 BATCHING OPTIMAL(Throughput >= 2,500 t/s, P99 ITL <= 30 ms)로 복구하세요!',
          successFeedback: '연속 배칭 완전 정복! 청크 프리필 + 2048~6144 예산으로 2,841 t/s · 24 ms P99를 달성했습니다!',
          hintFeedback: '연속 이터레이션 배칭, 청크 프리필(512-tok), 최대 배치 토큰 2048~6144를 선택하세요.',
        },
      },
    },
  },
  'paged-attention': {
    title: 'PagedAttention 및 블록 테이블',
    summary:
      'OS 가상 메모리 방식의 3D 블록 테이블이 16토큰 KV 페이지를 비연속 HBM에 배치해 68% 단편화를 3.5%로 줄이고 Copy-on-Write로 프리픽스를 공유하는 과정을 봅니다.',
    params: {
      kvAllocMode: {
        label: 'KV 캐시 할당기',
        options: { 0: '연속 최대 길이 예약 (68% 낭비!)', 1: 'PagedAttention 가상 블록' },
      },
      blockSizeTok: {
        label: 'KV 페이지 크기',
        options: { 0: '16토큰 / 페이지 (낭비 3.5%)', 1: '256토큰 / 페이지 (낭비 24%)' },
      },
      prefixCow: {
        label: 'Copy-on-Write 프리픽스 공유',
        options: { 0: '꺼짐 (프롬프트 중복)', 1: '켜짐 (참조 카운트 공유 페이지)' },
      },
      concurrentReqs: { label: '동시 활성 요청 수' },
    },
    architecture: {
      title: 'vLLM PagedAttention: 논리 KV 블록 → 블록 테이블 → 비연속 물리 HBM + CoW',
      nodes: {
        logical: { label: '논리 KV 뷰', role: '요청별 연속 토큰 인덱스 공간' },
        table: { label: '요청 블록 테이블', role: '논리 페이지 i를 물리 HBM 프레임에 매핑' },
        pool: { label: '16-Tok 물리 풀', role: '온디맨드 할당 · 내부 단편화 3.5%' },
        cow: { label: '프리픽스 CoW', role: '공유 시스템 프롬프트 참조 카운트 재사용' },
        eval: { label: '최대 122배치 (5.5×)', role: '외부 단편화 0 · 프리픽스 42% 절감' },
      },
    },
    tiers: {
      basic: {
        summary:
          'PagedAttention은 OS 가상 페이징을 KV 캐시에 적용해 고정 16토큰 블록을 HBM 곳곳에 필요 시 할당함으로써 메모리 낭비를 68%에서 4% 미만으로 줄입니다.',
        codeLines: [
          '# PagedAttention: OS 가상 페이징 + Copy-on-Write 프리픽스 블록',
          'block_table[req_id] = [phys_shared_p0, phys_shared_p1, alloc_free_block()]',
          'for logical_blk, phys_id in enumerate(block_table[req_id]):',
          '    k_blk, v_blk = physical_kv_pool[phys_id]  # 비연속 개더!',
          '    attn_out = paged_attention_kernel(q, k_blk, v_blk)',
          '# KV 단편화를 68% -> 3.5%로 줄이고 5.5x 큰 배치를 가능케 합니다!',
        ],
        challenge: {
          prompt:
            'PagedAttention이 연속 사전 할당의 ~68% KV 캐시 메모리 낭비를 제거하는 핵심 원리는 무엇인가요?',
          choices: {
            virtual_pages: 'KV 캐시를 작은 고정 크기 페이지로 나누고 논리-물리 블록 테이블로 온디맨드 할당해 예약 꼬리와 외부 단편화를 없애기 때문',
            shrink_heads: '서빙 전 트랜스포머 어텐션 헤드의 70%를 삭제하기 때문',
            disk_swap: '모든 토큰의 KV 벡터를 GPU HBM 대신 SSD에 저장하기 때문',
          },
          successFeedback: '정확합니다! 가상 블록 테이블이 단편화를 없애고 Copy-on-Write 프리픽스 공유까지 열어줍니다!',
          hintFeedback: '연속 최대 길이 예약(낭비 68%!)과 PagedAttention 가상 블록(3.5%)을 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          '연속 할당은 최대 22에서 막혀 32 동시 요청에서 OOM이 납니다! PagedAttention(16-tok 페이지)으로 전환해 Healthy 및 낭비 <= 5%를 달성하세요.',
        codeLines: [
          '# 연속 사전 할당 -> PagedAttention (16-tok 페이지) 전환',
          'kv_mgr = PagedBlockManager(block_size=16, num_gpu_blocks=4096)',
          'for req in active_32_reqs:',
          '    kv_mgr.allocate_on_demand(req)  # 필요한 16-tok 프레임만 할당',
          'assert not kv_oom and frag_waste_pct <= 5.0',
          '# 동일 GPU VRAM에서 최대 배치를 22 -> 84+로 끌어올립니다!',
        ],
        challenge: {
          prompt:
            '연속 KV OOM 해결: 32요청이 22슬롯을 넘쳤습니다! PagedAttention으로 KV Pool = Healthy 및 Waste <= 5%를 달성하세요.',
          successFeedback: 'KV 단편화 해결! 16토큰 가상 프레임이 32요청을 3.5% 낭비로 깔끔히 수용했습니다.',
          hintFeedback: 'KV 캐시 할당기를 PagedAttention 가상 블록으로 바꾸세요(16토큰/페이지 유지).',
        },
      },
      advanced: {
        summary:
          '96 동시 에이전트는 연속 할당과 256토큰 대용량 페이지 모두 OOM을 일으킵니다! 동시 요청 >= 96을 유지하고 PagedAttention + 16-Tok + Copy-on-Write로 PAGED OPTIMAL을 달성하세요.',
        codeLines: [
          '# Staff 96 에이전트 고동시성 KV 풀 (16-Tok + 프리픽스 CoW)',
          'cfg = CacheConfig(block_size=16, enable_prefix_caching=True)',
          'pool = PagedKVPool(cfg)  # 공유 4K 시스템 프롬프트 참조 카운트 재사용',
          'assert concurrent_reqs >= 96 and max_batch >= 120 and frag_waste <= 4.0',
          '# 최대 122배치 · 단편화 3.5% · 프리픽스 42% 절감 · PAGED OPTIMAL!',
          'assert status == "PAGED OPTIMAL"',
        ],
        challenge: {
          prompt:
            'Staff 96 에이전트 동시성: 동시 요청 >= 96을 유지한 채 PAGED OPTIMAL(Healthy, Frag Waste <= 4%)을 달성하세요!',
          successFeedback: 'PagedAttention 완전 정복! 16토큰 프레임 + CoW 프리픽스 공유로 122 동시 에이전트를 안정 지원합니다!',
          hintFeedback: '동시 요청 >= 96을 유지하고 PagedAttention, 16토큰/페이지, Copy-on-Write를 모두 켜세요.',
        },
      },
    },
  },
  'speculative-decoding': {
    title: '투기적 디코딩 및 검증',
    summary:
      '빠른 3D 드래프트 모델이 제안한 γ 토큰을 타깃 모델이 단 1회 병렬 순전파로 검증합니다: 수락률 α와 앞보기 γ를 튜닝해 2.76× 무손실 가속을 달성합니다.',
    params: {
      draftPolicy: {
        label: '드래프트 제안 모델',
        options: { 0: '없음 (자기회귀 1.0×)', 1: '비정렬 약 드래프트 (α = 0.25)', 2: '정렬 소형 / EAGLE (α = 0.82)' },
      },
      gammaK: { label: '투기적 앞보기 길이 (γ)' },
      exactVerify: {
        label: '검증 샘플링',
        options: { 0: '탐욕 근사 (분포 왜곡!)', 1: '정확 수정 거절 샘플링' },
      },
    },
    architecture: {
      title: '무손실 투기 디코딩: 빠른 드래프트 γ → 1회 병렬 타깃 검증 → 정확 거절 샘플링',
      nodes: {
        draft: { label: '정렬 드래프트 (γ=5)', role: '소형/EAGLE 헤드가 5토큰을 빠르게 제안' },
        target: { label: '1× 병렬 타깃 검증', role: '단 1회 HBM 스윕으로 γ+1 위치 동시 평가' },
        verify: { label: '정확 거절 게이트', role: '확률 min(1, p/q) 수락 — 품질 왜곡 0%' },
        bonus: { label: '무료 보너스 토큰', role: '스텝당 기대 3.87토큰 출력' },
        eval: { label: '2.76× 무손실 가속', role: '원본 타깃 분포 p(x) 수학적 완전 보존' },
      },
    },
    tiers: {
      basic: {
        summary:
          '투기적 디코딩은 디코드 시 남는 Tensor Core 연산력을 활용합니다: 작은 드래프트가 γ 토큰을 제안하면 큰 타깃이 1회 병렬 패스와 정확 거절 샘플링으로 검증합니다.',
        codeLines: [
          '# 정확 수정 거절 샘플링 기반 무손실 투기적 디코딩',
          'draft_toks, q = draft_model.propose(ctx, gamma=5)',
          'p = target_model.forward_parallel(ctx + draft_toks)  # 1회 HBM 스윕!',
          'for x_i, p_i, q_i in zip(draft_toks, p, q):',
          '    if rand() < min(1.0, p_i[x_i] / q_i[x_i]): accept(x_i)',
          '    else: emit(sample(norm(relu(p_i - q_i)))); break  # 정확한 p(x)!',
        ],
        challenge: {
          prompt:
            '투기적 디코딩이 수학적 품질 저하 0%로 70B LLM을 2.5~3× 가속할 수 있는 이유는 무엇인가요?',
          choices: {
            parallel_verify: 'γ개 드래프트 토큰 병렬 검증이 토큰 1개와 동일한 HBM 가중치 스윕에 편승하고, 수정 거절 샘플링이 정확한 타깃 분포 p(x)를 보장하기 때문',
            lower_precision: '매 스텝 타깃 모델을 1비트 이진 가중치로 변환하기 때문',
            skip_target: '중간 확인 없이 100토큰마다 한 번만 타깃 모델을 실행하기 때문',
          },
          successFeedback: '정확합니다! 병렬 검증으로 유휴 Tensor Core를 채우고 수정 거절 샘플링으로 p(x)를 완벽히 보존합니다!',
          hintFeedback: '자기회귀 1.0×와 정렬 소형 / EAGLE γ=5 + 정확 거절(2.76× 무손실)을 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          '자기회귀 디코딩은 1.0×에 묶여 있습니다! 정렬 드래프트와 정확 거절 샘플링을 켜서 >= 2.2× 무손실 가속을 달성하세요.',
        codeLines: [
          '# 정렬 드래프트 투기 가속 활성화 (EAGLE / 증류 1B 드래프트)',
          'engine = SpeculativeEngine(target="70B", draft="EAGLE-70B", gamma=5)',
          'out = engine.generate(prompt, exact_rejection=True)',
          'assert out.lossless and out.wall_speedup_x >= 2.2',
          '# 단일 스트림 대화 지연을 약 3배 단축!',
          'print(f"Lossless Speedup={out.wall_speedup_x}x")',
        ],
        challenge: {
          prompt:
            '1.0× 자기회귀 벽 돌파: Exact Target = Lossless 및 Wall Speedup >= 2.2×를 달성하세요.',
          successFeedback: '투기 가속 가동! 2.5× 이상의 완전 무손실 디코드 속도를 달성했습니다.',
          hintFeedback: '드래프트 제안 모델을 정렬 소형 / EAGLE (α = 0.82)로 바꾸고 정확 수정 거절을 유지하세요.',
        },
      },
      advanced: {
        summary:
          '약 드래프트(α=0.25) + 과도한 γ=12 + 근사 검증은 분포 왜곡과 0.68× 감속을 부릅니다! 정렬 드래프트 + γ=4~7 + 정확 거절로 SPECULATIVE OPTIMAL을 달성하세요.',
        codeLines: [
          '# Staff 투기 튜닝: 최적 앞보기 γ=5 + 정확 거절 샘플링',
          'alpha = measure_draft_acceptance(draft, target)  # >= 0.75 필수!',
          'gamma_opt = argmax_k(expected_tokens(alpha, k) / (1 + k * c_draft))',
          'assert gamma_opt in range(4, 8) and exact_rejection is True',
          'assert wall_speedup_x >= 2.6 and lossless is True',
          '# 2.76x 가속 · 기대 3.87tok/step · 무손실 · SPECULATIVE OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Staff 투기 튜닝: 0.68× 감속과 분포 왜곡을 SPECULATIVE OPTIMAL(Lossless, Wall Speedup >= 2.6×)로 복구하세요!',
          successFeedback: '투기적 디코딩 마스터! 정렬 드래프트 + γ=4~7 + 정확 검증으로 2.76× 무손실 가속을 달성했습니다!',
          hintFeedback: '정렬 소형 / EAGLE, 정확 수정 거절을 선택하고 앞보기 γ를 4~7로 맞추세요.',
        },
      },
    },
  },
  'latency-throughput-routing': {
    title: '지연 대 처리량 및 라우팅',
    summary:
      '3D 파레토 프런티어를 항해합니다: 시맨틱 캐시, 8B→70B 캐스케이드, KV 큐 오토스케일링, 최적 배치로 SLA 내 비용을 6.8× 절감합니다.',
    params: {
      routingTier: {
        label: '모델 라우팅 전략',
        options: { 0: '전체 트래픽 → 70B ($2.85/1M)', 1: '복잡도 라우터 + 8B→70B 캐스케이드' },
      },
      semanticCache: {
        label: '시맨틱 및 프리픽스 캐시',
        options: { 0: '꺼짐 (매 질의 GPU 재계산)', 1: '시맨틱 + 프리픽스 캐시' },
      },
      autoscaleMetric: {
        label: '오토스케일링 지표',
        options: { 0: '호스트 CPU % (KV 큐 맹목!)', 1: 'KV 캐시 % + 대기 큐 깊이' },
      },
      targetBatch: { label: '목표 배치 동작점' },
    },
    architecture: {
      title: '파레토 LLM 게이트웨이: 시맨틱 캐시 → 8B→70B 캐스케이드 → 최적 배치 → KV 스케일러',
      nodes: {
        cache: { label: '시맨틱 캐시', role: '32% 즉시 적중 (<15ms · GPU 비용 $0)' },
        router: { label: '복잡도 라우터', role: '쉬운 75% 질의를 고속 8B 계층으로 분배' },
        cascade: { label: '8B→70B 캐스케이드', role: '낮은 신뢰도 응답만 70B로 승격' },
        scale: { label: 'KV 큐 오토스케일러', role: 'KV 75% 시점에 SLA 초과 전 선제 확장' },
        eval: { label: '$0.42/1M · 87ms P95', role: '6.8× 저렴 · 품질 96% · SLA 통과' },
      },
    },
    tiers: {
      basic: {
        summary:
          '프로덕션 LLM 게이트웨이는 시맨틱 캐시, 신뢰도 기반 8B→70B 캐스케이드, KV 캐시 압력 기반 오토스케일링을 결합해 파레토 프런티어 자체를 앞당깁니다.',
        codeLines: [
          '# 파레토 최적 LLM 게이트웨이: 시맨틱 캐시 + 8B->70B 캐스케이드',
          'if (hit := semantic_cache.lookup(query, sim>=0.96)): return hit',
          'ans, conf = fast_8b_pool.generate_with_logprob(query)',
          'if conf < 0.82: ans = frontier_70b_pool.generate(query)  # 캐스케이드!',
          'autoscale_on(metrics=["gpu_kv_cache_pct", "num_waiting_reqs"])',
          '# 비용 $2.85 -> $0.42 / 1M 절감 · 87ms P95 · 96% 품질!',
        ],
        challenge: {
          prompt:
            '프로덕션 LLM 게이트웨이가 P95 지연 250 ms 이하와 ~96% 품질을 지키면서 서빙 비용을 ~6배 절감하는 비결은 무엇인가요?',
          choices: {
            cascade_cache: '시맨틱/프리픽스 캐시와 신뢰도 게이트 8B→70B 캐스케이드를 결합하고 GPU KV 캐시 사용률 + 대기 큐 깊이로 오토스케일링하기 때문',
            always_largest: '100% 질의를 배치 128로 70B 모델에만 고정 라우팅하기 때문',
            cpu_autoscale: '캐시를 끄고 호스트 CPU가 90%를 넘을 때만 GPU 파드를 늘리기 때문',
          },
          successFeedback: '정확합니다! 캐시 + 8B→70B 캐스케이드 + KV 인지 오토스케일링이 파레토 곡선을 통째로 개선합니다!',
          hintFeedback: '전체 트래픽 → 70B($2.85/1M)와 복잡도 라우터 + 시맨틱 캐시($0.42/1M)를 비교해 보세요!',
        },
      },
      intermediate: {
        summary:
          '배치 64로 전체 70B 라우팅 시 $2.85/1M 비용과 646 ms로 250 ms SLA를 위반합니다! 캐스케이드 라우팅과 배치 <= 32로 SLA 통과 및 $0.70/1M 이하를 달성하세요.',
        codeLines: [
          '# 캐스케이드 + 무릎점 배치로 비용 5배 절감 및 250ms SLA 복구',
          'gateway = Router(fast_tier="8B", fallback="70B", conf_thresh=0.82)',
          'pool.set_target_batch(24)  # P95 지연 급등 직전에 유지!',
          'assert cost_per_1m_usd <= 0.70 and p95_ttft_ms <= 250',
          '# 96% 품질을 지키며 월간 GPU 지출을 ~80% 절감합니다!',
          'print(f"Cost=${cost_per_1m_usd}/1M, P95={p95_ttft_ms}ms")',
        ],
        challenge: {
          prompt:
            '$2.85/1M 과비용 및 SLA 위반 해결: 캐스케이드와 배치를 조정해 Cost <= $0.70/1M 및 250ms SLA = PASS를 달성하세요.',
          successFeedback: 'SLA 복구 및 비용 대폭 절감! 캐스케이드 + 최적 배치로 $0.70/1M 미만을 달성했습니다.',
          hintFeedback: '복잡도 라우터 + 8B→70B 캐스케이드를 선택하고 목표 배치를 32 이하로 낮추세요.',
        },
      },
      advanced: {
        summary:
          '70B 단독 + 캐시 없음 + CPU 스케일 + 배치 64는 P95 926 ms · $2.85/1M로 폭등합니다! 4가지 파레토 레버를 모두 켜서 PARETO OPTIMAL을 달성하세요.',
        codeLines: [
          '# Staff 글로벌 LLM 게이트웨이 (PARETO OPTIMAL: $0.42/1M · 87ms P95)',
          'gw = LLMGateway(cache="semantic+prefix", cascade="8B->70B")',
          'hpa = Autoscaler(metric="vllm:gpu_cache_usage_perc", target=0.75)',
          'gw.set_batch_knee(24)  # >32 대기열 절벽 회피',
          'assert cost_per_1m_usd <= 0.50 and p95_ttft_ms <= 180',
          '# $0.42/1M · 87ms P95 TTFT · 96% 품질 · PARETO OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Staff 파레토 프런티어: 926 ms CPU 지연과 $2.85/1M 병목을 PARETO OPTIMAL(Cost <= $0.50/1M, P95 TTFT <= 180 ms)로 최적화하세요!',
          successFeedback: '파레토 프런티어 마스터! 캐스케이드 + 시맨틱 캐시 + KV 스케일 + 배치 <= 32로 $0.42/1M · 87 ms를 달성했습니다!',
          hintFeedback: '8B→70B 캐스케이드, 시맨틱 캐시, KV 캐시 % + 대기 큐 깊이를 켜고 목표 배치를 32 이하로 낮추세요.',
        },
      },
    },
  },
};
