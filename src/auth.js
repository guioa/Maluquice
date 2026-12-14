const { randomBytes, scryptSync, timingSafeEqual } = require('node:crypto')
const { newId, nowIso } = require('./util')

const SESSION_DAYS = 7

function hashPassword(password) {
  const salt = randomBytes(16)
  const hash = scryptSync(password, salt, 64)
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`
}

function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$')
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false
  const expected = Buffer.from(parts[2], 'hex')
  const actual = scryptSync(password, Buffer.from(parts[1], 'hex'), expected.length)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

function createSession(db, userId, days = SESSION_DAYS) {
  const token = randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expiresAt)
  return token
}

function pruneSessions(db) {
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(nowIso())
}

function requireAuth(db) {
  return (req, res, next) => {
    const header = req.headers.authorization || ''
    const match = /^Bearer\s+([a-f0-9]{64})$/i.exec(header)
    if (!match) return res.status(401).json({ error: 'Não autenticado' })

    const row = db
      .prepare(
        `SELECT u.id, u.email, u.name, u.role, u.workspace_id AS workspaceId, u.active,
                s.expires_at AS expiresAt
           FROM sessions s JOIN users u ON u.id = s.user_id
          WHERE s.token = ?`
      )
      .get(match[1])

    if (!row || row.active === 0 || row.expiresAt <= nowIso()) {
      return res.status(401).json({ error: 'Sessão inválida ou expirada' })
    }

    req.sessionToken = match[1]
    req.user = {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      workspaceId: row.workspaceId
    }
    next()
  }
}

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    workspaceId: user.workspace_id || user.workspaceId
  }
}

module.exports = { hashPassword, verifyPassword, createSession, pruneSessions, requireAuth, publicUser }
