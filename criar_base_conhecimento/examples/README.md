# Exemplos

Scripts educativos alinhados ao comportamento do DeepTutor.

| Ficheiro | Descrição |
|----------|-----------|
| [`pipeline_llamaindex_minimal.py`](pipeline_llamaindex_minimal.py) | Usa a classe real `LlamaIndexPipeline` com diretório temporário: indexa ficheiros de exemplo e executa uma pesquisa de teste. |

**Execução** (a partir da raiz do repositório):

```bash
python3 criar_base_conhecimento/examples/pipeline_llamaindex_minimal.py path/to/a.pdf path/to/b.txt --query "sua pergunta"
```

**Requisitos:** `pip install -r DeepTutor/requirements.txt`; o script adiciona `DeepTutor/` ao `sys.path` (use `--deeptutor-root` se o clone estiver noutro sítio). Variáveis de **embedding** como no DeepTutor (ver [`DeepTutor/src/services/embedding/.env.example`](../../DeepTutor/src/services/embedding/.env.example)).

Este exemplo **não** inicia o servidor web nem a API FastAPI.
