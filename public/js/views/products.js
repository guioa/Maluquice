(function () {
  window.Afilia = window.Afilia || {}
  window.Afilia.views = window.Afilia.views || {}

  const PLATFORMS = [
    { value: 'shopee', label: 'Shopee' },
    { value: 'hotmart', label: 'Hotmart' },
    { value: 'kiwify', label: 'Kiwify' },
    { value: 'outra', label: 'Outra' }
  ]

  const platformLabel = (value) =>
    (PLATFORMS.find((platform) => platform.value === value) || { label: 'Outra' }).label

  const platformClass = (value) =>
    ['shopee', 'hotmart', 'kiwify'].includes(value) ? value : ''

  window.Afilia.views.products = async function (root) {
    const { api, ui } = window.Afilia
    const { esc, money, openModal, toast } = ui

    const state = {
      products: [],
      categories: [],
      filters: {
        q: sessionStorage.getItem('afilia_search') || '',
        category: '',
        platform: '',
        minCommission: ''
      }
    }
    sessionStorage.removeItem('afilia_search')

    root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Produtos</h1>
          <p>Catálogo interno de produtos que vão alimentar os vídeos.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-ghost" id="import-csv">Importar CSV</button>
          <button class="btn" id="new-product">+ Novo produto</button>
        </div>
      </div>

      <div class="filters">
        <input id="filter-q" placeholder="Buscar por nome..." value="${esc(state.filters.q)}">
        <select id="filter-category"><option value="">Todas as categorias</option></select>
        <select id="filter-platform">
          <option value="">Todas as plataformas</option>
          ${PLATFORMS.map((p) => `<option value="${p.value}">${p.label}</option>`).join('')}
        </select>
        <select id="filter-commission">
          <option value="">Comissão mínima</option>
          <option value="5">5%+</option>
          <option value="10">10%+</option>
          <option value="15">15%+</option>
          <option value="20">20%+</option>
        </select>
        <button class="btn btn-ghost btn-sm" id="clear-filters">Limpar</button>
      </div>

      <div id="products-area"><div class="empty"><div class="big">◌</div>Carregando produtos...</div></div>`

    const area = document.getElementById('products-area')

    function query() {
      const params = new URLSearchParams({ status: 'all' })
      if (state.filters.q) params.set('q', state.filters.q)
      if (state.filters.category) params.set('category', state.filters.category)
      if (state.filters.platform) params.set('platform', state.filters.platform)
      if (state.filters.minCommission) params.set('minCommission', state.filters.minCommission)
      return `/products?${params.toString()}`
    }

    function categoryName(id) {
      return state.categories.find((category) => category.id === id)?.name || ''
    }

    function card(product) {
      const thumb = product.images?.[0]
        ? `<img src="${esc(product.images[0])}" alt="" loading="lazy">`
        : esc((product.name || '?').slice(0, 1).toUpperCase())
      const archived = product.status === 'archived'
      return `
        <article class="product-card${archived ? ' archived' : ''}">
          <div class="product-thumb">${thumb}</div>
          <div class="product-body">
            <div class="product-name">${esc(product.name)}</div>
            <div class="product-price">${money(product.priceCents)}</div>
            <div class="product-meta">
              <span class="badge ${platformClass(product.platform)}">${platformLabel(product.platform)}</span>
              ${product.commissionPct ? `<span class="badge violet">${product.commissionPct}%</span>` : ''}
              ${product.categoryId ? `<span class="badge">${esc(categoryName(product.categoryId))}</span>` : ''}
              ${product.affiliateUrl ? '<span class="badge ready">link pronto</span>' : ''}
              ${archived ? '<span class="badge">arquivado</span>' : ''}
            </div>
            <div class="product-actions">
              <button class="btn btn-ghost btn-sm" data-edit="${product.id}">Editar</button>
              ${product.platform === 'shopee'
                ? `<button class="btn btn-ghost btn-sm" data-link="${product.id}" title="Gerar link de afiliado">Link</button>`
                : ''}
              <button class="btn btn-ghost btn-sm" data-archive="${product.id}">${archived ? 'Reativar' : 'Arquivar'}</button>
            </div>
          </div>
        </article>`
    }

    async function load() {
      area.innerHTML = '<div class="empty"><div class="big">◌</div>Carregando produtos...</div>'
      try {
        const [products, categories] = await Promise.all([
          api.get(query()),
          api.get('/categories')
        ])
        state.products = products
        state.categories = categories
        render()
      } catch (err) {
        area.innerHTML = `<div class="empty"><div class="big">⚠</div>${esc(err.message)}</div>`
      }
    }

    function render() {
      const select = document.getElementById('filter-category')
      const current = select.value
      select.innerHTML = '<option value="">Todas as categorias</option>' +
        state.categories.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')
      select.value = current

      if (!state.products.length) {
        area.innerHTML = `
          <div class="empty">
            <div class="big">□</div>
            Nenhum produto encontrado.<br>
            <button class="btn btn-ghost btn-sm" id="empty-new" style="margin-top:12px">Cadastrar o primeiro produto</button>
          </div>`
        document.getElementById('empty-new')?.addEventListener('click', () => openProductModal())
        return
      }

      area.innerHTML = `<div class="products-grid">${state.products.map(card).join('')}</div>`

      area.querySelectorAll('[data-edit]').forEach((button) => {
        button.addEventListener('click', () => {
          const product = state.products.find((item) => item.id === button.dataset.edit)
          if (product) openProductModal(product)
        })
      })
      area.querySelectorAll('[data-archive]').forEach((button) => {
        button.addEventListener('click', async () => {
          const product = state.products.find((item) => item.id === button.dataset.archive)
          if (!product) return
          const next = product.status === 'archived' ? 'active' : 'archived'
          try {
            await api.put(`/products/${product.id}`, { status: next })
            toast(next === 'archived' ? 'Produto arquivado.' : 'Produto reativado.')
            await load()
          } catch (err) {
            toast(err.message, 'error')
          }
        })
      })
      area.querySelectorAll('[data-link]').forEach((button) => {
        button.addEventListener('click', async () => {
          button.disabled = true
          try {
            const out = await api.post('/shopee/link', { productId: button.dataset.link })
            toast(out.mock ? 'Link demonstrativo gerado (modo demo).' : 'Link de afiliado gerado.')
            await load()
          } catch (err) {
            toast(err.message, 'error')
          } finally {
            button.disabled = false
          }
        })
      })
    }

    function optionsHtml(selected) {
      return PLATFORMS.map(
        (platform) =>
          `<option value="${platform.value}"${platform.value === selected ? ' selected' : ''}>${platform.label}</option>`
      ).join('')
    }

    function categoryOptions(selected) {
      return '<option value="">Sem categoria</option>' +
        state.categories
          .map((c) => `<option value="${c.id}"${c.id === selected ? ' selected' : ''}>${esc(c.name)}</option>`)
          .join('')
    }

    function openProductModal(product = null) {
      const editing = Boolean(product)
      const overlay = openModal(`
        <form id="product-form">
          <h3>${editing ? 'Editar produto' : 'Novo produto'}</h3>
          <div class="field">
            <label>Nome *</label>
            <input name="name" required value="${esc(product?.name || '')}">
          </div>
          <div class="field">
            <label>Descrição</label>
            <textarea name="description">${esc(product?.description || '')}</textarea>
          </div>
          <div class="row">
            <div class="field">
              <label>Preço (R$)</label>
              <input name="price" inputmode="decimal" placeholder="199,90" value="${product ? (product.priceCents / 100).toFixed(2).replace('.', ',') : ''}">
            </div>
            <div class="field">
              <label>Comissão (%)</label>
              <input name="commissionPct" type="number" min="0" max="100" step="0.1" value="${product?.commissionPct ?? ''}">
            </div>
          </div>
          <div class="row">
            <div class="field">
              <label>Categoria</label>
              <select name="categoryId">${categoryOptions(product?.categoryId)}</select>
            </div>
            <div class="field">
              <label>Plataforma</label>
              <select name="platform">${optionsHtml(product?.platform || 'shopee')}</select>
            </div>
          </div>
          <div class="field">
            <label>Link do produto no marketplace</label>
            <div class="inline-field">
              <input name="sourceUrl" placeholder="https://shopee.com.br/produto-i.1.2" value="${esc(product?.sourceUrl || '')}">
              <button type="button" class="btn btn-ghost btn-sm" id="fetch-meta">Buscar dados</button>
            </div>
          </div>
          <div class="field">
            <label>Imagens (uma URL por linha)</label>
            <textarea name="images" placeholder="https://...">${esc((product?.images || []).join('\n'))}</textarea>
          </div>
          <p class="small muted" id="product-error" style="color:var(--red);min-height:16px"></p>
          <div class="modal-actions">
            ${editing ? '<button type="button" class="btn btn-danger btn-sm" id="delete-product" style="margin-right:auto">Excluir</button>' : ''}
            <button type="button" class="btn btn-ghost" data-close>Cancelar</button>
            <button type="submit" class="btn">${editing ? 'Salvar alterações' : 'Criar produto'}</button>
          </div>
        </form>`)

      const form = overlay.querySelector('#product-form')
      const errorBox = overlay.querySelector('#product-error')

      overlay.querySelector('[data-close]').addEventListener('click', () => overlay.remove())

      overlay.querySelector('#fetch-meta').addEventListener('click', async (event) => {
        const button = event.currentTarget
        const url = form.sourceUrl.value.trim()
        if (!url) {
          errorBox.textContent = 'Cole o link do produto primeiro.'
          return
        }
        button.disabled = true
        button.textContent = 'Buscando...'
        try {
          const meta = await api.post('/products/fetch-link', { url })
          if (meta.name) form.name.value = meta.name
          if (meta.priceCents != null) {
            form.price.value = (meta.priceCents / 100).toFixed(2).replace('.', ',')
          }
          if (meta.imageUrl && !form.images.value.trim()) form.images.value = meta.imageUrl
          errorBox.textContent = ''
          toast('Dados do link carregados.')
        } catch (err) {
          errorBox.textContent = err.message
        } finally {
          button.disabled = false
          button.textContent = 'Buscar dados'
        }
      })

      overlay.querySelector('#delete-product')?.addEventListener('click', async () => {
        if (!confirm(`Excluir "${product.name}"? Essa ação não pode ser desfeita.`)) return
        try {
          await api.del(`/products/${product.id}`)
          overlay.remove()
          toast('Produto excluído.')
          await load()
        } catch (err) {
          errorBox.textContent = err.message
        }
      })

      form.addEventListener('submit', async (event) => {
        event.preventDefault()
        const submit = form.querySelector('button[type="submit"]')
        submit.disabled = true
        errorBox.textContent = ''
        const payload = {
          name: form.name.value.trim(),
          description: form.description.value,
          priceCents: ui.parseMoney(form.price.value),
          commissionPct: Number(form.commissionPct.value) || 0,
          categoryId: form.categoryId.value || null,
          platform: form.platform.value,
          sourceUrl: form.sourceUrl.value.trim(),
          images: form.images.value.split('\n').map((line) => line.trim()).filter(Boolean)
        }
        try {
          if (editing) await api.put(`/products/${product.id}`, payload)
          else await api.post('/products', payload)
          overlay.remove()
          toast(editing ? 'Produto atualizado.' : 'Produto criado.')
          await load()
        } catch (err) {
          errorBox.textContent = err.message
        } finally {
          submit.disabled = false
        }
      })
    }

    function openImportModal() {
      const overlay = openModal(`
        <form id="import-form">
          <h3>Importar produtos por CSV</h3>
          <p class="small muted" style="margin-top:-8px">
            Colunas: <span class="mono">name, price, commission_pct, category, platform, url, image</span>.
            A primeira linha é o cabeçalho. Campos com vírgula devem ir entre aspas.
          </p>
          <div class="field">
            <label>Arquivo CSV</label>
            <input type="file" id="csv-file" accept=".csv,text/csv">
          </div>
          <div class="field">
            <label>Ou cole o conteúdo</label>
            <textarea name="csv" rows="7" placeholder="name,price,commission_pct,category,platform,url,image"></textarea>
          </div>
          <div id="import-result" class="small" style="min-height:18px"></div>
          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" data-close>Cancelar</button>
            <button type="submit" class="btn">Importar</button>
          </div>
        </form>`)

      const form = overlay.querySelector('#import-form')
      const result = overlay.querySelector('#import-result')
      overlay.querySelector('[data-close]').addEventListener('click', () => overlay.remove())

      overlay.querySelector('#csv-file').addEventListener('change', async (event) => {
        const file = event.target.files?.[0]
        if (!file) return
        form.csv.value = await file.text()
      })

      form.addEventListener('submit', async (event) => {
        event.preventDefault()
        const csv = form.csv.value
        if (!csv.trim()) {
          result.innerHTML = '<span style="color:var(--red)">Informe um arquivo ou cole o CSV.</span>'
          return
        }
        const submit = form.querySelector('button[type="submit"]')
        submit.disabled = true
        try {
          const out = await api.post('/products/import', { csv })
          result.innerHTML = `<span style="color:var(--green)">${out.created} produto(s) importado(s).</span>` +
            (out.errors.length
              ? `<ul class="small" style="color:var(--red);margin:8px 0 0 18px">${out.errors
                  .map((error) => `<li>Linha ${error.line}: ${esc(error.error)}</li>`)
                  .join('')}</ul>`
              : '')
          await load()
          if (!out.errors.length) {
            overlay.remove()
            toast(`${out.created} produto(s) importado(s).`)
          }
        } catch (err) {
          result.innerHTML = `<span style="color:var(--red)">${esc(err.message)}</span>`
        } finally {
          submit.disabled = false
        }
      })
    }

    document.getElementById('new-product').addEventListener('click', () => openProductModal())
    document.getElementById('import-csv').addEventListener('click', openImportModal)

    let searchTimer = null
    document.getElementById('filter-q').addEventListener('input', (event) => {
      clearTimeout(searchTimer)
      searchTimer = setTimeout(() => {
        state.filters.q = event.target.value.trim()
        load()
      }, 300)
    })
    document.getElementById('filter-category').addEventListener('change', (event) => {
      state.filters.category = event.target.value
      load()
    })
    document.getElementById('filter-platform').addEventListener('change', (event) => {
      state.filters.platform = event.target.value
      load()
    })
    document.getElementById('filter-commission').addEventListener('change', (event) => {
      state.filters.minCommission = event.target.value
      load()
    })
    document.getElementById('clear-filters').addEventListener('click', () => {
      state.filters = { q: '', category: '', platform: '', minCommission: '' }
      document.getElementById('filter-q').value = ''
      document.getElementById('filter-category').value = ''
      document.getElementById('filter-platform').value = ''
      document.getElementById('filter-commission').value = ''
      load()
    })

    await load()

    if (sessionStorage.getItem('afilia_open_product_modal')) {
      sessionStorage.removeItem('afilia_open_product_modal')
      openProductModal()
    }
  }
})()
