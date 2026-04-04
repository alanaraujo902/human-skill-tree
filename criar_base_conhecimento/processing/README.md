# Processamento (parsing)

Conversão de ficheiros em texto e construção de objetos `Document` do LlamaIndex.

**Código DeepTutor**

- [`src/services/rag/pipelines/llamaindex.py`](../../../src/services/rag/pipelines/llamaindex.py) — `initialize` e `add_documents`: ramo `.pdf` → `_extract_pdf_text` (PyMuPDF); outros → leitura como texto (UTF-8; `latin-1` no incremental se necessário)
- [`src/services/rag/components/routing.py`](../../../src/services/rag/components/routing.py) — `FileTypeRouter.get_extensions_for_provider("llamaindex")` e `get_glob_patterns_for_provider`

**Nota:** Este pipeline **não** usa `SimpleDirectoryReader` / readers nativos do LlamaIndex para PDF ou texto.

Ver [README principal](../README.md) secções 3.2 e 4.
