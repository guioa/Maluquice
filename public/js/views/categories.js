(function () {
  window.Afilia = window.Afilia || {}
  window.Afilia.views = window.Afilia.views || {}

  const COLORS = ['#8B5CF6', '#22D3EE', '#F97316', '#34D399', '#F472B6', '#FACC15', '#60A5FA']

  window.Afilia.views.categories = async function (root) {
    const { api, ui } = window.Afilia
    const { esc, openModal, toast } = ui

    let categories = []

    root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Categorias</h1>
          <p>Organize o catálogo por tema para facilitar a criação de vídeos.</p>
        </div>
        <button class="btn" id="new-category">+ Nova categoria</button>
      </div>
      <div id="categories-area"><div class="empty"><div class="big">◌</div>Carregando categorias...</div></div>`

    const area = document.getElementById('categories-area')

    async function load() {
      try {
        categories = await api.get('/categories')
        render()
      } catch (err) {
        area.innerHTML = `<div class="empty"><div class="big">⚠</div>${esc(err.message)}</div>`
      }
    }

    function render() {
      if (!categories.length) {
        area.innerHTML = `
          <div class="empty">
            <div class="big">◈</div>
            Nenhuma categoria ainda.<br>
            <button class="btn btn-ghost btn-sm" id="empty-category" style="margin-top:12px">Criar categoria</button>
          </div>`
        document.getElementById('empty-category')?.addEventListener('click', () => openCategoryModal())
        return
      }

      area.innerHTML = `<div class="cat-grid">${categories.map((category) => `
        <div class="cat-card">
          <span class="cat-dot" style="background:${esc(category.color)}"></span>
          <div class="cat-info">
            <div class="cat-name">${esc(category.name)}</div>
            <div class="cat-count">${category.productCount} produto(s) ativo(s)</div>
          </div>
          <div class="cat-actions">
            <button class="icon-btn" data-edit="${category.id}" title="Editar">✎</button>
            <button class="icon-btn danger" data-remove="${category.id}" title="Remover">✕</button>
          </div>
        </div>`).join('')}</div>`

      area.querySelectorAll('[data-edit]').forEach((button) => {
        button.addEventListener('click', () => {
          const category = categories.find((item) => item.id === button.dataset.edit)
          if (category) openCategoryModal(category)
        })
      })
      area.querySelectorAll('[data-remove]').forEach((button) => {
        button.addEventListener('click', async () => {
          const category = categories.find((item) => item.id === button.dataset.remove)
          if (!category) return
          const warning = category.productCount
            ? `\n\n${category.productCount} produto(s) ficarão sem categoria.`
            : ''
          if (!confirm(`Remover a categoria "${category.name}"?${warning}`)) return
          try {
            await api.del(`/categories/${category.id}`)
            toast('Categoria removida.')
            await load()
          } catch (err) {
            toast(err.message, 'error')
          }
        })
      })
    }

    function openCategoryModal(category = null) {
      const editing = Boolean(category)
      const selected = category?.color || COLORS[categories.length % COLORS.length]
      const overlay = openModal(`
        <form id="category-form">
          <h3>${editing ? 'Editar categoria' : 'Nova categoria'}</h3>
          <div class="field">
            <label>Nome *</label>
            <input name="name" required value="${esc(category?.name || '')}" placeholder="Casa & Cozinha">
          </div>
          <div class="field">
            <label>Cor</label>
            <div class="color-row">
              ${COLORS.map((color) => `
                <label class="color-swatch" style="background:${color}">
                  <input type="radio" name="color" value="${color}"${color === selected ? ' checked' : ''}>
                </label>`).join('')}
            </div>
          </div>
          <p class="small" id="category-error" style="color:var(--red);min-height:16px"></p>
          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" data-close>Cancelar</button>
            <button type="submit" class="btn">${editing ? 'Salvar' : 'Criar categoria'}</button>
          </div>
        </form>`)

      const form = overlay.querySelector('#category-form')
      const errorBox = overlay.querySelector('#category-error')
      overlay.querySelector('[data-close]').addEventListener('click', () => overlay.remove())

      form.addEventListener('submit', async (event) => {
        event.preventDefault()
        const submit = form.querySelector('button[type="submit"]')
        submit.disabled = true
        errorBox.textContent = ''
        const payload = {
          name: form.name.value.trim(),
          color: form.color.value
        }
        try {
          if (editing) await api.put(`/categories/${category.id}`, payload)
          else await api.post('/categories', payload)
          overlay.remove()
          toast(editing ? 'Categoria atualizada.' : 'Categoria criada.')
          await load()
        } catch (err) {
          errorBox.textContent = err.message
        } finally {
          submit.disabled = false
        }
      })
    }

    document.getElementById('new-category').addEventListener('click', () => openCategoryModal())
    await load()
  }
})()
