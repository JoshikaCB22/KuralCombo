import { createApiApp } from './app'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import type { Request, Response } from 'express'

const app = createApiApp()
const distPath = resolve('./dist')

// Serve static files from dist (frontend)
app.use((req: Request, res: Response, next: any) => {
  // Skip API routes
  if (req.path.startsWith('/api')) {
    return next()
  }
  
  // Try to serve static file
  try {
    const filePath = resolve(distPath, req.path.slice(1))
    const content = readFileSync(filePath)
    
    // Set correct content type
    if (filePath.endsWith('.html')) res.type('text/html')
    else if (filePath.endsWith('.js')) res.type('application/javascript')
    else if (filePath.endsWith('.css')) res.type('text/css')
    else if (filePath.endsWith('.json')) res.type('application/json')
    
    res.send(content)
  } catch {
    // File not found, serve index.html for SPA routing
    try {
      const indexPath = resolve(distPath, 'index.html')
      const content = readFileSync(indexPath)
      res.type('text/html').send(content)
    } catch {
      res.status(404).json({ error: { message: 'Not found.' } })
    }
  }
})

// API routes handled by createApiApp

const host = process.env.SERVER_HOST ?? '0.0.0.0'
const port = Number(process.env.PORT ?? process.env.SERVER_PORT ?? 10000)

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer from 1 to 65535.')
}

const server = app.listen(port, host, () => {
  console.log(`SmaranSaathi (full-stack) listening on ${host}:${port}`)
})

process.once('SIGINT', () => server.close())
process.once('SIGTERM', () => server.close())
