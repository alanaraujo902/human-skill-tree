# Ingestão

Entrada de documentos na base de conhecimento: HTTP, validação, cópia para `raw/` e deduplicação por hash.

**Código DeepTutor**

- [`src/api/routers/knowledge.py`](../../../src/api/routers/knowledge.py) — endpoints, `run_initialization_task`, `run_upload_processing_task`
- [`src/knowledge/initializer.py`](../../../src/knowledge/initializer.py) — `copy_documents`, estrutura de pastas, registo em `kb_config.json`
- [`src/knowledge/add_documents.py`](../../../src/knowledge/add_documents.py) — `DocumentAdder.add_documents`, `get_ingested_hashes`
- [`src/utils/document_validator.py`](../../../src/utils/document_validator.py) — validação de uploads (quando aplicável nas rotas)

**Disco**

- Ficheiros canónicos: `data/knowledge_bases/<kb_name>/raw/`
- Metadados: `data/knowledge_bases/<kb_name>/metadata.json`

Ver [README principal](../README.md) secção 3.1.
