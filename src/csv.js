function splitRows(text) {
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (ch !== '\r') {
      field += ch
    }
  }
  row.push(field)
  rows.push(row)
  return rows.filter((cells) => cells.some((cell) => String(cell).trim() !== ''))
}

function parseCsv(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '')
  const rows = splitRows(clean)
  if (rows.length < 2) return []
  const header = rows[0].map((cell) => String(cell).trim().toLowerCase())
  return rows.slice(1).map((cells) => {
    const record = {}
    header.forEach((key, index) => {
      record[key] = String(cells[index] ?? '').trim()
    })
    return record
  })
}

module.exports = { parseCsv }
