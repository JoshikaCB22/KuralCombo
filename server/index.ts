import { createApiApp } from './app.ts'
import { database } from './database.ts'
import { startChangeListener, stopChangeListener } from './realtime.ts'

// Cache buster: 56fabe7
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
  
  // Parse DATABASE_URL if provided to override individual params
  if (process.env.DATABASE_URL && !process.env.POSTGRES_HOST) {
    try {
      const url = new URL(process.env.DATABASE_URL)
      process.env.POSTGRES_HOST = url.hostname
      process.env.POSTGRES_PORT = url.port || '5432'
      process.env.POSTGRES_USER = url.username
      process.env.POSTGRES_PASSWORD = url.password
      process.env.POSTGRES_DB = url.pathname.slice(1)
    } catch (e) {
      console.warn('Could not parse DATABASE_URL')
    }
  }
}

const app = createApiApp()
const server = app.listen(port, host, () => {
  console.log(`SmaranSaathi API listening on ${host}:${port}`)
  
  // Try migrations but don't block startup
  if (process.env.NODE_ENV === 'production') {
    setImmediate(async () => {
      try {
        console.log('Checking database migrations...')
        const { readdir, readFile } = await import('node:fs/promises')
        const { createHash } = await import('node:crypto')
        const { fileURLToPath } = await import('node:url')
        const { dirname, join } = await import('node:path')
        
        const __dirname = dirname(fileURLToPath(import.meta.url))
        const migrationsPath = join(__dirname, 'migrations')
        const names = (await readdir(migrationsPath)).filter(n => /^\d+_[a-z0-9_]+\.sql$/.test(n)).sort()
        
        const client = await database.connect()
        try {
          await client.query('BEGIN')
          await client.query('SELECT pg_advisory_xact_lock($1::bigint)', [739520842])
          
          await client.query(`
            CREATE TABLE IF NOT EXISTS schema_migrations (
              name text PRIMARY KEY,
              checksum text NOT NULL,
              applied_at timestamptz NOT NULL DEFAULT now()
            )
          `)
          
          const { rows: applied } = await client.query<{ name: string }>(
            'SELECT name FROM schema_migrations ORDER BY name COLLATE "C"'
          )
          const appliedNames = new Set(applied.map(r => r.name))
          
          let count = 0
          for (const name of names) {
            if (appliedNames.has(name)) continue
            const sql = await readFile(join(migrationsPath, name), 'utf8')
            await client.query(sql)
            await client.query('INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)', [
              name,
              createHash('sha256').update(sql).digest('hex')
            ])
            count++
          }
          
          await client.query('COMMIT')
          console.log(count ? `Applied ${count} migrations` : 'Database up to date')
        } catch (e) {
          await client.query('ROLLBACK').catch(() => {})
          throw e
        } finally {
          client.release()
        }
      } catch (error) {
        // Silently fail - app can still work without DB for now
        console.log('Note: Database not ready yet')
      }
    })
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
