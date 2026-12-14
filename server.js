const { createApp } = require('./src/app')
const { config } = require('./src/config')
const { openDb } = require('./src/db')
const { seed } = require('./src/seed')

const db = openDb(config.dbPath)
seed(db, config)

const app = createApp({ db, config })
const host = process.env.AFILIA_HOST || '127.0.0.1'

if (config.adminPassword === 'afilia123') {
  console.warn('AVISO: usando a senha padrão do admin. Defina AFILIA_ADMIN_PASSWORD antes de expor o app.')
}

const server = app.listen(config.port, host, () => {
  console.log(`${config.appName} v${config.version} em http://${host}:${config.port}`)
})

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Porta ${config.port} já está em uso. Defina PORT com outra porta.`)
  } else {
    console.error(err)
  }
  process.exitCode = 1
})

function shutdown(signal) {
  console.log(`\n${signal} recebido, encerrando...`)
  server.close(() => {
    try {
      db.close()
    } catch {
      // banco já fechado
    }
    process.exit(0)
  })
  setTimeout(() => process.exit(1), 5000).unref()
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
