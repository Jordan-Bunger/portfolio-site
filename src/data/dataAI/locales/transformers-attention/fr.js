export default {
  'scaled-dot-product-attention': {
    title: 'Attention Produit Scalaire & Multi-Têtes',
    summary:
      'Visualisez les tenseurs Q, K et V dans un Treillis Neural 3D, activez l’échelle 1/√d_k et le masque causal, et mesurez entropie softmax et cache KV.',
    params: {
      dK: { label: 'Dimension Tête (d_k)' },
      numHeads: { label: 'Têtes d’Attention (h)' },
      temperature: { label: 'Température Softmax (τ)' },
      causalMask: {
        label: 'Masque Causal',
        options: { 1: 'Causal (Décodeur)', 0: 'Bidirectionnel (Encodeur)' },
      },
      applyScale: {
        label: 'Échelle 1 / √d_k',
        options: { 1: 'Activée (Normalisée)', 0: 'Désactivée (Brute)' },
      },
    },
    architecture: {
      title: 'Bloc d’Attention Transformer Multi-Têtes',
      nodes: {
        qkv: { label: 'Linéaire Q / K / V + RoPE', role: 'Découpe en h têtes parallèles' },
        scores: { label: 'MatMul Normalisé QKᵀ/√d_k', role: 'Matrice d’affinité entre tokens' },
        mask: { label: 'Masque Causal / Padding', role: 'Ajoute -∞ aux positions interdites' },
        softmax: { label: 'Softmax Stable & Dropout', role: 'Simplexe de probabilités Δ^(N-1)' },
        concat: { label: 'Concat A·V → W_O + Norm', role: 'Réinjecte dans le flux résiduel' },
      },
    },
    tiers: {
      basic: {
        summary:
          'L’attention permet à chaque token de récupérer du contexte en comparant Queries (Q) et Keys (K), normalisant par softmax puis pondérant Values (V).',
        codeLines: [
          '# Attention Produit Scalaire Normalisé (PyTorch)',
          'Q, K, V = x @ W_q, x @ W_k, x @ W_v      # Projection des tokens',
          'scores = Q @ K.transpose(-2, -1)         # Produits scalaires par paires',
          'scores = scores / math.sqrt(d_k)         # Maintenir variance ~ 1.0',
          'scores = scores.masked_fill(mask, -inf)  # Masque causal (optionnel)',
          'attn = torch.softmax(scores, dim=-1)     # Lignes de somme 1',
          'out = attn @ V                           # Contexte pondéré de V',
        ],
        challenge: {
          prompt: 'Pourquoi diviser Q·Kᵀ par √d_k avant le softmax dans un Transformer ?',
          choices: {
            speed: 'Pour diviser par deux les FLOPs de multiplication matricielle',
            variance: 'Pour compenser la croissance O(d_k) de la variance et éviter la saturation du softmax',
            mask: 'Pour imposer automatiquement un masque causal autorégressif',
          },
          successFeedback:
            'Exact ! Si q, k ~ N(0, 1), Var(q·k) = d_k. Diviser par √d_k préserve des gradients sains.',
          hintFeedback:
            'Désactivez l’échelle 1/√d_k avec d_k = 64 et observez Peak Attn % saturer.',
        },
      },
      intermediate: {
        summary:
          'L’attention multi-têtes projette dans h sous-espaces spécialisés. Le masque causal empêche toute fuite de tokens futurs en décodage.',
        codeLines: [
          '# Auto-Attention Multi-Têtes avec séparation des têtes',
          'q, k, v = split_heads(x @ W_qkv, num_heads=h)',
          'logits = torch.einsum("bhid,bhjd->bhij", q, k)',
          'logits = logits / (math.sqrt(d_k) * temperature)',
          'if causal: logits = logits.masked_fill(triu_mask, -1e9)',
          'weights = F.softmax(logits, dim=-1)      # Entropie H(p)',
          'out = merge_heads(weights @ v) @ W_o     # Projection de sortie',
        ],
        challenge: {
          prompt:
            'Réparez le Pipeline : l’attention n’est PAS normalisée ! Activez 1/√d_k et réglez τ pour une Entropie H entre 0,90 et 1,65 bit en mode Causal.',
          successFeedback:
            'Attention bien calibrée ! Rétablir 1/√d_k stabilise les gradients tout en gardant un focus net.',
          hintFeedback:
            'Activez 1/√d_k, gardez le Masque Causal actif et ajustez Température autour de 0,9–1,3.',
        },
      },
      advanced: {
        summary:
          'Aux longs contextes, le cache KV croît en O(2 · L · h_kv · d_k · octets). GQA/MQA et FlashAttention en SRAM évitent la saturation HBM.',
        codeLines: [
          '# Attention Multi-Têtes / GQA + comptabilité du cache KV',
          'q, k, v = project_gqa(x, n_heads=h, n_kv_heads=h_kv)',
          'scores = (q @ k.transpose(-2, -1)) / (math.sqrt(d_k) * tau)',
          '# FlashAttention tuile en SRAM -> aucune matrice N×N en HBM',
          'm_i = torch.maximum(m_prev, scores.max(dim=-1).values)',
          'attn = safe_online_softmax(scores, m_i, causal=causal)',
          'kv_bytes_per_tok = 2 * h_kv * d_k * 2  # Cache K+V FP16',
        ],
        challenge: {
          prompt:
            'Défi Systèmes : Gardez 1/√d_k et Causal ACTIFS, au moins 4 têtes, et réduisez KV / Tok à ≤ 256 B.',
          successFeedback:
            'Budget mémoire respecté ! Ajuster h et d_k limite la bande passante KV lors du décodage.',
          hintFeedback:
            'Activez 1/√d_k, Causal ON, Heads >= 4 et diminuez d_k jusqu’à KV / Tok ≤ 256 B.',
        },
      },
    },
  },
  'bpe-unigram-tokenization': {
    title: 'Tokenisation BPE & Unigram',
    summary:
      'Observez les octets UTF-8 fusionner en pyramide 3D BPE, comparez effondrement OOV vs inflation caractère et réglez un vocabulaire 128K + découpe par chiffre.',
    params: {
      algo: {
        label: 'Stratégie de Tokenisation',
        options: { 0: 'Par Caractère (0 fusion)', 1: 'Par Mot (OOV <unk> !)', 2: 'BPE Niveau Octet (GPT/Llama)' },
      },
      vocabK: { label: 'Taille du Vocabulaire (K)' },
      langMix: {
        label: 'Corpus Texte',
        options: { 0: 'Prose Anglaise', 1: 'Multilingue + Code + Emoji' },
      },
      digitSplit: {
        label: 'Découpe des Chiffres',
        options: { 0: 'Chiffres Gloutons (1234→123+4)', 1: 'Chiffre Unique (Llama-3)' },
      },
    },
    architecture: {
      title: 'Pré-Tokeniseur Byte-BPE, Pyramide de Fusions & Table d’Embeddings',
      nodes: {
        pretok: { label: 'Pré-Tokeniseur Regex', role: 'Sépare espaces et chiffres individuels' },
        bytes: { label: 'Base 256 Octets UTF-8', role: 'Garantit 0 % <unk> sur toute entrée' },
        merge: { label: 'Table BPE 128K', role: 'Compresse les sous-mots multilingues' },
        embed: { label: 'Matrice Embed [V×D]', role: 'Arbitre RAM vocabulaire vs longueur²' },
        eval: { label: 'Flux d’IDs Tokens', role: 'Entrée LLM compacte sans OOV' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Le Byte-Level BPE part de 256 octets UTF-8 (0 % <unk>) et fusionne les paires fréquentes en sous-mots — évitant l’OOV et l’explosion de longueur.',
        codeLines: [
          '# Byte-Level BPE style tiktoken / Llama-3 avec regex chiffre unique',
          'import tiktoken',
          'enc = tiktoken.get_encoding("o200k_base")  # BPE multilingue 200K',
          'ids = enc.encode("Transformer 2026 🚀 日本語")  # 0 % <unk> !',
          'fertility = len(ids) / 4  # Sous-mots compacts toutes écritures',
          'assert enc.decode(ids) == "Transformer 2026 🚀 日本語"',
        ],
        challenge: {
          prompt:
            'Pourquoi les LLM modernes (GPT-4, Llama 3, Qwen) utilisent-ils le Byte-Level BPE plutôt que des mots ou des caractères purs ?',
          choices: {
            byte_bpe: 'Le Byte-Level BPE garantit 0 % <unk> via repli UTF-8 tout en fusionnant les sous-mots fréquents pour garder des séquences courtes',
            fixed_len: 'La tokenisation par mots ne peut pas traiter les espaces ni la ponctuation',
            no_embed: 'Le Byte-Level BPE supprime totalement le besoin d’une table d’embeddings',
          },
          successFeedback: 'Exact ! Le repli UTF-8 élimine <unk> et les fusions gardent l’attention compacte !',
          hintFeedback: 'Comparez Par Mot (OOV <unk> !) et Par Caractère (SEQ BLOAT !) au Byte-Level BPE !',
        },
      },
      intermediate: {
        summary:
          'L’encodage par caractère fait exploser la fertilité à 5,4 tokens/mot (~18,7× coût quadratique). Passez au Byte-Level BPE avec Vocab >= 64K.',
        codeLines: [
          '# Remplacer l’inflation caractère par Byte-Level BPE (64K–128K)',
          'from tokenizers import Tokenizer, models, trainers, pre_tokenizers',
          'tok = Tokenizer(models.BPE())',
          'tok.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)',
          'tok.train(files, trainers.BpeTrainer(vocab_size=65536))',
          '# Réduit la séquence ~4x -> ~16x moins d’attention quadratique !',
        ],
        challenge: {
          prompt:
            'Éliminez l’inflation : Par Caractère atteint 5,4 tok/mot ! Obtenez OOV = 0 % et Fertilité <= 1,45 tok/mot.',
          successFeedback: 'Séquence compressée ! Le Byte-Level BPE passe sous 1,45 tok/mot sans aucun <unk>.',
          hintFeedback: 'Passez en Byte-Level BPE et montez le vocabulaire à >= 64K.',
        },
      },
      advanced: {
        summary:
          'Sur Multilingue + Code + Emoji, 32K gonfle la fertilité (>2,3) et les chiffres gloutons cassent l’arithmétique. Passez à 128K Byte-BPE + Chiffre Unique.',
        codeLines: [
          '# Llama-3 / Qwen 128K Byte-BPE Multilingue + Chiffre Unique',
          'PAT_STR = r"(?i:\'s|\'t|\'re|\'ve|\'m|\'ll|\'d)|[^\\r\\n\\p{L}\\p{N}]?\\p{L}+|\\p{N}{1}|..."',
          '# \\p{N}{1} impose 1 chiffre = 1 token -> alignement exact des retenues !',
          'vocab_size = 128_256  # Réduit fertilité CJK/Code de 2.5 -> 1.38 tok/mot',
          'tokens = bpe_encode(multilingual_code_prompt, pat=PAT_STR)',
          '# 0 % <unk> · 1.38 tok/mot · 96 % alignement arithmétique !',
        ],
        challenge: {
          prompt:
            'Tokeniseur Staff Multilingue : Sur Multilingue + Code + Emoji, corrigez Mot + Chiffres Gloutons vers LLAMA-3 OPTIMAL (0 % OOV, Fertilité <= 1,45, Alignement >= 95 %) !',
          successFeedback: 'Niveau Llama-3 ! 128K Byte-BPE + Chiffre Unique obtient 0 % OOV, 1,38 tok/mot et 96 % d’alignement.',
          hintFeedback: 'Gardez Multilingue + Code + Emoji ; choisissez Byte-Level BPE, Vocab 128K et Chiffre Unique.',
        },
      },
    },
  },
  'positional-rope-alibi': {
    title: 'Encodages Sinusoïdal, RoPE & ALiBi',
    summary:
      'Voyez les vecteurs Q/K tourner sur des horloges phaseurs 3D RoPE, observez le crash absolu au-delà de 4K et passez à 128K avec RoPE θ élevé + YaRN.',
    params: {
      posMethod: {
        label: 'Encodage Positionnel',
        options: { 0: 'Absolu Appris (GPT-2)', 1: 'Biais Linéaire ALiBi', 2: 'Phase Rotative RoPE' },
      },
      ropeBaseK: { label: 'Base RoPE θ (K)' },
      ctxLenK: { label: 'Longueur Contexte (K)' },
      yarnOn: {
        label: 'Mise à l’Échelle YaRN / NTK',
        options: { 0: 'Désactivé (Extrapolation Brute)', 1: 'Activé (YaRN / NTK)' },
      },
    },
    architecture: {
      title: 'Phaseurs Complexes RoPE, Produit Relatif & Extension de Contexte YaRN',
      nodes: {
        freq: { label: 'Bande Base θ = 500K', role: 'Spectre géométrique de fréquences θᵢ' },
        rotate: { label: 'Rotation Complexe R_m', role: 'Tourne les paires (q, k) de m·θᵢ' },
        dot: { label: 'Relatif qᵀR_(n−m)k', role: 'Score purement relatif (m − n)' },
        yarn: { label: 'YaRN NTK-by-Parts', role: 'Étire les basses fréquences sans aliasing' },
        eval: { label: 'Porte Needle 128K', role: '96 % de rappel sur 128K tokens' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Sans positions, la self-attention ignore l’ordre. RoPE fait pivoter des paires 2D (q, k) dans le plan complexe afin que le produit scalaire ne dépende que de (m − n).',
        codeLines: [
          '# Rotary Position Embedding (RoPE) en forme complexe (PyTorch)',
          'freqs = 1.0 / (rope_base ** (torch.arange(0, d_k, 2) / d_k))',
          'angles = torch.outer(positions, freqs)   # m * theta_i',
          'cis = torch.polar(torch.ones_like(angles), angles)  # e^(i*m*theta)',
          'q_rot = torch.view_as_real(torch.view_as_complex(q) * cis)',
          'k_rot = torch.view_as_real(torch.view_as_complex(k) * cis)',
        ],
        challenge: {
          prompt:
            'Pourquoi RoPE encode-t-il directement la distance relative (m − n) au cœur du produit scalaire Q·Kᵀ ?',
          choices: {
            rot_rel: 'Pivoter q_m de mθ et k_n de nθ donne (R_m q)ᵀ(R_n k) = qᵀ R_(n−m) k — uniquement fonction de l’écart relatif (m − n)',
            add_bias: 'RoPE ajoute une constante scalaire fixe à chaque vecteur Valeur V',
            drop_q: 'RoPE supprime les projections Query pour que les Keys s’auto-attendent',
          },
          successFeedback: 'Exact ! Les matrices orthogonales vérifient R_mᵀ R_n = R_(n−m) pour une géométrie relative exacte !',
          hintFeedback: 'Comparez Absolu Appris (CRASH > 4K) et Phase Rotative RoPE avec Relative = YES !',
        },
      },
      intermediate: {
        summary:
          'Les embeddings absolus appris plantent au-delà de 4K (16K → IndexError !). Passez à RoPE relatif ou ALiBi pour extrapoler proprement.',
        codeLines: [
          '# Corriger le crash 4K : remplacer W_pos appris par RoPE ou ALiBi',
          '# Appris : x = tok_emb(ids) + pos_emb(pos)  # CRASH si len > 4096 !',
          'freqs = compute_rope_freqs(dim=d_k, base=100_000, max_seq=32_768)',
          'q, k = apply_rotary_emb(q, k, freqs[:seq_len])',
          '# Zéro IndexError & perplexité fluide au-delà de 16K !',
          'attn = F.scaled_dot_product_attention(q, k, v, is_causal=True)',
        ],
        challenge: {
          prompt:
            'Corrigez le crash 16K : Absolu Appris plante à Contexte = 16K ! Gardez Contexte >= 16K et obtenez PPL <= 8,5 sans crash.',
          successFeedback: 'Extrapolation débloquée ! L’encodage relatif a brisé le plafond 4K.',
          hintFeedback: 'Gardez Contexte >= 16K ; choisissez ALiBi ou RoPE (Base θ >= 50K ou YaRN ON).',
        },
      },
      advanced: {
        summary:
          'Pousser RoPE à 128K avec θ = 10K crée un repliement de phase. Passer θ → 500K (Llama-3) + YaRN NTK-by-Parts atteint 96 % de rappel Needle à 128K.',
        codeLines: [
          '# Staff RoPE 128K : Base θ=500K + YaRN NTK-by-Parts',
          'rope_theta = 500_000.0  # Base contexte long Llama-3 / Qwen',
          'yarn_freqs = apply_yarn_ramp(base_freqs, scale_factor=32.0)',
          '# Préserve la syntaxe locale tout en étirant les grandes longueurs d’onde !',
          'q, k = apply_rotary_emb(q, k, yarn_freqs[:131_072])',
          '# Contexte 128K : PPL = 6.1 · Rappel Needle = 96 % !',
        ],
        challenge: {
          prompt:
            'Extension Staff 128K : À Contexte = 128K, corrigez le collapsus de phase en 128K ROPE OPTIMAL (PPL <= 6,8, Needle Recall >= 92 %) !',
          successFeedback: 'RoPE 128K optimal ! Base θ élevée + YaRN ont éliminé l’aliasing avec 96 % de rappel.',
          hintFeedback: 'Gardez Contexte = 128K ; choisissez RoPE, Base θ >= 250K et activez YaRN / NTK.',
        },
      },
    },
  },
  'causal-masking-gqa-mqa': {
    title: 'Masquage Causal, MQA & GQA',
    summary:
      'Explorez le masque triangulaire causal et les groupes 3D Query→KV (MHA 32:32 → GQA 32:8/4 → MQA 32:1) pour servir Batch 128 sur H100 80 Go.',
    params: {
      maskMode: {
        label: 'Masque d’Attention',
        options: { 0: 'Bidirectionnel (Fuite Future !)', 1: 'Causal Triangulaire Inférieur' },
      },
      attnVariant: {
        label: 'Partage KV (32 Q)',
        options: { 0: 'MHA (32 KV · 1×)', 1: 'GQA-8 (8 KV · 4×)', 2: 'GQA-4 (4 KV · 8×)', 3: 'MQA (1 KV · 32×)' },
      },
      batchSize: { label: 'Batch Simultané (B)' },
    },
    architecture: {
      title: 'Grouped-Query Attention (GQA) & Masque Causal Autorégressif',
      nodes: {
        qkv: { label: 'Proj. 32 Q / H_kv K,V', role: 'Poids asymétriques de projection K/V' },
        group: { label: 'Regroupement GQA', role: '4–8 têtes Q partagent chaque tête KV' },
        mask: { label: 'Masque Triu(-∞)', role: 'Bloque la fuite de tokens futurs j > i' },
        cache: { label: 'Cache KV 8× Léger', role: 'Loge Batch 128 dans H100 80 Go' },
        eval: { label: 'Porte Serving Llama-3', role: 'Qualité MHA à mémoire GQA' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Le masque causal interdit de lire le futur. Grouped-Query Attention (GQA) partage 4–8 têtes KV entre 32 Q, réduisant le cache KV de 4–8× presque sans perte.',
        codeLines: [
          '# Grouped-Query Attention (GQA) en PyTorch (style Llama-3)',
          'q = W_q(x).view(B, T, 32, d_k)         # 32 têtes Query',
          'k = W_k(x).view(B, T, 8, d_k)          # Seulement 8 têtes KV (4x moins !)',
          'v = W_v(x).view(B, T, 8, d_k)',
          'out = F.scaled_dot_product_attention(q, k, v, is_causal=True, enable_gqa=True)',
          '# Zéro duplication KV en HBM + masquage causal exact !',
        ],
        challenge: {
          prompt:
            'Comment Grouped-Query Attention (GQA dans Llama 3 & Gemma 2) réduit-il le cache KV de 4–8× presque sans perte de qualité ?',
          choices: {
            share_kv: 'Plusieurs têtes Query partagent une même tête Key et Value par groupe, réduisant le cache de H_q / H_kv tout en préservant la diversité',
            drop_v: 'GQA supprime la matrice des Valeurs V et renvoie directement les Keys',
            mask_kv: 'GQA masque 75 % des tokens passés dans le triangle causal',
          },
          successFeedback: 'Exact ! Le partage par groupe atteint l’équilibre idéal entre qualité MHA et compacité MQA !',
          hintFeedback: 'Comparez MHA (32 KV), GQA-8, GQA-4 et MQA (1 KV) sur KV VRAM et Quality Δ !',
        },
      },
      intermediate: {
        summary:
          'Un masque bidirectionnel fait fuiter le futur et MHA déborde 80 Go à Batch 64 (137 Go KV !). Restaurez Causal + GQA.',
        codeLines: [
          '# Corriger fuite future décodeur + OOM du cache KV MHA',
          'causal_mask = torch.triu(torch.full((T, T), float("-inf")), diagonal=1)',
          'k = k.repeat_interleave(num_q_heads // num_kv_heads, dim=1)',
          'v = v.repeat_interleave(num_q_heads // num_kv_heads, dim=1)',
          'scores = (q @ k.transpose(-2, -1)) / math.sqrt(d_k) + causal_mask',
          '# Zéro fuite future + cache KV 4x–8x plus compact !',
        ],
        challenge: {
          prompt:
            'Corrigez Fuite & OOM : MHA bidirectionnel a fuité et saturé Batch = 64 ! Obtenez Causal, Tient en 80 Go et Quality Δ >= -0,5 %.',
          successFeedback: 'Fuite colmatée & OOM résolu ! GQA causal fait tenir Batch 64 dans 80 Go.',
          hintFeedback: 'Gardez Batch >= 64 ; activez le Masque Causal et choisissez GQA-8 ou GQA-4.',
        },
      },
      advanced: {
        summary:
          'À Batch 128 sur H100 80 Go, MHA et GQA-8 saturent la VRAM tandis que MQA perd -2,4 %. GQA-4 (8×) réussit le compromis exact !',
        codeLines: [
          '# Staff H100 80 Go Batch-128 : GQA-4 (32 Q : 4 KV -> gain 8x)',
          'kv_vram_gb = batch * seq_len * n_layers * 2 * 4 * d_k * 2 / 1e9  # 34.4 Go !',
          'total_vram = kv_vram_gb + 16.0  # 50.4 Go <= budget H100 80 Go',
          'out = flash_attn_with_kvcache(q, k_cache, v_cache, causal=True)',
          '# Évite la chute -2.4 % de MQA tout en servant Batch 128 !',
          'assert total_vram <= 80.0',
        ],
        challenge: {
          prompt:
            'Staff Serving Batch-128 : Gardez Batch = 128 et atteignez GQA OPTIMAL sur H100 80 Go (Causal, Tient 80 Go, Quality Δ >= -0,5 %) !',
          successFeedback: 'Batch-128 maîtrisé ! GQA-4 a compressé le cache KV 8× à 34,4 Go avec seulement -0,3 % d’écart.',
          hintFeedback: 'Gardez Batch = 128 et Causal ON ; choisissez GQA-4 (4 KV · 8×) sans tomber en MQA.',
        },
      },
    },
  },
  'kv-cache-memory-bottlenecks': {
    title: 'Cache KV & Bande Passante Mémoire',
    summary:
      'Parcourez un plateau Roofline 3D : voyez pourquoi Batch 1 affame les Tensor Cores H100 sur la HBM, puis combinez Cache KV, Batching et FP8.',
    params: {
      kvCacheOn: {
        label: 'Mode Cache KV',
        options: { 0: 'Désactivé (Recalcul O(N²) !)', 1: 'Activé (Décodage O(N))' },
      },
      kvPrecision: {
        label: 'Précision Cache KV',
        options: { 0: 'FP16 (2 Octets)', 1: 'FP8 / INT8 KV (1 Octet)' },
      },
      decodeBatch: { label: 'Batch Décodage (B)' },
      ctxTokensK: { label: 'Longueur Contexte (K)' },
    },
    architecture: {
      title: 'Modèle Roofline H100, Mur HBM & Décodage Cache KV FP8',
      nodes: {
        weights: { label: 'Flux 14 Go Poids', role: 'Amorti sur B requêtes en batch' },
        kv: { label: 'Pool Cache KV FP8', role: 'Divise HBM par 2 et double le batch' },
        roofline: { label: 'Rampe Roofline H100', role: 'Point de crête ≈ 295 FLOPs / Octet' },
        decode: { label: 'Tensor Cores Batchés', role: 'Débit > 1 600 tok/s' },
        eval: { label: 'Porte Serving 80 Go', role: 'Haut débit sans OOM HBM' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Mettre en cache K et V transforme le recalcul O(N²) en O(N), mais générer 1 token relit des gigaoctets de HBM — rendant le décodage limité par la bande passante.',
        codeLines: [
          '# Étape de décodage autorégressif avec cache KV persistant',
          'k_new, v_new = W_k(x_t), W_v(x_t)       # Projette UNIQUEMENT le token t',
          'k_cache[:, t] = k_new.to(torch.float8_e4m3fn)  # FP8 divise HBM par 2 !',
          'v_cache[:, t] = v_new.to(torch.float8_e4m3fn)',
          'out = sdpa(W_q(x_t), k_cache[:, :t+1], v_cache[:, :t+1])',
          '# Batcher B requêtes amortit la lecture des poids sur B tokens !',
        ],
        challenge: {
          prompt:
            'Pourquoi le décodage LLM d’une seule requête (Batch = 1) est-il limité par la bande passante mémoire plutôt que par le calcul sur H100 ?',
          choices: {
            hbm_wall: 'Générer 1 token relit tous les gigaoctets de poids + cache KV depuis HBM pour 1 produit vecteur-matrice (~1 FLOP/Octet contre ~295 de crête)',
            no_matmul: 'Le décodage autorégressif n’exécute aucune multiplication matricielle sur GPU',
            cpu_only: 'Chaque lecture du cache KV doit être transférée vers le CPU hôte',
          },
          successFeedback: 'Exact ! Lire 14+ Go de HBM pour un seul vecteur laisse >98 % des Tensor Cores inactifs !',
          hintFeedback: 'Réglez Batch Décodage = 1 et observez Arith Int (F/B) et BANDWIDTH STARVED !',
        },
      },
      intermediate: {
        summary:
          'Sans cache KV, le décodage 8K recalcule tout l’historique (~20 tok/s !). Activez le Cache KV et montez le Batch >= 16 pour dépasser 1 200 tok/s.',
        codeLines: [
          '# Activer Cache KV + Continuous Batching pour >1 200 tok/s',
          'past_key_values = StaticCache(max_batch_size=32, max_cache_len=8192)',
          'for step in range(max_new_tokens):',
          '    logits = model(next_tokens, past_key_values=past_key_values, use_cache=True)',
          '    next_tokens = sample(logits[:, -1])',
          '# Supprime le recalcul O(N^2) et exploite la HBM efficacement !',
        ],
        challenge: {
          prompt:
            'Guérissez le Recalcul O(N²) : Cache KV désactivé à 8K ! Activez-le et montez le Batch pour Débit >= 1 200 tok/s sous 80 Go.',
          successFeedback: 'Débit libéré ! Cache KV + batching ont démultiplié la vitesse sous 80 Go.',
          hintFeedback: 'Gardez Contexte >= 8K ; activez Cache KV et passez Batch >= 16.',
        },
      },
      advanced: {
        summary:
          'À 32K sur H100 80 Go, Batch 1 stagne (~180 tok/s) et Batch 32 FP16 sature (81 Go). Combinez FP8 KV + Batch 32–48 pour ROOFLINE OPTIMAL.',
        codeLines: [
          '# Staff Serving 32K : Cache KV FP8 + Batch 32–48',
          'engine = AsyncLLMEngine(model="llama-3-8b", kv_cache_dtype="fp8",',
          '                        max_model_len=32768, max_num_seqs=48)',
          '# FP8 KV réduit le cache 32K de 67 Go -> 33.5 Go (tient dans 80 Go !)',
          '# Le débit bondit de ~180 tok/s (B=1) -> ~2 000+ tok/s !',
          'assert total_vram_gb <= 80.0 and throughput_tok_s >= 1600',
        ],
        challenge: {
          prompt:
            'Réglage Staff Roofline 32K : Gardez Contexte = 32K et atteignez ROOFLINE OPTIMAL (FP8 KV, Tient 80 Go, Débit >= 1 600 tok/s) !',
          successFeedback: 'Roofline optimal ! FP8 KV a doublé le batch admissible sous 80 Go et dépassé 1 600 tok/s !',
          hintFeedback: 'Gardez Contexte = 32K & Cache KV ON ; choisissez FP8 KV et Batch ~28–48 (<= 80 Go).',
        },
      },
    },
  },
  'flash-attention-sram': {
    title: 'Tuilage FlashAttention & SRAM',
    summary:
      'Voyez les tuiles Q/K/V passer de la HBM lente vers une scène 3D SRAM sur puce avec softmax en ligne, éliminant l’OOM O(N²) à 32K.',
    params: {
      kernelType: {
        label: 'Noyau d’Attention',
        options: { 0: 'Standard (HBM N×N !)', 1: 'FlashAttention-2 (Tuilé SRAM)' },
      },
      tileSize: {
        label: 'Tuile Bloc SRAM',
        options: { 0: 'Petite (32×32 · 48 Ko)', 1: 'Optimale (128×64 · 144 Ko)', 2: 'Trop grande (256×256 · Spill !)' },
      },
      seqLenK: { label: 'Longueur Séquence (K)' },
      causalSkip: {
        label: 'Saut Causal de Blocs',
        options: { 0: 'Grille Dense Complète', 1: 'Saut Causal (~2×)' },
      },
    },
    architecture: {
      title: 'FlashAttention-2 IO-Aware : Tuilage HBM ↔ SRAM & Softmax en Ligne',
      nodes: {
        hbm: { label: 'HBM3 (3,35 To/s)', role: 'Stocke O(N) Q, K, V — jamais N×N !' },
        sram: { label: 'SRAM SM (19 To/s)', role: 'Tuiles 128×64 tiennent dans 192 Ko' },
        softmax: { label: 'Softmax en Ligne (m, l)', role: 'Rééchelonnement exact par bloc K/V' },
        out: { label: 'Accumulateur Fused O', role: 'Une seule écriture O(N) vers HBM' },
        eval: { label: 'Porte IO 32K', role: '7× plus rapide & 128× moins de HBM' },
      },
    },
    tiers: {
      basic: {
        summary:
          'L’attention standard écrit d’énormes matrices N×N en HBM. FlashAttention fusionne tuilage + softmax en ligne en SRAM pour un calcul exact en O(N).',
        codeLines: [
          '# Boucle FlashAttention-2 Softmax Sécurisé en Ligne (Concept)',
          'for k_blk, v_blk in tile_kv(K, V, block_n=64):   # Charger en SRAM',
          '    s_ij = (q_blk @ k_blk.T) / math.sqrt(d_k)    # Reste en SRAM !',
          '    m_new = torch.maximum(m_i, s_ij.max(-1).values)',
          '    o_i = o_i * torch.exp(m_i - m_new) + torch.exp(s_ij - m_new) @ v_blk',
          '    l_i, m_i = l_i * torch.exp(m_i - m_new) + p_sum, m_new',
        ],
        challenge: {
          prompt:
            'Comment FlashAttention supprime-t-il le goulot mémoire HBM O(N²) sans approximer l’attention standard ?',
          choices: {
            online_tile: 'Il tuile Q, K, V en SRAM rapide sur puce avec rééchelonnement softmax en ligne (m, l) sans jamais écrire N×N en HBM',
            drop_tokens: 'Il élimine aléatoirement 90 % des tokens Key avant les produits scalaires',
            int2_approx: 'Il remplace softmax par une couche ReLU linéaire sans normalisation',
          },
          successFeedback: 'Exact ! Le rééchelonnement en ligne rend le tuilage SRAM 100 % exact en mémoire O(N) !',
          hintFeedback: 'Alternez entre Standard (HBM N×N !) et FlashAttention-2 à 16K–32K pour voir Attn HBM chuter !',
        },
      },
      intermediate: {
        summary:
          'L’attention standard à 16K matérialise 34,4 Go de matrices N×N en HBM ! Activez FlashAttention-2 avec tuile 128×64 pour passer sous 1 Go.',
        codeLines: [
          '# PyTorch 2+ SDPA sélectionne automatiquement le noyau FlashAttention-2',
          'from torch.nn.attention import SDPBackend, sdpa_kernel',
          'with sdpa_kernel(SDPBackend.FLASH_ATTENTION):',
          '    out = F.scaled_dot_product_attention(q, k, v, is_causal=True)',
          '# 16K Attn HBM : 34.4 Go -> 0.54 Go (64x plus léger & 3.8x+ rapide) !',
          'assert out.shape == q.shape',
        ],
        challenge: {
          prompt:
            'Guérissez l’OOM HBM 16K : Standard atteint 34,4 Go à Seq = 16K ! Gardez Seq >= 16K et obtenez Attn HBM <= 1,0 Go, zéro spill SRAM et Speedup >= 3,5×.',
          successFeedback: 'OOM HBM éliminé ! FlashAttention-2 a réduit 34,4 Go à 0,54 Go exactement.',
          hintFeedback: 'Gardez Séquence >= 16K ; choisissez FlashAttention-2 et tuile Optimale (128×64).',
        },
      },
      advanced: {
        summary:
          'À 32K, Standard explose à 137,4 Go et les tuiles 256×256 débordent des 192 Ko SRAM. Combinez FlashAttention-2 + 128×64 + Saut Causal !',
        codeLines: [
          '# Staff 32K FlashAttention-2 : Tuile 128x64 + Saut Causal',
          'from flash_attn import flash_attn_func',
          '# Tuile optimale 128x64 occupe 144 Ko <= 192 Ko SRAM H100 (0 spill)',
          'out = flash_attn_func(q, k, v, causal=True)  # Ignore 50 % des blocs !',
          '# Contexte 32K : 137.4 Go -> 1.07 Go (128x moins) & 7.0x plus rapide !',
          'assert not sram_spill and speedup >= 6.5',
        ],
        challenge: {
          prompt:
            'Réglage Staff Noyau 32K : Gardez Seq = 32K et corrigez OOM HBM + Spill SRAM vers FLASH-2 OPTIMAL (Attn HBM <= 1,5 Go, Speedup >= 6,5×) !',
          successFeedback: 'Flash-2 optimal ! Tuilage 128×64 + Saut Causal ont atteint 128× d’économie et 7,0× d’accélération !',
          hintFeedback: 'Gardez Séquence = 32K ; activez FlashAttention-2, tuile Optimale (128×64) et Saut Causal.',
        },
      },
    },
  },
};
