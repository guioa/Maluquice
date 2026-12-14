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
    method: 'POST',
    headers: { 'content-type': 'application/json' },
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
