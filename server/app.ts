import express from 'express'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { api, apiErrors } from './api.ts'
import { checkDatabase } from './database.ts'

const __dirname = dirname(fileURLToPath(import.meta.url))

export function createApiApp() {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1)

  app.get('/api/health', async (_request, response) => {
    response.set('Cache-Control', 'no-store')
    try {
      await checkDatabase()
      response.status(200).json({ status: 'ok', database: 'connected' })
    } catch {
      response.status(503).json({ status: 'degraded', database: 'unavailable' })
    }
  })

  // Resource routers parse their own WAV and vendor JSON payloads.
  app.use('/api', express.json({ limit: '64kb' }), api)

  // Serve frontend static files
  const distPath = join(__dirname, '..', 'dist')
  app.use(express.static(distPath))
  
  // SPA fallback: serve index.html for all non-API routes
  app.get('*', (_request, response) => {
    response.sendFile(join(distPath, 'index.html'), { maxAge: 3600000 })
  })

  app.use(apiErrors)
  return app
}
