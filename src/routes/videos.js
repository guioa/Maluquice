const express = require('express')

const PIPELINE = [
  { id: 'catalog', name: 'Catálogo', status: 'done' },
  { id: 'videos', name: 'Vídeos', status: 'soon' },
  { id: 'publish', name: 'Publicados', status: 'soon' }
]

function toJob(row) {
  return {
    id: row.id,
    productId: row.product_id,
    status: row.status,
    template: row.template,
    outputPath: row.output_path,
    error: row.error,
    createdAt: row.created_at
  }
}

function createVideosRouter(db) {
  const router = express.Router()

  router.get('/', (req, res) => {
    const rows = db
      .prepare('SELECT * FROM video_jobs WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 100')
      .all(req.user.workspaceId)
    res.json({ comingSoon: true, jobs: rows.map(toJob), pipeline: PIPELINE })
  })

  return router
}

module.exports = { createVideosRouter }
