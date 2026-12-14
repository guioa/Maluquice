const path = require('node:path')
const express = require('express')
const { createAuthRouter } = require('./routes/auth')
const { createCategoriesRouter } = require('./routes/categories')
const { createProductsRouter } = require('./routes/products')
const { createIntegrationsRouter } = require('./routes/integrations')
const { createVideosRouter } = require('./routes/videos')
const { createDashboardRouter } = require('./routes/dashboard')
const { requireAuth } = require('./auth')

function createApp({ db, config, fetchImpl = fetch } = {}) {
  const app = express()
  app.locals.db = db
  app.locals.config = config
  app.locals.fetchImpl = fetchImpl

  app.disable('x-powered-by')
  app.use(express.json({ limit: '250kb' }))

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, app: config.appName, version: config.version })
  })

  if (db) {
    app.use('/api/auth', createAuthRouter(db))
    app.use('/api', requireAuth(db))
    app.use('/api/categories', createCategoriesRouter(db))
    app.use('/api/products', createProductsRouter(db))
    app.use('/api', createIntegrationsRouter(db, { fetchImpl, config }))
    app.use('/api/videos', createVideosRouter(db))
    app.use('/api/dashboard', createDashboardRouter(db))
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
    const status = err.status || 500
    if (status >= 500) console.error(err)
    res.status(status).json({ error: err.expose === false ? 'Erro interno' : err.message })
  })

  return app
}

module.exports = { createApp }
