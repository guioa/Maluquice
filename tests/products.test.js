const { test } = require('node:test')
const assert = require('node:assert/strict')
const { startServer, login } = require('./helpers')

test('parsePriceToCents entende formatos brasileiros', () => {
  const { parsePriceToCents } = require('../src/util')
  assert.equal(parsePriceToCents('R$ 1.234,56'), 123456)
  assert.equal(parsePriceToCents('89,90'), 8990)
  assert.equal(parsePriceToCents('89.90'), 8990)
  assert.equal(parsePriceToCents('1234'), 123400)
  assert.equal(parsePriceToCents('1.234'), 123400)
  assert.equal(parsePriceToCents('1.234.567'), 123456700)
  assert.equal(parsePriceToCents('1,234.56'), 123456)
  assert.equal(parsePriceToCents('R$ 12.345,67'), 1234567)
})

test('rejeita preço e comissão inválidos no CRUD', async (t) => {
  const s = await startServer(); t.after(() => s.close())
  const { body } = await login(s.baseUrl)
  const auth = { authorization: `Bearer ${body.token}`, 'content-type': 'application/json' }
  const post = (payload) => fetch(`${s.baseUrl}/api/products`, {
    method: 'POST', headers: auth, body: JSON.stringify(payload)
  })

  assert.equal((await post({ name: 'Negativo', priceCents: -1 })).status, 400)
  assert.equal((await post({ name: 'Texto', priceCents: 'abc' })).status, 400)
  assert.equal((await post({ name: 'Comissão', priceCents: 100, commissionPct: 150 })).status, 400)
  assert.equal((await post({ name: 'Sem preço' })).status, 201)

  const created = await (await post({ name: 'Válido', priceCents: 100 })).json()
  const put = (payload) => fetch(`${s.baseUrl}/api/products/${created.id}`, {
    method: 'PUT', headers: auth, body: JSON.stringify(payload)
  })
  assert.equal((await put({ priceCents: -5 })).status, 400)
  assert.equal((await put({ priceCents: 'x' })).status, 400)
  assert.equal((await put({ commissionPct: -1 })).status, 400)
})

test('importação rejeita linhas com preço inválido e não grava nada', async (t) => {
  const s = await startServer(); t.after(() => s.close())
  const { body } = await login(s.baseUrl)
  const auth = { authorization: `Bearer ${body.token}`, 'content-type': 'application/json' }
  const csv = 'name,price,commission_pct\nNegativo,-10,5\nTexto,abc,5\nOk,10,5\n'

  const res = await fetch(`${s.baseUrl}/api/products/import`, {
    method: 'POST', headers: auth, body: JSON.stringify({ csv })
  })
  const out = await res.json()
  assert.equal(out.created, 1)
  assert.equal(out.errors.length, 2)

  const list = await (await fetch(`${s.baseUrl}/api/products`, { headers: auth })).json()
  assert.deepEqual(list.map((p) => p.name), ['Ok'])
  assert.equal(list[0].priceCents, 1000)
})

test('não aceita categoria de outro workspace e não conta produto alheio', async (t) => {
  const s = await startServer(); t.after(() => s.close())
  const { body } = await login(s.baseUrl)
  const auth = { authorization: `Bearer ${body.token}`, 'content-type': 'application/json' }
  const own = await (await fetch(`${s.baseUrl}/api/categories`, {
    method: 'POST', headers: auth, body: JSON.stringify({ name: 'Minha' })
  })).json()

  const now = new Date().toISOString()
  s.db.prepare('INSERT INTO workspaces (id, name, slug, plan, created_at) VALUES (?, ?, ?, ?, ?)')
    .run('ws-foreign', 'Outro', 'outro', 'free', now)
  s.db.prepare('INSERT INTO categories (id, workspace_id, name, slug, color, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run('cat-foreign', 'ws-foreign', 'Alheia', 'alheia', '#fff', now)
  s.db.prepare(
    `INSERT INTO products (id, workspace_id, category_id, name, description, price_cents,
       commission_cents, commission_pct, platform, source_url, affiliate_url,
       affiliate_status, images_json, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, '', 100, 0, 0, 'outra', '', '', 'pending', '[]', 'active', ?, ?)`
  ).run('product-foreign', 'ws-foreign', own.id, 'Alheio', now, now)

  const foreign = await fetch(`${s.baseUrl}/api/products`, {
    method: 'POST', headers: auth,
    body: JSON.stringify({ name: 'Invasor', categoryId: 'cat-foreign' })
  })
  assert.equal(foreign.status, 400)

  const categories = await (await fetch(`${s.baseUrl}/api/categories`, { headers: auth })).json()
  assert.equal(categories.find((category) => category.id === own.id).productCount, 0)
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
