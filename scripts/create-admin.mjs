// პირველი ადმინისტრატორის შექმნა ან პაროლის შეცვლა.
// გამოყენება:
//   npm run create-admin            -> ლოკალური ბაზა (wrangler dev)
//   npm run create-admin -- --remote -> Cloudflare-ზე განთავსებული ბაზა
// მომხმარებელი და პაროლი იკითხება .env ფაილიდან (ADMIN_USERNAME, ADMIN_PASSWORD) ან ტერმინალში.
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';

function loadEnv() {
  if (!existsSync('.env')) return {};
  const out = {};
  for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

const env = { ...loadEnv(), ...process.env };
const remote = process.argv.includes('--remote');
const rl = createInterface({ input: process.stdin, output: process.stdout });
const username = (env.ADMIN_USERNAME || (await rl.question('მომხმარებლის სახელი: '))).trim();
const password = env.ADMIN_PASSWORD || (await rl.question('პაროლი (მინ. 10 სიმბოლო): '));
rl.close();

if (!/^[A-Za-z0-9._@-]{3,64}$/.test(username)) {
  console.error('მომხმარებლის სახელში გამოიყენეთ ლათინური ასოები, ციფრები ან . _ @ - (3–64 სიმბოლო).');
  process.exit(1);
}
if (password.length < 10) {
  console.error('პაროლი უნდა იყოს მინიმუმ 10 სიმბოლო.');
  process.exit(1);
}

const ITER = 100000;
const salt = randomBytes(16);
const hash = pbkdf2Sync(password, salt, ITER, 32, 'sha256');
const stored = `pbkdf2$${ITER}$${salt.toString('base64')}$${hash.toString('base64')}`;
const sql = `INSERT INTO admins (username, pass_hash) VALUES ('${username}', '${stored}') ON CONFLICT(username) DO UPDATE SET pass_hash = excluded.pass_hash; DELETE FROM sessions WHERE admin_id = (SELECT id FROM admins WHERE username = '${username}');`;

execFileSync('npx', ['wrangler', 'd1', 'execute', 'avejis-db', remote ? '--remote' : '--local', '--command', sql], { stdio: 'inherit' });
console.log(`\n✓ ადმინისტრატორი „${username}“ მზადაა (${remote ? 'Cloudflare' : 'ლოკალური'} ბაზა). შედით: /admin`);
