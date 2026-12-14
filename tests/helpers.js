const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { openDb } = require('../src/db')
const { seed } = require('../src/seed')
const { createApp } = require('../src/app')
const { config } = require('../src/config')

async function startServer(options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'afilia-test-'))
  const dbPath = path.join(dir, 'test.db')
  const db = openDb(dbPath)
  const cfg = {
    ...config,
    dbPath,
    encryptionKey: 'test-encryption-key',
    seedDemo: false,
    ...(options.config || {})
  }
  seed(db, cfg)
  const app = createApp({ db, config: cfg, fetchImpl: options.fetchImpl, lookup: options.lookup })
  const server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  const { port } = server.address()
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    db,
    config: cfg,
    close() {
      server.close()
      db.close()
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
}

async function login(baseUrl, email = config.adminEmail, password = config.adminPassword) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password })
  })
  return { status: res.status, body: await res.json() }
}

module.exports = { startServer, login }
