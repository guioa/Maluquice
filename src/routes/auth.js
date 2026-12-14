const express = require('express')
const {
  verifyPassword,
  createSession,
  pruneSessions,
  requireAuth,
  publicUser
} = require('../auth')

const WINDOW_MS = 15 * 60 * 1000
const MAX_ATTEMPTS = 10

function createAuthRouter(db, options = {}) {
  const router = express.Router()
  const sessionDays = Number(options.sessionDays) || 7
  const attempts = new Map()

  function attemptRecord(ip) {
    const now = Date.now()
    const current = attempts.get(ip)
    if (!current || now - current.first > WINDOW_MS) {
      const fresh = { count: 0, first: now }
      attempts.set(ip, fresh)
      return fresh
    }
    return current
  }

  router.post('/login', (req, res) => {
    const { email, password } = req.body || {}
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ error: 'Informe email e senha' })
    }

    const record = attemptRecord(req.ip)
    if (record.count >= MAX_ATTEMPTS) {
      return res.status(429).json({ error: 'Muitas tentativas. Tente novamente em alguns minutos.' })
    }

    const user = db
      .prepare('SELECT * FROM users WHERE email = ? AND active = 1')
      .get(email.trim().toLowerCase())

    if (!user || !verifyPassword(password, user.password_hash)) {
      record.count += 1
      return res.status(401).json({ error: 'Credenciais inválidas' })
    }

    attempts.delete(req.ip)
    pruneSessions(db)
    const token = createSession(db, user.id, sessionDays)
    res.json({ token, user: publicUser(user) })
  })

  router.post('/logout', requireAuth(db), (req, res) => {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(req.sessionToken)
    res.status(204).end()
  })

  router.get('/me', requireAuth(db), (req, res) => {
    res.json({ user: req.user })
  })

  return router
}

module.exports = { createAuthRouter }
