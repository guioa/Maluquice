(function () {
  const { api, router } = window.Afilia
  const app = document.getElementById('app')

  const ICONS = {
    dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
    products: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 7l-8-4-8 4v10l8 4 8-4V7z"/><path d="M4 7l8 4 8-4"/><path d="M12 11v10"/></svg>',
    categories: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="7" cy="7" r="3"/><circle cx="17" cy="7" r="3"/><circle cx="7" cy="17" r="3"/><circle cx="17" cy="17" r="3"/></svg>',
    videos: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="6" width="14" height="12" rx="2"/><path d="M22 8l-6 4 6 4V8z"/></svg>',
    integrations: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>'
  }

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]
    ))
  }

  function money(cents) {
    return (Number(cents || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  }

  function parseMoney(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value * 100) : 0
    let raw = String(value || '').trim()
    if (!raw) return 0
    const negative = raw.includes('-')
    raw = raw.replace(/[^\d.,]/g, '')
    if (!raw) return 0

    const hasComma = raw.includes(',')
    const hasDot = raw.includes('.')
    let normalized

    if (hasComma && hasDot) {
      normalized = raw.lastIndexOf(',') > raw.lastIndexOf('.')
        ? raw.replace(/\./g, '').replace(',', '.')
        : raw.replace(/,/g, '')
    } else if (hasComma || hasDot) {
      const separator = hasComma ? ',' : '.'
      const parts = raw.split(separator)
      const last = parts[parts.length - 1]
      normalized = parts.length > 2 || (parts.length === 2 && last.length === 3)
        ? parts.join('')
        : parts.join('.')
    } else {
      normalized = raw
    }

    const parsed = Number(normalized)
    if (!Number.isFinite(parsed)) return 0
    const cents = Math.round(parsed * 100)
    return negative ? -cents : cents
  }

  function initials(name) {
    return String(name || 'A')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('')
  }

  function toast(message, type = 'ok') {
    const node = document.createElement('div')
    node.className = `toast${type === 'error' ? ' error' : ''}`
    node.textContent = message
    document.body.appendChild(node)
    setTimeout(() => node.remove(), 3800)
  }

  function openModal(html) {
    const overlay = document.createElement('div')
    overlay.className = 'modal-overlay'
    overlay.innerHTML = `<div class="modal">${html}</div>`
    document.body.appendChild(overlay)
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) overlay.remove()
    })
    return overlay
  }

  const ui = { esc, money, parseMoney, initials, toast, openModal, user: null, icons: ICONS }

  window.Afilia.ui = ui

  function navItem(path, icon, label, tag) {
    return `<a class="nav-item" data-path="${path}" href="#${path}">${ICONS[icon]}<span>${label}</span>${tag ? `<span class="soon-tag">${tag}</span>` : ''}</a>`
  }

  function markActiveNav() {
    const current = router.current()
    document.querySelectorAll('.nav-item').forEach((item) => {
      item.classList.toggle('active', item.dataset.path === current)
    })
  }

  function renderLogin(message = '') {
    app.innerHTML = `
      <div class="login-wrap">
        <form class="login-card" id="login-form" autocomplete="on">
          <div class="brand" style="font-size:22px">
            <div class="brand-mark" style="width:38px;height:38px;font-size:18px">A</div>
            <span class="grad">Afilia</span>
          </div>
          <h1>Entrar no painel</h1>
          <p class="sub">Catálogo de produtos e estúdio de vídeos de afiliado.</p>
          <div class="field">
            <label for="email">E-mail</label>
            <input id="email" name="email" type="email" value="admin@afilia.local" required>
          </div>
          <div class="field">
            <label for="password">Senha</label>
            <input id="password" name="password" type="password" value="afilia123" required>
          </div>
          <div id="login-error" class="small" style="color:var(--red);min-height:18px;margin-bottom:8px">${esc(message)}</div>
          <button class="btn" type="submit" style="width:100%">Entrar</button>
          <p class="small muted" style="margin:16px 0 0">Demonstração: admin@afilia.local / afilia123</p>
        </form>
      </div>`

    const form = document.getElementById('login-form')
    form.addEventListener('submit', async (event) => {
      event.preventDefault()
      const button = form.querySelector('button[type="submit"]')
      const errorBox = document.getElementById('login-error')
      button.disabled = true
      errorBox.textContent = ''
      try {
        const data = await api.post('/auth/login', {
          email: form.email.value,
          password: form.password.value
        })
        api.setToken(data.token)
        renderShell(data.user)
      } catch (err) {
        errorBox.textContent = err.message
      } finally {
        button.disabled = false
      }
    })
  }

  function registerRoutes() {
    const views = window.Afilia.views || {}
    router.register('/dashboard', views.dashboard)
    router.register('/produtos', views.products)
    router.register('/categorias', views.categories)
    router.register('/videos', views.videos)
    router.register('/integracoes', views.integrations)
    router.register('/configuracoes', views.settings)
  }

  function renderShell(user) {
    ui.user = user
    app.innerHTML = `
      <div class="app-shell">
        <aside class="sidebar">
          <div class="brand"><div class="brand-mark">A</div><span class="grad">Afilia</span></div>
          <nav class="nav">
            <div class="nav-label">Menu</div>
            ${navItem('/dashboard', 'dashboard', 'Dashboard')}
            ${navItem('/produtos', 'products', 'Produtos')}
            ${navItem('/categorias', 'categories', 'Categorias')}
            ${navItem('/videos', 'videos', 'Vídeos', 'Em breve')}
            ${navItem('/integracoes', 'integrations', 'Integrações')}
            ${navItem('/configuracoes', 'settings', 'Configurações')}
          </nav>
          <div class="sidebar-footer">
            <div class="avatar">${esc(initials(user.name))}</div>
            <div style="min-width:0">
              <div style="color:var(--text);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(user.name)}</div>
              <div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(user.email)}</div>
            </div>
          </div>
        </aside>
        <div class="main-col">
          <header class="topbar">
            <div class="search">${ICONS.search}<input id="global-search" placeholder="Buscar produtos..." aria-label="Buscar produtos"></div>
            <div class="topbar-spacer"></div>
            <span class="chip"><span class="dot"></span>Workspace ativo</span>
          </header>
          <main class="content" id="view"></main>
        </div>
      </div>`

    const search = document.getElementById('global-search')
    search.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return
      sessionStorage.setItem('afilia_search', search.value.trim())
      router.go('/produtos')
    })

    if (!renderShell.listenersBound) {
      window.addEventListener('hashchange', markActiveNav)
      renderShell.listenersBound = true
    }
    markActiveNav()
    registerRoutes()
    router.start(document.getElementById('view'))
  }

  window.addEventListener('afilia:unauthorized', () => renderLogin('Sessão expirada. Entre novamente.'))

  ;(async function boot() {
    if (!api.token) {
      renderLogin()
      return
    }
    try {
      const data = await api.get('/auth/me')
      renderShell(data.user)
    } catch {
      api.setToken('')
      renderLogin()
    }
  })()
})()
