const { test } = require('node:test')
const assert = require('node:assert/strict')
const { assertPublicUrl, parseOpenGraph } = require('../src/linkmeta')

test('assertPublicUrl aceita http(s) público', () => {
  assert.equal(assertPublicUrl('https://shopee.com.br/produto-i.1.2'), 'https://shopee.com.br/produto-i.1.2')
})

test('assertPublicUrl bloqueia loopback, faixas privadas e protocolos', () => {
  const blocked = [
    'http://127.0.0.1/x',
    'http://10.0.0.5/x',
    'http://192.168.1.1/x',
    'http://172.20.0.1/x',
    'http://169.254.169.254/latest/meta-data',
    'http://localhost:3000/x',
    'http://app.localhost/x',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'ftp://example.com/x'
  ]
  for (const url of blocked) {
    assert.throws(() => assertPublicUrl(url), /URL/, url)
  }
})

test('parseOpenGraph cai para title e lê preço', () => {
  const html = '<title>Loja</title><meta property="product:price:amount" content="129,90">'
  assert.deepEqual(parseOpenGraph(html), { name: 'Loja', imageUrl: null, priceCents: 12990 })
})
