export default {
  'prefill-vs-decode': {
    title: 'Régimes Prefill vs. Decode',
    summary:
      'Escaladez la Roofline GPU 3D : opposez le Prefill limité par le calcul (TTFT) au Decode limité par la bande passante HBM (TPOT), puis isolez-les par cache préfixe & désagrégation.',
    params: {
      serveArch: {
        label: 'Architecture Prefill / Decode',
        options: { 0: 'Co-Localisé Sans Chunks (Stalls !)', 1: 'Chunked Prefill (GPU Partagé)', 2: 'Prefill / Decode Désagrégé' },
      },
      batchSize: { label: 'Taille de Lot Decode (B)' },
      promptLenK: { label: 'Longueur Prompt (K Tokens)' },
      prefixCache: {
        label: 'Cache KV Préfixe',
        options: { 0: 'Désactivé (Recalcul Prompt)', 1: 'Hit Cache KV Préfixe' },
      },
    },
    architecture: {
      title: 'Serving Désagrégé : Pool Prefill Caché → Transfert KV → Pool Decode en Lot',
      nodes: {
        prefill: { label: 'Pool Prefill Calcul', role: 'Sature les Tensor Cores sur les GEMM' },
        cache: { label: 'Cache KV Préfixe', role: 'Évite de recalculer les prompts système' },
        split: { label: 'Transfert RDMA KV', role: 'Isole les pics TTFT du TPOT decode' },
        decode: { label: 'Pool Decode Lot', role: 'Amortit lectures HBM sur B flux' },
        eval: { label: 'Porte Roofline SLA', role: 'TTFT <= 350ms · TPOT <= 20ms · Haute Util' },
      },
    },
    tiers: {
      basic: {
        summary:
          'L’inférence LLM sépare deux régimes opposés : Prefill est limité par le calcul parallèle, tandis que Decode est limité par la bande passante HBM (relecture des poids par token).',
        codeLines: [
          '# Intensité Arithmétique Roofline : Prefill (GEMM) vs Decode (GEMV)',
          'prefill_ai = (2 * prompt_len * d * d) / (2 * d * d)  # ~prompt_len (Calcul !)',
          'decode_ai  = (2 * batch_size * d * d) / (2 * d * d)   # ~batch_size (HBM BW !)',
          'ttft_ms = prefill_flops / gpu_peak_tflops',
          'tpot_ms = (weight_bytes + kv_bytes) / hbm_bandwidth_gbps',
          '# Le batching monte l’AI decode ; cache préfixe & désagrégation gardent le SLA !',
        ],
        challenge: {
          prompt:
            'Pourquoi le décodage autorégressif d’une seule requête (Lot B = 1) est-il fortement limité par la bande passante HBM plutôt que par les FLOPs Tensor Core ?',
          choices: {
            bw_bound_decode: 'Chaque token généré relit tous les poids et le KV-cache depuis HBM pour un seul produit vecteur-matrice, laissant les Tensor Cores ~90 % inactifs',
            cpu_bound: 'La génération de tokens s’exécute intégralement sur le CPU hôte',
            no_kv_read: 'Le decode ne lit plus jamais les poids du modèle depuis HBM après le prefill',
          },
          successFeedback: 'Exact ! Recharger des milliards d’octets de poids pour un seul token rend B=1 profondément limité par HBM !',
          hintFeedback: 'Comparez Lot B = 1 (MEM-BW STARVED!) vs B = 16+ sur la Roofline 3D !',
        },
      },
      intermediate: {
        summary:
          'Co-localisé sans chunks à B = 1 sous-utilise le GPU (19 %) et fige TPOT à 55.6 ms ! Passez Lot >= 8 et activez Chunked Prefill ou Désagrégé.',
        codeLines: [
          '# Amortir lectures HBM par batching + supprimer blocages prefill',
          'engine = ServingEngine(mode="chunked_prefill", max_num_seqs=16)',
          'assert decode_batch_size >= 8  # Monte l’AI vers la crête Roofline !',
          'assert tpot_ms <= 25.0 and gpu_util_pct >= 45',
          '# Lisse la latence inter-token et triple l’utilisation GPU !',
          'print(f"TPOT={tpot_ms}ms, Util={gpu_util_pct}%")',
        ],
        challenge: {
          prompt:
            'Sortir de la Famine HBM : B=1 co-localisé bloquait à 55.6 ms TPOT ! Atteignez Batch >= 8, TPOT <= 25 ms et GPU Util >= 45 %.',
          successFeedback: 'Roofline franchie ! Batching + prefill fluide ont abaissé TPOT sous 25 ms.',
          hintFeedback: 'Passez en Chunked Prefill ou Désagrégé et montez Taille de Lot >= 8.',
        },
      },
      advanced: {
        summary:
          'Un prompt 16K sans chunks à B=1 explose TTFT > 2 000 ms et TPOT à 78.4 ms ! Gardez Prompt >= 16K et visez ROOFLINE OPTIMAL via Désagrégé, Cache Préfixe et Lot >= 12.',
        codeLines: [
          '# Staff Prefill/Decode Désagrégé + Cache KV pour Prompts 16K',
          'prefill_pool = PrefillWorkers(prefix_cache=True, chunk_size=512)',
          'decode_pool  = DecodeWorkers(target_batch=16, rdma_kv_import=True)',
          'assert prompt_k >= 16 and ttft_ms <= 350 and tpot_ms <= 20',
          'assert status == "ROOFLINE OPTIMAL"',
          '# Prompts 16K à 236ms TTFT · 12.6ms TPOT · 62 % Util GPU !',
        ],
        challenge: {
          prompt:
            'Roofline 16K Staff : Gardez Prompt >= 16K et atteignez ROOFLINE OPTIMAL (TTFT <= 350 ms, TPOT <= 20 ms) !',
          successFeedback: 'Roofline maîtrisée ! Pools désagrégés + cache préfixe + B>=12 tiennent 16K prompts à 236 ms TTFT & 12.6 ms TPOT !',
          hintFeedback: 'Gardez Prompt >= 16K ; choisissez Désagrégé, Hit Cache KV Préfixe et Lot >= 12.',
        },
      },
    },
  },
  'quantization-fp8-int4': {
    title: 'Quantification (FP8 / INT8 / INT4 / AWQ)',
    summary:
      'Réduisez un LLM 70B de 140 Go FP16 sur un seul H100 80 Go à 3.4× vitesse : explorez outliers d’activation, mise à l’échelle AWQ 1 %, Group-128 et KV-cache FP8.',
    params: {
      quantScheme: {
        label: 'Schéma de Quantification',
        options: { 0: 'Base FP16 (140 Go)', 1: 'INT4 Par-Tenseur Naïf (Crash !)', 2: 'FP8 W8A8 (H100 TensorCore)', 3: 'AWQ INT4 Group-128' },
      },
      groupSize: {
        label: 'Granularité d’Échelle',
        options: { 0: 'Par-Tenseur (Grossier)', 1: 'Échelles Fines Group-128' },
      },
      outlierProtect: {
        label: 'Protection des Outliers',
        options: { 0: 'Off (Écrête Outliers !)', 1: 'AWQ Saillant 1 % / SmoothQuant' },
      },
      kvQuant: {
        label: 'Précision KV-Cache',
        options: { 0: 'KV-Cache FP16', 1: 'KV-Cache FP8 (2× Lot)' },
      },
    },
    architecture: {
      title: 'Stack Quantification : Profilage Outliers → Échelle AWQ 1 % → Group-128 + FP8 KV',
      nodes: {
        calib: { label: 'Profileur Activations', role: 'Repère 1 % de canaux à pics extrêmes' },
        salient: { label: 'Échelle Canal AWQ', role: 'Applique W·s & X/s avant arrondi 4-bit' },
        group: { label: 'Group-128 INT4', role: 'Compresse 70B de 140 Go → 39.5 Go VRAM' },
        kernel: { label: 'Marlin + FP8 KV', role: 'GEMM fusionné + capacité KV doublée' },
        eval: { label: '3.39× · +0.6 % PPL', role: '70B sur 1×H100 quasi sans perte' },
      },
    },
    tiers: {
      basic: {
        summary:
          'La vitesse decode augmente quand les octets lus en HBM diminuent. FP8 ou AWQ INT4 fait tenir 70B sur un GPU 80 Go en protégeant les 1 % de canaux saillants.',
        codeLines: [
          '# Quantification AWQ Sensible aux Activations + KV-Cache FP8',
          's = activation_rms.pow(alpha)           # Protéger top 1 % canaux saillants',
          'W_scaled = W * s                        # Équivalent : (W*s) @ (X/s) == W @ X',
          'W_q, scales = quantize_group128_int4(W_scaled)',
          'out = marlin_fused_w4a16_gemm(X / s, W_q, scales)',
          '# 39.5 Go VRAM · 3.39x accélération · seulement +0.6 % perplexité !',
        ],
        challenge: {
          prompt:
            'Pourquoi AWQ conserve-t-il quasi toute la précision FP16 en 4 bits alors qu’INT4 naïf par tenseur effondre la perplexité (+28.5 %) ?',
          choices: {
            protect_outliers: 'Il identifie les ~1 % de canaux saillants portés par les grands outliers d’activation et les met à l’échelle en groupes fins de 128 avant arrondi',
            round_zero: 'Il met à zéro tous les poids dont la magnitude dépasse 1.0',
            skip_scales: 'Il supprime tous les facteurs d’échelle pour une grille entière unique',
          },
          successFeedback: 'Bravo ! Protéger seulement 1 % de canaux saillants empêche l’effondrement 4-bit !',
          hintFeedback: 'Comparez INT4 Naïf (+28.5 % PPL!) vs AWQ INT4 Group-128 (+0.6 % PPL) !',
        },
      },
      intermediate: {
        summary:
          'FP16 70B exige 140 Go VRAM (2+ GPUs) ! Passez en FP8 W8A8 ou AWQ INT4 Group-128 avec protection outliers pour tenir sur 1×80 Go avec PPL <= 1.5 %.',
        codeLines: [
          '# Faire tenir 70B sur 1x80Go H100 avec < 1.5 % perte PPL',
          'llm = vLLM(model="Llama-70B-AWQ", quantization="awq_marlin",',
          '           kv_cache_dtype="fp8", tensor_parallel_size=1)',
          'assert vram_gb <= 80.0 and ppl_degrade_pct <= 1.5',
          '# Divise les GPU par deux tout en accélérant le decode HBM !',
          'print(f"Single H100 Fit: {vram_gb} GB")',
        ],
        challenge: {
          prompt:
            '70B sur 1×80 Go : FP16 demandait 140 Go ! Atteignez 1×80GB = FITS et PPL Loss <= 1.5 %.',
          successFeedback: '70B sur 1 seul GPU débloqué ! VRAM sous 80 Go avec perplexité quasi intacte.',
          hintFeedback: 'Sélectionnez FP8 W8A8 ou AWQ INT4 Group-128 (avec Group-128 + AWQ Saillant 1 %).',
        },
      },
      advanced: {
        summary:
          'INT4 naïf sans protection effondre la perplexité (+28.5 %) ! Passez à AWQ INT4 Group-128 + Échelles Fines + AWQ Saillant 1 % + KV FP8 pour QUANT OPTIMAL (3.39×, <= 45 Go, <= 1 % PPL).',
        codeLines: [
          '# Stack Quantification 70B 3.4x Staff (AWQ + Group-128 + FP8 KV)',
          'cfg = QuantConfig(method="awq", bits=4, group_size=128, salient_pct=1.0)',
          'engine = Engine(weights=quantize(model_70b, cfg), kv_dtype="fp8")',
          'assert vram_gb <= 45.0 and ppl_degrade_pct <= 1.0 and decode_speedup >= 3.0',
          '# 39.5 Go VRAM · 3.39x Vitesse · +0.6 % PPL · QUANT OPTIMAL !',
          'assert status == "QUANT OPTIMAL"',
        ],
        challenge: {
          prompt:
            'Maîtrise 4-Bit Staff : Corrigez l’effondrement +28.5 % vers QUANT OPTIMAL (VRAM <= 45 Go, Speed >= 3.0×, PPL <= 1.0 %) !',
          successFeedback: 'Serving 4-bit maîtrisé ! AWQ Group-128 + saillants + FP8 KV atteignent 39.5 Go, 3.39× et +0.6 % PPL !',
          hintFeedback: 'Choisissez AWQ INT4 Group-128, Échelles Fines Group-128, AWQ Saillant 1 % et KV-Cache FP8.',
        },
      },
    },
  },
  'continuous-batching': {
    title: 'Continuous / In-Flight Batching',
    summary:
      'Voyez les voies GPU 3D se remplir en continu : remplacez 68 % de bulles statiques par l’éviction par itération et le chunked prefill pour 2 840+ tok/s à 24 ms P99.',
    params: {
      schedulerMode: {
        label: 'Mode Ordonnanceur',
        options: { 0: 'Batching Statique (Attend le Long !)', 1: 'Batching Continu par Itération' },
      },
      chunkedPrefill: {
        label: 'Chunked Prefill',
        options: { 0: 'Off (Prefill Bloque Decode !)', 1: 'Chunked Prefill (512-tok)' },
      },
      maxBatchTokens: { label: 'Max Tokens / Itération' },
      reqSkew: {
        label: 'Distribution des Longueurs',
        options: { 0: 'Longueurs Uniformes', 1: 'Biais 10× (50 vs 500 tok)' },
      },
    },
    architecture: {
      title: 'In-Flight Continuous Batching : Éviction par Itération + Chunked Prefill 512-Tok',
      nodes: {
        queue: { label: 'File Biaisée 10×', role: 'Mélange flux de 50 et 500 tokens' },
        iter: { label: 'Ordonnanceur Itération', role: 'Évince EOS et remplit à chaque pas' },
        chunk: { label: 'Chunked Prefill', role: 'Glisse chunks 512-tok dans le decode actif' },
        slot: { label: 'Budget 4096 Tok', role: 'Sature le GPU sans pic P99' },
        eval: { label: '2 841 t/s · 24ms P99', role: '6 % bulles · 6.7× vs statique' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Le batching statique attend la requête la plus lente (68 % inactif). Le batching continu libère les slots EOS à chaque token et insère aussitôt les requêtes en attente.',
        codeLines: [
          '# Boucle Continuous Batching par Itération + Chunked Prefill',
          'while active_reqs or waiting_queue:',
          '    active_reqs = [r for r in active_reqs if not r.finished]  # Libre !',
          '    batch = pack_decode_plus_prefill_chunks(active_reqs, waiting_queue, budget=4096)',
          '    next_tokens = model.step_ragged_batch(batch)',
          '# Supprime 68 % de bulles statiques -> débit 6.7x supérieur !',
        ],
        challenge: {
          prompt:
            'Comment le Continuous (In-Flight) Batching multiplie-t-il par 5–8× le débit face au batching statique sur un trafic hétérogène ?',
          choices: {
            slot_evict: 'Il ordonnance à chaque itération de token, évinçant immédiatement les séquences EOS terminées pour y glisser des requêtes en attente',
            pad_all: 'Il complète toutes les courtes requêtes avec des tokens factices jusqu’au contexte max',
            one_by_one: 'Il force le GPU à ne traiter strictement qu’une requête à la fois en FIFO',
          },
          successFeedback: 'Exact ! L’éviction à l’itération supprime totalement les bulles de fin de vague !',
          hintFeedback: 'Comparez Batching Statique (68 % Bulles !) et Batching Continu (6 %) !',
        },
      },
      intermediate: {
        summary:
          'Le batching statique avec biais 10× gaspille 68 % des slots (466 tok/s) ! Activez Batching Continu pour Waste <= 20 % et Débit >= 2 000 t/s.',
        codeLines: [
          '# Remplacer Vagues Statiques par Ordonnancement par Itération',
          'scheduler = ContinuousBatchScheduler(max_num_batched_tokens=2048)',
          'for step in engine_loop:',
          '    scheduler.evict_eos_and_admit_waiting()',
          'assert bubble_waste_pct <= 20 and throughput_tok_s >= 2000',
          '# Multiplie par >5x le débit sur trafic biaisé !',
        ],
        challenge: {
          prompt:
            'Éclater les Bulles Statiques : 68 % des slots gaspillés ! Activez Batching Continu pour Waste <= 20 % et Débit >= 2 000 t/s.',
          successFeedback: 'Bulles éliminées ! L’ordonnanceur continu a dépassé 2 300 tok/s.',
          hintFeedback: 'Passez Mode Ordonnanceur sur Batching Continu par Itération.',
        },
      },
      advanced: {
        summary:
          'Batching statique sans chunked prefill et budget 512 bride à 284 tok/s et 145 ms P99 ! Activez Continu + Chunked Prefill + 2048–6144 Tok/Iter pour BATCHING OPTIMAL.',
        codeLines: [
          '# Tuning Production vLLM / Sarathi-Serve Staff',
          'cfg = EngineArgs(enable_chunked_prefill=True, max_num_batched_tokens=4096)',
          '# Empaquète chunks 512-tok avec les flux decode actifs !',
          'assert bubble_waste_pct <= 8 and p99_itl_ms <= 30.0',
          'assert throughput_tok_s >= 2500',
          '# 2 841 tok/s · 24.0 ms P99 ITL · 6 % Bulles · BATCHING OPTIMAL !',
        ],
        challenge: {
          prompt:
            'Maîtrise Ordonnanceur Staff : Corrigez stalls 145 ms et 284 t/s vers BATCHING OPTIMAL (Débit >= 2 500 t/s, P99 ITL <= 30 ms) !',
          successFeedback: 'Continuous batching maîtrisé ! Chunked prefill + budget 2048–6144 atteignent 2 841 t/s à 24 ms P99 !',
          hintFeedback: 'Activez Batching Continu, Chunked Prefill (512-tok) et Max Tokens entre 2048 et 6144.',
        },
      },
    },
  },
  'paged-attention': {
    title: 'PagedAttention & Tables de Blocs',
    summary:
      'Observez une Table de Blocs virtuelle 3D façon OS répartir des pages KV de 16 tokens en HBM : 68 % de fragmentation chutent à 3.5 % avec partage préfixe Copy-on-Write.',
    params: {
      kvAllocMode: {
        label: 'Allocateur KV-Cache',
        options: { 0: 'Contigu Max-Len (68 % Perte !)', 1: 'PagedAttention Blocs Virtuels' },
      },
      blockSizeTok: {
        label: 'Taille de Page KV',
        options: { 0: '16 Tokens / Page (3.5 % Perte)', 1: '256 Tokens / Page (24 % Perte)' },
      },
      prefixCow: {
        label: 'Partage Préfixe Copy-on-Write',
        options: { 0: 'Off (Dupliquer Prompts)', 1: 'On (Pages Partagées Ref-Count)' },
      },
      concurrentReqs: { label: 'Requêtes Concurrentes Actives' },
    },
    architecture: {
      title: 'vLLM PagedAttention : Blocs Logiques → Table de Blocs → Pool Physique HBM + CoW',
      nodes: {
        logical: { label: 'Vues KV Logiques', role: 'Index contigu des tokens par requête' },
        table: { label: 'Table de Blocs', role: 'Mappe page logique i → cadre physique HBM' },
        pool: { label: 'Pool Physique 16-Tok', role: 'Allocation à la demande · 3.5 % résidu' },
        cow: { label: 'Copy-on-Write Préfixe', role: 'Partage les prompts système par ref-count' },
        eval: { label: '122 Lot Max (5.5×)', role: '0 frag externe · 42 % préfixe économisé' },
      },
    },
    tiers: {
      basic: {
        summary:
          'PagedAttention transpose la pagination virtuelle OS au KV-cache : des blocs fixes de 16 tokens dispersés en HBM abaissent la perte mémoire de 68 % à < 4 %.',
        codeLines: [
          '# PagedAttention : Pagination virtuelle OS + Préfixes Copy-on-Write',
          'block_table[req_id] = [phys_shared_p0, phys_shared_p1, alloc_free_block()]',
          'for logical_blk, phys_id in enumerate(block_table[req_id]):',
          '    k_blk, v_blk = physical_kv_pool[phys_id]  # Lecture non contiguë !',
          '    attn_out = paged_attention_kernel(q, k_blk, v_blk)',
          '# Réduit fragmentation KV 68 % -> 3.5 % et permet des lots 5.5x plus gros !',
        ],
        challenge: {
          prompt:
            'Comment PagedAttention élimine-t-il les ~68 % de gaspillage mémoire KV de la pré-allocation contiguë ?',
          choices: {
            virtual_pages: 'Il découpe le KV-cache en petites pages fixes allouées à la demande via une table de blocs, supprimant les queues réservées et la fragmentation externe',
            shrink_heads: 'Il supprime 70 % des têtes d’attention du transformer avant de servir',
            disk_swap: 'Il écrit tous les vecteurs KV sur SSD au lieu de la HBM GPU',
          },
          successFeedback: 'Bravo ! Les tables virtuelles éliminent la fragmentation ET permettent le partage Copy-on-Write !',
          hintFeedback: 'Comparez Contigu Max-Len (68 % Perte !) et PagedAttention (3.5 %) !',
        },
      },
      intermediate: {
        summary:
          'L’allocation contiguë plafonne à 22 et déclenche un OOM sur 32 requêtes ! Activez PagedAttention (16-tok) pour Pool Healthy et Waste <= 5 %.',
        codeLines: [
          '# Passer de Contigu -> PagedAttention (pages 16-tok)',
          'kv_mgr = PagedBlockManager(block_size=16, num_gpu_blocks=4096)',
          'for req in active_32_reqs:',
          '    kv_mgr.allocate_on_demand(req)  # Alloue seulement les cadres 16-tok',
          'assert not kv_oom and frag_waste_pct <= 5.0',
          '# Monte le lot max de 22 -> 84+ sur exactement le même GPU !',
        ],
        challenge: {
          prompt:
            'Guérir l’OOM KV Contigu : 32 requêtes ont débordé 22 slots ! Activez PagedAttention pour KV Pool = Healthy et Waste <= 5 %.',
          successFeedback: 'Fragmentation KV résolue ! Les pages 16 tokens ont absorbé 32 requêtes avec 3.5 % de perte.',
          hintFeedback: 'Sélectionnez PagedAttention Blocs Virtuels (gardez 16 Tokens / Page).',
        },
      },
      advanced: {
        summary:
          '96 agents concurrents saturent l’allocation contiguë et les blocs 256 tokens ! Gardez Concurrentes >= 96 et activez PagedAttention + 16-Tok + Copy-on-Write pour PAGED OPTIMAL.',
        codeLines: [
          '# Pool KV 96-Agents Staff (Pages 16-Tok + Préfixe CoW)',
          'cfg = CacheConfig(block_size=16, enable_prefix_caching=True)',
          'pool = PagedKVPool(cfg)  # Partage les pages du prompt 4K par ref-count',
          'assert concurrent_reqs >= 96 and max_batch >= 120 and frag_waste <= 4.0',
          '# 122 Lot Max · 3.5 % Frag · 42 % Préfixe économisé · PAGED OPTIMAL !',
          'assert status == "PAGED OPTIMAL"',
        ],
        challenge: {
          prompt:
            'Concurrence 96-Agents Staff : Gardez Concurrentes >= 96 et atteignez PAGED OPTIMAL (KV Pool Healthy, Waste <= 4 %) !',
          successFeedback: 'PagedAttention maîtrisé ! Pages 16 tokens + CoW préfixe supportent 122 agents sans accroc !',
          hintFeedback: 'Gardez Concurrentes >= 96 ; activez PagedAttention, 16 Tokens / Page et Copy-on-Write.',
        },
      },
    },
  },
  'speculative-decoding': {
    title: 'Décodage Spéculatif & Vérification',
    summary:
      'Voyez un modèle Draft rapide 3D proposer γ tokens vérifiés en une seule passe parallèle du modèle cible : atteignez 2.76× d’accélération mathématiquement sans perte.',
    params: {
      draftPolicy: {
        label: 'Modèle Draft (Brouillon)',
        options: { 0: 'Aucun (Autorégressif 1.0×)', 1: 'Draft Faible Désaligné (α = 0.25)', 2: 'Draft Aligné / EAGLE (α = 0.82)' },
      },
      gammaK: { label: 'Anticipation Spéculative (γ)' },
      exactVerify: {
        label: 'Échantillonnage Vérification',
        options: { 0: 'Approx Greedy (Dérive !)', 1: 'Rejet Modifié Exact' },
      },
    },
    architecture: {
      title: 'Décodage Spéculatif Sans Perte : Draft γ → 1 Passe Parallèle Cible → Rejet Exact',
      nodes: {
        draft: { label: 'Draft Aligné (γ=5)', role: 'Petit modèle / EAGLE propose 5 tokens' },
        target: { label: '1× Vérif Parallèle', role: 'Évalue γ+1 positions en 1 lecture HBM' },
        verify: { label: 'Porte Rejet Exact', role: 'Accepte min(1, p/q) — 0 % dérive qualité' },
        bonus: { label: 'Token Bonus Gratuit', role: 'Émet 3.87 tokens attendus par pas' },
        eval: { label: '2.76× Sans Perte', role: 'Distribution exacte p(x) préservée' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Le décodage spéculatif exploite les FLOPs libres du decode : un petit draft propose γ tokens et la cible les vérifie tous en UNE passe parallèle avec échantillonnage de rejet exact.',
        codeLines: [
          '# Décodage Spéculatif Sans Perte par Rejet Modifié Exact',
          'draft_toks, q = draft_model.propose(ctx, gamma=5)',
          'p = target_model.forward_parallel(ctx + draft_toks)  # 1 lecture HBM !',
          'for x_i, p_i, q_i in zip(draft_toks, p, q):',
          '    if rand() < min(1.0, p_i[x_i] / q_i[x_i]): accept(x_i)',
          '    else: emit(sample(norm(relu(p_i - q_i)))); break  # Exact p(x) !',
        ],
        challenge: {
          prompt:
            'Pourquoi le Décodage Spéculatif accélère-t-il un LLM 70B de 2.5–3× avec ZÉRO dégradation mathématique de la qualité ?',
          choices: {
            parallel_verify: 'Vérifier γ tokens en parallèle utilise la même lecture HBM qu’un seul token, et le rejet modifié garantit la distribution exacte p(x)',
            lower_precision: 'Il convertit le modèle cible en poids binaires 1-bit à chaque étape',
            skip_target: 'Il n’appelle le modèle cible qu’une fois tous les 100 tokens sans vérifier',
          },
          successFeedback: 'Exact ! La vérification parallèle occupe les Tensor Cores libres et le rejet exact préserve p(x) !',
          hintFeedback: 'Comparez Autorégressif 1.0× vs Draft Aligné γ=5 + Rejet Exact (2.76× Sans Perte) !',
        },
      },
      intermediate: {
        summary:
          'Le décodage autorégressif plafonne à 1.0× ! Activez le Draft Aligné avec Rejet Exact pour dépasser 2.2× sans perte.',
        codeLines: [
          '# Activer la Spéculation par Draft Aligné (EAGLE / Draft 1B)',
          'engine = SpeculativeEngine(target="70B", draft="EAGLE-70B", gamma=5)',
          'out = engine.generate(prompt, exact_rejection=True)',
          'assert out.lossless and out.wall_speedup_x >= 2.2',
          '# Latence interactive quasi 3x plus rapide sur flux unique !',
          'print(f"Lossless Speedup={out.wall_speedup_x}x")',
        ],
        challenge: {
          prompt:
            'Briser le Mur 1.0× : Activez le décodage spéculatif aligné pour Exact Target = Lossless et Wall Speedup >= 2.2×.',
          successFeedback: 'Accélération spéculative active ! Vous dépassez 2.5× sans aucune perte.',
          hintFeedback: 'Passez Modèle Draft sur Draft Aligné / EAGLE (α = 0.82) et gardez Rejet Exact.',
        },
      },
      advanced: {
        summary:
          'Un draft faible (α=0.25) avec γ=12 et vérification approchée dérive ET ralentit à 0.68× ! Passez à Draft Aligné, γ=4–7 et Rejet Exact pour SPECULATIVE OPTIMAL.',
        codeLines: [
          '# Tuning Spéculatif Staff : Point Optimal γ=5 + Rejet Exact',
          'alpha = measure_draft_acceptance(draft, target)  # Doit être >= 0.75 !',
          'gamma_opt = argmax_k(expected_tokens(alpha, k) / (1 + k * c_draft))',
          'assert gamma_opt in range(4, 8) and exact_rejection is True',
          'assert wall_speedup_x >= 2.6 and lossless is True',
          '# 2.76x Speedup · 3.87 E[Tok/Step] · Sans Perte · SPECULATIVE OPTIMAL !',
        ],
        challenge: {
          prompt:
            'Tuning Spéculatif Staff : Corrigez ralentissement 0.68× et dérive vers SPECULATIVE OPTIMAL (Lossless, Speedup >= 2.6×) !',
          successFeedback: 'Décodage spéculatif maîtrisé ! Draft aligné + γ=4–7 + rejet exact atteignent 2.76× !',
          hintFeedback: 'Choisissez Draft Aligné / EAGLE, Rejet Exact et réglez γ entre 4 et 7.',
        },
      },
    },
  },
  'latency-throughput-routing': {
    title: 'Latence vs. Débit & Routage',
    summary:
      'Naviguez sur la frontière de Pareto 3D : associez cache sémantique, cascade 8B→70B, autoscaling file KV et batching au coude pour diviser le coût par 6.8 sous SLA.',
    params: {
      routingTier: {
        label: 'Stratégie de Routage',
        options: { 0: 'Tout le Trafic → 70B ($2.85/1M)', 1: 'Routeur Complexité + Cascade 8B→70B' },
      },
      semanticCache: {
        label: 'Cache Sémantique & Préfixes',
        options: { 0: 'Off (Recalculer Chaque Requête)', 1: 'Cache Sémantique + Préfixes' },
      },
      autoscaleMetric: {
        label: 'Signal d’Autoscaling',
        options: { 0: 'CPU Hôte % (Aveugle File KV !)', 1: 'KV-Cache % + Profondeur File' },
      },
      targetBatch: { label: 'Lot Cible d’Opération' },
    },
    architecture: {
      title: 'Passerelle LLM Pareto : Cache Sémantique → Cascade 8B→70B → Lot Coude → Autoscale KV',
      nodes: {
        cache: { label: 'Cache Sémantique', role: '32 % hits instantanés en <15ms et $0 GPU' },
        router: { label: 'Routeur Complexité', role: 'Dirige 75 % faciles vers le niveau 8B' },
        cascade: { label: 'Cascade 8B→70B', role: 'Escalade les réponses incertaines vers 70B' },
        scale: { label: 'Autoscaler KV', role: 'Scale les réplicas à 75 % KV avant le SLA' },
        eval: { label: '$0.42/1M · 87ms P95', role: '6.8× moins cher · 96 % qualité · SLA PASS' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Une passerelle LLM de production déplace la frontière de Pareto : cache sémantique, cascade 8B→70B économisant ~80 % et autoscaling piloté par le KV-cache.',
        codeLines: [
          '# Passerelle LLM Pareto : Cache Sémantique + Cascade 8B->70B',
          'if (hit := semantic_cache.lookup(query, sim>=0.96)): return hit',
          'ans, conf = fast_8b_pool.generate_with_logprob(query)',
          'if conf < 0.82: ans = frontier_70b_pool.generate(query)  # Cascade !',
          'autoscale_on(metrics=["gpu_kv_cache_pct", "num_waiting_reqs"])',
          '# Réduit coût $2.85 -> $0.42 / 1M tok à 87ms P95 et 96 % qualité !',
        ],
        challenge: {
          prompt:
            'Comment une passerelle LLM de production divise-t-elle le coût par ~6 tout en gardant P95 < 250 ms et ~96 % de qualité ?',
          choices: {
            cascade_cache: 'Elle combine cache sémantique/préfixe avec une cascade 8B→70B par confiance et scale les réplicas selon KV-cache + file',
            always_largest: 'Elle force 100 % des requêtes sur un modèle 70B avec lot 128',
            cpu_autoscale: 'Elle coupe le cache et scale les pods GPU uniquement quand le CPU dépasse 90 %',
          },
          successFeedback: 'Exact ! Cache + cascade 8B→70B + autoscaling KV déplacent toute la frontière de Pareto !',
          hintFeedback: 'Comparez Tout → 70B ($2.85/1M) vs Routeur Complexité + Cache Sémantique ($0.42/1M) !',
        },
      },
      intermediate: {
        summary:
          '100 % sur 70B en lot 64 coûte $2.85/1M ET casse le SLA 250 ms (646 ms) ! Activez Cascade et baissez Lot <= 32 pour passer le SLA sous $0.70/1M.',
        codeLines: [
          '# Réduire Coût 5x & Restaurer SLA 250ms TTFT via Cascade + Coude',
          'gateway = Router(fast_tier="8B", fallback="70B", conf_thresh=0.82)',
          'pool.set_target_batch(24)  # Rester avant le coude de latence P95 !',
          'assert cost_per_1m_usd <= 0.70 and p95_ttft_ms <= 250',
          '# Préserve 96 % qualité en réduisant ~80 % la facture GPU !',
          'print(f"Cost=${cost_per_1m_usd}/1M, P95={p95_ttft_ms}ms")',
        ],
        challenge: {
          prompt:
            'Corriger $2.85/1M & SLA : Activez cascade et ajustez le lot pour Cost <= $0.70/1M et 250ms SLA = PASS.',
          successFeedback: 'SLA restauré et coût réduit ! Cascade + lot optimal passent sous $0.70/1M.',
          hintFeedback: 'Choisissez Routeur Complexité + Cascade 8B→70B et baissez Lot Cible <= 32.',
        },
      },
      advanced: {
        summary:
          '70B seul + sans cache + autoscaling CPU + lot 64 explose P95 à 926 ms et $2.85/1M ! Activez les 4 leviers (Cascade, Cache Sémantique, Autoscale KV, Lot <= 32) pour PARETO OPTIMAL.',
        codeLines: [
          '# Passerelle LLM Globale Staff (PARETO OPTIMAL : $0.42/1M · 87ms P95)',
          'gw = LLMGateway(cache="semantic+prefix", cascade="8B->70B")',
          'hpa = Autoscaler(metric="vllm:gpu_cache_usage_perc", target=0.75)',
          'gw.set_batch_knee(24)  # Évite la falaise de file >32',
          'assert cost_per_1m_usd <= 0.50 and p95_ttft_ms <= 180',
          '# $0.42/1M · 87ms P95 TTFT · 96 % Qualité · PARETO OPTIMAL !',
        ],
        challenge: {
          prompt:
            'Frontière Pareto Staff : Corrigez retard CPU 926 ms et $2.85/1M vers PARETO OPTIMAL (Cost <= $0.50/1M, P95 TTFT <= 180 ms) !',
          successFeedback: 'Frontière Pareto maîtrisée ! Cascade + cache + autoscale KV + lot <= 32 atteignent $0.42/1M et 87 ms !',
          hintFeedback: 'Activez Cascade 8B→70B, Cache Sémantique, KV-Cache % + Profondeur File et Lot <= 32.',
        },
      },
    },
  },
};
