const express = require('express')
const { newId, nowIso, parsePriceToCents, slugify } = require('../util')
const { parseCsv } = require('../csv')
const { fetchLinkMetadata } = require('../linkmeta')

const PLATFORMS = new Set(['shopee', 'hotmart', 'kiwify', 'outra'])

function normalizePlatform(value) {
  const platform = String(value || 'outra').trim().toLowerCase()
  return PLATFORMS.has(platform) ? platform : 'outra'
}

function parseImages(value) {
  if (Array.isArray(value)) return value.map(String).filter(Boolean).slice(0, 8)
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value)
      return Array.isArray(parsed) ? parsed.map(String).filter(Boolean).slice(0, 8) : []
    } catch {
      return []
    }
  }
  return []
}

function toProduct(row) {
  let images = []
  try {
    images = JSON.parse(row.images_json || '[]')
  } catch {
    images = []
  }
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    priceCents: row.price_cents,
    commissionCents: row.commission_cents,
    commissionPct: row.commission_pct,
    platform: row.platform,
    categoryId: row.category_id,
    sourceUrl: row.source_url,
    affiliateUrl: row.affiliate_url,
    affiliateStatus: row.affiliate_status,
    images,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function resolveCategoryId(db, workspaceId, name) {
  const clean = String(name || '').trim()
  if (!clean) return null

  const slug = slugify(clean)
  const found = db
    .prepare('SELECT id FROM categories WHERE workspace_id = ? AND (slug = ? OR lower(name) = lower(?))')
    .get(workspaceId, slug, clean)
  if (found) return found.id

  const id = newId()
  db.prepare(
    'INSERT INTO categories (id, workspace_id, name, slug, color, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, workspaceId, clean, slug, '#8B5CF6', nowIso())
  return id
}

function createProductsRouter(db) {  const router = express.Router()

  router.get('/', (req, res) => {
    const where = ['workspace_id = ?']
    const params = [req.user.workspaceId]

    const status = req.query.status || 'active'
    if (status !== 'all') {
      where.push('status = ?')
      params.push(status)
    }
    if (req.query.q) {
      where.push('(name LIKE ? OR description LIKE ?)')
      const like = `%${String(req.query.q).trim()}%`
      params.push(like, like)
    }
    if (req.query.category) {
      where.push('category_id = ?')
      params.push(req.query.category)
    }
    if (req.query.platform) {
      where.push('platform = ?')
      params.push(normalizePlatform(req.query.platform))
    }
    if (req.query.minCommission) {
      const min = Number(req.query.minCommission)
      if (Number.isFinite(min)) {
        where.push('commission_pct >= ?')
        params.push(min)
      }
    }

    const rows = db
      .prepare(`SELECT * FROM products WHERE ${where.join(' AND ')} ORDER BY created_at DESC`)
      .all(...params)
    res.json(rows.map(toProduct))
  })

  router.post('/', (req, res) => {
    const body = req.body || {}
    const name = String(body.name || '').trim()
    if (!name) return res.status(400).json({ error: 'Nome é obrigatório' })

    const priceCents = body.priceCents === undefined
      ? parsePriceToCents(body.price)
      : Math.max(0, Math.round(Number(body.priceCents) || 0))
    if (!Number.isFinite(priceCents) || priceCents < 0) {
      return res.status(400).json({ error: 'Preço inválido' })
    }

    const id = newId()
    const now = nowIso()
    const affiliateUrl = String(body.affiliateUrl || '').trim()

    db.prepare(
      `INSERT INTO products (id, workspace_id, category_id, name, description, price_cents,
         commission_cents, commission_pct, platform, source_url, affiliate_url,
         affiliate_status, images_json, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user.workspaceId,
      body.categoryId || null,
      name,
      String(body.description || ''),
      priceCents,
      Math.max(0, Math.round(Number(body.commissionCents) || 0)),
      Number(body.commissionPct) || 0,
      normalizePlatform(body.platform),
      String(body.sourceUrl || ''),
      affiliateUrl,
      affiliateUrl ? 'ready' : 'pending',
      JSON.stringify(parseImages(body.images)),
      body.status === 'archived' ? 'archived' : 'active',
      now,
      now
    )

    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id)
    res.status(201).json(toProduct(row))
  })

  router.post('/import', (req, res) => {
    const csv = req.body?.csv
    if (!csv || typeof csv !== 'string') {
      return res.status(400).json({ error: 'Envie o conteúdo do CSV em "csv"' })
    }

    const rows = parseCsv(csv)
    const errors = []
    let created = 0
    let skipped = 0
    const now = nowIso()

    rows.forEach((row, index) => {
      const line = index + 2
      const name = String(row.name || '').trim()
      if (!name) {
        skipped += 1
        errors.push({ line, error: 'Nome vazio' })
        return
      }
      if (!String(row.price || '').trim()) {
        skipped += 1
        errors.push({ line, error: 'Preço vazio' })
        return
      }

      const categoryId = resolveCategoryId(db, req.user.workspaceId, row.category)
      const priceCents = parsePriceToCents(row.price)
      const images = row.image ? [row.image] : []

      db.prepare(
        `INSERT INTO products (id, workspace_id, category_id, name, description, price_cents,
           commission_cents, commission_pct, platform, source_url, affiliate_url,
           affiliate_status, images_json, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'pending', ?, 'active', ?, ?)`
      ).run(
        newId(),
        req.user.workspaceId,
        categoryId,
        name,
        '',
        priceCents,
        0,
        Number(row.commission_pct) || 0,
        normalizePlatform(row.platform),
        String(row.url || ''),
        JSON.stringify(images),
        now,
        now
      )
      created += 1
    })

    res.json({ created, skipped, errors })
  })

  router.post('/fetch-link', async (req, res, next) => {
    try {
      const meta = await fetchLinkMetadata(req.body?.url, req.app.locals.fetchImpl)
      res.json(meta)
    } catch (err) {
      next(err)
    }
  })

  router.get('/:id', (req, res) => {
    const row = db
      .prepare('SELECT * FROM products WHERE id = ? AND workspace_id = ?')
      .get(req.params.id, req.user.workspaceId)
    if (!row) return res.status(404).json({ error: 'Produto não encontrado' })
    res.json(toProduct(row))
  })

  router.put('/:id', (req, res) => {
    const current = db
      .prepare('SELECT * FROM products WHERE id = ? AND workspace_id = ?')
      .get(req.params.id, req.user.workspaceId)
    if (!current) return res.status(404).json({ error: 'Produto não encontrado' })

    const body = req.body || {}
    const name = body.name === undefined ? current.name : String(body.name).trim()
    if (!name) return res.status(400).json({ error: 'Nome é obrigatório' })

    const affiliateUrl = body.affiliateUrl === undefined
      ? current.affiliate_url
      : String(body.affiliateUrl || '').trim()

    db.prepare(
      `UPDATE products SET category_id = ?, name = ?, description = ?, price_cents = ?,
         commission_cents = ?, commission_pct = ?, platform = ?, source_url = ?,
         affiliate_url = ?, affiliate_status = ?, images_json = ?, status = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      body.categoryId === undefined ? current.category_id : body.categoryId || null,
      name,
      body.description === undefined ? current.description : String(body.description || ''),
      body.priceCents === undefined ? current.price_cents : Math.max(0, Math.round(Number(body.priceCents) || 0)),
      body.commissionCents === undefined ? current.commission_cents : Math.max(0, Math.round(Number(body.commissionCents) || 0)),
      body.commissionPct === undefined ? current.commission_pct : Number(body.commissionPct) || 0,
      body.platform === undefined ? current.platform : normalizePlatform(body.platform),
      body.sourceUrl === undefined ? current.source_url : String(body.sourceUrl || ''),
      affiliateUrl,
      affiliateUrl ? 'ready' : 'pending',
      body.images === undefined ? current.images_json : JSON.stringify(parseImages(body.images)),
      body.status === undefined ? current.status : body.status === 'archived' ? 'archived' : 'active',
      nowIso(),
      current.id
    )

    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(current.id)
    res.json(toProduct(row))
  })

  router.delete('/:id', (req, res) => {
    const current = db
      .prepare('SELECT id FROM products WHERE id = ? AND workspace_id = ?')
      .get(req.params.id, req.user.workspaceId)
    if (!current) return res.status(404).json({ error: 'Produto não encontrado' })
    db.prepare('DELETE FROM products WHERE id = ?').run(current.id)
    res.status(204).end()
  })

  return router
}

module.exports = { createProductsRouter, toProduct }
