const dns = require('node:dns/promises')
const net = require('node:net')
const { parsePriceToCents } = require('./util')

const MAX_BYTES = 200_000
const MAX_REDIRECTS = 5

const PRIVATE_HOSTS = [
  /^localhost$/i,
  /\.localhost$/i,
  /\.local$/i,
  /\.internal$/i,
  /\.localdomain$/i
]

function badRequest(message) {
  const err = new Error(message)
  err.status = 400
  return err
}

function badGateway(message = 'Não foi possível ler o link') {
  const err = new Error(message)
  err.status = 502
  err.expose = true
  return err
}

function isPrivateIpv4(address) {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(address)
  if (!match) return false
  const [a, b, c] = match.slice(1).map(Number)

  if (a === 0 || a === 10 || a === 127) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 192 && b === 0 && c === 0) return true
  if (a === 192 && b === 0 && c === 2) return true
  if (a === 198 && (b === 18 || b === 19)) return true
  if (a === 198 && b === 51 && c === 100) return true
  if (a === 203 && b === 0 && c === 113) return true
  if (a >= 224) return true
  return false
}

function ipv4FromMappedHex(hex) {
  const match = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(hex)
  if (!match) return null
  const hi = parseInt(match[1], 16)
  const lo = parseInt(match[2], 16)
  return [hi >> 8, hi & 0xff, lo >> 8, lo & 0xff].join('.')
}

function isPrivateIpv6(address) {
  const value = address.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0]

  if (value === '::' || value === '::1') return true
  if (/^f[cd][0-9a-f]{0,2}:/.test(value)) return true
  if (/^fe[89ab][0-9a-f]?:/.test(value)) return true
  if (/^ff[0-9a-f]{0,2}:/.test(value)) return true
  if (/^2001:db8:/.test(value)) return true
  if (/^100::/.test(value)) return true
  if (/^64:ff9b:/.test(value)) return true

  const mappedDotted = /^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(value)
  if (mappedDotted) return isPrivateIpv4(mappedDotted[1])

  const mappedHex = ipv4FromMappedHex(value)
  if (mappedHex) return isPrivateIpv4(mappedHex)

  return false
}

function isPrivateAddress(address) {
  const clean = String(address || '').replace(/^\[|\]$/g, '')
  const version = net.isIP(clean)
  if (version === 4) return isPrivateIpv4(clean)
  if (version === 6) return isPrivateIpv6(clean)
  return true
}

async function defaultLookup(hostname) {
  return dns.lookup(hostname, { all: true, verbatim: true })
}

async function assertPublicUrl(rawUrl, options = {}) {
  let parsed
  try {
    parsed = new URL(String(rawUrl || '').trim())
  } catch {
    throw badRequest('URL inválida')
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw badRequest('URL inválida: use http ou https')
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (!host) throw badRequest('URL inválida')
  if (PRIVATE_HOSTS.some((pattern) => pattern.test(host))) {
    throw badRequest('URL não permitida')
  }

  if (net.isIP(host)) {
    if (isPrivateAddress(host)) throw badRequest('URL não permitida')
    return parsed.toString()
  }

  const lookup = options.lookup || defaultLookup
  let addresses
  try {
    addresses = await lookup(host)
  } catch {
    throw badRequest('URL não permitida')
  }
  if (!Array.isArray(addresses) || addresses.length === 0) {
    throw badRequest('URL não permitida')
  }

  for (const entry of addresses) {
    const address = typeof entry === 'string' ? entry : entry?.address
    if (isPrivateAddress(address)) throw badRequest('URL não permitida')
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

async function readCapped(response, limit) {
  if (!response.body) {
    return (await response.text()).slice(0, limit)
  }

  const reader = response.body.getReader()
  const chunks = []
  let received = 0

  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      const chunk = Buffer.from(value)
      const remaining = limit - received
      if (chunk.length > remaining) {
        chunks.push(chunk.subarray(0, remaining))
        received = limit
        break
      }
      chunks.push(chunk)
      received += chunk.length
      if (received >= limit) break
    }
  } finally {
    try {
      await reader.cancel()
    } catch {
      // stream já encerrado
    }
  }

  return Buffer.concat(chunks).toString('utf8')
}

async function fetchLinkMetadata(rawUrl, fetchImpl = fetch, options = {}) {
  let current = await assertPublicUrl(rawUrl, options)

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    let response
    try {
      response = await fetchImpl(current, {
        redirect: 'manual',
        signal: AbortSignal.timeout(5000),
        headers: { 'user-agent': 'AfiliaBot/1.0', accept: 'text/html' }
      })
    } catch {
      throw badGateway()
    }

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers?.get?.('location')
      if (!location) throw badGateway()
      current = await assertPublicUrl(new URL(location, current).toString(), options)
      continue
    }

    if (!response.ok) throw badGateway()

    const html = await readCapped(response, MAX_BYTES)
    return parseOpenGraph(html)
  }

  throw badGateway('Muitos redirecionamentos')
}

module.exports = {
  assertPublicUrl,
  parseOpenGraph,
  fetchLinkMetadata,
  isPrivateAddress
}
