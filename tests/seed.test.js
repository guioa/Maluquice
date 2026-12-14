const { test } = require('node:test')
const assert = require('node:assert/strict')
const { openDb } = require('../src/db')
const { seed } = require('../src/seed')
const { config } = require('../src/config')

test('seed de demonstração cria 5 categorias e 8 produtos só uma vez', () => {
  const db = openDb(':memory:')
  const cfg = { ...config, encryptionKey: 'seed-test-key', seedDemo: true }

  seed(db, cfg)
  const count = (table) => db.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get().total

  assert.equal(count('categories'), 5)
  assert.equal(count('products'), 8)
  assert.equal(count('integrations'), 1)

  seed(db, cfg)
  assert.equal(count('categories'), 5)
  assert.equal(count('products'), 8)

  db.exec('DELETE FROM products')
  seed(db, cfg)
  assert.equal(count('products'), 0, 'catálogo limpo não deve ser re-semeado')

  db.close()
})

test('seedDemo false deixa o catálogo vazio', () => {
  const db = openDb(':memory:')
  const cfg = { ...config, encryptionKey: 'seed-test-key', seedDemo: false }
  seed(db, cfg)
  assert.equal(db.prepare('SELECT COUNT(*) AS total FROM products').get().total, 0)
  db.close()
})
