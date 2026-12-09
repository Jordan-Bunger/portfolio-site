export default {
  'prefill-vs-decode': {
    title: 'Regimes de Prefill vs. Decode',
    summary:
      'Escale a Roofline 3D da GPU: contraste o Prefill limitado por compute (TTFT) com o Decode limitado por banda HBM (TPOT), isolando interferências via cache de prefixo e desagregação.',
    params: {
      serveArch: {
        label: 'Arquitetura Prefill / Decode',
        options: { 0: 'Co-Alocado Sem Chunks (Travas!)', 1: 'Chunked Prefill (GPU Compart.)', 2: 'Prefill / Decode Desagregado' },
      },
      batchSize: { label: 'Tamanho do Lote Decode (B)' },
      promptLenK: { label: 'Tamanho do Prompt (K Tokens)' },
      prefixCache: {
        label: 'Cache KV de Prefixos',
        options: { 0: 'Off (Recalcular Prompt)', 1: 'Acerto Cache KV de Prefixos' },
      },
    },
    architecture: {
      title: 'Serving Desagregado: Pool Prefill com Cache → Transferência KV → Pool Decode em Lote',
      nodes: {
        prefill: { label: 'Pool Prefill Compute', role: 'Satura Tensor Cores nos GEMMs do prompt' },
        cache: { label: 'Cache KV Prefixos', role: 'Evita recalcular prompts de sistema' },
        split: { label: 'Transferência RDMA KV', role: 'Isola rajadas TTFT do TPOT de decode' },
        decode: { label: 'Pool Decode Lotes', role: 'Amortiza leituras HBM entre B fluxos' },
        eval: { label: 'Porta Roofline SLA', role: 'TTFT <= 350ms · TPOT <= 20ms · Alta Util' },
      },
    },
    tiers: {
      basic: {
        summary:
          'A inferência LLM divide-se em dois regimes opostos: Prefill é compute-bound (paralelo) e Decode é limitado por banda HBM ao ler todos os pesos por token gerado.',
        codeLines: [
          '# Intensidade Aritmética Roofline: Prefill (GEMM) vs Decode (GEMV)',
          'prefill_ai = (2 * prompt_len * d * d) / (2 * d * d)  # ~prompt_len (Compute!)',
          'decode_ai  = (2 * batch_size * d * d) / (2 * d * d)   # ~batch_size (HBM BW!)',
          'ttft_ms = prefill_flops / gpu_peak_tflops',
          'tpot_ms = (weight_bytes + kv_bytes) / hbm_bandwidth_gbps',
          '# Lotes elevam AI no decode; cache de prefixo e desagregação salvam o SLA!',
        ],
        challenge: {
          prompt:
            'Por que a decodificação autorregressiva de uma única requisição (Lote B = 1) é gargalada pela banda de memória HBM e não pelos FLOPs dos Tensor Cores?',
          choices: {
            bw_bound_decode: 'Cada token gerado lê todos os pesos e KV-cache da HBM para apenas 1 produto vetor-matriz, deixando os Tensor Cores ~90% ociosos',
            cpu_bound: 'A geração de tokens roda inteiramente na CPU sem usar memória da GPU',
            no_kv_read: 'O decode nunca mais lê pesos do modelo na HBM após o prefill',
          },
          successFeedback: 'Na mosca! Ler bilhões de bytes de pesos por token torna B=1 profundamente limitado pela banda HBM!',
          hintFeedback: 'Compare Lote B = 1 (MEM-BW STARVED!) vs B = 16+ na Roofline 3D!',
        },
      },
      intermediate: {
        summary:
          'Co-alocado sem chunks em B = 1 subutiliza a GPU (19%) e trava TPOT em 55.6 ms! Suba Lote >= 8 e ative Chunked Prefill ou Desagregado.',
        codeLines: [
          '# Amortizar leituras HBM com lotes + eliminar travas de prefill',
          'engine = ServingEngine(mode="chunked_prefill", max_num_seqs=16)',
          'assert decode_batch_size >= 8  # Sobe AI rumo ao joelho da Roofline!',
          'assert tpot_ms <= 25.0 and gpu_util_pct >= 45',
          '# Suaviza latência entre tokens e triplica utilização da GPU!',
          'print(f"TPOT={tpot_ms}ms, Util={gpu_util_pct}%")',
        ],
        challenge: {
          prompt:
            'Escapar do Gargalo HBM: B=1 co-alocado bateu 55.6 ms TPOT! Alcance Batch >= 8, TPOT <= 25 ms e GPU Util >= 45%.',
          successFeedback: 'Roofline escalada! Lotes + prefill sem travas reduziram TPOT abaixo de 25 ms.',
          hintFeedback: 'Mude Arquitetura para Chunked Prefill ou Desagregado e suba Lote Decode >= 8.',
        },
      },
      advanced: {
        summary:
          'Um prompt de 16K sem chunks em B=1 explode TTFT > 2.000 ms e TPOT em 78.4 ms! Mantenha Prompt >= 16K e chegue a ROOFLINE OPTIMAL via Desagregado, Cache de Prefixo e Lote >= 12.',
        codeLines: [
          '# Staff Prefill/Decode Desagregado + Cache KV para Prompts 16K',
          'prefill_pool = PrefillWorkers(prefix_cache=True, chunk_size=512)',
          'decode_pool  = DecodeWorkers(target_batch=16, rdma_kv_import=True)',
          'assert prompt_k >= 16 and ttft_ms <= 350 and tpot_ms <= 20',
          'assert status == "ROOFLINE OPTIMAL"',
          '# Prompts 16K em 236ms TTFT · 12.6ms TPOT · 62% Uso GPU!',
        ],
        challenge: {
          prompt:
            'Roofline 16K Staff: Mantenha Prompt >= 16K e alcance ROOFLINE OPTIMAL (TTFT <= 350 ms, TPOT <= 20 ms)!',
          successFeedback: 'Roofline dominada! Pools desagregados + cache de prefixo + B>=12 domaram 16K prompts em 236 ms TTFT e 12.6 ms TPOT!',
          hintFeedback: 'Mantenha Prompt >= 16K; escolha Prefill/Decode Desagregado, Cache KV de Prefixos e Lote >= 12.',
        },
      },
    },
  },
  'quantization-fp8-int4': {
    title: 'Quantização (FP8 / INT8 / INT4 / AWQ)',
    summary:
      'Reduza um LLM 70B de 140 GB FP16 para uma única H100 80 GB a 3.4× velocidade: explore outliers de ativação, escala AWQ de 1% saliente, Group-128 e KV-cache FP8.',
    params: {
      quantScheme: {
        label: 'Esquema de Quantização',
        options: { 0: 'Base FP16 (140 GB)', 1: 'INT4 Por-Tensor Ingênuo (Crash!)', 2: 'FP8 W8A8 (H100 TensorCore)', 3: 'AWQ INT4 Group-128' },
      },
      groupSize: {
        label: 'Granularidade de Escala',
        options: { 0: 'Por-Tensor (Grosso)', 1: 'Escalas Finas Group-128' },
      },
      outlierProtect: {
        label: 'Proteção de Outliers',
        options: { 0: 'Off (Corta Outliers!)', 1: 'AWQ Saliente 1% / SmoothQuant' },
      },
      kvQuant: {
        label: 'Precisão KV-Cache',
        options: { 0: 'KV-Cache FP16', 1: 'KV-Cache FP8 (2× Lote)' },
      },
    },
    architecture: {
      title: 'Stack Quantização: Perfil Outliers → Escala AWQ 1% → Group-128 + FP8 KV',
      nodes: {
        calib: { label: 'Perfil Ativações', role: 'Detecta 1% de canais com picos extremos' },
        salient: { label: 'Escala Canal AWQ', role: 'Escala W·s e X/s antes do arredondamento' },
        group: { label: 'Group-128 INT4', role: 'Reduz 70B de 140 GB → 39.5 GB VRAM' },
        kernel: { label: 'Marlin + FP8 KV', role: 'GEMM fundido + capacidade KV dobrada' },
        eval: { label: '3.39× · +0.6% PPL', role: 'Cabe 70B em 1×H100 quase sem perda' },
      },
    },
    tiers: {
      basic: {
        summary:
          'A velocidade de decode sobe conforme caem os bytes lidos da HBM. FP8 ou AWQ INT4 coloca 70B em 1 GPU 80 GB protegendo o 1% de canais salientes.',
        codeLines: [
          '# Quantização AWQ Sensível a Ativações + KV-Cache FP8',
          's = activation_rms.pow(alpha)           # Proteger top 1% canais salientes',
          'W_scaled = W * s                        # Equivalente: (W*s) @ (X/s) == W @ X',
          'W_q, scales = quantize_group128_int4(W_scaled)',
          'out = marlin_fused_w4a16_gemm(X / s, W_q, scales)',
          '# 39.5 GB VRAM · 3.39x aceleração · apenas +0.6% perplexidade!',
        ],
        challenge: {
          prompt:
            'Por que o AWQ preserva quase toda a precisão FP16 em 4 bits enquanto o INT4 ingênuo por tensor derruba a perplexidade (+28.5%)?',
          choices: {
            protect_outliers: 'Identifica o ~1% de canais salientes guiados por outliers de ativação e os reescala com grupos finos de 128 antes de arredondar',
            round_zero: 'Zera permanentemente todos os pesos maiores que 1.0',
            skip_scales: 'Remove todos os fatores de escala para usar uma única grade inteira',
          },
          successFeedback: 'Na mosca! Proteger apenas 1% de canais salientes elimina o colapso de 4 bits!',
          hintFeedback: 'Compare INT4 Ingênuo (+28.5% PPL!) vs AWQ INT4 Group-128 (+0.6% PPL)!',
        },
      },
      intermediate: {
        summary:
          'FP16 70B exige 140 GB VRAM (2+ GPUs)! Mude para FP8 W8A8 ou AWQ INT4 Group-128 com proteção de outliers para caber em 1×80 GB com PPL <= 1.5%.',
        codeLines: [
          '# Rodar 70B em 1x80GB H100 com < 1.5% perda PPL',
          'llm = vLLM(model="Llama-70B-AWQ", quantization="awq_marlin",',
          '           kv_cache_dtype="fp8", tensor_parallel_size=1)',
          'assert vram_gb <= 80.0 and ppl_degrade_pct <= 1.5',
          '# Corta GPUs pela metade acelerando o decode limitado por HBM!',
          'print(f"Single H100 Fit: {vram_gb} GB")',
        ],
        challenge: {
          prompt:
            'Caber 70B em 1×80 GB: FP16 exigiu 140 GB! Alcance 1×80GB = FITS e PPL Loss <= 1.5%.',
          successFeedback: '70B em 1 GPU desbloqueado! VRAM abaixo de 80 GB com perplexidade quase intacta.',
          hintFeedback: 'Selecione FP8 W8A8 ou AWQ INT4 Group-128 (com Group-128 + AWQ Saliente 1%).',
        },
      },
      advanced: {
        summary:
          'INT4 ingênuo sem proteção colapsa a perplexidade (+28.5%)! Suba para AWQ INT4 Group-128 + Escalas Finas + AWQ Saliente 1% + KV FP8 para QUANT OPTIMAL (3.39×, <= 45 GB, <= 1% PPL).',
        codeLines: [
          '# Stack Quantização 70B 3.4x Staff (AWQ + Group-128 + FP8 KV)',
          'cfg = QuantConfig(method="awq", bits=4, group_size=128, salient_pct=1.0)',
          'engine = Engine(weights=quantize(model_70b, cfg), kv_dtype="fp8")',
          'assert vram_gb <= 45.0 and ppl_degrade_pct <= 1.0 and decode_speedup >= 3.0',
          '# 39.5 GB VRAM · 3.39x Velocidade · +0.6% PPL · QUANT OPTIMAL!',
          'assert status == "QUANT OPTIMAL"',
        ],
        challenge: {
          prompt:
            'Maestria 4-Bit Staff: Corrija colapso +28.5% até QUANT OPTIMAL (VRAM <= 45 GB, Speed >= 3.0×, PPL <= 1.0%)!',
          successFeedback: 'Serving 4-bit dominado! AWQ Group-128 + salientes + FP8 KV bateram 39.5 GB, 3.39× e +0.6% PPL!',
          hintFeedback: 'Escolha AWQ INT4 Group-128, Escalas Finas Group-128, AWQ Saliente 1% e KV-Cache FP8.',
        },
      },
    },
  },
  'continuous-batching': {
    title: 'Continuous / In-Flight Batching',
    summary:
      'Veja trilhas 3D de GPU sempre cheias: troque 68% de bolhas do batching estático por liberação por iteração e chunked prefill para 2.840+ tok/s em 24 ms P99.',
    params: {
      schedulerMode: {
        label: 'Modo do Escalonador',
        options: { 0: 'Batching Estático (Espera Longo!)', 1: 'Batching Contínuo por Iteração' },
      },
      chunkedPrefill: {
        label: 'Chunked Prefill',
        options: { 0: 'Off (Prefill Trava Decode!)', 1: 'Chunked Prefill (512-tok)' },
      },
      maxBatchTokens: { label: 'Máx. Tokens / Iteração' },
      reqSkew: {
        label: 'Distribuição de Tamanhos',
        options: { 0: 'Tamanhos Uniformes', 1: 'Assimetria 10× (50 vs 500 tok)' },
      },
    },
    architecture: {
      title: 'In-Flight Continuous Batching: Liberação por Iteração + Chunked Prefill 512-Tok',
      nodes: {
        queue: { label: 'Fila Assimétrica 10×', role: 'Mistura fluxos de 50 e 500 tokens' },
        iter: { label: 'Escalonador Iteração', role: 'Remove EOS e preenche a cada passo' },
        chunk: { label: 'Chunked Prefill', role: 'Intercala chunks 512-tok no decode ativo' },
        slot: { label: 'Orçamento 4096 Tok', role: 'Satura GPU sem estourar latência P99' },
        eval: { label: '2.841 t/s · 24ms P99', role: '6% bolhas · 6.7× sobre estático' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Batching estático espera a requisição mais lenta (68% ocioso). Batching contínuo libera slots EOS a cada token e admite novas requisições na hora.',
        codeLines: [
          '# Loop Continuous Batching por Iteração + Chunked Prefill',
          'while active_reqs or waiting_queue:',
          '    active_reqs = [r for r in active_reqs if not r.finished]  # Livre já!',
          '    batch = pack_decode_plus_prefill_chunks(active_reqs, waiting_queue, budget=4096)',
          '    next_tokens = model.step_ragged_batch(batch)',
          '# Elimina 68% de bolhas estáticas -> vazão 6.7x maior!',
        ],
        challenge: {
          prompt:
            'Como o Continuous (In-Flight) Batching alcança 5–8× mais vazão do que o batching estático em tráfego assimétrico?',
          choices: {
            slot_evict: 'Escalona a cada iteração de token, removendo sequências EOS finalizadas na hora e inserindo requisições da fila sem barreiras',
            pad_all: 'Preenche todas as requisições curtas com tokens nulos até o contexto máximo',
            one_by_one: 'Obriga a GPU a processar estritamente uma requisição por vez em FIFO',
          },
          successFeedback: 'Na mosca! A liberação por iteração elimina bolhas ociosas completamente!',
          hintFeedback: 'Compare Batching Estático (68% Bolhas!) vs Batching Contínuo (6%)!',
        },
      },
      intermediate: {
        summary:
          'Batching estático com assimetria 10× desperdiça 68% dos slots (466 tok/s)! Ative Batching Contínuo para Waste <= 20% e Throughput >= 2.000 t/s.',
        codeLines: [
          '# Trocar Ondas Estáticas por Escalonamento por Iteração',
          'scheduler = ContinuousBatchScheduler(max_num_batched_tokens=2048)',
          'for step in engine_loop:',
          '    scheduler.evict_eos_and_admit_waiting()',
          'assert bubble_waste_pct <= 20 and throughput_tok_s >= 2000',
          '# Eleva vazão em tráfego assimétrico >5x na hora!',
        ],
        challenge: {
          prompt:
            'Estourar Bolhas Estáticas: 68% dos slots perdidos! Ative Batching Contínuo para Waste <= 20% e Throughput >= 2.000 t/s.',
          successFeedback: 'Bolhas removidas! O escalonador contínuo passou de 2.300 tok/s.',
          hintFeedback: 'Mude Modo do Escalonador para Batching Contínuo por Iteração.',
        },
      },
      advanced: {
        summary:
          'Batching estático sem chunked prefill e orçamento 512 trava em 284 tok/s e 145 ms P99! Ative Contínuo + Chunked Prefill + 2048–6144 Tok/Iter para BATCHING OPTIMAL.',
        codeLines: [
          '# Ajuste Produção vLLM / Sarathi-Serve Staff',
          'cfg = EngineArgs(enable_chunked_prefill=True, max_num_batched_tokens=4096)',
          '# Mistura chunks 512-tok com fluxos decode ativos!',
          'assert bubble_waste_pct <= 8 and p99_itl_ms <= 30.0',
          'assert throughput_tok_s >= 2500',
          '# 2.841 tok/s · 24.0 ms P99 ITL · 6% Bolhas · BATCHING OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Maestria Escalonador Staff: Corrija travas 145 ms e 284 t/s até BATCHING OPTIMAL (Throughput >= 2.500 t/s, P99 ITL <= 30 ms)!',
          successFeedback: 'Continuous batching dominado! Chunked prefill + orçamento 2048–6144 bateram 2.841 t/s em 24 ms P99!',
          hintFeedback: 'Ative Batching Contínuo, Chunked Prefill (512-tok) e ajuste Máx. Tokens entre 2048 e 6144.',
        },
      },
    },
  },
  'paged-attention': {
    title: 'PagedAttention e Tabelas de Blocos',
    summary:
      'Veja uma Tabela de Blocos virtual 3D estilo SO distribuir páginas KV de 16 tokens na HBM: reduz fragmentação de 68% para 3.5% e compartilha prefixos Copy-on-Write.',
    params: {
      kvAllocMode: {
        label: 'Alocador KV-Cache',
        options: { 0: 'Contíguo Max-Len (68% Perda!)', 1: 'PagedAttention Blocos Virtuais' },
      },
      blockSizeTok: {
        label: 'Tamanho da Página KV',
        options: { 0: '16 Tokens / Página (3.5% Perda)', 1: '256 Tokens / Página (24% Perda)' },
      },
      prefixCow: {
        label: 'Compartilhamento Copy-on-Write',
        options: { 0: 'Off (Duplicar Prompts)', 1: 'On (Páginas Compart. Ref-Count)' },
      },
      concurrentReqs: { label: 'Requisições Concorrentes Ativas' },
    },
    architecture: {
      title: 'vLLM PagedAttention: Blocos Lógicos → Tabela de Blocos → Pool Físico HBM + CoW',
      nodes: {
        logical: { label: 'Visões KV Lógicas', role: 'Índice contíguo de tokens por requisição' },
        table: { label: 'Tabela de Blocos', role: 'Mapeia página lógica i → quadro físico HBM' },
        pool: { label: 'Pool Físico 16-Tok', role: 'Alocação sob demanda · 3.5% resíduo' },
        cow: { label: 'Copy-on-Write Prefixo', role: 'Compartilha prompts sistema via ref-count' },
        eval: { label: '122 Lote Máx (5.5×)', role: 'Zero frag externa · 42% economia prefixo' },
      },
    },
    tiers: {
      basic: {
        summary:
          'PagedAttention aplica paginação virtual de SO ao KV-cache: blocos fixos de 16 tokens espalhados na HBM reduzem a perda de 68% para <4%.',
        codeLines: [
          '# PagedAttention: Paginação virtual SO + Prefixos Copy-on-Write',
          'block_table[req_id] = [phys_shared_p0, phys_shared_p1, alloc_free_block()]',
          'for logical_blk, phys_id in enumerate(block_table[req_id]):',
          '    k_blk, v_blk = physical_kv_pool[phys_id]  # Leitura não contígua!',
          '    attn_out = paged_attention_kernel(q, k_blk, v_blk)',
          '# Corta fragmentação KV 68% -> 3.5% e libera lotes 5.5x maiores!',
        ],
        challenge: {
          prompt:
            'Como o PagedAttention elimina os ~68% de desperdício de memória KV da pré-alocação contígua?',
          choices: {
            virtual_pages: 'Divide o KV-cache em páginas pequenas fixas alocadas sob demanda via tabela de blocos, eliminando caudas reservadas e fragmentação externa',
            shrink_heads: 'Remove 70% das cabeças de atenção antes de servir',
            disk_swap: 'Grava vetores KV de cada token em SSD em vez de HBM',
          },
          successFeedback: 'Na mosca! Tabelas virtuais eliminam fragmentação E habilitam compartilhamento Copy-on-Write!',
          hintFeedback: 'Compare Contíguo Max-Len (68% Perda!) vs PagedAttention (3.5%)!',
        },
      },
      intermediate: {
        summary:
          'Alocação contígua limita em 22 e dá OOM com 32 requisições! Mude para PagedAttention (16-tok) para Pool Healthy e Waste <= 5%.',
        codeLines: [
          '# Trocar Pré-Alocação Contígua -> PagedAttention (páginas 16-tok)',
          'kv_mgr = PagedBlockManager(block_size=16, num_gpu_blocks=4096)',
          'for req in active_32_reqs:',
          '    kv_mgr.allocate_on_demand(req)  # Aloca só quadros 16-tok usados',
          'assert not kv_oom and frag_waste_pct <= 5.0',
          '# Sobe lote máximo 22 -> 84+ na mesma GPU VRAM!',
        ],
        challenge: {
          prompt:
            'Curar OOM KV Contíguo: 32 requisições estouraram 22 vagas! Ative PagedAttention para KV Pool = Healthy e Waste <= 5%.',
          successFeedback: 'Fragmentação KV resolvida! Quadros de 16 tokens comportaram 32 requisições com 3.5% de perda.',
          hintFeedback: 'Selecione PagedAttention Blocos Virtuais (mantenha 16 Tokens / Página).',
        },
      },
      advanced: {
        summary:
          '96 agentes concorrentes estouram alocação contígua e blocos de 256 tokens! Mantenha Concorrentes >= 96 e ative PagedAttention + 16-Tok + Copy-on-Write para PAGED OPTIMAL.',
        codeLines: [
          '# Pool KV 96-Agentes Staff (Páginas 16-Tok + Prefixo CoW)',
          'cfg = CacheConfig(block_size=16, enable_prefix_caching=True)',
          'pool = PagedKVPool(cfg)  # Compartilha páginas do prompt 4K via ref-count',
          'assert concurrent_reqs >= 96 and max_batch >= 120 and frag_waste <= 4.0',
          '# 122 Lote Máx · 3.5% Frag · 42% Prefixo salvo · PAGED OPTIMAL!',
          'assert status == "PAGED OPTIMAL"',
        ],
        challenge: {
          prompt:
            'Concorrência 96-Agentes Staff: Mantenha Concorrentes >= 96 e alcance PAGED OPTIMAL (KV Pool Healthy, Waste <= 4%)!',
          successFeedback: 'PagedAttention dominado! Quadros de 16 tokens + prefixo CoW suportam 122 agentes limpos!',
          hintFeedback: 'Mantenha Concorrentes >= 96; ative PagedAttention, 16 Tokens / Página e Copy-on-Write.',
        },
      },
    },
  },
  'speculative-decoding': {
    title: 'Decodificação Especulativa e Verificação',
    summary:
      'Veja um modelo Draft rápido 3D propor γ tokens verificados em 1 passo paralelo do modelo alvo: atinja 2.76× de aceleração provadamente sem perdas.',
    params: {
      draftPolicy: {
        label: 'Modelo Draft (Rascunho)',
        options: { 0: 'Nenhum (Autorregressivo 1.0×)', 1: 'Draft Fraco Desalinhado (α = 0.25)', 2: 'Draft Alinhado / EAGLE (α = 0.82)' },
      },
      gammaK: { label: 'Antecipação Especulativa (γ)' },
      exactVerify: {
        label: 'Amostragem de Verificação',
        options: { 0: 'Aproximação Greedy (Desvio!)', 1: 'Rejeição Modificada Exata' },
      },
    },
    architecture: {
      title: 'Decodificação Especulativa Sem Perdas: Draft γ → 1 Passo Paralelo Alvo → Rejeição Exata',
      nodes: {
        draft: { label: 'Draft Alinhado (γ=5)', role: 'Modelo rápido/EAGLE propõe 5 tokens' },
        target: { label: '1× Verif Paralela', role: 'Avalia γ+1 posições em 1 leitura HBM' },
        verify: { label: 'Porta Rejeição Exata', role: 'Aceita min(1, p/q) — 0% desvio qualidade' },
        bonus: { label: 'Token Bônus Grátis', role: 'Emite 3.87 tokens esperados por passo' },
        eval: { label: '2.76× Sem Perdas', role: 'Distribuição exata p(x) garantida' },
      },
    },
    tiers: {
      basic: {
        summary:
          'A decodificação especulativa aproveita FLOPs ociosos do decode: um draft rápido propõe γ tokens e o alvo verifica todos em UM passo paralelo com rejeição exata.',
        codeLines: [
          '# Decodificação Especulativa Sem Perdas com Rejeição Exata',
          'draft_toks, q = draft_model.propose(ctx, gamma=5)',
          'p = target_model.forward_parallel(ctx + draft_toks)  # 1 leitura HBM!',
          'for x_i, p_i, q_i in zip(draft_toks, p, q):',
          '    if rand() < min(1.0, p_i[x_i] / q_i[x_i]): accept(x_i)',
          '    else: emit(sample(norm(relu(p_i - q_i)))); break  # Exato p(x)!',
        ],
        challenge: {
          prompt:
            'Por que a Decodificação Especulativa acelera um LLM 70B em 2.5–3× com ZERO degradação matemática na qualidade?',
          choices: {
            parallel_verify: 'Verificar γ tokens em paralelo usa a mesma leitura HBM de 1 token, e a rejeição modificada garante a distribuição exata p(x)',
            lower_precision: 'Converte o modelo alvo em pesos binários de 1 bit a cada passo',
            skip_target: 'Só executa o modelo alvo uma vez a cada 100 tokens sem conferir',
          },
          successFeedback: 'Na mosca! A verificação paralela ocupa Tensor Cores livres e a rejeição exata preserva p(x)!',
          hintFeedback: 'Compare Autorregressivo 1.0× vs Draft Alinhado γ=5 + Rejeição Exata (2.76×)!',
        },
      },
      intermediate: {
        summary:
          'O decode autorregressivo trava em 1.0×! Ative o Draft Alinhado com Rejeição Exata para passar de 2.2× sem perdas.',
        codeLines: [
          '# Ativar Especulação com Draft Alinhado (EAGLE / Draft 1B)',
          'engine = SpeculativeEngine(target="70B", draft="EAGLE-70B", gamma=5)',
          'out = engine.generate(prompt, exact_rejection=True)',
          'assert out.lossless and out.wall_speedup_x >= 2.2',
          '# Latência interativa quase 3x mais rápida em fluxo único!',
          'print(f"Lossless Speedup={out.wall_speedup_x}x")',
        ],
        challenge: {
          prompt:
            'Quebrar o Muro 1.0×: Ative decodificação especulativa alinhada para Exact Target = Lossless e Wall Speedup >= 2.2×.',
          successFeedback: 'Aceleração especulativa ativa! Mais de 2.5× sem perda matemática.',
          hintFeedback: 'Mude Modelo Draft para Draft Alinhado / EAGLE (α = 0.82) e mantenha Rejeição Exata.',
        },
      },
      advanced: {
        summary:
          'Draft fraco (α=0.25) com γ=12 e verificação aproximada causa desvio E freia a 0.68×! Ajuste para Draft Alinhado, γ=4–7 e Rejeição Exata até SPECULATIVE OPTIMAL.',
        codeLines: [
          '# Ajuste Especulativo Staff: Ponto Ideal γ=5 + Rejeição Exata',
          'alpha = measure_draft_acceptance(draft, target)  # Deve ser >= 0.75!',
          'gamma_opt = argmax_k(expected_tokens(alpha, k) / (1 + k * c_draft))',
          'assert gamma_opt in range(4, 8) and exact_rejection is True',
          'assert wall_speedup_x >= 2.6 and lossless is True',
          '# 2.76x Speedup · 3.87 E[Tok/Step] · Lossless · SPECULATIVE OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Ajuste Especulativo Staff: Corrija lentidão 0.68× e desvio até SPECULATIVE OPTIMAL (Lossless, Speedup >= 2.6×)!',
          successFeedback: 'Decodificação especulativa dominada! Draft alinhado + γ=4–7 + rejeição exata bateram 2.76×!',
          hintFeedback: 'Escolha Draft Alinhado / EAGLE, Rejeição Exata e ajuste γ entre 4 e 7.',
        },
      },
    },
  },
  'latency-throughput-routing': {
    title: 'Latência vs. Vazão e Roteamento',
    summary:
      'Navegue na fronteira de Pareto 3D: combine cache semântico, cascata 8B→70B, autoscaling por fila KV e lote no joelho para cortar custos 6.8× sob SLA.',
    params: {
      routingTier: {
        label: 'Estratégia de Roteamento',
        options: { 0: 'Todo Tráfego → 70B ($2.85/1M)', 1: 'Roteador Complexidade + Cascata 8B→70B' },
      },
      semanticCache: {
        label: 'Cache Semântico e Prefixos',
        options: { 0: 'Off (Recalcular Cada Consulta)', 1: 'Cache Semântico + Prefixos' },
      },
      autoscaleMetric: {
        label: 'Sinal de Autoscaling',
        options: { 0: 'CPU Host % (Cego à Fila KV!)', 1: 'KV-Cache % + Profundidade Fila' },
      },
      targetBatch: { label: 'Lote Alvo de Operação' },
    },
    architecture: {
      title: 'Gateway LLM Pareto: Cache Semântico → Cascata 8B→70B → Lote Joelho → Autoscale KV',
      nodes: {
        cache: { label: 'Cache Semântico', role: '32% acertos instantâneos em <15ms e $0 GPU' },
        router: { label: 'Roteador Complexidade', role: 'Envia 75% fáceis para nível rápido 8B' },
        cascade: { label: 'Cascata 8B→70B', role: 'Escala respostas incertas para 70B' },
        scale: { label: 'Autoscaler KV', role: 'Escala réplicas em 75% KV antes do SLA' },
        eval: { label: '$0.42/1M · 87ms P95', role: '6.8× mais barato · 96% qualidade · SLA PASS' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Um gateway LLM de produção desloca toda a fronteira de Pareto: cache semântico, cascata 8B→70B economizando ~80% e autoscaling guiado por KV-cache.',
        codeLines: [
          '# Gateway LLM Ótimo de Pareto: Cache Semântico + Cascata 8B->70B',
          'if (hit := semantic_cache.lookup(query, sim>=0.96)): return hit',
          'ans, conf = fast_8b_pool.generate_with_logprob(query)',
          'if conf < 0.82: ans = frontier_70b_pool.generate(query)  # Cascata!',
          'autoscale_on(metrics=["gpu_kv_cache_pct", "num_waiting_reqs"])',
          '# Corta custo $2.85 -> $0.42 / 1M tok a 87ms P95 e 96% qualidade!',
        ],
        challenge: {
          prompt:
            'Como um gateway LLM de produção corta custos em ~6× mantendo latência P95 < 250 ms e qualidade ~96%?',
          choices: {
            cascade_cache: 'Combina cache semântico/prefixo com cascata 8B→70B por confiança e escala réplicas por uso de KV-cache + fila',
            always_largest: 'Força 100% das consultas para um modelo 70B em lote 128',
            cpu_autoscale: 'Desativa cache e escala pods GPU apenas quando CPU passa de 90%',
          },
          successFeedback: 'Na mosca! Cache + cascata 8B→70B + autoscaling KV deslocam toda a fronteira de Pareto!',
          hintFeedback: 'Compare Todo → 70B ($2.85/1M) vs Roteador Complexidade + Cache Semântico ($0.42/1M)!',
        },
      },
      intermediate: {
        summary:
          'Enviar 100% para 70B em lote 64 custa $2.85/1M E estoura o SLA de 250 ms (646 ms)! Ative Cascata e baixe Lote <= 32 para passar SLA abaixo de $0.70/1M.',
        codeLines: [
          '# Cortar Custo 5x e Restaurar SLA 250ms TTFT com Cascata + Joelho',
          'gateway = Router(fast_tier="8B", fallback="70B", conf_thresh=0.82)',
          'pool.set_target_batch(24)  # Ficar antes do joelho de latência P95!',
          'assert cost_per_1m_usd <= 0.70 and p95_ttft_ms <= 250',
          '# Mantém 96% qualidade cortando ~80% do gasto em GPU!',
          'print(f"Cost=${cost_per_1m_usd}/1M, P95={p95_ttft_ms}ms")',
        ],
        challenge: {
          prompt:
            'Corrigir Gasto $2.85/1M e SLA: Ative cascata e ajuste lote para Cost <= $0.70/1M e 250ms SLA = PASS.',
          successFeedback: 'SLA restaurado e custo cortado! Cascata + lote ideal ficaram abaixo de $0.70/1M.',
          hintFeedback: 'Escolha Roteador Complexidade + Cascata 8B→70B e reduza Lote Alvo <= 32.',
        },
      },
      advanced: {
        summary:
          'Só 70B + sem cache + autoscaling CPU + lote 64 dispara P95 a 926 ms e $2.85/1M! Ative as 4 alavancas (Cascata, Cache Semântico, Autoscale KV, Lote <= 32) para PARETO OPTIMAL.',
        codeLines: [
          '# Gateway LLM Global Staff (PARETO OPTIMAL: $0.42/1M · 87ms P95)',
          'gw = LLMGateway(cache="semantic+prefix", cascade="8B->70B")',
          'hpa = Autoscaler(metric="vllm:gpu_cache_usage_perc", target=0.75)',
          'gw.set_batch_knee(24)  # Evita o precipício de fila >32',
          'assert cost_per_1m_usd <= 0.50 and p95_ttft_ms <= 180',
          '# $0.42/1M · 87ms P95 TTFT · 96% Qualidade · PARETO OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Fronteira Pareto Staff: Corrija atraso CPU 926 ms e $2.85/1M até PARETO OPTIMAL (Cost <= $0.50/1M, P95 TTFT <= 180 ms)!',
          successFeedback: 'Fronteira Pareto dominada! Cascata + cache + autoscale KV + lote <= 32 bateram $0.42/1M e 87 ms!',
          hintFeedback: 'Ative Cascata 8B→70B, Cache Semântico, KV-Cache % + Profundidade Fila e Lote <= 32.',
        },
      },
    },
  },
};
