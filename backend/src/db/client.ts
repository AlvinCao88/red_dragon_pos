import postgres from 'postgres';

let client: postgres.Sql | undefined;

/**
 * Returns the backend-only PostgreSQL client. The connection is created only
 * when a database-backed route is called, so /health remains usable before
 * Supabase is configured.
 */
export function getDatabase(): postgres.Sql {
  if (client) {
    return client;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is required for database-backed API routes.');
  }

  client = postgres(connectionString);
  return client;
}

export async function closeDatabase(): Promise<void> {
  if (client) {
    await client.end();
    client = undefined;
  }
}
