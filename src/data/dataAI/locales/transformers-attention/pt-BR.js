export default {
  'scaled-dot-product-attention': {
    title: 'Atenção Produto Escalar e Multicabeça',
    summary:
      'Visualize tensores Q, K e V em uma Rede Neural de Atenção 3D, alterne a escala 1/√d_k e máscara causal, e meça entropia softmax e KV-cache.',
    params: {
      dK: { label: 'Dimensão Head (d_k)' },
      numHeads: { label: 'Cabeças de Atenção (h)' },
      temperature: { label: 'Temp. Softmax (τ)' },
      causalMask: {
        label: 'Máscara Causal',
        options: { 1: 'Causal (Decodificador)', 0: 'Bidirecional (Codificador)' },
      },
      applyScale: {
        label: 'Escala 1 / √d_k',
        options: { 1: 'Ativada (Escalada)', 0: 'Desativada (Bruta)' },
      },
    },
    architecture: {
      title: 'Bloco de Atenção Transformer Multicabeça',
      nodes: {
        qkv: { label: 'Linear Q / K / V + RoPE', role: 'Divide dim oculta em h cabeças' },
        scores: { label: 'MatMul Escalado QKᵀ/√d_k', role: 'Matriz de afinidade entre tokens' },
        mask: { label: 'Máscara Causal / Padding', role: 'Soma -∞ nas posições futuras' },
        softmax: { label: 'Softmax Seguro e Dropout', role: 'Simplexo de probabilidade Δ^(N-1)' },
        concat: { label: 'Concat A·V → W_O + Norm', role: 'Combina cabeças no fluxo residual' },
      },
    },
    tiers: {
      basic: {
        summary:
          'A atenção permite que cada token consulte outros tokens pontuando Queries (Q) contra Keys (K), normalizando com softmax e misturando Values (V).',
        codeLines: [
          '# Atenção Produto Escalar Básica (PyTorch)',
          'Q, K, V = x @ W_q, x @ W_k, x @ W_v      # Projetar tokens',
          'scores = Q @ K.transpose(-2, -1)         # Produtos escalares em pares',
          'scores = scores / math.sqrt(d_k)         # Manter variância ~ 1.0',
          'scores = scores.masked_fill(mask, -inf)  # Máscara causal (opcional)',
          'attn = torch.softmax(scores, dim=-1)     # Linhas somam 1',
          'out = attn @ V                           # Contexto ponderado de V',
        ],
        challenge: {
          prompt: 'Por que Transformers dividem Q·Kᵀ por √d_k antes do softmax?',
          choices: {
            speed: 'Para cortar pela metade os FLOPs da multiplicação matricial',
            variance: 'Para compensar o crescimento O(d_k) da variância e evitar saturação do softmax',
            mask: 'Para aplicar máscara causal autoregressiva automaticamente',
          },
          successFeedback:
            'Correto! Com q, k ~ N(0, 1), Var(q·k) = d_k. Dividir por √d_k restaura variância unitária.',
          hintFeedback:
            'Desative a escala 1/√d_k com d_k = 64 e veja Peak Attn % disparar para saturação.',
        },
      },
      intermediate: {
        summary:
          'Atenção multicabeça projeta em h subespaços paralelos especializados. A máscara causal bloqueia vazamento de tokens futuros na decodificação.',
        codeLines: [
          '# Autoatenção Multicabeça com divisão de cabeças',
          'q, k, v = split_heads(x @ W_qkv, num_heads=h)',
          'logits = torch.einsum("bhid,bhjd->bhij", q, k)',
          'logits = logits / (math.sqrt(d_k) * temperature)',
          'if causal: logits = logits.masked_fill(triu_mask, -1e9)',
          'weights = F.softmax(logits, dim=-1)      # Entropia H(p)',
          'out = merge_heads(weights @ v) @ W_o     # Projeção de saída',
        ],
        challenge: {
          prompt:
            'Corrija o Pipeline: a atenção está SEM escala! Ative 1/√d_k e ajuste τ para Entropia H entre 0.90 e 1.65 bits no modo Causal.',
          successFeedback:
            'Atenção calibrada! Restaurar 1/√d_k e temperatura equilibrada evita colapso de gradiente.',
          hintFeedback:
            'Ative 1/√d_k, mantenha Máscara Causal ligada e ajuste Temperatura perto de 0.9–1.3.',
        },
      },
      advanced: {
        summary:
          'Em contextos longos, o KV-cache cresce como O(2 · L · h_kv · d_k · bytes). GQA/MQA e FlashAttention em SRAM eliminam gargalos de HBM.',
        codeLines: [
          '# Atenção GQA consciente de memória + orçamento de KV-cache',
          'q, k, v = project_gqa(x, n_heads=h, n_kv_heads=h_kv)',
          'scores = (q @ k.transpose(-2, -1)) / (math.sqrt(d_k) * tau)',
          '# FlashAttention opera em blocos SRAM -> sem N×N na HBM',
          'm_i = torch.maximum(m_prev, scores.max(dim=-1).values)',
          'attn = safe_online_softmax(scores, m_i, causal=causal)',
          'kv_bytes_per_tok = 2 * h_kv * d_k * 2  # Cache K+V em FP16',
        ],
        challenge: {
          prompt:
            'Desafio de Sistemas: Mantenha 1/√d_k e Causal ATIVOS, pelo menos 4 cabeças e reduza KV / Tok para ≤ 256 B.',
          successFeedback:
            'Orçamento de memória atingido! Balancear cabeças e d_k mantém a largura de banda KV enxuta.',
          hintFeedback:
            'Ative 1/√d_k, Causal ON, Heads >= 4 e reduza d_k até KV / Tok ≤ 256 B.',
        },
      },
    },
  },
  'bpe-unigram-tokenization': {
    title: 'Tokenização BPE & Unigram',
    summary:
      'Veja bytes UTF-8 fundirem-se numa pirâmide 3D BPE, compare colapso OOV vs inflação de caracteres e ajuste vocabulário 128K + dígito individual.',
    params: {
      algo: {
        label: 'Estratégia de Tokenização',
        options: { 0: 'Por Caractere (Sem fusões)', 1: 'Por Palavra (OOV <unk>!)', 2: 'BPE em Nível de Byte (GPT/Llama)' },
      },
      vocabK: { label: 'Tamanho do Vocabulário (K)' },
      langMix: {
        label: 'Corpus de Texto',
        options: { 0: 'Prosa em Inglês', 1: 'Multilíngue + Código + Emoji' },
      },
      digitSplit: {
        label: 'Divisão de Números',
        options: { 0: 'Dígitos Gulosos (1234→123+4)', 1: 'Dígito Único (Llama-3)' },
      },
    },
    architecture: {
      title: 'Pré-Tokenizador Byte-BPE, Pirâmide de Fusões e Tabela de Embeddings',
      nodes: {
        pretok: { label: 'Pré-Tokenizador Regex', role: 'Separa espaços e dígitos individuais' },
        bytes: { label: 'Base 256 Bytes UTF-8', role: 'Garante 0% <unk> em qualquer entrada' },
        merge: { label: 'Tabela BPE 128K', role: 'Comprime subpalavras entre idiomas' },
        embed: { label: 'Matriz Embed [V×D]', role: 'Equilibra RAM do vocab vs comprimento²' },
        eval: { label: 'Fluxo de Token IDs', role: 'Entrada LLM compacta e sem OOV' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Byte-Level BPE parte de 256 bytes UTF-8 (0% <unk>) e funde pares frequentes em subpalavras, evitando tanto OOV quanto sequências gigantes.',
        codeLines: [
          '# Byte-Level BPE estilo tiktoken / Llama-3 com regex de dígito único',
          'import tiktoken',
          'enc = tiktoken.get_encoding("o200k_base")  # BPE multilíngue 200K',
          'ids = enc.encode("Transformer 2026 🚀 日本語")  # 0% <unk>!',
          'fertility = len(ids) / 4  # Subpalavras compactas em todos os scripts',
          'assert enc.decode(ids) == "Transformer 2026 🚀 日本語"',
        ],
        challenge: {
          prompt:
            'Por que LLMs modernos (GPT-4, Llama 3, Qwen) usam Byte-Level BPE em vez de tokenização por palavras ou caracteres puros?',
          choices: {
            byte_bpe: 'Byte-Level BPE garante 0% <unk> via fallback UTF-8 enquanto funde subpalavras frequentes para manter sequências compactas',
            fixed_len: 'Tokenização por palavras não consegue processar espaços ou pontuação',
            no_embed: 'Byte-Level BPE elimina completamente a tabela de embeddings do modelo',
          },
          successFeedback: 'Exato! O fallback UTF-8 elimina <unk> e as fusões mantêm a atenção compacta!',
          hintFeedback: 'Compare Por Palavra (OOV <unk>!) e Por Caractere (SEQ BLOAT!) com Byte-Level BPE!',
        },
      },
      intermediate: {
        summary:
          'Codificação por caractere explode a fertilidade para 5.4 tokens/palavra (~18.7× custo quadrático!). Mude para Byte-Level BPE com Vocab >= 64K.',
        codeLines: [
          '# Substituir inflação de caracteres por Byte-Level BPE (64K–128K)',
          'from tokenizers import Tokenizer, models, trainers, pre_tokenizers',
          'tok = Tokenizer(models.BPE())',
          'tok.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)',
          'tok.train(files, trainers.BpeTrainer(vocab_size=65536))',
          '# Corta sequência ~4x -> ~16x menos atenção quadrática!',
        ],
        challenge: {
          prompt:
            'Elimine a Inflação: Por Caractere atingiu 5.4 tok/w! Alcance OOV = 0% e Fertilidade <= 1.45 tok/w.',
          successFeedback: 'Sequência comprimida! Byte-Level BPE baixou a fertilidade abaixo de 1.45 tok/w sem <unk>.',
          hintFeedback: 'Mude para Byte-Level BPE e aumente o Vocabulário para >= 64K.',
        },
      },
      advanced: {
        summary:
          'Em Multilíngue + Código + Emoji, 32K infla a fertilidade (>2.3) e dígitos gulosos quebram aritmética. Atualize para 128K Byte-BPE + Dígito Único.',
        codeLines: [
          '# Llama-3 / Qwen 128K Byte-BPE Multilíngue + Dígito Único',
          'PAT_STR = r"(?i:\'s|\'t|\'re|\'ve|\'m|\'ll|\'d)|[^\\r\\n\\p{L}\\p{N}]?\\p{L}+|\\p{N}{1}|..."',
          '# \\p{N}{1} força 1 dígito = 1 token -> alinhamento decimal consistente!',
          'vocab_size = 128_256  # Baixa fertilidade CJK/Código de 2.5 -> 1.38 tok/w',
          'tokens = bpe_encode(multilingual_code_prompt, pat=PAT_STR)',
          '# 0% <unk> · 1.38 tok/w · 96% alinhamento de dígitos!',
        ],
        challenge: {
          prompt:
            'Tokenizador Staff Multilíngue: Em Multilíngue + Código + Emoji, corrija Palavra + Dígitos Gulosos para LLAMA-3 OPTIMAL (0% OOV, Fertilidade <= 1.45, Alinhamento >= 95%)!',
          successFeedback: 'Padrão Llama-3! 128K Byte-BPE + dígito único atingiu 0% OOV, 1.38 tok/w e 96% alinhamento.',
          hintFeedback: 'Mantenha Multilíngue + Código + Emoji; escolha Byte-Level BPE, Vocab 128K e Dígito Único.',
        },
      },
    },
  },
  'positional-rope-alibi': {
    title: 'Codificações Senoidal, RoPE & ALiBi',
    summary:
      'Veja vetores Q/K girar em relógios fasoriais 3D RoPE, observe o crash absoluto acima de 4K e desbloqueie 128K com RoPE θ alto + YaRN.',
    params: {
      posMethod: {
        label: 'Codificação Posicional',
        options: { 0: 'Absoluto Aprendido (GPT-2)', 1: 'Viés Linear ALiBi', 2: 'Fase Rotacional RoPE' },
      },
      ropeBaseK: { label: 'Base RoPE θ (K)' },
      ctxLenK: { label: 'Tamanho Contexto (K)' },
      yarnOn: {
        label: 'Escala YaRN / NTK',
        options: { 0: 'Desligado (Extrapolação Crua)', 1: 'Ligado (YaRN / NTK)' },
      },
    },
    architecture: {
      title: 'Fasores Complexos RoPE, Produto Relativo & Extensão YaRN',
      nodes: {
        freq: { label: 'Banda Base θ = 500K', role: 'Espectro geométrico de frequências θᵢ' },
        rotate: { label: 'Rotação Complexa R_m', role: 'Gira pares (q, k) pelo ângulo m·θᵢ' },
        dot: { label: 'Relativo qᵀR_(n−m)k', role: 'Score puro de distância relativa (m − n)' },
        yarn: { label: 'YaRN NTK-by-Parts', role: 'Estica baixas frequências sem aliasing' },
        eval: { label: 'Portão Needle 128K', role: '96% de recuperação em 128K tokens' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Sem posições, a autoatenção ignora a ordem. RoPE rotaciona pares 2D (q, k) no plano complexo para que o produto escalar dependa apenas de (m − n).',
        codeLines: [
          '# Rotary Position Embedding (RoPE) em forma complexa (PyTorch)',
          'freqs = 1.0 / (rope_base ** (torch.arange(0, d_k, 2) / d_k))',
          'angles = torch.outer(positions, freqs)   # m * theta_i',
          'cis = torch.polar(torch.ones_like(angles), angles)  # e^(i*m*theta)',
          'q_rot = torch.view_as_real(torch.view_as_complex(q) * cis)',
          'k_rot = torch.view_as_real(torch.view_as_complex(k) * cis)',
        ],
        challenge: {
          prompt:
            'Por que o RoPE codifica a distância relativa (m − n) diretamente dentro do produto escalar Q·Kᵀ?',
          choices: {
            rot_rel: 'Rotacionar q_m por mθ e k_n por nθ resulta em (R_m q)ᵀ(R_n k) = qᵀ R_(n−m) k — puramente função do deslocamento relativo (m − n)',
            add_bias: 'RoPE soma uma constante escalar fixa a cada vetor de Valor V',
            drop_q: 'RoPE remove projeções Query para que as Keys atendam a si mesmas',
          },
          successFeedback: 'Exato! Matrizes ortogonais satisfazem R_mᵀ R_n = R_(n−m), injetando geometria relativa exata!',
          hintFeedback: 'Compare Absoluto Aprendido (CRASH > 4K) e Fase Rotacional RoPE em Relative = YES!',
        },
      },
      intermediate: {
        summary:
          'Embeddings absolutos aprendidos quebram acima de 4K (16K → IndexError!). Troque para RoPE relativo ou ALiBi para extrapolar com segurança.',
        codeLines: [
          '# Corrigir crash 4K: trocar W_pos aprendido por RoPE ou ALiBi',
          '# Aprendido: x = tok_emb(ids) + pos_emb(pos)  # QUEBRA se len > 4096!',
          'freqs = compute_rope_freqs(dim=d_k, base=100_000, max_seq=32_768)',
          'q, k = apply_rotary_emb(q, k, freqs[:seq_len])',
          '# Zero IndexErrors e perplexidade suave em 16K+ contextos!',
          'attn = F.scaled_dot_product_attention(q, k, v, is_causal=True)',
        ],
        challenge: {
          prompt:
            'Corrija o crash 16K: Absoluto Aprendido travou em Contexto = 16K! Mantenha Contexto >= 16K e atinja PPL <= 8.5 sem crash.',
          successFeedback: 'Extrapolação liberada! Codificação relativa eliminou o teto de 4K com ótima perplexidade.',
          hintFeedback: 'Mantenha Contexto >= 16K; escolha ALiBi ou RoPE (Base θ >= 50K ou YaRN ON).',
        },
      },
      advanced: {
        summary:
          'Estender RoPE para 128K com θ = 10K causa aliasing de fase. Subir θ → 500K (Llama-3) + YaRN NTK-by-Parts entrega 96% de recuperação Needle em 128K.',
        codeLines: [
          '# Staff RoPE 128K: Base θ=500K + YaRN NTK-by-Parts',
          'rope_theta = 500_000.0  # Base de longo contexto Llama-3 / Qwen',
          'yarn_freqs = apply_yarn_ramp(base_freqs, scale_factor=32.0)',
          '# Mantém sintaxe local nítida e estica comprimentos de onda globais!',
          'q, k = apply_rotary_emb(q, k, yarn_freqs[:131_072])',
          '# Contexto 128K: PPL = 6.1 · Needle Recall = 96%!',
        ],
        challenge: {
          prompt:
            'Extensão Staff 128K: Em Contexto = 128K, corrija o colapso de fase para 128K ROPE OPTIMAL (PPL <= 6.8, Needle Recall >= 92%)!',
          successFeedback: 'RoPE 128K ótimo! Base θ alta + YaRN impediram aliasing com 96% de recuperação.',
          hintFeedback: 'Mantenha Contexto = 128K; selecione RoPE, Base θ >= 250K e ligue YaRN / NTK.',
        },
      },
    },
  },
  'causal-masking-gqa-mqa': {
    title: 'Máscara Causal, MQA & GQA',
    summary:
      'Inspecione a máscara triangular causal junto aos grupos 3D Query→KV (MHA 32:32 → GQA 32:8/4 → MQA 32:1) para caber Batch 128 numa H100 80 GB.',
    params: {
      maskMode: {
        label: 'Máscara de Atenção',
        options: { 0: 'Bidirecional (Vazamento Futuro!)', 1: 'Causal Triangular Inferior' },
      },
      attnVariant: {
        label: 'Compartilhamento KV (32 Q)',
        options: { 0: 'MHA (32 KV · 1×)', 1: 'GQA-8 (8 KV · 4×)', 2: 'GQA-4 (4 KV · 8×)', 3: 'MQA (1 KV · 32×)' },
      },
      batchSize: { label: 'Lote Concorrente (B)' },
    },
    architecture: {
      title: 'Grouped-Query Attention (GQA) & Máscara Causal Autoregressiva',
      nodes: {
        qkv: { label: 'Proj. 32 Q / H_kv K,V', role: 'Pesos assimétricos de projeção K/V' },
        group: { label: 'Fan-In de Grupo GQA', role: '4–8 cabeças Q compartilham cada KV' },
        mask: { label: 'Máscara Triu(-∞)', role: 'Bloqueia vazamento futuro j > i' },
        cache: { label: 'Cache KV 8× Menor', role: 'Cabe Batch 128 em H100 80 GB' },
        eval: { label: 'Portão Serving Llama-3', role: 'Qualidade MHA com memória GQA' },
      },
    },
    tiers: {
      basic: {
        summary:
          'A máscara causal bloqueia tokens futuros. Grouped-Query Attention (GQA) compartilha 4–8 cabeças KV entre 32 Q, cortando 4–8× o cache KV quase sem perda.',
        codeLines: [
          '# Grouped-Query Attention (GQA) em PyTorch (estilo Llama-3)',
          'q = W_q(x).view(B, T, 32, d_k)         # 32 cabeças Query',
          'k = W_k(x).view(B, T, 8, d_k)          # Apenas 8 cabeças KV (4x menor!)',
          'v = W_v(x).view(B, T, 8, d_k)',
          'out = F.scaled_dot_product_attention(q, k, v, is_causal=True, enable_gqa=True)',
          '# Zero duplicação KV na HBM + máscara causal exata!',
        ],
        challenge: {
          prompt:
            'Como a Grouped-Query Attention (GQA no Llama 3 e Gemma 2) reduz a memória do cache KV em 4–8× com perda quase nula de qualidade?',
          choices: {
            share_kv: 'Múltiplas cabeças Query compartilham uma mesma cabeça Key e Value por grupo, reduzindo o cache em H_q / H_kv e mantendo diversidade',
            drop_v: 'GQA remove a matriz de Valores V e usa as Keys diretamente como saída',
            mask_kv: 'GQA mascara 75% dos tokens passados no triângulo causal',
          },
          successFeedback: 'Exato! Compartilhar cabeças KV em grupos atinge o ponto ideal entre MHA e MQA!',
          hintFeedback: 'Compare MHA (32 KV), GQA-8, GQA-4 e MQA (1 KV) em KV VRAM e Quality Δ!',
        },
      },
      intermediate: {
        summary:
          'Máscara bidirecional vaza tokens futuros e MHA estoura 80 GB em Batch 64 (137 GB KV!). Restaure máscara Causal + GQA.',
        codeLines: [
          '# Corrigir vazamento futuro + OOM de cache KV MHA',
          'causal_mask = torch.triu(torch.full((T, T), float("-inf")), diagonal=1)',
          'k = k.repeat_interleave(num_q_heads // num_kv_heads, dim=1)',
          'v = v.repeat_interleave(num_q_heads // num_kv_heads, dim=1)',
          'scores = (q @ k.transpose(-2, -1)) / math.sqrt(d_k) + causal_mask',
          '# Zero vazamento futuro + cache KV 4x–8x menor!',
        ],
        challenge: {
          prompt:
            'Corrija Vazamento e OOM: MHA bidirecional vazou futuro e estourou Batch = 64! Alcance Causal, Cabe 80 GB e Quality Δ >= -0.5%.',
          successFeedback: 'Vazamento fechado e OOM curado! GQA causal coube Batch 64 nos 80 GB.',
          hintFeedback: 'Mantenha Batch >= 64; ative Máscara Causal e selecione GQA-8 ou GQA-4.',
        },
      },
      advanced: {
        summary:
          'Em Batch 128 na H100 80 GB, MHA e GQA-8 estouram a VRAM enquanto MQA perde -2.4%. GQA-4 (8×) crava o orçamento exato!',
        codeLines: [
          '# Staff H100 80 GB Batch-128: GQA-4 (32 Q : 4 KV -> economia 8x)',
          'kv_vram_gb = batch * seq_len * n_layers * 2 * 4 * d_k * 2 / 1e9  # 34.4 GB!',
          'total_vram = kv_vram_gb + 16.0  # 50.4 GB <= orçamento H100 80 GB',
          'out = flash_attn_with_kvcache(q, k_cache, v_cache, causal=True)',
          '# Evita queda de -2.4% do MQA e serve Batch 128 com folga!',
          'assert total_vram <= 80.0',
        ],
        challenge: {
          prompt:
            'Staff Serving Batch-128: Mantenha Batch = 128 e atinja GQA OPTIMAL na H100 80 GB (Causal, Cabe 80 GB, Quality Δ >= -0.5%)!',
          successFeedback: 'Batch-128 dominado! GQA-4 comprimiu o cache KV 8× para 34.4 GB com apenas -0.3% de delta.',
          hintFeedback: 'Mantenha Batch = 128 e Causal ON; escolha GQA-4 (4 KV · 8×) sem cair em MQA.',
        },
      },
    },
  },
  'kv-cache-memory-bottlenecks': {
    title: 'Cache KV & Largura de Banda de Memória',
    summary:
      'Explore um platô Roofline 3D: veja por que Batch 1 sufoca Tensor Cores na HBM e combine Cache KV, Batching e quantização FP8.',
    params: {
      kvCacheOn: {
        label: 'Modo Cache KV',
        options: { 0: 'Desligado (Recálculo O(N²)!)', 1: 'Ligado (Decode O(N))' },
      },
      kvPrecision: {
        label: 'Precisão Cache KV',
        options: { 0: 'FP16 (2 Bytes)', 1: 'FP8 / INT8 KV (1 Byte)' },
      },
      decodeBatch: { label: 'Lote Decode (B)' },
      ctxTokensK: { label: 'Tamanho Contexto (K)' },
    },
    architecture: {
      title: 'Modelo Roofline H100, Parede de Banda HBM & Decode KV FP8',
      nodes: {
        weights: { label: 'Fluxo 14 GB Pesos', role: 'Amortizado entre B requisições em lote' },
        kv: { label: 'Pool Cache KV FP8', role: 'Corta HBM pela metade e dobra o lote' },
        roofline: { label: 'Rampa Roofline H100', role: 'Ponto de crista ≈ 295 FLOPs / Byte HBM' },
        decode: { label: 'Tensor Cores em Lote', role: 'Escala vazão > 1.600 tok/s' },
        eval: { label: 'Portão 80 GB', role: 'Alta vazão sem OOM na HBM' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Armazenar Keys e Values transforma recálculo O(N²) em O(N), mas gerar 1 token ainda lê gigabytes da HBM, deixando o decode limitado por largura de banda.',
        codeLines: [
          '# Passo de decodificação autoregressiva com cache KV persistente',
          'k_new, v_new = W_k(x_t), W_v(x_t)       # Projeta APENAS o token t',
          'k_cache[:, t] = k_new.to(torch.float8_e4m3fn)  # FP8 reduz HBM 2x!',
          'v_cache[:, t] = v_new.to(torch.float8_e4m3fn)',
          'out = sdpa(W_q(x_t), k_cache[:, :t+1], v_cache[:, :t+1])',
          '# Agrupar B requisições amortiza a leitura dos pesos entre B tokens!',
        ],
        challenge: {
          prompt:
            'Por que a decodificação LLM de 1 requisição (Batch = 1) é limitada por largura de banda de memória e não por computação na H100?',
          choices: {
            hbm_wall: 'Gerar 1 token lê todos os gigabytes de pesos + cache KV da HBM para 1 produto vetor-matriz (~1 FLOP/Byte vs ~295 FLOP/Byte de crista)',
            no_matmul: 'A decodificação autoregressiva não executa multiplicações matriciais na GPU',
            cpu_only: 'As buscas no cache KV precisam ser enviadas de volta à CPU a cada token',
          },
          successFeedback: 'Exato! Ler 14+ GB da HBM para um único vetor deixa >98% dos Tensor Cores ociosos!',
          hintFeedback: 'Defina Lote Decode = 1 e observe Arith Int (F/B) e BANDWIDTH STARVED!',
        },
      },
      intermediate: {
        summary:
          'Sem cache KV, o decode 8K recalcula todo o prefixo e rasteja a ~20 tok/s! Ligue o Cache KV e eleve Batch >= 16 para passar de 1.200 tok/s.',
        codeLines: [
          '# Ligar Cache KV + Continuous Batching para >1.200 tok/s',
          'past_key_values = StaticCache(max_batch_size=32, max_cache_len=8192)',
          'for step in range(max_new_tokens):',
          '    logits = model(next_tokens, past_key_values=past_key_values, use_cache=True)',
          '    next_tokens = sample(logits[:, -1])',
          '# Elimina recálculo O(N^2) e usa a HBM com eficiência!',
        ],
        challenge: {
          prompt:
            'Cure o Recálculo O(N²): Cache KV está OFF em 8K! Ligue-o e ajuste Batch para Vazão >= 1.200 tok/s em <= 80 GB.',
          successFeedback: 'Vazão destravada! Cache KV + batching multiplicaram a velocidade dentro dos 80 GB.',
          hintFeedback: 'Mantenha Contexto >= 8K; ligue Cache KV e aumente Batch >= 16.',
        },
      },
      advanced: {
        summary:
          'Em 32K na H100 80 GB, Batch 1 passa fome (~180 tok/s) e Batch 32 FP16 estoura (81 GB)! Combine FP8 KV + Batch 32–48 para ROOFLINE OPTIMAL.',
        codeLines: [
          '# Staff Serving 32K: Cache KV FP8 + Lote 32–48',
          'engine = AsyncLLMEngine(model="llama-3-8b", kv_cache_dtype="fp8",',
          '                        max_model_len=32768, max_num_seqs=48)',
          '# FP8 KV corta cache 32K de 67 GB -> 33.5 GB (cabe em 80 GB!)',
          '# Vazão salta de ~180 tok/s (B=1) -> ~2.000+ tok/s!',
          'assert total_vram_gb <= 80.0 and throughput_tok_s >= 1600',
        ],
        challenge: {
          prompt:
            'Ajuste Staff Roofline 32K: Mantenha Contexto = 32K e atinja ROOFLINE OPTIMAL (FP8 KV, Cabe 80 GB, Vazão >= 1.600 tok/s)!',
          successFeedback: 'Roofline ótimo! FP8 KV dobrou a capacidade de lote em 80 GB superando 1.600 tok/s!',
          hintFeedback: 'Mantenha Contexto = 32K e Cache KV ON; escolha FP8 KV e Batch ~28–48 (<= 80 GB).',
        },
      },
    },
  },
  'flash-attention-sram': {
    title: 'Tiling FlashAttention & SRAM',
    summary:
      'Veja blocos Q/K/V fluírem da HBM lenta ao palco 3D SRAM em chip com softmax seguro online, eliminando o OOM O(N²) em 32K.',
    params: {
      kernelType: {
        label: 'Kernel de Atenção',
        options: { 0: 'Padrão (HBM N×N!)', 1: 'FlashAttention-2 (Blocos SRAM)' },
      },
      tileSize: {
        label: 'Bloco SRAM',
        options: { 0: 'Pequeno (32×32 · 48 KB)', 1: 'Ótimo (128×64 · 144 KB)', 2: 'Excessivo (256×256 · Spill!)' },
      },
      seqLenK: { label: 'Tamanho Sequência (K)' },
      causalSkip: {
        label: 'Salto Causal de Blocos',
        options: { 0: 'Grade Densa Completa', 1: 'Salto Causal (~2×)' },
      },
    },
    architecture: {
      title: 'FlashAttention-2 IO-Aware: Tiling HBM ↔ SRAM & Softmax Online',
      nodes: {
        hbm: { label: 'HBM3 (3.35 TB/s)', role: 'Guarda O(N) Q, K, V — nunca N×N!' },
        sram: { label: 'SRAM SM (19 TB/s)', role: 'Blocos 128×64 cabem nos 192 KB' },
        softmax: { label: 'Softmax Online (m, l)', role: 'Reescalonamento exato entre blocos K/V' },
        out: { label: 'Acumulador Fused O', role: 'Escrita única O(N) na HBM' },
        eval: { label: 'Portão IO 32K', role: '7× mais rápido e 128× menos HBM' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Atenção padrão grava enormes matrizes N×N na HBM. FlashAttention funde tiling + softmax seguro online dentro da SRAM, entregando atenção exata em O(N).',
        codeLines: [
          '# Loop FlashAttention-2 Softmax Seguro Online (Conceito)',
          'for k_blk, v_blk in tile_kv(K, V, block_n=64):   # Carregar na SRAM',
          '    s_ij = (q_blk @ k_blk.T) / math.sqrt(d_k)    # Nunca sai da SRAM!',
          '    m_new = torch.maximum(m_i, s_ij.max(-1).values)',
          '    o_i = o_i * torch.exp(m_i - m_new) + torch.exp(s_ij - m_new) @ v_blk',
          '    l_i, m_i = l_i * torch.exp(m_i - m_new) + p_sum, m_new',
        ],
        challenge: {
          prompt:
            'Como o FlashAttention elimina o gargalo de memória HBM O(N²) sem aproximar a atenção padrão?',
          choices: {
            online_tile: 'Divide Q, K, V em blocos na SRAM ultrarrápida e aplica reescalonamento softmax online (m, l) sem jamais escrever N×N na HBM',
            drop_tokens: 'Descarta aleatoriamente 90% dos tokens Key antes do produto escalar',
            int2_approx: 'Aproxima softmax usando uma camada ReLU linear sem normalização',
          },
          successFeedback: 'Exato! O reescalonamento online torna o tiling SRAM 100% exato em memória O(N)!',
          hintFeedback: 'Alterne entre Padrão (HBM N×N!) e FlashAttention-2 em 16K–32K e veja Attn HBM cair 100×!',
        },
      },
      intermediate: {
        summary:
          'Atenção padrão em 16K materializa 34.4 GB de matrizes N×N na HBM! Ative FlashAttention-2 com bloco ótimo 128×64 para ficar abaixo de 1 GB.',
        codeLines: [
          '# PyTorch 2+ SDPA despacha automaticamente o kernel FlashAttention-2',
          'from torch.nn.attention import SDPBackend, sdpa_kernel',
          'with sdpa_kernel(SDPBackend.FLASH_ATTENTION):',
          '    out = F.scaled_dot_product_attention(q, k, v, is_causal=True)',
          '# 16K Attn HBM: 34.4 GB -> 0.54 GB (64x menor & 3.8x+ mais rápido)!',
          'assert out.shape == q.shape',
        ],
        challenge: {
          prompt:
            'Cure o OOM HBM 16K: Atenção Padrão bateu 34.4 GB em Seq = 16K! Mantenha Seq >= 16K e atinja Attn HBM <= 1.0 GB, zero spill SRAM e Speedup >= 3.5×.',
          successFeedback: 'OOM HBM eliminado! FlashAttention-2 reduziu 34.4 GB para 0.54 GB sem aproximação.',
          hintFeedback: 'Mantenha Sequência >= 16K; escolha FlashAttention-2 e bloco Ótimo (128×64).',
        },
      },
      advanced: {
        summary:
          'Em 32K, Padrão explode para 137.4 GB e blocos 256×256 transbordam os 192 KB da SRAM. Combine FlashAttention-2 + 128×64 + Salto Causal!',
        codeLines: [
          '# Staff 32K FlashAttention-2: Bloco 128x64 + Salto Causal',
          'from flash_attn import flash_attn_func',
          '# Bloco ótimo 128x64 usa 144 KB <= 192 KB SRAM H100 (0 spill)',
          'out = flash_attn_func(q, k, v, causal=True)  # Pula metade superior!',
          '# Contexto 32K: 137.4 GB -> 1.07 GB (128x menor) & 7.0x mais rápido!',
          'assert not sram_spill and speedup >= 6.5',
        ],
        challenge: {
          prompt:
            'Ajuste Staff Kernel 32K: Mantenha Seq = 32K e corrija OOM HBM + Spill SRAM para FLASH-2 OPTIMAL (Attn HBM <= 1.5 GB, Speedup >= 6.5×)!',
          successFeedback: 'Flash-2 ótimo! Tiling 128×64 + Salto Causal atingiram 128× de economia e 7.0× de speedup!',
          hintFeedback: 'Mantenha Sequência = 32K; ative FlashAttention-2, bloco Ótimo (128×64) e Salto Causal.',
        },
      },
    },
  },
};
