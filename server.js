const { createApp } = require('./src/app')
const { config } = require('./src/config')
const { openDb } = require('./src/db')
const { seed } = require('./src/seed')

const db = openDb(config.dbPath)
seed(db, config)

const app = createApp({ db, config })

app.listen(config.port, () => {
  console.log(`${config.appName} v${config.version} em http://localhost:${config.port}`)
})
