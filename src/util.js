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

module.exports = { newId, nowIso, slugify }
