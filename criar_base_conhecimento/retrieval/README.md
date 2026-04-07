# Recuperação (retrieval)

Carregar índice persistido, embedding da query e seleção dos top-k nós por similaridade.

**Código DeepTutor**

- [`src/services/rag/pipelines/llamaindex.py`](../../../src/services/rag/pipelines/llamaindex.py) — método `search`: `StorageContext.from_defaults`, `load_index_from_storage`, `index.as_retriever(similarity_top_k=...)`, `retrieve`
- [`src/services/rag/service.py`](../../../src/services/rag/service.py) — `search` com resolução de provider por `metadata.json`
- [`src/tools/rag_tool.py`](../../../src/tools/rag_tool.py) — `rag_search` para agentes

**Importante:** não há `QueryEngine` com LLM; `answer` == texto dos nós concatenado.

Ver [README principal](../README.md) secção 3.5.
