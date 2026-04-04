# Indexação

Chunking (via `Settings`), embeddings e construção/persistência do `VectorStoreIndex`.

**Código DeepTutor**

- [`src/services/rag/pipelines/llamaindex.py`](../../../src/services/rag/pipelines/llamaindex.py) — `_configure_settings`, `CustomEmbedding`, `VectorStoreIndex.from_documents`, `persist`, `load_index_from_storage`, `index.insert`
- [`src/services/embedding/client.py`](../../../src/services/embedding/client.py) — cliente unificado de embeddings
- [`src/services/embedding/config.py`](../../../src/services/embedding/config.py) — configuração por env

**Armazenamento LlamaIndex**

- `data/knowledge_bases/<kb_name>/llamaindex_storage/`

Ver [README principal](../README.md) secções 3.3 e 3.4.
