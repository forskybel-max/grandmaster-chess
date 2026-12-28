import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(__dirname, '..');
const schemaPath = path.join(serverDir, 'prisma', 'schema.prisma');

const dbUrl = process.env.DATABASE_URL?.trim() || 'file:/tmp/grandmaster.db';
process.env.DATABASE_URL = dbUrl;

const isPostgres = dbUrl.startsWith('postgres://') || dbUrl.startsWith('postgresql://');
let schema = fs.readFileSync(schemaPath, 'utf8');

if (isPostgres && schema.includes('provider = "sqlite"')) {
  console.log('[Boot] Switching Prisma datasource to PostgreSQL...');
  schema = schema.replace('provider = "sqlite"', 'provider = "postgresql"');
  fs.writeFileSync(schemaPath, schema, 'utf8');
  execSync('npx prisma generate', { cwd: serverDir, stdio: 'inherit' });
} else if (!isPostgres && schema.includes('provider = "postgresql"')) {
  console.log('[Boot] Switching Prisma datasource to SQLite...');
  schema = schema.replace('provider = "postgresql"', 'provider = "sqlite"');
  fs.writeFileSync(schemaPath, schema, 'utf8');
  execSync('npx prisma generate', { cwd: serverDir, stdio: 'inherit' });
}

if (!isPostgres || process.env.RUN_DB_PUSH_ON_BOOT === 'true') {
  console.log(`[Boot] Syncing Prisma schema (${isPostgres ? 'PostgreSQL' : 'SQLite'})...`);
  execSync('npx prisma db push --skip-generate', { cwd: serverDir, stdio: 'inherit' });
} else {
  console.log('[Boot] Using pre-synced PostgreSQL schema (fast boot).');
}

console.log('[Boot] Starting GRANDMASTER server...');
await import('../dist/index.js');
