const { test } = require('node:test')
const assert = require('node:assert/strict')
const { startServer, login } = require('./helpers')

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
