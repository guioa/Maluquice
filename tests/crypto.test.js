const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { encryptSecret, decryptSecret, maskSecret, loadEncryptionKey } = require('../src/crypto')

const KEY = 'test-key-for-crypto'

test('criptografa e descriptografa segredo', () => {
  const payload = encryptSecret('SEGREDO1234', KEY)
  assert.match(payload, /^v1:/)
  assert.ok(!payload.includes('SEGREDO'))
  assert.equal(decryptSecret(payload, KEY), 'SEGREDO1234')
})

test('cada cifra usa IV diferente', () => {
  const a = encryptSecret('mesmo', KEY)
  const b = encryptSecret('mesmo', KEY)
  assert.notEqual(a, b)
})

test('payload adulterado falha ao descriptografar', () => {
  const payload = encryptSecret('segredo', KEY)
  const tampered = payload.slice(0, -2) + 'aa'
  assert.throws(() => decryptSecret(tampered, KEY))
  assert.throws(() => decryptSecret(payload, 'outra-chave'))
})

test('mascara mostra apenas os últimos 4 caracteres', () => {
  assert.equal(maskSecret('SEGREDO1234'), '••••1234')
  assert.equal(maskSecret(''), '')
  assert.equal(maskSecret(null), '')
  assert.equal(maskSecret('abc'), '••••')
  assert.equal(maskSecret('abcd'), '••••')
  assert.equal(maskSecret('abcde'), '••••bcde')
})

test('loadEncryptionKey gera e persiste chave em data/.key', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'afilia-key-'))
  const config = { encryptionKey: '', dbPath: path.join(dir, 'afilia.db') }
  const first = loadEncryptionKey(config)
  const second = loadEncryptionKey(config)
  assert.match(first, /^[a-f0-9]{64}$/)
  assert.equal(first, second)
  assert.equal(fs.readFileSync(path.join(dir, '.key'), 'utf8').trim(), first)
  fs.rmSync(dir, { recursive: true, force: true })
})
