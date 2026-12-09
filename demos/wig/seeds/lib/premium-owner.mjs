// A fresh plan owner on QA with the complete plan, signed in. Uses the QA-only
// /test-users/quick-create (blocked in production) with the automation key from
// DEMO_AUTOMATION_HEADER_FILE. Writes a storageState for the cast and returns
// { email, token, api } so a seed can fill the plan through the API. Never
// prints the key or the session token.
import { readFileSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { join } from 'node:path';

export const API = process.env.WIG_API_URL ?? 'https://api-qa.bluebutterfly.com';
const APP = new URL(process.env.DEMO_BASE_URL ?? 'https://qa-app.bluebutterfly.com');

function testKey() {
  const file = process.env.DEMO_AUTOMATION_HEADER_FILE;
  if (!file) throw new Error('Set DEMO_AUTOMATION_HEADER_FILE (a 600 file with the automation key).');
  return readFileSync(file, 'utf8').trim();
}

export async function premiumOwner({ alias, firstName, lastName, stateDir, role = 'owner', packages, accountFocus }) {
  const key = testKey();
  const stamp = new Date().toISOString().replace(/\D/g, '').slice(4, 14);
  const email = `federicofiorottowork+${alias}${stamp}+test@gmail.com`;
  const r = await fetch(`${API}/test-users/quick-create`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-test-key': key },
    body: JSON.stringify({ email, ...(packages ? { packages } : {}), ...(accountFocus ? { accountFocus } : {}) }),
  });
  if (!r.ok) throw new Error(`quick-create ${r.status}`);
  const setCookie = r.headers.getSetCookie().find((c) => c.startsWith('wig_token'));
  if (!setCookie) throw new Error('quick-create returned no session cookie');
  const [cookieName, token] = setCookie.split(';')[0].split('=');
  const { user } = await r.json();

  const api = async (method, path, body) => {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: { 'content-type': 'application/json', cookie: `${cookieName}=${token}`, 'x-test-key': key },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text.slice(0, 200)}`);
    try { return JSON.parse(text); } catch { return text; }
  };
  await api('POST', '/user/update-profile', { firstName, lastName });

  const expires = Math.floor(Date.now() / 1000) + 7200;
  const cookies = [
    { name: cookieName, value: token, domain: '.bluebutterfly.com', path: '/', expires, httpOnly: true, secure: true, sameSite: 'Lax' },
    { name: 'wig_automation', value: '1', domain: APP.hostname, path: '/', expires, httpOnly: false, secure: true, sameSite: 'Lax' },
  ];
  mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  const file = join(stateDir, `${role}.json`);
  writeFileSync(file, JSON.stringify({ cookies, origins: [] }));
  chmodSync(file, 0o600);
  return { email, userId: user.id, api };
}
