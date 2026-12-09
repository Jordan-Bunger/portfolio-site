export default {
  'backprop-autodiff': {
    title: 'Autodiff e Backprop em Modo Reverso',
    summary:
      'Trace ativações diretas vs. Produtos Vetor-Jacobiano (VJP) num DAG 3D e ligue Activation Checkpointing + BF16 para transformar O(L) OOM em O(√L).',
    params: {
      adMode: {
        label: 'Direção Autodiff',
        options: { 0: 'Modo Direto JVP (Lento!)', 1: 'Backprop Modo Reverso (VJP)' },
      },
      checkpointOn: {
        label: 'Activation Checkpointing',
        options: { 0: 'Off (Guardar tudo O(L))', 1: 'On (Recalcular O(√L))' },
      },
      mixedPrecOn: {
        label: 'Formato Precisão',
        options: { 0: 'FP32 (4 Bytes)', 1: 'BF16 Precisão Mista (2B)' },
      },
      numLayers: { label: 'Profundidade Rede (L)' },
    },
    architecture: {
      title: 'DAG Autodiff Reverso, Fita VJP e Activation Checkpointing',
      nodes: {
        forward: { label: 'DAG Forward', role: 'Executa ops e grava grafo autograd' },
        tape: { label: 'Fita Checkpoints', role: 'Guarda apenas O(√L) ativações de fronteira' },
        vjp: { label: 'Cadeia VJP Reversa', role: '1 passagem calcula todos os P gradientes' },
        recompute: { label: 'Recálculo Local', role: '+33% FLOPs economizam 3–5× VRAM GPU' },
        eval: { label: 'Portão 24 GB VRAM', role: 'Treina LLMs profundos sem CUDA OOM' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Backpropagation é Diferenciação Automática em Modo Reverso: aplica a regra da cadeia da perda escalar para trás via VJPs em uma única passagem.',
        codeLines: [
          '# Backprop Reverso + Activation Checkpointing (PyTorch)',
          'from torch.utils.checkpoint import checkpoint',
          'with torch.autocast("cuda", dtype=torch.bfloat16):',
          '    for block in model.layers:',
          '        x = checkpoint(block, x, use_reentrant=False)  # O(√L) VRAM!',
          'loss = criterion(x, y); loss.backward()  # 1 passagem VJP para tudo!',
        ],
        challenge: {
          prompt:
            'Por que o deep learning usa autodiff em Modo Reverso (backprop) em vez de Modo Direto?',
          choices: {
            onepass: 'Uma rede mapeia milhões de pesos P para 1 perda escalar; o Modo Reverso calcula todos os P gradientes em 1 passagem em vez de P passagens',
            approx: 'O Modo Direto gera apenas aproximações por diferenças finitas',
            nochain: 'O Modo Reverso dispensa a regra da cadeia do cálculo',
          },
          successFeedback: 'Exato! Modo Reverso custa O(saídas) = 1 passagem contra O(pesos) = milhões.',
          hintFeedback: 'Mude para Modo Direto JVP e veja Grad Passes explodir de 1 para 4096.',
        },
      },
      intermediate: {
        summary:
          'Uma rede FP32 de 64 camadas consome 83.2 GB e estoura uma GPU de 24 GB. Ligue Activation Checkpointing + BF16 para O(√L).',
        codeLines: [
          '# Curar CUDA OOM envolvendo blocos Transformer em checkpoint()',
          'def forward_with_ckpt(layers, x):',
          '    for layer in layers:',
          '        x = checkpoint(layer, x, use_reentrant=False)',
          '    return x  # Derruba memória de ativação O(L) -> O(sqrt(L))!',
          '# Custa apenas +33% de FLOPs para caber 64+ camadas em 24 GB',
        ],
        challenge: {
          prompt:
            'Cure o CUDA OOM: 64 camadas FP32 usam 83.2 GB! Faça caber na GPU de 24 GB (Act VRAM <= 16 GB, FITS).',
          successFeedback: 'OOM curado! Checkpointing + BF16 enxugaram 83.2 GB para ~9.2 GB.',
          hintFeedback: 'Mantenha Profundidade >= 64; ative Activation Checkpointing e BF16.',
        },
      },
      advanced: {
        summary:
          'Treinar 96 camadas em 24 GB exige o trio completo: Modo Reverso VJP (1 passagem), Checkpointing O(√L) e BF16 (2 bytes).',
        codeLines: [
          '# Pilha Memória Staff 96 Camadas: VJP Reverso + BF16 + Checkpointing',
          'scaler_free_ctx = torch.amp.autocast("cuda", dtype=torch.bfloat16)',
          'with scaler_free_ctx:',
          '    h = checkpoint_sequential(model.layers, segments=10, input=x)',
          '    loss = F.cross_entropy(lm_head(h), targets)',
          'loss.backward()  # ~11.3 GB VRAM vs 124.8 GB ingênuo!',
        ],
        challenge: {
          prompt:
            'Treino Staff 96 Camadas: Corrija Modo Direto + FP32 + OOM para CHECKPOINT OPTIMAL (Passes = 1, Act VRAM <= 14 GB)!',
          successFeedback: 'Backprop ótimo em memória! 96 camadas couberam em ~11.3 GB de VRAM.',
          hintFeedback: 'Mantenha Profundidade = 96; ative Backprop Reverso, Checkpointing e BF16.',
        },
      },
    },
  },
  'activations-gradients-init': {
    title: 'Ativações, Gradientes e Inicialização',
    summary:
      'Veja variância e Jacobianos em 48 camadas 3D — sumindo com Sigmoide (0.25^L), explodindo com N(0,1) e estáveis com GELU/SwiGLU + He.',
    params: {
      activation: {
        label: 'Função de Ativação',
        options: { 0: 'Sigmoide (Desvanece!)', 1: 'ReLU (Neurônios mortos)', 2: 'GELU / SwiGLU (Suave)' },
      },
      initScheme: {
        label: 'Inicialização Pesos',
        options: { 0: 'Pequena N(0, 0.01)', 1: 'Grande N(0, 1.0)', 2: 'He / Kaiming √(2/n)' },
      },
      depth: { label: 'Profundidade Rede (L)' },
    },
    architecture: {
      title: 'Inicialização Preservadora de Variância e Fluxo Não Linear Suave',
      nodes: {
        init: { label: 'Init He / Kaiming', role: 'Escala W std = √(2 / fan_in)' },
        act: { label: 'GELU / SwiGLU', role: 'Não linearidade suave (0% mortos)' },
        var: { label: 'Variância Fwd ~ 1.0', role: 'Previne colapso ou explosão NaN' },
        grad: { label: 'Cadeia Jacobiana', role: 'Mantém ∏‖J_l‖ ≈ 1 em 48 camadas' },
        eval: { label: 'Rede Profunda Saudável', role: 'Gradientes limpos até a Camada 1' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Sinal profundo é um produto em L camadas: < 1 some, > 1 explode. Init He/Kaiming + GELU/SwiGLU travam o ganho perto de 1.0.',
        codeLines: [
          '# Bloco FFN moderno em LLMs: SwiGLU + Inicialização Kaiming',
          'class SwiGLU(nn.Module):',
          '    def __init__(self, d, hidden):',
          '        super().__init__(); self.w12 = nn.Linear(d, 2*hidden); self.w3 = nn.Linear(hidden, d)',
          '        nn.init.kaiming_normal_(self.w12.weight, nonlinearity="relu")',
          '    def forward(self, x): a, b = self.w12(x).chunk(2, -1); return self.w3(F.silu(a) * b)',
        ],
        challenge: {
          prompt:
            'Por que redes profundas com Sigmoide sofrem desvanecimento severo de gradientes nas camadas iniciais?',
          choices: {
            quarter: 'A derivada σ′(z) <= 0.25 em todo lugar; multiplicá-la por 24 camadas encolhe gradientes para ~0.25²⁴ ≈ 10⁻¹⁵',
            negative: 'Sigmoide gera negativos que cancelam pesos positivos',
            memory: 'Sigmoide não pode ser diferenciada em modo reverso',
          },
          successFeedback: 'Exato! Cada camada Sigmoide reduz o gradiente em pelo menos 4× sufocando a Camada 1.',
          hintFeedback: 'Escolha Sigmoide e veja Grad Norm cair para <1e-4 (VANISH!).',
        },
      },
      intermediate: {
        summary:
          'Sigmoide ou N(0, 1.0) em 32 camadas destroem o sinal antes do treino. Mude para Init He/Kaiming + ativação não saturante.',
        codeLines: [
          '# Corrigir desvanecimento/explosão com escala He/Kaiming',
          'for m in model.modules():',
          '    if isinstance(m, nn.Linear):',
          '        nn.init.kaiming_normal_(m.weight, mode="fan_in", nonlinearity="relu")',
          '        nn.init.zeros_(m.bias)',
          '# Variância direta e reversa perto de 1.0 em 32+ camadas!',
        ],
        challenge: {
          prompt:
            'Restaure o sinal: Sigmoide + Grande N(0,1) falharam em 32 camadas! Alcance Act Var ≈ 1.0 sem sumir nem explodir.',
          successFeedback: 'Sinal restaurado! He/Kaiming + ativação não saturante mantiveram variância unitária.',
          hintFeedback: 'Mantenha Profundidade >= 32; escolha ReLU ou GELU/SwiGLU e He / Kaiming √(2/n).',
        },
      },
      advanced: {
        summary:
          'Em 48 camadas, ReLU ainda deixa neurônios mortos e N(0,1) explode. Combine GELU/SwiGLU (0% mortos) + He/Kaiming.',
        codeLines: [
          '# FFN Transformer 48 camadas: SwiGLU + init calibrada',
          'def init_deep_mlp(module, depth=48):',
          '    nn.init.kaiming_normal_(module.w_in.weight, nonlinearity="relu")',
          '    # Escalar projeção residual por 1/sqrt(2*depth) em 48+ camadas',
          '    nn.init.normal_(module.w_out.weight, std=(2 * depth) ** -0.5)',
          '# Resultado: 0% neurônios mortos e gradiente ~1.0 até Camada 1!',
        ],
        challenge: {
          prompt:
            'Propagação Staff 48 Camadas: Corrija ReLU + N(0,1) para SWIGLU HEALTHY (Dead Units = 0%, Grad Norm estável)!',
          successFeedback: 'Propagação 48 camadas impecável! GELU/SwiGLU + He zeraram neurônios mortos.',
          hintFeedback: 'Mantenha Profundidade = 48; selecione GELU / SwiGLU e He / Kaiming √(2/n).',
        },
      },
    },
  },
  'norm-batch-layer-rms': {
    title: 'BatchNorm, LayerNorm e RMSNorm',
    summary:
      'Fatie um tensor 3D [B×T×D] no eixo Batch vs. Feature, veja BatchNorm falhar em micro-batches pequenos e por que Pre-LN RMSNorm move LLMs.',
    params: {
      normType: {
        label: 'Camada de Norm',
        options: { 0: 'BatchNorm (Eixo Batch)', 1: 'LayerNorm (Eixo Feature)', 2: 'RMSNorm (LLM Rápido)' },
      },
      placement: {
        label: 'Posição Residual',
        options: { 0: 'Post-LN (2017)', 1: 'Pre-LN (LLM Moderno)' },
      },
      microBatch: { label: 'Micro-Batch (B)' },
      depth: { label: 'Profundidade Modelo (L)' },
    },
    architecture: {
      title: 'Eixos de Normalização [B×T×D] e Bloco Pre-LN RMSNorm',
      nodes: {
        axis: { label: 'Fatiador [B×T×D]', role: 'Eixo Batch vs eixo Feature D por token' },
        stats: { label: 'Stats RMS / Layer', role: 'Dispensa média para ~1.38× mais rapidez' },
        place: { label: 'Residual Pre-LN', role: 'x + F(RMSNorm(x)) preserva o atalho' },
        'eval-sync': { label: 'Paridade Train/Eval', role: 'Zero deriva de médias móveis em B = 1' },
        eval: { label: 'Bloco LLM Estável', role: 'Rápido e independente do tamanho do lote' },
      },
    },
    tiers: {
      basic: {
        summary:
          'BatchNorm normaliza pelo lote (ótimo em CNN grandes); LayerNorm normaliza por token em D; RMSNorm elimina centragem de média para acelerar LLMs.',
        codeLines: [
          '# Bloco LLM moderno Pre-LN RMSNorm (Llama / Gemma / Qwen)',
          'class RMSNorm(nn.Module):',
          '    def __init__(self, d, eps=1e-6):',
          '        super().__init__(); self.w = nn.Parameter(torch.ones(d)); self.eps = eps',
          '    def forward(self, x):',
          '        return x * torch.rsqrt(x.pow(2).mean(-1, keepdim=True) + self.eps) * self.w',
        ],
        challenge: {
          prompt:
            'Por que Transformers e LLMs adotam LayerNorm ou RMSNorm em vez de BatchNorm?',
          choices: {
            token: 'Comprimentos variáveis e micro-batches minúsculos (B = 1–4) tornam estatísticas de lote ruidosas; LayerNorm/RMSNorm normalizam por token em D',
            params: 'BatchNorm tem 100× mais parâmetros treináveis que LayerNorm',
            noeval: 'LayerNorm só roda no treino e desliga na inferência',
          },
          successFeedback: 'Exato! Normalização por token em D funciona igual com B = 1 ou B = 1024.',
          hintFeedback: 'Mude para BatchNorm em Micro-Batch B = 2 e veja SMALL-B FAIL!.',
        },
      },
      intermediate: {
        summary:
          'BatchNorm + Post-LN em B = 2 e 48 camadas falham na estatística e na estabilidade profunda. Troque para Feature Norm + Pre-LN.',
        codeLines: [
          '# Bloco Transformer Pre-LN: rodovia residual limpa',
          'def forward(self, x):',
          '    x = x + self.attn(self.norm1(x))  # Pre-LN mantém skip limpo!',
          '    x = x + self.mlp(self.norm2(x))',
          '    return x',
          '# Estável mesmo com micro_batch=1 e 48+ camadas!',
        ],
        challenge: {
          prompt:
            'Corrija instabilidade de lote pequeno: BatchNorm + Post-LN falharam em B = 2 e 48L! Alcance Batch Indep = YES e STABLE.',
          successFeedback: 'Estabilidade sólida! Norm por token + Pre-LN acabaram com o ruído de lote e picos profundos.',
          hintFeedback: 'Mantenha B <= 2 e Profundidade >= 48; escolha LayerNorm ou RMSNorm e Pre-LN.',
        },
      },
      advanced: {
        summary:
          'Em 60 camadas e B = 1, Pre-LN RMSNorm entrega paridade train/eval, estabilidade total e kernels ~1.38× mais rápidos.',
        codeLines: [
          '# PyTorch 2.4+ RMSNorm fundido em LLM Pre-LN 60 camadas',
          'norm = nn.RMSNorm(d_model, eps=1e-6)  # ~1.38x mais rápido que LayerNorm!',
          'def llm_layer(x, attn, swiglu):',
          '    x = x + attn(norm(x))',
          '    return x + swiglu(norm(x))',
          '# Zero dependência de batch · Zero custo de centragem de média!',
        ],
        challenge: {
          prompt:
            'Norm Staff 60 Camadas: Em B = 1 e Profundidade = 60 alcance LLM OPTIMAL (Batch Indep = YES, Kernel Spd >= 1.3x, STABLE)!',
          successFeedback: 'Normalização LLM ótima! Pre-LN RMSNorm entregou paridade B=1, estabilidade e 1.38× rapidez.',
          hintFeedback: 'Mantenha B = 1 e Profundidade = 60; escolha RMSNorm e Pre-LN.',
        },
      },
    },
  },
  'residual-skip-highways': {
    title: 'Conexões Residuais e Rodovias Skip',
    summary:
      'Veja gradientes reversos voarem por uma rodovia identidade dourada 3D (I + ∂F/∂x) em 120 camadas enquanto pilhas simples degradam.',
    params: {
      skipMode: {
        label: 'Topologia Residual',
        options: { 0: 'Pilha Simples (Sem Skip!)', 1: 'Residual Post-LN', 2: 'Rodovia Identidade Pre-LN' },
      },
      resScaleOn: {
        label: 'Escala Ramo 1/√(2L)',
        options: { 0: 'Off (Soma sem escala)', 1: 'On (Escala GPT-2 / DeepNet)' },
      },
      depth: { label: 'Profundidade Rede (L)' },
    },
    architecture: {
      title: 'Rodovia Gradiente Identidade Pre-LN e Escala 1/√(2L)',
      nodes: {
        input: { label: 'Embedding Inicial x₀', role: 'Recebe gradiente identidade direto' },
        branch: { label: 'Ramo Escalado F(x)', role: 'Escala 1/√(2L) na projeção de saída' },
        highway: { label: 'Rodovia (+x)', role: 'Espinha de ensemble de 2^L caminhos' },
        backgrad: { label: 'Backward I + ∂F/∂x', role: 'Zero desvanecimento em 120 camadas' },
        eval: { label: 'Rede 120 Camadas', role: 'Alta acurácia e variância contida 1.08×' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Antes da ResNet, 60 camadas simples rendiam PIOR que 20! Somar y = x + F(x) cria uma rodovia identidade para sinal e gradiente.',
        codeLines: [
          '# Bloco Residual Pre-LN com escala GPT-2 1/sqrt(2*L)',
          'class ResidualBlock(nn.Module):',
          '    def __init__(self, d, n_layers):',
          '        super().__init__(); self.norm = nn.RMSNorm(d); self.ff = MLP(d)',
          '        self.ff.out_proj.weight.data *= (2 * n_layers) ** -0.5',
          '    def forward(self, x): return x + self.ff(self.norm(x))',
        ],
        challenge: {
          prompt:
            'Em y = x + F(x), qual termo da derivada reversa ∂y/∂x = I + ∂F/∂x permite ao gradiente chegar à Camada 1 de uma rede de 100 camadas?',
          choices: {
            identity: 'A matriz identidade aditiva "+ I" cria uma rodovia direta às camadas iniciais mesmo quando ∂F/∂x é minúsculo',
            dropout: 'Conexões residuais desligam backprop em F(x)',
            pooling: 'Atalhos aplicam max-pooling para dobrar a norma do gradiente',
          },
          successFeedback: 'Exato! Graças ao "+ I", o gradiente percorre 100+ camadas sem se perder.',
          hintFeedback: 'Alterne Pilha Simples e Rodovia Identidade Pre-LN e observe Layer-1 Grad.',
        },
      },
      intermediate: {
        summary:
          'Uma pilha simples de 60 camadas despenca para 54.8% Val Acc (Grad 0.0001). A rodovia skip restaura o fluxo e passa de 92%.',
        codeLines: [
          '# Substituir pilha simples frágil por blocos residuais',
          'for block in self.blocks:',
          '    # Simples: x = block(x)        -> Layer-1 Grad ~ 0.0001!',
          '    x = x + block(self.norm(x))    # Rodovia -> Grad ~ 0.96!',
          'return x',
          '# Desdobra-se num ensemble de 2^L caminhos!',
        ],
        challenge: {
          prompt:
            'Quebre a degradação: A pilha simples de 60 camadas caiu para 54.8%! Alcance Layer-1 Grad >= 0.75 e Val Acc >= 92%.',
          successFeedback: 'Degradação vencida! A rodovia residual elevou gradientes e acurácia acima de 92%.',
          hintFeedback: 'Mantenha Profundidade >= 60 e escolha Rodovia Identidade Pre-LN.',
        },
      },
      advanced: {
        summary:
          'Em 120 camadas, residuais sem escala derivam 6.4× em variância. Pre-LN + escala 1/√(2L) travam em 1.08×.',
        codeLines: [
          '# Escala residual Staff 120 camadas (DeepNet / GPT-2)',
          'scale = 1.0 / math.sqrt(2.0 * num_layers)  # 1 / sqrt(240) ≈ 0.065',
          'for block in model.blocks:',
          '    block.attn.o_proj.weight.data.mul_(scale)',
          '    block.mlp.down_proj.weight.data.mul_(scale)',
          '# Mantém variância limitada (~1.08x) em 120+ camadas!',
        ],
        challenge: {
          prompt:
            'Backbone Staff 120 Camadas: Evolua Post-LN sem escala para SUPERHIGHWAY (Layer-1 Grad >= 0.90, Drift <= 1.2x)!',
          successFeedback: 'Super-rodovia de 120 camadas ativa! Pre-LN + 1/√(2L) entregaram 0.96 grad e 1.08× deriva.',
          hintFeedback: 'Mantenha Profundidade = 120; selecione Rodovia Identidade Pre-LN e Escala 1/√(2L) ON.',
        },
      },
    },
  },
  'convolutions-receptive-fields': {
    title: 'Convoluções e Campos Receptivos',
    summary:
      'Veja uma pirâmide 3D de Campo Receptivo crescer com kernels empilhados e dilatação enquanto Depthwise Separable corta parâmetros ~8×.',
    params: {
      convType: {
        label: 'Arquitetura de Camada',
        options: { 0: 'MLP Denso (Sem partilha!)', 1: 'Conv 2D Padrão', 2: 'Conv Depthwise Separável' },
      },
      kernelSize: { label: 'Tamanho Kernel (k)' },
      numLayers: { label: 'Camadas Empilhadas (L)' },
      dilation: { label: 'Taxa Dilatação (d)' },
    },
    architecture: {
      title: 'Convolução Depthwise Separável Dilatada e Pirâmide Campo Receptivo',
      nodes: {
        kernel: { label: 'Kernel Compartilhado', role: 'Filtro espacial equivariante a translação' },
        factor: { label: 'DW k×k + PW 1×1', role: 'Separa espaço e canais (~8× menor)' },
        rf: { label: 'Pirâmide RF Dilatada', role: 'Cresce como 1 + L·(k−1)·d sem perdas' },
        pyramid: { label: 'Mapas Multiescala', role: 'Bordas → texturas → objetos inteiros' },
        eval: { label: 'Portão Visão Edge', role: 'Contexto amplo em orçamento móvel enxuto' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Convoluções garantem equivariância por compartilhamento de pesos. Empilhar 3×3 dilatados amplia o Campo Receptivo e Depthwise economiza ~8×.',
        codeLines: [
          '# Convolução Depthwise Separável Dilatada (MobileNet / ConvNeXt)',
          'dw = nn.Conv2d(256, 256, kernel_size=3, padding=2, dilation=2, groups=256)',
          'pw = nn.Conv2d(256, 256, kernel_size=1)  # mistura 1x1 de canais',
          'block = nn.Sequential(dw, nn.GELU(), pw)',
          '# RF = 1 + L*(k-1)*d cortando parâmetros ~8.6x vs 3x3 padrão!',
          'out = block(img_feat)',
        ],
        challenge: {
          prompt:
            'Por que Depthwise Separável (3×3 Depthwise + 1×1 Pointwise) reduz quase 8–9× parâmetros e MACs frente à Conv 3×3 padrão (256→256)?',
          choices: {
            factor: 'Fatora a filtragem espacial (k²·C) da mistura de canais (C_in·C_out), reduzindo k²·C² para k²·C + C²',
            drop: 'Exclui permanentemente 85% dos pixels da imagem antes do filtro',
            stride: 'Convoluções Depthwise não aceitam kernels 3×3',
          },
          successFeedback: 'Exato! Desacoplar espaço e canais economiza cerca de k² (~8.6×).',
          hintFeedback: 'Alterne Conv 2D Padrão e Depthwise Separável e veja Efficiency (8.6x).',
        },
      },
      intermediate: {
        summary:
          'Um MLP Denso em imagens gasta 58.5M parâmetros sem equivariância. Use Convoluções 2D dilatadas abaixo de 2.5M parâmetros.',
        codeLines: [
          '# Trocar MLP denso gigante por pilha Conv 3x3 compartilhada',
          'backbone = nn.Sequential(',
          '    *[nn.Conv2d(256, 256, kernel_size=3, padding=1) for _ in range(4)]',
          ')  # 2.36M params vs 58.5M MLP + equivariância espacial!',
          'feat = backbone(x)',
          '# Campo Receptivo = 9x9 (ou 17x17 com dilation=2)',
        ],
        challenge: {
          prompt:
            'Pare a explosão de parâmetros: MLP Denso queima 58.5M sem equivariância! Alcance Equivariant = YES, RF >= 17×17 e Params <= 2.5M.',
          successFeedback: 'Backbone espacial enxuto! Partilha de pesos + dilatação alcançaram amplo RF sob 2.5M.',
          hintFeedback: 'Escolha Conv 2D Padrão ou Depthwise Separável, >= 4 camadas e Dilatação >= 2.',
        },
      },
      advanced: {
        summary:
          'Visão em borda precisa de amplo contexto (RF >= 25×25) sob <= 0.5M parâmetros. Combine Depthwise Separável com dilatação d >= 3.',
        codeLines: [
          '# Backbone Edge: Depthwise Separável Dilatada (< 0.5M params)',
          'def dw_sep(c, k=3, d=3):',
          '    return nn.Sequential(nn.Conv2d(c, c, k, padding=d, dilation=d, groups=c),',
          '                         nn.Conv2d(c, c, 1), nn.GELU())',
          'net = nn.Sequential(*[dw_sep(256, k=3, d=3) for _ in range(4)])',
          '# RF = 1 + 4*(2)*3 = 25x25 com só 0.27M params (8.6x mais leve)!',
        ],
        challenge: {
          prompt:
            'Orçamento Edge Staff: Substitua a Conv 5×5 de 6.55M por EDGE OPTIMAL (RF >= 25×25, Params <= 0.5M, Efficiency >= 8x)!',
          successFeedback: 'Perfeição Edge! Depthwise Separável dilatada atingiu >= 25×25 RF abaixo de 0.5M.',
          hintFeedback: 'Escolha Depthwise Separável, Kernel k = 3, Camadas = 4–6 e Dilatação d >= 3.',
        },
      },
    },
  },
  'recurrent-ssm-sequences': {
    title: 'RNNs, LSTMs e Modelos Espaço-Estado',
    summary:
      'Contraste cadeias seriais RNN/LSTM 3D com uma árvore paralela Prefix-Scan em SSMs Seletivos (Mamba) com gating seletivo e estado O(1).',
    params: {
      seqArch: {
        label: 'Arquitetura Sequencial',
        options: { 0: 'RNN Simples (Desvanece!)', 1: 'LSTM / GRU (Serial O(T))', 2: 'SSM Seletivo / Mamba' },
      },
      selectiveGate: {
        label: 'Seletividade SSM',
        options: { 0: 'LTI Estático (S4)', 1: 'Seletivo Δ(x), B(x), C(x)' },
      },
      seqLen: { label: 'Comprimento Sequência (T)' },
    },
    architecture: {
      title: 'Modelo Espaço-Estado Seletivo (Mamba): Prefix Scan Paralelo e Estado O(1)',
      nodes: {
        seq: { label: 'Fluxo Longo Tokens', role: 'Horizonte 8K+ com pistas esparsas' },
        gate: { label: 'Seletivo Δ(x), B, C', role: 'Gravação e esquecimento por conteúdo' },
        scan: { label: 'Prefix Scan Paralelo', role: 'Árvore GPU O(log T) sobre recorrência linear' },
        infer: { label: 'Estado Fixo O(1) hₜ', role: 'Sem KV-cache crescente na decodificação' },
        eval: { label: 'Motor Longo Contexto', role: 'Treino veloz + escala linear O(T)' },
      },
    },
    tiers: {
      basic: {
        summary:
          'RNNs esquecem e treinam em série; LSTM melhora memória mas segue serial O(T). SSMs Seletivos (Mamba) treinam via scan paralelo e decodificam em O(1).',
        codeLines: [
          '# Recorrência SSM Seletiva: h_t = A_bar(x_t)*h_{t-1} + B_bar(x_t)*x_t',
          'delta = F.softplus(proj_dt(x))   # passo seletivo dependente de x!',
          'A_bar = torch.exp(delta * A)     # decaimento seletivo do estado',
          'B_bar = delta * proj_B(x)        # escrita seletiva em h',
          'h = parallel_associative_scan(A_bar, B_bar * x)  # Scan GPU O(log T)!',
          'y = (h * proj_C(x)).sum(-1)      # Memória O(1) na decodificação!',
        ],
        challenge: {
          prompt:
            'Qual avanço permite que SSMs Seletivos (Mamba) treinem em paralelo em 4.096 tokens e decodifiquem com memória constante O(1)?',
          choices: {
            assoc: 'Como hₜ = Āₜhₜ₋₁ + B̄ₜxₜ é linear em hₜ₋₁, ela é associativa: permite prefix-scan paralelo O(log T) no treino e passo O(1) na inferência',
            drop_h: 'SSMs apagam o estado oculto durante o treinamento',
            kv: 'SSMs guardam uma matriz de atenção O(T²) na inferência',
          },
          successFeedback: 'Exato! Recorrência linear associativa une treino GPU paralelo e inferência O(1).',
          hintFeedback: 'Troque LSTM por SSM Seletivo / Mamba e veja Train Scan saltar para PARALLEL.',
        },
      },
      intermediate: {
        summary:
          'Em 2.048 tokens, uma RNN cai para ~8% de recall e trava em série. Um SSM Seletivo libera paralelismo e > 90% de recall.',
        codeLines: [
          '# Trocar RNN serial por SSM Seletivo otimizado para GPU',
          'from mamba_ssm import Mamba',
          'layer = Mamba(d_model=512, d_state=16, d_conv=4, expand=2).cuda()',
          'y = layer(x_2048)  # Scan paralelo fundido + estado O(1)!',
          '# Elimina o gargalo serial O(T) de BPTT por completo',
          'assert y.shape == x_2048.shape',
        ],
        challenge: {
          prompt:
            'Quebre o muro BPTT serial: RNN falhou em T = 2048! Alcance Train Scan = PARALLEL e Long Recall >= 90%.',
          successFeedback: 'Scan paralelo liberado! SSM Seletivo atingiu 94% de recall de longo prazo.',
          hintFeedback: 'Mantenha Comprimento >= 2048; escolha SSM Seletivo / Mamba com Seletividade ON.',
        },
      },
      advanced: {
        summary:
          'Em 8.192 tokens, SSMs estáticos (S4) não filtram ruído e LSTM trava em série. Una SSM Seletivo + Δ(x), B(x), C(x).',
        codeLines: [
          '# Streaming 8K Staff: Mamba Seletivo + Atenção Híbrida',
          'for step_block in hybrid_mamba_transformer_stack:',
          '    # Razão 6:1 de camadas Mamba (estado O(1)) para Atenção!',
          '    x = step_block(x)  # Scan paralelo 8K + 94% recall associativo',
          '# Reduz VRAM de KV-cache ~6x em contextos longos!',
          'print("Decodificação 8K: estado O(1) por camada Mamba")',
        ],
        challenge: {
          prompt:
            'Benchmark 8K Staff: Em T = 8192 alcance MAMBA OPTIMAL (PARALLEL >= 40x, Long Recall >= 92%)!',
          successFeedback: 'Motor 8K Mamba ótimo! Scan paralelo + gating seletivo deram 48× velocidade e 94% recall.',
          hintFeedback: 'Mantenha Comprimento = 8192; escolha SSM Seletivo / Mamba E Seletivo Δ(x), B(x), C(x).',
        },
      },
    },
  },
};
