const express = require('express')
const { verifyPassword, createSession, requireAuth, publicUser } = require('../auth')

function createAuthRouter(db) {
  const router = express.Router()

  router.post('/login', (req, res) => {
    const { email, password } = req.body || {}
    if (!email || !password) {
      return res.status(400).json({ error: 'Informe email e senha' })
    }

    const user = db
      .prepare('SELECT * FROM users WHERE email = ? AND active = 1')
      .get(String(email).trim().toLowerCase())

    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Credenciais inválidas' })
    }

    const token = createSession(db, user.id)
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
