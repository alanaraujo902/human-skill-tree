---
name: spec-driven-dev
description: Metodologia Anti-Vibe Coding baseada em Spec-Driven Development (SDD). Divide a tarefa em Pesquisa, PRD, SPEC e Implementation Pack para maximizar a precisão e economizar janela de contexto.
---

# Spec-Driven Development (SDD)

Habilidade fundamental para evitar o "vibe coding" (prompts aleatórios e orações). Esta skill força um workflow estruturado onde a implementação é a última etapa, precedida por documentos técnicos rigorosos.

## 🧠 Ciclo SDD (MANDATÓRIO)

O workflow segue este funil de contexto:
1. **PESQUISA** (Contexto Amplo) -> Gerar `prd.md`
2. **PLAN** (Filtro Técnico) -> Gerar `spec.md` (zera-se o contexto antes)
3. **EXECUÇÃO** (Ação Determinística) -> Gerar `implementation_pack.md`

---

## 🛠️ Fases e Comandos

### Fase 1: Research & PRD (`prd.md`)
O objetivo é ser um **Investigador**. Colete informações sem inventar nada.
- **Tools**: `@codebase-explorer`, `@architecture-reader`, busca online.
- **Output**: Arquivo `prd.md` no root.

**Template do PRD:**
- **Feature Overview**: 2-5 linhas do objetivo.
- **Arquivos Candidatos**: Paths reais e justificativa.
- **Padrões Existentes**: O que reutilizar da base atual.
- **Documentação Externa**: Trechos essenciais de docs oficiais (ex: Stripe, NextAuth).
- **Riscos e ADRs**: Decisões técnicas e perigos.
- **Plano de Validação**: Critérios de aceite claros.

### Fase 2: Specification (`spec.md`)
Transformar o "O que" do PRD no "Onde e Como" técnico. 
- **Modo**: Arquiteto Tático. **Zero ambiguidade**.
- **Regra de Ouro**: Se dois devs implementarem diferente, a SPEC está ruim.
- **Output**: Arquivo `spec.md`.

**Template da SPEC:**
- **Path**: `/caminho/do/arquivo.ts`
- **Ação**: `CREATE` ou `MODIFY`
- **Detalhes**: Instruções exatas (ex: "Adicionar campo X na interface Y", "Criar função Z").
- **Regras Técnicas**: Restrições de contrato e efeitos colaterais.

### Fase 3: Implementation Pack (`implementation_pack.md`)
Transformar a SPEC em um kit de instalação colável.
- **Modo**: Operário Disciplinado. Seguir a SPEC literalmente.
- **Output**: `implementation_pack.md`.

**Conteúdo do Pack:**
1. **Pré-checks**: Comandos de ambiente.
2. **Patches**: Bloco de código com **Âncora de Busca** única.
3. **Novos Arquivos**: Conteúdo completo.
4. **Pós-checks**: Lint, Test e DoD (Definition of Done).

---

## 🛑 Regras Anti-Vibe (NÃO QUEBRAR)

- ❌ **Proibido Overengineering**: Não complique o que pode ser simples.
- ❌ **Proibido Reinventar a Roda**: Se já existe um helper ou lib, use-os.
- ❌ **Proibido Hallucinar Paths**: Verifique se o arquivo existe antes de sugerir `MODIFY`.
- ❌ **Foco na Janela de Contexto**: Mantenha as informações enxutas. Remova ruído no PRD.
- ❌ **Criatividade Limitada**: Na fase de execução, não sugira "melhorias" fora da SPEC.

---

## Base de conhecimento como fonte da verdade (RAG / LlamaIndex)

Quando o projeto dispõe de **bases de conhecimento** indexadas (pipeline LlamaIndex, documentado em [`criar_base_conhecimento/README.md`](../../../criar_base_conhecimento/README.md) na raiz do repositório):

1. **Antes do PRD e da SPEC**, identifique o **nome da base** relevante para o tema (ex.: normas internas, API interna, domínio do produto).
2. **Recupere chunks** para a pergunta ou tema em foco (mesmo fluxo que o DeepTutor: ingestão → embeddings → retriever `top_k` → texto de contexto injetado no prompt). No app Human Skill Tree, use o painel **Knowledge base** no chat ou o serviço HTTP de KB quando estiver ativo.
3. Trate o contexto recuperado como **fonte preferencial** para requisitos e decisões técnicas. Se houver conflito entre a base e suposições gerais do modelo, **registre explicitamente** no PRD/SPEC: *"Conflito: documentação interna diz X; assumir Y até validação humana."*
4. **Não invente** conteúdo da base: se a recuperação vier vazia ou fraca, declare essa lacuna no PRD e proponha ingestão de fontes adicionais em vez de preencher com especulação.

Fluxo de referência: `criar_base_conhecimento/` (ingestion → processing → indexing LlamaIndex → retrieval → uso no LLM fora do QueryEngine, como no DeepTutor).

---

## 🚀 Como usar

"Inicie o workflow SDD para a feature: [DESCRIÇÃO]"
"Gere o prd.md com base na pesquisa de [TEMA]"
"Crie a spec.md baseada no @prd.md"
"Gere o implementation_pack.md seguindo a @spec.md"
