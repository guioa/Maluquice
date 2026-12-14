const assert = require('node:assert/strict')
const { once } = require('node:events')
const { openDb } = require('../src/db')
const { seed } = require('../src/seed')
const { createApp } = require('../src/app')
const { config } = require('../src/config')

async function main() {
  const db = openDb(':memory:')
  const cfg = {
    ...config,
    encryptionKey: 'smoke-encryption-key',
    seedDemo: false
  }
  seed(db, cfg)

  const app = createApp({ db, config: cfg })
  const server = app.listen(0)
  await once(server, 'listening')
  const baseUrl = `http://127.0.0.1:${server.address().port}`

  try {
    const health = await fetch(`${baseUrl}/api/health`)
    assert.equal(health.status, 200)
    assert.equal((await health.json()).ok, true)

    const login = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: cfg.adminEmail, password: cfg.adminPassword })
    })
    assert.equal(login.status, 200)
    const { token } = await login.json()
    assert.match(token, /^[a-f0-9]{64}$/)
    const auth = { authorization: `Bearer ${token}`, 'content-type': 'application/json' }

    const category = await fetch(`${baseUrl}/api/categories`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ name: 'Smoke', color: '#8B5CF6' })
    })
    assert.equal(category.status, 201)
    const categoryBody = await category.json()

    const product = await fetch(`${baseUrl}/api/products`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({
        name: 'Produto smoke',
        priceCents: 4990,
        commissionPct: 10,
        categoryId: categoryBody.id,
        platform: 'shopee'
      })
    })
    assert.equal(product.status, 201)

    const dashboard = await (await fetch(`${baseUrl}/api/dashboard`, { headers: auth })).json()
    assert.equal(dashboard.totals.products, 1)
    assert.equal(dashboard.totals.categories, 1)

    const videos = await (await fetch(`${baseUrl}/api/videos`, { headers: auth })).json()
    assert.equal(videos.comingSoon, true)

    const integration = await (await fetch(`${baseUrl}/api/integrations/shopee`, { headers: auth })).json()
    assert.equal(integration.secretMasked, '')
    assert.equal(integration.status, 'disconnected')

    console.log('SMOKE OK')
  } finally {
    server.close()
    db.close()
  }
}

main().catch((err) => {
  console.error('SMOKE FALHOU:', err.message)
  process.exit(1)
})
