# Configuração

Variáveis de ambiente, metadata por KB e defaults de RAG.

**Código DeepTutor**

- [`.env.example`](../../../.env.example) — `FRONTEND_PORT`, `RAG_PROVIDER`, chaves LLM/embeddings
- [`src/services/config/knowledge_base_config.py`](../../../src/services/config/knowledge_base_config.py) — defaults globais (`rag_provider`, etc.)
- `data/knowledge_bases/<kb_name>/metadata.json` — `rag_provider`, `file_hashes`, …
- [`web/app/knowledge/page.tsx`](../../../web/app/knowledge/page.tsx) — seleção de provider na UI (default `llamaindex`)

**Dependência Python**

- [`requirements.txt`](../../../requirements.txt) — `llama-index>=0.14.12`

Ver [README principal](../README.md) secções 3.7 e 10.
