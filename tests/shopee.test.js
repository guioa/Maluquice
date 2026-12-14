const { test } = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const { signShopee, createShopeeClient } = require('../src/shopee')

test('signShopee bate com sha256(appId+ts+payload+secret)', () => {
  const expected = crypto.createHash('sha256').update('123' + '1577836800' + '{"q":1}' + 'segredo').digest('hex')
  assert.equal(signShopee('123', 1577836800, '{"q":1}', 'segredo'), expected)
})

test('client sem credenciais roda em modo demo', async () => {
  const c = createShopeeClient({ appId: '', secret: '', subId: 's1', fetchImpl: async () => { throw new Error('não deveria chamar') } })
  assert.equal(c.mode, 'demo')
  const { offers } = await c.offers({ q: 'fone', page: 1, limit: 5 })
  assert.equal(offers.length, 5)
  assert.ok(offers.every((offer) => typeof offer.name === 'string' && offer.name.length > 0))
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

test('timeout da Shopee vira mensagem amigável', async () => {
  const fakeFetch = async () => {
    const err = new Error('The operation was aborted')
    err.name = 'AbortError'
    throw err
  }
  const c = createShopeeClient({ appId: '123', secret: 'seg', fetchImpl: fakeFetch })
  await assert.rejects(() => c.offers({ q: 'x', page: 1, limit: 1 }), /demor|tempo/i)
})
