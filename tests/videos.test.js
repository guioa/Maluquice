const { test } = require('node:test')
const assert = require('node:assert/strict')
const { startServer, login } = require('./helpers')

test('aba de vídeos anuncia em breve e lista pipeline', async (t) => {
  const s = await startServer(); t.after(() => s.close())
  const { body } = await login(s.baseUrl)
  const auth = { authorization: `Bearer ${body.token}` }
  const res = await fetch(`${s.baseUrl}/api/videos`, { headers: auth })
  const out = await res.json()
  assert.equal(res.status, 200)
  assert.equal(out.comingSoon, true)
  assert.deepEqual(out.jobs, [])
  assert.deepEqual(out.pipeline.map(p => p.id), ['catalog', 'videos', 'publish'])
})
