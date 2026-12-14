const { newId, nowIso } = require('./util')
const { hashPassword } = require('./auth')

const DEMO_CATEGORIES = [
  { name: 'Eletrônicos', color: '#8B5CF6' },
  { name: 'Casa & Cozinha', color: '#22D3EE' },
  { name: 'Beleza', color: '#F472B6' },
  { name: 'Moda', color: '#F97316' },
  { name: 'Fitness', color: '#34D399' }
]

const DEMO_PRODUCTS = [
  {
    name: 'Fone Bluetooth TWS',
    description: 'Fone sem fio com estojo de recarga e microfone. Boa entrada para vídeos de tecnologia.',
    priceCents: 8990,
    commissionPct: 12,
    platform: 'shopee',
    category: 'Eletrônicos'
  },
  {
    name: 'Smartwatch Fit Pro',
    description: 'Relógio inteligente com monitor cardíaco, passos e notificações.',
    priceCents: 24990,
    commissionPct: 10,
    platform: 'shopee',
    category: 'Eletrônicos'
  },
  {
    name: 'Air Fryer 5L',
    description: 'Fritadeira sem óleo com cesto de 5 litros e painel digital.',
    priceCents: 39990,
    commissionPct: 8,
    platform: 'shopee',
    category: 'Casa & Cozinha'
  },
  {
    name: 'Jogo de Panelas Antiaderente',
    description: 'Conjunto de 5 panelas com revestimento antiaderente e tampas de vidro.',
    priceCents: 28990,
    commissionPct: 7,
    platform: 'outra',
    category: 'Casa & Cozinha'
  },
  {
    name: 'Sérum Facial Vitamina C',
    description: 'Sérum facial com vitamina C para uniformizar o tom da pele.',
    priceCents: 7490,
    commissionPct: 18,
    platform: 'shopee',
    category: 'Beleza'
  },
  {
    name: 'Kit Skincare Noturno',
    description: 'Rotina de skincare com limpador, tônico e hidratante.',
    priceCents: 12990,
    commissionPct: 15,
    platform: 'hotmart',
    category: 'Beleza'
  },
  {
    name: 'Tênis de Corrida Leve',
    description: 'Tênis leve com amortecimento para treinos diários.',
    priceCents: 21990,
    commissionPct: 9,
    platform: 'outra',
    category: 'Moda'
  },
  {
    name: 'Kit Elásticos de Treino',
    description: 'Kit de elásticos com 5 níveis de resistência para treino em casa.',
    priceCents: 8990,
    commissionPct: 14,
    platform: 'shopee',
    category: 'Fitness'
  }
]

function seedDemoCatalog(db, workspaceId) {
  const marker = db.prepare('SELECT value FROM meta WHERE key = ?').get('demo_seeded')
  if (marker) return

  const total = db
    .prepare('SELECT COUNT(*) AS total FROM products WHERE workspace_id = ?')
    .get(workspaceId)?.total
  if (total > 0) {
    db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run('demo_seeded', nowIso())
    return
  }

  const categoryIds = new Map()
  const insertCategory = db.prepare(
    'INSERT INTO categories (id, workspace_id, name, slug, color, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  )

  DEMO_CATEGORIES.forEach((category) => {
    const existing = db
      .prepare('SELECT id FROM categories WHERE workspace_id = ? AND name = ?')
      .get(workspaceId, category.name)
    if (existing) {
      categoryIds.set(category.name, existing.id)
      return
    }

    const id = newId()
    const slug = category.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
    insertCategory.run(id, workspaceId, category.name, slug, category.color, nowIso())
    categoryIds.set(category.name, id)
  })

  const insertProduct = db.prepare(
    `INSERT INTO products (id, workspace_id, category_id, name, description, price_cents,
       commission_cents, commission_pct, platform, source_url, affiliate_url,
       affiliate_status, images_json, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, '', '', 'pending', ?, 'active', ?, ?)`
  )

  DEMO_PRODUCTS.forEach((product, index) => {
    const now = nowIso()
    const image = `https://picsum.photos/seed/afilia-demo-${index + 1}/600/600`
    insertProduct.run(
      newId(),
      workspaceId,
      categoryIds.get(product.category) || null,
      product.name,
      product.description,
      product.priceCents,
      product.commissionPct,
      product.platform,
      JSON.stringify([image]),
      now,
      now
    )
  })

  db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run('demo_seeded', nowIso())
}

function ensureShopeeIntegration(db, workspaceId) {
  const integration = db
    .prepare('SELECT id FROM integrations WHERE workspace_id = ? AND provider = ?')
    .get(workspaceId, 'shopee')
  if (integration) return

  db.prepare(
    `INSERT INTO integrations (id, workspace_id, provider, app_id, secret_enc, sub_id, status)
     VALUES (?, ?, 'shopee', '', '', '', 'disconnected')`
  ).run(newId(), workspaceId)
}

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

  if (config.seedDemo !== false) {
    seedDemoCatalog(db, workspace.id)
  }

  ensureShopeeIntegration(db, workspace.id)

  return { workspaceId: workspace.id }
}

module.exports = { seed, seedDemoCatalog, ensureShopeeIntegration }
