import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { PrismaClient } from '../../generated/prisma/client.ts';

export function createDatabasePool(connectionString) {
  const pool = new pg.Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 3000,
    options: '-c timezone=UTC',
  });

  pool.on('error', () => console.error('An idle PostgreSQL connection failed.'));
  return pool;
}

export function createPrismaClient(pool) {
  return new PrismaClient({ adapter: new PrismaPg(pool, { disposeExternalPool: false }) });
}
