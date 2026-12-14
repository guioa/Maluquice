const { newId, nowIso } = require('./util')
const { hashPassword } = require('./auth')

function seed(db, config) {
  let workspace = db.prepare('SELECT id FROM workspaces ORDER BY created_at LIMIT 1').get()
  if (!workspace) {
    const id = newId()
    db.prepare('INSERT INTO workspaces (id, name, slug, plan, created_at) VALUES (?, ?, ?, ?, ?)').run(
      id,
      'Afilia',
      'afilia',
      'free',
      nowIso()
    )
    workspace = { id }
  }

  const email = String(config.adminEmail).trim().toLowerCase()
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email)
  if (!existing) {
    db.prepare(
      `INSERT INTO users (id, workspace_id, email, name, password_hash, role, active, created_at)
       VALUES (?, ?, ?, ?, ?, 'admin', 1, ?)`
    ).run(newId(), workspace.id, email, 'Administrador', hashPassword(config.adminPassword), nowIso())
  }

  return { workspaceId: workspace.id }
}

module.exports = { seed }
