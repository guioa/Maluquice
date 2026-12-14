const express = require('express')
const { createShopeeClient } = require('../shopee')
const { encryptSecret, decryptSecret, maskSecret, loadEncryptionKey } = require('../crypto')
const { newId, nowIso } = require('../util')

const PROVIDER = 'shopee'

function errorMessage(err, fallback) {
  return err?.expose === true ? err.message : fallback
}

function createIntegrationsRouter(db, { fetchImpl = fetch, config } = {}) {
  const router = express.Router()
  const encryptionKey = loadEncryptionKey(config)

  function readRow(workspaceId) {
    return db
      .prepare('SELECT * FROM integrations WHERE workspace_id = ? AND provider = ?')
      .get(workspaceId, PROVIDER)
  }

  function revealSecret(row) {
    if (!row?.secret_enc) return ''
    try {
      return decryptSecret(row.secret_enc, encryptionKey)
    } catch {
      return ''
    }
  }

  function toIntegration(row) {
    const secret = revealSecret(row)
    const decryptFailed = Boolean(row?.secret_enc) && !secret
    return {
      provider: PROVIDER,
      appId: row?.app_id || '',
      secretMasked: maskSecret(secret),
      subId: row?.sub_id || '',
      status: decryptFailed ? 'error' : row?.status || 'disconnected',
      lastCheckedAt: row?.last_checked_at || null
    }
  }

  function buildClient(row) {
    if (!row?.app_id || !row?.secret_enc) {
      return createShopeeClient({ appId: '', secret: '', fetchImpl })
    }
    return createShopeeClient({
      appId: row.app_id,
      secret: revealSecret(row),
      subId: row.sub_id || '',
      fetchImpl
    })
  }

  router.get('/integrations/shopee', (req, res) => {
    res.json(toIntegration(readRow(req.user.workspaceId)))
  })

  router.put('/integrations/shopee', (req, res) => {
    const body = req.body || {}
    const existing = readRow(req.user.workspaceId)
    const appId = body.appId === undefined ? existing?.app_id || '' : String(body.appId || '').trim()
    const newSecret = typeof body.secret === 'string' ? body.secret.trim() : ''
    const keepSecret = newSecret ? '' : existing?.secret_enc || ''
    const subId = body.subId === undefined ? existing?.sub_id || '' : String(body.subId || '').trim()
    const secretEnc = newSecret ? encryptSecret(newSecret, encryptionKey) : keepSecret
    const hasSecret = Boolean(newSecret || keepSecret)
    const status = appId && hasSecret ? 'connected' : 'disconnected'

    if (existing) {
      db.prepare(
        'UPDATE integrations SET app_id = ?, secret_enc = ?, sub_id = ?, status = ? WHERE id = ?'
      ).run(appId, secretEnc, subId, status, existing.id)
    } else {
      db.prepare(
        `INSERT INTO integrations (id, workspace_id, provider, app_id, secret_enc, sub_id, status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(newId(), req.user.workspaceId, PROVIDER, appId, secretEnc, subId, status)
    }

    res.json(toIntegration(readRow(req.user.workspaceId)))
  })

  router.post('/integrations/shopee/test', async (req, res) => {
    const row = readRow(req.user.workspaceId)
    const client = buildClient(row)
    const now = nowIso()

    if (client.mode === 'demo') {
      return res.json({
        status: 'demo',
        message: 'Sem credenciais: ofertas e links estão em modo demonstração.'
      })
    }

    try {
      await client.test()
      db.prepare('UPDATE integrations SET status = ?, last_checked_at = ? WHERE id = ?').run('connected', now, row.id)
      res.json({ status: 'connected', message: 'Conexão com a Shopee funcionando.' })
    } catch (err) {
      db.prepare('UPDATE integrations SET status = ?, last_checked_at = ? WHERE id = ?').run('error', now, row.id)
      res.status(502).json({ status: 'error', message: errorMessage(err, 'Não foi possível testar a conexão') })
    }
  })

  router.get('/shopee/offers', async (req, res) => {
    try {
      const client = buildClient(readRow(req.user.workspaceId))
      const result = await client.offers({
        q: req.query.q || '',
        page: req.query.page || 1,
        limit: req.query.limit || 20
      })
      res.json(result)
    } catch (err) {
      res.status(502).json({ error: errorMessage(err, 'Não foi possível buscar ofertas agora') })
    }
  })

  router.post('/shopee/link', async (req, res) => {
    const { productId, productUrl } = req.body || {}
    let product = null
    let url = String(productUrl || '').trim()

    if (productId) {
      product = db
        .prepare('SELECT * FROM products WHERE id = ? AND workspace_id = ?')
        .get(productId, req.user.workspaceId)
      if (!product) return res.status(404).json({ error: 'Produto não encontrado' })
      url = product.source_url || product.affiliate_url || ''
    }

    if (!url) return res.status(400).json({ error: 'Informe productId ou productUrl' })

    try {
      const client = buildClient(readRow(req.user.workspaceId))
      const result = await client.generateLink(url)

      if (product && result.shortLink) {
        db.prepare("UPDATE products SET affiliate_url = ?, affiliate_status = 'ready', updated_at = ? WHERE id = ?").run(
          result.shortLink,
          nowIso(),
          product.id
        )
      }

      res.json({ shortLink: result.shortLink, mock: result.mock })
    } catch (err) {
      res.status(502).json({ error: errorMessage(err, 'Não foi possível gerar o link agora') })
    }
  })

  return router
}

module.exports = { createIntegrationsRouter }
