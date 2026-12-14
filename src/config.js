const path = require('node:path')

const config = {
  appName: 'Afilia',
  version: '1.0.0',
  port: Number(process.env.PORT || 3100),
  dbPath: process.env.AFILIA_DB || path.resolve(__dirname, '..', 'data', 'afilia.db'),
  encryptionKey: process.env.AFILIA_ENCRYPTION_KEY || '',
  adminEmail: process.env.AFILIA_ADMIN_EMAIL || 'admin@afilia.local',
  adminPassword: process.env.AFILIA_ADMIN_PASSWORD || 'afilia123',
  seedDemo: process.env.AFILIA_SEED_DEMO !== '0',
  sessionDays: 7
}

module.exports = { config }
