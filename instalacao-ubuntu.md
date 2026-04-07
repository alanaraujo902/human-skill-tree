# Human Skill Tree — Instalação no Ubuntu (notebook limpo)

Guia passo a passo para quem recebe o diretório completo do repositório **sem** `node_modules` nem ferramentas instaladas, num **Ubuntu novo**.

---

## 0. O que você vai ter no final

- **Mínimo**: app web Next.js em `http://localhost:3000` com chat e skills (precisa de **chave OpenAI**).
- **Opcional**: login/sync com **Supabase**; **Knowledge base (RAG)** via Docker + API Python.

A aplicação web fica na pasta **`app/`** dentro do monorepo (não na raiz do repositório).

---

## 1. Atualizar o sistema e instalar ferramentas básicas

Abra o **Terminal**.

```bash
sudo apt update
sudo apt upgrade -y
sudo apt install -y curl ca-certificates git build-essential
```

- **`git`**: útil para clonar/atualizar no futuro; se você só copiou a pasta do projeto, não é obrigatório só para rodar.
- **`build-essential`**: ajuda se alguma dependência Node precisar compilar código nativo.

---

## 2. Instalar Node.js 22

O `Dockerfile` da app usa **Node 22**. No Ubuntu limpo, uma forma estável é **NodeSource** (ou **nvm**).

### Opção A — NodeSource (rápido)

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v   # deve mostrar v22.x
npm -v
```

### Opção B — nvm

Se preferir gerenciar várias versões: [https://github.com/nvm-sh/nvm](https://github.com/nvm-sh/nvm), depois `nvm install 22` e `nvm use 22`.

---

## 3. Ir até a pasta da aplicação

Ajuste o caminho para onde está o projeto:

```bash
cd /caminho/para/human-skill-tree/app
```

Confira se existem `package.json` e `package-lock.json`:

```bash
ls package.json package-lock.json
```

---

## 4. Instalar dependências Node

```bash
npm ci
```

Use **`npm ci`** se existir `package-lock.json` (instalação reprodutível). Se der erro por falta de lockfile, use **`npm install`**.

Isso cria `app/node_modules/` (pode demorar e usar bastante espaço em disco).

---

## 5. Variáveis de ambiente (obrigatório: OpenAI)

```bash
cp .env.example .env.local
nano .env.local
```

Preencha pelo menos:

```env
OPENAI_API_KEY=sk-...sua-chave...
```

Opcionais úteis (ver também `app/.env.example`):

- **`OPENAI_MODEL`**: modelo padrão quando nada é escolhido na UI.
- **`KNOWLEDGE_API_URL`** / **`KNOWLEDGE_API_SECRET`**: apenas se for usar a Knowledge API (secção 8).
- **`NEXT_PUBLIC_SUPABASE_URL`** / **`NEXT_PUBLIC_SUPABASE_ANON_KEY`**: login e sync na nuvem (secção 7).

O código também aceita **`OPENAI_BASE_URL`** para APIs compatíveis com OpenAI (`app/src/lib/openai-client.ts`).

Guarde o ficheiro (no nano: `Ctrl+O`, Enter, `Ctrl+X`).

---

## 6. Subir o servidor de desenvolvimento

Na pasta **`app/`**:

```bash
npm run dev
```

- O script executa **`parse-skills`** antes (gera dados a partir dos skills).
- Abra no navegador: **http://localhost:3000**

**Parar o servidor:** `Ctrl+C` no terminal.

---

## 7. (Opcional) Supabase — login, leaderboard, sync

Sem Supabase, grande parte da app **continua a funcionar** em modo local (muita coisa em `localStorage`).

Com Supabase:

1. Crie um projeto em [https://supabase.com](https://supabase.com).
2. Em **Project Settings → API**, copie **URL** e **anon public key**.
3. Em `app/.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
```

4. Reinicie `npm run dev`.

Se o repositório tiver SQL ou instruções de migração específicas, siga a documentação do projeto para o Postgres/RLS.

---

## 8. (Opcional) Knowledge base (RAG) com Docker

Apenas se quiser **bases de conhecimento / RAG** na UI.

### 8.1 Instalar Docker

```bash
sudo apt install -y docker.io docker-compose-v2
sudo usermod -aG docker $USER
```

**Termine a sessão e entre de novo** (ou reinicie) para o grupo `docker` ser aplicado.

### 8.2 Configurar Compose

Na **raiz do monorepo** (onde está `docker-compose.yml`), **não** dentro de `app/`:

```bash
cd /caminho/para/human-skill-tree
cp .env.knowledge.example .env.knowledge
nano .env.knowledge
```

Preencha no mínimo:

- **`EMBEDDING_API_KEY`**: chave para embeddings (muitas vezes a mesma da OpenAI).
- **`OPENAI_API_KEY`**: para o serviço `web` no Compose.
- **`KNOWLEDGE_API_SECRET`**: um segredo à sua escolha; o mesmo valor deve ser referenciado pela app quando falar com a API.

Comentários em `.env.knowledge.example` explicam portas e variáveis.

### 8.3 Subir os containers

```bash
docker compose --env-file .env.knowledge up --build
```

- App: porta **3000** (ou `WEB_PORT` no `.env.knowledge`).
- API de knowledge: **8100**.

### 8.4 App Next local + API só em Docker

Em `app/.env.local`:

```env
KNOWLEDGE_API_URL=http://localhost:8100
KNOWLEDGE_API_SECRET=o-mesmo-valor-do-env-knowledge
```

Reinicie `npm run dev`.

---

## 9. Problemas comuns

| Sintoma | O que verificar |
|--------|------------------|
| `npm: command not found` | Node não instalado ou terminal novo após instalar. |
| `EACCES` ao instalar pacotes globais | Evite `sudo npm`; use nvm ou corrija permissões. |
| Porta 3000 ocupada | `lsof -i :3000` ou outra porta (`npx next dev -p 3001` — veja scripts em `app/package.json`). |
| Chat sem resposta / erro de API | `OPENAI_API_KEY` em `.env.local`; reiniciar o servidor após alterar env. |
| Knowledge base “não conectada” | `KNOWLEDGE_API_URL` na app; containers a correr; `EMBEDDING_API_KEY` no `.env.knowledge`. |

---

## 10. Checklist rápido

1. Ubuntu atualizado + `curl`, `git`, `build-essential`.
2. **Node.js 22** + npm.
3. `cd .../human-skill-tree/app` → `npm ci` (ou `npm install`).
4. `cp .env.example .env.local` → `OPENAI_API_KEY=...`.
5. `npm run dev` → **http://localhost:3000**.
6. (Opcional) Supabase no `.env.local`.
7. (Opcional) Docker na raiz + `.env.knowledge` + variáveis `KNOWLEDGE_*` na app.

---

## Nota sobre instalação offline

Se o notebook **não tiver internet**, é preciso planear à parte: cópia de `node_modules`, imagens Docker, ou mirror APT/npm. Este guia assume acesso à rede para `apt`, NodeSource/npm e Docker Hub.
