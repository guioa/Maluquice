(function () {
  window.Afilia = window.Afilia || {}
  window.Afilia.views = window.Afilia.views || {}

  window.Afilia.views.integrations = async function (root) {
    const { api, ui } = window.Afilia
    const { esc, money, toast } = ui

    const state = {
      integration: null,
      offers: [],
      mock: false,
      lastLink: ''
    }

    root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Integrações</h1>
          <p>Conecte marketplaces para importar ofertas e gerar links de afiliado.</p>
        </div>
      </div>

      <section class="card">
        <div class="integration-head">
          <div class="shopee-logo">
            <span class="mark">S</span>
            <div>
              <div>Shopee</div>
              <div class="small muted">Open API de afiliados</div>
            </div>
          </div>
          <span class="status-pill" id="shopee-status">Carregando...</span>
        </div>

        <div class="notice">
          As credenciais são da <strong>Open API de afiliados da Shopee</strong>, não da conta de comprador.
          O acesso precisa ser aprovado no <span class="mono">affiliate.shopee.com.br/open_api</span> e a aprovação pode levar até 2 semanas.
          Sem credenciais, tudo funciona em <strong>modo demonstração</strong> com ofertas de exemplo.
        </div>

        <form id="shopee-form" style="margin-top:18px">
          <div class="row">
            <div class="field">
              <label>App ID</label>
              <input name="appId" placeholder="ex.: 18300000000">
            </div>
            <div class="field">
              <label>Sub ID (opcional)</label>
              <input name="subId" placeholder="ex.: afilia">
            </div>
          </div>
          <div class="field">
            <label>Secret</label>
            <input name="secret" type="password" autocomplete="new-password" placeholder="Deixe vazio para manter o segredo atual">
            <p class="small muted" style="margin:6px 0 0">O segredo é criptografado (AES-256-GCM) e nunca é exibido de volta.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn" type="submit">Salvar credenciais</button>
            <button class="btn btn-ghost" type="button" id="test-connection">Testar conexão</button>
          </div>
          <p class="small" id="shopee-feedback" style="min-height:18px;margin:10px 0 0"></p>
        </form>
      </section>

      <section class="card">
        <h2>Buscar ofertas</h2>
        <div class="card-sub">Pesquise produtos na Shopee e adicione direto ao catálogo.</div>
        <div class="filters">
          <input id="offer-q" placeholder="Ex.: fone bluetooth">
          <button class="btn btn-sm" id="search-offers">Buscar ofertas</button>
        </div>
        <div id="offers-area"></div>
      </section>

      <section class="card">
        <h2>Gerar link de afiliado</h2>
        <div class="card-sub">Cole a URL de um produto Shopee para gerar o link curto de afiliado.</div>
        <div class="inline-field">
          <input id="link-url" placeholder="https://shopee.com.br/produto-i.1.2">
          <button class="btn btn-sm" id="generate-link">Gerar link</button>
        </div>
        <div id="link-result" style="margin-top:12px"></div>
      </section>`

    const statusPill = document.getElementById('shopee-status')
    const form = document.getElementById('shopee-form')
    const feedback = document.getElementById('shopee-feedback')
    const offersArea = document.getElementById('offers-area')
    const linkResult = document.getElementById('link-result')

    function renderStatus() {
      const integration = state.integration
      const status = integration?.status || 'disconnected'
      statusPill.className = 'status-pill'
      if (status === 'connected') {
        statusPill.classList.add('ok')
        statusPill.textContent = '● Conectado'
      } else if (status === 'error') {
        statusPill.classList.add('err')
        statusPill.textContent = '● Erro na conexão'
      } else if (integration?.appId && integration?.secretMasked) {
        statusPill.classList.add('demo')
        statusPill.textContent = '● Credenciais sem teste'
      } else {
        statusPill.classList.add('demo')
        statusPill.textContent = '● Modo demonstração'
      }
    }

    async function loadIntegration() {
      try {
        state.integration = await api.get('/integrations/shopee')
      } catch (err) {
        feedback.textContent = err.message
        feedback.style.color = 'var(--red)'
        state.integration = null
      }
      const integration = state.integration
      form.appId.value = integration?.appId || ''
      form.subId.value = integration?.subId || ''
      form.secret.value = ''
      form.secret.placeholder = integration?.secretMasked
        ? `Segredo salvo (${integration.secretMasked}) — deixe vazio para manter`
        : 'Cole o secret da Open API'
      renderStatus()
    }

    function offerCard(offer) {
      const thumb = offer.imageUrl
        ? `<img src="${esc(offer.imageUrl)}" alt="" loading="lazy">`
        : '<div style="aspect-ratio:1/1;display:grid;place-items:center;color:rgba(255,255,255,.2);font-size:26px">□</div>'
      return `
        <div class="offer">
          ${thumb}
          <div class="offer-body">
            <div class="offer-name" title="${esc(offer.name)}">${esc(offer.name || 'Oferta sem nome')}</div>
            <div class="offer-price">${money(offer.priceCents)}</div>
            <div class="small muted">${offer.commissionPct || 0}% comissão</div>
            <button class="btn btn-sm" data-use="${esc(offer.itemId ?? '')}">Usar produto</button>
          </div>
        </div>`
    }

    function renderOffers() {
      if (!state.offers.length) {
        offersArea.innerHTML = '<div class="empty">Nenhuma oferta carregada. Faça uma busca.</div>'
        return
      }
      offersArea.innerHTML = `
        <p class="small muted" style="margin:12px 0 0">
          ${state.mock ? 'Ofertas de demonstração (nenhuma credencial salva).' : 'Ofertas retornadas pela Shopee.'}
        </p>
        <div class="offers-grid">${state.offers.map(offerCard).join('')}</div>`

      offersArea.querySelectorAll('[data-use]').forEach((button) => {
        button.addEventListener('click', async () => {
          const offer = state.offers.find((item) => String(item.itemId) === button.dataset.use)
          if (!offer) return
          button.disabled = true
          try {
            const demo = state.mock
            await api.post('/products', {
              name: offer.name,
              priceCents: offer.priceCents,
              commissionPct: offer.commissionPct,
              platform: 'shopee',
              sourceUrl: demo ? '' : offer.offerLink || '',
              affiliateUrl: demo ? '' : offer.offerLink || '',
              images: offer.imageUrl ? [offer.imageUrl] : []
            })
            toast(demo ? 'Oferta demo adicionada (sem link real).' : 'Oferta adicionada ao catálogo.')
            button.textContent = 'Adicionado'
          } catch (err) {
            toast(err.message, 'error')
            button.disabled = false
          }
        })
      })
    }

    async function searchOffers() {
      const button = document.getElementById('search-offers')
      const query = document.getElementById('offer-q').value.trim()
      button.disabled = true
      offersArea.innerHTML = '<div class="empty"><div class="big">◌</div>Buscando ofertas...</div>'
      try {
        const out = await api.get(`/shopee/offers?q=${encodeURIComponent(query)}&limit=12`)
        state.offers = out.offers || []
        state.mock = Boolean(out.mock)
        renderOffers()
      } catch (err) {
        offersArea.innerHTML = `<div class="empty"><div class="big">⚠</div>${esc(err.message)}</div>`
      } finally {
        button.disabled = false
      }
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault()
      const submit = form.querySelector('button[type="submit"]')
      submit.disabled = true
      feedback.style.color = 'var(--muted)'
      feedback.textContent = 'Salvando...'
      try {
        const payload = {
          appId: form.appId.value.trim(),
          subId: form.subId.value.trim()
        }
        if (form.secret.value.trim()) payload.secret = form.secret.value.trim()
        await api.put('/integrations/shopee', payload)
        await loadIntegration()
        feedback.style.color = 'var(--green)'
        feedback.textContent = 'Credenciais salvas. Use "Testar conexão" para validar.'
        toast('Credenciais salvas.')
      } catch (err) {
        feedback.style.color = 'var(--red)'
        feedback.textContent = err.message
      } finally {
        submit.disabled = false
      }
    })

    document.getElementById('test-connection').addEventListener('click', async (event) => {
      const button = event.currentTarget
      button.disabled = true
      feedback.style.color = 'var(--muted)'
      feedback.textContent = 'Testando...'
      try {
        const out = await api.post('/integrations/shopee/test', {})
        feedback.style.color = out.status === 'error' ? 'var(--red)' : 'var(--green)'
        feedback.textContent = out.message
        await loadIntegration()
      } catch (err) {
        feedback.style.color = 'var(--red)'
        feedback.textContent = err.message
      } finally {
        button.disabled = false
      }
    })

    document.getElementById('search-offers').addEventListener('click', searchOffers)
    document.getElementById('offer-q').addEventListener('keydown', (event) => {
      if (event.key === 'Enter') searchOffers()
    })

    document.getElementById('generate-link').addEventListener('click', async (event) => {
      const button = event.currentTarget
      const url = document.getElementById('link-url').value.trim()
      if (!url) {
        linkResult.innerHTML = '<span class="small" style="color:var(--red)">Cole a URL do produto.</span>'
        return
      }
      button.disabled = true
      linkResult.innerHTML = '<span class="small muted">Gerando...</span>'
      try {
        const out = await api.post('/shopee/link', { productUrl: url })
        state.lastLink = out.shortLink || ''
        linkResult.innerHTML = `
          <div class="link-result-box">
            <span class="mono small">${esc(state.lastLink)}</span>
            <button class="btn btn-ghost btn-sm" id="copy-link">Copiar</button>
          </div>
          ${out.mock ? '<p class="small" style="color:#fcd34d;margin:8px 0 0">Link demonstrativo: sem credenciais reais, o destino é fictício.</p>' : ''}`
        document.getElementById('copy-link').addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(state.lastLink)
            toast('Link copiado.')
          } catch {
            toast('Não foi possível copiar automaticamente.', 'error')
          }
        })
      } catch (err) {
        linkResult.innerHTML = `<span class="small" style="color:var(--red)">${esc(err.message)}</span>`
      } finally {
        button.disabled = false
      }
    })

    await loadIntegration()
    renderOffers()
  }
})()
