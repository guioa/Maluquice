(function () {
  const routes = new Map()

  const router = {
    register(path, handler) {
      routes.set(path, handler)
    },
    go(path) {
      if (location.hash === `#${path}`) return
      location.hash = `#${path}`
    },
    current() {
      return location.hash.replace(/^#/, '') || '/dashboard'
    },
    start(container) {
      const render = () => {
        const path = this.current()
        const handler = routes.get(path) || routes.get('/dashboard')
        container.innerHTML = ''
        try {
          handler(container)
        } catch (err) {
          container.innerHTML = `<div class="empty"><div class="big">⚠</div>${String(err.message || err)}</div>`
        }
      }
      window.addEventListener('hashchange', render)
      render()
    }
  }

  window.Afilia = window.Afilia || {}
  window.Afilia.router = router
})()
