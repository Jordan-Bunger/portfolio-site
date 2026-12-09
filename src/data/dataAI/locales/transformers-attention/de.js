export default {
  'scaled-dot-product-attention': {
    title: 'Skalierte Dot-Product- & Multi-Head-Attention',
    summary:
      'Visualisiere Q-, K- und V-Tensoren im 3D-Neural-Attention-Gitter, schalte 1/√d_k-Skalierung und Kausalmaske um und miss Softmax-Entropie sowie KV-Cache.',
    params: {
      dK: { label: 'Head-Dimension (d_k)' },
      numHeads: { label: 'Attention-Heads (h)' },
      temperature: { label: 'Softmax-Temp. (τ)' },
      causalMask: {
        label: 'Kausalmaske',
        options: { 1: 'Kausal (Decoder)', 0: 'Bidirektional (Encoder)' },
      },
      applyScale: {
        label: '1 / √d_k-Skalierung',
        options: { 1: 'Aktiv (Skaliert)', 0: 'Aus (Roh-Skalarprodukt)' },
      },
    },
    architecture: {
      title: 'Multi-Head-Transformer-Attention-Block',
      nodes: {
        qkv: { label: 'Linear Q / K / V + RoPE', role: 'Teilt Hidden-Dim in h Heads' },
        scores: { label: 'Skaliertes QKᵀ/√d_k', role: 'Paarweise Token-Affinitätsmatrix' },
        mask: { label: 'Kausal-/Padding-Maske', role: 'Addiert -∞ auf verbotene Positionen' },
        softmax: { label: 'Safe Softmax & Dropout', role: 'Zeilen-Simplex Δ^(N-1)' },
        concat: { label: 'A·V Concat → W_O + Norm', role: 'Fügt Heads in Residual-Stream' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Attention lässt jedes Token gezielt Informationen aus anderen Tokens abrufen: Queries (Q) bewerten Keys (K), Softmax normiert die Gewichte und mischt Values (V).',
        codeLines: [
          '# Basis Scaled Dot-Product Attention (PyTorch)',
          'Q, K, V = x @ W_q, x @ W_k, x @ W_v      # Token-Projektion',
          'scores = Q @ K.transpose(-2, -1)         # Paarweise Skalarprodukte',
          'scores = scores / math.sqrt(d_k)         # Varianz ~ 1,0 halten',
          'scores = scores.masked_fill(mask, -inf)  # Kausalmaske (optional)',
          'attn = torch.softmax(scores, dim=-1)     # Zeilensumme = 1',
          'out = attn @ V                           # Gewichteter Value-Kontext',
        ],
        challenge: {
          prompt: 'Warum teilen Transformer Q·Kᵀ vor dem Softmax durch √d_k?',
          choices: {
            speed: 'Um die Matrixmultiplikations-FLOPs zu halbieren',
            variance: 'Um O(d_k)-Varianzwachstum auszugleichen, damit Softmax nicht sättigt und Gradienten verschwinden',
            mask: 'Um automatisch eine autoregressive Kausalmaske zu erzwingen',
          },
          successFeedback:
            'Volltreffer! Bei q, k ~ N(0, 1) gilt Var(q·k) = d_k. Division durch √d_k hält die Varianz nahe 1.',
          hintFeedback:
            'Schalte 1/√d_k-Skalierung bei d_k = 64 AUS und beobachte, wie Peak Attn % Richtung Sättigung springt!',
        },
      },
      intermediate: {
        summary:
          'Multi-Head-Attention projiziert in h parallele Unterräume (Syntax, Koreferenz, Induktion). Kausalmaskierung verhindert Blicke auf zukünftige Tokens beim Dekodieren.',
        codeLines: [
          '# Multi-Head Self-Attention mit Head-Aufteilung',
          'q, k, v = split_heads(x @ W_qkv, num_heads=h)',
          'logits = torch.einsum("bhid,bhjd->bhij", q, k)',
          'logits = logits / (math.sqrt(d_k) * temperature)',
          'if causal: logits = logits.masked_fill(triu_mask, -1e9)',
          'weights = F.softmax(logits, dim=-1)      # Entropie H(p)',
          'out = merge_heads(weights @ v) @ W_o     # Ausgangsprojektion',
        ],
        challenge: {
          prompt:
            'Pipeline reparieren: Attention ist UNSKALIERT! Aktiviere 1/√d_k und wähle τ so, dass Entropie H im Kausalmodus zwischen 0,90 und 1,65 Bit liegt.',
          successFeedback:
            'Sauber kalibriert! Skalierung und moderate Temperatur bewahren gesunde Gradienten und klaren Fokus.',
          hintFeedback:
            'Aktiviere 1/√d_k-Skalierung, belasse Kausalmaske aktiv und regle Temperatur nahe 0,9–1,3.',
        },
      },
      advanced: {
        summary:
          'Bei langen Kontexten wächst der KV-Cache wie O(2 · L · h_kv · d_k · Bytes). GQA/MQA und FlashAttention-SRAM-Tiling lösen HBM-Engpässe verlustfrei.',
        codeLines: [
          '# Speicherbewusste Multi-Head-/GQA-Attention + KV-Budget',
          'q, k, v = project_gqa(x, n_heads=h, n_kv_heads=h_kv)',
          'scores = (q @ k.transpose(-2, -1)) / (math.sqrt(d_k) * tau)',
          '# FlashAttention kachelt im SRAM -> kein N×N in HBM',
          'm_i = torch.maximum(m_prev, scores.max(dim=-1).values)',
          'attn = safe_online_softmax(scores, m_i, causal=causal)',
          'kv_bytes_per_tok = 2 * h_kv * d_k * 2  # FP16 K+V-Cache',
        ],
        challenge: {
          prompt:
            'System-Challenge: Halte 1/√d_k und Kausalmaske AKTIV, wähle mindestens 4 Heads und reduziere KV / Tok auf ≤ 256 B.',
          successFeedback:
            'Speicherbudget erreicht! Ausgewogene Head-Dimensionen halten die KV-Bandbreite beim Dekodieren schlank.',
          hintFeedback:
            'Aktiviere 1/√d_k, Kausal AN, Heads >= 4 und senke d_k bis KV / Tok ≤ 256 B.',
        },
      },
    },
  },
  'bpe-unigram-tokenization': {
    title: 'BPE- & Unigram-Tokenisierung',
    summary:
      'Sieh UTF-8-Bytes zu einer 3D-BPE-Subwort-Pyramide verschmelzen, vergleiche OOV-Kollaps vs. Zeichen-Aufblähung und optimiere 128K-Vokabular + Einzelziffer-Split.',
    params: {
      algo: {
        label: 'Tokenizer-Strategie',
        options: { 0: 'Zeichenebene (Keine Merges)', 1: 'Wortebene (OOV <unk>!)', 2: 'Byte-Level BPE (GPT/Llama)' },
      },
      vocabK: { label: 'Vokabulargröße (K)' },
      langMix: {
        label: 'Textkorpus',
        options: { 0: 'Englische Prosa', 1: 'Mehrsprachig + Code + Emoji' },
      },
      digitSplit: {
        label: 'Zahlen-Aufteilung',
        options: { 0: 'Gierige Ziffern (1234→123+4)', 1: 'Einzelziffer-Split (Llama-3)' },
      },
    },
    architecture: {
      title: 'Byte-Level BPE Pre-Tokenizer, Merge-Pyramide & Embedding-Tabelle',
      nodes: {
        pretok: { label: 'Regex Pre-Tokenizer', role: 'Trennt Leerzeichen & Einzelziffern' },
        bytes: { label: '256 UTF-8-Byte-Basis', role: 'Garantiert 0% <unk> auf jeder Eingabe' },
        merge: { label: '128K BPE Merge-Tabelle', role: 'Komprimiert Subwörter über Sprachen' },
        embed: { label: 'Embed-Matrix [V×D]', role: 'Balanciert Vokab-RAM vs. Sequenzlänge²' },
        eval: { label: 'Token-ID-Strom', role: 'Kompakter, OOV-freier LLM-Input' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Byte-Level BPE startet bei 256 UTF-8-Bytes (0% <unk>) und verschmilzt häufige Paare zu Subwörtern — ohne OOV-Kollaps oder Zeichen-Aufblähung.',
        codeLines: [
          '# tiktoken / Llama-3 Byte-Level BPE mit Einzelziffer-Regex',
          'import tiktoken',
          'enc = tiktoken.get_encoding("o200k_base")  # 200K mehrsprachiges BPE',
          'ids = enc.encode("Transformer 2026 🚀 日本語")  # 0% <unk>!',
          'fertility = len(ids) / 4  # Kompakte Subwörter über alle Schriften',
          'assert enc.decode(ids) == "Transformer 2026 🚀 日本語"',
        ],
        challenge: {
          prompt:
            'Warum nutzen moderne LLMs (GPT-4, Llama 3, Qwen) Byte-Level BPE statt Wort- oder reiner Zeichen-Tokenisierung?',
          choices: {
            byte_bpe: 'Byte-Level BPE garantiert 0% <unk> per UTF-8-Byte-Fallback und verschmilzt häufige Subwörter für kurze Sequenzen',
            fixed_len: 'Wort-Tokenisierung kann keine englischen Leerzeichen oder Satzzeichen verarbeiten',
            no_embed: 'Byte-Level BPE macht eine Embedding-Tabelle vollständig überflüssig',
          },
          successFeedback: 'Genau! UTF-8-Byte-Fallback verhindert <unk>, während Subwort-Merges die Attention kurz halten!',
          hintFeedback: 'Vergleiche Wortebene (OOV <unk>!) und Zeichenebene (SEQ BLOAT!) mit Byte-Level BPE!',
        },
      },
      intermediate: {
        summary:
          'Zeichen-Kodierung treibt die Fertilität auf 5.4 Tokens/Wort (~18.7× Attention-Kosten!). Wechsle auf Byte-Level BPE mit Vokabular >= 64K.',
        codeLines: [
          '# Zeichen-Aufblähung durch Byte-Level BPE (64K–128K) ersetzen',
          'from tokenizers import Tokenizer, models, trainers, pre_tokenizers',
          'tok = Tokenizer(models.BPE())',
          'tok.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)',
          'tok.train(files, trainers.BpeTrainer(vocab_size=65536))',
          '# Kürzt Sequenzen ~4x -> ~16x weniger quadratische Attention!',
        ],
        challenge: {
          prompt:
            'Sequenz-Bloat beseitigen: Zeichenebene erreichte 5.4 tok/w! Erreiche OOV = 0% und Fertilität <= 1.45 tok/w.',
          successFeedback: 'Sequenz komprimiert! Byte-Level BPE senkte die Fertilität unter 1.45 tok/w ohne <unk>.',
          hintFeedback: 'Wähle Byte-Level BPE und erhöhe die Vokabulargröße auf >= 64K.',
        },
      },
      advanced: {
        summary:
          'Auf Mehrsprachig + Code + Emoji bläht 32K die Fertilität auf (>2.3 tok/w) und gierige Ziffern stören Arithmetik. Nutze 128K Byte-BPE + Einzelziffer-Split.',
        codeLines: [
          '# Llama-3 / Qwen 128K Mehrsprachiges Byte-BPE + Einzelziffer-Split',
          'PAT_STR = r"(?i:\'s|\'t|\'re|\'ve|\'m|\'ll|\'d)|[^\\r\\n\\p{L}\\p{N}]?\\p{L}+|\\p{N}{1}|..."',
          '# \\p{N}{1} erzwingt 1 Ziffer = 1 Token -> saubere Stellenwerte!',
          'vocab_size = 128_256  # Senkt CJK/Code-Fertilität von 2.5 -> 1.38 tok/w',
          'tokens = bpe_encode(multilingual_code_prompt, pat=PAT_STR)',
          '# 0% <unk> · 1.38 tok/w · 96% Ziffern-Ausrichtung!',
        ],
        challenge: {
          prompt:
            'Staff Mehrsprachiger Tokenizer: Korrigiere Wortebene + Gierige Ziffern auf Mehrsprachig + Code + Emoji zu LLAMA-3 OPTIMAL (0% OOV, Fertilität <= 1.45, Ziffern >= 95%)!',
          successFeedback: 'Llama-3-Reife! 128K Byte-BPE + Einzelziffer-Split erreichten 0% OOV, 1.38 tok/w und 96% Ausrichtung.',
          hintFeedback: 'Behalte Mehrsprachig + Code + Emoji; wähle Byte-Level BPE, Vokabular 128K und Einzelziffer-Split.',
        },
      },
    },
  },
  'positional-rope-alibi': {
    title: 'Sinusoidal-, RoPE- & ALiBi-Encodings',
    summary:
      'Sieh Q/K-Vektoren auf 3D-RoPE-Phasoruhren drehen, erlebe den 4K-Absturz gelernter Positionen und skaliere per Hoch-θ-RoPE + YaRN auf 128K.',
    params: {
      posMethod: {
        label: 'Positions-Encoding',
        options: { 0: 'Gelernt Absolut (GPT-2)', 1: 'ALiBi Linearer Bias', 2: 'RoPE Rotationsphase' },
      },
      ropeBaseK: { label: 'RoPE-Basis θ (K)' },
      ctxLenK: { label: 'Kontextlänge (K)' },
      yarnOn: {
        label: 'YaRN / NTK-Skalierung',
        options: { 0: 'Aus (Rohe Extrapolation)', 1: 'An (YaRN / NTK-Skalierung)' },
      },
    },
    architecture: {
      title: 'Komplexe RoPE-Phasoren, Relatives Skalarprodukt & YaRN-Kontextdehnung',
      nodes: {
        freq: { label: 'Basis θ = 500K Band', role: 'Geometrisches Frequenzspektrum θᵢ' },
        rotate: { label: 'Komplexe Rotation R_m', role: 'Dreht (q, k)-Paare um Winkel m·θᵢ' },
        dot: { label: 'Relatives qᵀR_(n−m)k', role: 'Reiner Abstands-Score (m − n)' },
        yarn: { label: 'YaRN NTK-by-Parts', role: 'Dehnt tiefe Frequenzen ohne Aliasing' },
        eval: { label: '128K Needle-Gate', role: '96% Trefferquote über 128K Tokens' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Self-Attention ist ohne Position permutationsinvariant. RoPE dreht 2D-(q,k)-Paare in der komplexen Ebene, sodass Dot-Products nur vom Abstand (m − n) abhängen.',
        codeLines: [
          '# Rotary Position Embedding (RoPE) in komplexer Form (PyTorch)',
          'freqs = 1.0 / (rope_base ** (torch.arange(0, d_k, 2) / d_k))',
          'angles = torch.outer(positions, freqs)   # m * theta_i',
          'cis = torch.polar(torch.ones_like(angles), angles)  # e^(i*m*theta)',
          'q_rot = torch.view_as_real(torch.view_as_complex(q) * cis)',
          'k_rot = torch.view_as_real(torch.view_as_complex(k) * cis)',
        ],
        challenge: {
          prompt:
            'Warum kodiert RoPE (Rotary Position Embedding) den relativen Abstand (m − n) direkt im Q·Kᵀ-Skalarprodukt?',
          choices: {
            rot_rel: 'Drehung von q_m um mθ und k_n um nθ ergibt (R_m q)ᵀ(R_n k) = qᵀ R_(n−m) k — strikt abhängig vom relativen Abstand (m − n)',
            add_bias: 'RoPE addiert eine feste skalare Konstante auf jeden Value-Vektor V',
            drop_q: 'RoPE entfernt Query-Projektionen, sodass Keys auf sich selbst achten',
          },
          successFeedback: 'Genau! Orthogonale Drehmatrizen erfüllen R_mᵀ R_n = R_(n−m) für exakte Relativgeometrie!',
          hintFeedback: 'Vergleiche Gelernt Absolut (CRASH ab 4K) und RoPE Rotationsphase bei Relative = YES!',
        },
      },
      intermediate: {
        summary:
          'Gelernte absolute Embeddings stürzen jenseits 4K hart ab (16K → IndexError!). Wechsle auf relatives RoPE oder ALiBi für saubere Extrapolation.',
        codeLines: [
          '# 4K Hard-Cap Crash beheben: Gelerntes W_pos durch RoPE ersetzen',
          '# Gelernt: x = tok_emb(ids) + pos_emb(pos)  # CRASH wenn len > 4096!',
          'freqs = compute_rope_freqs(dim=d_k, base=100_000, max_seq=32_768)',
          'q, k = apply_rotary_emb(q, k, freqs[:seq_len])',
          '# Kein IndexError & stabile Perplexität bei 16K+ Kontext!',
          'attn = F.scaled_dot_product_attention(q, k, v, is_causal=True)',
        ],
        challenge: {
          prompt:
            '16K-Crash beheben: Gelernt Absolut stürzte bei Kontext = 16K ab! Behalte Kontext >= 16K und erreiche PPL <= 8.5 ohne Crash.',
          successFeedback: 'Extrapolation aktiv! Relatives Encoding beseitigte die 4K-Grenze mit sauberer 16K-Perplexität.',
          hintFeedback: 'Behalte Kontext >= 16K; wähle ALiBi oder RoPE (mit Basis θ >= 50K oder YaRN AN).',
        },
      },
      advanced: {
        summary:
          'Naives RoPE (θ = 10K) bei 128K erzeugt Phasen-Aliasing. Erhöhe θ → 500K (Llama-3) + YaRN NTK-by-Parts für 96% Needle-Recall bei 128K.',
        codeLines: [
          '# Staff 128K Langkontext-RoPE: Basis θ=500K + YaRN NTK-by-Parts',
          'rope_theta = 500_000.0  # Llama-3 / Qwen Langkontext-Basis',
          'yarn_freqs = apply_yarn_ramp(base_freqs, scale_factor=32.0)',
          '# Lokale Syntax bleibt scharf; globale Wellenlängen werden gedehnt!',
          'q, k = apply_rotary_emb(q, k, yarn_freqs[:131_072])',
          '# 128K Kontext: PPL = 6.1 · Needle-in-a-Haystack Recall = 96%!',
        ],
        challenge: {
          prompt:
            'Staff 128K Kontextdehnung: Behebe bei Kontext = 128K den Phasen-Kollaps zu 128K ROPE OPTIMAL (PPL <= 6.8, Needle Recall >= 92%)!',
          successFeedback: '128K RoPE optimal! Hohe θ-Basis + YaRN verhinderten Aliasing bei 96% Needle-Recall.',
          hintFeedback: 'Behalte Kontext = 128K; wähle RoPE, erhöhe Basis θ >= 250K und schalte YaRN / NTK AN.',
        },
      },
    },
  },
  'causal-masking-gqa-mqa': {
    title: 'Kausalmaskierung, MQA & GQA',
    summary:
      'Inspiziere die kausale Dreiecksmaske neben 3D-Query-zu-KV-Head-Gruppen (MHA 32:32 → GQA 32:8/4 → MQA 32:1), um Batch 128 auf 80 GB H100 zu fahren.',
    params: {
      maskMode: {
        label: 'Attention-Maske',
        options: { 0: 'Bidirektional (Zukunfts-Leak!)', 1: 'Kausal Untere Dreiecksmatrix' },
      },
      attnVariant: {
        label: 'Head-Sharing (32 Q)',
        options: { 0: 'MHA (32 KV · 1×)', 1: 'GQA-8 (8 KV · 4×)', 2: 'GQA-4 (4 KV · 8×)', 3: 'MQA (1 KV · 32×)' },
      },
      batchSize: { label: 'Gleichzeitiger Batch (B)' },
    },
    architecture: {
      title: 'Grouped-Query Attention (GQA) Fan-In & Autoregressive Kausalmaske',
      nodes: {
        qkv: { label: '32 Q / H_kv K,V Proj', role: 'Asymmetrische K/V-Projektionsgewichte' },
        group: { label: 'GQA Gruppen-Fan-In', role: '4–8 Q-Heads teilen einen KV-Head' },
        mask: { label: 'Kausale Triu(-∞)-Maske', role: 'Blockiert Zukunfts-Tokens j > i' },
        cache: { label: '8× Schlanker KV-Cache', role: 'Passt Batch 128 in 80 GB H100' },
        eval: { label: 'Llama-3 Serving-Gate', role: 'MHA-Qualität bei GQA-Speicher' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Kausalmaskierung sperrt zukünftige Tokens. Grouped-Query Attention (GQA) teilt 4–8 KV-Heads unter 32 Q-Heads — 4–8× kleinerer KV-Cache bei kaum Qualitätsverlust.',
        codeLines: [
          '# Grouped-Query Attention (GQA) in PyTorch (Llama-3 Stil)',
          'q = W_q(x).view(B, T, 32, d_k)         # 32 Query-Heads',
          'k = W_k(x).view(B, T, 8, d_k)          # Nur 8 KV-Heads (4x kleiner!)',
          'v = W_v(x).view(B, T, 8, d_k)',
          'out = F.scaled_dot_product_attention(q, k, v, is_causal=True, enable_gqa=True)',
          '# Keine KV-Duplizierung in HBM + exakte Kausalmaske!',
        ],
        challenge: {
          prompt:
            'Wie senkt Grouped-Query Attention (GQA in Llama 3 & Gemma 2) den KV-Cache um 4–8× bei fast null Qualitätsverlust?',
          choices: {
            share_kv: 'Mehrere Query-Heads teilen sich pro Gruppe einen Key- und Value-Head, was KV-Cache um H_q / H_kv schrumpft und Vielfalt erhält',
            drop_v: 'GQA löscht die Value-Matrix V und nutzt Keys direkt als Ausgabe',
            mask_kv: 'GQA maskiert 75% der vergangenen Tokens im Kausaldreieck aus',
          },
          successFeedback: 'Genau! Gruppenweises KV-Sharing trifft den Sweet Spot zwischen MHA-Qualität und MQA-Speicher!',
          hintFeedback: 'Vergleiche MHA (32 KV), GQA-8, GQA-4 und MQA (1 KV) bei KV VRAM und Quality Δ!',
        },
      },
      intermediate: {
        summary:
          'Bidirektionale Masken leaken Zukunftstokens, und MHA sprengt bei Batch 64 die 80 GB (137 GB KV!). Aktiviere Kausalmaske + GQA.',
        codeLines: [
          '# Decoder-Zukunfts-Leak + MHA KV-Cache OOM beheben',
          'causal_mask = torch.triu(torch.full((T, T), float("-inf")), diagonal=1)',
          'k = k.repeat_interleave(num_q_heads // num_kv_heads, dim=1)',
          'v = v.repeat_interleave(num_q_heads // num_kv_heads, dim=1)',
          'scores = (q @ k.transpose(-2, -1)) / math.sqrt(d_k) + causal_mask',
          '# Kein Zukunfts-Leak + 4x–8x kleinerer KV-Cache!',
        ],
        challenge: {
          prompt:
            'Leak & OOM lösen: Bidirektionales MHA leakte Zukunft & sprengte Batch = 64! Erreiche Kausal, Fits 80 GB und Quality Δ >= -0.5%.',
          successFeedback: 'Leak versiegelt & OOM geheilt! Kausales GQA passte Batch 64 sauber in 80 GB.',
          hintFeedback: 'Behalte Batch >= 64; aktiviere Kausalmaske und wähle GQA-8 oder GQA-4.',
        },
      },
      advanced: {
        summary:
          'Bei Batch 128 auf einer 80-GB-H100 sprengen MHA und selbst GQA-8 das Budget, während MQA -2.4% Qualität verliert. GQA-4 (8×) trifft exakt ins Schwarze!',
        codeLines: [
          '# Staff 80 GB H100 Batch-128 Serving: GQA-4 (32 Q : 4 KV -> 8x)',
          'kv_vram_gb = batch * seq_len * n_layers * 2 * 4 * d_k * 2 / 1e9  # 34.4 GB!',
          'total_vram = kv_vram_gb + 16.0  # 50.4 GB <= 80 GB H100 Budget',
          'out = flash_attn_with_kvcache(q, k_cache, v_cache, causal=True)',
          '# Vermeidet MQA -2.4% Abfall und bedient Batch 128 sicher!',
          'assert total_vram <= 80.0',
        ],
        challenge: {
          prompt:
            'Staff Batch-128 Serving: Behalte Batch = 128 und erreiche GQA OPTIMAL auf 80 GB H100 (Kausal, Fits 80 GB, Quality Δ >= -0.5%)!',
          successFeedback: 'H100 Batch-128 gemeistert! GQA-4 drückte KV-Cache 8× auf 34.4 GB bei nur -0.3% Delta.',
          hintFeedback: 'Behalte Batch = 128 & Kausal AN; wähle GQA-4 (4 KV · 8×) für 80 GB ohne MQA-Verlust.',
        },
      },
    },
  },
  'kv-cache-memory-bottlenecks': {
    title: 'KV-Cache & Speicherbandbreite',
    summary:
      'Erlebe ein 3D-GPU-Roofline-Plateau: Sieh, warum Batch-1-Decode H100 Tensor Cores an HBM aushungert, und kombiniere KV-Cache, Batching & FP8-KV.',
    params: {
      kvCacheOn: {
        label: 'KV-Cache-Modus',
        options: { 0: 'Aus (O(N²) Neuberechnung!)', 1: 'An (O(N) Gecachtes Decode)' },
      },
      kvPrecision: {
        label: 'KV-Cache-Präzision',
        options: { 0: 'FP16 (2 Bytes)', 1: 'FP8 / INT8 KV (1 Byte)' },
      },
      decodeBatch: { label: 'Decode-Batch (B)' },
      ctxTokensK: { label: 'Kontextlänge (K)' },
    },
    architecture: {
      title: 'H100 Roofline-Modell, HBM-Bandbreitenwand & FP8 KV-Cache Decode',
      nodes: {
        weights: { label: '14 GB Gewichts-Stream', role: 'Amortisiert über B gebatchte Anfragen' },
        kv: { label: 'FP8 KV-Cache-Pool', role: 'Halbiert HBM-Bytes & verdoppelt Batch' },
        roofline: { label: 'H100 Roofline-Rampe', role: 'Ridge-Point ≈ 295 FLOPs / HBM-Byte' },
        decode: { label: 'Gebatchte Tensor Cores', role: 'Skaliert Durchsatz > 1.600 tok/s' },
        eval: { label: '80 GB Serving-Gate', role: 'Hoher Durchsatz ohne HBM OOM' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Der KV-Cache wandelt O(N²)-Neuberechnung in O(N) um — doch 1 Token zu decodieren liest weiterhin Gigabyte aus HBM und macht Decode speicherbandbreitenlimitiert.',
        codeLines: [
          '# Autoregressiver Decode-Schritt mit persistentem KV-Cache',
          'k_new, v_new = W_k(x_t), W_v(x_t)       # Projiziere NUR Token t',
          'k_cache[:, t] = k_new.to(torch.float8_e4m3fn)  # FP8 halbiert HBM!',
          'v_cache[:, t] = v_new.to(torch.float8_e4m3fn)',
          'out = sdpa(W_q(x_t), k_cache[:, :t+1], v_cache[:, :t+1])',
          '# Batching von B Anfragen amortisiert Gewichts-Reads über B Tokens!',
        ],
        challenge: {
          prompt:
            'Warum ist einzelnes autoregressives LLM-Decoding (Batch = 1) auf einer H100 stark speicherbandbreiten- statt rechenlimitiert?',
          choices: {
            hbm_wall: '1 Token liest alle Gigabyte Gewichte + KV-Cache aus HBM für 1 Vektor-Matrix-Produkt (~1 FLOP/Byte vs. ~295 FLOP/Byte GPU Ridge-Point)',
            no_matmul: 'Autoregressives Decoding führt keinerlei Matrixmultiplikationen auf der GPU aus',
            cpu_only: 'KV-Cache-Lookups müssen pro Token zurück zur Host-CPU kopiert werden',
          },
          successFeedback: 'Volltreffer! 14+ GB HBM für einen einzelnen Vektor zu lesen lässt >98% der Tensor Cores warten!',
          hintFeedback: 'Setze Decode-Batch = 1 und prüfe Arith Int (F/B) sowie BANDWIDTH STARVED!',
        },
      },
      intermediate: {
        summary:
          'Ohne KV-Cache berechnet 8K-Decode alle alten Tokens neu und kriecht bei ~20 tok/s! Aktiviere KV-Cache + Batch >= 16 für > 1.200 tok/s.',
        codeLines: [
          '# KV-Cache + Continuous Batching für >1.200 tok/s aktivieren',
          'past_key_values = StaticCache(max_batch_size=32, max_cache_len=8192)',
          'for step in range(max_new_tokens):',
          '    logits = model(next_tokens, past_key_values=past_key_values, use_cache=True)',
          '    next_tokens = sample(logits[:, -1])',
          '# Beseitigt O(N^2) Präfix-Neuberechnung & nutzt HBM effizient!',
        ],
        challenge: {
          prompt:
            'O(N²)-Neuberechnung heilen: KV-Cache ist bei 8K AUS! Aktiviere KV-Cache und skaliere Batch auf Durchsatz >= 1.200 tok/s in <= 80 GB.',
          successFeedback: 'Durchsatz freigeschaltet! KV-Cache + Batching vervielfachten das Tempo sicher in 80 GB.',
          hintFeedback: 'Behalte Kontext >= 8K; schalte KV-Cache AN und erhöhe Decode-Batch >= 16.',
        },
      },
      advanced: {
        summary:
          'Bei 32K Kontext auf 80 GB H100 verhungert Batch 1 (~180 tok/s), während Batch 32 in FP16 sprengt (81 GB)! FP8-KV + Batch 32–48 treffen ROOFLINE OPTIMAL.',
        codeLines: [
          '# Staff 32K Langkontext-Serving: FP8 KV-Cache + Batch 32–48',
          'engine = AsyncLLMEngine(model="llama-3-8b", kv_cache_dtype="fp8",',
          '                        max_model_len=32768, max_num_seqs=48)',
          '# FP8-KV drückt 32K-Cache von 67 GB -> 33.5 GB (passt in 80 GB!)',
          '# Durchsatz springt von ~180 tok/s (B=1) -> ~2.000+ tok/s!',
          'assert total_vram_gb <= 80.0 and throughput_tok_s >= 1600',
        ],
        challenge: {
          prompt:
            'Staff 32K Roofline-Tuning: Behalte Kontext = 32K und erreiche ROOFLINE OPTIMAL (FP8 KV, Fits 80 GB, Durchsatz >= 1.600 tok/s)!',
          successFeedback: 'Roofline optimal! FP8-KV verdoppelte die Batch-Kapazität in 80 GB und übertraf 1.600 tok/s!',
          hintFeedback: 'Behalte Kontext = 32K & KV-Cache AN; wähle FP8 KV und setze Batch auf ~28–48 (<= 80 GB).',
        },
      },
    },
  },
  'flash-attention-sram': {
    title: 'FlashAttention-Tiling & SRAM',
    summary:
      'Sieh Q/K/V-Kacheln aus langsamem HBM in eine erhöhte 3D-SRAM-Stufe strömen — mit Online-Safe-Softmax ohne O(N²)-HBM-OOM bei 32K.',
    params: {
      kernelType: {
        label: 'Attention-Kernel',
        options: { 0: 'Standard (HBM N×N!)', 1: 'FlashAttention-2 (SRAM Kacheln)' },
      },
      tileSize: {
        label: 'SRAM-Blockkachel',
        options: { 0: 'Klein (32×32 · 48 KB)', 1: 'Optimal (128×64 · 144 KB)', 2: 'Zu groß (256×256 · Spill!)' },
      },
      seqLenK: { label: 'Sequenzlänge (K)' },
      causalSkip: {
        label: 'Kausaler Block-Skip',
        options: { 0: 'Volles dichtes Gitter', 1: 'Kausaler Block-Skip (~2×)' },
      },
    },
    architecture: {
      title: 'IO-bewusstes FlashAttention-2: HBM ↔ On-Chip SRAM Tiling & Online-Softmax',
      nodes: {
        hbm: { label: 'HBM3 (3.35 TB/s)', role: 'Hält nur O(N) Q, K, V — niemals N×N!' },
        sram: { label: 'SM SRAM (19 TB/s)', role: '128×64 Kacheln passen in 192 KB Budget' },
        softmax: { label: 'Online-Softmax (m, l)', role: 'Exakte Streaming-Neuskalierung über Blöcke' },
        out: { label: 'Fused O-Akkumulator', role: 'Einmaliges O(N) Zurückschreiben in HBM' },
        eval: { label: '32K IO-Aware Gate', role: '7× schneller & 128× weniger HBM-Speicher' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Standard-Attention schreibt riesige N×N-Matrizen ins HBM. FlashAttention fusioniert Tiling + Online-Safe-Softmax im schnellen On-Chip-SRAM für exakte O(N)-Attention.',
        codeLines: [
          '# FlashAttention-2 Online-Safe-Softmax Kachelschleife (Konzept)',
          'for k_blk, v_blk in tile_kv(K, V, block_n=64):   # Ins SRAM laden',
          '    s_ij = (q_blk @ k_blk.T) / math.sqrt(d_k)    # Verlässt SRAM nie!',
          '    m_new = torch.maximum(m_i, s_ij.max(-1).values)',
          '    o_i = o_i * torch.exp(m_i - m_new) + torch.exp(s_ij - m_new) @ v_blk',
          '    l_i, m_i = l_i * torch.exp(m_i - m_new) + p_sum, m_new',
        ],
        challenge: {
          prompt:
            'Wie eliminiert FlashAttention den O(N²)-HBM-Flaschenhals, ohne Standard-Attention zu approximieren?',
          choices: {
            online_tile: 'Es kachelt Q, K, V im schnellen On-Chip-SRAM und skaliert per Online-Safe-Softmax (m, l), sodass N×N nie in HBM landet',
            drop_tokens: 'Es verwirft zufällig 90% der Key-Tokens vor dem Skalarprodukt',
            int2_approx: 'Es ersetzt Softmax durch eine lineare ReLU-Schicht ohne Normierung',
          },
          successFeedback: 'Volltreffer! Online-Safe-Softmax macht gekachelte SRAM-Attention 100% exakt in O(N) HBM!',
          hintFeedback: 'Wechsle bei 16K–32K zwischen Standard (HBM N×N!) und FlashAttention-2 und sieh Attn HBM fallen!',
        },
      },
      intermediate: {
        summary:
          'Standard-Attention bei 16K materialisiert 34.4 GB N×N-Matrizen im HBM! Nutze FlashAttention-2 mit optimaler 128×64 SRAM-Kachel unter 1 GB.',
        codeLines: [
          '# PyTorch 2+ SDPA wählt automatisch den FlashAttention-2 Kernel',
          'from torch.nn.attention import SDPBackend, sdpa_kernel',
          'with sdpa_kernel(SDPBackend.FLASH_ATTENTION):',
          '    out = F.scaled_dot_product_attention(q, k, v, is_causal=True)',
          '# 16K Attn HBM: 34.4 GB -> 0.54 GB (64x schlanker & 3.8x+ schneller)!',
          'assert out.shape == q.shape',
        ],
        challenge: {
          prompt:
            '16K HBM OOM heilen: Standard-Attention brauchte 34.4 GB bei Seq = 16K! Behalte Seq >= 16K und erreiche Attn HBM <= 1.0 GB, kein Spill, Speedup >= 3.5×.',
          successFeedback: 'HBM OOM geheilt! FlashAttention-2 schrumpfte 34.4 GB verlustfrei auf 0.54 GB.',
          hintFeedback: 'Behalte Sequenz >= 16K; wähle FlashAttention-2 mit optimaler (128×64) Kachel.',
        },
      },
      advanced: {
        summary:
          'Bei 32K sprengt Standard-Attention 137.4 GB, während 256×256-Kacheln aus 192 KB SM-SRAM überlaufen. Kombiniere FlashAttention-2 + 128×64 + Causal Skip!',
        codeLines: [
          '# Staff 32K FlashAttention-2: 128x64 SRAM-Kachel + Causal Block-Skip',
          'from flash_attn import flash_attn_func',
          '# Optimale 128x64 Kachel passt in 144 KB <= 192 KB H100 SRAM (0 Spill)',
          'out = flash_attn_func(q, k, v, causal=True)  # Überspringt 50% Blöcke!',
          '# 32K Kontext: 137.4 GB -> 1.07 GB (128x schlanker) & 7.0x Speedup!',
          'assert not sram_spill and speedup >= 6.5',
        ],
        challenge: {
          prompt:
            'Staff 32K Kernel-Tuning: Behalte Seq = 32K und korrigiere HBM OOM + SRAM Spill auf FLASH-2 OPTIMAL (Attn HBM <= 1.5 GB, Speedup >= 6.5×)!',
          successFeedback: 'Flash-2 optimal! 128×64 SRAM-Tiling + Causal Skip erreichten 128× Ersparnis & 7.0× Speedup!',
          hintFeedback: 'Behalte Sequenz = 32K; aktiviere FlashAttention-2, Optimal (128×64) und Kausalen Block-Skip.',
        },
      },
    },
  },
};
