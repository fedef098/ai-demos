// Seed for admin: signs in the QA admin account (ADMIN_EMAIL / ADMIN_PASSWORD from the
// Playwright suite's .env; the test key skips its 2FA) and writes its storageState.
// Also creates a fresh +test owner for the admin to find. Never prints a credential.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appendFileSync, readFileSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { premiumOwner, API } from './lib/premium-owner.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const stateDir = join(here, '.state');
const env = readFileSync(process.env.WIG_PLAYWRIGHT_ENV ?? join(process.env.HOME, 'clawdio/apps/playwright-tests/.env'), 'utf8');
const read = (k) => (env.match(new RegExp(`^${k}=(.*)$`, 'm')) ?? [])[1]?.trim();
const key = readFileSync(process.env.DEMO_AUTOMATION_HEADER_FILE, 'utf8').trim();

const r = await fetch(`${API}/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-test-key': key },
  body: JSON.stringify({ email: read('ADMIN_EMAIL'), password: read('ADMIN_PASSWORD') }),
});
if (!r.ok) throw new Error(`admin login ${r.status}`);
const setCookie = r.headers.getSetCookie().find((c) => c.startsWith('wig_token'));
if (!setCookie) throw new Error('admin login returned no session cookie');
const [cookieName, token] = setCookie.split(';')[0].split('=');
const expires = Math.floor(Date.now() / 1000) + 7200;
mkdirSync(stateDir, { recursive: true, mode: 0o700 });
const file = join(stateDir, 'admin.json');
writeFileSync(file, JSON.stringify({ cookies: [{ name: cookieName, value: token, domain: '.bluebutterfly.com', path: '/', expires, httpOnly: true, secure: true, sameSite: 'Lax' }], origins: [] }));
chmodSync(file, 0o600);

const o = await premiumOwner({ alias: 'admin', firstName: 'Margaret', lastName: 'Hayes', stateDir, role: 'admin-subject' });
if (process.env.DEMO_VARS) appendFileSync(process.env.DEMO_VARS, `SUBJECT_EMAIL=${o.email}\nSUBJECT_ID=${o.userId}\n`);
console.log(`seeded: admin signed in; subject ${o.email}`);
