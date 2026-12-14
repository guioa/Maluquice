const { createHash, randomBytes } = require('node:crypto')
const { parsePriceToCents } = require('./util')

const ENDPOINT = 'https://open-api.affiliate.shopee.com.br/graphql'

function signShopee(appId, timestamp, payload, secret) {
  return createHash('sha256')
    .update(String(appId) + String(timestamp) + payload + String(secret))
    .digest('hex')
}

function friendlyError(message) {
  const err = new Error(message)
  err.status = 502
  err.expose = true
  return err
}

function demoOffers() {
  const base = [
    { itemId: 1001, name: 'Fone Bluetooth TWS (demo)', priceCents: 8990, commissionPct: 12, imageUrl: 'https://picsum.photos/seed/afilia-shopee-1/600/600' },
    { itemId: 1002, name: 'Organizador de cozinha (demo)', priceCents: 3490, commissionPct: 15, imageUrl: 'https://picsum.photos/seed/afilia-shopee-2/600/600' },
    { itemId: 1003, name: 'Luminária LED de mesa (demo)', priceCents: 5990, commissionPct: 10, imageUrl: 'https://picsum.photos/seed/afilia-shopee-3/600/600' },
    { itemId: 1004, name: 'Kit skincare facial (demo)', priceCents: 7490, commissionPct: 18, imageUrl: 'https://picsum.photos/seed/afilia-shopee-4/600/600' },
    { itemId: 1005, name: 'Garrafa térmica 1L (demo)', priceCents: 4590, commissionPct: 8, imageUrl: 'https://picsum.photos/seed/afilia-shopee-5/600/600' }
  ]
  return base.map((offer) => ({ ...offer, offerLink: `https://s.shopee.com.br/DEMO-${String(offer.itemId)}` }))
}

function mapOffer(node) {
  return {
    itemId: Number(node.itemId) || null,
    name: node.productName || '',
    priceCents: parsePriceToCents(node.priceMin),
    commissionPct: Number(node.commissionRate) || 0,
    imageUrl: node.imageUrl || null,
    offerLink: node.offerLink || null
  }
}

function createShopeeClient({ appId, secret, subId = '', fetchImpl = fetch, endpoint = ENDPOINT }) {
  const mode = appId && secret ? 'live' : 'demo'

  async function request(query) {
    const payload = JSON.stringify({ query })
    const timestamp = Math.floor(Date.now() / 1000)
    const signature = signShopee(appId, timestamp, payload, secret)

    let response
    try {
      response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `SHA256 Credential=${appId}, Signature=${signature}, Timestamp=${timestamp}`
        },
        body: payload,
        signal: AbortSignal.timeout(10_000)
      })
    } catch (err) {
      if (err?.name === 'AbortError' || err?.name === 'TimeoutError') {
        throw friendlyError('A Shopee demorou para responder. Tente novamente em instantes.')
      }
      throw friendlyError('Não foi possível falar com a Shopee agora')
    }

    if (response.status === 401) throw friendlyError('Erro de autenticação com a Shopee: confira App ID e Secret')
    if (response.status === 429) throw friendlyError('Limite de requisições da Shopee atingido. Tente novamente em instantes.')
    if (!response.ok) throw friendlyError('A Shopee respondeu com erro. Tente novamente.')

    const body = await response.json()
    if (Array.isArray(body.errors) && body.errors.length > 0) {
      throw friendlyError(body.errors[0].message || 'A Shopee recusou a consulta')
    }
    return body.data || {}
  }

  async function offers({ q = '', page = 1, limit = 20 } = {}) {
    if (mode === 'demo') return { mock: true, offers: demoOffers() }

    const safePage = Math.max(1, Number(page) || 1)
    const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20))
    const keyword = JSON.stringify(String(q || ''))
    const data = await request(
      `query { productOfferV2(keyword: ${keyword}, page: ${safePage}, limit: ${safeLimit}) { nodes { itemId productName priceMin commissionRate imageUrl offerLink } } }`
    )
    const nodes = data.productOfferV2?.nodes || []
    return { mock: false, offers: nodes.map(mapOffer) }
  }

  async function generateLink(originUrl) {
    if (mode === 'demo') {
      return { mock: true, shortLink: `https://s.shopee.com.br/DEMO-${randomBytes(4).toString('hex')}` }
    }

    const subIds = subId ? [String(subId)] : []
    const data = await request(
      `mutation { generateShortLink(input: { originUrl: ${JSON.stringify(String(originUrl))}, subIds: ${JSON.stringify(subIds)} }) { shortLink } }`
    )
    return { mock: false, shortLink: data.generateShortLink?.shortLink || null }
  }

  async function test() {
    await offers({ q: '', page: 1, limit: 1 })
    return { ok: true, mode }
  }

  return { mode, offers, generateLink, test }
}

module.exports = { signShopee, createShopeeClient, ENDPOINT }
