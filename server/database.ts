import pg from 'pg'

// Hardcode Neon connection for production
const neonUrl = 'postgresql://neondb_owner:npg_r31mUYMRFJzB@ep-royal-river-bdylyhmq-pooler.c-8.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require&uselibpqcompat=true'

const connectionConfig = process.env.NODE_ENV === 'production'
  ? { connectionString: neonUrl, ssl: 'require' }
  : (process.env.DATABASE_URL 
    ? { connectionString: process.env.DATABASE_URL, ssl: 'require' }
    : {
        host: process.env.POSTGRES_HOST ?? '127.0.0.1',
        port: Number(process.env.POSTGRES_PORT ?? '5432'),
        user: process.env.POSTGRES_USER,
        password: process.env.POSTGRES_PASSWORD,
        database: process.env.POSTGRES_DB,
        ssl: false
      })

export const database = new pg.Pool({
  ...connectionConfig,
  connectionTimeoutMillis: 5000,
  query_timeout: 5000,
  max: 5
})

database.on('error', () => {
  console.error('An idle PostgreSQL connection was interrupted.')
})

export async function checkDatabase() {
  await database.query('SELECT 1')
}
