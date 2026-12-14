const { test } = require('node:test')
const assert = require('node:assert/strict')
const { startServer, login } = require('./helpers')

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

test('gerar link para um produto salva o link de afiliado', async (t) => {
  const s = await startServer(); t.after(() => s.close())
  const { body } = await login(s.baseUrl)
  const auth = { authorization: `Bearer ${body.token}`, 'content-type': 'application/json' }
  const product = await (await fetch(`${s.baseUrl}/api/products`, {
    method: 'POST', headers: auth,
    body: JSON.stringify({ name: 'Caneca', priceCents: 2500, sourceUrl: 'https://shopee.com.br/caneca-i.1.2', platform: 'shopee' })
  })).json()
  const res = await fetch(`${s.baseUrl}/api/shopee/link`, {
    method: 'POST', headers: auth, body: JSON.stringify({ productId: product.id })
  })
  assert.equal(res.status, 200)
  const out = await res.json()
  assert.match(out.shortLink, /^https:\/\/s\.shopee\.com\.br\//)
  const updated = await (await fetch(`${s.baseUrl}/api/products/${product.id}`, { headers: auth })).json()
  assert.equal(updated.affiliateUrl, out.shortLink)
  assert.equal(updated.affiliateStatus, 'ready')
})
