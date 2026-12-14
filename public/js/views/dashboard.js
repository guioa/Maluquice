(function () {
  window.Afilia = window.Afilia || {}
  window.Afilia.views = window.Afilia.views || {}

  window.Afilia.views.dashboard = async function (root) {
    const { api, ui, router } = window.Afilia
    const { esc, money } = ui

    root.innerHTML = '<div class="empty"><div class="big">◌</div>Carregando dashboard...</div>'

    let data
    try {
      data = await api.get('/dashboard')
    } catch (err) {
      root.innerHTML = `<div class="empty"><div class="big">⚠</div>${esc(err.message)}</div>`
      return
    }

    const { totals, topCategories, latestProducts } = data
    const maxCategory = Math.max(1, ...topCategories.map((c) => c.count))

    const stat = (label, value, hint) => `
      <div class="stat">
        <div class="label">${label}</div>
        <div class="value">${value}</div>
        <div class="hint">${hint}</div>
      </div>`

    const bars = topCategories.length
      ? topCategories.map((cat) => `
          <div class="bar-row">
            <span title="${esc(cat.name)}" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(cat.name)}</span>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.round((cat.count / maxCategory) * 100)}%;background:linear-gradient(90deg, ${esc(cat.color || '#8B5CF6')}, #22d3ee)"></div></div>
            <span class="muted" style="text-align:right">${cat.count}</span>
          </div>`).join('')
      : '<div class="empty">Nenhuma categoria ainda.</div>'

    const latest = latestProducts.length
      ? latestProducts.map((product) => `
          <div class="product-mini">
            <div class="product-mini-thumb">${product.images?.[0]
              ? `<img src="${esc(product.images[0])}" alt="" loading="lazy">`
              : esc((product.name || '?').slice(0, 1).toUpperCase())}</div>
            <div style="min-width:0;flex:1">
              <div class="product-mini-name">${esc(product.name)}</div>
              <div class="small muted">${esc(product.platform)} · ${product.commissionPct || 0}% comissão</div>
            </div>
            <div class="product-mini-price">${money(product.priceCents)}</div>
          </div>`).join('')
      : '<div class="empty">Nenhum produto ainda.</div>'

    root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Visão geral</h1>
          <p>Acompanhe o catálogo e o que está pronto para virar vídeo.</p>
        </div>
        <button class="btn" id="dash-new">+ Novo produto</button>
      </div>

      <div class="stats">
        ${stat('Produtos', totals.products, `${totals.activeProducts} ativos no catálogo`)}
        ${stat('Categorias', totals.categories, 'organizadas por tema')}
        ${stat('Vídeos', totals.videos, 'geração chega no marco 2')}
        ${stat('Prontos p/ vídeo', totals.activeProducts, 'produtos ativos disponíveis')}
      </div>

      <div class="grid-2">
        <section class="card">
          <h2>Produtos recentes</h2>
          <div class="card-sub">Os últimos itens adicionados ao catálogo.</div>
          <div class="product-mini-list">${latest}</div>
        </section>
        <section class="card">
          <h2>Top categorias</h2>
          <div class="card-sub">Distribuição de produtos ativos por categoria.</div>
          <div class="bar-chart">${bars}</div>
        </section>
      </div>

      <section class="card">
        <h2>Pipeline do Afilia</h2>
        <div class="card-sub">Do catálogo ao vídeo publicado.</div>
        <div class="pipeline">
          <div class="pipeline-step done"><span class="num">1</span> Catálogo <span class="badge ready">pronto</span></div>
          <span class="pipeline-arrow">→</span>
          <div class="pipeline-step soon"><span class="num">2</span> Vídeos <span class="badge violet">em breve</span></div>
          <span class="pipeline-arrow">→</span>
          <div class="pipeline-step soon"><span class="num">3</span> Publicados <span class="badge violet">em breve</span></div>
        </div>
      </section>`

    document.getElementById('dash-new').addEventListener('click', () => {
      sessionStorage.setItem('afilia_open_product_modal', '1')
      router.go('/produtos')
    })
  }
})()
