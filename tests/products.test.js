const { test } = require('node:test')
const assert = require('node:assert/strict')
const { startServer, login } = require('./helpers')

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
