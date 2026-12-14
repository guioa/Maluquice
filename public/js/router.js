(function () {
  const routes = new Map()

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]
    ))
  }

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
      if (this.handler) window.removeEventListener('hashchange', this.handler)
      const render = () => {
        const path = this.current()
        const handler = routes.get(path) || routes.get('/dashboard')
        container.innerHTML = ''
        try {
          handler(container)
        } catch (err) {
          container.innerHTML = `<div class="empty"><div class="big">⚠</div>${esc(err.message || err)}</div>`
        }
      }
      this.handler = render
      window.addEventListener('hashchange', render)
      render()
    }
  }

  window.Afilia = window.Afilia || {}
  window.Afilia.router = router
})()
