const { test } = require('node:test')
const assert = require('node:assert/strict')
const { startServer, login } = require('./helpers')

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
