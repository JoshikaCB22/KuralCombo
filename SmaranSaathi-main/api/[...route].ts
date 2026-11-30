import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createApiApp } from '../server/app'

let app: ReturnType<typeof createApiApp> | null = null

function getApp() {
  if (!app) {
    app = createApiApp()
  }
  return app
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const expressApp = getApp()

  // Set the request URL to include /api prefix for Express routing
  if (!req.url?.startsWith('/api')) {
    req.url = `/api${req.url || ''}`
  }

  return new Promise<void>((resolve) => {
    expressApp(req as any, res as any, () => {
      if (!res.headersSent) {
        res.status(404).json({ error: { message: 'Route not found.' } })
      }
      resolve()
    })
  })
}
