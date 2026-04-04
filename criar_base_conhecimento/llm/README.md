# LLM (geração com contexto)

Uso do contexto recuperado pela KB nas chamadas ao modelo (OpenAI-compatible / ChatGPT, etc.).

**Código DeepTutor**

- [`src/agents/chat/chat_agent.py`](../../../src/agents/chat/chat_agent.py) — `retrieve_context` + `rag_search`
- Outros consumidores de `rag_search`: [`src/agents/solve/solve_loop/tool_agent.py`](../../../src/agents/solve/solve_loop/tool_agent.py), [`src/agents/research/`](../../../src/agents/research/), [`src/agents/question/agents/retrieve_agent.py`](../../../src/agents/question/agents/retrieve_agent.py), etc.
- [`src/services/llm/`](../../../src/services/llm/) — fábrica de clientes LLM, configuração

O pipeline LlamaIndex **termina** na string de contexto; a síntese da resposta final é responsabilidade destes agentes.

Ver [README principal](../README.md) secção 3.6.
