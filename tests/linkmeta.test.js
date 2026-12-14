const { test } = require('node:test')
const assert = require('node:assert/strict')
const { assertPublicUrl, parseOpenGraph, fetchLinkMetadata } = require('../src/linkmeta')

const publicLookup = async () => [{ address: '93.184.216.34', family: 4 }]
const loopbackLookup = async () => [{ address: '127.0.0.1', family: 4 }]

test('assertPublicUrl aceita http(s) público', async () => {
  assert.equal(
    await assertPublicUrl('https://shopee.com.br/produto-i.1.2', { lookup: publicLookup }),
    'https://shopee.com.br/produto-i.1.2'
  )
})

test('assertPublicUrl bloqueia loopback, faixas privadas e protocolos', async () => {
  const blocked = [
    'http://127.0.0.1/x',
    'http://10.0.0.5/x',
    'http://192.168.1.1/x',
    'http://172.20.0.1/x',
    'http://169.254.169.254/latest/meta-data',
    'http://localhost:3000/x',
    'http://app.localhost/x',
    'http://localhost.localdomain/x',
    'http://100.64.0.1/x',
    'http://[::1]/x',
    'http://[::ffff:127.0.0.1]/x',
    'http://[fc00::1]/x',
    'http://[fe80::1]/x',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'ftp://example.com/x'
  ]
  for (const url of blocked) {
    await assert.rejects(() => assertPublicUrl(url, { lookup: publicLookup }), /URL/, url)
  }
})

test('assertPublicUrl bloqueia hostnames que resolvem para a rede interna', async () => {
  for (const host of ['localtest.me', '127.0.0.1.nip.io', 'app.internal']) {
    await assert.rejects(
      () => assertPublicUrl(`http://${host}/x`, { lookup: loopbackLookup }),
      /URL/,
      host
    )
  }
  await assert.rejects(
    () => assertPublicUrl('http://public.example/x', {
      lookup: async () => [{ address: '169.254.169.254', family: 4 }]
    }),
    /URL/
  )
  await assert.rejects(
    () => assertPublicUrl('http://public.example/x', {
      lookup: async () => [{ address: 'fd00::1', family: 6 }]
    }),
    /URL/
  )
})

test('parseOpenGraph cai para title e lê preço', () => {
  const html = '<title>Loja</title><meta property="product:price:amount" content="129,90">'
  assert.deepEqual(parseOpenGraph(html), { name: 'Loja', imageUrl: null, priceCents: 12990 })
})

test('fetchLinkMetadata rejeita redirecionamento para a rede interna', async () => {
  const calls = []
  const fakeFetch = async (url) => {
    calls.push(url)
    return new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/segredo' } })
  }

  await assert.rejects(
    () => fetchLinkMetadata('https://public.example/x', fakeFetch, { lookup: publicLookup }),
    /URL/
  )
  assert.equal(calls.length, 1)
})

test('fetchLinkMetadata segue redirecionamento público e lê a página final', async () => {
  let call = 0
  const fakeFetch = async () => {
    call += 1
    if (call === 1) {
      return new Response(null, { status: 301, headers: { location: 'https://public.example/final' } })
    }
    return new Response('<meta property="og:title" content="Produto final">', { status: 200 })
  }

  const meta = await fetchLinkMetadata('https://public.example/x', fakeFetch, { lookup: publicLookup })
  assert.equal(meta.name, 'Produto final')
})

test('fetchLinkMetadata limita o corpo lido a 200 KB', async () => {
  const giant = 'x'.repeat(400_000)
  const fakeFetch = async () => new Response(giant, { status: 200, headers: { 'content-type': 'text/html' } })
  const meta = await fetchLinkMetadata('https://public.example/x', fakeFetch, { lookup: publicLookup })
  assert.equal(meta.name, null)
})
