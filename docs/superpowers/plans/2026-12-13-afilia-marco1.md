# Afilia — Marco 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar o catálogo interno da Afilia com CRUD de produtos/categorias, importação CSV, captura de metadados por link, integração Shopee (real + modo demo) e aba de vídeos em "Em breve".

**Architecture:** Monólito Express 5 servindo uma SPA estática em hash routing. SQLite (`node:sqlite`) com schema multi-tenant (`workspace_id` em tudo) e workspace único semeado. Integrações isoladas em clientes próprios (`shopee`, `linkmeta`) com injeção de `fetch` para testes.

**Tech Stack:** Node.js >= 24, Express 5, `node:sqlite`, HTML/CSS/JS puro, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-13-afilia-marco1-design.md`

## Global Constraints

- Node.js `>= 24`; única dependência de runtime: `express@^5`.
- CommonJS (`"type": "commonjs"`), sem build step no front.
- Dinheiro sempre em **centavos inteiros** na API e no banco.
- Porta padrão **3100** (`PORT` sobrescreve).
- Toda rota exige `Authorization: Bearer <token>`, exceto `GET /api/health` e `POST /api/auth/login`.
- Segredos: AES-256-GCM em repouso, mascarados (`••••abcd`) em qualquer resposta, nunca em log.
- UI e mensagens em pt-BR.
- Windows: rodar npm como `cmd /c npm ...` (PowerShell bloqueia `npm.ps1`).
- Nenhum arquivo de código acima de ~250 linhas; separar por responsabilidade.

## Review Focus

- URL colada apontando para host interno/`file:`/`javascript:` → rejeitar com 400, nunca buscar (SSRF). Teste na Task 5.
- Preço em formato brasileiro (`1.234,56`, `R$ 89,90`, `89.90`) → centavos corretos. Teste na Task 4.
- CSV com BOM, CRLF, campos entre aspas e linhas vazias → não corromper nomes nem duplicar. Teste na Task 5.
- Token expirado/adulterado/inválido → 401 claro, nunca 500. Teste na Task 2.
- Erros da Shopee (401 assinatura, 429 limite, `errors[]` GraphQL) → mensagem amigável, sem vazar Secret. Teste na Task 6.

---

### Task 1: Esqueleto, health e SPA shell

**Files:**
- Create: `package.json`, `.gitignore`, `src/config.js`, `src/app.js`, `server.js`, `public/index.html`, `tests/health.test.js`

**Interfaces:**
- Produces: `createApp({ db, config, fetchImpl }) -> express.App`; `config = { appName, version, port, dbPath, encryptionKey, adminEmail, adminPassword }`

- [ ] **Step 1: Write the failing test**

```js
// tests/health.test.js
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createApp } = require('../src/app')
const { config } = require('../src/config')

test('GET /api/health responde ok', async () => {
  const app = createApp({ db: null, config })
  const server = app.listen(0)
  const { port } = server.address()
  const res = await fetch(`http://127.0.0.1:${port}/api/health`)
  const body = await res.json()
  server.close()
  assert.equal(res.status, 200)
  assert.equal(body.ok, true)
  assert.equal(body.app, 'Afilia')
})

test('GET / serve o shell da SPA', async () => {
  const app = createApp({ db: null, config })
  const server = app.listen(0)
  const { port } = server.address()
  const res = await fetch(`http://127.0.0.1:${port}/`)
  const html = await res.text()
  server.close()
  assert.equal(res.status, 200)
  assert.match(html, /<title>Afilia<\/title>/)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cmd /c npm test`
Expected: FAIL com `Cannot find module '../src/app'`.

- [ ] **Step 3: Implement**

`package.json`: name `afilia`, version `1.0.0`, `main server.js`, `type commonjs`, engines node `>=24`, scripts `start: node server.js`, `dev: node --watch server.js`, `test: node --test tests/`, dependency `express ^5.1.0`.
`.gitignore`: `node_modules/`, `data/`, `.env`, `*.log`.
`src/config.js`: exports `config` com `appName:'Afilia'`, `version:'1.0.0'`, `port: Number(process.env.PORT || 3100)`, `dbPath: process.env.AFILIA_DB || path.join('data','afilia.db')`, `encryptionKey: process.env.AFILIA_ENCRYPTION_KEY || ''`, `adminEmail: process.env.AFILIA_ADMIN_EMAIL || 'admin@afilia.local'`, `adminPassword: process.env.AFILIA_ADMIN_PASSWORD || 'afilia123'`.
`src/app.js`: `createApp({ db, config, fetchImpl = fetch })` cria `express()`, `express.json({ limit:'250kb' })`, rota `GET /api/health` → `{ ok:true, app: config.appName, version: config.version }`, `express.static('public')`, fallback `GET *` → `public/index.html`, error handler JSON.
`server.js`: importa `createApp`/`config`, `app.listen(config.port)`.
`public/index.html`: shell mínimo com `<title>Afilia</title>` e `<div id="app">`.

- [ ] **Step 4: Run test to verify it passes**

Run: `cmd /c npm test`
Expected: PASS (2 testes).

- [ ] **Step 5: Commit**

```bash
git add package.json .gitignore src/config.js src/app.js server.js public/index.html tests/health.test.js
git commit -m "scaffold afilia server, health route and spa shell"
```

---

### Task 2: Banco, schema, auth e seed

**Files:**
- Create: `src/db.js`, `src/auth.js`, `src/seed.js`, `src/routes/auth.js`, `tests/helpers.js`, `tests/auth.test.js`
- Modify: `src/app.js`

**Interfaces:**
- Produces: `openDb(path) -> DatabaseSync`, `applySchema(db)`, `createSession(db, userId) -> token`, `requireAuth(db) -> middleware` (sets `req.user = { id, email, name, role, workspaceId }`), `hashPassword(pw) -> string`, `verifyPassword(pw, stored) -> boolean`, `seed(db, config)`, `createAuthRouter(db)`

- [ ] **Step 1: Write the failing test**

```js
// tests/auth.test.js
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { startServer, login } = require('./helpers')

test('login válido devolve token', async (t) => {
  const s = await startServer(); t.after(() => s.close())
  const { status, body } = await login(s.baseUrl)
  assert.equal(status, 200)
  assert.match(body.token, /^[a-f0-9]{64}$/)
  assert.equal(body.user.email, 'admin@afilia.local')
})

test('senha errada dá 401', async (t) => {
  const s = await startServer(); t.after(() => s.close())
  const res = await fetch(`${s.baseUrl}/api/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'admin@afilia.local', password: 'errada' })
  })
  assert.equal(res.status, 401)
})

test('me exige token válido e rejeita token adulterado', async (t) => {
  const s = await startServer(); t.after(() => s.close())
  const { body } = await login(s.baseUrl)
  const ok = await fetch(`${s.baseUrl}/api/auth/me`, { headers: { authorization: `Bearer ${body.token}` } })
  assert.equal(ok.status, 200)
  const bad = await fetch(`${s.baseUrl}/api/auth/me`, { headers: { authorization: `Bearer ${'0'.repeat(64)}` } })
  assert.equal(bad.status, 401)
  const none = await fetch(`${s.baseUrl}/api/auth/me`)
  assert.equal(none.status, 401)
})

test('logout invalida a sessão', async (t) => {
  const s = await startServer(); t.after(() => s.close())
  const { body } = await login(s.baseUrl)
  const headers = { authorization: `Bearer ${body.token}` }
  assert.equal((await fetch(`${s.baseUrl}/api/auth/logout`, { method: 'POST', headers })).status, 204)
  assert.equal((await fetch(`${s.baseUrl}/api/auth/me`, { headers })).status, 401)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cmd /c node --test tests/auth.test.js`
Expected: FAIL com `Cannot find module './helpers'`.

- [ ] **Step 3: Implement**

`src/db.js`: `openDb(path)` cria diretório, `new DatabaseSync(path)`, `applySchema(db)` com o SQL do spec (PRAGMA foreign_keys = ON; tabelas do design doc, exatamente com os nomes/colunas do spec).
`src/auth.js`: `hashPassword` (scrypt 16 bytes salt, 64 bytes hash, formato `scrypt$<saltHex>$<hashHex>`), `verifyPassword` com `timingSafeEqual`, `createSession` (token `randomBytes(32).toString('hex')`, expira em 7 dias), `requireAuth` lê `Bearer`, busca sessão não expirada, 401 se inválida.
`src/seed.js`: garante workspace `slug='afilia'`, usuário admin com email/senha do config (só insere se não existir).
`src/routes/auth.js`: `POST /login`, `POST /logout` (204), `GET /me`.
`src/app.js`: aceita `db`; monta `/api/auth` e aplica `requireAuth` em `/api` após auth e health.
`tests/helpers.js`: `startServer(options = {})` cria DB temporário (`fs.mkdtempSync`), `openDb`, `seed`, `createApp({ db, config: { ...config, dbPath }, ...options })`, `listen(0)`, retorna `{ baseUrl, db, close }`; `login(baseUrl)` posta credenciais padrão.

- [ ] **Step 4: Run test to verify it passes**

Run: `cmd /c npm test`
Expected: PASS (6 testes).

- [ ] **Step 5: Commit**

```bash
git add src/db.js src/auth.js src/seed.js src/routes/auth.js src/app.js tests/helpers.js tests/auth.test.js
git commit -m "add sqlite schema, scrypt auth and seeded admin"
```

---

### Task 3: Categorias

**Files:**
- Create: `src/routes/categories.js`, `tests/categories.test.js`
- Modify: `src/app.js`

**Interfaces:**
- Consumes: `requireAuth`, `db`
- Produces: `createCategoriesRouter(db)`; categoria `{ id, name, slug, color, productCount }`

- [ ] **Step 1: Write the failing test**

```js
// tests/categories.test.js
test('cria, lista, atualiza e remove categoria', async (t) => {
  const s = await startServer(); t.after(() => s.close())
  const { body } = await login(s.baseUrl)
  const auth = { authorization: `Bearer ${body.token}`, 'content-type': 'application/json' }

  const created = await fetch(`${s.baseUrl}/api/categories`, {
    method: 'POST', headers: auth, body: JSON.stringify({ name: 'Casa & Cozinha', color: '#8B5CF6' })
  })
  assert.equal(created.status, 201)
  const cat = await created.json()
  assert.equal(cat.slug, 'casa-cozinha')

  const list = await (await fetch(`${s.baseUrl}/api/categories`, { headers: auth })).json()
  assert.equal(list.length, 1)
  assert.equal(list[0].productCount, 0)

  const upd = await fetch(`${s.baseUrl}/api/categories/${cat.id}`, {
    method: 'PUT', headers: auth, body: JSON.stringify({ name: 'Cozinha' })
  })
  assert.equal(upd.status, 200)
  assert.equal((await upd.json()).name, 'Cozinha')

  assert.equal((await fetch(`${s.baseUrl}/api/categories/${cat.id}`, { method: 'DELETE', headers: auth })).status, 204)
  assert.equal((await (await fetch(`${s.baseUrl}/api/categories`, { headers: auth })).json()).length, 0)
})

test('nome duplicado no workspace dá 409', async (t) => {
  const s = await startServer(); t.after(() => s.close())
  const { body } = await login(s.baseUrl)
  const auth = { authorization: `Bearer ${body.token}`, 'content-type': 'application/json' }
  const opts = { method: 'POST', headers: auth, body: JSON.stringify({ name: 'Beleza' }) }
  assert.equal((await fetch(`${s.baseUrl}/api/categories`, opts)).status, 201)
  assert.equal((await fetch(`${s.baseUrl}/api/categories`, opts)).status, 409)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cmd /c node --test tests/categories.test.js`
Expected: FAIL 404 nas rotas.

- [ ] **Step 3: Implement**

`createCategoriesRouter(db)`: `GET /` (join count de produtos ativos), `POST /` (valida `name` não vazio, `slugify`, `color` default `#8B5CF6`, 409 em `UNIQUE`), `PUT /:id` (404 se não existir), `DELETE /:id` (seta `products.category_id = NULL` antes de apagar; 204). Todas as queries filtram `workspace_id = req.user.workspaceId`. Montar em `/api/categories` com `requireAuth`.

- [ ] **Step 4: Run test to verify it passes**

Run: `cmd /c npm test`
Expected: PASS (8 testes).

- [ ] **Step 5: Commit**

```bash
git add src/routes/categories.js src/app.js tests/categories.test.js
git commit -m "add categories crud"
```

---

### Task 4: Produtos (CRUD, filtros, preço em centavos)

**Files:**
- Create: `src/routes/products.js`, `src/util.js`, `tests/products.test.js`
- Modify: `src/app.js`

**Interfaces:**
- Produces: `createProductsRouter(db)`; `parsePriceToCents('R$ 1.234,56') -> 123456`; produto `{ id, name, description, priceCents, commissionCents, commissionPct, platform, categoryId, sourceUrl, affiliateUrl, affiliateStatus, images[], status, createdAt, updatedAt }`

- [ ] **Step 1: Write the failing test**

```js
// tests/products.test.js
test('parsePriceToCents entende formatos brasileiros', () => {
  const { parsePriceToCents } = require('../src/util')
  assert.equal(parsePriceToCents('R$ 1.234,56'), 123456)
  assert.equal(parsePriceToCents('89,90'), 8990)
  assert.equal(parsePriceToCents('89.90'), 8990)
  assert.equal(parsePriceToCents('1234'), 123400)
})

test('CRUD e filtros de produtos', async (t) => {
  const s = await startServer(); t.after(() => s.close())
  const { body } = await login(s.baseUrl)
  const auth = { authorization: `Bearer ${body.token}`, 'content-type': 'application/json' }
  const cat = await (await fetch(`${s.baseUrl}/api/categories`, {
    method: 'POST', headers: auth, body: JSON.stringify({ name: 'Eletrônicos' })
  })).json()

  const payload = {
    name: 'Fone Bluetooth', priceCents: 19990, commissionPct: 12.5,
    categoryId: cat.id, platform: 'shopee',
    images: ['https://img.example/1.jpg'], sourceUrl: 'https://shopee.com.br/produto-i.1.2'
  }
  const created = await fetch(`${s.baseUrl}/api/products`, { method: 'POST', headers: auth, body: JSON.stringify(payload) })
  assert.equal(created.status, 201)
  const prod = await created.json()
  assert.equal(prod.affiliateStatus, 'pending')
  assert.deepEqual(prod.images, ['https://img.example/1.jpg'])

  const filtered = await (await fetch(`${s.baseUrl}/api/products?platform=shopee&minCommission=10&q=fone`, { headers: auth })).json()
  assert.equal(filtered.length, 1)
  assert.equal(filtered[0].priceCents, 19990)

  const empty = await (await fetch(`${s.baseUrl}/api/products?platform=hotmart`, { headers: auth })).json()
  assert.equal(empty.length, 0)

  const noName = await fetch(`${s.baseUrl}/api/products`, { method: 'POST', headers: auth, body: JSON.stringify({ priceCents: 1 }) })
  assert.equal(noName.status, 400)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cmd /c node --test tests/products.test.js`
Expected: FAIL `Cannot find module '../src/util'`.

- [ ] **Step 3: Implement**

`src/util.js`: `newId`, `nowIso`, `slugify`, `parsePriceToCents` (remove `R$`/espaços; se tem vírgula, ponto é milhar e vírgula é decimal; senão ponto é decimal), `roundMoney`.
`src/routes/products.js`: `GET /` com filtros `q` (LIKE em name/description), `category`, `platform`, `minCommission` (comparar `commission_pct`), `status` (default `active`), ordenação `created_at DESC`; `POST /` valida `name` (400) e `priceCents >= 0`; `GET/:id`; `PUT/:id`; `DELETE/:id` (204, hard delete). Serializa/parseia `images_json` e mapeia snake→camel. `affiliate_status='ready'` quando `affiliateUrl` vier preenchido.

- [ ] **Step 4: Run test to verify it passes**

Run: `cmd /c npm test`
Expected: PASS (11 testes).

- [ ] **Step 5: Commit**

```bash
git add src/util.js src/routes/products.js src/app.js tests/products.test.js
git commit -m "add products crud with filters and brl price parsing"
```

---

### Task 5: Importação CSV e metadados de link (com proteção SSRF)

**Files:**
- Create: `src/csv.js`, `src/linkmeta.js`, `tests/import.test.js`, `tests/linkmeta.test.js`
- Modify: `src/routes/products.js`, `src/app.js`

**Interfaces:**
- Produces: `parseCsv(text) -> Array<Record<string,string>>` (header obrigatório: `name,price,commission_pct,category,platform,url,image`); `fetchLinkMetadata(url, fetchImpl) -> { name, imageUrl, priceCents }`; `POST /api/products/import { csv } -> { created, skipped, errors[] }`; `POST /api/products/fetch-link { url }`

- [ ] **Step 1: Write the failing test**

```js
// tests/import.test.js
test('importa csv com BOM, CRLF, aspas e linha inválida', async (t) => {
  const s = await startServer(); t.after(() => s.close())
  const { body } = await login(s.baseUrl)
  const auth = { authorization: `Bearer ${body.token}`, 'content-type': 'application/json' }
  const csv = '\uFEFFname,price,commission_pct,category,platform,url,image\r\n' +
    '"Fone, Bluetooth",R$ 199,90,12.5,Eletrônicos,shopee,https://shopee.com.br/a-i.1.2,https://img/1.jpg\r\n' +
    ',10,1,X,shopee,https://shopee.com.br/b,https://img/2.jpg\r\n' +
    'Caneca,25,8,Casa,outra,https://loja/c,https://img/3.jpg\r\n'
  const res = await fetch(`${s.baseUrl}/api/products/import`, { method: 'POST', headers: auth, body: JSON.stringify({ csv }) })
  const out = await res.json()
  assert.equal(res.status, 200)
  assert.equal(out.created, 2)
  assert.equal(out.errors.length, 1)
  const list = await (await fetch(`${s.baseUrl}/api/products`, { headers: auth })).json()
  assert.ok(list.some(p => p.name === 'Fone, Bluetooth' && p.priceCents === 19990))
})

test('fetch-link rejeita host interno e protocolo não http', async (t) => {
  const s = await startServer(); t.after(() => s.close())
  const { body } = await login(s.baseUrl)
  const auth = { authorization: `Bearer ${body.token}`, 'content-type': 'application/json' }
  const bad = ['http://127.0.0.1/x', 'http://localhost/x', 'file:///etc/passwd', 'javascript:alert(1)']
  for (const url of bad) {
    const res = await fetch(`${s.baseUrl}/api/products/fetch-link`, { method: 'POST', headers: auth, body: JSON.stringify({ url }) })
    assert.equal(res.status, 400, url)
  }
})

test('fetch-link extrai og:title e og:image', async (t) => {
  const html = '<html><head><title>T</title><meta property="og:title" content="Fone X"><meta property="og:image" content="https://img/x.jpg"></head></html>'
  const fakeFetch = async () => new Response(html, { status: 200, headers: { 'content-type': 'text/html' } })
  const s = await startServer({ fetchImpl: fakeFetch }); t.after(() => s.close())
  const { body } = await login(s.baseUrl)
  const auth = { authorization: `Bearer ${body.token}`, 'content-type': 'application/json' }
  const res = await fetch(`${s.baseUrl}/api/products/fetch-link`, {
    method: 'POST', headers: auth, body: JSON.stringify({ url: 'https://loja.example/produto' })
  })
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { name: 'Fone X', imageUrl: 'https://img/x.jpg', priceCents: null })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cmd /c node --test tests/import.test.js tests/linkmeta.test.js`
Expected: FAIL (rotas não existem).

- [ ] **Step 3: Implement**

`src/csv.js`: parser de linha com estado de aspas (vírgula dentro de aspas, `""` como escape), remove BOM, normaliza CRLF, ignora linhas vazias; mapeia header→valores.
`src/linkmeta.js`: `assertPublicUrl(url)` aceita só `http:`/`https:`, rejeita hostname `localhost`, `*.localhost`, IPs privados/loopback/link-local (`127.`, `10.`, `192.168.`, `172.16-31.`, `169.254.`, `0.0.0.0`, `::1`); `fetchLinkMetadata` faz `fetchImpl(url, { signal: AbortSignal.timeout(5000), redirect:'follow', headers:{'user-agent':'AfiliaBot/1.0'} })`, lê até 200 KB, extrai `og:title`→`<title>`, `og:image`.
`products.js`: `POST /import` percorre linhas, valida `name` e `price`, resolve categoria por nome (cria se não existir), conta `created/skipped/errors`; `POST /fetch-link` valida URL (400), chama metadata, 502 em falha externa com `{ error: 'Não foi possível ler o link' }`.

- [ ] **Step 4: Run test to verify it passes**

Run: `cmd /c npm test`
Expected: PASS (15 testes).

- [ ] **Step 5: Commit**

```bash
git add src/csv.js src/linkmeta.js src/routes/products.js src/app.js tests/import.test.js tests/linkmeta.test.js
git commit -m "add csv import and og metadata fetch with ssrf guard"
```

---

### Task 6: Criptografia de segredos + cliente Shopee

**Files:**
- Create: `src/crypto.js`, `src/shopee.js`, `tests/crypto.test.js`, `tests/shopee.test.js`

**Interfaces:**
- Produces: `encryptSecret(plain, key) -> string`, `decryptSecret(payload, key) -> string`, `maskSecret(secret) -> '••••abcd'`, `loadEncryptionKey(config) -> string`; `signShopee(appId, timestamp, payload, secret) -> hex`; `createShopeeClient({ appId, secret, subId, fetchImpl, endpoint }) -> { mode, test(), offers({q,page,limit}), generateLink(url) }`

- [ ] **Step 1: Write the failing test**

```js
// tests/shopee.test.js
const crypto = require('node:crypto')
test('signShopee bate com sha256(appId+ts+payload+secret)', () => {
  const { signShopee } = require('../src/shopee')
  const expected = crypto.createHash('sha256').update('123' + '1577836800' + '{"q":1}' + 'segredo').digest('hex')
  assert.equal(signShopee('123', 1577836800, '{"q":1}', 'segredo'), expected)
})

test('client sem credenciais roda em modo demo', async () => {
  const { createShopeeClient } = require('../src/shopee')
  const c = createShopeeClient({ appId: '', secret: '', subId: 's1', fetchImpl: async () => { throw new Error('não deveria chamar') } })
  assert.equal(c.mode, 'demo')
  const { offers } = await c.offers({ q: 'fone', page: 1, limit: 5 })
  assert.equal(offers.length, 5)
  const { shortLink } = await c.generateLink('https://shopee.com.br/x-i.1.2')
  assert.match(shortLink, /^https:\/\/s\.shopee\.com\.br\/DEMO-[a-f0-9]{8}$/)
})

test('client com credenciais assina e parseia GraphQL', async () => {
  const calls = []
  const fakeFetch = async (url, init) => {
    calls.push({ url, init })
    const q = JSON.parse(init.body).query
    if (q.includes('productOfferV2')) return new Response(JSON.stringify({ data: { productOfferV2: { nodes: [{ itemId: 9, productName: 'Fone', priceMin: '199.90', commissionRate: '12.5', imageUrl: 'https://img/9.jpg', offerLink: 'https://s.shopee/9' }] } } }))
    return new Response(JSON.stringify({ data: { generateShortLink: { shortLink: 'https://s.shopee.com.br/abc' } } }))
  }
  const c = createShopeeClient({ appId: '123', secret: 'seg', subId: 's1', fetchImpl: fakeFetch, endpoint: 'https://open-api.affiliate.shopee.com.br/graphql' })
  const { offers } = await c.offers({ q: 'fone', page: 1, limit: 1 })
  assert.equal(offers[0].priceCents, 19990)
  assert.match(calls[0].init.headers.authorization, /^SHA256 Credential=123, Signature=[a-f0-9]{64}, Timestamp=\d+$/)
  const link = await c.generateLink('https://shopee.com.br/x-i.1.2')
  assert.equal(link.shortLink, 'https://s.shopee.com.br/abc')
})

test('erro 429 vira mensagem amigável e não vaza secret', async () => {
  const fakeFetch = async () => new Response('{}', { status: 429 })
  const c = createShopeeClient({ appId: '123', secret: 'SUPERSECRET', fetchImpl: fakeFetch })
  await assert.rejects(() => c.offers({ q: 'x', page: 1, limit: 1 }), (err) => {
    assert.match(err.message, /limite/i)
    assert.ok(!err.message.includes('SUPERSECRET'))
    return true
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cmd /c node --test tests/shopee.test.js`
Expected: FAIL `Cannot find module '../src/shopee'`.

- [ ] **Step 3: Implement**

`src/crypto.js`: AES-256-GCM, chave derivada com `scryptSync(key, 'afilia-salt', 32)`, payload `v1:<ivB64>:<tagB64>:<cipherB64>`; `maskSecret` mostra últimos 4; `loadEncryptionKey(config)` usa `config.encryptionKey` quando presente, senão lê/gera `data/.key` (32 bytes hex, `chmod 600`) na primeira execução.
`src/shopee.js`: constantes de endpoint e queries GraphQL; `signShopee` conforme teste; `createShopeeClient` valida `appId && secret` para `mode='live'`, senão `'demo'`; `request(payload)` monta header `SHA256 Credential=..., Signature=..., Timestamp=...` com `body` JSON exato usado na assinatura; status 401→`Erro de autenticação com a Shopee`, 429→`Limite de requisições da Shopee atingido`, `errors[]`→primeira mensagem; `offers` mapeia `priceMin`→centavos, `commissionRate`→número, mantém 5 ofertas demo determinísticas; `generateLink` usa `subIds:[subId]` (até 5), modo demo devolve `DEMO-<8hex>`.

- [ ] **Step 4: Run test to verify it passes**

Run: `cmd /c npm test`
Expected: PASS (19 testes).

- [ ] **Step 5: Commit**

```bash
git add src/crypto.js src/shopee.js tests/crypto.test.js tests/shopee.test.js
git commit -m "add aes-gcm secret storage and shopee affiliate client"
```

---

### Task 7: Rotas de integração Shopee

**Files:**
- Create: `src/routes/integrations.js`, `tests/integrations.test.js`
- Modify: `src/app.js`

**Interfaces:**
- Consumes: `createShopeeClient`, `encryptSecret`, `decryptSecret`, `maskSecret`
- Produces: `createIntegrationsRouter(db, { fetchImpl, config })`; rotas `GET/PUT /api/integrations/shopee`, `POST /api/integrations/shopee/test`, `GET /api/shopee/offers`, `POST /api/shopee/link`

- [ ] **Step 1: Write the failing test**

```js
// tests/integrations.test.js
test('salva credenciais mascaradas e testa conexão', async (t) => {
  const fakeFetch = async () => new Response(JSON.stringify({ data: { productOfferV2: { nodes: [] } } }))
  const s = await startServer({ fetchImpl: fakeFetch }); t.after(() => s.close())
  const { body } = await login(s.baseUrl)
  const auth = { authorization: `Bearer ${body.token}`, 'content-type': 'application/json' }

  const put = await fetch(`${s.baseUrl}/api/integrations/shopee`, {
    method: 'PUT', headers: auth, body: JSON.stringify({ appId: '18300000000', secret: 'SEGREDO1234', subId: 'afilia' })
  })
  assert.equal(put.status, 200)
  const saved = await put.json()
  assert.equal(saved.status, 'connected')
  assert.equal(saved.secretMasked, '••••1234')
  assert.ok(!JSON.stringify(saved).includes('SEGREDO'))

  const test = await fetch(`${s.baseUrl}/api/integrations/shopee/test`, { method: 'POST', headers: auth })
  assert.equal(test.status, 200)
  assert.equal((await test.json()).status, 'connected')
})

test('sem credenciais, ofertas e link vêm do modo demo', async (t) => {
  const s = await startServer(); t.after(() => s.close())
  const { body } = await login(s.baseUrl)
  const auth = { authorization: `Bearer ${body.token}`, 'content-type': 'application/json' }
  const offers = await (await fetch(`${s.baseUrl}/api/shopee/offers?q=fone`, { headers: auth })).json()
  assert.equal(offers.mock, true)
  assert.equal(offers.offers.length, 5)
  const link = await (await fetch(`${s.baseUrl}/api/shopee/link`, { method: 'POST', headers: auth, body: JSON.stringify({ productUrl: 'https://shopee.com.br/x-i.1.2' }) })).json()
  assert.equal(link.mock, true)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cmd /c node --test tests/integrations.test.js`
Expected: FAIL 404.

- [ ] **Step 3: Implement**

`createIntegrationsRouter`: `GET` devolve `{ provider:'shopee', appId, secretMasked, subId, status, lastCheckedAt }` (sem secret); `PUT` upsert criptografando secret quando enviado (vazio mantém o anterior), `status='connected'` se appId+secret; `POST /test` chama `client.test()` (executa `offers` com limite 1), atualiza `last_checked_at`/`status`, devolve `{ status, message }`; `GET /api/shopee/offers` e `POST /api/shopee/link` montam client a partir do banco e delegam; 502 com mensagem amigável em erro. `link` aceita `{ productId }` (lê `source_url` e grava `affiliate_url`, `affiliate_status='ready'`) ou `{ productUrl }`.

- [ ] **Step 4: Run test to verify it passes**

Run: `cmd /c npm test`
Expected: PASS (21 testes).

- [ ] **Step 5: Commit**

```bash
git add src/routes/integrations.js src/app.js tests/integrations.test.js
git commit -m "add shopee integration routes with masked secrets"
```

---

### Task 8: Vídeos ("Em breve") e dashboard

**Files:**
- Create: `src/routes/videos.js`, `src/routes/dashboard.js`, `tests/videos.test.js`, `tests/dashboard.test.js`
- Modify: `src/app.js`

**Interfaces:**
- Produces: `createVideosRouter(db)`, `createDashboardRouter(db)`; `GET /api/videos -> { comingSoon:true, jobs:[], pipeline:[{id,name,status}] }`; `GET /api/dashboard -> { totals:{products,activeProducts,categories,videos}, topCategories:[{name,count,color}], latestProducts:[...] }`

- [ ] **Step 1: Write the failing test**

```js
// tests/videos.test.js
test('aba de vídeos anuncia em breve e lista pipeline', async (t) => {
  const s = await startServer(); t.after(() => s.close())
  const { body } = await login(s.baseUrl)
  const auth = { authorization: `Bearer ${body.token}` }
  const res = await fetch(`${s.baseUrl}/api/videos`, { headers: auth })
  const out = await res.json()
  assert.equal(res.status, 200)
  assert.equal(out.comingSoon, true)
  assert.deepEqual(out.jobs, [])
  assert.deepEqual(out.pipeline.map(p => p.id), ['catalog', 'videos', 'publish'])
})

// tests/dashboard.test.js
test('dashboard soma produtos e categorias reais', async (t) => {
  const s = await startServer(); t.after(() => s.close())
  const { body } = await login(s.baseUrl)
  const auth = { authorization: `Bearer ${body.token}`, 'content-type': 'application/json' }
  await fetch(`${s.baseUrl}/api/products`, { method: 'POST', headers: auth, body: JSON.stringify({ name: 'A', priceCents: 100 }) })
  await fetch(`${s.baseUrl}/api/products`, { method: 'POST', headers: auth, body: JSON.stringify({ name: 'B', priceCents: 200 }) })
  const dash = await (await fetch(`${s.baseUrl}/api/dashboard`, { headers: auth })).json()
  assert.equal(dash.totals.products, 2)
  assert.equal(dash.totals.videos, 0)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cmd /c node --test tests/videos.test.js tests/dashboard.test.js`
Expected: FAIL 404.

- [ ] **Step 3: Implement**

`videos.js`: lê `video_jobs` do workspace, devolve `comingSoon: true` e pipeline fixo `[{id:'catalog',name:'Catálogo',status:'done'},{id:'videos',name:'Vídeos',status:'soon'},{id:'publish',name:'Publicados',status:'soon'}]`.
`dashboard.js`: agrega `COUNT(*)` de produtos/ativos/categorias, `COUNT(*)` de video_jobs, top 5 categorias por produtos com cor, últimos 6 produtos.

- [ ] **Step 4: Run test to verify it passes**

Run: `cmd /c npm test`
Expected: PASS (23 testes).

- [ ] **Step 5: Commit**

```bash
git add src/routes/videos.js src/routes/dashboard.js src/app.js tests/videos.test.js tests/dashboard.test.js
git commit -m "add coming-soon videos endpoint and dashboard aggregates"
```

---

### Task 9: Shell visual, login e roteador

**Files:**
- Create: `public/css/app.css`, `public/js/api.js`, `public/js/router.js`, `public/js/app.js`
- Modify: `public/index.html`
- Test: verificação manual no navegador (sem teste automatizado de UI)

**Interfaces:**
- Produces: `api.get/post/put/del(path, body)` com token em `localStorage.afilia_token`; `router.register(path, render)`; `router.start()`; `mountLayout()` com sidebar

- [ ] **Step 1: Implementar tokens e shell**

`app.css`: variáveis do spec (`--bg`, `--surface`, `--violet` etc.), reset, layout `grid-template-columns: 232px 1fr`, sidebar com logo "Afilia", links (Dashboard, Produtos, Categorias, Vídeos, Integrações, Configurações), topbar com busca e avatar, cards glass, botões primário (gradiente violeta→ciano), inputs escuros, badges, tabela de produtos, modal.
`index.html`: `<title>Afilia</title>`, `<link rel="stylesheet" href="/css/app.css">`, `<div id="app"></div>`, `<script src="/js/app.js"></script>`.
`api.js`: wrapper de `fetch` com `Authorization`, tratamento 401 → limpa token e volta ao login, erros `{ error }`.
`app.js`: se não há token, renderiza login (card central, email/senha, erro inline); se há, monta layout e roteia por hash (`#/dashboard`, `#/produtos`, `#/categorias`, `#/videos`, `#/integracoes`, `#/configuracoes`); dashboards placeholder até as views.
`router.js`: mapa de rotas + `hashchange`.

- [ ] **Step 2: Verify manually**

Run: `cmd /c npm start` e abrir `http://localhost:3100`.
Expected: tela de login escura com glow; login `admin@afilia.local` / `afilia123` entra no shell com sidebar e topbar; console sem erros.

- [ ] **Step 3: Commit**

```bash
git add public/index.html public/css/app.css public/js/api.js public/js/router.js public/js/app.js
git commit -m "add dark shell, login screen and hash router"
```

---

### Task 10: Views de dashboard, produtos e categorias

**Files:**
- Create: `public/js/views/dashboard.js`, `public/js/views/products.js`, `public/js/views/categories.js`
- Modify: `public/js/app.js`
- Test: verificação manual (API já testada nas tasks 3, 4, 8)

**Interfaces:**
- Consumes: `api`, `router`, classes CSS da Task 9
- Produces: `renderDashboard(root)`, `renderProducts(root)`, `renderCategories(root)`

- [ ] **Step 1: Implementar dashboard**

Stat cards (Produtos, Ativos, Categorias, Vídeos), gráfico de barras SVG das top categorias, lista de últimos produtos, pipeline Produtos→Vídeos→Publicados.

- [ ] **Step 2: Implementar produtos**

Grid de cards com imagem (ou placeholder com inicial), nome, preço em BRL, comissão, badge de plataforma e categoria; barra de busca + selects de categoria/plataforma + comissão mínima; botão "Novo produto" abre modal com formulário (nome, descrição, preço, comissão, categoria, plataforma, link, imagens por URL, botão "Buscar dados do link" chamando `/api/products/fetch-link`); ações editar/arquivar.

- [ ] **Step 3: Implementar categorias**

Lista em cards com contagem, modal criar/editar (nome + cor), confirmar remoção.

- [ ] **Step 4: Verify manually**

Run: `cmd /c npm start`, login, criar categoria, criar produto via modal, filtrar, editar, arquivar.
Expected: dados persistem após reload; nenhum erro no console.

- [ ] **Step 5: Commit**

```bash
git add public/js/views public/js/app.js
git commit -m "add dashboard, products and categories views"
```

---

### Task 11: Views de vídeos, integrações e configurações

**Files:**
- Create: `public/js/views/videos.js`, `public/js/views/integrations.js`, `public/js/views/settings.js`
- Modify: `public/js/app.js`
- Test: verificação manual (API testada nas tasks 7, 8)

**Interfaces:**
- Produces: `renderVideos(root)`, `renderIntegrations(root)`, `renderSettings(root)`

- [ ] **Step 1: Implementar aba Vídeos**

Pipeline visual com 3 etapas (Catálogo concluído, Vídeos "em breve", Publicados "em breve"), card central "Geração de vídeos em breve" explicando o marco 2, lista vazia com estado vazio ilustrado. Nenhum botão quebrado.

- [ ] **Step 2: Implementar integrações**

Card Shopee: status (Conectado/Modo demonstração), campos App ID, Secret (placeholder mascarado), subId, salvar, testar conexão, busca de ofertas com grid de resultados e botão "Usar produto" (cria produto a partir da oferta), gerador de link por URL. Aviso de que credenciais exigem conta aprovada e levam até 2 semanas.

- [ ] **Step 3: Implementar configurações**

Nome do workspace, subId padrão, informação de plano (free, sem cobrança), botão sair.

- [ ] **Step 4: Verify manually**

Run: `cmd /c npm start`; abrir `#/videos` (sem erros, texto "em breve"); `#/integracoes` salvar credenciais fake e ver mascaramento; buscar ofertas no modo demo; `#/configuracoes`.
Expected: fluxo completo sem erro de console.

- [ ] **Step 5: Commit**

```bash
git add public/js/views public/js/app.js
git commit -m "add videos, integrations and settings views"
```

---

### Task 12: Seed de demonstração, README e smoke final

**Files:**
- Modify: `src/seed.js`, `README.md` (create), `scripts/smoke.js` (create), `server.js`

**Interfaces:**
- Produces: `seed(db, config)` idempotente que cria 5 categorias, 8 produtos demo e 1 integração desconectada quando não há dados

- [ ] **Step 1: Implementar seed de demonstração**

Categorias: Eletrônicos, Casa & Cozinha, Beleza, Moda, Fitness. Produtos com imagens placeholder (via `https://picsum.photos/seed/afilia-N/600/600`), preços/comissões variados, `platform` misto (`shopee`, `hotmart`, `outra`). Não semear se já existir produto no workspace.

- [ ] **Step 2: Criar README**

Como rodar (`cmd /c npm install`, `cmd /c npm start`, porta 3100), credenciais demo, variáveis de ambiente, como conectar a Shopee (passo a passo `affiliate.shopee.com.br/open_api`), o que está pronto e o que é "em breve", estrutura de pastas.

- [ ] **Step 3: Criar smoke script**

`scripts/smoke.js`: sobe app em porta efêmera, faz login, cria categoria e produto, busca dashboard, chama `/api/videos`, imprime `SMOKE OK` e encerra com código 0; erro encerra com 1.

- [ ] **Step 4: Verificar tudo**

Run: `cmd /c npm test`
Expected: PASS (23 testes).
Run: `cmd /c node scripts/smoke.js`
Expected: `SMOKE OK`.

- [ ] **Step 5: Commit**

```bash
git add src/seed.js server.js README.md scripts/smoke.js
git commit -m "add demo seed, readme and smoke test"
```

---

### Task 13: Revisão final do marco

- [ ] Rodar `cmd /c npm test` e `cmd /c node scripts/smoke.js` (evidência no relatório).
- [ ] Abrir `http://localhost:3100` no navegador e percorrer: login → dashboard → criar produto → filtrar → vídeos (em breve) → integrações (modo demo) → configurações.
- [ ] Conferir que nenhum segredo aparece em `GET /api/integrations/shopee`, logs ou git (`git grep -i secret`).
- [ ] Invocar `superpowers:requesting-code-review` para revisão do branch inteiro.
- [ ] Commit final de ajustes, se houver.
