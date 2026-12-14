const { parsePriceToCents } = require('./util')

const PRIVATE_HOSTS = [/^localhost$/i, /\.localhost$/i, /\.local$/i, /\.internal$/i]

function badRequest(message) {
  const err = new Error(message)
  err.status = 400
  return err
}

function isPrivateIpv4(host) {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (!match) return false
  const [a, b] = match.slice(1).map(Number)
  if (a === 0 || a === 10 || a === 127) return true
  if (a === 169 && b === 254) return true
  if (a === 192 && b === 168) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  return false
}

function assertPublicUrl(rawUrl) {
  let parsed
  try {
    parsed = new URL(String(rawUrl || '').trim())
  } catch {
    throw badRequest('URL inválida')
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw badRequest('URL inválida: use http ou https')
  }

  const host = parsed.hostname.toLowerCase()
  if (PRIVATE_HOSTS.some((pattern) => pattern.test(host))) {
    throw badRequest('URL não permitida')
  }
  if (isPrivateIpv4(host) || host === '::1' || host === '[::1]') {
    throw badRequest('URL não permitida')
  }

  return parsed.toString()
}

function decodeEntities(value) {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .trim()
}

function readMeta(html, keys) {
  const wanted = new Set(keys.map((key) => key.toLowerCase()))
  const tags = html.match(/<meta\b[^>]*>/gi) || []
  for (const tag of tags) {
    const prop = /(?:property|name)=["']([^"']+)["']/i.exec(tag)
    if (!prop || !wanted.has(prop[1].toLowerCase())) continue
    const content = /content=["']([^"']*)["']/i.exec(tag)
    if (content && content[1].trim()) return decodeEntities(content[1])
  }
  return null
}

function parseOpenGraph(html) {
  const text = String(html || '')
  const titleTag = /<title[^>]*>([^<]*)<\/title>/i.exec(text)
  const name = readMeta(text, ['og:title']) || (titleTag ? decodeEntities(titleTag[1]) : null)
  const imageUrl = readMeta(text, ['og:image', 'twitter:image'])
  const priceRaw = readMeta(text, ['product:price:amount', 'og:price:amount'])
  return {
    name,
    imageUrl,
    priceCents: priceRaw ? parsePriceToCents(priceRaw) : null
  }
}

async function fetchLinkMetadata(rawUrl, fetchImpl = fetch) {
  const url = assertPublicUrl(rawUrl)
  let response
  try {
    response = await fetchImpl(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(5000),
      headers: { 'user-agent': 'AfiliaBot/1.0', accept: 'text/html' }
    })
  } catch {
    const err = new Error('Não foi possível ler o link')
    err.status = 502
    throw err
  }
  if (!response.ok) {
    const err = new Error('Não foi possível ler o link')
    err.status = 502
    throw err
  }
  const html = (await response.text()).slice(0, 200_000)
  return parseOpenGraph(html)
}

module.exports = { assertPublicUrl, parseOpenGraph, fetchLinkMetadata }
