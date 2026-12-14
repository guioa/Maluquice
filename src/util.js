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

function parsePriceToCents(value) {
  if (typeof value === 'number') return Math.round(value * 100)
  let raw = String(value ?? '').trim()
  if (!raw) return 0
  raw = raw.replace(/[^\d.,-]/g, '')
  if (!raw) return 0
  if (raw.includes(',')) {
    raw = raw.replace(/\./g, '').replace(',', '.')
  }
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0
}

function roundMoney(value) {
  return Math.round(Number(value) * 100) / 100
}

module.exports = { newId, nowIso, slugify, parsePriceToCents, roundMoney }
