const fs = require('node:fs')
const path = require('node:path')
const { randomBytes, scryptSync, createCipheriv, createDecipheriv } = require('node:crypto')

function deriveKey(key) {
  return scryptSync(String(key), 'afilia-salt', 32)
}

function encryptSecret(plain, key) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', deriveKey(key), iv)
  const encrypted = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`
}

function decryptSecret(payload, key) {
  const [version, ivB64, tagB64, dataB64] = String(payload || '').split(':')
  if (version !== 'v1' || !ivB64 || !tagB64 || !dataB64) {
    throw new Error('Formato de segredo inválido')
  }
  const decipher = createDecipheriv('aes-256-gcm', deriveKey(key), Buffer.from(ivB64, 'base64'))
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'))
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()])
  return decrypted.toString('utf8')
}

function maskSecret(secret) {
  const value = String(secret || '')
  if (!value) return ''
  if (value.length <= 4) return '••••'
  return `••••${value.slice(-4)}`
}

function loadEncryptionKey(config) {
  if (config.encryptionKey) return config.encryptionKey
  const keyPath = path.join(path.dirname(config.dbPath), '.key')
  if (fs.existsSync(keyPath)) return fs.readFileSync(keyPath, 'utf8').trim()
  const key = randomBytes(32).toString('hex')
  fs.mkdirSync(path.dirname(keyPath), { recursive: true })
  fs.writeFileSync(keyPath, key, { mode: 0o600 })
  return key
}

module.exports = { encryptSecret, decryptSecret, maskSecret, loadEncryptionKey }
