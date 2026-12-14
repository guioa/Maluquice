const express = require('express')
const { newId, nowIso, slugify } = require('../util')

const DEFAULT_COLOR = '#8B5CF6'

function toCategory(row) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    color: row.color,
    productCount: row.productCount ?? 0,
    createdAt: row.created_at
  }
}

function createCategoriesRouter(db) {
  const router = express.Router()

  router.get('/', (req, res) => {
    const rows = db
      .prepare(
        `SELECT c.*,
                (SELECT COUNT(*) FROM products p
                  WHERE p.category_id = c.id AND p.workspace_id = c.workspace_id AND p.status = 'active') AS productCount
           FROM categories c
          WHERE c.workspace_id = ?
          ORDER BY c.name COLLATE NOCASE`
      )
      .all(req.user.workspaceId)
    res.json(rows.map(toCategory))
  })

  router.post('/', (req, res) => {
    const name = String(req.body?.name || '').trim()
    if (!name) return res.status(400).json({ error: 'Nome é obrigatório' })

    const color = String(req.body?.color || DEFAULT_COLOR)
    const id = newId()
    const slug = slugify(name)

    try {
      db.prepare(
        'INSERT INTO categories (id, workspace_id, name, slug, color, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(id, req.user.workspaceId, name, slug, color, nowIso())
    } catch (err) {
      if (/UNIQUE/.test(err.message)) return res.status(409).json({ error: 'Categoria já existe' })
      throw err
    }

    const row = db
      .prepare('SELECT c.*, 0 AS productCount FROM categories c WHERE c.id = ?')
      .get(id)
    res.status(201).json(toCategory(row))
  })

  router.put('/:id', (req, res) => {
    const current = db
      .prepare('SELECT * FROM categories WHERE id = ? AND workspace_id = ?')
      .get(req.params.id, req.user.workspaceId)
    if (!current) return res.status(404).json({ error: 'Categoria não encontrada' })

    const name = req.body?.name === undefined ? current.name : String(req.body.name).trim()
    if (!name) return res.status(400).json({ error: 'Nome é obrigatório' })
    const color = req.body?.color === undefined ? current.color : String(req.body.color)

    try {
      db.prepare('UPDATE categories SET name = ?, slug = ?, color = ? WHERE id = ?').run(
        name,
        slugify(name),
        color,
        current.id
      )
    } catch (err) {
      if (/UNIQUE/.test(err.message)) return res.status(409).json({ error: 'Categoria já existe' })
      throw err
    }

    const row = db
      .prepare(
        `SELECT c.*, (SELECT COUNT(*) FROM products p
                       WHERE p.category_id = c.id AND p.workspace_id = c.workspace_id AND p.status = 'active') AS productCount
           FROM categories c WHERE c.id = ?`
      )
      .get(current.id)
    res.json(toCategory(row))
  })

  router.delete('/:id', (req, res) => {
    const current = db
      .prepare('SELECT id FROM categories WHERE id = ? AND workspace_id = ?')
      .get(req.params.id, req.user.workspaceId)
    if (!current) return res.status(404).json({ error: 'Categoria não encontrada' })

    db.prepare('UPDATE products SET category_id = NULL WHERE category_id = ?').run(current.id)
    db.prepare('DELETE FROM categories WHERE id = ?').run(current.id)
    res.status(204).end()
  })

  return router
}

module.exports = { createCategoriesRouter }
