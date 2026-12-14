# Afilia — Design (Marco 1: catálogo interno + integração Shopee)

**Data:** 2026-12-13
**Status:** aprovado
**Autor:** sessão de brainstorming (OpenCode + Superpowers)

## Objetivo

Construir a fundação do SaaS: um catálogo interno multi-produto (físico e digital)
com CRUD, importação em massa, captura de metadados por link e integração real com a
Open API de afiliados da Shopee. A aba de vídeos já existe e está pronta para o
marco 2, exibindo estado "Em breve" sem qualquer ação quebrada.

## Por quê

O usuário (operador único, no início) precisa organizar produtos de afiliado com
fotos, preços, comissões e links antes de automatizar a geração de vídeos. Hoje não
há nenhuma conta de afiliado aprovada nem links; o sistema deve funcionar em modo
demonstração e ligar com a Shopee assim que App ID e Secret existirem.

## Escopo (marco 1)

1. Login com sessão bearer; usuário admin semeado.
2. Workspace único com schema multi-tenant desde o início.
3. CRUD de categorias.
4. CRUD de produtos (nome, descrição, preço, comissão R$/% , categoria, plataforma,
   link de origem, link de afiliado, imagens, status).
5. Importação de produtos por CSV (colar texto).
6. Captura de metadados ao colar um link (`og:title`, `og:image`, `<title>`).
7. Integração Shopee: salvar credenciais, testar conexão, buscar ofertas
   (`productOfferV2`), gerar link curto de afiliado (`generateShortLink`), com modo
   demonstração quando não há credenciais.
8. Aba de vídeos com estado "Em breve" e pipeline visual (Produtos → Vídeos → Publicados).
9. Dashboard com métricas reais do catálogo.
10. Tela de configurações (nome da marca, workspace, subId padrão).
11. Testes de API com `node:test` cobrindo auth, categorias, produtos, importação,
    Shopee (assinatura + mock) e vídeos.

## Fora de escopo (fases seguintes)

- Geração de vídeo, TTS, render, legendas (marco 2).
- Cobrança/pagamento (Stripe). Apenas `plan` no workspace; UI não cobra.
- Conectores Hotmart/Kiwify/outros (o schema já aceita `platform`).
- Publicação automática em redes sociais.
- Múltiplos workspaces por usuário (o schema permite; a UI não expõe).
- Scraping de marketplace. A captura por link é best-effort via `og:` tags, nunca em massa.

## Restrições e decisões

- **Stack:** Node.js >= 24, Express 5, `node:sqlite` (sem módulo nativo), front em
  HTML/CSS/JS puro com hash routing. Única dependência de runtime: `express`.
- **Sem build step** no front; sem framework, sem biblioteca de gráficos (SVG inline).
- **Dinheiro em centavos** (inteiros) em toda a API e banco.
- **Autenticação:** Bearer token (32 bytes hex), sessão de 7 dias, hash scrypt.
- **Segredos:** App Secret da Shopee criptografado com AES-256-GCM; nunca devolvido
  ao front (mascarado `••••1234`).
- **Idioma:** interface e mensagens em pt-BR.
- **Porta padrão:** 3100 (evita conflito com o MediCRM na 3000).
- **Windows:** `npm` via `cmd /c npm` por causa da política de execução do PowerShell.
- **Config por ambiente:** `PORT`, `AFILIA_DB`, `AFILIA_ENCRYPTION_KEY`,
  `AFILIA_ADMIN_EMAIL`, `AFILIA_ADMIN_PASSWORD`.
- **Chave de criptografia:** se `AFILIA_ENCRYPTION_KEY` não existir, gerar e persistir
  em `data/.key` (ignorado pelo git) para o app subir sem configuração.

## Identidade visual (referência aprovada)

Mockup de CRM escuro: fundo azul-noite quase preto com brilhos radiais; cards de vidro
escuro; acentos roxo/ciano/laranja; tipografia Inter/Manrope; pills e mini-gráficos.

Tokens:
- `--bg: #070A12`, `--bg-2: #0B1020`
- `--surface: #101528`, `--border: rgba(255,255,255,.06)`
- `--text: #E8EDF7`, `--muted: #94A3B8`
- `--violet: #8B5CF6`, `--cyan: #22D3EE`, `--orange: #F97316`
- Raio 16px, sombra difusa, glows radiais fixos no fundo.

## Modelo de dados

```sql
workspaces(id TEXT PK, name TEXT, slug TEXT UNIQUE, plan TEXT DEFAULT 'free', created_at TEXT)
users(id TEXT PK, workspace_id TEXT NOT NULL, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
      password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'admin',
      active INTEGER NOT NULL DEFAULT 1, created_at TEXT)
sessions(token TEXT PK, user_id TEXT NOT NULL, expires_at TEXT NOT NULL)
categories(id TEXT PK, workspace_id TEXT NOT NULL, name TEXT NOT NULL, slug TEXT NOT NULL,
           color TEXT NOT NULL, created_at TEXT, UNIQUE(workspace_id, slug))
products(id TEXT PK, workspace_id TEXT NOT NULL, category_id TEXT,
         name TEXT NOT NULL, description TEXT DEFAULT '', price_cents INTEGER DEFAULT 0,
         commission_cents INTEGER DEFAULT 0, commission_pct REAL DEFAULT 0,
         platform TEXT NOT NULL DEFAULT 'outra',
         source_url TEXT DEFAULT '', affiliate_url TEXT DEFAULT '',
         affiliate_status TEXT NOT NULL DEFAULT 'pending',
         images_json TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'active',
         created_at TEXT, updated_at TEXT)
integrations(id TEXT PK, workspace_id TEXT NOT NULL, provider TEXT NOT NULL,
             app_id TEXT, secret_enc TEXT, sub_id TEXT, status TEXT NOT NULL DEFAULT 'disconnected',
             last_checked_at TEXT, UNIQUE(workspace_id, provider))
video_jobs(id TEXT PK, workspace_id TEXT NOT NULL, product_id TEXT NOT NULL,
           status TEXT NOT NULL DEFAULT 'queued', template TEXT NOT NULL DEFAULT 'v1',
           output_path TEXT, error TEXT, created_at TEXT)
```

## API

Todas as rotas exigem `Authorization: Bearer <token>`, exceto `GET /api/health` e
`POST /api/auth/login`.

- `GET /api/health` → `{ ok: true, app, version }`
- `POST /api/auth/login` `{ email, password }` → `{ token, user }`
- `POST /api/auth/logout`; `GET /api/auth/me`
- `GET|POST /api/categories`, `PUT|DELETE /api/categories/:id`
- `GET /api/products?q=&category=&platform=&minCommission=&status=`
- `POST /api/products`, `GET|PUT|DELETE /api/products/:id`
- `POST /api/products/import` `{ csv }` → `{ created, skipped, errors[] }`
- `POST /api/products/fetch-link` `{ url }` → `{ name, imageUrl, priceCents }`
- `GET /api/videos` → `{ comingSoon: true, jobs: [], pipeline: [...] }`
- `GET /api/dashboard` → `{ totals: {...}, topCategories: [...], latestProducts: [...] }`
- `GET /api/integrations/shopee` → estado mascarado
- `PUT /api/integrations/shopee` `{ appId, secret?, subId }`
- `POST /api/integrations/shopee/test` → `{ status: 'connected' | 'error', message }`
- `GET /api/shopee/offers?q=&page=&limit=` → `{ mock, offers[] }`
- `POST /api/shopee/link` `{ productUrl }` → `{ shortLink, mock }`

## Integração Shopee

- Endpoint: `https://open-api.affiliate.shopee.com.br/graphql`
- Header: `Authorization: SHA256 Credential=<appId>, Signature=<hex>, Timestamp=<unix>`
- Assinatura: `sha256(appId + timestamp + payload + secret)` em hex minúsculo.
- Consultas: `productOfferV2(keyword, page, limit)` e
  `mutation generateShortLink(input:{originUrl, subIds})`.
- Erros HTTP/GraphQL: mapear para `{ status:'error', message }` sem vazar segredo.
- **Modo demonstração:** sem credenciais, `offers` retorna 5 ofertas fictícias
  determinísticas e `link` retorna `https://s.shopee.com.br/DEMO-<8hex>`, com `mock: true`.
- Credenciais reais exigem conta de afiliado Shopee aprovada (pode levar ~2 semanas).

## Critérios de aceite

1. `npm start` sobe em `http://localhost:3100`; login com admin semeado funciona.
2. CRUD de categorias e produtos via API e UI; filtros e busca funcionam.
3. CSV cria produtos válidos, ignora linhas inválidas e devolve relatório.
4. Colar link preenche nome/imagem quando disponível; falha de rede não derruba a request.
5. Shopee: salvar credenciais → mascaradas; testar → status; ofertas → mock ou reais;
   gerar link → mock ou real; App Secret nunca aparece em resposta.
6. Aba Vídeos mostra "Em breve" e o pipeline, sem erro de console.
7. Dashboard reflete os dados reais.
8. `npm test` verde.
9. Nenhum segredo em log ou arquivo versionado.

## Riscos

- API Shopee pode mudar schema/limites; cliente isolado em `src/shopee.js` para troca fácil.
- `og:` tags nem sempre existem; fallback manual é o caminho.
- OneDrive pode lentificar `node_modules`; aceitável para uso local.
- AGPL do OpenMontage: não usamos código; apenas referência conceitual.
