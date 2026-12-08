---
title: "Nabuco: O que aprendi construindo um modelo de linguagem neural em português do zero"
description: "Relato honesto sobre criar, treinar e depurar um LLM nativo em língua portuguesa rodando em C11 num notebook de 2013 — os erros reais de dados, método e escala que transformaram um experimento didático num fluxo sólido de engenharia."
date: '2026-12-06'
categories:
   - Desenvolvimento
   - Tecnologia
   - IA
published: false
---

Sempre tive uma inquietação em como lidamos com inteligência artificial. Usamos modelos de fronteira como caixas-pretas distantes, como se jamais pudessem ser conhecidos internamente e, embora realmente não se possa conhecer a quantidade colossal de combinações e pesos internos, é possivel conhecer a natureza e funcionamento interno dessa adimirável tecnologia! Então, nesse final de semana resolvi dar um fim a minha ignorância técnica e me aprofundar no assunto.

> [!NOTE]
> Os pronomes em primeira pessoa neste texto ('eu', 'nós') designam um sujeito simbiótico composto por mim e pela IA (Gemini 4 Neon), refletindo a integração entre a minha diretriz e a sua execução.

Foi dessa vontade de aprender na prática — mas com o objetivo real de construir algo útil para leitura e pesquisa acadêmica — que nasceu o **Projeto Nabuco**, batizado em homenagem a Joaquim Nabuco. A meta era ambiciosa e deliberadamente restrita: treinar um modelo de linguagem **100% nativo em língua portuguesa**, do zero, e executá-lo localmente num motor escrito em **C11 puro**, rodando em um notebook velho com **Intel Core i5-3230M** (2 núcleos físicos, 4 threads, memória DDR3).

Ao longo do tempo, o projeto se revelou uma verdadeira escola de aprendizado prático. Quase todas as lições valiosas não vieram do que funcionou de primeira, mas dos erros reais que precisei diagnosticar no meio do caminho.

## 1. O primeiro choque: ortografia perfeita, frases sem sentido

Na primeira versão, treinei um modelo pequeno de **34 milhões de parâmetros** com tokenizador Byte-Level BPE próprio (`16.384` tokens pensados para o português) sobre `60 milhões` de tokens do meu acervo local (denominado `corpus.sqlite`, reunindo livros, artigos de filosofia e teologia, além de um dicionário de 128 mil verbetes).

O resultado foi curioso: o modelo acertava acentos, pontuação e até formatação Markdown, mas não conseguia sustentar uma frase coerente além de seis ou sete palavras.

A explicação estava na matemática básica das **leis de escala de Chinchilla**[^1]: um modelo precisa de pelo menos ~20 tokens únicos de treino por parâmetro para convergir de verdade. Com `120M` tokens vistos (apenas duas voltas sobre os mesmos `60M` tokens), a rede estava gravemente subtreinada.

Quando expandi o pré-treino misturando prosa humana rigorosamente filtrada do dataset **`Polygl0t/gigaverbo-v2` (`edu_high`)** com o meu corpus local — totalizando ~`820M` tokens — a mudança foi imediata. A perplexidade no conjunto de validação caiu mais de duas vezes (de `81` para `31`), e o modelo passou a escrever períodos gramaticalmente corretos e coesos.

## 2. O bug de ORC

Ao testar o modelo de `32M` interativamente, porém, surgiu um comportamento estranho. De vez em quando, ele soltava espaços inexplicáveis logo depois da letra `m`:

> *"Eu **m e** pareceu **com o** se não fosse **um a** coisa... ao fim de **m inha** vida... no **tem po** todo."*

Minha primeira suspeita foi um bug no motor de inferência em C ou no decodificador BPE. Mas logo descobri que o defeito vinha da extração de PDFs antigos dentro do próprio corpus usado na função RAG opcional (`Provavelm ente`, `fam iliar`, `m edo`, `cham ei`). O modelo não estava quebrado — estava sendo fiel demais ao ruído que recebeu.

A correção exigiu construir um reparador usando o dicionário do sistema operacional (`hunspell-pt-br`), testado para nunca fundir palavras independentes como *"um ano"* ou *"em par"*. Foram **219.169 correções em 135 livros**. Quando re-treinei a etapa final de ajuste de domínio, o espaço fantasma desapareceu por completo.

> [!NOTE]
> Em modelos pequenos, a curadoria de dados vale mais do que qualquer truque de arquitetura.

## 3. Pré-treino não é Ajuste Fino

A segunda grande descoberta veio na fase de **Ajuste Fino Supervisionado** (*SFT*, sigla em inglês), quando tentamos transformar o completador de texto em um assistente capaz de responder perguntas com RAG (consultando o `corpus.sqlite` via SQLite FTS5) ou conversar naturalmente sem depender do conjunto fixo de dados.

Na primeira tentativa, usei o próprio binário de pré-treino (`llm.c`) para fazer o *SFT*. O resultado foi desastroso: ao perguntar "**Explique brevemente o que é filosofia**", o modelo respondeu vomitando literalmente a pergunta e a tag delimitadora `<|resposta|>` de outro documento! Ignorando completamente o contexto sujacente.

O diagnóstico revelou dois erros metodológicos:

1. **Ausência de *Loss Masking* (`ignore_index = -100`):** o código de pré-treino calculava o erro sobre *todos* os tokens — incluindo o contexto e a pergunta. Assim, a rede gastou sua capacidade decorando perguntas em vez de aprender a responder.
2. **Contaminação cruzada:** empacotar vários exemplos seguidos na mesma janela de `1024` tokens sem isolar a atenção fazia um exemplo "espiar" a resposta do exemplo anterior.

Escrevi então um trainer dedicado em PyTorch (`train_sft_pytorch.py`) com mascaramento estrito apenas nos tokens da resposta, isolamento por exemplo via *right-padding* + FlashAttention causal e um dataset estruturado sem templates robóticos. Em quatro minutos de GPU, o vazamento de tags sumiu 100%, o modelo aprendeu a se apresentar com naturalidade e a encerrar respostas no momento certo.

---

## 4. O teto físico de `34M` e o salto planejado para o `Nabuco-125M`

Mesmo com dados limpos e SFT corrigido, um experimento controlado em precisão bruta (`FP32`, sem quantização — outra regra que adotei: **nunca quantizar antes de aprovar o modelo bruto**) mostrou a verdade sem filtros: dos `34M` de parâmetros, apenas `25,7M` ficavam nos blocos Transformer. Isso basta para boa gramática, mas é insuficiente para leitura compreensiva confiável e assistência acadêmica.

Por outro lado, saltar direto para `500M` treinados do zero exigiria mais de `10 bilhões` de tokens e dezenas de horas de A100, além de penalizar demais a banda de memória DDR3 do meu notebook.

O ponto de equilíbrio técnico foi projetar uma arquitetura permanente e **sempre reaproveitável** para evolução de longo prazo: o **`Nabuco-125M`** (`126,7 milhões` de parâmetros, `16` camadas, `12` cabeças, `768` canais). Como nosso tokenizador português tem apenas `16.384` tokens, os embeddings ocupam só `9,9%` do modelo — deixando **`114,2M` parâmetros reais nos blocos Transformer (`4.4×` a capacidade do `34M`)**.

E a surpresa mais animadora veio no benchmark local: mesmo rodando em **FP32 bruto (sem quantização)** no meu `i5-3230M` de 2013, o motor C11 já entrega **`26,5 tokens por segundo`** — mais de três vezes mais rápido que a velocidade normal de leitura humana.

---

## 5. O fluxo para evoluir no longo prazo

Em vez de tratar cada treino como um experimento descartável, o pipeline agora funciona de forma incremental:
- Os shards de pré-treino (`~2,54 bilhões` de tokens no primeiro ciclo completo) são gerados diretamente na nuvem a quase `900 mil tokens/s`, com um manifesto (`shards_state.json`) que registra quais arquivos do corpus já foram consumidos.
- O **Checkpoint Base** fica sempre separado do **Checkpoint SFT**: no futuro, novos livros ou novos bilhões de tokens sempre retomam do último Checkpoint Base sem desperdiçar um único passo já treinado.
- Nenhum modelo recebe quantização `Q8_0` antes de passar pela bateria automática (`eval_suite.py`) e pela inspeção manual no estado bruto.

Ainda há um longo caminho até o assistente acadêmico ideal, mas sair da caixa-preta para entender — com números, testes e depuração real — onde termina o dado, onde começa o método e onde atua a escala já transformou completamente a maneira como enxergo modelos de linguagem.

---

[^1]: MLQ.AI. Scaling laws, fitted: the Chinchilla loss formula. Disponível em: <https://mlq.ai/academy/transformers-and-llms-in-depth/scaling-laws-math/>. Acesso em: 6 de Dez. 2026.
