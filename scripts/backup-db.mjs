import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

function loadEnvFileIfPresent(envPath) {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFileIfPresent(path.join(repoRoot, '.env'));
loadEnvFileIfPresent(path.join(repoRoot, 'backend', '.env'));

const connectionString =
  process.env.SUPABASE_DB_URL?.trim() || process.env.DATABASE_URL?.trim();

if (!connectionString) {
  console.error(
    'Missing database connection string. Set SUPABASE_DB_URL or DATABASE_URL in your environment.'
  );
  process.exit(1);
}

const backupsDir = path.join(repoRoot, 'backups');
fs.mkdirSync(backupsDir, { recursive: true });

const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const outputFile = path.join(backupsDir, `fitflow-backup-${timestamp}.sql`);

const args = [
  '--dbname',
  connectionString,
  '--no-owner',
  '--no-acl',
  '--clean',
  '--if-exists',
  '--file',
  outputFile,
];

const result = spawnSync('pg_dump', args, {
  stdio: ['ignore', 'inherit', 'pipe'],
  encoding: 'utf8',
});

if (result.error) {
  if (result.error.code === 'ENOENT') {
    console.error(
      'pg_dump not found. Install PostgreSQL client tools and ensure pg_dump is in your PATH.'
    );
  } else {
    console.error(`Failed to run pg_dump: ${result.error.message}`);
  }
  process.exit(1);
}

if (result.status !== 0) {
  if (fs.existsSync(outputFile)) {
    fs.rmSync(outputFile, { force: true });
  }
  const safeStderr = (result.stderr || '').replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[REDACTED_URL]');
  console.error(`pg_dump failed with exit code ${result.status}${safeStderr ? `:\n${safeStderr}` : ''}`);
  process.exit(result.status ?? 1);
}

console.log(`Database backup written to ${path.relative(repoRoot, outputFile)}`);
