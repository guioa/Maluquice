const { test } = require('node:test')
const assert = require('node:assert/strict')
const { startServer, login } = require('./helpers')

test('importa csv com BOM, CRLF, aspas e linha inválida', async (t) => {
  const s = await startServer(); t.after(() => s.close())
  const { body } = await login(s.baseUrl)
  const auth = { authorization: `Bearer ${body.token}`, 'content-type': 'application/json' }
  const csv = '\uFEFFname,price,commission_pct,category,platform,url,image\r\n' +
    '"Fone, Bluetooth","R$ 199,90",12.5,Eletrônicos,shopee,https://shopee.com.br/a-i.1.2,https://img/1.jpg\r\n' +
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
  const s = await startServer({
    fetchImpl: fakeFetch,
    lookup: async () => [{ address: '93.184.216.34', family: 4 }]
  }); t.after(() => s.close())
  const { body } = await login(s.baseUrl)
  const auth = { authorization: `Bearer ${body.token}`, 'content-type': 'application/json' }
  const res = await fetch(`${s.baseUrl}/api/products/fetch-link`, {
    method: 'POST', headers: auth, body: JSON.stringify({ url: 'https://loja.example/produto' })
  })
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { name: 'Fone X', imageUrl: 'https://img/x.jpg', priceCents: null })
})
