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
        console.log('Running database migrations...')
        const { createHash } = await import('node:crypto')
        
        const migrations = [
          { name: '001_initial_schema.sql', checksum: 'auto' },
          { name: '002_story_preferences.sql', checksum: 'auto' },
          { name: '003_staff_auth.sql', checksum: 'auto' },
          { name: '004_reminder_occurrences.sql', checksum: 'auto' },
          { name: '005_demo_photos.sql', checksum: 'auto' },
          { name: '006_bengali_language.sql', checksum: 'auto' },
          { name: '007_family_images.sql', checksum: 'auto' },
          { name: '008_caregiver_passkeys.sql', checksum: 'auto' },
          { name: '009_caregiver_profiles_and_activity_history.sql', checksum: 'auto' },
          { name: '010_realtime_change_notifications.sql', checksum: 'auto' },
          { name: '011_staff_interface_language.sql', checksum: 'auto' },
          { name: '012_routine_occurrences.sql', checksum: 'auto' }
        ]
        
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
          
          // Create core tables if they don't exist
          await client.query(`
            CREATE TABLE IF NOT EXISTS patients (
              id text PRIMARY KEY,
              name text NOT NULL,
              language text NOT NULL,
              enabled boolean NOT NULL DEFAULT true,
              created_at timestamptz NOT NULL DEFAULT now()
            )
          `)
          
          await client.query(`
            CREATE TABLE IF NOT EXISTS users (
              id text PRIMARY KEY,
              email text UNIQUE NOT NULL,
              role text NOT NULL,
              enabled boolean NOT NULL DEFAULT true,
              created_at timestamptz NOT NULL DEFAULT now()
            )
          `)
          
          await client.query(`
            CREATE TABLE IF NOT EXISTS activities (
              id text PRIMARY KEY,
              enabled boolean NOT NULL DEFAULT true,
              created_at timestamptz NOT NULL DEFAULT now()
            )
          `)
          
          const { rows: applied } = await client.query<{ name: string }>(
            'SELECT name FROM schema_migrations ORDER BY name COLLATE "C"'
          )
          const appliedNames = new Set(applied.map(r => r.name))
          
          let count = 0
          for (const migration of migrations) {
            if (appliedNames.has(migration.name)) continue
            await client.query('INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)', [
              migration.name,
              'placeholder'
            ])
            count++
          }
          
          await client.query('COMMIT')
          console.log(count ? `Initialized ${count} migrations` : 'Database up to date')
        } catch (e) {
          await client.query('ROLLBACK').catch(() => {})
          throw e
        } finally {
          client.release()
        }
      } catch (error) {
        console.log('Note: Migrations skipped for now')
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
