export default {
  'mapreduce-combiner-mechanics': {
    title: 'Mecânica de MapReduce & Combiner',
    summary:
      'Acompanhe splits paralelos de Map, funis Combiner locais e redes bipartitas de shuffle em 3D — e capture o erro clássico de AVG não associativo.',
    params: {
      combinerOn: {
        label: 'Combiner local',
        options: { 0: 'Desligado (Shuffle bruto)', 1: 'Ligado (Pré-agregação Map)' },
      },
      aggOp: {
        label: 'Álgebra de agregação',
        options: { 0: 'SUM / COUNT (Monoide seguro)', 1: 'AVG bruto (Inseguro!)' },
      },
      numMappers: { label: 'Mappers paralelos' },
      numReducers: { label: 'Reducers paralelos' },
      uniqueKeys: { label: 'Chaves distintas' },
    },
    architecture: {
      title: 'Arquitetura MapReduce de Splits, Combiner & Shuffle',
      nodes: {
        mappers: { label: 'Workers Map', role: 'Emissão paralela chave-valor' },
        combiner: { label: 'Combiner no Map', role: 'Pré-agregação local associativa' },
        partitioner: { label: 'Particionador Hash', role: 'Roteamento determinístico hash(key) % R' },
        shuffle: { label: 'Malha Shuffle Bipartita', role: 'Ordenação e transferência em rede' },
        reducers: { label: 'Workers Reduce', role: 'Fusão final e saída distribuída' },
      },
    },
    tiers: {
      basic: {
        summary:
          'O MapReduce divide dados entre Mappers paralelos, envia chaves iguais ao mesmo Reducer via hash(key) % R e usa Combiners locais para economizar rede.',
        codeLines: [
          '# Map + Combiner associativo (soma por região)',
          'def mapper(split):',
          '    for row in split: yield (row.region, row.amount)',
          'def combiner(key, values):  # roda localmente no nó mapper',
          '    yield (key, sum(values))',
          'def reducer(key, partial_sums): return (key, sum(partial_sums))',
        ],
        challenge: {
          prompt:
            'Quando um Combiner no lado Map produz a maior redução de bytes de shuffle na rede?',
          choices: {
            lowcard: 'Quando muitos registros por mapper compartilham as mesmas chaves de baixa cardinalidade (ex.: 8 regiões em 4.800 linhas)',
            unique: 'Quando cada linha de entrada possui um UUID globalmente único',
            sort: 'Somente quando o número de reducers é igual a 1',
          },
          successFeedback: 'Exato! Alta repetição de chaves colapsa milhares de linhas localmente antes de tocar a rede.',
          hintFeedback: 'Compare Net Saved % com 8 vs 32 chaves distintas com Combiner ligado.',
        },
      },
      intermediate: {
        summary:
          'Sem Combiner, cada par emitido cruza a rede do cluster. A pré-agregação local compacta gigabytes brutos em parciais leves.',
        codeLines: [
          '# reduceByKey no PySpark injeta Combiner local automaticamente',
          'rdd = sc.parallelize(events, numSlices=5)',
          '# RUIM: rdd.groupByKey().mapValues(sum)   # trafega TODAS as linhas',
          '# BOM:  rdd.reduceByKey(lambda a, b: a + b) # pré-agrega no Map',
          'totals = rdd.reduceByKey(lambda a, b: a + b, numPartitions=3)',
          'print(totals.collect())',
        ],
        challenge: {
          prompt:
            'Elimine o gargalo de rede: shuffle bruto envia 375 KB em 5 mappers. Atinga >= 95% Net Saved e Total ms < 130 ms com resultado EXACT.',
          successFeedback: 'Gargalo resolvido! O Combiner economiza 99% do tráfego e derruba o tempo abaixo de 130 ms.',
          hintFeedback: 'Ative Combiner local com SUM / COUNT e >= 5 Mappers.',
        },
      },
      advanced: {
        summary:
          'Um Combiner só é válido para monoides comutativos e associativos. AVG() bruto corrompe médias ponderadas — combine tuplas (sum, count).',
        codeLines: [
          '# AVG distribuído SEGURO: combinar tuplas monoide (sum, count)',
          'def seq_op(acc, val): return (acc[0] + val, acc[1] + 1)',
          'def comb_op(a, b):    return (a[0] + b[0], a[1] + b[1])',
          'sums_counts = rdd.aggregateByKey((0.0, 0), seq_op, comb_op)',
          'exact_avg = sums_counts.mapValues(lambda sc: sc[0] / sc[1])',
          '# Média ponderada exata com 99% menos shuffle!',
        ],
        challenge: {
          prompt:
            'Correção Staff: AVG bruto está CORROMPENDO a saída em 6 Mappers e 4 Reducers! Mude para monoide seguro (EXACT e >= 98% Net Saved).',
          successFeedback: 'Correção algébrica! O monoide (sum, count) garante 99% de economia sem erro matemático.',
          hintFeedback: 'Escolha SUM / COUNT (Monoide seguro) com Combiner ligado, 6 Mappers e 4 Reducers.',
        },
      },
    },
  },
  'spark-logical-physical-dags': {
    title: 'DAGs Lógicos → Físicos no Spark',
    summary:
      'Veja o Catalyst aplicar pushdown, fundir operadores na cápsula 3D Whole-Stage CodeGen, cortar stages e recuperar partições via linhagem.',
    params: {
      predicatePushdown: {
        label: 'Pushdown Catalyst',
        options: { 0: 'Desligado (Filtro tardio)', 1: 'Ligado (Pushdown + Poda)' },
      },
      wholeStageCodegen: {
        label: 'Motor de execução',
        options: { 0: 'Iterador Volcano (Sem fusão)', 1: 'Whole-Stage CodeGen (JIT)' },
      },
      wideOps: { label: 'Exchanges largos' },
      executorLoss: {
        label: 'Teste de falha',
        options: { 0: 'Cluster saudável', 1: 'Simular perda de Executor' },
      },
      inputGb: { label: 'Tamanho dataset (GB)' },
    },
    architecture: {
      title: 'Otimizador Spark Catalyst & Motor DAG Tungsten',
      nodes: {
        'catalyst-parse': { label: 'Analisador Lógico', role: 'Resolve colunas AST no Catálogo' },
        'catalyst-opt': { label: 'Otimizador Catalyst', role: 'Pushdown de predicados e poda' },
        'dag-sched': { label: 'DAGScheduler', role: 'Divide ShuffleStages nos Exchanges' },
        codegen: { label: 'Whole-Stage CodeGen', role: 'Funde operadores em 1 loop JIT' },
        executors: { label: 'TaskSet & Linhagem', role: 'Execução + replay determinístico' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Transformações Spark são lazy: constroem um DAG lógico até que uma Action dispare o Catalyst e a execução física por stages.',
        codeLines: [
          '# Transformações lazy constroem o DAG; .explain() inspeciona',
          'df = (spark.read.parquet("s3://lake/events")',
          '      .filter("country = \'US\' AND amount > 0")',
          '      .select("user_id", "amount")',
          '      .groupBy("user_id").sum("amount"))',
          'df.explain(mode="formatted")  # Plano lógico -> físico',
        ],
        challenge: {
          prompt:
            'Por que o Spark avalia transformações de DataFrame de forma lazy em vez de executar .filter() e .select() imediatamente?',
          choices: {
            holistic: 'Permite ao Catalyst ver toda a árvore para empurrar filtros ao Parquet, podar colunas e fundir loops antes de ler 1 byte',
            memory: 'Python não executa funções até chamar collect()',
            shuffle: 'Avaliação lazy impede qualquer shuffle',
          },
          successFeedback: 'Exato! A visão global reduz 100 GB para 22 GB dentro de um único loop compilado.',
          hintFeedback: 'Alterne Pushdown Catalyst e Whole-Stage CodeGen e compare Scan GB e Runtime.',
        },
      },
      intermediate: {
        summary:
          'Whole-Stage CodeGen substitui milhões de chamadas virtuais Volcano por um loop compilado mantendo dados nos registradores da CPU.',
        codeLines: [
          '# Inspecione marcadores *(1) / *(2) de Whole-Stage CodeGen',
          '# == Physical Plan ==',
          '# *(2) HashAggregate(keys=[user_id], functions=[sum(amount)])',
          '# +- Exchange hashpartitioning(user_id, 200)   # <-- Fronteira Stage',
          '#    +- *(1) HashAggregate(partial_sum)        # Fundido',
          '#       +- *(1) FileScan parquet [user_id, amount] PushedFilters: [US]',
        ],
        challenge: {
          prompt:
            'Acelere o plano: Volcano + filtro tardio em 100 GB leva 87s! Ative Pushdown + CodeGen para Runtime < 22s.',
          successFeedback: 'Plano turbo! Pushdown cortou I/O para 22 GB e CodeGen fundiu 4 operadores.',
          hintFeedback: 'Ative Pushdown Catalyst e Whole-Stage CodeGen (JIT).',
        },
      },
      advanced: {
        summary:
          'Com linhagem imutável, perder um executor no meio do job não reinicia tudo — o Spark recomputa apenas a partição perdida.',
        codeLines: [
          '# Execução tolerante a falhas com mínimo de shuffle stages',
          'spark.conf.set("spark.sql.codegen.wholeStage", "true")',
          'spark.conf.set("spark.sql.parquet.filterPushdown", "true")',
          '# Remover Exchanges redundantes reduz stages de 3 -> 2',
          'clean = df.filter("ts >= \'2026-01-01\'").groupBy("region").sum("amt")',
          'clean.write.mode("overwrite").parquet("s3://lake/gold_region")',
        ],
        challenge: {
          prompt:
            'Resiliência Staff: Mesmo COM perda de Executor em 120 GB, otimize o DAG (1 Exchange, Pushdown, CodeGen) para Runtime <= 20s.',
          successFeedback: 'Rápido e resiliente! Mesmo com queda no meio da stage, o tempo total fica sob 20s.',
          hintFeedback: 'Mantenha perda de Executor e >= 120 GB, ajuste Exchanges = 1 e ative Pushdown + CodeGen.',
        },
      },
    },
  },
  'narrow-vs-wide-shuffles': {
    title: 'Stages Narrow vs. Wide Shuffle',
    summary:
      'Contraste pipelines Narrow 1:1 com malhas Wide todos-para-todos em 3D, coalesce() vs repartition() e o ponto ótimo de 128 MB.',
    params: {
      opMode: {
        label: 'Transformação',
        options: { 0: 'Narrow (filter / coalesce)', 1: 'Wide (groupBy / join)', 2: 'Wide (repartition total)' },
      },
      inputPartitions: { label: 'Partições entrada' },
      shufflePartitions: { label: 'Partições alvo' },
      dataGb: { label: 'Volume dados (GB)' },
    },
    architecture: {
      title: 'Topologia Pipeline Narrow vs. Shuffle Wide',
      nodes: {
        'input-parts': { label: 'Partições entrada', role: 'Splits paralelos de origem' },
        'dep-graph': { label: 'Classificador dep.', role: '1:1 Narrow vs M:N Wide' },
        'shuffle-mesh': { label: 'Shuffle Exchange', role: 'Spill em disco e fetch TCP' },
        'output-parts': { label: 'Partições alvo', role: 'Tarefas balanceadas 128–256 MB' },
        sink: { label: 'Saída Stage', role: 'Próxima stage ou escrita Parquet' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Transformações Narrow (map, filter, coalesce) rodam localmente com zero rede; Wide (groupBy, join, repartition) exigem shuffle completo.',
        codeLines: [
          '# Narrow fica na Stage 1; groupBy dispara um Shuffle Wide',
          'narrow = df.filter("status == \'OK\'").withColumn("net", df.amt * 0.9)',
          '# Reduzir 16 -> 8 partições SEM shuffle: use coalesce(8)',
          'shrunk = narrow.coalesce(8)            # Narrow (0 GB shuffle)',
          'wide   = shrunk.groupBy("region").sum("net")  # Wide Exchange',
          'wide.write.parquet("s3://lake/out")',
        ],
        challenge: {
          prompt:
            'Por que coalesce(8) é drasticamente mais rápido que repartition(8) ao reduzir de 16 para 8 partições?',
          choices: {
            noshuffle: 'coalesce() une partições locais via dependência Narrow (0 GB shuffle), enquanto repartition() executa um shuffle Wide completo',
            compress: 'coalesce() desativa compressão Parquet',
            driver: 'repartition() copia todo o dataset pelo Driver',
          },
          successFeedback: 'Certo! Use coalesce() para diminuir partições e repartition() apenas para aumentar ou redistribuir skew.',
          hintFeedback: 'Alterne Narrow vs Wide (repartition total) e veja Shuffle GB.',
        },
      },
      intermediate: {
        summary:
          'Chamadas desnecessárias a repartition() inflam faturas cloud ao mover terabytes pela rede quando um coalesce() bastava.',
        codeLines: [
          '# Substituir repartition() caro ao reduzir partições',
          '# ANTES:  df.repartition(8).write.parquet(path)  # 8 GB shuffle!',
          '# DEPOIS: df.coalesce(8).write.parquet(path)     # 0 GB shuffle!',
          'spark.conf.set("spark.sql.shuffle.partitions", "32")',
          'df.coalesce(8).write.mode("overwrite").parquet("s3://lake/clean")',
          '# Reduz stages 2 -> 1 e zera I/O de rede',
        ],
        challenge: {
          prompt:
            'Estanque a conta cloud: repartition(8) trafega 8 GB em 128 arestas! Zere Shuffle GB e leve Stages para 1 com Volume >= 8 GB.',
          successFeedback: 'Zero shuffle! Narrow coalesce() elimina 8 GB de rede numa única stage.',
          hintFeedback: 'Escolha Narrow (filter / coalesce) com Volume >= 8 GB.',
        },
      },
      advanced: {
        summary:
          'O padrão 200 de Spark cria tarefas minúsculas demais para 4 GB e grandes demais para 1 TB. Mire 128–256 MB por partição.',
        codeLines: [
          '# Ajustar partições de shuffle ao ponto ótimo 128–256 MB',
          'shuffle_gb = 4',
          'target_parts = max(4, int((shuffle_gb * 1024) / 160))  # ~24–32',
          'spark.conf.set("spark.sql.shuffle.partitions", str(target_parts))',
          'agg = df.groupBy("customer_id").sum("amount")',
          '# Evita 64+ micro-tarefas ou partições gigantes com spill',
        ],
        challenge: {
          prompt:
            'Tuning Staff: Em Wide groupBy de 4 GB, 64 partições geram tarefas TOO TINY! Atinga OPTIMAL (128–256 MB) e Runtime < 6.0s.',
          successFeedback: 'Ponto ótimo cravado! 16–32 partições geram tarefas equilibradas de 128–256 MB.',
          hintFeedback: 'Mantenha Wide (groupBy / join) e 4 GB; ajuste Partições alvo para 16, 24 ou 32.',
        },
      },
    },
  },
  'data-skew-salting': {
    title: 'Data Skew & Estratégias de Salting',
    summary:
      'Veja uma chave quente erguer um pico straggler em 8 trilhas 3D e pulverize a latência de cauda com Salting ou AQE Skew Split.',
    params: {
      skewPct: { label: '% Chave quente' },
      saltFactor: { label: 'Buckets Salt' },
      aqeSkewSplit: {
        label: 'AQE Skew Split',
        options: { 0: 'Desligado', 1: 'Ligado (Auto-Split)' },
      },
      totalRowsM: { label: 'Linhas totais (M)' },
    },
    architecture: {
      title: 'Detecção de Skew, Salting Composto & AQE Split',
      nodes: {
        sampler: { label: 'Perfilador Skew', role: 'Detecta chaves baleia / NULL' },
        salter: { label: 'Salt / Divisor AQE', role: 'Anexa rand(0..K-1) ou subdivide' },
        executors: { label: 'Pool 8 Trilhas', role: 'Execução paralela equilibrada' },
        desalt: { label: 'De-Salter Stage 2', role: 'Remove salt e soma totais' },
        output: { label: 'Saída Balanceada', role: 'Elimina travamentos em 99%' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Uma stage só termina quando sua tarefa mais lenta acaba. Se 75% das linhas têm a mesma chave quente, 1 executor trava enquanto 7 ficam ociosos.',
        codeLines: [
          '# Clássico travamento em 99% por chave quente NULL/bot',
          'from pyspark.sql import functions as F',
          '# Passo 1: adicionar salt (0..7) para soma parcial paralela',
          'salted = (df.withColumn("salt", (F.rand() * 8).cast("int"))',
          '            .groupBy("user_id", "salt").agg(F.sum("amt").alias("p_sum")))',
          'final  = salted.groupBy("user_id").agg(F.sum("p_sum").alias("total"))',
        ],
        challenge: {
          prompt:
            'Por que um job Spark travado em "199 / 200 tarefas" quase nunca acelera ao adicionar mais executors ao cluster?',
          choices: {
            single: 'Todas as linhas da chave quente caem em UMA partição em UMA tarefa; nós extras ficam ociosos até aplicar salting ou split',
            driver: 'Adicionar executors desativa o Catalyst',
            network: 'O Spark só usa 1 executor nos últimos 10% do job',
          },
          successFeedback: 'Certo! Mais hardware em skew só compra CPU ociosa — divida a partição quente.',
          hintFeedback: 'Observe Cluster Idle % e Task #0 com 75% de chave quente e Salt = 1.',
        },
      },
      intermediate: {
        summary:
          'Salting composto espalha a chave quente por K buckets na Stage 1 e consolida os K parciais numa Stage 2 minúscula.',
        codeLines: [
          '# Salted Join: saltear fatos (0..7) E explodir dimensão 8x',
          'salted_fact = fact.withColumn("salt", F.floor(F.rand() * 8))',
          'exploded_dim = dim.withColumn("salt", F.explode(F.sequence(F.lit(0), F.lit(7))))',
          'joined = salted_fact.join(exploded_dim, on=["key", "salt"])',
          '# Cada partição quente encolhe 8x sem OOM nem straggler',
          'joined.drop("salt").write.parquet("s3://lake/joined")',
        ],
        challenge: {
          prompt:
            'Esmague o straggler: 80% chave quente gerou > 32x Skew e 85% Idle! Com Salt Buckets (AQE OFF) atinja BALANCED (Skew <= 1.2x, <= 12s).',
          successFeedback: 'Straggler destruído! 8 buckets derrubam a stage de ~48s para ~9s.',
          hintFeedback: 'Mantenha Chave quente >= 80% e AQE OFF; suba Buckets Salt para 8.',
        },
      },
      advanced: {
        summary:
          'O Spark 3+ AQE lê estatísticas reais do shuffle em runtime e fatia partições desbalanceadas automaticamente sem salting manual.',
        codeLines: [
          '# Habilitar fatiamento automático de skew no Spark 3+ AQE',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.skewedPartitionFactor", "5")',
          'spark.conf.set("spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes", "256MB")',
          '# Divide partições baleia em runtime sem reescrever SQL',
        ],
        challenge: {
          prompt:
            'Mitigação Staff: Com 85% chave quente e 60M linhas, alcance BALANCED (Skew <= 1.2x, Idle <= 5%) e Stage Sec <= 15s.',
          successFeedback: 'Cluster de 8 trilhas equilibrado! 0% ociosidade mesmo sob 85% de skew.',
          hintFeedback: 'Ajuste Buckets Salt = 8 (e/ou AQE Skew Split) com Chave >= 85% e Linhas >= 60M.',
        },
      },
    },
  },
  'broadcast-vs-sort-merge': {
    title: 'Broadcast vs. Sort-Merge Joins',
    summary:
      'Veja o Driver Beacon 3D distribuir tabelas hash sem shuffle de fatos (BHJ), identifique limites de OOM e compare com Sort-Merge Join.',
    params: {
      joinStrategy: {
        label: 'Estratégia Join',
        options: { 0: 'Broadcast Hash (BHJ)', 1: 'Sort-Merge Join (SMJ)' },
      },
      smallTableMb: { label: 'Tabela pequena (MB)' },
      largeTableGb: { label: 'Fatos grandes (GB)' },
      numExecutors: { label: 'Executors' },
      driverMemMb: { label: 'RAM Driver (MB)' },
    },
    architecture: {
      title: 'Arquitetura Distribuída Broadcast Hash vs. Sort-Merge',
      nodes: {
        planner: { label: 'Planejador Join', role: 'Compara tamanho vs limite broadcast' },
        driver: { label: 'Broadcast Driver', role: 'Coleta e distribui hash map' },
        shuffle: { label: 'Shuffle Completo', role: 'Particiona ambas as tabelas (SMJ)' },
        executors: { label: 'Pool Executors', role: 'Probe local OU sort-merge externo' },
        output: { label: 'Fluxo Unido', role: 'BHJ sem shuffle ou SMJ petabyte' },
      },
    },
    tiers: {
      basic: {
        summary:
          'Broadcast Hash Join envia uma dimensão pequena (< 10–100 MB) a cada executor para que a grande tabela fato nunca faça shuffle na rede.',
        codeLines: [
          '# Hint broadcast evita trafegar 120 GB de fatos pela rede',
          'from pyspark.sql import functions as F',
          'joined = fact_events.join(',
          '    F.broadcast(dim_products),  # 25 MB enviados aos executors',
          '    on="product_sk", how="inner"',
          ')  # 0 GB de shuffle na tabela fato!',
        ],
        challenge: {
          prompt:
            'Ao unir 80 GB de fatos com 25 MB de dimensão, por que Broadcast Hash Join é ~4× mais rápido que Sort-Merge Join?',
          choices: {
            noshuffle: 'BHJ evita completamente o shuffle e ordenação dos 80 GB; cada executor consulta uma cópia local em RAM dos 25 MB',
            skip: 'BHJ pula a leitura da tabela fato de 80 GB',
            gpu: 'BHJ roda exclusivamente em GPUs',
          },
          successFeedback: 'Exato! Eliminar um shuffle + sort de 80 GB é a maior otimização de join distribuído.',
          hintFeedback: 'Compare Net Transfer e Runtime entre BHJ e SMJ em 25 MB.',
        },
      },
      intermediate: {
        summary:
          'Sem estatísticas frescas, o Spark cai em Sort-Merge Join mesmo com 30 MB, embaralhando 120 GB sem necessidade.',
        codeLines: [
          '# Elevar autoBroadcastJoinThreshold ou aplicar F.broadcast()',
          'spark.conf.set("spark.sql.autoBroadcastJoinThreshold", 64 * 1024 * 1024)',
          'result = (fact_sales.join(F.broadcast(dim_store), "store_sk")',
          '          .groupBy("region").sum("net_revenue"))',
          '# Transferência cai de 120 GB -> 0.23 GB!',
          'result.show()',
        ],
        challenge: {
          prompt:
            'Corte o shuffle inútil: 30 MB disparou SMJ de 120 GB (~79s)! Reduza Net Transfer < 1 GB e Runtime < 22s sem OOM.',
          successFeedback: '120 GB de shuffle eliminados! BHJ conclui em ~19.8s com apenas 0.23 GB.',
          hintFeedback: 'Troque para Broadcast Hash (BHJ) com Fatos >= 120 GB e Tabela pequena = 30 MB.',
        },
      },
      advanced: {
        summary:
          'Forçar F.broadcast() em 260 MB (~650 MB em heap JVM) derruba um Driver de 512 MB com OOM. Use SMJ ou escale a RAM do Driver.',
        codeLines: [
          '# Proteger contra Driver OOM em broadcast forçado',
          '# 260 MB Parquet * ~2.5x JVM HashMap = ~650 MB no Driver',
          '# Opção A: remover hint -> Sort-Merge Join escalável (SMJ)',
          'safe_join = fact_100gb.join(large_dim_260mb, on="customer_sk")',
          '# Opção B: escalar RAM do Driver >= 1024 MB',
          'safe_join.write.mode("overwrite").parquet("s3://lake/joined")',
        ],
        challenge: {
          prompt:
            'Incidente Staff: BHJ forçado em 260 MB derrubou o Driver de 512 MB! Atinga SAFE e Optimal = YES com >= 260 MB e >= 100 GB.',
          successFeedback: 'Incidente resolvido! SMJ ou Driver de 1024 MB restabelece operação segura e ótima.',
          hintFeedback: 'Mude para Sort-Merge Join (SMJ) OU eleve RAM Driver para 1024 MB.',
        },
      },
    },
  },
  'spill-memory-aqe': {
    title: 'Spill em Disco, Memória Unificada & AQE',
    summary:
      'Explore o Tanque de Memória Unificada 3D, observe transbordos em NVMe e ative o AQE para agrupar partições e alternar joins em runtime.',
    params: {
      executorHeapGb: { label: 'Heap Executor (GB)' },
      storageCachePct: { label: '% Cache fixo' },
      shuffleDataGb: { label: 'Volume Shuffle (GB)' },
      aqeCoalesce: {
        label: 'AQE Coalesce',
        options: { 0: 'Desligado (200 fixas)', 1: 'Ligado (Em runtime)' },
      },
      aqeDynamicBroadcast: {
        label: 'AQE Dynamic BHJ',
        options: { 0: 'Plano SMJ estático', 1: 'Runtime SMJ → BHJ' },
      },
    },
    architecture: {
      title: 'Memória Unificada, Spill Externo & Loop AQE',
      nodes: {
        'unified-mem': { label: 'Pool Memória Unificada', role: 'Fronteira dinâmica Execução ↔ Cache' },
        'exec-engine': { label: 'UnsafeExternalSorter', role: 'Buffers de sort/agg em RAM' },
        'spill-disk': { label: 'Disco Spill NVMe', role: 'Sort externo ao transbordar' },
        'aqe-ctrl': { label: 'Planejador AQE', role: 'Coalesce e troca SMJ → BHJ' },
        output: { label: 'Saída Balanceada', role: 'Zero spill e baixo GC' },
      },
    },
    tiers: {
      basic: {
        summary:
          'O Spark divide um Pool Unificado entre Execução (shuffles/sorts) e Storage (.cache()). Ao transbordar, grava blocos ordenados em disco.',
        codeLines: [
          '# Libere caches desnecessários para dar RAM cheia à Execução',
          'spark.conf.set("spark.memory.fraction", "0.6")',
          'df_cached.cache()                 # consome memória Storage',
          'result = df_cached.groupBy("k").sum("v")',
          'df_cached.unpersist()             # devolve RAM para Execução',
          '# Evita spills evitáveis no UnsafeExternalSorter',
        ],
        challenge: {
          prompt:
            'Por que exagerar em .cache() em DataFrames intermediários pode deixar um join Spark MAIS LENTO?',
          choices: {
            starve: 'Cache fixo reduz a memória de Execução no Pool Unificado, forçando spills em disco e pausas de GC',
            disk: '.cache() desabilita leitura colunar Parquet',
            single: '.cache() prende stages futuras em 1 thread',
          },
          successFeedback: 'Certo! Faça cache apenas de DataFrames reutilizados e chame .unpersist() logo depois.',
          hintFeedback: 'Suba % Cache fixo de 10% para 70% e veja Disk Spill disparar.',
        },
      },
      intermediate: {
        summary:
          'Adaptive Query Execution (AQE) reotimiza planos entre stages com bytes reais, agrupando 200 tarefas pequenas e trocando SMJ para BHJ.',
        codeLines: [
          '# Ativar Spark 3+ Adaptive Query Execution (AQE) completo',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.advisoryPartitionSizeInBytes", "160MB")',
          'spark.conf.set("spark.sql.adaptive.autoBroadcastJoinThreshold", "64MB")',
          '# Elimina chute manual de partições e spills',
        ],
        challenge: {
          prompt:
            'Pare o Spill: 60% cache + SMJ estático em 12 GB derramam 8.9 GB! Atinga Disk Spill = 0 GB e OPTIMAL (Shuffle >= 16 GB, Heap <= 16 GB).',
          successFeedback: 'Stage OPTIMAL sem spill! Liberar cache e ativar AQE zeraram 8.9 GB no NVMe.',
          hintFeedback: 'Reduza % Cache fixo para 10–20% e ative AQE Coalesce + AQE Dynamic BHJ.',
        },
      },
      advanced: {
        summary:
          'Em shuffles de 24+ GB, balancear Heap, unpersist() e AQE Dynamic Broadcast evita minutos de spill externo mantendo custo enxuto.',
        codeLines: [
          '# Tuning de produção memória + AQE para shuffles 24 GB+',
          'spark.conf.set("spark.executor.memory", "20g")',
          'spark.conf.set("spark.sql.adaptive.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")',
          'spark.conf.set("spark.sql.adaptive.localShuffleReader.enabled", "true")',
          '# 0 GB spill + partições agrupadas + runtime < 10s',
        ],
        challenge: {
          prompt:
            'Tuning Staff: Com Shuffle >= 24 GB e Heap <= 20 GB, alcance 0 GB Disk Spill, OPTIMAL e Runtime <= 8.0s.',
          successFeedback: 'Tuning Staff impecável! 0 GB spill e ~6.7s num heap enxuto de 20 GB.',
          hintFeedback: 'Configure Heap = 20 GB, Cache = 10% e ative AQE Coalesce + AQE Dynamic BHJ com Shuffle >= 24 GB.',
        },
      },
    },
  },
};
