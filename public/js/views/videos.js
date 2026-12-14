(function () {
  window.Afilia = window.Afilia || {}
  window.Afilia.views = window.Afilia.views || {}

  window.Afilia.views.videos = async function (root) {
    const { api, ui } = window.Afilia
    const { esc } = ui

    root.innerHTML = '<div class="empty"><div class="big">◌</div>Carregando...</div>'

    let data
    try {
      data = await api.get('/videos')
    } catch (err) {
      root.innerHTML = `<div class="empty"><div class="big">⚠</div>${esc(err.message)}</div>`
      return
    }

    const stages = [
      { num: 1, name: 'Catálogo', state: 'done', tag: 'pronto', text: 'Produtos e categorias organizados.' },
      { num: 2, name: 'Vídeos', state: 'soon', tag: 'em breve', text: 'Roteiro, narração e edição automática.' },
      { num: 3, name: 'Publicados', state: 'soon', tag: 'em breve', text: 'Exportação e envio para as redes.' }
    ]

    root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Vídeos</h1>
          <p>Transforme cada produto do catálogo em um vídeo vertical de vendas.</p>
        </div>
        <span class="badge violet" style="align-self:center">Marco 2</span>
      </div>

      <section class="card">
        <h2>Pipeline</h2>
        <div class="card-sub">O catálogo já está pronto. A geração de vídeos entra no próximo marco.</div>
        <div class="pipeline">
          ${stages.map((stage, index) => `
            ${index > 0 ? '<span class="pipeline-arrow">→</span>' : ''}
            <div class="pipeline-step ${stage.state}">
              <span class="num">${stage.num}</span> ${stage.name}
              <span class="badge ${stage.state === 'done' ? 'ready' : 'violet'}">${stage.tag}</span>
            </div>`).join('')}
        </div>
      </section>

      <section class="hero-soon">
        <span class="badge violet">Em breve</span>
        <h3>Geração de vídeos em breve</h3>
        <p>
          O motor de vídeo do Afilia vai montar cortes verticais (9:16) a partir dos produtos do catálogo,
          com roteiro, narração, legendas e chamada para o link de afiliado. Tudo em um fluxo determinístico,
          repetível e sem depender de edição manual.
        </p>
        <span class="badge" style="margin-top:16px">Sem botões quebrados: nada a fazer por aqui ainda</span>
      </section>

      <section class="card">
        <h2>Seus vídeos</h2>
        <div class="card-sub">Quando o motor entrar no ar, os vídeos gerados aparecem aqui.</div>
        ${data.jobs.length
          ? `<div class="job-list">${data.jobs.map((job) => `
              <div class="job-row">
                <span class="badge">${esc(job.status)}</span>
                <span class="mono small">${esc(job.id)}</span>
                <span class="small muted">template ${esc(job.template)}</span>
              </div>`).join('')}</div>`
          : `<div class="empty">
              <div class="big">▶</div>
              Nenhum vídeo gerado ainda.<br>
              <span class="small">Os vídeos vão nascer dos produtos ativos do seu catálogo.</span>
            </div>`}
      </section>

      <div class="grid-2">
        <section class="card">
          <h2>O que já está pronto</h2>
          <div class="card-sub">Base pronta para o motor de vídeo.</div>
          <ul class="check-list">
            <li>Catálogo interno com categorias, preços e comissões</li>
            <li>Conexão com a Shopee (ofertas e links de afiliado)</li>
            <li>Importação de produtos por CSV e por link</li>
            <li>Schema de jobs de vídeo preparado no banco</li>
          </ul>
        </section>
        <section class="card">
          <h2>O que vem no marco 2</h2>
          <div class="card-sub">Próximos passos previstos no design.</div>
          <ul class="check-list muted">
            <li>Roteiro gerado a partir do produto</li>
            <li>Narração e legendas</li>
            <li>Montagem vertical 9:16 com FFmpeg</li>
            <li>Fila de renderização e exportação</li>
          </ul>
        </section>
      </div>`
  }
})()
