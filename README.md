# Afilia

Catálogo interno de produtos de afiliado e base do estúdio de vídeos verticais.

**Marco 1 (este repositório):** catálogo completo, categorias, importação por CSV e por link, integração com a Shopee (ofertas + links de afiliado) e a aba de vídeos com estado “em breve”. A geração de vídeos fica para o marco 2.

O app é de uso interno (um operador por workspace), em português, com tema escuro.

## Stack

- Node.js ≥ 24 (usa `node:sqlite` nativo, sem ORM)
- Express 5
- SPA em HTML/CSS/JS vanilla com roteamento por hash
- Testes com `node:test`
- SQLite em `data/afilia.db`

## Rodando

```bash
cmd /c npm install
cmd /c npm start
```

Abra **http://localhost:3100**.

> No Windows, se `npm` for bloqueado pela política de execução do PowerShell, use `cmd /c npm ...` como acima.

Por padrão o servidor escuta apenas em `127.0.0.1` (localhost). Para acessar de outra máquina na rede, defina `AFILIA_HOST=0.0.0.0` **e** uma senha de admin própria em `AFILIA_ADMIN_PASSWORD` antes de iniciar. O login tem limite de 10 tentativas por IP a cada 15 minutos.

### Acesso de demonstração

- E-mail: `admin@afilia.local`
- Senha: `afilia123`

Na primeira execução o banco é criado em `data/afilia.db`, com um workspace, o usuário admin e um catálogo de demonstração (5 categorias e 8 produtos). O catálogo demo é semeado uma única vez: se você apagar os produtos, ele não volta no próximo start. Para começar vazio desde o início:

```bash
set AFILIA_SEED_DEMO=0
cmd /c npm start
```

## Variáveis de ambiente

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `PORT` | `3100` | Porta HTTP |
| `AFILIA_HOST` | `127.0.0.1` | Interface de escuta (`0.0.0.0` expõe na rede) |
| `AFILIA_DB` | `data/afilia.db` | Caminho do banco SQLite |
| `AFILIA_ENCRYPTION_KEY` | gerada em `data/.key` | Chave usada no AES-256-GCM dos segredos |
| `AFILIA_ADMIN_EMAIL` | `admin@afilia.local` | E-mail do admin criado no primeiro start |
| `AFILIA_ADMIN_PASSWORD` | `afilia123` | Senha do admin criado no primeiro start |
| `AFILIA_SEED_DEMO` | `1` | Use `0` para não semear o catálogo de demonstração |

Se `AFILIA_ENCRYPTION_KEY` não for definida, uma chave é gerada e salva em `data/.key` (fora do git). Sem essa chave, os segredos salvos não podem ser descriptografados.

## O que já funciona

- Login com sessão por bearer token (7 dias), senha com scrypt
- Dashboard com totais, top categorias, últimos produtos e pipeline
- CRUD de categorias com cor e contagem de produtos
- CRUD de produtos com filtros (busca, categoria, plataforma, comissão mínima), preço em reais (centavos no banco) e imagens
- Importação de produtos por CSV (aceita BOM, CRLF, aspas e preços no formato brasileiro)
- “Buscar dados do link”: lê `og:title`, `og:image` e preço de uma página pública, com bloqueio de URLs internas (SSRF)
- Geração de link de afiliado da Shopee por produto ou por URL
- Busca de ofertas da Shopee e envio de uma oferta direto para o catálogo
- Integração Shopee com segredo criptografado e sempre mascarado na API
- Aba Vídeos com estado “em breve” e pipeline, sem ações quebradas

## O que fica para o marco 2

- Motor de geração de vídeos verticais 9:16 (roteiro, narração, legendas, FFmpeg)
- Fila de renderização e armazenamento dos arquivos
- Publicação/exportação para redes sociais
- Billing (o plano é apenas informativo neste marco)

## Conectando a Shopee

1. Acesse **https://affiliate.shopee.com.br/open_api** com a conta de afiliado aprovada.
2. Solicite acesso à Open API. A aprovação pode levar até 2 semanas.
3. Copie o **App ID** e o **Secret**.
4. No Afilia, abra **Integrações → Shopee**, informe App ID, Secret e, se quiser, um Sub ID.
5. Clique em **Salvar credenciais** e depois em **Testar conexão**.

Sem credenciais, a integração funciona em **modo demonstração**: a busca de ofertas devolve 5 produtos fictícios e os links gerados têm o formato `https://s.shopee.com.br/DEMO-xxxxxxxx`. Nada é enviado para a Shopee.

Detalhes técnicos:

- Endpoint: `https://open-api.affiliate.shopee.com.br/graphql`
- Autenticação: `SHA256 Credential=<appId>, Signature=<sha256(appId + timestamp + payload + secret)>, Timestamp=<unix>`
- Consultas: `productOfferV2` (ofertas) e `generateShortLink` (link curto)
- O secret é gravado com AES-256-GCM; `GET /api/integrations/shopee` devolve apenas `••••1234`

## Importando CSV

Cabeçalho esperado:

```csv
name,price,commission_pct,category,platform,url,image
"Fone, Bluetooth","R$ 199,90",12.5,Eletrônicos,shopee,https://shopee.com.br/produto-i.1.2,https://exemplo/img.jpg
```

- A primeira linha é o cabeçalho.
- Campos com vírgula precisam estar entre aspas (padrão CSV).
- Categorias inexistentes são criadas automaticamente.
- Linhas sem nome ou sem preço são reportadas no resultado da importação e ignoradas.

## Testes

```bash
cmd /c npm test
cmd /c node scripts/smoke.js
```

- `npm test` roda a suíte em `tests/` (auth, categorias, produtos, importação, SSRF, criptografia, Shopee, integrações, dashboard, vídeos e seed).
- `scripts/smoke.js` sobe o app em uma porta efêmera, faz login, cria categoria e produto, consulta dashboard e vídeos e imprime `SMOKE OK`.

## Estrutura

```
server.js                 entrada da aplicação
src/
  app.js                  cria o Express e monta as rotas
  config.js               configuração por ambiente
  db.js                   schema SQLite
  seed.js                 workspace, admin e catálogo demo
  auth.js                 scrypt, sessões e middleware
  crypto.js               AES-256-GCM para segredos
  csv.js                  parser CSV
  linkmeta.js             Open Graph + proteção SSRF
  shopee.js               cliente da Open API (live + demo)
  routes/                 auth, categorias, produtos, integrações, dashboard, vídeos
public/
  index.html
  css/app.css
  js/                     api, router, shell e views
tests/                    suíte node:test
scripts/smoke.js          verificação ponta a ponta
docs/superpowers/         design e plano do marco 1
```

## Notas

- Valores monetários são armazenados em centavos (`price_cents`); a UI formata em BRL.
- Todas as tabelas têm `workspace_id`, então o modelo já nasceu multi-tenant, mesmo com um workspace só.
- Integrações que dependem de link/API externa estão prontas para receber as credenciais reais; nenhum botão depende de dado fictício escondido.
