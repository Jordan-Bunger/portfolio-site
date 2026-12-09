export default {
  'prefill-vs-decode': {
    title: 'Prefill- vs. Decode-Regime',
    summary:
      'Erklimme die 3D-GPU-Roofline: kontrastiere rechengebundenes Prefill (TTFT) mit HBM-bandbreitengebundenem Decode (TPOT) und isoliere Störungen per Prefix-Cache & Disaggregation.',
    params: {
      serveArch: {
        label: 'Prefill-/Decode-Architektur',
        options: { 0: 'Ko-Lokal Ungechunked (Stalls!)', 1: 'Chunked Prefill (Geteilte GPU)', 2: 'Disaggregiertes Prefill / Decode' },
      },
      batchSize: { label: 'Decode Batch-Größe (B)' },
      promptLenK: { label: 'Prompt-Länge (K Tokens)' },
      prefixCache: {
        label: 'Prefix KV-Caching',
        options: { 0: 'Aus (Prompt neu rechnen)', 1: 'Prefix KV-Cache Treffer' },
      },
    },
    architecture: {
      title: 'Disaggregiertes LLM-Serving: Prefix-Cached Prefill-Pool → KV-Transfer → Batched Decode-Pool',
      nodes: {
        prefill: { label: 'Compute Prefill-Pool', role: 'Sättigt Tensor-Cores mit Prompt-GEMMs' },
        cache: { label: 'Prefix KV-Cache', role: 'Überspringt gemeinsame System-Prompts' },
        split: { label: 'RDMA KV-Transfer', role: 'Isoliert TTFT-Bursts von Decode-TPOT' },
        decode: { label: 'Batched Decode-Pool', role: 'Amortisiert HBM-Gewichtsreads über B Ströme' },
        eval: { label: 'Roofline SLA-Gate', role: 'TTFT <= 350ms · TPOT <= 20ms · Hohe Util' },
      },
    },
    tiers: {
      basic: {
        summary:
          'LLM-Inferenz teilt sich in zwei gegensätzliche Regime: Prefill ist rechengebunden (paralleles GEMM), während Decode HBM-bandbreitengebunden ist (alle Gewichte pro Token laden).',
        codeLines: [
          '# Roofline Arithmetische Intensität: Prefill (GEMM) vs Decode (GEMV)',
          'prefill_ai = (2 * prompt_len * d * d) / (2 * d * d)  # ~prompt_len (Compute!)',
          'decode_ai  = (2 * batch_size * d * d) / (2 * d * d)   # ~batch_size (HBM BW!)',
          'ttft_ms = prefill_flops / gpu_peak_tflops',
          'tpot_ms = (weight_bytes + kv_bytes) / hbm_bandwidth_gbps',
          '# Batching hebt Decode-AI; Prefix-Cache & Disaggregation schützen TTFT/TPOT!',
        ],
        challenge: {
          prompt:
            'Warum wird einzelnes autoregressives LLM-Decoding (Batch B = 1) stark durch GPU-HBM-Speicherbandbreite statt Tensor-Core-FLOPs begrenzt?',
          choices: {
            bw_bound_decode: 'Jedes erzeugte Token muss alle Modellgewichte und KV-Cache für nur ein Vektor-Matrix-Produkt aus HBM laden, sodass Tensor-Cores ~90 % warten',
            cpu_bound: 'Die Tokengenerierung läuft vollständig auf der Host-CPU ohne GPU-Speicherzugriff',
            no_kv_read: 'Decode liest nach dem Prefill niemals wieder Modellgewichte aus HBM',
          },
          successFeedback: 'Volltreffer! Milliarden Gewichts-Bytes pro einzelnes Token zu streamen macht B=1 tief bandbreitengebunden!',
          hintFeedback: 'Vergleiche Batch B = 1 (MEM-BW STARVED!) mit B = 16+ auf der 3D-Roofline!',
        },
      },
      intermediate: {
        summary:
          'Ko-lokales ungechunktes Serving bei Batch B = 1 hungert die GPU aus (19 % Util) und staut TPOT bei 55.6 ms! Erhöhe Batch >= 8 und wähle Chunked oder Disaggregiert.',
        codeLines: [
          '# HBM-Reads per Batching amortisieren + Prefill-Stalls beseitigen',
          'engine = ServingEngine(mode="chunked_prefill", max_num_seqs=16)',
          'assert decode_batch_size >= 8  # Hebt AI in Richtung Roofline-Knick!',
          'assert tpot_ms <= 25.0 and gpu_util_pct >= 45',
          '# Glättet Inter-Token-Latenz und verdreifacht GPU-Auslastung!',
          'print(f"TPOT={tpot_ms}ms, Util={gpu_util_pct}%")',
        ],
        challenge: {
          prompt:
            'HBM-Engpass überwinden: B=1 ko-lokal hing bei 55.6 ms TPOT! Erreiche Batch >= 8, TPOT <= 25 ms und GPU Util >= 45 %.',
          successFeedback: 'Roofline erklommen! Batching + störungsfreies Prefill drückten TPOT unter 25 ms.',
          hintFeedback: 'Wähle Chunked Prefill oder Disaggregiert und setze Decode Batch >= 8.',
        },
      },
      advanced: {
        summary:
          'Ein 16K-Prompt bei ungechunktem B=1 treibt TTFT über 2.000 ms UND staut TPOT bei 78.4 ms! Behalte Prompt >= 16K und erreiche ROOFLINE OPTIMAL per Disaggregation, Prefix-Cache und Batch >= 12.',
        codeLines: [
          '# Staff Disaggregiertes Prefill/Decode + Prefix KV-Cache für 16K Prompts',
          'prefill_pool = PrefillWorkers(prefix_cache=True, chunk_size=512)',
          'decode_pool  = DecodeWorkers(target_batch=16, rdma_kv_import=True)',
          'assert prompt_k >= 16 and ttft_ms <= 350 and tpot_ms <= 20',
          'assert status == "ROOFLINE OPTIMAL"',
          '# 16K Prompts bei 236ms TTFT · 12.6ms TPOT · 62 % GPU Util!',
        ],
        challenge: {
          prompt:
            'Staff 16K-Prompt Roofline: Behalte Prompt >= 16K und erreiche ROOFLINE OPTIMAL (TTFT <= 350 ms, TPOT <= 20 ms)!',
          successFeedback: 'Roofline gemeistert! Disaggregation + Prefix-KV-Cache + B>=12 zähmten 16K-Prompts auf 236 ms TTFT & 12.6 ms TPOT!',
          hintFeedback: 'Behalte Prompt >= 16K; wähle Disaggregiertes Prefill / Decode, Prefix KV-Cache Treffer und Batch >= 12.',
        },
      },
    },
  },
  'quantization-fp8-int4': {
    title: 'Quantisierung (FP8 / INT8 / INT4 / AWQ)',
    summary:
      'Schrumpfe ein 70B-LLM von 140 GB FP16 auf eine 80-GB-H100 bei 3.4× Decode-Speed: inspiziere Aktivierungs-Ausreißer, AWQ-1 %-Skalierung, Group-128 und FP8-KV-Cache.',
    params: {
      quantScheme: {
        label: 'Gewichts-Quantisierung',
        options: { 0: 'FP16 Basis (140 GB)', 1: 'Naives Per-Tensor INT4 (Crash!)', 2: 'FP8 W8A8 (H100 TensorCore)', 3: 'AWQ INT4 Group-128' },
      },
      groupSize: {
        label: 'Skalen-Granularität',
        options: { 0: 'Per-Tensor (Grob)', 1: 'Group-128 Feinskalen' },
      },
      outlierProtect: {
        label: 'Ausreißer-Schutz',
        options: { 0: 'Aus (Ausreißer kappen!)', 1: 'AWQ Salient 1 % / SmoothQuant' },
      },
      kvQuant: {
        label: 'KV-Cache-Präzision',
        options: { 0: 'FP16 KV-Cache', 1: 'FP8 KV-Cache (2× Batch)' },
      },
    },
    architecture: {
      title: 'Produktiver Quantisierungs-Stack: Ausreißer-Profil → AWQ 1 % Skala → Group-128 + FP8 KV',
      nodes: {
        calib: { label: 'Aktivierungs-Profiler', role: 'Erkennt extreme 1 % Ausreißer-Kanäle' },
        salient: { label: 'AWQ Kanal-Skala', role: 'Skaliert W·s & X/s vor 4-Bit-Rundung' },
        group: { label: 'Group-128 INT4', role: 'Senkt 70B-Gewichte 140 GB → 39.5 GB VRAM' },
        kernel: { label: 'Marlin + FP8 KV', role: 'Fused Dequant GEMM + 2× KV-Kapazität' },
        eval: { label: '3.39× · +0.6 % PPL', role: 'Passt 70B auf 1×H100 verlustfrei' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Decode-Tempo skaliert umgekehrt zur gelesenen Gewichtsgröße. FP8 oder AWQ INT4 bringt 70B auf eine 80-GB-GPU und schützt dabei die 1 % wichtigsten Ausreißer-Kanäle.',
        codeLines: [
          '# Activation-Aware Weight Quantization (AWQ) + FP8 KV-Cache',
          's = activation_rms.pow(alpha)           # Top 1 % Salient-Kanäle schützen',
          'W_scaled = W * s                        # Äquivalent: (W*s) @ (X/s) == W @ X',
          'W_q, scales = quantize_group128_int4(W_scaled)',
          'out = marlin_fused_w4a16_gemm(X / s, W_q, scales)',
          '# 39.5 GB VRAM · 3.39x Decode-Speedup · nur +0.6 % Perplexity!',
        ],
        challenge: {
          prompt:
            'Warum bewahrt Activation-Aware Weight Quantization (AWQ) bei 4-Bit nahezu FP16-Genauigkeit, während naives Per-Tensor INT4 die Perplexity (+28.5 %) crasht?',
          choices: {
            protect_outliers: 'Es erkennt die ~1 % markanten Kanäle durch große Aktivierungs-Ausreißer und skaliert sie mit feinen Group-128-Skalen vor der Rundung',
            round_zero: 'Es setzt jedes Gewicht über 1.0 dauerhaft auf Null',
            skip_scales: 'Es entfernt alle Skalierungsfaktoren für ein einziges globales Gitter',
          },
          successFeedback: 'Volltreffer! Nur 1 % aktivierungs-relevante Kanäle zu schützen verhindert den 4-Bit-Kollaps komplett!',
          hintFeedback: 'Vergleiche Naives Per-Tensor INT4 (+28.5 % PPL!) mit AWQ INT4 Group-128 (+0.6 % PPL)!',
        },
      },
      intermediate: {
        summary:
          'FP16 70B benötigt 140 GB VRAM (2+ GPUs)! Wechsle auf FP8 W8A8 oder AWQ INT4 Group-128 mit Ausreißer-Schutz für 1×80 GB H100 bei PPL Loss <= 1.5 %.',
        codeLines: [
          '# 70B auf 1x80GB H100 mit < 1.5 % Perplexity-Verlust betreiben',
          'llm = vLLM(model="Llama-70B-AWQ", quantization="awq_marlin",',
          '           kv_cache_dtype="fp8", tensor_parallel_size=1)',
          'assert vram_gb <= 80.0 and ppl_degrade_pct <= 1.5',
          '# Halbiert GPU-Bedarf und beschleunigt HBM-Decode massiv!',
          'print(f"Single H100 Fit: {vram_gb} GB")',
        ],
        challenge: {
          prompt:
            '70B auf 1×80-GB-GPU passen: FP16 brauchte 140 GB! Erreiche 1×80GB = FITS und PPL Loss <= 1.5 %.',
          successFeedback: 'Single-GPU 70B-Serving freigeschaltet! VRAM unter 80 GB bei nahezu verlustfreier Perplexity.',
          hintFeedback: 'Wähle FP8 W8A8 oder AWQ INT4 Group-128 (mit Group-128 + AWQ Salient 1 % AN).',
        },
      },
      advanced: {
        summary:
          'Naives Per-Tensor INT4 ohne Schutz crasht die Perplexity (+28.5 %)! Kombiniere AWQ INT4 Group-128 + Feinskalen + AWQ Salient 1 % + FP8 KV für QUANT OPTIMAL (3.39×, <= 45 GB, <= 1 % PPL).',
        codeLines: [
          '# Staff 3.4x Single-GPU 70B Quantisierungs-Stack (AWQ + Group-128 + FP8 KV)',
          'cfg = QuantConfig(method="awq", bits=4, group_size=128, salient_pct=1.0)',
          'engine = Engine(weights=quantize(model_70b, cfg), kv_dtype="fp8")',
          'assert vram_gb <= 45.0 and ppl_degrade_pct <= 1.0 and decode_speedup >= 3.0',
          '# 39.5 GB VRAM · 3.39x Speedup · +0.6 % PPL · QUANT OPTIMAL!',
          'assert status == "QUANT OPTIMAL"',
        ],
        challenge: {
          prompt:
            'Staff 4-Bit-Meisterschaft: Heile +28.5 % Ausreißer-Kollaps zu QUANT OPTIMAL (VRAM <= 45 GB, Speed >= 3.0×, PPL <= 1.0 %)!',
          successFeedback: '4-Bit-Serving gemeistert! AWQ Group-128 + Salient-Skala + FP8 KV trafen 39.5 GB, 3.39× und +0.6 % PPL!',
          hintFeedback: 'Wähle AWQ INT4 Group-128, Group-128 Feinskalen, AWQ Salient 1 % und FP8 KV-Cache.',
        },
      },
    },
  },
  'continuous-batching': {
    title: 'Continuous / In-Flight Batching',
    summary:
      'Sieh 3D-GPU-Spuren lückenlos laufen: ersetze 68 % statische Padding-Blasen durch Iterations-Scheduling und Chunked Prefill für 2.840+ tok/s bei 24 ms P99.',
    params: {
      schedulerMode: {
        label: 'Batch-Scheduler-Modus',
        options: { 0: 'Statisches Batching (Wartet auf Längste!)', 1: 'Continuous Iterations-Batching' },
      },
      chunkedPrefill: {
        label: 'Chunked Prefill',
        options: { 0: 'Aus (Prefill staut Decode!)', 1: 'Chunked Prefill (512-Tok)' },
      },
      maxBatchTokens: { label: 'Max. Batch-Tokens / Iteration' },
      reqSkew: {
        label: 'Ausgabelängen-Verteilung',
        options: { 0: 'Gleichmäßige Längen', 1: '10× Längen-Skew (50 vs 500 Tok)' },
      },
    },
    architecture: {
      title: 'In-Flight Continuous Batching: Iterations-Slot-Eviction + 512-Tok Chunked Prefill',
      nodes: {
        queue: { label: 'Skewed Req-Queue', role: 'Mix aus 50-Tok- & 500-Tok-Streams' },
        iter: { label: 'Iterations-Scheduler', role: 'Räumt EOS sofort & füllt jeden Schritt nach' },
        chunk: { label: 'Chunked Prefill', role: 'Hängt 512-Tok-Prefill an aktives Decode' },
        slot: { label: '4096 Token-Budget', role: 'Sättigt GPU ohne P99-Latenzsprung' },
        eval: { label: '2.841 t/s · 24ms P99', role: '6 % Blasen · 6.7× über Statik-Batch' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Statisches Batching wartet auf die langsamste Sequenz (68 % Leerlauf). Continuous Batching gibt fertige EOS-Slots bei jedem Token-Schritt frei und zieht Wartende sofort nach.',
        codeLines: [
          '# Iterations-Level Continuous Batching + Chunked Prefill Schleife',
          'while active_reqs or waiting_queue:',
          '    active_reqs = [r for r in active_reqs if not r.finished]  # Sofort frei!',
          '    batch = pack_decode_plus_prefill_chunks(active_reqs, waiting_queue, budget=4096)',
          '    next_tokens = model.step_ragged_batch(batch)',
          '# Beseitigt 68 % statische Blasen -> 6.7x höherer Durchsatz!',
        ],
        challenge: {
          prompt:
            'Wie erzielt Continuous (In-Flight) Batching 5–8× höheren Durchsatz als statisches Batching bei realistischem LLM-Traffic?',
          choices: {
            slot_evict: 'Es plant pro einzelnem Token-Schritt, räumt fertige EOS-Sequenzen sofort und füllt wartende Anfragen ohne Wellen-Barrieren nach',
            pad_all: 'Es polstert jede kurze Anfrage mit Dummy-Tokens bis zur maximalen Kontextlänge auf',
            one_by_one: 'Es verarbeitet strikt nur eine Anfrage gleichzeitig in FIFO-Reihenfolge',
          },
          successFeedback: 'Volltreffer! Iterations-Level-Eviction eliminiert Leerlaufblasen komplett!',
          hintFeedback: 'Vergleiche Statisches Batching (68 % Blasen!) mit Continuous Iterations-Batching (6 %)!',
        },
      },
      intermediate: {
        summary:
          'Statisches Batching bei 10× Skew verschwendet 68 % Slots (466 tok/s)! Aktiviere Continuous Iterations-Batching für Bubble Waste <= 20 % und Durchsatz >= 2.000 tok/s.',
        codeLines: [
          '# Statische Batch-Wellen durch Iterations-Scheduling ersetzen',
          'scheduler = ContinuousBatchScheduler(max_num_batched_tokens=2048)',
          'for step in engine_loop:',
          '    scheduler.evict_eos_and_admit_waiting()',
          'assert bubble_waste_pct <= 20 and throughput_tok_s >= 2000',
          '# Hebt Durchsatz bei Skew-Traffic sofort um >5x!',
        ],
        challenge: {
          prompt:
            'Statische Blasen platzen lassen: 68 % Slots lagen brach! Aktiviere Continuous Batching für Waste <= 20 % und Durchsatz >= 2.000 t/s.',
          successFeedback: 'Statische Blasen beseitigt! Continuous Scheduling hob den Durchsatz über 2.300 tok/s.',
          hintFeedback: 'Stelle Batch-Scheduler-Modus auf Continuous Iterations-Batching.',
        },
      },
      advanced: {
        summary:
          'Statisches Batching + ungechunktes Prefill + 512-Token-Budget drosselt auf 284 tok/s und 145 ms P99! Aktiviere Continuous + Chunked Prefill + 2048–6144 Tok/Iter für BATCHING OPTIMAL.',
        codeLines: [
          '# Staff vLLM / Sarathi-Serve Produktions-Scheduler-Tuning',
          'cfg = EngineArgs(enable_chunked_prefill=True, max_num_batched_tokens=4096)',
          '# Fügt 512-Tok-Prefill-Chunks nahtlos in aktive Decode-Ströme!',
          'assert bubble_waste_pct <= 8 and p99_itl_ms <= 30.0',
          'assert throughput_tok_s >= 2500',
          '# 2.841 tok/s · 24.0 ms P99 ITL · 6 % Blasen · BATCHING OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Staff Scheduler-Meisterschaft: Heile 145 ms Stalls & 284 t/s zu BATCHING OPTIMAL (Durchsatz >= 2.500 t/s, P99 ITL <= 30 ms)!',
          successFeedback: 'Continuous Batching gemeistert! Chunked Prefill + 2048–6144 Budget trafen 2.841 t/s bei 24 ms P99!',
          hintFeedback: 'Aktiviere Continuous Batching, Chunked Prefill (512-Tok) und stelle Max. Batch-Tokens auf 2048–6144.',
        },
      },
    },
  },
  'paged-attention': {
    title: 'PagedAttention & Block-Tabellen',
    summary:
      'Sieh eine OS-artige 3D-Block-Tabelle nicht-zusammenhängende 16-Token-KV-Seiten in HBM verstreuen: 68 % Fragmentierung sinken auf 3.5 % plus Copy-on-Write Prefix-Sharing.',
    params: {
      kvAllocMode: {
        label: 'KV-Cache-Allokator',
        options: { 0: 'Zusammenhängend Max-Len (68 % Verlust!)', 1: 'PagedAttention Virtuelle Blöcke' },
      },
      blockSizeTok: {
        label: 'KV-Seiten-Blockgröße',
        options: { 0: '16 Tokens / Seite (3.5 % Verlust)', 1: '256 Tokens / Seite (24 % Verlust)' },
      },
      prefixCow: {
        label: 'Copy-on-Write Prefix-Sharing',
        options: { 0: 'Aus (Prompts duplizieren)', 1: 'An (Ref-Counted Geteilte Seiten)' },
      },
      concurrentReqs: { label: 'Gleichzeitige Aktive Anfragen' },
    },
    architecture: {
      title: 'vLLM PagedAttention: Logische KV-Blöcke → Block-Tabelle → Physisches HBM + CoW',
      nodes: {
        logical: { label: 'Logische KV-Sicht', role: 'Zusammenhängender Token-Index pro Anfrage' },
        table: { label: 'Seq-Block-Tabelle', role: 'Ordnet Seite i → physischem HBM-Frame zu' },
        pool: { label: '16-Tok HBM-Pool', role: 'Bedarfs-Allokation · 3.5 % Internverlust' },
        cow: { label: 'Prefix Copy-on-Write', role: 'Geteilte System-Prompt-Frames per Ref-Count' },
        eval: { label: '122 Max Batch (5.5×)', role: 'Keine externe Frag · 42 % Prefix gespart' },
      },
    },
    tiers: {
      basic: {
        summary:
          'PagedAttention überträgt OS-Paging auf KV-Caches: jede Sequenz nutzt feste 16-Token-Blöcke an beliebigen HBM-Adressen und senkt Speicherverlust von 68 % auf < 4 %.',
        codeLines: [
          '# PagedAttention: Virtuelles OS-Paging + Copy-on-Write Prefix-Blöcke',
          'block_table[req_id] = [phys_shared_p0, phys_shared_p1, alloc_free_block()]',
          'for logical_blk, phys_id in enumerate(block_table[req_id]):',
          '    k_blk, v_blk = physical_kv_pool[phys_id]  # Nicht-zusammenhängend!',
          '    attn_out = paged_attention_kernel(q, k_blk, v_blk)',
          '# Senkt KV-Fragmentierung 68 % -> 3.5 % und erlaubt 5.5x größere Batches!',
        ],
        challenge: {
          prompt:
            'Wie eliminiert PagedAttention die ~68 % KV-Cache-Speicherverschwendung zusammenhängender Vorab-Allokation?',
          choices: {
            virtual_pages: 'Es zerlegt den KV-Cache in kleine Seiten fester Größe nach Bedarf via Block-Tabelle und entfernt reservierte Schwänze sowie externe Fragmentierung',
            shrink_heads: 'Es löscht 70 % der Transformer-Attention-Köpfe vor dem Serving',
            disk_swap: 'Es schreibt alle KV-Vektoren direkt auf eine SSD statt in GPU-HBM',
          },
          successFeedback: 'Volltreffer! Virtuelle Block-Tabellen entfernen Fragmentierung UND ermöglichen Copy-on-Write Prefix-Sharing!',
          hintFeedback: 'Vergleiche Zusammenhängend Max-Len (68 % Verlust!) mit PagedAttention (3.5 %)!',
        },
      },
      intermediate: {
        summary:
          'Zusammenhängende Allokation deckelt bei 22 und stürzt bei 32 Anfragen mit OOM ab! Aktiviere PagedAttention (16-Tok-Seiten) für Healthy Pool und Waste <= 5 %.',
        codeLines: [
          '# Von Zusammenhängend -> PagedAttention (16-Tok-Seiten) wechseln',
          'kv_mgr = PagedBlockManager(block_size=16, num_gpu_blocks=4096)',
          'for req in active_32_reqs:',
          '    kv_mgr.allocate_on_demand(req)  # Allokiert nur nötige 16-Tok-Frames',
          'assert not kv_oom and frag_waste_pct <= 5.0',
          '# Hebt Max-Batch 22 -> 84+ auf exakt derselben GPU!',
        ],
        challenge: {
          prompt:
            'KV-OOM heilen: 32 Anfragen sprengten den 22-Slot-Pool! Aktiviere PagedAttention für Healthy KV Pool und Waste <= 5 %.',
          successFeedback: 'KV-Fragmentierung gelöst! 16-Token-Seiten nahmen alle 32 Anfragen mit 3.5 % Verlust auf.',
          hintFeedback: 'Wähle PagedAttention Virtuelle Blöcke (16 Tokens / Seite beibehalten).',
        },
      },
      advanced: {
        summary:
          '96 parallele Agent-Anfragen sprengen sowohl zusammenhängende Allokation als auch 256-Token-Blöcke! Behalte Anfragen >= 96 und aktiviere PagedAttention + 16-Tok + Copy-on-Write für PAGED OPTIMAL.',
        codeLines: [
          '# Staff 96-Agent Hoch-Parallelitäts-KV-Pool (16-Tok + Prefix CoW)',
          'cfg = CacheConfig(block_size=16, enable_prefix_caching=True)',
          'pool = PagedKVPool(cfg)  # Ref-Count für geteilte 4K-System-Prompts',
          'assert concurrent_reqs >= 96 and max_batch >= 120 and frag_waste <= 4.0',
          '# 122 Max Batch · 3.5 % Frag · 42 % Prefix gespart · PAGED OPTIMAL!',
          'assert status == "PAGED OPTIMAL"',
        ],
        challenge: {
          prompt:
            'Staff 96-Agent-Parallelität: Behalte Anfragen >= 96 und erreiche PAGED OPTIMAL (Healthy KV Pool, Frag Waste <= 4 %)!',
          successFeedback: 'PagedAttention gemeistert! 16-Tok-Frames + CoW Prefix-Sharing tragen 122 Agenten sauber!',
          hintFeedback: 'Behalte Anfragen >= 96; aktiviere PagedAttention, 16 Tokens / Seite und Copy-on-Write Prefix-Sharing.',
        },
      },
    },
  },
  'speculative-decoding': {
    title: 'Speculative Decoding & Verifikation',
    summary:
      'Sieh ein schnelles 3D-Draft-Modell γ Tokens vorschlagen, die das Target-LLM in einem einzigen parallelen Durchlauf prüft — bis 2.76× beweisbar verlustfrei.',
    params: {
      draftPolicy: {
        label: 'Draft-Vorschlagsmodell',
        options: { 0: 'Keins (Autoregressiv 1.0×)', 1: 'Schwaches Draft (α = 0.25)', 2: 'Abgestimmtes Small / EAGLE (α = 0.82)' },
      },
      gammaK: { label: 'Spekulativer Vorausblick (γ)' },
      exactVerify: {
        label: 'Verifikations-Sampling',
        options: { 0: 'Gierige Näherung (Drift!)', 1: 'Exaktes Modifiziertes Rejection' },
      },
    },
    architecture: {
      title: 'Verlustfreies Speculative Decoding: Schnelles Draft γ → 1 Paralleler Target-Pass → Exaktes Rejection',
      nodes: {
        draft: { label: 'Abgestimmtes Draft (γ=5)', role: 'Kleines/EAGLE-Modell schlägt 5 Tokens vor' },
        target: { label: '1× Target-Verify-Pass', role: 'Prüft alle γ+1 Stellen in 1 HBM-Sweep' },
        verify: { label: 'Exaktes Rejection-Gate', role: 'Akzeptiert min(1, p/q) — 0 % Drift' },
        bonus: { label: 'Gratis Bonus-Token', role: 'Liefert 3.87 erwartete Tokens pro Schritt' },
        eval: { label: '2.76× Verlustfrei', role: 'Exakte Target-Verteilung p(x) erhalten' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Speculative Decoding nutzt freie Tensor-Core-FLOPs beim Decode: ein kleines Draft schlägt γ Tokens vor, das große Target prüft alle parallel in EINEM Schritt per exaktem Rejection Sampling.',
        codeLines: [
          '# Verlustfreies Speculative Decoding mit Exaktem Rejection Sampling',
          'draft_toks, q = draft_model.propose(ctx, gamma=5)',
          'p = target_model.forward_parallel(ctx + draft_toks)  # 1 HBM-Sweep!',
          'for x_i, p_i, q_i in zip(draft_toks, p, q):',
          '    if rand() < min(1.0, p_i[x_i] / q_i[x_i]): accept(x_i)',
          '    else: emit(sample(norm(relu(p_i - q_i)))); break  # Exaktes p(x)!',
        ],
        challenge: {
          prompt:
            'Warum kann Speculative Decoding ein 70B-LLM um 2.5–3× beschleunigen bei NULL mathematischem Qualitätsverlust?',
          choices: {
            parallel_verify: 'Das parallele Prüfen von γ Draft-Tokens reitet auf demselben HBM-Gewichts-Sweep wie 1 Token, und modifiziertes Rejection Sampling garantiert exakt p(x)',
            lower_precision: 'Es wandelt das Target-Modell bei jedem Schritt in 1-Bit-Binärgewichte um',
            skip_target: 'Es ruft das Target-Modell nur alle 100 Tokens auf ohne Zwischenprüfung',
          },
          successFeedback: 'Volltreffer! Parallele Prüfung füllt freie Tensor-Cores während Rejection Sampling exakt p(x) wahrt!',
          hintFeedback: 'Vergleiche Autoregressiv 1.0× mit Abgestimmtes Small / EAGLE γ=5 + Exaktes Rejection (2.76×)!',
        },
      },
      intermediate: {
        summary:
          'Autoregressives Decoding steckt bei 1.0× fest! Aktiviere das abgestimmte Draft-Modell mit Exaktem Rejection für >= 2.2× verlustfreien Speedup.',
        codeLines: [
          '# Abgestimmte Draft-Spekulation (EAGLE / Distilled 1B Draft) aktivieren',
          'engine = SpeculativeEngine(target="70B", draft="EAGLE-70B", gamma=5)',
          'out = engine.generate(prompt, exact_rejection=True)',
          'assert out.lossless and out.wall_speedup_x >= 2.2',
          '# Fast 3x schnellere interaktive Einzelstream-Latenz!',
          'print(f"Lossless Speedup={out.wall_speedup_x}x")',
        ],
        challenge: {
          prompt:
            '1.0×-Mauer durchbrechen: Aktiviere Speculative Decoding für Exact Target = Lossless und Wall Speedup >= 2.2×.',
          successFeedback: 'Spekulative Beschleunigung aktiv! Über 2.5× beweisbar verlustfreier Speedup erreicht.',
          hintFeedback: 'Wähle Abgestimmtes Small / EAGLE (α = 0.82) und behalte Exaktes Rejection AN.',
        },
      },
      advanced: {
        summary:
          'Ein schwaches Draft (α=0.25) mit γ=12 und ungenauer Prüfung verursacht Drift UND bremst auf 0.68×! Tune auf Abgestimmtes Draft, γ=4–7 und Exaktes Rejection für SPECULATIVE OPTIMAL.',
        codeLines: [
          '# Staff Speculative Tuning: Sweet-Spot γ=5 + Exaktes Rejection',
          'alpha = measure_draft_acceptance(draft, target)  # Muss >= 0.75 sein!',
          'gamma_opt = argmax_k(expected_tokens(alpha, k) / (1 + k * c_draft))',
          'assert gamma_opt in range(4, 8) and exact_rejection is True',
          'assert wall_speedup_x >= 2.6 and lossless is True',
          '# 2.76x Speedup · 3.87 E[Tok/Step] · Verlustfrei · SPECULATIVE OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Staff Speculative-Tuning: Heile 0.68× Bremse & Drift zu SPECULATIVE OPTIMAL (Lossless, Wall Speedup >= 2.6×)!',
          successFeedback: 'Speculative Decoding gemeistert! Abgestimmtes Draft + γ=4–7 + Exaktes Rejection trafen 2.76×!',
          hintFeedback: 'Wähle Abgestimmtes Small / EAGLE, Exaktes Rejection und Vorausblick γ auf 4–7.',
        },
      },
    },
  },
  'latency-throughput-routing': {
    title: 'Latenz vs. Durchsatz & Routing',
    summary:
      'Navigiere die 3D-Pareto-Front: kombiniere Semantik-Cache, 8B→70B-Kaskade, KV-Queue-Autoscaling und Knie-Batching für 6.8× niedrigere Kosten unter SLA.',
    params: {
      routingTier: {
        label: 'Modell-Routing-Strategie',
        options: { 0: 'Aller Traffic → 70B ($2.85/1M)', 1: 'Komplexitäts-Router + 8B→70B Kaskade' },
      },
      semanticCache: {
        label: 'Semantik- & Prefix-Cache',
        options: { 0: 'Aus (Jede Anfrage neu rechnen)', 1: 'Semantik- + Prompt-Prefix-Cache' },
      },
      autoscaleMetric: {
        label: 'Autoscaling-Trigger',
        options: { 0: 'Host CPU % (Blind für KV-Queue!)', 1: 'KV-Cache % + Queue-Tiefe' },
      },
      targetBatch: { label: 'Ziel-Batch-Betriebspunkt' },
    },
    architecture: {
      title: 'Pareto LLM-Gateway: Semantik-Cache → 8B→70B Kaskade → Knie-Batching → KV-Autoscaler',
      nodes: {
        cache: { label: 'Semantik-Cache', role: '32 % Soforttreffer bei <15 ms & $0 GPU' },
        router: { label: 'Komplexitäts-Router', role: 'Leitet 75 % leichte Anfragen auf schnelles 8B' },
        cascade: { label: '8B→70B Kaskade', role: 'Eskaliert unsichere Antworten an 70B' },
        scale: { label: 'KV-Queue-Autoscaler', role: 'Skaliert bei 75 % KV vor SLA-Verstoß' },
        eval: { label: '$0.42/1M · 87ms P95', role: '6.8× günstiger · 96 % Güte · SLA PASS' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Produktive LLM-Gateways verschieben die gesamte Pareto-Front: Semantik-Cache fängt Wiederholungen ab, 8B→70B-Kaskaden sparen ~80 % Kosten, und KV-Autoscaling schützt SLAs.',
        codeLines: [
          '# Pareto-Optimales LLM-Gateway: Semantik-Cache + 8B->70B Kaskade',
          'if (hit := semantic_cache.lookup(query, sim>=0.96)): return hit',
          'ans, conf = fast_8b_pool.generate_with_logprob(query)',
          'if conf < 0.82: ans = frontier_70b_pool.generate(query)  # Kaskade!',
          'autoscale_on(metrics=["gpu_kv_cache_pct", "num_waiting_reqs"])',
          '# Senkt Kosten $2.85 -> $0.42 / 1M Tok bei 87ms P95 & 96 % Qualität!',
        ],
        challenge: {
          prompt:
            'Wie senkt ein produktives LLM-Gateway die Serving-Kosten um ~6× bei interaktiver P95-Latenz unter 250 ms und ~96 % Qualität?',
          choices: {
            cascade_cache: 'Es kombiniert Semantik-/Prefix-Caching mit einer Konfidenz-gesteuerten 8B→70B-Kaskade und skaliert Replikas nach GPU-KV-Cache + Queue-Tiefe',
            always_largest: 'Es zwingt 100 % aller Anfragen bei Batch 128 auf ein 70B-Modell',
            cpu_autoscale: 'Es deaktiviert Caching und skaliert GPU-Pods nur bei Host-CPU > 90 %',
          },
          successFeedback: 'Volltreffer! Caching + 8B→70B-Kaskaden + KV-Autoscaling verschieben die gesamte Pareto-Front!',
          hintFeedback: 'Vergleiche Aller Traffic → 70B ($2.85/1M) mit Komplexitäts-Router + Semantik-Cache ($0.42/1M)!',
        },
      },
      intermediate: {
        summary:
          '100 % 70B bei Batch 64 kostet $2.85/1M UND reißt das 250 ms SLA (646 ms)! Aktiviere Kaskaden-Routing und senke Ziel-Batch <= 32 für SLA PASS unter $0.70/1M.',
        codeLines: [
          '# Kosten 5x senken & 250ms TTFT SLA wiederherstellen',
          'gateway = Router(fast_tier="8B", fallback="70B", conf_thresh=0.82)',
          'pool.set_target_batch(24)  # Links vom P95-Latenz-Knie bleiben!',
          'assert cost_per_1m_usd <= 0.70 and p95_ttft_ms <= 250',
          '# Bewahrt 96 % Qualität bei ~80 % geringeren GPU-Kosten!',
          'print(f"Cost=${cost_per_1m_usd}/1M, P95={p95_ttft_ms}ms")',
        ],
        challenge: {
          prompt:
            '$2.85/1M & SLA-Bruch heilen: Aktiviere Kaskaden-Routing + Knie-Batching für Cost <= $0.70/1M und 250ms SLA = PASS.',
          successFeedback: 'SLA geheilt & Kosten gedrückt! Kaskade + Knie-Batching senkten Kosten unter $0.70/1M.',
          hintFeedback: 'Wähle Komplexitäts-Router + 8B→70B Kaskade und Ziel-Batch <= 32.',
        },
      },
      advanced: {
        summary:
          'Nur 70B + kein Cache + CPU-Autoscaling + Batch 64 sprengt P95 auf 926 ms bei $2.85/1M! Aktiviere alle 4 Pareto-Hebel (Kaskade, Semantik-Cache, KV-Autoscale, Batch <= 32) für PARETO OPTIMAL.',
        codeLines: [
          '# Staff Globales LLM-Gateway (PARETO OPTIMAL: $0.42/1M · 87ms P95)',
          'gw = LLMGateway(cache="semantic+prefix", cascade="8B->70B")',
          'hpa = Autoscaler(metric="vllm:gpu_cache_usage_perc", target=0.75)',
          'gw.set_batch_knee(24)  # Vermeidet >32 Queueing-Klippe',
          'assert cost_per_1m_usd <= 0.50 and p95_ttft_ms <= 180',
          '# $0.42/1M · 87ms P95 TTFT · 96 % Qualität · PARETO OPTIMAL!',
        ],
        challenge: {
          prompt:
            'Staff Pareto-Front: Heile 926 ms CPU-Lag & $2.85/1M auf PARETO OPTIMAL (Cost <= $0.50/1M, P95 TTFT <= 180 ms)!',
          successFeedback: 'Pareto-Front gemeistert! Kaskade + Semantik-Cache + KV-Autoscaling + Batch <= 32 trafen $0.42/1M & 87 ms!',
          hintFeedback: 'Aktiviere 8B→70B Kaskade, Semantik-Cache, KV-Cache % + Queue-Tiefe und senke Batch <= 32.',
        },
      },
    },
  },
};
