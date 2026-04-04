# Pipeline de base de conhecimento com LlamaIndex no DeepTutor

Documentação técnica do fluxo real implementado no projeto DeepTutor para a UI em `http://localhost:3782/knowledge` quando a knowledge base usa o provedor RAG **`llamaindex`**.

**Conceito vs implementação:** onde o comportamento segue o LlamaIndex “de livro” e onde o DeepTutor substitui loaders, embeddings ou a fase de resposta por código próprio fica indicado em cada secção.

---

## 1. Visão geral do sistema

O DeepTutor separa três camadas:

| Camada | Papel |
|--------|--------|
| **Frontend (Next.js)** | Página [`web/app/knowledge/page.tsx`](../../web/app/knowledge/page.tsx): criação de KB, escolha de `rag_provider` (default `llamaindex`), upload, WebSocket de progresso, listagem. Porta por defeito **3782** ([`.env.example`](../../.env.example), [`Dockerfile`](../../Dockerfile)). |
| **API (FastAPI)** | Router [`src/api/routers/knowledge.py`](../../src/api/routers/knowledge.py): `POST /api/v1/knowledge/create`, upload, tarefas em background (`KnowledgeBaseInitializer`, `DocumentAdder`). |
| **RAG LlamaIndex** | [`src/services/rag/pipelines/llamaindex.py`](../../src/services/rag/pipelines/llamaindex.py): `VectorStoreIndex`, persistência em disco, **retrieval por similaridade** sem `QueryEngine` LLM. |

A **geração de texto** (ChatGPT ou outro cliente OpenAI-compatible) **não** ocorre dentro deste pipeline: agentes chamam [`rag_search`](../../src/tools/rag_tool.py) e injetam o contexto devolvido nas mensagens enviadas ao LLM (ex.: [`src/agents/chat/chat_agent.py`](../../src/agents/chat/chat_agent.py)).

Dependência declarada: [`requirements.txt`](../../requirements.txt) — `llama-index>=0.14.12`.

---

## 2. Fluxo completo de dados (pipeline end-to-end)

```mermaid
flowchart LR
  subgraph ui [Frontend]
    KP[knowledge_page]
  end
  subgraph api [FastAPI_knowledge_router]
    KR[knowledge_router]
    BT[Background_tasks]
  end
  subgraph kb_layer [Knowledge_layer]
    KBI[KnowledgeBaseInitializer]
    DA[DocumentAdder]
  end
  subgraph rag [RAG_llamaindex]
    RS[RAGService]
    LIP[LlamaIndexPipeline]
    VSI[VectorStoreIndex]
    STG[llamaindex_storage]
  end
  subgraph consume [LLM_agents]
    RT[rag_search]
    CA[ChatAgent_etc]
    LLM[LLM_client]
  end
  KP --> KR
  KR --> BT
  BT --> KBI
  BT --> DA
  KBI --> RS
  DA --> LIP
  RS --> LIP
  LIP --> VSI
  VSI --> STG
  CA --> RT
  RT --> RS
  RT --> CA
  CA --> LLM
```

**Resumo da sequência**

1. Utilizador cria KB na UI com `rag_provider: llamaindex`.
2. Ficheiros ficam em `data/knowledge_bases/<nome>/raw/`.
3. `KnowledgeBaseInitializer.process_documents` descobre ficheiros por extensão ([`FileTypeRouter`](../../src/services/rag/components/routing.py)) e chama `RAGService.initialize` → `LlamaIndexPipeline.initialize`.
4. O índice é gravado em `data/knowledge_bases/<nome>/llamaindex_storage/`.
5. Em runtime, `rag_search` → `RAGService.search` lê `metadata.json` para o provider e executa `LlamaIndexPipeline.search` (retriever).
6. O texto recuperado entra no prompt do agente; o LLM responde.

---

## 3. Etapas detalhadas

### 3.1 Ingestão de documentos

**Criação inicial**

- [`KnowledgeBaseInitializer`](../../src/knowledge/initializer.py) cria pastas (`raw/`, `images/`, `rag_storage/`, `content_list/`), copia ficheiros para `raw/`, e glob por padrões devolvidos por `FileTypeRouter.get_glob_patterns_for_provider(provider)`.

**Upload incremental**

- [`DocumentAdder`](../../src/knowledge/add_documents.py): validação por hash, cópia para `raw/`, depois `_process_llamaindex` chama `LlamaIndexPipeline.add_documents` ficheiro a ficheiro.

**Extensões (fonte de verdade no backend)**

- Para `llamaindex`: `get_extensions_for_provider("llamaindex")` = `.pdf` ∪ `TEXT_EXTENSIONS` em [`routing.py`](../../src/services/rag/components/routing.py) (inclui `.md`, `.json`, `.html`, várias extensões de código, etc.).
- **Não** estão incluídos `.doc`/`.docx` nem imagens para este provider (isso é tratado por outros pipelines).

A UI em [`page.tsx`](../../web/app/knowledge/page.tsx) lista um **subconjunto** de extensões para o atributo `accept` do input; o backend pode aceitar mais tipos textuais.

### 3.2 Parsing e chunking

**Parsing (implementação DeepTutor, não loaders LlamaIndex)**

- **PDF:** extração com **PyMuPDF** (`fitz`), página a página, texto concatenado com `\n\n`.
- **Outros:** leitura como ficheiro de texto; em `initialize` usa-se UTF-8; em `add_documents` há fallback para `latin-1` se UTF-8 falhar.

**Chunking (LlamaIndex)**

- Configuração global antes de `VectorStoreIndex.from_documents`:

```106:116:src/services/rag/pipelines/llamaindex.py
    def _configure_settings(self):
        """Configure LlamaIndex global settings."""
        # Get embedding config
        embedding_cfg = get_embedding_config()

        # Configure custom embedding that works with any OpenAI-compatible API
        Settings.embed_model = CustomEmbedding()

        # Configure chunking
        Settings.chunk_size = 512
        Settings.chunk_overlap = 50
```

O `VectorStoreIndex.from_documents` usa as transformações predefinidas do LlamaIndex que respeitam `Settings.chunk_size` / `chunk_overlap` (comportamento da biblioteca; não há parser custom explícito no repositório além disto).

### 3.3 Embeddings

- Classe **`CustomEmbedding`**, subclasse de `BaseEmbedding`, que delega em `get_embedding_client().embed(...)` — o mesmo cliente unificado usado no resto do projeto ([`EmbeddingClient`](../../src/services/embedding/client.py): OpenAI, Azure, Ollama, Cohere, Jina, HuggingFace, Google, conforme env/config).
- Chamadas **síncronas** do LlamaIndex usam `nest_asyncio` + `asyncio.run` para invocar os métodos async do cliente.

```32:61:src/services/rag/pipelines/llamaindex.py
class CustomEmbedding(BaseEmbedding):
    """
    Custom embedding adapter for OpenAI-compatible APIs.
    ...
    """

    _client: Any = PrivateAttr()

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self._client = get_embedding_client()

    ...
    async def _aget_query_embedding(self, query: str) -> List[float]:
        """Get embedding for a query."""
        embeddings = await self._client.embed([query])
        return embeddings[0]

    async def _aget_text_embedding(self, text: str) -> List[float]:
        """Get embedding for a text."""
        embeddings = await self._client.embed([text])
        return embeddings[0]
```

### 3.4 Indexação (vector store / índice)

- **`VectorStoreIndex.from_documents(documents)`** em thread pool (não bloquear o event loop async).
- **`index.storage_context.persist(persist_dir=...)`** com `persist_dir = <kb_dir>/llamaindex_storage`.
- Documentos LlamaIndex são instâncias de `Document` com `text` e `metadata` (`file_name`, `file_path`).

```174:186:src/services/rag/pipelines/llamaindex.py
            # Create index with LlamaIndex (run sync code in thread pool to avoid blocking)
            self.logger.info(f"Creating VectorStoreIndex with {len(documents)} documents...")

            # Run sync LlamaIndex code in thread pool to avoid blocking async event loop
            loop = asyncio.get_event_loop()
            index = await loop.run_in_executor(
                None,  # Use default ThreadPoolExecutor
                lambda: VectorStoreIndex.from_documents(documents, show_progress=True),
            )

            # Persist index
            index.storage_context.persist(persist_dir=str(storage_dir))
            self.logger.info(f"Index persisted to {storage_dir}")
```

**Incremental:** se `llamaindex_storage` existe, carrega com `load_index_from_storage`, `index.insert(doc)` por documento novo, volta a persistir.

### 3.5 Query engine / retrieval

**Implementação real:** **não** se usa `as_query_engine` com LLM. Usa-se apenas o **retriever** por similaridade; o campo `answer` da resposta é o **texto dos nós recuperados concatenado** (contexto bruto para RAG externo).

```254:280:src/services/rag/pipelines/llamaindex.py
            def load_and_retrieve():
                storage_context = StorageContext.from_defaults(persist_dir=str(storage_dir))
                index = load_index_from_storage(storage_context)
                top_k = kwargs.get("top_k", 5)

                # Use retriever instead of query_engine to avoid LLM requirement
                retriever = index.as_retriever(similarity_top_k=top_k)
                nodes = retriever.retrieve(query)
                return nodes
            ...
            return {
                "query": query,
                "answer": content,  # Return context for ChatAgent to use
                "content": content,
                "mode": mode,
                "provider": "llamaindex",
            }
```

O parâmetro `mode` (ex. `hybrid`, `naive`) é **ignorado** por este pipeline no retrieval (comentário no código: usa similaridade).

### 3.6 Geração de resposta via LLM

- **Fora do LlamaIndex.** Exemplo no chat:

```185:197:src/agents/chat/chat_agent.py
        if enable_rag and kb_name:
            try:
                self.logger.info(f"RAG search: {message[:50]}...")
                rag_result = await rag_search(
                    query=message,
                    kb_name=kb_name,
                    mode="hybrid",
                )
                rag_answer = rag_result.get("answer", "")
                if rag_answer:
                    context_parts.append(f"[Knowledge Base: {kb_name}]\n{rag_answer}")
```

- O LLM é o configurado em [`src/services/llm/`](../../src/services/llm/) (OpenAI API, proxies compatíveis, etc.).
- **`only_need_context`** (usado noutros pipelines) **não** altera o comportamento do `LlamaIndexPipeline.search`; o resultado já é contexto.

### 3.7 Metadados e roteamento de provider

- Após init bem-sucedido, [`_update_metadata_with_provider`](../../src/knowledge/initializer.py) grava `rag_provider` em `metadata.json`.
- `RAGService.search` lê esse ficheiro para instanciar o pipeline correto por KB:

```141:161:src/services/rag/service.py
    def _get_provider_for_kb(self, kb_name: str) -> str:
        ...
            metadata_file = Path(self.kb_base_dir) / kb_name / "metadata.json"

            if metadata_file.exists():
                with open(metadata_file, encoding="utf-8") as f:
                    metadata = json.load(f)
                    provider = metadata.get("rag_provider")
                    if provider:
                        self.logger.info(f"Using provider '{provider}' from KB metadata")
                        return provider
```

### 3.8 Itens numerados (definitions, teoremas, …)

- [`extract_numbered_items`](../../src/knowledge/initializer.py) processa JSON em `content_list/`, típico de pipelines com parser tipo MinerU.
- Para KB **só LlamaIndex**, normalmente **não** existem esses JSON → a extração é ignorada (“No content_list files found”). Isto é comportamento esperado, não falha do índice vetorial.

---

## 4. LlamaIndex a nível operacional (como o projeto o utiliza)

| Aspeto | O que tutoriais costumam mostrar | O que o DeepTutor faz |
|--------|-----------------------------------|------------------------|
| Carregar ficheiros | `SimpleDirectoryReader`, `PDFReader`, etc. | Leitura manual: PyMuPDF + `open()`; constrói `Document` à mão. |
| Fragmentar | `SentenceSplitter` explícito | `Settings.chunk_size` / `chunk_overlap` + pipeline default de `from_documents`. |
| Embeddings | `OpenAIEmbedding` / integrações nativas | `CustomEmbedding` → `EmbeddingClient` (multi-provider). |
| Armazenar | `persist` | `llamaindex_storage` por KB. |
| Consultar | `query_engine.query()` com LLM | `as_retriever` + concatenação de nós; LLM **depois**, nos agentes. |

---

## 5. Código relevante (referência rápida)

| Ficheiro | Função |
|----------|--------|
| [`src/services/rag/pipelines/llamaindex.py`](../../src/services/rag/pipelines/llamaindex.py) | Pipeline LlamaIndex completo. |
| [`src/services/rag/service.py`](../../src/services/rag/service.py) | Fachada `initialize` / `search` / provider por metadata. |
| [`src/services/rag/factory.py`](../../src/services/rag/factory.py) | Registo `llamaindex` → `LlamaIndexPipeline`. |
| [`src/knowledge/initializer.py`](../../src/knowledge/initializer.py) | Primeira indexação. |
| [`src/knowledge/add_documents.py`](../../src/knowledge/add_documents.py) | Incremental `_process_llamaindex`. |
| [`src/services/rag/components/routing.py`](../../src/services/rag/components/routing.py) | Extensões por provider. |
| [`src/api/routers/knowledge.py`](../../src/api/routers/knowledge.py) | HTTP + background tasks. |
| [`src/tools/rag_tool.py`](../../src/tools/rag_tool.py) | `rag_search` para agentes. |
| [`web/app/knowledge/page.tsx`](../../web/app/knowledge/page.tsx) | UI `/knowledge`. |
| [`src/logging/adapters/llamaindex.py`](../../src/logging/adapters/llamaindex.py) | Encaminhamento de logs LlamaIndex (opcional em fluxos instrumentados). |

---

## 6. Estrutura de diretórios (mapa documental)

Esta pasta **`docs/criar_base_conhecimento/`** não substitui o código em `src/`; serve como **índice** para o pipeline. Subpastas:

```
docs/criar_base_conhecimento/
├── README.md              # Este documento
├── ingestion/
├── processing/
├── indexing/
├── retrieval/
├── llm/
├── config/
└── examples/
```

Ver README em cada subpasta para o mapeamento exacto.

---

## 7. Explicação de cada pasta (responsabilidade)

| Pasta | Responsabilidade conceptual | Onde está no DeepTutor |
|-------|----------------------------|-------------------------|
| `ingestion/` | Entrada de ficheiros, API, cópia para `raw/`, hashes | `knowledge.py`, `initializer.py`, `add_documents.py` |
| `processing/` | Parsing PDF/texto, construção de `Document` | `llamaindex.py` (`initialize` / `add_documents`) |
| `indexing/` | Embeddings, chunking global, `VectorStoreIndex`, persist | `llamaindex.py`, `Settings`; embeddings em `src/services/embedding/` |
| `retrieval/` | Carregar índice, retriever, `top_k` | `LlamaIndexPipeline.search` |
| `llm/` | Uso do contexto no modelo | `chat_agent.py`, `rag_tool.py`, `src/services/llm/` |
| `config/` | Env, metadata da KB, provider RAG | `.env`, `metadata.json`, `knowledge_base_config.py` |
| `examples/` | Script educativo mínimo | `pipeline_llamaindex_minimal.py` |

---

## 8. Exemplo de pipeline funcional

Ver [`examples/pipeline_llamaindex_minimal.py`](examples/pipeline_llamaindex_minimal.py): espelho **educativo** (executar a partir da raiz do repositório com variáveis de ambiente de embedding configuradas). Não substitui o serviço em produção.

---

## 9. Fluxo de execução passo a passo

1. **UI:** utilizador define nome da KB e `rag_provider = llamaindex`, submete criação → `POST /api/v1/knowledge/create` (com ficheiros iniciais opcionais conforme implementação do router).
2. **Disco:** cria-se `data/knowledge_bases/<nome>/` com subpastas e `metadata.json`.
3. **Background:** `KnowledgeBaseInitializer.process_documents` obtém lista de paths em `raw/` via globs do `FileTypeRouter`.
4. **RAG:** `RAGService(kb_base_dir=..., provider="llamaindex").initialize(kb_name, file_paths)`.
5. **LlamaIndex:** para cada ficheiro, extrai texto → `Document` → `VectorStoreIndex.from_documents` → `persist` em `llamaindex_storage`.
6. **Metadata:** `rag_provider` gravado em `metadata.json`.
7. **Consulta (ex. chat com RAG):** `rag_search(query, kb_name)` → lê provider → `LlamaIndexPipeline.search` → retriever `top_k` (default 5) → string de contexto.
8. **LLM:** agente monta mensagens de sistema/utilizador com esse contexto e chama o cliente LLM.

**Upload posterior:** `DocumentAdder` → `_process_llamaindex` → `add_documents` por ficheiro → `load_index_from_storage` + `insert` + `persist`.

---

## 10. Pontos de extensão e customização

| Objetivo | Onde atuar |
|----------|------------|
| Tamanho/sobreposição de chunks | `Settings.chunk_size` / `Settings.chunk_overlap` em `_configure_settings` ([`llamaindex.py`](../../src/services/rag/pipelines/llamaindex.py)). |
| Modelo / provedor de embeddings | Variáveis de ambiente e [`src/services/embedding/config.py`](../../src/services/embedding/config.py); `CustomEmbedding` mantém-se como adaptador. |
| Mais contexto por query | Passar `top_k` em `kwargs` para `pipeline.search` / `rag_search` (se propagado até ao pipeline). |
| Parsing rico (DOCX, OCR, layout) | Hoje **não** no pipeline LlamaIndex; usar outro provider (`raganything`, etc.) ou pré-processar para texto e ingestão LlamaIndex. |
| Resposta sintetizada **dentro** do LlamaIndex | **Não implementado.** Seria extensão: configurar `Settings.llm` e usar `as_query_engine()` com templates de prompt; avaliar custo, latência e consistência com o resto dos agentes. |
| Logs LlamaIndex unificados | [`LlamaIndexLogContext`](../../src/logging/adapters/llamaindex.py) onde fizer sentido instrumentar. |

---

## Checklist (verificação)

- [x] Pipeline completo descrito (entrada → saída)
- [x] LlamaIndex a nível operacional (persistência, retriever, Settings), não só conceitos
- [x] Código citado por ficheiro e trechos reais
- [x] Estrutura `criar_base_conhecimento/` criada e explicada
- [x] Integração com LLM documentada (fora do LlamaIndex, via agentes)
- [x] Fluxo de dados sequencial + diagrama
- [x] Lacunas explícitas (QueryEngine, DOCX, `only_need_context`, numbered_items sem `content_list`)

---

## Referências internas

- API knowledge: `src/api/routers/knowledge.py`
- Pipeline: `src/services/rag/pipelines/llamaindex.py`
- UI: `web/app/knowledge/page.tsx`
