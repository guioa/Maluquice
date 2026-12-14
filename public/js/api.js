(function () {
  const TOKEN_KEY = 'afilia_token'

  const api = {
    get token() {
      return localStorage.getItem(TOKEN_KEY) || ''
    },
    setToken(token) {
      if (token) localStorage.setItem(TOKEN_KEY, token)
      else localStorage.removeItem(TOKEN_KEY)
    },
    async request(method, path, body) {
      const headers = {}
      if (body !== undefined) headers['content-type'] = 'application/json'
      if (this.token) headers.authorization = `Bearer ${this.token}`

      let response
      try {
        response = await fetch(`/api${path}`, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body)
        })
      } catch {
        throw new Error('Sem conexão com o servidor')
      }

      if (response.status === 401) {
        this.setToken('')
        window.dispatchEvent(new Event('afilia:unauthorized'))
        throw new Error('Sessão expirada. Entre novamente.')
      }
      if (response.status === 204) return null

      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Erro inesperado')
      return data
    },
    get(path) { return this.request('GET', path) },
    post(path, body) { return this.request('POST', path, body) },
    put(path, body) { return this.request('PUT', path, body) },
    del(path) { return this.request('DELETE', path) }
  }

  window.Afilia = window.Afilia || {}
  window.Afilia.api = api
})()
