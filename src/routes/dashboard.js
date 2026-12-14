const express = require('express')
const { toProduct } = require('./products')

function count(db, sql, ...params) {
  return db.prepare(sql).get(...params)?.total || 0
}

function createDashboardRouter(db) {
  const router = express.Router()

  router.get('/', (req, res) => {
    const workspaceId = req.user.workspaceId

    const totals = {
      products: count(db, 'SELECT COUNT(*) AS total FROM products WHERE workspace_id = ?', workspaceId),
      activeProducts: count(
        db,
        "SELECT COUNT(*) AS total FROM products WHERE workspace_id = ? AND status = 'active'",
        workspaceId
      ),
      categories: count(db, 'SELECT COUNT(*) AS total FROM categories WHERE workspace_id = ?', workspaceId),
      videos: count(db, 'SELECT COUNT(*) AS total FROM video_jobs WHERE workspace_id = ?', workspaceId)
    }

    const topCategories = db
      .prepare(
        `SELECT c.name, c.color, COUNT(p.id) AS count
           FROM categories c LEFT JOIN products p
             ON p.category_id = c.id AND p.workspace_id = c.workspace_id AND p.status = 'active'
          WHERE c.workspace_id = ?
          GROUP BY c.id
          ORDER BY count DESC, c.name COLLATE NOCASE
          LIMIT 5`
      )
      .all(workspaceId)

    const latestProducts = db
      .prepare('SELECT * FROM products WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 6')
      .all(workspaceId)
      .map(toProduct)

    res.json({ totals, topCategories, latestProducts })
  })

  return router
}

module.exports = { createDashboardRouter }
