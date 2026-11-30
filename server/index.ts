import { createApiApp } from './app.ts'
import { database } from './database.ts'
import { startChangeListener, stopChangeListener } from './realtime.ts'

// Cache buster: 68e317e
const host = process.env.SERVER_HOST ?? '0.0.0.0'
const port = Number(process.env.SERVER_PORT ?? process.env.PORT ?? '3000')
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('SERVER_PORT must be an integer from 1 to 65535.')
}
if (process.env.NODE_ENV === 'production') {
  const origin = process.env.AUTH_ORIGIN
  let validOrigin = false
  try {
    const parsed = new URL(origin ?? '')
    validOrigin = parsed.protocol === 'https:' && parsed.origin === origin
  } catch { /* Invalid origins are rejected by the production configuration check. */ }
  if (!process.env.POSTGRES_PASSWORD || process.env.POSTGRES_PASSWORD === 'local-demo-password-only' ||
      process.env.EVALUATION_MODE === 'true' || !validOrigin) {
    throw new Error('Production requires a non-demo PostgreSQL password, EVALUATION_MODE=false, and an exact HTTPS AUTH_ORIGIN.')
  }
}

const app = createApiApp()
const server = app.listen(port, host, async () => {
  console.log(`SmaranSaathi API listening on ${host}:${port}`)
  
  // Run migrations on first startup if needed
  if (process.env.NODE_ENV === 'production') {
    try {
      const { execSync } = await import('node:child_process')
      console.log('Running database migrations...')
      execSync('node --env-file-if-exists=.env.production --experimental-strip-types server/db-tools.ts migrate', {
        stdio: 'inherit',
        env: process.env
      })
      console.log('Migrations complete.')
    } catch (error) {
      console.error('Migration warning:', error instanceof Error ? error.message : 'Failed')
      // Continue anyway - migrations might have already been applied
    }
  }
  
  // Start realtime listener in background
  startChangeListener().catch(error => {
    console.error('Error starting realtime listener:', error instanceof Error ? error.message : 'unknown')
  })
})

function shutdown() {
  void stopChangeListener().catch(() => {
    console.error('Could not close the real-time database listener cleanly.')
    process.exitCode = 1
  })
  server.close(() => {
    void database.end().catch(() => {
      console.error('Could not close the database pool cleanly.')
      process.exitCode = 1
    })
  })
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
