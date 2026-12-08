// ადმინისტრატორის ავტორიზაცია: PBKDF2 პაროლის ჰეში D1-ში, სესია HttpOnly ქუქიში.

const ITERATIONS = 100000; // Cloudflare Workers-ის PBKDF2 ზღვარი
const SESSION_DAYS = 30;
const COOKIE = 'adm';

function b64(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}
function unb64(s) {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
}

// ფორმატი: pbkdf2$<iterations>$<salt b64>$<hash b64>
export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const bits = await pbkdf2(password, salt, ITERATIONS);
  return `pbkdf2$${ITERATIONS}$${b64(salt)}$${b64(bits)}`;
}

export async function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const bits = new Uint8Array(await pbkdf2(password, unb64(parts[2]), Number(parts[1])));
  const expected = unb64(parts[3]);
  if (bits.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < bits.length; i++) diff |= bits[i] ^ expected[i];
  return diff === 0;
}

async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function readCookie(request, name) {
  const h = request.headers.get('cookie') || '';
  for (const part of h.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}

export async function getAdmin(request, env) {
  const token = readCookie(request, COOKIE);
  if (!token || token.length < 20) return null;
  const row = await env.DB.prepare(
    'SELECT a.id, a.username, s.expires_at FROM sessions s JOIN admins a ON a.id = s.admin_id WHERE s.token_hash = ?'
  ).bind(await sha256(token)).first();
  if (!row || row.expires_at < Date.now()) return null;
  return { id: row.id, username: row.username };
}

function cookieHeader(request, value, maxAge) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

const MAX_FAILS = 8;
const WINDOW_MS = 15 * 60 * 1000;

export async function login(request, env, username, password) {
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  const since = Date.now() - WINDOW_MS;
  const fails = await env.DB.prepare('SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND ts > ?').bind(ip, since).first();
  if (fails && fails.n >= MAX_FAILS) {
    return { error: 'ძალიან ბევრი წარუმატებელი მცდელობა. სცადეთ 15 წუთში.', status: 429 };
  }
  const admin = await env.DB.prepare('SELECT id, pass_hash FROM admins WHERE username = ?').bind(String(username || '').trim()).first();
  const ok = admin ? await verifyPassword(String(password || ''), admin.pass_hash) : false;
  if (!ok) {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO login_attempts (ip, ts) VALUES (?, ?)').bind(ip, Date.now()),
      env.DB.prepare('DELETE FROM login_attempts WHERE ts < ?').bind(since),
    ]);
    return { error: 'მომხმარებელი ან პაროლი არასწორია.', status: 401 };
  }
  const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
  const token = [...tokenBytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  const maxAge = SESSION_DAYS * 86400;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO sessions (token_hash, admin_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), admin.id, Date.now() + maxAge * 1000),
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(Date.now()),
    env.DB.prepare('DELETE FROM login_attempts WHERE ip = ?').bind(ip),
  ]);
  return { cookie: cookieHeader(request, token, maxAge) };
}

export async function logout(request, env) {
  const token = readCookie(request, COOKIE);
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  return cookieHeader(request, '', 0);
}
