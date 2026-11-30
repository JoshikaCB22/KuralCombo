import pg from 'pg'

const connectionConfig = process.env.DATABASE_URL 
  ? { 
      connectionString: process.env.DATABASE_URL,
      ssl: 'require'
    }
  : {
      host: process.env.POSTGRES_HOST ?? '127.0.0.1',
      port: Number(process.env.POSTGRES_PORT ?? '5432'),
      user: process.env.POSTGRES_USER,
      password: process.env.POSTGRES_PASSWORD,
      database: process.env.POSTGRES_DB,
      ssl: process.env.NODE_ENV === 'production' ? 'require' : false
    }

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
