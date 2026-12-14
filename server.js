const { createApp } = require('./src/app')
const { config } = require('./src/config')

const app = createApp({ db: null, config })

app.listen(config.port, () => {
  console.log(`${config.appName} v${config.version} em http://localhost:${config.port}`)
})
