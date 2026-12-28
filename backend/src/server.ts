import 'dotenv/config';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createApp } from './app';
import { backUpDatabase, openDatabase, type Database } from './db/database';
import { businessDate } from './orders';

const root = resolve(__dirname, '..');
const port = Number(process.env.PORT ?? 3000);
const pin = process.env.POS_PIN?.trim();
if (!pin) {
  console.error('POS_PIN is not set. Copy backend/.env.example to backend/.env and choose a staff PIN.');
  process.exit(1);
}

let db: Database | undefined;
const server = createServer();
server.on('error', (error: NodeJS.ErrnoException) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? `The POS is already running on port ${port}. Stop that copy first (Ctrl+C in its terminal), then start again.`
      : `Could not start on port ${port}: ${error.message}`,
  );
  process.exit(1);
});

// The database is opened only once the port is ours. Opening it upgrades it, which
// must never happen underneath an older copy that is still taking orders.
server.listen(port, () => {
  const databasePath = resolve(root, process.env.DATABASE_PATH ?? 'data/pos.sqlite');
  const database = openDatabase(databasePath);
  db = database;
  server.on('request', createApp(database, { pin, webDirectory: resolve(root, '../frontend/dist') }));

  const backUp = () => {
    try {
      backUpDatabase(database, join(dirname(databasePath), 'backups'), businessDate());
    } catch (error) {
      console.error('Backup failed:', error);
    }
  };
  backUp();
  setInterval(backUp, 60 * 60 * 1000).unref();

  console.log(`Food World POS is running at http://localhost:${port}`);
  for (const address of Object.values(networkInterfaces()).flat()) {
    if (address?.family === 'IPv4' && !address.internal) {
      console.log(`  On other devices: http://${address.address}:${port}`);
    }
  }
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => {
      db?.close();
      process.exit(0);
    });
    server.closeAllConnections();
  });
}
