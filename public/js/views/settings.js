(function () {
  window.Afilia = window.Afilia || {}
  window.Afilia.views = window.Afilia.views || {}

  window.Afilia.views.settings = async function (root) {
    const { api, ui } = window.Afilia
    const { esc, toast } = ui

    let user = ui.user
    let integration = null

    try {
      const me = await api.get('/auth/me')
      user = me.user
      ui.user = user
    } catch {
      // mantém o usuário já carregado no shell
    }

    try {
      integration = await api.get('/integrations/shopee')
    } catch {
      integration = null
    }

    root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Configurações</h1>
          <p>Informações do workspace, plano e sessão.</p>
        </div>
      </div>

      <div class="grid-2">
        <section class="card">
          <h2>Workspace</h2>
          <div class="card-sub">Um workspace por operação. A edição do nome entra numa próxima versão.</div>
          <div class="field">
            <label>Nome do workspace</label>
            <input value="Afilia" disabled>
          </div>
          <div class="field">
            <label>Workspace ID</label>
            <input value="${esc(user?.workspaceId || '')}" disabled class="mono">
          </div>
          <div class="field">
            <label>Sub ID padrão da Shopee</label>
            <input value="${esc(integration?.subId || 'não definido')}" disabled>
            <p class="small muted" style="margin:6px 0 0">Defina o subId em <a href="#/integracoes" style="color:#c4b5fd">Integrações</a>.</p>
          </div>
        </section>

        <section class="card">
          <h2>Plano</h2>
          <div class="card-sub">O marco 1 é interno, sem cobrança.</div>
          <div class="plan-box">
            <div>
              <span class="badge violet">Free</span>
              <div class="plan-name">Uso interno</div>
            </div>
            <div class="small muted">Sem faturamento, sem Stripe neste marco.</div>
          </div>
          <ul class="check-list" style="margin-top:16px">
            <li>Catálogo de produtos e categorias</li>
            <li>Importação por CSV e por link</li>
            <li>Conexão Shopee (ofertas + links)</li>
            <li>Vídeos no marco 2</li>
          </ul>
        </section>
      </div>

      <section class="card">
        <h2>Conta</h2>
        <div class="card-sub">Sessão atual neste navegador.</div>
        <div class="account-row">
          <div class="avatar">${esc(ui.initials(user?.name || 'A'))}</div>
          <div style="flex:1;min-width:0">
            <div style="font-weight:600">${esc(user?.name || 'Administrador')}</div>
            <div class="small muted">${esc(user?.email || '')} · ${esc(user?.role || 'admin')}</div>
          </div>
          <button class="btn btn-danger btn-sm" id="logout">Sair</button>
        </div>
      </section>

      <section class="card">
        <h2>Sobre</h2>
        <div class="card-sub">Afilia — catálogo de produtos de afiliado e estúdio de vídeos.</div>
        <p class="small muted" style="margin:0">
          Marco 1: catálogo interno, Shopee e base para o motor de vídeos.
          Tudo o que depende de credenciais de afiliado está pronto para receber o link ou a API.
        </p>
      </section>`

    document.getElementById('logout').addEventListener('click', async (event) => {
      const button = event.currentTarget
      button.disabled = true
      try {
        await api.post('/auth/logout', {})
      } catch {
        // mesmo que o servidor falhe, limpamos a sessão local
      }
      api.setToken('')
      toast('Sessão encerrada.')
      window.location.reload()
    })
  }
})()
