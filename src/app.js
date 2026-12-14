const path = require('node:path')
const express = require('express')
const { createAuthRouter } = require('./routes/auth')
const { createCategoriesRouter } = require('./routes/categories')
const { createProductsRouter } = require('./routes/products')
const { createIntegrationsRouter } = require('./routes/integrations')
const { createVideosRouter } = require('./routes/videos')
const { createDashboardRouter } = require('./routes/dashboard')
const { requireAuth } = require('./auth')

function createApp({ db, config, fetchImpl = fetch, lookup } = {}) {
  const app = express()
  app.locals.db = db
  app.locals.config = config
  app.locals.fetchImpl = fetchImpl
  app.locals.lookup = lookup

  app.disable('x-powered-by')
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Frame-Options', 'DENY')
    next()
  })
  app.use(express.json({ limit: '250kb' }))

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, app: config.appName, version: config.version })
  })

  if (db) {
    app.use('/api/auth', createAuthRouter(db, { sessionDays: config.sessionDays }))
    app.use('/api', requireAuth(db))
    app.use('/api/categories', createCategoriesRouter(db))
    app.use('/api/products', createProductsRouter(db))
    app.use('/api', createIntegrationsRouter(db, { fetchImpl, config }))
    app.use('/api/videos', createVideosRouter(db))
    app.use('/api/dashboard', createDashboardRouter(db))
    app.use('/api', (req, res) => {
      res.status(404).json({ error: 'Rota não encontrada' })
    })
  }

  const publicDir = path.join(__dirname, '..', 'public')
  app.use(express.static(publicDir))

  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      return res.sendFile(path.join(publicDir, 'index.html'))
    }
    next()
  })

  app.use((err, req, res, next) => {
    let status = err.status || 500
    let message = err.message

    if (err.type === 'entity.parse.failed') {
      status = 400
      message = 'JSON inválido'
    } else if (err.type === 'entity.too.large') {
      status = 413
      message = 'Conteúdo muito grande'
    }

    if (status >= 500) console.error(err)
    const safe = status < 500 || err.expose === true
    res.status(status).json({ error: safe ? message : 'Erro interno' })
  })

  return app
}

module.exports = { createApp }
