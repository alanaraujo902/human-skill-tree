# SPEC: [Nome da Feature]

## MODIFY: /path/to/file.ts
- **Âncora**: `export const Constant = ...`
- **Ação**: Adicionar propriedade `verified` do tipo `boolean`.
- **Lógica**: Inicializar como `false`.

## CREATE: /path/to/new_service.ts
- **Interface**: `IServe`
- **Responsabilidade**: Gerenciar integração com [Lib].

## REGRAS TÉCNICAS
- Usar CamelCase para variáveis.
- Não adicionar novas dependências além de [X].
