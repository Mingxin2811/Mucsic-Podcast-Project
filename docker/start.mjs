import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { migrateDatabase } from './scripts/migrations.js';

const password = readFileSync('/run/credentials/password', 'utf8').trim();
process.env.DATABASE_URL = 'postgresql://soundwave:' + password + '@db:5432/soundwave';

for (const key of ['JWT_SECRET_BASE64URL', 'OTP_HMAC_SECRET_BASE64URL', 'GUEST_COOKIE_SECRET_BASE64URL']) {
  const file = '/app/data/' + key;
  if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString('base64url'), { mode: 0o600 });
  process.env[key] = readFileSync(file, 'utf8');
}

await migrateDatabase(process.env.DATABASE_URL);
const seeded = '/app/data/.seeded';
if (!existsSync(seeded)) {
  console.log('Đang khởi tạo dữ liệu demo từ database/seed_media ...');
  const output = execFileSync(process.execPath, ['prisma/seed.js'], { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' });
  console.log(output.split('\n').find(line => line.startsWith('- Tracks:')));
  writeFileSync(seeded, new Date().toISOString());
}

await import('./src/server.js');
