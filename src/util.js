const { randomUUID } = require('node:crypto')

function newId() {
  return randomUUID()
}

function nowIso() {
  return new Date().toISOString()
}

function slugify(text) {
  return String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function normalizeSeparators(raw, separator) {
  const parts = raw.split(separator)
  if (parts.length === 1) return raw
  const last = parts[parts.length - 1]
  if (parts.length > 2 || last.length === 3) return parts.join('')
  return `${parts.slice(0, -1).join('')}.${last}`
}

/**
 * Converte texto em centavos.
 * Regras: com vírgula e ponto, o último separador é o decimal; com um único
 * separador, exatamente 3 dígitos depois dele indicam milhar (1.234 = 1234,00),
 * 1–2 dígitos indicam decimal (199,90 = 199,90).
 */
function parsePriceToCents(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.round(value * 100) : 0
  }

  let raw = String(value ?? '').trim()
  if (!raw) return 0
  const negative = raw.includes('-')
  raw = raw.replace(/[^\d.,]/g, '')
  if (!raw) return 0

  const hasComma = raw.includes(',')
  const hasDot = raw.includes('.')
  let normalized

  if (hasComma && hasDot) {
    const lastComma = raw.lastIndexOf(',')
    const lastDot = raw.lastIndexOf('.')
    normalized = lastComma > lastDot
      ? raw.replace(/\./g, '').replace(',', '.')
      : raw.replace(/,/g, '')
  } else if (hasComma) {
    normalized = normalizeSeparators(raw, ',')
  } else if (hasDot) {
    normalized = normalizeSeparators(raw, '.')
  } else {
    normalized = raw
  }

  const parsed = Number(normalized)
  if (!Number.isFinite(parsed)) return 0
  const cents = Math.round(parsed * 100)
  return negative ? -cents : cents
}

function roundMoney(value) {
  return Math.round(Number(value) * 100) / 100
}

module.exports = { newId, nowIso, slugify, parsePriceToCents, roundMoney }
